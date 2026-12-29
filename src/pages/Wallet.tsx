import { useEffect, useMemo, useRef, useState } from 'react';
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

type Toast = { id: number; text: string; undo?: () => void };

const NETWORKS = [
  { id: 'MTN_MOMO', label: 'MTN MoMo', hint: 'Yellow SIM · 077/078', dot: '#ffcb05' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', hint: 'Red SIM · 070/075', dot: '#e4002b' },
];
const OWNER = 'admin@kataleko.ug';
const PREF_KEY = 'kataleko.payout.prefs';
const QUICK = [5000, 10000, 25000, 50000];

function readPrefs(): { network?: string; phone?: string } {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return {};
    const v = JSON.parse(raw);
    return typeof v === 'object' && v !== null ? v : {};
  } catch {
    return {};
  }
}
function phoneOk(raw: string): boolean {
  return /^(\+?256|0)7\d{8}$/.test(raw.replace(/[\s-]/g, ''));
}
function netLabel(id: string): string {
  return NETWORKS.find((n) => n.id === id)?.label ?? id;
}
function netDot(id: string): string {
  return NETWORKS.find((n) => n.id === id)?.dot ?? '#0a6640';
}
function chip(status: string): string {
  if (status === 'PAID') return 'bg-leaf-500/15 text-forest-700 ring-leaf-500/40';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'bg-rot-600/10 text-rot-700 ring-rot-600/30';
  return 'bg-maize-400/20 text-forest-900 ring-maize-400/50';
}
function fmtWhen(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

const CSS = `
.wlt-scroll{scrollbar-color:#0a6640 #ece7da;scrollbar-width:thin;}
.wlt-scroll::-webkit-scrollbar{width:8px;height:8px;}
.wlt-scroll::-webkit-scrollbar-track{background:#ece7da;}
.wlt-scroll::-webkit-scrollbar-thumb{background:#0a6640;border-radius:8px;border:2px solid #ece7da;}
.wlt-scroll::-webkit-scrollbar-thumb:hover{background:#084d31;}
@keyframes wlt-rise{from{opacity:0;transform:translateY(12px);}to{opacity:1;transform:none;}}
@keyframes wlt-pop{0%{transform:scale(.7);opacity:0;}70%{transform:scale(1.06);}100%{transform:scale(1);opacity:1;}}
@keyframes wlt-pulse{0%,100%{opacity:1;}50%{opacity:.4;}}
@keyframes wlt-spin{to{transform:rotate(360deg);}}
.wlt-rise{animation:wlt-rise .45s cubic-bezier(.2,.7,.2,1) both;}
.wlt-pop{animation:wlt-pop .4s cubic-bezier(.2,.7,.2,1) both;}
.wlt-live{animation:wlt-pulse 1.6s ease-in-out infinite;}
.wlt-spin{animation:wlt-spin .8s linear infinite;}
`;

export default function Wallet() {
  const { user, token } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [mine, setMine] = useState<Withdrawal[]>([]);
  const [queue, setQueue] = useState<Withdrawal[]>([]);
  const [amount, setAmount] = useState('');
  const [network, setNetwork] = useState<string>(() => readPrefs().network ?? 'MTN_MOMO');
  const [phone, setPhone] = useState<string>(() => readPrefs().phone ?? '256771234567');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState('');
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [copied, setCopied] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'PAID' | 'CLOSED'>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const toastId = useRef(0);

  const owner = user?.email === OWNER;
  const shownBalance = balance ?? user?.wallet?.balance ?? 0;

  function pushToast(text: string, undo?: () => void) {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, undo }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }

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

  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ network, phone }));
    } catch { /* private mode */ }
  }, [network, phone]);

  const visibleMine = useMemo(() => {
    if (filter === 'ALL') return mine;
    if (filter === 'PENDING') return mine.filter((w) => w.status === 'PENDING');
    if (filter === 'PAID') return mine.filter((w) => w.status === 'PAID');
    return mine.filter((w) => w.status === 'REJECTED' || w.status === 'CANCELLED');
  }, [mine, filter]);

  const totals = useMemo(() => {
    const paid = mine.filter((w) => w.status === 'PAID').reduce((s, w) => s + w.amount, 0);
    const held = mine.filter((w) => w.status === 'PENDING').reduce((s, w) => s + w.amount, 0);
    return { paid, held };
  }, [mine]);

  const amt = Number(amount);
  const validPhone = phoneOk(phone);
  const canRequest = !!amount && amt >= 1000 && amt <= shownBalance && validPhone && !busy;

  async function refresh() {
    setRefreshing(true);
    setError('');
    try {
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function request() {
    if (!token || !canRequest) return;
    setBusy(true);
    setError('');
    const optimistic: Withdrawal = {
      id: `tmp_${Date.now()}`,
      amount: amt,
      network,
      phone,
      status: 'PENDING',
      reference: null,
      createdAt: new Date().toISOString(),
      processedAt: null,
    };
    setMine((m) => [optimistic, ...m]);
    setBalance((b) => (b ?? shownBalance) - amt);
    try {
      await api('/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount: amt, network, phone }),
      }, token);
      pushToast(`${amt.toLocaleString()} UGX held for ${netLabel(network)} — awaiting owner approval.`);
      setAmount('');
      await load();
    } catch (e: any) {
      setMine((m) => m.filter((w) => w.id !== optimistic.id));
      setBalance((b) => (b ?? 0) + amt);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(w: Withdrawal) {
    if (!token || acting) return;
    setActing(w.id);
    setError('');
    setMine((m) => m.map((x) => (x.id === w.id ? { ...x, status: 'CANCELLED' } : x)));
    setBalance((b) => (b ?? 0) + w.amount);
    try {
      await api(`/withdrawals/${w.id}/cancel`, { method: 'POST' }, token);
      pushToast(`Cancelled — ${w.amount.toLocaleString()} UGX returned to your balance.`, () => {
        void reRequest(w);
      });
      await load();
    } catch (e: any) {
      setMine((m) => m.map((x) => (x.id === w.id ? { ...x, status: w.status } : x)));
      setBalance((b) => (b ?? 0) - w.amount);
      setError(e.message);
    } finally {
      setActing('');
    }
  }

  async function reRequest(w: Withdrawal) {
    if (!token) return;
    setError('');
    try {
      await api('/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount: w.amount, network: w.network, phone: w.phone }),
      }, token);
      pushToast(`Re-requested ${w.amount.toLocaleString()} UGX to ${netLabel(w.network)}.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function act(id: string, action: 'approve' | 'reject') {
    if (!token || acting) return;
    setActing(id);
    setError('');
    const prev = queue;
    setQueue((q) => q.filter((w) => w.id !== id));
    try {
      await api(`/withdrawals/${id}/${action}`, { method: 'POST' }, token);
      pushToast(action === 'approve' ? 'Disbursed — reference issued to the farmer.' : 'Rejected — funds refunded to the farmer instantly.');
      await load();
    } catch (e: any) {
      setQueue(prev);
      setError(e.message);
    } finally {
      setActing('');
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      window.setTimeout(() => setCopied(''), 1500);
    } catch { /* clipboard unavailable */ }
  }

  if (!user) return null;

  return (
    <main className="wlt-scroll mx-auto max-w-4xl space-y-6 px-4 py-6">
      <style>{CSS}</style>

      <div className="wlt-rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold">💰 Wallet & Cash-out</h1>
          <p className="text-sm text-ink-soft">Escrow releases land here. Withdraw to your mobile money number.</p>
        </div>
        <button
          onClick={() => { void refresh(); }}
          disabled={refreshing}
          className="rounded-full bg-forest-900/10 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-900/15 transition hover:bg-forest-900/20 disabled:opacity-60"
        >
          <span className={`inline-block ${refreshing ? 'wlt-spin' : ''}`}>⟳</span> {refreshing ? 'Syncing…' : 'Sync ledger'}
        </button>
      </div>

      <div className="wlt-rise relative overflow-hidden rounded-2xl bg-forest-900 p-5 text-white ring-1 ring-maize-400/25" style={{ animationDelay: '60ms' }}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-maize-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-leaf-500/15 blur-2xl" />
        <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Available balance</p>
        <p className="font-display text-4xl font-extrabold tabular-nums text-maize-300">{shownBalance.toLocaleString()} UGX</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">Held in requests: {totals.held.toLocaleString()} UGX</span>
          <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">Paid out all-time: {totals.paid.toLocaleString()} UGX</span>
          {balance === null && <span className="rounded-full bg-maize-400/20 px-3 py-1 text-maize-300 ring-1 ring-maize-400/40">provisional — ledger syncing</span>}
        </div>
      </div>

      {error && (
        <div className="wlt-pop flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rot-600/10 p-3 text-sm font-bold text-rot-700 ring-1 ring-rot-600/25">
          <span>{error}</span>
          <button onClick={() => { void refresh(); }} className="rounded-lg bg-rot-600 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white">Retry</button>
        </div>
      )}

      <section className="wlt-rise rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10" style={{ animationDelay: '120ms' }}>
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
              <span className="block text-[10px] font-semibold opacity-70">{n.hint}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="Amount (min 1,000 UGX)"
              inputMode="numeric"
              className="w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <button key={q} onClick={() => setAmount(String(q))} className={`rounded-full px-3 py-1 text-[11px] font-extrabold ring-1 transition ${amt === q ? 'bg-maize-400 text-forest-950 ring-maize-400' : 'bg-paper text-forest-800 ring-forest-900/15 hover:bg-maize-400/30'}`}>
                  {q.toLocaleString()}
                </button>
              ))}
              <button onClick={() => setAmount(String(Math.floor(shownBalance)))} className="rounded-full bg-forest-700 px-3 py-1 text-[11px] font-extrabold text-white ring-1 ring-forest-700 hover:bg-forest-800">
                Max
              </button>
            </div>
          </div>
          <div>
            <input
              value={phone}
              onChange={(e) => { setPhone(e.target.value); setPhoneTouched(true); }}
              onBlur={() => setPhoneTouched(true)}
              placeholder="Mobile money number (077… / 256…)"
              inputMode="tel"
              className="w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2"
            />
            <p className={`mt-1 text-xs font-bold ${validPhone ? 'text-forest-700' : 'text-rot-600'}`}>
              {validPhone ? `✓ ${netLabel(network)} will receive this payout` : phoneTouched ? 'Use a Uganda mobile number: 077… / 070… or 2567…' : ' '}
            </p>
          </div>
        </div>
        <button
          onClick={() => { void request(); }}
          disabled={!canRequest}
          className="mt-3 w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50 disabled:shadow-none"
        >
          {busy ? '⏳ Holding funds…' : amt > shownBalance ? 'Amount exceeds balance' : 'Request cash-out'}
        </button>
        <p className="mt-2 text-xs font-bold text-ink-soft">
          Funds are held the moment you request. Cancel or rejected requests refund instantly. Paid requests carry a disbursement reference.
        </p>
      </section>

      {owner && (
        <section className="wlt-rise rounded-2xl bg-surface p-5 ring-1 ring-maize-400/40" style={{ animationDelay: '180ms' }}>
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold">
            <span className={`inline-block h-2 w-2 rounded-full ${queue.length ? 'wlt-live bg-rot-600' : 'bg-leaf-500'}`} />
            Owner approval queue ({queue.length})
          </h2>
          {queue.length === 0 && <p className="text-sm text-ink-soft">No pending withdrawals. The ledger is clean.</p>}
          <div className="space-y-3">
            {queue.map((w) => (
              <div key={w.id} className="wlt-rise flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
                <div className="text-sm">
                  <p className="font-bold">{w.user?.name ?? 'Seller'} · {w.amount.toLocaleString()} UGX</p>
                  <p className="text-xs text-ink-soft">
                    <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: netDot(w.network) }} />
                    {netLabel(w.network)} · {w.phone} · {fmtWhen(w.createdAt)}
                  </p>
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

      <section className="wlt-rise rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10" style={{ animationDelay: '240ms' }}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">Your withdrawal history</h2>
          <div className="flex gap-1.5">
            {(['ALL', 'PENDING', 'PAID', 'CLOSED'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider ring-1 transition ${filter === f ? 'bg-forest-700 text-white ring-forest-700' : 'bg-paper text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}>
                {f}
              </button>
            ))}
          </div>
        </div>
        {visibleMine.length === 0 && (
          <p className="text-sm text-ink-soft">
            {mine.length === 0 ? 'No withdrawals yet. Deliver orders to earn escrow releases.' : 'Nothing matches this filter.'}
          </p>
        )}
        <div className="space-y-2">
          {visibleMine.map((w) => (
            <div key={w.id} className="wlt-rise flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper p-3 text-sm ring-1 ring-forest-900/10">
              <div>
                <p className="font-bold">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: netDot(w.network) }} />
                  {w.amount.toLocaleString()} UGX · {netLabel(w.network)}
                </p>
                <p className="text-xs text-ink-soft">
                  {fmtWhen(w.createdAt)}
                  {w.reference && (
                    <>
                      {' · Ref '}
                      <button onClick={() => { void copy(w.reference as string); }} className="font-bold underline decoration-dotted">
                        {copied === w.reference ? 'copied ✓' : w.reference}
                      </button>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {w.status === 'PENDING' && (
                  <button
                    onClick={() => { void cancel(w); }}
                    disabled={acting === w.id}
                    className="rounded-lg bg-rot-600/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rot-700 ring-1 ring-rot-600/30 hover:bg-rot-600/20 disabled:opacity-50"
                  >
                    {acting === w.id ? '…' : 'Cancel'}
                  </button>
                )}
                <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${chip(w.status)}`}>{w.status}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className="wlt-pop pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-forest-950 px-4 py-3 text-sm font-bold text-white shadow-2xl ring-1 ring-maize-400/30">
            <span>{t.text}</span>
            {t.undo && (
              <button onClick={() => { t.undo?.(); setToasts((x) => x.filter((y) => y.id !== t.id)); }} className="shrink-0 rounded-lg bg-maize-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-forest-950">
                Undo
              </button>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}