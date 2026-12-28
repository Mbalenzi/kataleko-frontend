import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type DayTotal = { day: string; total: number };
type RotRow = { category: string; total: number; rotted: number; rate: number };
type DriverRow = { name: string; deliveries: number; avgHours: number };
type RecentRow = {
  id: string;
  title: string;
  buyer: string;
  seller: string;
  amount: number;
  status: string;
  at: string;
};
type Overview = {
  gmv: number;
  commission: number;
  orderCount: number;
  statusCounts: Record<string, number>;
  usersByRole: Record<string, number>;
  gmvSeries: DayTotal[];
  rotByCategory: RotRow[];
  driverLeague: DriverRow[];
  recent: RecentRow[];
};

const OWNER = 'admin@kataleko.ug';

export default function Admin() {
  const auth = useAuth();
  const token = auth.token;
  const user = auth.user;
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    setError('');
    api('/admin/overview', {}, token)
      .then((res: Overview) => setData(res))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load cockpit'));
  }, [token]);

  if (!user) return null;

  if (user.email !== OWNER) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🔐</p>
        <h1 className="mt-3 font-display text-2xl font-extrabold">Owner access only</h1>
        <p className="mt-2 text-sm text-ink-soft">The cockpit is reserved for the platform owner.</p>
      </main>
    );
  }

  const series: DayTotal[] = data ? data.gmvSeries : [];
  const rot: RotRow[] = data ? data.rotByCategory : [];
  const league: DriverRow[] = data ? data.driverLeague : [];
  const recent: RecentRow[] = data ? data.recent : [];
  const statuses: [string, number][] = data ? Object.entries(data.statusCounts) : [];
  const roles: [string, number][] = data ? Object.entries(data.usersByRole) : [];

  let max = 1;
  for (const d of series) if (d.total > max) max = d.total;
  let userCount = 0;
  for (const r of roles) userCount += r[1];

  const tiles = [
    { value: data ? data.gmv.toLocaleString() : '0', label: 'UGX GMV (delivered)' },
    { value: data ? data.commission.toLocaleString() : '0', label: 'UGX commission (15%)' },
    { value: data ? String(data.orderCount) : '0', label: 'total orders' },
    { value: String(userCount), label: 'registered users' },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">📊 Owner's Cockpit</h1>
        <p className="text-sm text-ink-soft">Platform health, money flow, rot economics, driver performance.</p>
      </div>

      {error && (
        <div className="rounded-lg bg-rot-600/10 p-4 text-sm font-bold text-rot-700">
          <p>{error}</p>
          {/token/i.test(error) && (
            <button
              onClick={() => {
                localStorage.clear();
                window.location.href = '/login';
              }}
              className="mt-3 rounded-xl bg-forest-700 px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]"
            >
              Session expired — log in again
            </button>
          )}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl bg-forest-900 p-4 text-white ring-1 ring-maize-400/25">
                <p className="font-display text-2xl font-extrabold text-maize-300">{t.value}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">{t.label}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
            <h2 className="mb-3 font-display text-lg font-extrabold">GMV — last 14 days</h2>
            <svg viewBox="0 0 560 170" className="w-full">
              {series.map((d, i) => {
                const h = Math.round((d.total / max) * 130);
                return (
                  <g key={d.day}>
                    <rect x={i * 40 + 8} y={140 - h} width={24} height={Math.max(h, 2)} rx={4} fill={d.total ? '#0a6640' : '#0a664022'} />
                    <text x={i * 40 + 20} y={158} textAnchor="middle" fontSize={8} fill="#47584b">
                      {d.day.slice(5)}
                    </text>
                    {d.total > 0 && (
                      <text x={i * 40 + 20} y={132 - h} textAnchor="middle" fontSize={8} fontWeight={700} fill="#0a6640">
                        {(d.total / 1000).toFixed(0)}k
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
              <h2 className="mb-3 font-display text-lg font-extrabold">Rot rate by category</h2>
              {rot.map((r) => (
                <div key={r.category} className="mb-3">
                  <div className="mb-1 flex justify-between text-xs font-bold">
                    <span className="uppercase tracking-wide text-ink-soft">{r.category}</span>
                    <span className={r.rate > 40 ? 'text-rot-600' : 'text-forest-700'}>
                      {r.rotted}/{r.total} rotted · {r.rate}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-forest-900/10">
                    <div
                      className={`h-full ${r.rate > 40 ? 'bg-rot-500' : 'bg-leaf-500'}`}
                      style={{ width: `${r.rate}%` }}
                    />
                  </div>
                </div>
              ))}
              <h2 className="mb-2 mt-5 font-display text-lg font-extrabold">Orders by status</h2>
              <div className="flex flex-wrap gap-2">
                {statuses.map((s) => (
                  <span key={s[0]} className="rounded-full bg-paper px-3 py-1 text-xs font-bold text-forest-800 ring-1 ring-forest-900/10">
                    {s[0].replace(/_/g, ' ')}: {s[1]}
                  </span>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
              <h2 className="mb-3 font-display text-lg font-extrabold">🏍️ Driver league</h2>
              {league.length === 0 && <p className="text-sm text-ink-soft">No delivered orders with drivers yet.</p>}
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                    <th className="pb-2">Driver</th>
                    <th className="pb-2">Deliveries</th>
                    <th className="pb-2">Avg hours</th>
                  </tr>
                </thead>
                <tbody>
                  {league.map((d, i) => (
                    <tr key={d.name} className="border-t border-forest-900/10">
                      <td className="py-2 font-bold">
                        {i === 0 ? '🥇 ' : i === 1 ? '🥈 ' : i === 2 ? '🥉 ' : ''}
                        {d.name}
                      </td>
                      <td className="py-2">{d.deliveries}</td>
                      <td className="py-2">{d.avgHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h2 className="mb-2 mt-5 font-display text-lg font-extrabold">Users by role</h2>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => (
                  <span key={r[0]} className="rounded-full bg-paper px-3 py-1 text-xs font-bold text-forest-800 ring-1 ring-forest-900/10">
                    {r[0]}: {r[1]}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <section className="rounded-2xl bg-surface p-5 ring-1 ring-forest-900/10">
            <h2 className="mb-3 font-display text-lg font-extrabold">Latest orders</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                    <th className="pb-2">Product</th>
                    <th className="pb-2">Buyer → Seller</th>
                    <th className="pb-2">UGX</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id} className="border-t border-forest-900/10">
                      <td className="py-2 font-bold">{o.title}</td>
                      <td className="py-2 text-ink-soft">
                        {o.buyer} → {o.seller}
                      </td>
                      <td className="py-2 font-bold text-forest-700">{o.amount.toLocaleString()}</td>
                      <td className="py-2 text-xs font-bold uppercase">{o.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}