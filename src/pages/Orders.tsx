import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ChatPanel from '../components/ChatPanel';
import LiveMap from '../components/LiveMap';

type Order = {
  id: string; amount: number; status: string; createdAt: string;
  currentLat: number | null; currentLng: number | null;
  product: { title: string };
  buyer: { name: string };
  seller: { name: string };
  driver: { name: string } | null;
};

const STEPS = ['PENDING_PAYMENT', 'IN_ESCROW', 'IN_TRANSIT', 'DELIVERED'];
const BADGE: Record<string, string> = {
  PENDING_PAYMENT: 'bg-maize-400/20 text-clay-700 ring-maize-500/40',
  IN_ESCROW: 'bg-escrow-500/15 text-escrow-700 ring-escrow-500/40',
  IN_TRANSIT: 'bg-clay-500/15 text-clay-700 ring-clay-500/40',
  DELIVERED: 'bg-leaf-500/15 text-forest-700 ring-leaf-500/40',
  CANCELLED: 'bg-rot-600/10 text-rot-700 ring-rot-600/30',
};

export default function Orders() {
  const { token, user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [drivers, setDrivers] = useState<{ id: string; name: string }[]>([]);
  const [chatFor, setChatFor] = useState<string | null>(null);
  const [trackFor, setTrackFor] = useState<Order | null>(null);
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [driverPick, setDriverPick] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    if (!token) return;
    const o = await api('/orders/mine', {}, token);
    setOrders(o);
    if (user && user.role !== 'buyer') {
      const d = await api('/auth/drivers', {}, token).catch(() => []);
      setDrivers(d);
    }
  }

  useEffect(() => { load(); }, [token, user]);

  async function act(fn: () => Promise<any>, msg: string) {
    setError(''); setNotice('');
    try {
      await fn();
      setNotice(msg);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!user) return null;
  const btn = 'rounded-lg px-3 py-2 text-sm font-bold text-white shadow-[0_2px_0_rgba(3,23,13,.6)] active:translate-y-0.5 active:shadow-none';

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold">📦 My Orders</h1>
          <p className="text-sm text-ink-soft">Escrow-protected trades, live chat and boda tracking.</p>
        </div>
        <Link to="/" className="rounded-full bg-forest-700 px-4 py-2 text-sm font-bold text-white">← Market</Link>
      </div>

      {error && <p className="rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
      {notice && <p className="rounded-lg bg-leaf-500/15 p-2 text-sm font-bold text-forest-700 ring-1 ring-leaf-500/40">{notice}</p>}
      {orders.length === 0 && (
        <div className="rounded-2xl bg-surface p-10 text-center ring-1 ring-forest-900/10">
          <p className="text-4xl">🧺</p>
          <p className="mt-2 font-display text-xl font-extrabold">No orders yet.</p>
          <Link to="/" className="mt-3 inline-block rounded-xl bg-forest-700 px-5 py-3 font-display font-extrabold text-white">Go harvest a deal 🌽</Link>
        </div>
      )}

      {orders.map((o) => {
        const idx = STEPS.indexOf(o.status);
        return (
          <div key={o.id} className="rounded-2xl bg-surface p-5 shadow-[0_2px_0_rgba(6,43,26,.12),0_14px_34px_-18px_rgba(6,43,26,.4)] ring-1 ring-forest-900/10 animate-rise">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-extrabold">{o.product.title}</h3>
                <p className="text-xs text-ink-soft">Buyer: {o.buyer.name} • Seller: {o.seller.name} • Driver: {o.driver?.name ?? '—'}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ring-1 ${BADGE[o.status] ?? 'bg-forest-900/10 text-ink-soft'}`}>
                {o.status.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="my-3 flex items-center gap-1">
              {STEPS.map((s, i) => (
                <div key={s} className={`h-1.5 flex-1 rounded-full ${o.status !== 'CANCELLED' && idx >= i ? 'bg-forest-600' : 'bg-forest-900/10'}`} />
              ))}
            </div>

            <p className="mb-3 font-display text-xl font-extrabold text-forest-700">{o.amount.toLocaleString()} UGX</p>

            <div className="flex flex-wrap gap-2">
              {user.role === 'buyer' && o.status === 'PENDING_PAYMENT' && (
                <button onClick={() => act(() => api(`/orders/${o.id}/confirm-payment`, { method: 'POST' }, token!), '✅ Payment confirmed. Funds locked in escrow.')} className={`${btn} bg-escrow-700`}>🔒 Confirm Payment</button>
              )}
              {(user.role === 'farmer' || user.role === 'vendor') && o.status === 'IN_ESCROW' && (
                <button onClick={() => setAssignFor(assignFor === o.id ? null : o.id)} className={`${btn} bg-clay-500`}>🏍️ Assign Driver</button>
              )}
              {user.role === 'buyer' && (o.status === 'IN_TRANSIT' || o.status === 'IN_ESCROW') && (
                <button onClick={() => act(() => api(`/orders/${o.id}/confirm-delivery`, { method: 'POST' }, token!), '✅ Delivery confirmed. Escrow released to seller!')} className={`${btn} bg-forest-700`}>✅ Confirm Delivery</button>
              )}
              {o.status === 'IN_TRANSIT' && (
                <button onClick={() => setTrackFor(o)} className={`${btn} bg-clay-700`}>🗺️ Track Live</button>
              )}
              <button onClick={() => setChatFor(o.id)} className={`${btn} bg-forest-950`}>💬 Chat</button>
            </div>

            {assignFor === o.id && (
              <div className="mt-3 flex gap-2">
                <select className="flex-1 rounded-lg border border-forest-900/15 bg-white p-2 text-sm" value={driverPick} onChange={(e) => setDriverPick(e.target.value)}>
                  <option value="">Choose a bodaboda driver…</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <button
                  onClick={() => {
                    if (!driverPick) return;
                    act(() => api(`/orders/${o.id}/assign-driver`, { method: 'POST', body: JSON.stringify({ driverId: driverPick }) }, token!), '🏍️ Driver assigned. Order IN_TRANSIT.').then(() => setAssignFor(null));
                  }}
                  className={`${btn} bg-clay-700`}
                >
                  Dispatch
                </button>
              </div>
            )}
          </div>
        );
      })}

      {chatFor && <ChatPanel orderId={chatFor} onClose={() => setChatFor(null)} />}
      {trackFor && <LiveMap order={trackFor} onClose={() => setTrackFor(null)} />}
    </main>
  );
}