import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Withdrawal = {
  id: string;
  amount: number;
  network: string;
  phone: string;
  status: string;
  reference: string | null;
  createdAt: string;
  processedAt: string | null;
  user?: { name: string; email: string };
};

const NETWORKS = [
  { id: 'MTN_MOMO', label: 'MTN MoMo', dot: '#ffcb05' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', dot: '#e4002b' },
];
const OWNER = 'admin@kataleko.ug';

function chip(status: string): string {
  if (status === 'PAID') return 'bg-leaf-500/15 text-forest-700 ring-leaf-500/40';
  if (status === 'REJECTED') return 'bg-rot-600/10 text-rot-700 ring-rot-600/30';
  return 'bg-maize-400/20 text-forest-900 ring-maize-400/50';
}

export default function Wallet() {
  const { user, token } = useAuth();
  const [balance, setBalance] = useState(0);
  const [mine, setMine] = useState<Withdrawal[]>([]);
  const [queue, setQueue] = useState<Withdrawal[]>([]);
  const [amount, setAmount] = useState('');
  const [network, setNetwork] = useState('MTN_MOMO');
  const [phone, setPhone] = useState('256771234567');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const owner = user?.email === OWNER;

  async function load() {
    if (!token) return;
    const res = await api('/withdrawals/mine', {}, token);
    setBalance(res.balance ?? 0);
    setMine(res.withdrawals ?? []);
    if (owner) setQueue((await api('/withdrawals', {}, token)) ?? []);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [token]);

  async function request() {
    if (!token || busy) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amount), network, phone }),
      }, token);
      setMsg(`Withdrawal of ${Number(amount).toLocaleString()} UGX requested — awaiting owner approval.`);
      setAmount('');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: 'approve' | 'reject') {
    if (!token || acting) return;
    setActing(id);
    setError('');
    try {
      await api(`/withdrawals/${id}/${action}`, { method: 'POST' }, token);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActing('');
    }
  }

  if (!user) return null;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">💰 Wallet & Cash-out</h1>
        <p className="text-sm text-ink-soft">Escrow releases land here. Withdraw to your mobile money number.</p>
      </div>

      <div className="rounded-2xl bg-forest-900 p-5 text-white ring-1 ring-maize-400/25">
        <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Available balance</p>
        <p className="font-display text-4xl font-extrabold text-maize-300">{balance.toLocaleString()} UGX</p>
      </div>

      {error && <p className="rounded-lg bg-rot-600/10 p-3 text-sm font-bold text-rot-700">{error}</p>}
      {msg && <p className="rounded-lg bg-leaf-500/15 p-3 text-sm font-bold text-forest-700">{msg}</p>}

      <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
        <h2 className="mb-3 font-display text-lg font-extrabold">Request withdrawal</h2>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {NETWORKS.map((n) => (
            <button
              key={n.id}
              onClick={() => setNetwork(n.id)}
              className={`rounded-xl px-3 py-2 text-left text-sm font-bold ring-1 transition ${network === n.id ? 'bg-forest-700 text-white ring-forest-700 shadow-[0_2px_0_#03170d]' : 'bg-paper text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}
            >
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: n.dot }} />
              {n.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="Amount (min 1,000 UGX)"
            inputMode="numeric"
            className="rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Mobile money number (077… / 256…)"
            inputMode="tel"
            className="rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
          />
        </div>
        <button
          onClick={() => { void request(); }}
          disabled={busy || !amount || Number(amount) < 1000 || Number(amount) > balance}
          className="mt-3 w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none"
        >
          {busy ? '⏳ Requesting…' : 'Request cash-out'}
        </button>
        <p className="mt-2 text-xs font-bold text-ink-soft">
          Funds are held the moment you request. Rejected requests refund instantly. Paid requests carry a disbursement reference.
        </p>
      </section>

      {owner && (
        <section className="rounded-2xl bg-surface p-5 ring-1 ring-maize-400/40">
          <h2 className="mb-3 font-display text-lg font-extrabold">🧑‍⚖️ Owner approval queue ({queue.length})</h2>
          {queue.length === 0 && <p className="text-sm text-ink-soft">No pending withdrawals. The ledger is clean.</p>}
          <div className="space-y-3">
            {queue.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
                <div className="text-sm">
                  <p className="font-bold">{w.user?.name ?? 'Seller'} · {w.amount.toLocaleString()} UGX</p>
                  <p className="text-xs text-ink-soft">{w.network === 'MTN_MOMO' ? 'MTN MoMo' : 'Airtel Money'} · {w.phone} · {new Date(w.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => { void act(w.id, 'approve'); }}
                    disabled={acting === w.id}
                    className="rounded-lg bg-forest-700 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d] disabled:opacity-50"
                  >
                    {acting === w.id ? '…' : 'Approve & pay'}
                  </button>
                  <button
                    onClick={() => { void act(w.id, 'reject'); }}
                    disabled={acting === w.id}
                    className="rounded-lg bg-rot-600 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#7a1414] disabled:opacity-50"
                  >
                    Reject & refund
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
        <h2 className="mb-3 font-display text-lg font-extrabold">Your withdrawal history</h2>
        {mine.length === 0 && <p className="text-sm text-ink-soft">No withdrawals yet. Deliver orders to earn escrow releases.</p>}
        <div className="space-y-2">
          {mine.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper p-3 text-sm ring-1 ring-forest-900/10">
              <div>
                <p className="font-bold">{w.amount.toLocaleString()} UGX · {w.network === 'MTN_MOMO' ? 'MTN MoMo' : 'Airtel Money'}</p>
                <p className="text-xs text-ink-soft">{new Date(w.createdAt).toLocaleString()}{w.reference ? ` · Ref ${w.reference}` : ''}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${chip(w.status)}`}>{w.status}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}