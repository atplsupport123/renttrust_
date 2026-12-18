import { Link } from 'react-router-dom';
import './marketing-pages.css';

export default function PublicHeader() {
  return <header className="landing-header">
    <div className="landing-utility"><div className="landing-container utility-inner"><span><i className="live-dot" /> A better rental experience starts here</span></div></div>
    <nav className="landing-container landing-nav" aria-label="Main navigation">
      <Link className="landing-brand" to="/" aria-label="Renttrust home"><span className="brand-mark">R</span><span>rent<span>trust</span><small>RENT WITH CONFIDENCE</small></span></Link>
      <div className="nav-links"><Link to="/">Home</Link><Link to="/rent">Rent</Link><Link to="/services">Services</Link><Link to="/about">About Us</Link><Link to="/contact">Contact Us</Link></div>
      <Link className="nav-rent-mobile" to="/rent">Rent</Link>
      <div className="nav-actions role-login-actions">
        <Link to="/login/customer" className="landing-button landing-button-small nav-account-button">Login / Sign up <span aria-hidden="true">↗</span></Link>
        <Link to="/register/customer" className="landing-button landing-button-small create-profile-button"><span className="profile-cta-label">Create profile</span><span aria-hidden="true">↗</span></Link>
      </div>
    </nav>
  </header>;
}
