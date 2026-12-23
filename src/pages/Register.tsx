import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const { register, user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('buyer');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(name, email, password, role);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-xl border border-forest-900/15 bg-white p-3 text-sm outline-none ring-forest-600/40 focus:ring-2';
  const roles = [
    ['buyer', '🛒 Buyer'],
    ['farmer', '🚜 Farmer'],
    ['vendor', '🏪 Vendor'],
    ['driver', '🏍️ Boda Driver'],
  ];

  return (
    <div className="mesh grain flex min-h-screen items-center justify-center p-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-3xl bg-surface p-8 shadow-2xl">
        <p className="font-display text-2xl font-extrabold text-forest-800">JOIN KATALEKO 🌽</p>
        <p className="mb-6 text-sm text-ink-soft">Free wallet included. Trade in UGX from day one.</p>
        {error && <p className="mb-4 rounded-lg bg-rot-600/10 p-2 text-sm font-bold text-rot-700">{error}</p>}
        <input className={`${field} mb-3`} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className={`${field} mb-3`} placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className={`${field} mb-4`} placeholder="Password (min 6 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <div className="mb-4 grid grid-cols-2 gap-2">
          {roles.map(([value, label]) => (
            <button
              type="button"
              key={value}
              onClick={() => setRole(value)}
              className={`rounded-xl px-3 py-2 text-sm font-bold transition ${role === value ? 'bg-forest-700 text-white shadow-[0_2px_0_#03170d]' : 'bg-paper text-forest-800 ring-1 ring-forest-900/15'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button disabled={busy} className="w-full rounded-xl bg-forest-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d] disabled:opacity-50">
          {busy ? '⏳ Creating…' : 'Create account + free wallet'}
        </button>
        <p className="mt-4 text-sm text-ink-soft">Have an account? <Link to="/login" className="font-bold text-forest-700 underline">Login</Link></p>
      </form>
    </div>
  );
}