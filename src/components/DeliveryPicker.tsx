import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

export type DeliveryQuote = {
  vehicle: string;
  label: string;
  emoji: string;
  note: string;
  fits: boolean;
  maxKg: number;
  roadKm: number;
  billableKg: number;
  baseFee: number;
  distanceFee: number;
  weightFee: number;
  urgencyMult: number;
  fuelMult: number;
  weatherMult: number;
  total: number;
  driverEarnings: number;
  platformFee: number;
  etaMinutes: number;
};

type QuoteRes = {
  pickup: { lat: number; lng: number };
  dropoff: { lat: number; lng: number };
  roadKm: number;
  billableKg: number;
  factors: { urgencyMult: number; fuelMult: number; weatherMult: number };
  quotes: DeliveryQuote[];
};

const URGENCIES = [
  { id: 'ECONOMY', label: 'Economy', mult: '×0.7', hint: 'flexible timing' },
  { id: 'STANDARD', label: 'Standard', mult: '×1.0', hint: 'normal dispatch' },
  { id: 'EXPRESS', label: 'Express', mult: '×1.5', hint: 'ride now' },
];

type Props = {
  token: string;
  productId: string;
  urgency: string;
  onUrgency: (u: string) => void;
  dropoff: { lat: number; lng: number };
  onDropoff: (d: { lat: number; lng: number }) => void;
  value: DeliveryQuote | null;
  onChange: (q: DeliveryQuote | null) => void;
};

export default function DeliveryPicker({ token, productId, urgency, onUrgency, dropoff, onDropoff, value, onChange }: Props) {
  const [data, setData] = useState<QuoteRes | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      setLoading(true);
      setError('');
      api(
        '/pricing/quote',
        {
          method: 'POST',
          body: JSON.stringify({ productId, dropoffLat: dropoff.lat, dropoffLng: dropoff.lng, urgency }),
        },
        token,
      )
        .then((res: QuoteRes) => {
          if (!alive) return;
          setData(res);
          const match = res.quotes.find((q) => q.vehicle === valueRef.current?.vehicle) ?? null;
          onChange(match);
        })
        .catch((e: any) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 350);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [productId, dropoff.lat, dropoff.lng, urgency, token]);

  function locate() {
    if (!navigator.geolocation) {
      setError('Location unavailable on this device — type the coordinates instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        onDropoff({
          lat: Math.round(pos.coords.latitude * 10000) / 10000,
          lng: Math.round(pos.coords.longitude * 10000) / 10000,
        }),
      () => setError('Location permission denied — type the coordinates instead.'),
    );
  }

  return (
    <div className="mt-4 rounded-xl bg-paper p-3 ring-1 ring-forest-900/10">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">🚚 Delivery — priced live</p>
        {loading && <span className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">pricing…</span>}
      </div>

      <div className="mb-2 grid grid-cols-3 gap-1.5">
        {URGENCIES.map((u) => (
          <button
            key={u.id}
            onClick={() => onUrgency(u.id)}
            className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-bold ring-1 transition ${urgency === u.id ? 'bg-forest-700 text-white ring-forest-700' : 'bg-white text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}
          >
            {u.label} <span className="opacity-70">{u.mult}</span>
            <span className="block text-[9px] font-semibold opacity-70">{u.hint}</span>
          </button>
        ))}
      </div>

      <div className="mb-2 grid grid-cols-2 gap-1.5">
        <input
          value={dropoff.lat}
          onChange={(e) => onDropoff({ ...dropoff, lat: Number(e.target.value) || 0 })}
          inputMode="decimal"
          className="rounded-lg border border-forest-900/15 bg-white px-2 py-1.5 text-xs outline-none ring-forest-600/40 focus:ring-2"
          placeholder="Drop-off latitude"
        />
        <input
          value={dropoff.lng}
          onChange={(e) => onDropoff({ ...dropoff, lng: Number(e.target.value) || 0 })}
          inputMode="decimal"
          className="rounded-lg border border-forest-900/15 bg-white px-2 py-1.5 text-xs outline-none ring-forest-600/40 focus:ring-2"
          placeholder="Drop-off longitude"
        />
      </div>
      <button
        onClick={locate}
        className="mb-2 rounded-lg bg-white px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-forest-800 ring-1 ring-forest-900/15 hover:bg-forest-700/10"
      >
        📍 Use my location
      </button>

      {error && <p className="mb-2 rounded-lg bg-rot-600/10 p-2 text-xs font-bold text-rot-700">{error}</p>}

      {data && (
        <>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
            {data.roadKm} km road · {data.billableKg} kg billable · fuel ×{data.factors.fuelMult} · weather ×{data.factors.weatherMult}
          </p>
          <div className="space-y-1.5">
            {data.quotes.map((q) => (
              <button
                key={q.vehicle}
                disabled={!q.fits}
                onClick={() => {
                  if (value?.vehicle === q.vehicle) {
                    setOpen(!open);
                  } else {
                    onChange(q);
                    setOpen(true);
                  }
                }}
                className={`w-full rounded-lg px-3 py-2 text-left ring-1 transition disabled:opacity-45 ${value?.vehicle === q.vehicle ? 'bg-forest-700 text-white ring-forest-700 shadow-[0_2px_0_#03170d]' : 'bg-white text-forest-800 ring-forest-900/15 hover:bg-forest-700/10'}`}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-bold">
                  <span>{q.emoji} {q.label}</span>
                  <span className="tabular-nums">{q.total.toLocaleString()} UGX</span>
                </span>
                <span className={`block text-[10px] font-semibold ${value?.vehicle === q.vehicle ? 'text-white/75' : 'text-ink-soft'}`}>
                  {q.fits
                    ? `ETA ~${q.etaMinutes} min · driver earns ${q.driverEarnings.toLocaleString()}`
                    : `Over max ${q.maxKg.toLocaleString()} kg — choose bigger`}
                </span>
              </button>
            ))}
          </div>

          {value && open && (
            <div className="mt-2 rounded-lg bg-white p-3 text-[11px] ring-1 ring-forest-900/10">
              <p className="mb-1 font-extrabold uppercase tracking-wider text-ink-soft">Why this price</p>
              <div className="flex justify-between"><span>Base fee</span><b>{value.baseFee.toLocaleString()}</b></div>
              <div className="flex justify-between"><span>Distance {value.roadKm} km</span><b>+{value.distanceFee.toLocaleString()}</b></div>
              <div className="flex justify-between"><span>Weight {value.billableKg} kg</span><b>+{value.weightFee.toLocaleString()}</b></div>
              <div className="flex justify-between"><span>Urgency / fuel / weather</span><b>×{value.urgencyMult} ×{value.fuelMult} ×{value.weatherMult}</b></div>
              <div className="mt-1 flex justify-between border-t border-forest-900/10 pt-1"><span className="text-ink-soft">Driver keeps 88%</span><b className="text-forest-700">{value.driverEarnings.toLocaleString()}</b></div>
              <div className="flex justify-between"><span className="text-ink-soft">Platform keeps 12%</span><b className="text-ink-soft">{value.platformFee.toLocaleString()}</b></div>
            </div>
          )}
        </>
      )}
    </div>
  );
}