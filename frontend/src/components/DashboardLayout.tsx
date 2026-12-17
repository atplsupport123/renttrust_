import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { NAV } from '../config/portal';
import { Role, ROLE_META } from '../types';
import { useBranding } from '../lib/branding';

export interface PortalContext { search: string }

export default function DashboardLayout({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const { branding } = useBranding();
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
          {branding.appLogo && <img src={branding.appLogo} alt="App logo" className="h-9 w-9 rounded-xl object-contain" />}
          {branding.headerLogo ? <img src={branding.headerLogo} alt={`${branding.companyName} header logo`} className="max-h-10 max-w-40 object-contain" /> : <span className="text-xl font-extrabold">{branding.companyName}</span>}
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
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-5 text-xs text-ink-soft">
          {branding.footerLogo && <img src={branding.footerLogo} alt={`${branding.companyName} footer logo`} className="max-h-10 max-w-40 object-contain" />}
          <span>{branding.copyrightText}</span>
          <nav className="flex flex-wrap gap-x-3 gap-y-2" aria-label="Legal policies">
            <Link to="/privacy-policy" className="hover:text-brand">Privacy</Link>
            <Link to="/terms-and-conditions" className="hover:text-brand">Terms</Link>
            <Link to="/refund-policy" className="hover:text-brand">Refunds</Link>
            <Link to="/disclaimer" className="hover:text-brand">Disclaimer</Link>
          </nav>
          <a href={`https://wa.me/?text=${encodeURIComponent(`Explore Renttrust — a more thoughtful rental experience. ${window.location.origin}`)}`} target="_blank" rel="noopener noreferrer" aria-label="Share Renttrust on WhatsApp" title="Share on WhatsApp" className="inline-flex items-center gap-2 rounded-full bg-[#20c763] px-3 py-2 font-bold text-white hover:bg-green-700">
            <svg viewBox="0 0 32 32" aria-hidden="true" className="h-5 w-5 fill-current"><path d="M16 3.2A12.3 12.3 0 0 0 5.5 21.9L4 28l6.3-1.6A12.3 12.3 0 1 0 16 3.2Zm0 22.4a10 10 0 0 1-5.1-1.4l-.4-.2-3.7 1 1-3.6-.3-.4A10.1 10.1 0 1 1 16 25.6Zm5.5-7.6c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6s-.7-1.7-.9-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.6s1.2 3 1.3 3.2c.2.2 2.3 3.5 5.5 4.9.8.4 1.4.6 1.9.7.8.3 1.6.2 2.2.1.7-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z" /></svg>
            Share
          </a>
        </footer>
      </div>
    </div>
  );
}
