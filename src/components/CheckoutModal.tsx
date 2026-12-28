import { useState } from 'react';
import { Link } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL as string;

const METHODS = [
  { id: 'MTN_MOMO', label: 'MTN MoMo', hint: 'Yellow SIM' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', hint: 'Red SIM' },
];

type Props = {
  product: { id: string; title: string; price: number };
  token: string;
  onClose: () => void;
  onDone: () => void;
};

export default function CheckoutModal({ product, token, onClose, onDone }: Props) {
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState('MTN_MOMO');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const chosen = METHODS.find((m) => m.id === method) ?? METHODS[0];
  const released = Math.round(product.price * 0.85);

  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${API}/orders/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ productId: product.id, buyerPhone: phone, paymentMethod: method }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message ?? 'Checkout failed');
      setResult(data);
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl ring-1 ring-forest-900/10">
        <h2 className="font-display text-xl font-extrabold">Checkout: {product.title}</h2>

        <div className="mt-4 space-y-1 rounded-xl bg-paper p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-soft">Unit price</span>
            <span className="font-bold">{product.price.toLocaleString()} UGX</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-soft">Escrow hold</span>
            <span className="font-bold text-sky-700">{product.price.toLocaleString()} UGX</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-soft">Released to farmer on delivery</span>
            <span className="font-bold text-forest-700">{released.toLocaleString()} UGX</span>
          </div>
        </div>

        {!result && (
          <>
            <p className="mt-4 mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">Pay with</p>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMethod(m.id)}
                  className={`rounded-xl px-3 py-2 text-left text-sm font-bold ring-1 transition ${
                    method === m.id
                      ? 'bg-forest-700 text-white ring-forest-700'
                      : 'bg-paper text-ink-soft ring-forest-900/15 hover:ring-forest-700/40'
                  }`}
                >
                  {m.label}
                  <span className="block text-[10px] font-semibold opacity-70">{m.hint}</span>
                </button>
              ))}
            </div>

            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0771234567"
              className="mt-3 w-full rounded-xl border border-forest-900/15 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-forest-700/40"
            />

            {error && <p className="mt-3 rounded-lg bg-rot-600/10 p-3 text-xs font-bold text-rot-700">{error}</p>}

            <div className="mt-4 flex gap-2">
              <button
                onClick={pay}
                disabled={busy || !phone.trim()}
                className="flex-1 rounded-xl bg-forest-700 py-3 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50"
              >
                {busy ? 'Sending…' : `Pay via ${chosen.label}`}
              </button>
              <button onClick={onClose} className="rounded-xl bg-paper px-5 py-3 text-sm font-bold text-ink-soft ring-1 ring-forest-900/10">
                Close
              </button>
            </div>
          </>
        )}

        {result && (
          <div className="mt-4 rounded-xl bg-leaf-500/15 p-4 text-sm font-bold text-forest-800">
            <p>✅ 📱 {result.message}</p>
            <p className="mt-1 text-xs">Ref: {result.paymentResult?.transactionId}</p>
            <p className="mt-1 text-xs text-ink-soft">Network: {chosen.label} (simulated until merchant keys arrive)</p>
            <Link to="/orders" onClick={onClose} className="mt-2 inline-block text-xs font-extrabold underline">
              Track this order →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}