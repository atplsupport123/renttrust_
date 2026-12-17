import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';

type ContactDetails = { companyName: string; email: string; phone: string; address: string };
const fallback: ContactDetails = { companyName: 'Renttrust', email: 'hello@renttrust.in', phone: '+91 98765 43210', address: 'SCO 12, Sector 67, Mohali, Punjab 160062, India' };

export default function MarketingFooter() {
  const [contact, setContact] = useState(fallback);
  useEffect(() => { api<{ contact?: ContactDetails }>('/business-settings/public').then((data) => setContact({ ...fallback, ...data.contact })).catch(() => undefined); }, []);
  const shareUrl = typeof window === 'undefined' ? 'https://renttrust.in' : window.location.href;
  const shareText = encodeURIComponent(`Explore Renttrust — a more thoughtful rental experience. ${shareUrl}`);
  return <footer className="landing-footer marketing-footer" id="contact">
    <div className="landing-container footer-main">
      <Link className="landing-brand footer-brand" to="/"><span className="brand-mark">R</span><span>{contact.companyName}<small>RENT WITH CONFIDENCE</small></span></Link>
      <p>A more thoughtful rental experience, built around trust, clarity and the feeling of home.</p>
      <div className="footer-links"><Link to="/services">Services</Link><Link to="/about">About Renttrust</Link><a href="/#portals">Tenant portal</a><a href="/#portals">Landlord portal</a></div>
      <address className="footer-contact-details">
        <a href={`mailto:${contact.email}`}>✉ {contact.email}</a>
        <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>☎ {contact.phone}</a>
        <span>⌖ {contact.address}</span>
      </address>
    </div>
    <div className="landing-container footer-policy-row">
      <nav className="footer-policy-links" aria-label="Legal policies"><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms-and-conditions">Terms &amp; Conditions</Link><Link to="/refund-policy">Refund Policy</Link><Link to="/disclaimer">Disclaimer</Link></nav>
      <a className="whatsapp-share-button" href={`https://wa.me/?text=${shareText}`} target="_blank" rel="noopener noreferrer" aria-label="Share Renttrust on WhatsApp" title="Share on WhatsApp">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.2A12.3 12.3 0 0 0 5.5 21.9L4 28l6.3-1.6A12.3 12.3 0 1 0 16 3.2Zm0 22.4a10 10 0 0 1-5.1-1.4l-.4-.2-3.7 1 1-3.6-.3-.4A10.1 10.1 0 1 1 16 25.6Zm5.5-7.6c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6s-.7-1.7-.9-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.6s1.2 3 1.3 3.2c.2.2 2.3 3.5 5.5 4.9.8.4 1.4.6 1.9.7.8.3 1.6.2 2.2.1.7-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z" /></svg>
      </a>
    </div>
    <div className="landing-container footer-legal"><span>© {new Date().getFullYear()} {contact.companyName}. All rights reserved.</span><Link to="/">Back to home</Link></div>
  </footer>;
}
