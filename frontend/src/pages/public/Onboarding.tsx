import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const STEPS = [
  { title: 'Rent with trust', text: 'One app for PGs, hostels, rooms and apartments, made for landlords and tenants.', chips: ['🛡 Verified tenants', '₹ Auto rent', '📊 Live occupancy'] },
  { title: 'Every kind of property', text: 'PG, hostel, room, apartment and more. Manage them all from one dashboard.', chips: ['🛏 PG', '🏨 Hostel', '🚪 Rooms', '🏢 Apartment', '🛋 Co-living', '🏠 Studio', '🍳 RK', '💻 Co-work'] },
  { title: 'Rent collected. No calling.', text: 'WhatsApp reminders, UPI payments and monthly Auto Pay do the chasing for you.', chips: ['💬 Reminder sent to 24 tenants', '₹ Tenant → Landlord', '✓ Auto Pay on'] },
  { title: 'Verify tenants. Zero paperwork.', text: 'Digital KYC, signed agreements and a trust score for every tenant.', chips: ['KYC verified', 'Agreement signed', 'Trust score 86'] },
  { title: 'Vacant or occupied? You always know.', text: 'Live occupancy, bed by bed, with notices and bookings in one view.', chips: ['36 occupied', '9 vacant', '2 under notice'] },
  { title: 'Receipts sent. Issues fixed.', text: 'Instant digital receipts and a complaint tracker your whole team can use.', chips: ['Nov rent ₹8,500 · Receipt RC-1042', 'Water leakage · Urgent'] },
];

export default function Onboarding() {
  const [i, setI] = useState(0);
  const navigate = useNavigate();
  const s = STEPS[i];
  const finish = () => { localStorage.setItem('rt_seen_intro', '1'); navigate('/'); };

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-brand via-forest-800 to-forest-950 p-4">
      <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" aria-live="polite">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-extrabold tracking-widest text-brand">STEP {i + 1} / {STEPS.length}</span>
          <button className="rounded-full bg-canvas px-3 py-1 text-sm font-bold text-ink-soft" onClick={finish}>Skip</button>
        </div>
        <div className="mb-5 flex flex-wrap justify-center gap-2 rounded-2xl bg-brand-100 p-4">
          {s.chips.map((c) => <span key={c} className="rounded-xl bg-white px-3 py-2 text-xs font-bold shadow-card">{c}</span>)}
        </div>
        <h1 className="text-center text-2xl font-extrabold tracking-tight">{s.title}</h1>
        <p className="mx-auto mt-2 max-w-xs text-center text-sm text-ink-soft">{s.text}</p>
        <div className="my-5 flex justify-center gap-1.5" aria-hidden>
          {STEPS.map((_, n) => <span key={n} className={`h-2 rounded-full ${n === i ? 'w-7 bg-gold' : 'w-2 bg-slate-200'}`} />)}
        </div>
        <div className="flex gap-3">
          {i > 0 && <button className="btn-soft flex-1" onClick={() => setI(i - 1)}>← Back</button>}
          <button className="btn-gold flex-1" onClick={() => (i === STEPS.length - 1 ? finish() : setI(i + 1))}>
            {i === STEPS.length - 1 ? 'Get started' : 'Next →'}
          </button>
        </div>
      </section>
    </main>
  );
}
