import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ProductCard, { type Product } from '../components/ProductCard';
import ProductDrawer from '../components/ProductDrawer';
import DeliveryPicker, { type DeliveryQuote } from '../components/DeliveryPicker';

type Stats = { gmvTransacted: number; commissionEarned: number; deliveredOrders: number; liveDeals: number; totalOrders: number };
type MyOrder = { id: string; status: string; buyerId: string };
type SavedView = { search?: string; category?: string; sort?: string };
type Phase = 'form' | 'prompt' | 'escrow' | 'released';
type PromptState = 'waiting' | 'expired' | 'cancelled';

const CATS = ['', 'crops', 'livestock', 'tools', 'inputs'];
const CAT_LABEL: Record<string, string> = { '': '🧺 All', crops: '🌽 Crops', livestock: '🐄 Livestock', tools: '🛠️ Tools', inputs: '🧪 Inputs' };
const SORT_LABEL: Record<string, string> = { new: 'Newest', expiring: '⏳ Expiring soon', 'price-asc': 'Price ↑', 'price-desc': 'Price ↓' };
const JOURNEY_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Awaiting payment approval',
  IN_ESCROW: 'Escrow funded · dispatch chain ringing drivers',
  IN_TRANSIT: 'Driver en route · live GPS',
  DELIVERED: 'Delivered · escrow released to farmer',
};
const METHODS = [
  { id: 'MTN_MOMO', label: 'MTN MoMo', hint: 'Yellow SIM · 077/078', dot: '#ffcb05', ink: '#03170d' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', hint: 'Red SIM · 070/075', dot: '#e4002b', ink: '#ffffff' },
];
const VIEW_KEY = 'kataleko.market.view';
const PROMPT_SECONDS = 60;

function readView(): SavedView {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return {};
    const v = JSON.parse(raw);
    return typeof v === 'object' && v !== null ? v : {};
  } catch {
    return {};
  }
}
function expiryTs(p: Product): number {
  return p.expiresAt ? new Date(p.expiresAt).getTime() : Infinity;
}
function fmtLeft(ms: number): string {
  if (ms <= 0) return 'rotted';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (d > 0) return `${d}d ${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}
function urgencyColor(ms: number): string {
  if (ms < 6 * 3600000) return '#ff8f8f';
  if (ms < 24 * 3600000) return '#ffd54a';
  return '#9fe3b4';
}
function phoneOk(raw: string): boolean {
  return /^(\+?256|0)7\d{8}$/.test(raw.replace(/[\s-]/g, ''));
}
function maskPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.length >= 3 ? `••• ••• ${d.slice(-3)}` : '•••';
}

const CSS = `
html{scrollbar-color:#0a6640 #f4f1e8;scrollbar-width:thin;}
::-webkit-scrollbar{width:10px;height:10px;}
::-webkit-scrollbar-track{background:#f4f1e8;}
::-webkit-scrollbar-thumb{background:#0a6640;border-radius:8px;border:2px solid #f4f1e8;}
::-webkit-scrollbar-thumb:hover{background:#084d31;}
.mkt-scroll{scrollbar-color:#0a6640 #ece7da;scrollbar-width:thin;}
.mkt-scroll::-webkit-scrollbar{width:8px;}
.mkt-scroll::-webkit-scrollbar-track{background:#ece7da;}
.mkt-scroll::-webkit-scrollbar-thumb{background:#0a6640;border-radius:8px;border:2px solid #ece7da;}
@keyframes mkt-rise{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:none;}}
@keyframes mkt-sheet{from{opacity:0;transform:translateY(48px);}to{opacity:1;transform:none;}}
@keyframes mkt-pulse{0%,100%{opacity:1;}50%{opacity:.35;}}
@keyframes mkt-spin{to{transform:rotate(360deg);}}
@keyframes mkt-pop{0%{transform:scale(.6);opacity:0;}70%{transform:scale(1.08);}100%{transform:scale(1);opacity:1;}}
.mkt-rise{animation:mkt-rise .55s cubic-bezier(.2,.7,.2,1) both;}
.mkt-sheet{animation:mkt-sheet .4s cubic-bezier(.2,.7,.2,1) both;}
.mkt-live{animation:mkt-pulse 1.6s ease-in-out infinite;}
.mkt-spin{animation:mkt-spin .8s linear infinite;}
.mkt-pop{animation:mkt-pop .45s cubic-bezier(.2,.7,.2,1) both;}
`;

export default function Market() {
  const { user, token } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryQuote | null>(null);
  const [urgency, setUrgency] = useState('STANDARD');
  const [dropoff, setDropoff] = useState({ lat: 0.3476, lng: 32.5825 });
  const [search, setSearch] = useState<string>(() => readView().search ?? '');
  const [category, setCategory] = useState<string>(() => readView().category ?? '');
  const [sort, setSort] = useState<string>(() => readView().sort ?? 'new');
  const [drawer, setDrawer] = useState<Product | null>(null);
  const [buying, setBuying] = useState<Product | null>(null);
  const [phone, setPhone] = useState('256771234567');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [method, setMethod] = useState('MTN_MOMO');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [journey, setJourney] = useState('PENDING_PAYMENT');
  const [confirming, setConfirming] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [release, setRelease] = useState<any>(null);
  const [rated, setRated] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [phase, setPhase] = useState<Phase>('form');
  const [promptState, setPromptState] = useState<PromptState>('waiting');
  const [pin, setPin] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(PROMPT_SECONDS);
  const orderIdRef = useRef<string | null>(null);

  const chosen = METHODS.find((m) => m.id === method) ?? METHODS[0];

  async function load(silent = false) {
    if (!silent) setLoading(true);
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (search.trim()) qs.set('search', search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    try {
      setProducts(await api(`/products${suffix}`));
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function syncMine() {
    if (!token || !user) return;
    try {
      const mine: MyOrder[] = await api('/orders/mine', {}, token);
      setPendingCount(mine.filter((o) => o.buyerId === user.id && o.status === 'PENDING_PAYMENT').length);
      const oid = orderIdRef.current;
      if (oid) {
        const found = mine.find((o) => o.id === oid);
        if (found) setJourney(found.status);
      }
    } catch { /* offline: keep last known state */ }
  }

  useEffect(() => {
    const t = window.setTimeout(() => { void load(); }, 250);
    return () => window.clearTimeout(t);
  }, [category, search]);

  useEffect(() => {
    const pull = () => api('/products/stats').then(setStats).catch(() => {});
    pull();
    const id = window.setInterval(pull, 45000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => { void syncMine(); }, [token]);

  useEffect(() => {
    if (!buying || !result || !token) return;
    const id = window.setInterval(() => { void syncMine(); }, 4000);
    return () => window.clearInterval(id);
  }, [buying, result, token]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify({ search, category, sort }));
    } catch { /* private mode */ }
  }, [search, category, sort]);

  useEffect(() => {
    if (!buying) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBuying(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buying]);

  useEffect(() => {
    if (phase !== 'prompt' || promptState !== 'waiting') return;
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase, promptState]);

  useEffect(() => {
    if (phase === 'prompt' && promptState === 'waiting' && secondsLeft === 0) setPromptState('expired');
  }, [secondsLeft, phase, promptState]);

  useEffect(() => {
    if (phase === 'prompt' && journey !== 'PENDING_PAYMENT') setPhase('escrow');
    if (journey === 'DELIVERED' && (phase === 'escrow' || phase === 'prompt')) setPhase('released');
  }, [journey, phase]);

  const sorted = useMemo(() => {
    const list = [...products];
    if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    if (sort === 'expiring') list.sort((a, b) => expiryTs(a) - expiryTs(b));
    return list;
  }, [products, sort]);

  const rotRadar = useMemo(() => {
    return products
      .filter((p) => p.expiresAt && expiryTs(p) > now)
      .sort((a, b) => expiryTs(a) - expiryTs(b))
      .slice(0, 3);
  }, [products, now]);

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (search.trim()) chips.push({ key: 'q', label: `“${search.trim()}”`, clear: () => setSearch('') });
  if (category) chips.push({ key: 'c', label: CAT_LABEL[category], clear: () => setCategory('') });
  if (sort !== 'new') chips.push({ key: 's', label: SORT_LABEL[sort] ?? sort, clear: () => setSort('new') });

  async function refresh() {
    setRefreshing(true);
    try {
      await load(true);
      await api('/products/stats').then(setStats).catch(() => {});
      await syncMine();
    } finally {
      setRefreshing(false);
    }
  }

  function openBuy(p: Product) {
    setBuying(p);
    setResult(null);
    setError('');
    setCopied(false);
    setPhoneTouched(false);
    setJourney('PENDING_PAYMENT');
    setPhase('form');
    setPromptState('waiting');
    setPin('');
    setSecondsLeft(PROMPT_SECONDS);
    setDelivering(false);
    setDelivery(null);
    setRelease(null);
    setRated(0);
    orderIdRef.current = null;
  }

  async function checkout() {
    // 🚨 Mandatory delivery: block payment until a vehicle is picked.
    if (!buying || !token || paying || !phoneOk(phone) || !delivery) return;
    setPaying(true);
    setError('');
    try {
      const data = await api('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          productId: buying.id,
          buyerPhone: phone.replace(/[\s-]/g, ''),
          paymentMethod: method,
          vehicleType: delivery.vehicle,
          urgency,
          dropoffLat: dropoff.lat,
          dropoffLng: dropoff.lng,
        }),
      }, token);
      setResult(data);
      orderIdRef.current = data?.order?.id ?? null;
      setJourney(data?.order?.status ?? 'PENDING_PAYMENT');
      setPhase('prompt');
      setPromptState('waiting');
      setSecondsLeft(PROMPT_SECONDS);
      setPin('');
      void load(true);
      api('/products/stats').then(setStats).catch(() => {});
      void syncMine();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPaying(false);
    }
  }

  async function approve() {
    const oid = orderIdRef.current;
    if (!oid || !token || confirming || pin.length !== 4) return;
    setConfirming(true);
    setError('');
    try {
      await api(`/orders/${oid}/confirm-payment`, { method: 'POST' }, token);
      setJourney('IN_ESCROW');
      setPhase('escrow');
      void syncMine();
    } catch (e: any) {
      setError(e.message);
      void syncMine();
    } finally {
      setConfirming(false);
    }
  }

  async function confirmDelivery() {
    const oid = orderIdRef.current;
    if (!oid || !token || delivering) return;
    const prevJourney = journey;
    setDelivering(true);
    setError('');
    setJourney('DELIVERED');
    setPhase('released');
    try {
      const res = await api(`/orders/${oid}/confirm-delivery`, { method: 'POST' }, token);
      setRelease(res);
      void load(true);
      api('/products/stats').then(setStats).catch(() => {});
      void syncMine();
    } catch (e: any) {
      setJourney(prevJourney);
      setPhase('escrow');
      setError(e.message);
      void syncMine();
    } finally {
      setDelivering(false);
    }
  }

  async function rateDriver(stars: number) {
    const oid = orderIdRef.current;
    if (!oid || !token || rated) return;
    setRated(stars);
    try {
      await api('/dispatch/rate', { method: 'POST', body: JSON.stringify({ orderId: oid, rating: stars }) }, token);
    } catch (e: any) {
      setRated(0);
      setError(e.message);
    }
  }

  function cancelPrompt() {
    setPromptState('cancelled');
    void syncMine();
  }

  function resendPrompt() {
    setSecondsLeft(PROMPT_SECONDS);
    setPromptState('waiting');
    setPin('');
    setError('');
  }

  async function copyRef(ref: string) {
    try {
      await navigator.clipboard.writeText(ref);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  }

  if (!user) return null;
  const seller = user.role === 'farmer' || user.role === 'vendor';
  const redirect: string | undefined = result?.paymentResult?.rawResponse?.meta?.authorization?.redirect;
  const ref: string = result?.paymentResult?.transactionId ?? result?.order?.paymentRef ?? '';
  const validPhone = phoneOk(phone);
  const net = buying ? Math.round(buying.price * 0.9) : 0;
  const fee = buying ? buying.price - net : 0;
  const canPay = validPhone && !!delivery;
  const steps = [
    { k: '1 PROMPT', done: phase !== 'form' },
    { k: '2 ESCROW', done: journey !== 'PENDING_PAYMENT' },
    { k: '3 DELIVER', done: journey === 'DELIVERED' },
  ];
  const currentStep = steps.findIndex((s) => !s.done);
  const title =
    phase === 'form' ? `Checkout: ${buying?.title ?? ''}`
    : phase === 'prompt' ? 'Approve payment'
    : phase === 'escrow' ? 'Escrow funded'
    : 'Farmer paid';

  return (
    <main>
      <style>{CSS}</style>

      <section className="mesh grain relative overflow-hidden text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
          <p className="mkt-rise mb-2 text-xs font-bold uppercase tracking-[.25em] text-maize-300" style={{ animationDelay: '0ms' }}>
            Uganda's live harvest market
          </p>
          <h1 className="mkt-rise font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl" style={{ animationDelay: '90ms' }}>
            Harvest the deals<br /><span className="text-maize-400">before they rot.</span>
          </h1>
          <p className="mkt-rise mt-3 max-w-xl text-sm text-white/75" style={{ animationDelay: '180ms' }}>
            Direct from farmer to boda to your door. Money held in escrow until you confirm delivery.
          </p>
          {stats && (
            <div className="mkt-rise mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" style={{ animationDelay: '270ms' }}>
              {[
                [stats.gmvTransacted.toLocaleString(), 'UGX GMV in escrow flow'],
                [stats.commissionEarned.toLocaleString(), 'UGX platform commission'],
                [String(stats.liveDeals), 'live deals right now'],
                [String(stats.deliveredOrders), 'deliveries completed'],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-forest-950/60 p-4 ring-1 ring-maize-400/25 backdrop-blur">
                  <p className="font-display text-2xl font-extrabold text-maize-300">{v}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">{l}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-6">
        <div className="mkt-rise rounded-2xl bg-forest-900 p-4 text-white ring-1 ring-maize-400/25" style={{ animationDelay: '120ms' }}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-maize-300">
              <span className="mkt-live inline-block h-2 w-2 rounded-full" style={{ background: '#e4002b' }} />
              Rot radar — hours left on ticking perishables
            </p>
            <button
              onClick={() => { void refresh(); }}
              disabled={refreshing}
              className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 ring-1 ring-white/15 transition hover:bg-white/20 disabled:opacity-60"
            >
              <span className={`inline-block ${refreshing ? 'wlt-spin mkt-spin' : ''}`}>⟳</span> {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
          {rotRadar.length === 0 ? (
            <p className="text-sm text-white/70">No perishables ticking right now — tools and inputs keep indefinitely. 🧺</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              {rotRadar.map((p) => {
                const left = expiryTs(p) - now;
                return (
                  <div key={p.id} className="rounded-xl bg-forest-950/60 p-3 ring-1 ring-white/10">
                    <p className="truncate text-sm font-bold">{p.title}</p>
                    <p className="font-display text-lg font-extrabold tabular-nums" style={{ color: urgencyColor(left) }}>
                      {fmtLeft(left)}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button onClick={() => openBuy(p)} className="flex-1 rounded-lg bg-maize-400 py-1.5 text-xs font-extrabold uppercase tracking-wider text-forest-950 shadow-[0_2px_0_#03170d]">
                        Buy now
                      </button>
                      <button onClick={() => setDrawer(p)} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 ring-1 ring-white/15 hover:bg-white/20">
                        View
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-6">
        {pendingCount > 0 && !buying && (
          <Link
            to="/orders"
            className="mkt-rise mb-4 flex items-center justify-between gap-3 rounded-2xl bg-maize-400/20 px-4 py-3 ring-1 ring-maize-400/50 transition hover:bg-maize-400/30"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-forest-900">
              <span className="mkt-live inline-block h-2 w-2 rounded-full bg-rot-600" />
              ⏳ {pendingCount} of your order{pendingCount === 1 ? '' : 's'} still await payment approval
            </span>
            <span className="shrink-0 font-display text-xs font-extrabold uppercase tracking-wider text-forest-800">Finish in Orders →</span>
          </Link>
        )}

        <div className="sticky top-[56px] z-30 -mx-4 mb-4 border-b border-forest-900/10 bg-paper/90 px-4 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔍 Search matooke, avocados, tools…"
              className="min-w-[220px] flex-1 rounded-xl border border-forest-900/15 bg-surface px-4 py-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
            />
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl border border-forest-900/15 bg-surface px-3 py-3 text-sm font-bold text-forest-800">
              <option value="new">Newest first</option>
              <option value="expiring">⏳ Expiring soon</option>
              <option value="price-asc">Price: low → high</option>
              <option value="price-desc">Price: high → low</option>
            </select>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {CATS.map((c) => (
              <button
                key={c || 'all'}
                onClick={() => setCategory(c)}
                className={`rounded-full px-4 py-2 text-sm font-bold transition ${category === c ? 'bg-forest-700 text-white shadow-[0_2px_0_#03170d]' : 'bg-surface text-forest-800 ring-1 ring-forest-900/15 hover:bg-forest-700/10'}`}
              >
                {CAT_LABEL[c]}
              </button>
            ))}
            <span className="ml-auto text-xs font-bold uppercase tracking-wider text-ink-soft">
              {loading ? '…' : `${sorted.length} deal${sorted.length === 1 ? '' : 's'}`}
            </span>
          </div>
          {chips.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {chips.map((ch) => (
                <button key={ch.key} onClick={ch.clear} className="rounded-full bg-forest-700/10 px-3 py-1 text-xs font-bold text-forest-800 ring-1 ring-forest-700/25 hover:bg-rot-600/10 hover:text-rot-700">
                  {ch.label} ✕
                </button>
              ))}
              <button
                onClick={() => { setSearch(''); setCategory(''); setSort('new'); }}
                className="text-xs font-extrabold uppercase tracking-wider text-rot-600 underline"
              >
                Reset view
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-80 animate-shimmer rounded-2xl bg-[linear-gradient(90deg,rgba(6,43,26,.06),rgba(6,43,26,.14),rgba(6,43,26,.06))] bg-[length:400px_100%]" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <div className="rounded-2xl bg-surface p-10 text-center ring-1 ring-forest-900/10">
            <p className="text-4xl">🌾</p>
            <p className="mt-2 font-display text-xl font-extrabold">No deals match your search.</p>
            <p className="text-sm text-ink-soft">Try another word or category{seller ? ' — or list your own harvest.' : '.'}</p>
            {seller && <Link to="/sell" className="mt-4 inline-block rounded-xl bg-forest-700 px-5 py-3 font-display font-extrabold text-white">🚜 List a product</Link>}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((p, i) => (
              <div key={p.id} className="mkt-rise" style={{ animationDelay: `${Math.min(i * 60, 360)}ms` }}>
                <ProductCard p={p} onBuy={openBuy} onOpen={setDrawer} />
              </div>
            ))}
          </div>
        )}
      </section>

      {drawer && (
        <ProductDrawer p={drawer} onClose={() => setDrawer(null)} onBuy={(x) => { setDrawer(null); openBuy(x); }} />
      )}

      {buying && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-forest-950/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setBuying(null); }}
        >
          <div className="mkt-sheet flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-2xl sm:max-h-[88vh] sm:max-w-md sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-forest-900/10 px-5 py-4">
              <h3 className="truncate font-display text-lg font-extrabold">{title}</h3>
              <button
                onClick={() => setBuying(null)}
                aria-label="Close checkout"
                className="shrink-0 rounded-full bg-forest-900/10 px-3 py-1.5 text-sm font-extrabold text-forest-800 transition hover:bg-rot-600/15 hover:text-rot-700"
              >
                ✕
              </button>
            </div>

            <div className="mkt-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="rounded-xl bg-paper p-4 text-sm">
                <div className="flex justify-between"><span className="text-ink-soft">Unit price</span><b>{buying.price.toLocaleString()} UGX</b></div>
                <div className="mt-1 flex justify-between"><span className="text-ink-soft">Escrow hold</span><b className="text-escrow-700">{buying.price.toLocaleString()} UGX</b></div>
                <div className="mt-1 flex justify-between"><span className="text-ink-soft">Platform sales commission (10%)</span><b className="text-ink-soft">{fee.toLocaleString()} UGX</b></div>
                <div className="mt-1 flex justify-between border-t border-forest-900/10 pt-1"><span className="text-ink-soft">Released to farmer on delivery</span><b className="text-forest-700">{net.toLocaleString()} UGX</b></div>
                {delivery && (
                  <>
                    <div className="mt-1 flex justify-between"><span className="text-ink-soft">Delivery · {delivery.emoji} {delivery.label} ({delivery.roadKm} km)</span><b className="text-escrow-700">{delivery.total.toLocaleString()} UGX</b></div>
                    <div className="flex justify-between"><span className="text-ink-soft">Driver earns 88% of fare</span><b className="text-forest-700">{delivery.driverEarnings.toLocaleString()} UGX</b></div>
                    <div className="mt-1 flex justify-between border-t border-forest-900/10 pt-1"><span className="font-bold">Buyer pays total</span><b className="font-display text-base text-forest-800">{(buying.price + delivery.total).toLocaleString()} UGX</b></div>
                  </>
                )}
              </div>

              {phase === 'form' && (
                <>
                  <div className="mt-4">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">Pay with</p>
                    <div className="mb-3 grid grid-cols-2 gap-2">
                      {METHODS.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setMethod(m.id)}
                          className={`rounded-xl px-3 py-2 text-left text-sm font-bold ring-1 transition ${method === m.id ? 'bg-forest-700 text-white ring-forest-700 shadow-[0_2px_0_#03170d]' : 'bg-paper text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}
                        >
                          <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: m.dot }} />
                          {m.label}
                          <span className="block text-[10px] font-semibold opacity-70">{m.hint}</span>
                        </button>
                      ))}
                    </div>
                    <input
                      className="w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); setPhoneTouched(true); }}
                      onBlur={() => setPhoneTouched(true)}
                      placeholder="Mobile Money number (077… / 070… / 256…)"
                      inputMode="tel"
                    />
                    <p className={`mt-1 text-xs font-bold ${validPhone ? 'text-forest-700' : 'text-rot-600'}`}>
                      {validPhone ? `✓ ${chosen.label} prompt will go to this number` : phoneTouched ? 'Use a Uganda mobile number: 077… / 070… or 2567…' : ' '}
                    </p>
                  </div>

                  <DeliveryPicker
                    token={token as string}
                    productId={buying.id}
                    urgency={urgency}
                    onUrgency={setUrgency}
                    dropoff={dropoff}
                    onDropoff={setDropoff}
                    value={delivery}
                    onChange={setDelivery}
                  />

                  {/* 🚨 Visible hint when delivery is not yet chosen */}
                  {!delivery && (
                    <div className="mt-3 rounded-xl bg-maize-400/15 p-3 text-sm font-bold text-forest-900 ring-1 ring-maize-400/40">
                      🚚 Pick a delivery vehicle above before paying — the dispatch chain will ring the nearest best-rated driver automatically.
                    </div>
                  )}
                </>
              )}

              {phase === 'prompt' && (
                <div className="mt-4 overflow-hidden rounded-xl ring-1 ring-forest-900/15">
                  <div className="flex items-center justify-between px-4 py-2.5" style={{ background: chosen.dot, color: chosen.ink }}>
                    <span className="font-display text-sm font-extrabold uppercase tracking-wider">{chosen.label}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">KATALEKO · IT CONSULTS</span>
                  </div>
                  <div className="space-y-1 bg-white px-4 py-3 text-sm">
                    <div className="flex justify-between"><span className="text-ink-soft">Pay to</span><b>Kataleko Escrow</b></div>
                    <div className="flex justify-between"><span className="text-ink-soft">Amount (product + delivery)</span><b>{(buying.price + (delivery?.total ?? 0)).toLocaleString()} UGX</b></div>
                    <div className="flex justify-between"><span className="text-ink-soft">Phone</span><b>{maskPhone(phone)}</b></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-soft">Ref</span>
                      <span className="flex items-center gap-2 truncate text-xs font-bold">
                        {ref}
                        {ref && (
                          <button onClick={() => { void copyRef(ref); }} className="shrink-0 rounded-md bg-forest-700/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-forest-800 hover:bg-forest-700/20">
                            {copied ? 'Copied ✓' : 'Copy'}
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-forest-900/10">
                    <div
                      className="h-full transition-all duration-1000"
                      style={{ width: `${(secondsLeft / PROMPT_SECONDS) * 100}%`, background: secondsLeft <= 10 ? '#b42828' : chosen.dot }}
                    />
                  </div>
                  <div className="bg-white px-4 py-3">
                    {promptState === 'waiting' && (
                      <>
                        <p className="mb-2 text-xs font-bold text-ink-soft">
                          Enter your {chosen.label} PIN to approve · <span className="tabular-nums">{secondsLeft}s</span> left
                        </p>
                        <input
                          className="w-full rounded-xl border border-forest-900/15 bg-paper p-3 text-center font-display text-2xl font-extrabold tracking-[.5em] outline-none ring-forest-600/40 focus:ring-2"
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="••••"
                          inputMode="numeric"
                          type="password"
                          maxLength={4}
                          autoFocus
                        />
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                          Demo rails: any 4 digits. Live PIN approval arrives with merchant keys.
                        </p>
                        <button onClick={cancelPrompt} className="mt-2 text-xs font-extrabold uppercase tracking-wider text-rot-600 underline">
                          Cancel prompt
                        </button>
                      </>
                    )}
                    {promptState === 'expired' && (
                      <p className="text-sm font-bold text-rot-700">
                        ⌛ Prompt expired before approval. The order is kept safe — resend the prompt or finish later in Orders.
                      </p>
                    )}
                    {promptState === 'cancelled' && (
                      <p className="text-sm font-bold text-ink-soft">
                        Prompt cancelled. Nothing was charged. The order waits in Orders until you approve it.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {phase === 'escrow' && (
                <div className="mkt-pop mt-4 rounded-xl bg-leaf-500/15 p-4 ring-1 ring-leaf-500/40">
                  <p className="flex items-center gap-2 font-display text-lg font-extrabold text-forest-800">
                    <span className="mkt-pop inline-flex h-6 w-6 items-center justify-center rounded-md bg-forest-700 text-sm text-white">✓</span>
                    {buying.price.toLocaleString()} UGX held safely
                  </p>
                  <p className="mt-1 text-sm font-bold text-forest-700">
                    The dispatch chain is ringing drivers automatically. {net.toLocaleString()} UGX releases to the farmer when you confirm delivery.
                  </p>
                  {delivery && (
                    <p className="mt-1 text-xs font-bold text-ink-soft">
                      🚚 {delivery.emoji} {delivery.label} · driver earns {delivery.driverEarnings.toLocaleString()} UGX on acceptance
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider">
                    {steps.map((s, i) => (
                      <span key={s.k} className="contents">
                        {i > 0 && <span className="h-px flex-1 bg-forest-900/20" />}
                        <span className={`rounded-full px-2 py-0.5 ${s.done ? 'bg-forest-700 text-white' : i === currentStep ? 'bg-maize-400 text-forest-950' : 'bg-forest-900/10 text-ink-soft'}`}>
                          {s.k}{s.done ? ' ✓' : ''}
                        </span>
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">{JOURNEY_LABEL[journey] ?? journey}</p>
                  {redirect && (
                    <a href={redirect} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-lg bg-forest-700 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d]">
                      Complete payment →
                    </a>
                  )}
                  <p className="mt-3 border-t border-forest-900/10 pt-2 text-xs font-bold text-ink-soft">
                    Received your order? Confirm delivery below to release the farmer's payment — or track the driver live in Orders.
                  </p>
                </div>
              )}

              {phase === 'released' && (
                <div className="mkt-pop mt-4 rounded-xl bg-leaf-500/15 p-4 ring-1 ring-leaf-500/40">
                  <p className="font-display text-lg font-extrabold text-forest-800">🎉 Delivery confirmed — farmer paid</p>
                  <p className="mt-1 text-sm font-bold text-forest-700">
                    {(release?.releasedToSeller ?? net).toLocaleString()} UGX released to the farmer's wallet. Kataleko sales commission: {(release?.salesCommission ?? fee).toLocaleString()} UGX.
                  </p>
                  {release?.driverPayout > 0 && (
                    <p className="mt-1 text-sm font-bold text-forest-700">
                      Driver earned {release.driverPayout.toLocaleString()} UGX · platform delivery fee {(release?.deliveryCommission ?? 0).toLocaleString()} UGX.
                    </p>
                  )}
                  {release?.fareRefund > 0 && (
                    <p className="mt-1 text-sm font-bold text-escrow-700">
                      ↩️ No driver rode this order — {release.fareRefund.toLocaleString()} UGX delivery fare refunded to your wallet.
                    </p>
                  )}
                  {release?.driverPayout > 0 && rated === 0 && (
                    <div className="mt-2 flex items-center gap-1">
                      <span className="mr-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">Rate your driver:</span>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button key={s} onClick={() => { void rateDriver(s); }} className="text-lg transition hover:scale-125" aria-label={`${s} stars`}>
                          ⭐
                        </button>
                      ))}
                    </div>
                  )}
                  {rated > 0 && (
                    <p className="mt-1 text-xs font-bold text-forest-700">
                      {rated}★ recorded — ratings decide who rings first next time.
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider">
                    {steps.map((s, i) => (
                      <span key={s.k} className="contents">
                        {i > 0 && <span className="h-px flex-1 bg-forest-900/20" />}
                        <span className={`rounded-full px-2 py-0.5 ${s.done ? 'bg-forest-700 text-white' : i === currentStep ? 'bg-maize-400 text-forest-950' : 'bg-forest-900/10 text-ink-soft'}`}>
                          {s.k}{s.done ? ' ✓' : ''}
                        </span>
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">{JOURNEY_LABEL[journey] ?? journey}</p>
                </div>
              )}

              {error && <p className="mt-3 rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
            </div>

            <div
              className="flex shrink-0 gap-3 border-t border-forest-900/10 bg-surface px-5 py-4"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              {phase === 'form' && (
                <button
                  onClick={() => { void checkout(); }}
                  disabled={paying || !canPay}
                  className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none"
                >
                  {paying ? '⏳ Sending prompt…' : delivery ? `Pay via ${chosen.label}` : '🚚 Select delivery first'}
                </button>
              )}
              {phase === 'prompt' && promptState === 'waiting' && (
                <button
                  onClick={() => { void approve(); }}
                  disabled={confirming || pin.length !== 4}
                  className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none"
                >
                  {confirming ? '⏳ Funding escrow…' : 'Approve with PIN'}
                </button>
              )}
              {phase === 'prompt' && promptState === 'expired' && (
                <button
                  onClick={resendPrompt}
                  className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]"
                >
                  Resend prompt
                </button>
              )}
              {phase === 'prompt' && promptState === 'cancelled' && (
                <Link to="/orders" className="flex-1 rounded-xl bg-forest-700 py-3 text-center font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]">
                  Resume in Orders →
                </Link>
              )}
              {phase === 'escrow' && (
                <button
                  onClick={() => { void confirmDelivery(); }}
                  disabled={delivering}
                  className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none"
                >
                  {delivering ? '⏳ Releasing…' : 'Confirm delivery · release escrow'}
                </button>
              )}
              {phase === 'released' && (
                <Link to="/orders" className="flex-1 rounded-xl bg-forest-700 py-3 text-center font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]">
                  Track this order →
                </Link>
              )}
              <button onClick={() => setBuying(null)} className="flex-1 rounded-xl bg-forest-900/10 py-3 font-bold text-forest-800">
                {phase === 'escrow' || phase === 'released' ? 'Back to market' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}