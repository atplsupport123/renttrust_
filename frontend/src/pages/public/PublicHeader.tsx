import { Link } from 'react-router-dom';
import './marketing-pages.css';

function CustomerIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2" /><path d="M5.5 20v-1.4a6.5 6.5 0 0 1 13 0V20z" /></svg>;
}

function HomeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7" /><path d="M5.5 9v11h13V9M9.5 20v-6h5v6" /></svg>;
}

export default function PublicHeader() {
  return <header className="landing-header">
    <div className="landing-utility"><div className="landing-container utility-inner"><span><i className="live-dot" /> A better rental experience starts here</span><a href="/#portals">Explore member portals <span aria-hidden="true">↗</span></a></div></div>
    <nav className="landing-container landing-nav" aria-label="Main navigation">
      <Link className="landing-brand" to="/" aria-label="Renttrust home"><span className="brand-mark">R</span><span>rent<span>trust</span><small>RENT WITH CONFIDENCE</small></span></Link>
      <div className="nav-links"><Link to="/">Home</Link><Link to="/services">Services</Link><Link to="/about">About Us</Link><a href="/#contact">Contact Us</a></div>
      <div className="nav-actions role-login-actions">
        <Link className="role-login-icon tenant-role-icon" to="/login/tenant" aria-label="Tenant login" title="Tenant login"><CustomerIcon /><span className="visually-hidden">Tenant login</span></Link>
        <Link className="role-login-icon landlord-role-icon" to="/login/landlord" aria-label="Landlord login" title="Landlord login"><HomeIcon /><span className="visually-hidden">Landlord</span></Link>
        <Link to="/register/tenant" className="landing-button landing-button-small create-profile-button"><span className="profile-cta-label">Create profile</span><span aria-hidden="true">↗</span></Link>
      </div>
    </nav>
  </header>;
}
