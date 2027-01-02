import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Offer = {
  id: string;
  orderId: string;
  driverName: string | null;
  driverRating: number | null;
  status: string;
  distanceKm: number | null;
  scoreKm: number | null;
  earnings: number | null;
  offeredAt: string;
  expiresAt: string;
  respondedAt: string | null;
  productTitle: string | null;
  deliveryFee: number | null;
  vehicleType: string | null;
  pickup: { lat: number; lng: number } | null;
  dropoff: { lat: number; lng: number } | null;
};

type Live = {
  orderId: string;
  leg: string;
  arrived: boolean;
  progress: number;
  etaMinutes: number | null;
  distToPickup: number | null;
  distToDropoff: number | null;
  pickup: { lat: number; lng: number };
  dropoff: { lat: number; lng: number } | null;
  contacts: { role: string; name: string; phone: string | null }[];
};

type ChainState = { orderId: string; state: string; driverName: string | null; offers: Offer[] };
type MyOrder = {
  id: string;
  status: string;
  amount: number;
  deliveryFee: number | null;
  driverEarnings: number | null;
  vehicleType: string | null;
  driverId: string | null;
  driver: { name: string } | null;
  product: { title: string };
};

const STATE_CHIP: Record<string, string> = {
  IDLE: 'bg-forest-900/10 text-ink-soft ring-forest-900/15',
  OFFERING: 'bg-maize-400/25 text-forest-900 ring-maize-400/60',
  COOLDOWN: 'bg-rot-600/10 text-rot-700 ring-rot-600/30',
  EXHAUSTED: 'bg-rot-600/10 text-rot-700 ring-rot-600/30',
  NO_FARE: 'bg-forest-900/10 text-ink-soft ring-forest-900/15',
  ASSIGNED: 'bg-leaf-500/15 text-forest-700 ring-leaf-500/40',
};
const HISTORY_CHIP: Record<string, string> = {
  ACCEPTED: 'bg-leaf-500/15 text-forest-700 ring-leaf-500/40',
  REJECTED: 'bg-rot-600/10 text-rot-700 ring-rot-600/30',
  EXPIRED: 'bg-maize-400/20 text-forest-900 ring-maize-400/50',
};
const HISTORY_LABEL: Record<string, string> = { ACCEPTED: 'WON', REJECTED: 'DECLINED', EXPIRED: 'MISSED' };
const LEG_COPY: Record<string, string> = {
  TO_PICKUP: '🧭 Heading to the farm to pick up',
  TO_DROPOFF: '📦 Loaded — moving to the buyer',
  ARRIVED: '🚪 At the buyer\'s door',
  WAITING: '⏳ Awaiting first GPS ping',
};

function stars(r: number | null): string {
  return r == null ? '★ new' : `★${r.toFixed(1)}`;
}
function mapsUrl(p: { lat: number; lng: number } | null): string {
  return p ? `https://www.google.com/maps?q=${p.lat},${p.lng}` : '#';
}
function beep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    window.setTimeout(() => { osc.stop(); ctx.close(); }, 400);
  } catch { /* silent devices stay silent */ }
}

