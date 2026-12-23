import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';

type User = { id: string; name: string; email: string; role: string; wallet?: { balance: number; currency: string } };

type AuthState = {
  token: string | null;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(localStorage.getItem('kataleko_token'));
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (token) {
      api('/auth/profile', {}, token).then(setUser).catch(() => logout());
    }
  }, [token]);

  function logout() {
    localStorage.removeItem('kataleko_token');
    setToken(null);
    setUser(null);
  }

  async function login(email: string, password: string) {
    const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    localStorage.setItem('kataleko_token', data.access_token);
    setToken(data.access_token);
  }

  async function register(name: string, email: string, password: string, role: string) {
    const data = await api('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password, role }) });
    localStorage.setItem('kataleko_token', data.access_token);
    setToken(data.access_token);
  }

  return <AuthContext.Provider value={{ token, user, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}