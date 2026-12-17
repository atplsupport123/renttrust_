import { Link } from 'react-router-dom';
import PublicHeader from './PublicHeader';
import MarketingFooter from './MarketingFooter';
import './marketing-pages.css';

type Service = { icon: string; title: string; text: string };
const customerServices: Service[] = [
  { icon: '⌕', title: 'Find a place to rent', text: 'Explore live PG, hostel, room, apartment and co-living listings, then open each place to see its details.' },
  { icon: '₹', title: 'Keep rent in view', text: 'See upcoming rent, payment history and bill details together in your customer dashboard.' },
  { icon: '✓', title: 'Build a trusted profile', text: 'Complete your profile and identity verification so the right rental details stay connected to you.' },
  { icon: '▧', title: 'Keep documents close', text: 'Find tenancy and account documents in one place when you need to review them.' },
  { icon: '↗', title: 'Stay connected', text: 'Message your property owner, follow notices and raise an issue from your account.' },
  { icon: '◈', title: 'See your trust score', text: 'Review your Renttrust profile and trust score from your customer dashboard.' },
];
const ownerServices: Service[] = [
  { icon: '⌂', title: 'Manage properties and rooms', text: 'Keep property details, floors, rooms, pricing, photos and availability organized.' },
  { icon: '▤', title: 'Follow occupancy and bookings', text: 'Review booking requests and see which units are available, occupied or on notice.' },
  { icon: '₹', title: 'Track rent and payments', text: 'See rent due, payment records and tenant payment updates in one dashboard.' },
  { icon: '◷', title: 'Send timely reminders', text: 'Use rent reminders and payment tools to keep tenants up to date.' },
  { icon: '▧', title: 'Manage bills and records', text: 'Organize expenses, utility bills, tenant documents and property information.' },
  { icon: '✉', title: 'Handle tenant communication', text: 'Send notices, respond to issues and keep conversations attached to the rental relationship.' },
];

function ServiceIcon({ icon }: { icon: string }) {
  return <span className="service-card-icon" aria-hidden="true">{icon}</span>;
}

function ServiceGrid({ items }: { items: Service[] }) {
  return <div className="service-feature-grid">{items.map((item, index) => <article className="service-feature-card" key={item.title}>
    <div className="service-feature-top"><ServiceIcon icon={item.icon} /><span>0{index + 1}</span></div>
    <h3>{item.title}</h3><p>{item.text}</p>
  </article>)}</div>;
}

