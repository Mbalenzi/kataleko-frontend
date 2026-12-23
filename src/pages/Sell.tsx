import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ProductCard, { type Product } from '../components/ProductCard';

export default function Sell() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [category, setCategory] = useState('crops');
  const [perishable, setPerishable] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const preview: Product = {
    id: 'preview',
    title: title || 'Your product name',
    description: description || 'Your description appears here.',
    price: Number(price) || 0,
    quantity: Number(quantity) || 0,
    category,
    isPerishable: perishable,
    expiresAt: perishable ? new Date(Date.now() + 86400000).toISOString() : null,
    fomoMessage: perishable ? '⚠️ FLASH HARVEST ALERT: buyers are watching this batch right now!' : null,
    seller: { name: user?.name ?? 'You' },
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/products', {
        method: 'POST',
        body: JSON.stringify({
          title, description,
          price: Number(price),
          quantity: Number(quantity),
          category,
          isPerishable: perishable,
          expiresAt: perishable ? new Date(Date.now() + 24 * 3600 * 1000).toISOString() : undefined,
        }),
      }, token!);
      navigate('/');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2';

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-2">
      <form onSubmit={onSubmit} className="space-y-3 rounded-2xl bg-surface p-6 shadow-[0_2px_0_rgba(6,43,26,.12),0_14px_34px_-18px_rgba(6,43,26,.4)] ring-1 ring-forest-900/10">
        <h1 className="font-display text-2xl font-extrabold">🚜 List a product</h1>
        <p className="text-sm text-ink-soft">Perishable listings get a 24-hour FOMO countdown and auto-rot at expiry.</p>
        {error && <p className="rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
        <input className={field} placeholder="Title (e.g. Gayaza Hass Avocados)" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <textarea className={field} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
        <div className="flex gap-3">
          <input className={field} placeholder="Price (UGX)" type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required />
          <input className={field} placeholder="Stock" type="number" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
        </div>
        <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="crops">🌽 Crops</option>
          <option value="livestock">🐄 Livestock</option>
          <option value="tools">🛠️ Tools</option>
          <option value="inputs">🧪 Farm Inputs</option>
        </select>
        <label className="flex items-center gap-2 text-sm font-bold text-forest-800">
          <input type="checkbox" checked={perishable} onChange={(e) => setPerishable(e.target.checked)} className="h-4 w-4 accent-forest-700" />
          Perishable (24-hour countdown + auto-rot)
        </label>
        <button disabled={busy} className="w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50">
          {busy ? '⏳ Publishing…' : 'Publish to market 🔥'}
        </button>
      </form>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-soft">Live preview</p>
        <div className="pointer-events-none max-w-sm">
          <ProductCard p={preview} onBuy={() => navigate('/')} onOpen={() => navigate('/')} />
        </div>
      </div>
    </main>
  );
}