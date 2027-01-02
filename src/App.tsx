import type { ReactElement } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Shell from './components/Shell';
import Login from './pages/Login';
import Register from './pages/Register';
import Market from './pages/Market';
import Orders from './pages/Orders';
import Sell from './pages/Sell';
import Admin from './pages/Admin';
import Wallet from './pages/Wallet';
import Dispatch from './pages/Dispatch';
import Track from './pages/Track';

function Protected({ children }: { children: ReactElement }) {
  const { token } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<Protected><Shell /></Protected>}>
        <Route path="/" element={<Market />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/sell" element={<Sell />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/dispatch" element={<Dispatch />} />
        <Route path="/track/:orderId" element={<Track />} />
        <Route path="/admin" element={<Admin />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}