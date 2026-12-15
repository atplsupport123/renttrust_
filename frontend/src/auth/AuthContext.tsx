import { createContext, ReactNode, useContext, useState } from 'react';
import { api, tokenStore } from '../lib/api';
import { Role, User } from '../types';

interface AuthCtx {
  user: User | null;
  login: (role: Role, identifier: string, password: string) => Promise<User>;
  beginRegistration: (payload: Record<string, unknown>) => Promise<{ challengeId: string; destination: string; channel: 'email' | 'phone' }>;
  verifyRegistration: (challengeId: string, code: string) => Promise<User>;
  setUser: (u: User) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem('rt_user') ?? 'null'); } catch { return null; }
  });

  const setUser = (u: User) => { localStorage.setItem('rt_user', JSON.stringify(u)); setUserState(u); };
  const finish = (d: { token: string; user: User }) => { tokenStore.set(d.token); setUser(d.user); return d.user; };

  const value: AuthCtx = {
    user,
    setUser,
    login: async (role, identifier, password) => finish(await api('/auth/login', { body: { role, identifier, password } })),
    beginRegistration: async (payload) => api('/auth/register', { body: payload }),
    verifyRegistration: async (challengeId, code) => finish(await api('/auth/register/verify', { body: { challengeId, code } })),
    logout: () => { tokenStore.clear(); localStorage.removeItem('rt_user'); setUserState(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