export default function Dispatch() {
  const { user, token } = useAuth();
  const isDriver = user?.role === 'driver';
  const isSeller = user?.role === 'farmer' || user?.role === 'vendor';

  const [offers, setOffers] = useState<Offer[]>([]);
  const [history, setHistory] = useState<Offer[]>([]);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [chains, setChains] = useState<Record<string, ChainState>>({});
  const [active, setActive] = useState<MyOrder | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [gpsOn, setGpsOn] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const tick = useRef(0);
  const seen = useRef<Set<string>>(new Set());
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const fresh = offers.filter((o) => !seen.current.has(o.id));
    if (fresh.length > 0) {
      seen.current = new Set(offers.map((o) => o.id));
      try { navigator.vibrate?.([250, 120, 250]); } catch { /* no haptics */ }
      beep();
    } else if (offers.length === 0 && seen.current.size > 0) {
      seen.current = new Set();
    }
  }, [offers]);

  // 🛰️ GPS autopilot: while on, the driver's position streams to the order every ~10 s.
  useEffect(() => {
    if (!gpsOn || !active || !token) return;
    const send = (lat: number, lng: number) => {
      const t = Date.now();
      if (t - lastSent.current < 8000) return;
      lastSent.current = t;
      api(`/orders/${active.id}/location`, { method: 'PATCH', body: JSON.stringify({ lat, lng }) }, token).catch(() => {});
    };
    if (navigator.geolocation) {
      watchId.current = navigator.geolocation.watchPosition(
        (pos) => send(Math.round(pos.coords.latitude * 10000) / 10000, Math.round(pos.coords.longitude * 10000) / 10000),
        () => setGpsOn(false),
        { enableHighAccuracy: true, maximumAge: 5000 },
      );
    }
    return () => {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [gpsOn, active, token]);

  async function pull() {
    if (!token || !user) return;
    try {
      if (isDriver) {
        const res = await api('/dispatch/offers', {}, token);
        setOffers(res.offers ?? []);
        setHistory(res.history ?? []);
        const mine: MyOrder[] = await api('/orders/mine', {}, token);
        const job = mine.find((o) => o.status === 'IN_TRANSIT' && o.driverId === user.id) ?? null;
        setActive(job);
        if (job) setLive(await api(`/dispatch/live/${job.id}`, {}, token));
        else setLive(null);
      }
      if (isSeller) {
        const mine: MyOrder[] = await api('/orders/mine', {}, token);
        const activeOrders = mine.filter((o) => o.status === 'IN_ESCROW' || o.status === 'IN_TRANSIT');
        setOrders(activeOrders);
        const next: Record<string, ChainState> = {};
        for (const o of activeOrders) {
          if (!o.driverId) next[o.id] = await api(`/dispatch/status/${o.id}`, {}, token);
        }
        setChains(next);
      }
    } catch (e: any) {
      if (tick.current % 10 === 0) setError(e.message);
    }
  }

  useEffect(() => {
    void pull();
    const id = window.setInterval(() => {
      tick.current += 1;
      void pull();
    }, 4000);
    return () => window.clearInterval(id);
  }, [token]);

  async function act(offerId: string, accept: boolean) {
    if (!token || busy) return;
    setBusy(offerId);
    setError('');
    try {
      await api(`/dispatch/offers/${offerId}/${accept ? 'accept' : 'reject'}`, { method: 'POST' }, token);
      await pull();
    } catch (e: any) {
      setError(e.message);
      await pull();
    } finally {
      setBusy('');
    }
  }

  async function retry(orderId: string) {
    if (!token || busy) return;
    setBusy(orderId);
    setError('');
    try {
      await api('/dispatch/request', { method: 'POST', body: JSON.stringify({ orderId }) }, token);
      await pull();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function pingNow() {
    if (!token || !active) return;
    if (!navigator.geolocation) { setError('This device has no GPS.'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        api(
          `/orders/${active.id}/location`,
          { method: 'PATCH', body: JSON.stringify({ lat: Math.round(pos.coords.latitude * 10000) / 10000, lng: Math.round(pos.coords.longitude * 10000) / 10000 }) },
          token,
        ).then(() => pull()).catch((e: any) => setError(e.message));
      },
      () => setError('Location permission denied — allow GPS for live tracking.'),
    );
  }

  if (!user || (!isDriver && !isSeller)) return null;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">{isDriver ? '📡 Incoming jobs' : '📡 Dispatch center'}</h1>
        <p className="text-sm text-ink-soft">
          {isDriver
            ? 'One ring at a time, nearest best-rated first. Accept and your phone becomes visible to buyer and seller.'
            : 'Escrow funding starts the chain automatically. Rounds repeat among silent drivers until someone rides.'}
        </p>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-rot-600/10 p-3 text-sm font-bold text-rot-700 ring-1 ring-rot-600/25">
          <span>{error}</span>
          <button onClick={() => { void pull(); }} className="rounded-lg bg-rot-600 px-3 py-1.5 text-xs font-extrabold uppercase text-white">Retry</button>
        </div>
      )}

      {isDriver && active && live && (
        <section className="rounded-2xl bg-forest-900 p-5 text-white ring-1 ring-maize-400/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-lg font-extrabold text-maize-300">🛵 Active job: {active.product.title}</p>
            <Link to={`/track/${active.id}`} className="rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider ring-1 ring-white/20">
              Full tracking →
            </Link>
          </div>
          <p className="mt-1 text-sm font-bold">{LEG_COPY[live.leg] ?? LEG_COPY.WAITING}</p>
          <div className="mt-3 h-2 rounded-full bg-white/15">
            <div className="h-full rounded-full bg-maize-400 transition-all duration-1000" style={{ width: `${live.progress}%` }} />
          </div>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-white/60">
            {live.progress}% · {live.etaMinutes != null ? `${live.etaMinutes} min ETA` : 'ETA pending'}
            {live.distToPickup != null ? ` · ${live.distToPickup} km to pickup` : ''}
            {live.distToDropoff != null ? ` · ${live.distToDropoff} km to drop-off` : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => setGpsOn(!gpsOn)}
              className={`rounded-xl px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-[0_2px_0_#03170d] ${gpsOn ? 'bg-rot-600 text-white' : 'bg-maize-400 text-forest-950'}`}
            >
              {gpsOn ? '⏹ Stop GPS stream' : '🛰 Start GPS stream'}
            </button>
            <button onClick={() => { void pingNow(); }} className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider ring-1 ring-white/20">
              📍 Ping now
            </button>
            <a href={mapsUrl(live.leg === 'TO_PICKUP' ? live.pickup : live.dropoff)} target="_blank" rel="noreferrer" className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider ring-1 ring-white/20">
              🗺 Navigate
            </a>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {live.contacts.map((c) => (
              c.phone ? (
                <a key={c.role} href={`tel:${c.phone}`} className="rounded-xl bg-leaf-500/20 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white ring-1 ring-leaf-500/40">
                  📞 Call {c.role}
                </a>
              ) : (
                <span key={c.role} className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white/60 ring-1 ring-white/15">
                  {c.role}: no number on file
                </span>
              )
            ))}
          </div>
          {live.arrived && (
            <p className="mt-3 rounded-xl bg-maize-400/25 p-3 text-sm font-extrabold text-maize-300 ring-1 ring-maize-400/50">
              🚪 You're at the drop-off — buyer and seller just saw "order at the door".
            </p>
          )}
        </section>
      )}

      {isDriver && (
        <>
          <section className="space-y-3">
            {offers.length === 0 && (
              <div className="rounded-2xl bg-surface p-8 text-center ring-1 ring-forest-900/10">
                <p className="text-4xl">🛵</p>
                <p className="mt-2 font-display text-lg font-extrabold">{active ? 'On a job — no new rings until you deliver.' : 'No live offers right now.'}</p>
                <p className="text-sm text-ink-soft">You ring first when a job starts near you — keep the app open and your rating high.</p>
              </div>
            )}
            {offers.map((o) => {
              const left = Math.max(0, Math.ceil((new Date(o.expiresAt).getTime() - now) / 1000));
              return (
                <div key={o.id} className="rounded-2xl bg-surface p-4 ring-2 ring-maize-400">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-lg font-extrabold">{o.productTitle ?? 'Delivery job'}</p>
                      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                        {o.vehicleType ?? 'ANY'} · {o.distanceKm != null ? `${o.distanceKm} km to pickup` : 'distance n/a'} · score {o.scoreKm ?? '—'} km
                      </p>
                    </div>
                    <p className="font-display text-2xl font-extrabold text-forest-700">
                      {(o.earnings ?? 0).toLocaleString()}
                      <span className="ml-1 text-xs text-ink-soft">UGX</span>
                    </p>
                  </div>
                  {o.pickup && (
                    <a href={mapsUrl(o.pickup)} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-lg bg-forest-700/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-700/25">
                      📍 Pickup: {o.pickup.lat.toFixed(4)}, {o.pickup.lng.toFixed(4)} — open map
                    </a>
                  )}
                  <div className="mt-3 h-1.5 rounded-full bg-forest-900/10">
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{ width: `${Math.min(100, (left / 60) * 100)}%`, background: left <= 10 ? '#b42828' : '#ffcb05' }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                    {left}s to answer — decline and it cascades without you
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => { void act(o.id, true); }}
                      disabled={busy === o.id}
                      className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50"
                    >
                      {busy === o.id ? '…' : 'Accept job'}
                    </button>
                    <button
                      onClick={() => { void act(o.id, false); }}
                      disabled={busy === o.id}
                      className="flex-1 rounded-xl bg-rot-600/10 py-3 font-display font-extrabold uppercase tracking-wider text-rot-700 ring-1 ring-rot-600/30 disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
            <h2 className="mb-3 font-display text-lg font-extrabold">🕘 Your ring history</h2>
            {history.length === 0 && (
              <p className="text-sm text-ink-soft">No rings yet. Every offer you win, decline or miss lands here forever.</p>
            )}
            <div className="space-y-2">
              {history.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper p-3 text-sm ring-1 ring-forest-900/10">
                  <div>
                    <p className="font-bold">{h.productTitle ?? 'Delivery job'}</p>
                    <p className="text-xs text-ink-soft">
                      {new Date(h.offeredAt).toLocaleString()} · {(h.earnings ?? 0).toLocaleString()} UGX on the table
                      {h.distanceKm != null ? ` · ${h.distanceKm} km away` : ''}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${HISTORY_CHIP[h.status] ?? STATE_CHIP.IDLE}`}>
                    {HISTORY_LABEL[h.status] ?? h.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {isSeller && (
        <section className="space-y-3">
          {orders.length === 0 && (
            <div className="rounded-2xl bg-surface p-8 text-center ring-1 ring-forest-900/10">
              <p className="text-4xl">📦</p>
              <p className="mt-2 font-display text-lg font-extrabold">Nothing in dispatch right now.</p>
              <p className="text-sm text-ink-soft">Funded escrow orders with a priced fare start their ring chain automatically.</p>
            </div>
          )}
          {orders.map((o) => {
            const chain = chains[o.id];
            const state = o.driverId ? 'ASSIGNED' : chain?.state ?? 'IDLE';
            const liveOffer = chain?.offers?.find((x) => x.status === 'PENDING');
            const left = liveOffer ? Math.max(0, Math.ceil((new Date(liveOffer.expiresAt).getTime() - now) / 1000)) : 0;
            const tried = chain?.offers?.filter((x) => x.status !== 'PENDING').length ?? 0;
            return (
              <div key={o.id} className="rounded-2xl bg-surface p-4 ring-1 ring-forest-900/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-extrabold">{o.product.title}</p>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                      {o.amount.toLocaleString()} UGX
                      {o.deliveryFee ? ` · fare ${(o.deliveryFee ?? 0).toLocaleString()} · driver ${(o.driverEarnings ?? 0).toLocaleString()}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {o.driverId && (
                      <Link to={`/track/${o.id}`} className="rounded-full bg-forest-700/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-700/25">
                         Track live
                      </Link>
                    )}
                    <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${STATE_CHIP[state] ?? STATE_CHIP.IDLE}`}>
                      {state}
                    </span>
                  </div>
                </div>

                {state === 'OFFERING' && liveOffer && (
                  <div className="mt-3 rounded-xl bg-maize-400/15 p-3 ring-1 ring-maize-400/40">
                    <p className="text-sm font-bold text-forest-900">
                      🔔 Ringing <b>{liveOffer.driverName}</b> ({stars(liveOffer.driverRating)}, {liveOffer.distanceKm} km, score {liveOffer.scoreKm}) · {left}s left
                    </p>
                    <div className="mt-2 h-1.5 rounded-full bg-forest-900/10">
                      <div className="h-full rounded-full bg-maize-400 transition-all duration-1000" style={{ width: `${Math.min(100, (left / 60) * 100)}%` }} />
                    </div>
                    {tried > 0 && (
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                        {tried} ring{tried === 1 ? '' : 's'} declined/timed out — chain rolled on automatically
                      </p>
                    )}
                  </div>
                )}

                {state === 'COOLDOWN' && (
                  <div className="mt-3 rounded-xl bg-rot-600/10 p-3 ring-1 ring-rot-600/25">
                    <p className="text-sm font-bold text-rot-700">
                      🔁 Every silent driver passed this round — the chain re-rings them automatically in under 90 s. Drivers who declined are out.
                    </p>
                    <button
                      onClick={() => { void retry(o.id); }}
                      disabled={busy === o.id}
                      className="mt-2 rounded-lg bg-forest-700 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d] disabled:opacity-50"
                    >
                      {busy === o.id ? 'Ringing…' : 'Re-ring now (includes decliners)'}
                    </button>
                  </div>
                )}

                {state === 'EXHAUSTED' && (
                  <div className="mt-3 rounded-xl bg-rot-600/10 p-3 ring-1 ring-rot-600/25">
                    <p className="text-sm font-bold text-rot-700">
                      Every nearby driver declined this job. A manual retry re-rings decliners, or assign from Orders.
                    </p>
                    <button
                      onClick={() => { void retry(o.id); }}
                      disabled={busy === o.id}
                      className="mt-2 rounded-lg bg-forest-700 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d] disabled:opacity-50"
                    >
                      {busy === o.id ? 'Ringing…' : 'Force re-ring all'}
                    </button>
                  </div>
                )}

                {state === 'NO_FARE' && (
                  <div className="mt-3 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
                    <p className="text-sm font-bold text-ink-soft">
                      Legacy order — no delivery fare was priced at checkout, so the chain will not ring phones for 0 UGX. Assign a driver manually from Orders.
                    </p>
                  </div>
                )}

                {state === 'IDLE' && (
                  <div className="mt-3 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
                    <p className="text-sm font-bold text-ink-soft">Chain not started yet.</p>
                    <button
                      onClick={() => { void retry(o.id); }}
                      disabled={busy === o.id}
                      className="mt-2 rounded-lg bg-forest-700 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d] disabled:opacity-50"
                    >
                      Start ring chain
                    </button>
                  </div>
                )}

                {state === 'ASSIGNED' && (
                  <p className="mt-3 rounded-xl bg-leaf-500/15 p-3 text-sm font-bold text-forest-700 ring-1 ring-leaf-500/40">
                    🛵 {o.driver?.name ?? chain?.driverName ?? 'Driver'} accepted — order is IN_TRANSIT. Track the live movement above.
                  </p>
                )}

                {chain && chain.offers.length > 0 && (
                  <details className="mt-2 text-xs text-ink-soft">
                    <summary className="cursor-pointer font-bold uppercase tracking-wider">Ring chain ({chain.offers.length})</summary>
                    <ul className="mt-1 space-y-1">
                      {chain.offers.map((x) => (
                        <li key={x.id}>
                          {x.driverName} · {stars(x.driverRating)} · {x.distanceKm} km · score {x.scoreKm} · {x.status}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}