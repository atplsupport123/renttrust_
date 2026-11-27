import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Role, ROLE_META } from '../../types';

export default function RoleSelect() {
  const { user } = useAuth();
  if (user) return <Navigate to={`/${user.role}`} replace />;
  if (!localStorage.getItem('rt_seen_intro')) return <Navigate to="/welcome" replace />;

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-gradient-to-b from-forest-800 to-forest-950 p-8 text-white sm:p-14">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-gold to-gold-300 text-xl font-extrabold text-forest-800">R</span>
          <span className="text-2xl font-extrabold">Renttrust</span>
        </div>
        <div className="my-16">
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight">Rent with <span className="text-gold">trust.</span><br />Manage with ease.</h1>
          <p className="mt-5 max-w-md text-white/75">One platform for PGs, hostels, rooms and apartments. Automated rent, verified tenants and live trust scores.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['PGs', 'Hostels', 'Rooms', 'Apartments'].map((t) => <span key={t} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold">{t}</span>)}
        </div>
      </section>
      <section className="flex items-center bg-canvas p-6 sm:p-14">
        <div className="mx-auto w-full max-w-lg">
          <h2 className="text-3xl font-extrabold">Welcome back</h2>
          <p className="mb-6 mt-1 text-ink-soft">Choose how you want to sign in</p>
          <div className="space-y-4">
            {(Object.keys(ROLE_META) as Role[]).map((r) => (
              <div key={r} className="card flex items-center gap-4">
                <span className="grid h-14 w-20 shrink-0 place-items-center rounded-2xl bg-brand-100 text-2xl">{ROLE_META[r].icon}</span>
                <div className="min-w-0 flex-1"><p className="font-bold">{ROLE_META[r].label} Login</p><p className="text-xs text-ink-soft">{ROLE_META[r].blurb}</p></div>
                <div className="flex w-28 flex-col gap-1.5">
                  <Link to={`/login/${r}`} className="btn-primary !py-2">Login</Link>
                  <Link to={`/register/${r}`} className="btn-soft !py-1.5 !text-xs">Register</Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
