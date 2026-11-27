import { createContext, ReactNode, useContext, useState } from 'react';
import { api, tokenStore } from '../lib/api';
import { Role, User } from '../types';

interface AuthCtx {
  user: User | null;
  login: (role: Role, email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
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
    login: async (role, email, password) => finish(await api('/auth/login', { body: { role, email, password } })),
    register: async (payload) => finish(await api('/auth/register', { body: payload })),
    logout: () => { tokenStore.clear(); localStorage.removeItem('rt_user'); setUserState(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
