import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import InstallPrompt from './InstallPrompt';

export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const seller = user.role === 'farmer' || user.role === 'vendor';
  const driver = user.role === 'driver';
  const owner = user.email === 'admin@kataleko.ug';
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3 py-1.5 text-sm font-bold transition ${isActive ? 'bg-maize-400 text-forest-950' : 'text-white/80 hover:bg-white/10 hover:text-white'}`;
  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center text-[11px] font-bold ${isActive ? 'text-maize-300' : 'text-white/70'}`;

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      <header className="sticky top-0 z-40 border-b border-maize-400/20 bg-forest-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <button onClick={() => navigate('/')} className="font-display text-xl font-extrabold tracking-tight text-white">
            KATALEKO <span className="inline-block animate-float">🌽</span>
          </button>
          <nav className="ml-2 hidden gap-1 sm:flex">
            <NavLink to="/" end className={link}>Market</NavLink>
            <NavLink to="/orders" className={link}>Orders</NavLink>
            {seller && <NavLink to="/sell" className={link}>Sell</NavLink>}
            {(seller || driver) && <NavLink to="/dispatch" className={link}>Dispatch</NavLink>}
            <NavLink to="/wallet" className={link}>Wallet</NavLink>
            {owner && <NavLink to="/admin" className={link}>Cockpit</NavLink>}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="rounded-full bg-forest-950 px-3 py-1.5 text-xs font-extrabold text-maize-300 ring-1 ring-maize-400/30">
              {(user.wallet?.balance ?? 0).toLocaleString()} UGX
            </span>
            <span className="hidden rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/80 sm:inline">{user.role}</span>
            <button onClick={() => { logout(); navigate('/login'); }} className="rounded-full bg-rot-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rot-700">Logout</button>
          </div>
        </div>
      </header>

      <Outlet />

      <InstallPrompt />

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-maize-400/20 bg-forest-900/95 py-2 backdrop-blur sm:hidden">
        <NavLink to="/" end className={tab}>🌽<span>Market</span></NavLink>
        <NavLink to="/orders" className={tab}>📦<span>Orders</span></NavLink>
        {(seller || driver) && <NavLink to="/dispatch" className={tab}>📡<span>Dispatch</span></NavLink>}
        <NavLink to="/wallet" className={tab}>💰<span>Wallet</span></NavLink>
        {owner && <NavLink to="/admin" className={tab}>📊<span>Cockpit</span></NavLink>}
      </nav>
    </div>
  );
}