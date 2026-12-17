import { Link } from 'react-router-dom';
import PublicHeader from './PublicHeader';
import MarketingFooter from './MarketingFooter';
import './marketing-pages.css';

const principles = [
  { icon: '◎', title: 'Clarity in the details', text: 'Make rent, property information, documents and updates easier to find and follow.' },
  { icon: '◇', title: 'Trust through good practices', text: 'Support verified profiles, identity checks and more accountable rental records.' },
  { icon: '↔', title: 'A better connection', text: 'Give customers and property owners practical tools to stay in touch throughout a rental.' },
];

export default function AboutPage() {
  return <main className="landing-shell marketing-page about-page">
    <PublicHeader />
    <section className="about-hero">
      <div className="landing-container about-hero-grid">
        <div className="about-hero-copy"><div className="marketing-eyebrow dark-eyebrow"><span /> ABOUT RENTTRUST</div><h1>Renting feels better<br />when <em>trust comes first.</em></h1><p>Renttrust brings customers and property owners into one connected rental experience—with practical tools for the places people call home.</p><div className="marketing-hero-actions"><Link className="landing-button" to="/services">Explore our services <span>↗</span></Link><a className="marketing-light-button" href="#our-purpose">Our purpose <span>↓</span></a></div><div className="about-value-note"><span>✦</span> Built around people, properties and everyday rental needs.</div></div>
        <div className="about-hero-art"><img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=88" alt="Comfortable, sunlit modern living room" /><div className="about-image-float"><span className="about-float-icon">✓</span><span><b>One place to stay in sync</b><small>Rent · People · Property</small></span></div><div className="about-image-orbit" /></div>
      </div>
    </section>

    <section className="landing-container about-purpose" id="our-purpose"><div className="about-purpose-image"><img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85" alt="A welcoming home interior with natural light" /><span className="about-image-tag">A more considered way to rent</span></div><div className="about-purpose-copy"><div className="marketing-eyebrow dark-eyebrow"><span /> WHY RENTTRUST EXISTS</div><h2>Good rentals need<br /><em>good communication.</em></h2><p>Finding or managing a place to live involves more than a listing. There are profiles to verify, rooms to coordinate, rent to track, documents to keep and questions to answer.</p><p>Renttrust brings those everyday parts into one platform. Customers can explore rental listings and manage their stay. Property owners can organize rooms, residents, payments and updates from a dedicated dashboard.</p><p>Our goal is simple: make the rental relationship easier to understand and easier to manage for everyone involved.</p><Link className="about-text-link" to="/services">See how Renttrust helps <span>↗</span></Link></div></section>

    <section className="about-principles-band"><div className="landing-container"><div className="marketing-eyebrow light-eyebrow"><span /> WHAT GUIDES US</div><div className="marketing-section-heading about-principles-heading"><h2>Built for a more<br /><em>thoughtful rental journey.</em></h2><p>Every tool should help people make sense of the details and move forward with greater confidence.</p></div><div className="about-principles-grid">{principles.map((principle, index) => <article key={principle.title}><span className="principle-icon">{principle.icon}</span><small>0{index + 1}</small><h3>{principle.title}</h3><p>{principle.text}</p></article>)}</div></div></section>

    <section className="landing-container about-people-section"><div className="marketing-eyebrow dark-eyebrow"><span /> ONE PLATFORM, TWO SIDES</div><div className="marketing-section-heading"><h2>For the people who<br /><em>make a place home.</em></h2><p>Renttrust is designed for customers looking for a place to stay and property owners looking after homes and residents.</p></div><div className="about-audience-grid"><article className="about-audience-card customer-audience"><span className="audience-icon">⌂</span><div><small>FOR CUSTOMERS</small><h3>Your stay, in one place.</h3><p>Explore properties, complete your profile, keep up with rent and bills, access documents and stay connected.</p><Link to="/register/tenant">Create a customer profile <span>↗</span></Link></div></article><article className="about-audience-card owner-audience"><span className="audience-icon">▥</span><div><small>FOR PROPERTY OWNERS</small><h3>More confidence in every detail.</h3><p>Organize property details, rooms, availability, payments and tenant communication from your owner portal.</p><Link to="/register/landlord">Get started as an owner <span>↗</span></Link></div></article></div></section>

    <section className="about-closing"><div className="landing-container about-closing-inner"><div><div className="marketing-eyebrow light-eyebrow"><span /> LET’S MAKE RENTING BETTER</div><h2>A little more clarity<br /><em>can feel like home.</em></h2><p>Explore the platform and see how Renttrust can support your next rental step.</p></div><Link className="landing-button" to="/services">Discover Renttrust <span>↗</span></Link><div className="about-closing-orb" /></div></section>
    <MarketingFooter />
  </main>;
}