export default function ServicesPage() {
  return <main className="landing-shell marketing-page service-page">
    <PublicHeader />
    <section className="service-page-hero">
      <div className="service-hero-image" />
      <div className="service-hero-overlay" />
      <div className="landing-container service-hero-content">
        <div className="marketing-eyebrow"><span /> RENTTRUST SERVICES</div>
        <h1>Every part of renting,<br /><em>made a little clearer.</em></h1>
        <p>Useful tools for the people who rent a home and the people who care for it—together in one connected platform.</p>
        <div className="marketing-hero-actions"><a className="landing-button" href="/#public-property-results">Explore rental homes <span>↗</span></a><Link className="marketing-ghost-button" to="/register/landlord">Manage a property <span>↗</span></Link></div>
        <div className="service-hero-proof"><span>✓</span><b>Property details</b><i /> <span>✓</span><b>Rent and bills</b><i /> <span>✓</span><b>People and communication</b></div>
      </div>
      <div className="service-hero-glass"><span className="service-hero-glass-icon">⌂</span><div><small>YOUR RENTAL JOURNEY</small><b>One place for the details.</b><span>From a first search to everyday management</span></div><span className="service-glass-check">✓</span></div>
    </section>

    <section className="landing-container service-intro-section" id="customer-tools">
      <div className="marketing-eyebrow dark-eyebrow"><span /> FOR CUSTOMERS</div>
      <div className="marketing-section-heading"><div><h2>Find your place.<br /><em>Feel in control.</em></h2></div><p>Make your rental experience easier to follow, from discovering a space to keeping up with rent and documents.</p></div>
      <ServiceGrid items={customerServices} />
      <div className="service-inline-cta"><div><b>Ready to look around?</b><span>Explore available rentals, then create your customer profile when you find a place to enquire about.</span></div><a className="landing-button" href="/#public-property-results">Explore places <span>↗</span></a></div>
    </section>

    <section className="owner-services-band" id="owner-tools"><div className="landing-container owner-services-inner">
      <div className="owner-services-photo"><img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85" alt="Warm, welcoming home interior" /><div className="owner-photo-caption"><span>⌂</span><b>Property care,<br />without the clutter.</b></div></div>
      <div className="owner-services-copy"><div className="marketing-eyebrow light-eyebrow"><span /> FOR PROPERTY OWNERS</div><h2>More visibility.<br /><em>Less chasing.</em></h2><p>Keep your spaces, residents and rental activity connected. Renttrust gives owners a practical place to handle the details behind a well-managed stay.</p><ul><li><span>✓</span> Property, room and floor management</li><li><span>✓</span> Availability, bookings and tenant records</li><li><span>✓</span> Rent, payment reminders and bills</li><li><span>✓</span> Documents, notices and issue updates</li></ul><Link className="owner-service-link" to="/login/landlord">Go to owner login <span>↗</span></Link></div>
    </div></section>

    <section className="landing-container owner-tools-section">
      <div className="marketing-eyebrow dark-eyebrow"><span /> BUILT AROUND RENTING</div>
      <div className="marketing-section-heading"><h2>Thoughtful tools for<br /><em>the everyday.</em></h2><p>Small details matter. Keep the practical work connected, so both sides can focus on a better rental experience.</p></div>
      <ServiceGrid items={ownerServices} />
    </section>

    <section className="service-steps-band"><div className="landing-container"><div className="marketing-eyebrow light-eyebrow"><span /> HOW RENTTRUST WORKS</div><h2>From first step to<br /><em>settled in.</em></h2><div className="service-steps-grid"><article><b>01</b><span className="steps-icon">⌕</span><h3>Explore</h3><p>Browse rental places and open a listing to learn more.</p></article><article><b>02</b><span className="steps-icon">✓</span><h3>Create your profile</h3><p>Register as a customer and verify your account through the available OTP channel.</p></article><article><b>03</b><span className="steps-icon">⌂</span><h3>Stay connected</h3><p>Use your customer portal for rent, bills, documents and updates.</p></article><article><b>04</b><span className="steps-icon">▤</span><h3>Manage with clarity</h3><p>Owners work from a dedicated dashboard for properties and residents.</p></article></div></div></section>

    <section className="landing-container service-faq-section" id="service-faq"><div className="marketing-eyebrow dark-eyebrow"><span /> GOOD TO KNOW</div><div className="marketing-section-heading"><h2>Questions about<br /><em>Renttrust?</em></h2><p>Quick answers about the tools available in the customer and owner portals.</p></div><div className="service-faq-list">
      <details><summary>What types of rentals can I explore?</summary><p>The current Renttrust listings support PGs, hostels, rooms, apartments, co-living, studios and RK properties where the owner has published available rooms.</p></details>
      <details><summary>Can I view a listing without signing in?</summary><p>Yes. You can explore a property and read its details first. Create a customer profile or sign in when you are ready to continue.</p></details>
      <details><summary>What can property owners manage?</summary><p>Owners can manage property details, rooms and availability, bookings, rent and payment records, bills, documents, notices and tenant issues.</p></details>
      <details><summary>How do I reset my password?</summary><p>Choose “Forgot password?” on the relevant login page. Renttrust sends a one-time code to the registered email or mobile number through the configured delivery service.</p></details>
    </div></section>

    <section className="marketing-bottom-cta"><div className="landing-container marketing-bottom-inner"><div><div className="marketing-eyebrow light-eyebrow"><span /> START WITH RENTTRUST</div><h2>Better rental days<br /><em>start with a clear first step.</em></h2></div><div className="marketing-bottom-actions"><Link className="landing-button" to="/register/tenant">Create customer profile <span>↗</span></Link><Link className="marketing-bottom-secondary" to="/register/landlord">I manage a property <span>↗</span></Link></div></div></section>
    <MarketingFooter />
  </main>;
}
