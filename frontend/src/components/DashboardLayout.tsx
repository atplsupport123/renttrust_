import { useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { NAV } from '../config/portal';
import { Role, ROLE_META } from '../types';

export interface PortalContext { search: string }

export default function DashboardLayout({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  if (!user) return <Navigate to="/" replace />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;

  const meta = ROLE_META[role];
  const leave = () => { logout(); navigate('/'); };

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col overflow-y-auto bg-gradient-to-b from-forest-800 to-forest-950 px-3 py-5 text-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="mb-3 flex items-center gap-2.5 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-gold to-gold-300 text-lg font-extrabold text-forest-800">R</span>
          <span className="text-xl font-extrabold">Renttrust</span>
        </div>
        <p className="mx-1 mb-2 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide text-gold">
          {meta.icon} {meta.label} panel
        </p>
        <nav className="flex-1" aria-label={`${meta.label} navigation`}>
          {NAV[role].map((group) => (
            <div key={group.title} className="mb-2">
              <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-white/50">{group.title}</p>
              {group.items.map((item) => (
                <NavLink key={item.to} to={`/${role}/${item.to}`.replace(/\/$/, '')} end={item.to === ''} onClick={() => setOpen(false)}
                  className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${isActive ? 'bg-brand-500 font-bold' : 'text-white/85 hover:bg-white/10'}`}>
                  <span className="w-5 text-center text-sm">{item.icon}</span>{item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <button onClick={leave} className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/85 hover:bg-white/10">
          <span className="w-5 text-center">⏻</span>Logout
        </button>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <div className="px-4 pb-10 pt-4 sm:px-8">
        <div className="mb-6 flex items-center gap-3">
          <button className="btn-soft lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <input className="input max-w-md !rounded-full !bg-white shadow-card" placeholder={`Search ${role} data…`} value={search}
            onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
          <span className="ml-auto grid h-10 w-10 place-items-center rounded-xl bg-white shadow-card" aria-label="Notifications">🔔</span>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-300 font-extrabold text-forest-800" title={user.fullName}>
            {user.fullName[0]}
          </span>
        </div>
        <Outlet context={{ search } satisfies PortalContext} />
      </div>
    </div>
  );
}
