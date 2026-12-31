import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Overview = {
  gmv: number;
  commission: number;
  deliveryGmv: number;
  salesCommission: number;
  deliveryCommission: number;
  driverPayouts: number;
  platformRevenue: number;
  orderCount: number;
  statusCounts: Record<string, number>;
  usersByRole: Record<string, number>;
  gmvSeries: { day: string; total: number }[];
  rotByCategory: { category: string; total: number; rotted: number; rate: number }[];
  driverLeague: { name: string; deliveries: number; avgHours: number; payouts: number }[];
  recent: { id: string; title: string; buyer: string; seller: string; amount: number; status: string; at: string }[];
};

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Admin() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await api('/admin/overview', {}, token);
      setData(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  if (!token) return null;

  const maxGmv = data ? Math.max(1, ...data.gmvSeries.map((d) => d.total)) : 1;
  const roles = data ? Object.entries(data.usersByRole) : [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">📊 Owner's Cockpit</h1>
        <p className="text-sm text-ink-soft">Platform health, money flow, rot economics, driver performance.</p>
      </div>

      {error && (
        <div className="rounded-xl bg-rot-600/10 p-4 ring-1 ring-rot-600/25">
          <p className="text-sm font-bold text-rot-700">{error}</p>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="mt-3 rounded-xl bg-forest-700 px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]"
          >
            Session expired — log in again
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-shimmer rounded-2xl bg-[linear-gradient(90deg,rgba(6,43,26,.06),rgba(6,43,26,.14),rgba(6,43,26,.06))] bg-[length:400px_100%]" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              [data.gmv.toLocaleString(), 'UGX GMV (delivered)'],
              [data.platformRevenue.toLocaleString(), `UGX platform revenue (sales ${data.salesCommission.toLocaleString()} + delivery ${data.deliveryCommission.toLocaleString()})`],
              [data.driverPayouts.toLocaleString(), 'UGX driver payouts (88% of fares)'],
              [String(data.orderCount), 'total orders'],
              [String(roles.reduce((a, [, n]) => a + n, 0)), 'registered users'],
            ].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-forest-900 p-4 ring-1 ring-maize-400/25">
                <p className="font-display text-2xl font-extrabold text-maize-300">{v}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/60">{l}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
            <h2 className="mb-4 font-display text-lg font-extrabold">GMV — last 14 days</h2>
            <div className="flex h-40 items-end gap-1.5">
              {data.gmvSeries.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[9px] font-bold text-ink-soft">{d.total ? `${Math.round(d.total / 1000)}k` : ''}</span>
                  <div
                    className="w-full rounded-t-md bg-forest-700 transition-all"
                    style={{ height: `${Math.max(2, (d.total / maxGmv) * 100)}%` }}
                  />
                  <span className="text-[8px] font-bold text-ink-soft">{d.day.slice(5)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
            <h2 className="mb-4 font-display text-lg font-extrabold">Rot rate by category</h2>
            <div className="space-y-3">
              {data.rotByCategory.map((r) => (
                <div key={r.category}>
                  <div className="mb-1 flex justify-between text-xs font-bold uppercase tracking-wider">
                    <span className="text-ink-soft">{r.category}</span>
                    <span className={r.rate > 0 ? 'text-rot-600' : 'text-forest-700'}>
                      {r.rotted}/{r.total} rotted · {r.rate}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-forest-900/10">
                    <div className={`h-full rounded-full ${r.rate > 0 ? 'bg-rot-600' : 'bg-forest-700/40'}`} style={{ width: `${r.rate}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <h3 className="mb-2 mt-5 font-display text-sm font-extrabold uppercase tracking-wider text-ink-soft">Orders by status</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(data.statusCounts).map(([k, v]) => (
                <span key={k} className="rounded-full bg-forest-700/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-700/25">
                  {k}: {v}
                </span>
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
              <h2 className="mb-4 font-display text-lg font-extrabold">🏍 Driver league</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">
                    <th className="pb-2">Driver</th>
                    <th className="pb-2">Deliveries</th>
                    <th className="pb-2">Avg hours</th>
                    <th className="pb-2">Payouts</th>
                  </tr>
                </thead>
                <tbody>
                  {data.driverLeague.length === 0 && (
                    <tr><td colSpan={4} className="py-3 text-ink-soft">No completed deliveries yet.</td></tr>
                  )}
                  {data.driverLeague.map((d, i) => (
                    <tr key={d.name} className="border-t border-forest-900/10">
                      <td className="py-2 font-bold">{MEDALS[i] ?? '•'} {d.name}</td>
                      <td className="py-2">{d.deliveries}</td>
                      <td className="py-2">{d.avgHours}</td>
                      <td className="py-2 font-bold text-forest-700">{d.payouts.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3 className="mb-2 mt-5 font-display text-sm font-extrabold uppercase tracking-wider text-ink-soft">Users by role</h3>
              <div className="flex flex-wrap gap-2">
                {roles.map(([k, v]) => (
                  <span key={k} className="rounded-full bg-maize-400/20 px-3 py-1 text-[11px] font-extrabold text-forest-900 ring-1 ring-maize-400/50">
                    {k}: {v}
                  </span>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
              <h2 className="mb-4 font-display text-lg font-extrabold">Latest orders</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">
                    <th className="pb-2">Product</th>
                    <th className="pb-2">Buyer → Seller</th>
                    <th className="pb-2">UGX</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((o) => (
                    <tr key={o.id} className="border-t border-forest-900/10 align-top">
                      <td className="py-2 pr-2 font-bold">{o.title}</td>
                      <td className="py-2 pr-2 text-ink-soft">{o.buyer} → {o.seller}</td>
                      <td className="py-2 pr-2 font-bold text-forest-700">{o.amount.toLocaleString()}</td>
                      <td className="py-2"><span className="rounded-full bg-forest-700/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-forest-800">{o.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      ) : null}
    </main>
  );
}