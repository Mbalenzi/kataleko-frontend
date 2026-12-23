import { useEffect, useState } from 'react';

export default function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const diff = new Date(target).getTime() - now;
  if (diff <= 0)
    return <span className="font-display font-extrabold text-rot-600">🪰 EXPIRED — DEAL ROTTED</span>;

  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const cls =
    diff < 3600000 ? 'text-rot-600 animate-pulse-fast' : diff < 6 * 3600000 ? 'text-clay-500' : 'text-forest-700';

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${cls}`}>
      ⏳ {pad(h)}:{pad(m)}:{pad(s)}
      <span className="font-body text-[10px] font-semibold uppercase tracking-wide opacity-70">left</span>
    </span>
  );
}