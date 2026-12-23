import Countdown from './Countdown';

export type Product = {
  id: string; title: string; description: string; price: number; quantity: number;
  category: string; isPerishable: boolean; expiresAt: string | null; fomoMessage: string | null;
  seller?: { name: string };
};

export const CAT_ART: Record<string, { emoji: string; tile: string; label: string }> = {
  crops: { emoji: '🌽', tile: 'from-maize-400 via-leaf-400 to-forest-600', label: 'Crops' },
  livestock: { emoji: '🐄', tile: 'from-clay-500 via-maize-400 to-clay-700', label: 'Livestock' },
  tools: { emoji: '🛠️', tile: 'from-escrow-500 via-forest-600 to-forest-900', label: 'Tools' },
  inputs: { emoji: '🧪', tile: 'from-acid-400 via-leaf-500 to-forest-700', label: 'Inputs' },
};

export function isRotted(p: Product) {
  return !!p.isPerishable && !!p.expiresAt && new Date(p.expiresAt).getTime() <= Date.now();
}

export default function ProductCard({ p, onBuy, onOpen }: { p: Product; onBuy: (p: Product) => void; onOpen: (p: Product) => void }) {
  const art = CAT_ART[p.category] ?? { emoji: '🧺', tile: 'from-leaf-400 to-forest-700', label: p.category };
  const rotted = isRotted(p);
  const stockPct = Math.max(6, Math.min(100, p.quantity));

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_2px_0_rgba(6,43,26,.12),0_14px_34px_-18px_rgba(6,43,26,.45)] ring-1 ring-forest-900/10 transition hover:-translate-y-1 hover:shadow-[0_2px_0_rgba(6,43,26,.12),0_24px_48px_-20px_rgba(6,43,26,.55)] animate-rise">
      <button onClick={() => onOpen(p)} className={`grain relative h-28 bg-gradient-to-br ${art.tile} text-left`}>
        <span className="absolute left-4 top-3 text-5xl drop-shadow-lg transition group-hover:-rotate-6 group-hover:scale-110">{art.emoji}</span>
        <span className="absolute right-3 top-3 rounded-full bg-forest-950/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-maize-300 backdrop-blur">{art.label}</span>
        {rotted && (
          <span className="absolute inset-x-0 bottom-0 bg-rot-600/90 py-1 text-center font-display text-[11px] font-extrabold uppercase tracking-widest text-white">
            Rotted — removed from sale
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-lg font-extrabold leading-tight">{p.title}</h3>
          <button onClick={() => onOpen(p)} className="rounded-full border border-forest-700/30 px-2 py-0.5 text-[11px] font-bold text-forest-700 hover:bg-forest-700 hover:text-white">Details</button>
        </div>
        <p className="line-clamp-2 text-xs text-ink-soft">{p.description}</p>
        <p className="font-display text-2xl font-extrabold text-forest-700">
          {p.price.toLocaleString()} <span className="text-sm font-bold text-ink-soft">UGX</span>
        </p>

        <div>
          <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-wide text-ink-soft">
            <span>Seller: {p.seller?.name ?? '—'}</span><span>{p.quantity} left</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-forest-900/10">
            <div className={`h-full rounded-full ${p.quantity < 15 ? 'bg-rot-500' : 'bg-leaf-500'}`} style={{ width: `${stockPct}%` }} />
          </div>
        </div>

        {p.isPerishable && p.expiresAt && (
          <div className={`rounded-lg px-2.5 py-1.5 text-sm ring-1 ${rotted ? 'bg-rot-600/10 ring-rot-600/30' : 'bg-maize-400/15 ring-maize-500/40'}`}>
            <Countdown target={p.expiresAt} />
          </div>
        )}
        {p.fomoMessage && !rotted && (
          <p className="rounded-lg bg-rot-600/10 px-2.5 py-2 text-[11px] font-bold leading-snug text-rot-700 ring-1 ring-rot-600/25">{p.fomoMessage}</p>
        )}

        <button
          disabled={rotted || p.quantity <= 0}
          onClick={() => onBuy(p)}
          className="mt-auto rounded-xl bg-forest-700 py-3 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] transition hover:bg-forest-600 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:bg-ink-soft/40 disabled:shadow-none"
        >
          {rotted ? 'Deal rotted 🪰' : p.quantity <= 0 ? 'Sold out' : 'Buy now 🛒'}
        </button>
      </div>
    </article>
  );
}