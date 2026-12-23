import { useAuth } from '../context/AuthContext';

export default function Home() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="min-h-screen bg-green-50">
      <header className="bg-green-800 text-white p-4 flex justify-between items-center">
        <h1 className="text-xl font-black">KATALEKO 🌽</h1>
        <button onClick={logout} className="bg-green-600 px-3 py-1 rounded">Logout</button>
      </header>
      <main className="p-6 max-w-3xl mx-auto">
        <h2 className="text-2xl font-bold mb-1">Welcome, {user.name}!</h2>
        <p className="text-gray-600 mb-6">Role: <span className="font-bold uppercase">{user.role}</span></p>
        <div className="bg-white rounded-2xl p-6 shadow">
          <p className="text-gray-500 text-sm">WALLET BALANCE</p>
          <p className="text-4xl font-black text-green-700">
            {(user.wallet?.balance ?? 0).toLocaleString()} {user.wallet?.currency ?? 'UGX'}
          </p>
        </div>
      </main>
    </div>
  );
}