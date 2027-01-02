import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Live = {
  orderId: string;
  status: string;
  productTitle: string;
  vehicleType: string | null;
  driverName: string | null;
  driverRating: number | null;
  leg: string;
  arrived: boolean;
  progress: number;
  etaMinutes: number | null;
  distToPickup: number | null;
  distToDropoff: number | null;
  pickup: { lat: number; lng: number };
  dropoff: { lat: number; lng: number } | null;
  driverPos: { lat: number; lng: number } | null;
  contacts: { role: string; name: string; phone: string | null }[];
};

const LEG_COPY: Record<string, { emoji: string; title: string; sub: string }> = {
  WAITING: { emoji: '⏳', title: 'Waiting for a driver', sub: 'The ring chain is still finding wheels for this order.' },
  TO_PICKUP: { emoji: '🧭', title: 'Driver heading to the farm', sub: 'Moving to the pickup point to collect the goods.' },
  TO_DROPOFF: { emoji: '📦', title: 'Loaded — heading to the buyer', sub: 'Goods picked up. The driver is now coming to the drop-off.' },
  ARRIVED: { emoji: '🚪', title: "At the buyer's door", sub: 'The order has reached the drop-off point.' },
};

function mapsUrl(p: { lat: number; lng: number } | null): string {
  return p ? `https://www.google.com/maps?q=${p.lat},${p.lng}` : '#';
}

export default function Track() {
  const { orderId } = useParams();
  const { user, token } = useAuth();
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !orderId) return;
    let alive = true;
    const pull = () =>
      api(`/dispatch/live/${orderId}`, {}, token)
        .then((res: Live) => { if (alive) { setLive(res); setError(''); } })
        .catch((e: any) => { if (alive) setError(e.message); });
    pull();
    const id = window.setInterval(pull, 4000);
    return () => { alive = false; window.clearInterval(id); };
  }, [token, orderId]);

  if (!user) return null;
  const copy = LEG_COPY[live?.leg ?? 'WAITING'] ?? LEG_COPY.WAITING;

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">📍 Live tracking</h1>
          <p className="text-sm text-ink-soft">{live?.productTitle ?? 'Loading order…'}</p>
        </div>
        <Link to="/orders" className="rounded-full bg-forest-900/10 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-900/15">
          ← Orders
        </Link>
      </div>

      {error && <p className="rounded-lg bg-rot-600/10 p-3 text-sm font-bold text-rot-700 ring-1 ring-rot-600/25">{error}</p>}

      {live && (
        <>
          {live.arrived && (
            <div className="rounded-2xl bg-maize-400/25 p-4 ring-1 ring-maize-400/60">
              <p className="font-display text-lg font-extrabold text-forest-900">
                🚪 {user.role === 'buyer' ? 'Your order is at your door!' : user.role === 'driver' ? 'You have arrived — hand over the goods.' : 'The order reached the buyer!'}
              </p>
              <p className="text-sm font-bold text-forest-800">Confirm delivery releases the farmer's payment and the driver's fare.</p>
            </div>
          )}

          <div className="rounded-2xl bg-forest-900 p-5 text-white ring-1 ring-maize-400/25">
            <p className="flex items-center gap-2 font-display text-lg font-extrabold text-maize-300">
              <span className="text-2xl">{copy.emoji}</span> {copy.title}
            </p>
            <p className="mt-1 text-sm text-white/75">{copy.sub}</p>
            {live.driverName && (
              <p className="mt-2 text-xs font-bold uppercase tracking-wider text-white/60">
                🛵 {live.driverName}{live.driverRating != null ? ` · ★${live.driverRating.toFixed(1)}` : ' · ★ new'} · {live.vehicleType ?? 'vehicle'}
              </p>
            )}
            <div className="mt-4 h-2 rounded-full bg-white/15">
              <div className="h-full rounded-full bg-maize-400 transition-all duration-1000" style={{ width: `${live.progress}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-white/60">
              <span>Pickup</span>
              <span>{live.progress}% · {live.etaMinutes != null ? `${live.etaMinutes} min ETA` : 'ETA pending'}</span>
              <span>Drop-off</span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ['🌾 Pickup (farm)', live.pickup, live.distToPickup],
              ['🏠 Drop-off', live.dropoff, live.distToDropoff],
              ['🛵 Driver now', live.driverPos, null],
            ] as [string, { lat: number; lng: number } | null, number | null][]).map(([label, pos, dist]) => (
              <div key={label} className="rounded-xl bg-surface p-3 ring-1 ring-forest-900/10">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-soft">{label}</p>
                <p className="mt-1 font-mono text-xs font-bold">
                  {pos ? `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}` : 'no ping yet'}
                </p>
                {dist != null && <p className="text-[11px] font-bold text-forest-700">{dist} km away</p>}
                {pos && (
                  <a href={mapsUrl(pos)} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-lg bg-forest-700 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d]">
                    Open in Maps →
                  </a>
                )}
              </div>
            ))}
          </div>

          {live.contacts.length > 0 && (
            <div className="rounded-2xl bg-surface p-4 ring-1 ring-forest-900/10">
              <h2 className="mb-3 font-display text-lg font-extrabold">📞 Direct line</h2>
              <div className="space-y-2">
                {live.contacts.map((c) => (
                  <div key={c.role} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
                    <div>
                      <p className="text-sm font-bold capitalize">{c.role} · {c.name}</p>
                      <p className="text-xs text-ink-soft">{c.phone ?? 'no number on file'}</p>
                    </div>
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="rounded-lg bg-forest-700 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_#03170d]">
                        📞 Call
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs font-bold text-ink-soft">Numbers unlock only after a driver accepts — before that, nobody's phone exists to anyone.</p>
            </div>
          )}
        </>
      )}
    </main>
  );
}