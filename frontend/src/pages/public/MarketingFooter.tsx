import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';

type FooterSettings = {
  contact?: { companyName?: string; email?: string; phone?: string; address?: string };
  branding?: { footerLogo?: string | null; copyrightText?: string | null };
};
type ContactDetails = { companyName: string; email: string; phone: string; address: string };
const fallback: ContactDetails = { companyName: 'Renttrust', email: 'hello@renttrust.in', phone: '+91 98765 43210', address: 'SCO 12, Sector 67, Mohali, Punjab 160062, India' };

export default function MarketingFooter() {
  const [contact, setContact] = useState(fallback);
  const [footerLogo, setFooterLogo] = useState<string | null>(null);
  const [copyrightText, setCopyrightText] = useState('');

  useEffect(() => {
    api<FooterSettings>('/business-settings/public').then((data) => {
      setContact({ ...fallback, ...data.contact });
      setFooterLogo(data.branding?.footerLogo ?? null);
      setCopyrightText(data.branding?.copyrightText ?? '');
    }).catch(() => undefined);
  }, []);

  const shareUrl = typeof window === 'undefined' ? 'https://renttrust.in' : window.location.href;
  const shareText = encodeURIComponent(`Explore ${contact.companyName} — a more thoughtful rental experience. ${shareUrl}`);
  const phoneHref = `tel:${contact.phone.replace(/[^+\d]/g, '')}`;
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`;

  return <footer className="landing-footer marketing-footer renttrust-footer" id="contact">
    <div className="landing-container renttrust-footer-grid">
      <section className="footer-brand-block" aria-label={`${contact.companyName} information`}>
        <Link className="footer-brand-lockup" to="/" aria-label={`${contact.companyName} home`}>
          {footerLogo ? <img src={footerLogo} alt="" /> : <span className="footer-brand-mark">R</span>}
          <strong>{contact.companyName}</strong>
        </Link>
        <p className="footer-location"><span aria-hidden="true">⌖</span> India</p>
        <p className="footer-description">A more thoughtful rental experience, built around trust, clarity and the feeling of home.</p>
        <a className="footer-share-link" href={`https://wa.me/?text=${shareText}`} target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.2A12.3 12.3 0 0 0 5.5 21.9L4 28l6.3-1.6A12.3 12.3 0 1 0 16 3.2Zm0 22.4a10 10 0 0 1-5.1-1.4l-.4-.2-3.7 1 1-3.6-.3-.4A10.1 10.1 0 1 1 16 25.6Zm5.5-7.6c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6s-.7-1.7-.9-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.6s1.2 3 1.3 3.2c.2.2 2.3 3.5 5.5 4.9.8.4 1.4.6 1.9.7.8.3 1.6.2 2.2.1.7-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z" /></svg>
          Share Renttrust on WhatsApp
        </a>
      </section>

      <nav className="footer-column" aria-label="Quick links">
        <h2>Quick Links</h2>
        <Link to="/">Home</Link>
        <Link to="/rent">Rent homes</Link>
        <Link to="/services">Services</Link>
        <Link to="/about">About us</Link>
        <Link to="/contact">Contact us</Link>
        <Link to="/login/customer">Customer login</Link>
        <Link to="/login/tenant">Tenant login</Link>
        <Link to="/login/landlord">Landlord login</Link>
        <Link to="/register/customer">Create profile</Link>
      </nav>

      <nav className="footer-column footer-legal-column" aria-label="Legal">
        <h2>Legal</h2>
        <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
        <Link to="/privacy-policy">Privacy Policy</Link>
        <Link to="/refund-policy">Refund Policy</Link>
        <Link to="/disclaimer">Disclaimer</Link>
      </nav>

      <address className="footer-column footer-contact-column">
        <h2>Get in Touch</h2>
        <a className="footer-contact-card" href={`mailto:${contact.email}`}>
          <span className="footer-contact-icon" aria-hidden="true">✉</span>
          <span>{contact.email}</span>
        </a>
        <a className="footer-contact-card" href={phoneHref}>
          <span className="footer-contact-icon" aria-hidden="true">☎</span>
          <span>{contact.phone}</span>
        </a>
        <a className="footer-contact-card" href={mapHref} target="_blank" rel="noopener noreferrer">
          <span className="footer-contact-icon" aria-hidden="true">⌖</span>
          <span>{contact.address}</span>
        </a>
      </address>
    </div>
    <div className="landing-container renttrust-footer-bottom">
      <span>{copyrightText || `© ${new Date().getFullYear()} ${contact.companyName}. All rights reserved.`}</span>
      <Link to="/">Back to home <span aria-hidden="true">↑</span></Link>
    </div>
  </footer>;
}
