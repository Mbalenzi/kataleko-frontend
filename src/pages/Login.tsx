import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const TICKER = ['🌽 Mukono Matooke', '🥑 Gayaza Avocados', '🍅 Kawempe Tomatoes', '🥚 Village Eggs', '🛠️ Forged Hand Hoe', '🧪 NPK 17-17-17'];

export default function Login() {
  const { login, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2';

  return (
    <div className="mesh grain flex min-h-screen items-center justify-center p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-surface shadow-2xl md:grid-cols-2">
        <div className="grain relative hidden flex-col justify-between overflow-hidden bg-forest-900 p-8 text-white md:flex">
          <div>
            <p className="font-display text-3xl font-extrabold">KATALEKO 🌽</p>
            <p className="mt-2 font-display text-4xl font-extrabold leading-tight">Harvest the deals<br /><span className="text-maize-400">before they rot.</span></p>
            <p className="mt-3 text-sm text-white/70">Escrow-protected farm trade. Boda delivery. Live chat with your farmer.</p>
          </div>
          <div className="relative mt-8 overflow-hidden rounded-xl bg-forest-950/60 py-3 ring-1 ring-maize-400/25">
            <div className="flex w-max animate-ticker gap-8 px-4 text-sm font-bold text-maize-300">
              {[...TICKER, ...TICKER].map((t, i) => <span key={i}>{t}</span>)}
            </div>
          </div>
        </div>

        <form onSubmit={onSubmit} className="p-8">
          <h1 className="font-display text-2xl font-extrabold text-forest-800">Welcome back</h1>
          <p className="mb-6 text-sm text-ink-soft">Log in to trade today's harvest.</p>
          {error && <p className="mb-4 rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
          <input className={`${field} mb-3`} placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className={`${field} mb-4`} placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button disabled={busy} className="w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50">
            {busy ? '⏳ Logging in…' : 'Login'}
          </button>
          <p className="mt-4 text-sm text-ink-soft">No account? <Link to="/register" className="font-bold text-forest-700 underline">Register free</Link></p>
        </form>
      </div>
    </div>
  );
}