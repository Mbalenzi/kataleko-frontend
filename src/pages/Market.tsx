import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ProductCard, { type Product } from '../components/ProductCard';
import ProductDrawer from '../components/ProductDrawer';

type Stats = { gmvTransacted: number; commissionEarned: number; deliveredOrders: number; liveDeals: number; totalOrders: number };
const CATS = ['', 'crops', 'livestock', 'tools', 'inputs'];
const CAT_LABEL: Record<string, string> = { '': '🧺 All', crops: '🌽 Crops', livestock: '🐄 Livestock', tools: '🛠️ Tools', inputs: '🧪 Inputs' };

const METHODS = [
  { id: 'MTN_MOMO', label: 'MTN MoMo', hint: 'Yellow SIM · 077/078' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', hint: 'Red SIM · 070/075' },
];

export default function Market() {
  const { user, token } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('new');
  const [drawer, setDrawer] = useState<Product | null>(null);
  const [buying, setBuying] = useState<Product | null>(null);
  const [phone, setPhone] = useState('256771234567');
  const [method, setMethod] = useState('MTN_MOMO');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  const chosen = METHODS.find((m) => m.id === method) ?? METHODS[0];

  async function load() {
    setLoading(true);
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (search.trim()) qs.set('search', search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    try { setProducts(await api(`/products${suffix}`)); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [category, search]);
  useEffect(() => { api('/products/stats').then(setStats).catch(() => {}); }, []);

  const sorted = useMemo(() => {
    const list = [...products];
    if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    if (sort === 'expiring')
      list.sort((a, b) =>
        (a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity) -
        (b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity));
    return list;
  }, [products, sort]);

  async function checkout() {
    if (!buying || !token || paying) return;
    setPaying(true);
    setError('');
    try {
      const data = await api('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({ productId: buying.id, buyerPhone: phone, paymentMethod: method }),
      }, token);
      setResult(data);
      load();
      api('/products/stats').then(setStats).catch(() => {});
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPaying(false);
    }
  }

  if (!user) return null;
  const seller = user.role === 'farmer' || user.role === 'vendor';

  return (
    <main>
      <section className="mesh grain relative overflow-hidden text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
          <p className="mb-2 text-xs font-bold uppercase tracking-[.25em] text-maize-300">Uganda's live harvest market</p>
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl">
            Harvest the deals<br /><span className="text-maize-400">before they rot.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm text-white/75">
            Direct from farmer to boda to your door. Money held in escrow until you confirm delivery.
          </p>
          {stats && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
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

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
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
        <div className="mb-6 flex flex-wrap gap-2">
          {CATS.map((c) => (
            <button
              key={c || 'all'}
              onClick={() => setCategory(c)}
              className={`rounded-full px-4 py-2 text-sm font-bold transition ${category === c ? 'bg-forest-700 text-white shadow-[0_2px_0_#03170d]' : 'bg-surface text-forest-800 ring-1 ring-forest-900/15 hover:bg-forest-700/10'}`}
            >
              {CAT_LABEL[c]}
            </button>
          ))}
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
            {sorted.map((p) => (
              <ProductCard key={p.id} p={p} onBuy={(x) => { setBuying(x); setResult(null); setError(''); }} onOpen={setDrawer} />
            ))}
          </div>
        )}
      </section>

      {drawer && (
        <ProductDrawer p={drawer} onClose={() => setDrawer(null)} onBuy={(x) => { setDrawer(null); setBuying(x); setResult(null); setError(''); }} />
      )}

      {buying && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl animate-rise">
            <h3 className="font-display text-xl font-extrabold">Checkout: {buying.title}</h3>
            <div className="my-4 rounded-xl bg-paper p-4 text-sm">
              <div className="flex justify-between"><span className="text-ink-soft">Unit price</span><b>{buying.price.toLocaleString()} UGX</b></div>
              <div className="mt-1 flex justify-between"><span className="text-ink-soft">Escrow hold</span><b className="text-escrow-700">{buying.price.toLocaleString()} UGX</b></div>
              <div className="mt-1 flex justify-between"><span className="text-ink-soft">Released to farmer on delivery</span><b className="text-forest-700">{Math.round(buying.price * 0.85).toLocaleString()} UGX</b></div>
            </div>

            {!result && (
              <>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">Pay with</p>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setMethod(m.id)}
                      className={`rounded-xl px-3 py-2 text-left text-sm font-bold ring-1 transition ${method === m.id ? 'bg-forest-700 text-white ring-forest-700 shadow-[0_2px_0_#03170d]' : 'bg-paper text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}
                    >
                      {m.label}
                      <span className="block text-[10px] font-semibold opacity-70">{m.hint}</span>
                    </button>
                  ))}
                </div>
                <input
                  className="mb-3 w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Money number (077… / 070… / 256…)"
                />
              </>
            )}

            {error && <p className="mb-3 rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
            {result && (
              <div className="mb-3 rounded-lg bg-leaf-500/15 p-3 text-sm font-bold text-forest-700 ring-1 ring-leaf-500/40">
                ✅ {result.message}
                <span className="mt-1 block text-xs">Ref: {result.paymentResult?.transactionId ?? result.order?.paymentRef}</span>
                <span className="block text-xs text-ink-soft">Network: {chosen.label} · simulated until merchant keys arrive</span>
              </div>
            )}
            <div className="flex gap-3">
              {result ? (
                <Link to="/orders" className="flex-1 rounded-xl bg-forest-700 py-3 text-center font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]">
                  Track this order →
                </Link>
              ) : (
                <button onClick={checkout} disabled={paying || !phone.trim()} className="flex-1 rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none">
                  {paying ? '⏳ Processing…' : `Pay via ${chosen.label}`}
                </button>
              )}
              <button onClick={() => setBuying(null)} className="flex-1 rounded-xl bg-forest-900/10 py-3 font-bold text-forest-800">Close</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}