import Countdown from './Countdown';
import { CAT_ART, isRotted, type Product } from './ProductCard';

export default function ProductDrawer({ p, onClose, onBuy }: { p: Product; onClose: () => void; onBuy: (p: Product) => void }) {
  const art = CAT_ART[p.category] ?? { emoji: '🧺', tile: 'from-leaf-400 to-forest-700', label: p.category };
  const rotted = isRotted(p);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-forest-950/60 backdrop-blur-sm" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface shadow-2xl animate-rise">
        <div className={`grain relative h-40 bg-gradient-to-br ${art.tile}`}>
          <span className="absolute left-6 top-6 text-7xl drop-shadow-xl animate-float">{art.emoji}</span>
          <button onClick={onClose} className="absolute right-4 top-4 rounded-full bg-forest-950/70 px-3 py-1 font-bold text-white">✕</button>
        </div>
        <div className="flex flex-col gap-3 p-6">
          <span className="w-fit rounded-full bg-forest-700/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-forest-700">{art.label}</span>
          <h2 className="font-display text-2xl font-extrabold">{p.title}</h2>
          <p className="text-sm text-ink-soft">{p.description}</p>
          <p className="font-display text-3xl font-extrabold text-forest-700">{p.price.toLocaleString()} UGX</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-paper p-3"><dt className="text-[10px] font-bold uppercase text-ink-soft">Seller</dt><dd className="font-bold">{p.seller?.name ?? '—'}</dd></div>
            <div className="rounded-xl bg-paper p-3"><dt className="text-[10px] font-bold uppercase text-ink-soft">Stock</dt><dd className="font-bold">{p.quantity} units</dd></div>
          </dl>
          {p.isPerishable && p.expiresAt && (
            <div className="rounded-xl bg-maize-400/15 p-3 ring-1 ring-maize-500/40"><Countdown target={p.expiresAt} /></div>
          )}
          {p.fomoMessage && <p className="rounded-xl bg-rot-600/10 p-3 text-xs font-bold text-rot-700 ring-1 ring-rot-600/25">{p.fomoMessage}</p>}
          <div className="rounded-xl bg-escrow-500/10 p-3 text-xs text-escrow-700 ring-1 ring-escrow-500/30">
            🔒 Your money sits in Kataleko escrow until you confirm delivery. Then the farmer gets paid, minus 15% platform commission.
          </div>
          <button
            disabled={rotted || p.quantity <= 0}
            onClick={() => onBuy(p)}
            className="rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:bg-ink-soft/40 disabled:shadow-none"
          >
            {rotted ? 'Deal rotted 🪰' : 'Buy now 🛒'}
          </button>
        </div>
      </aside>
    </div>
  );
}