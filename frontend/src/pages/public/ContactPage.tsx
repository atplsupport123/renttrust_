import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import PublicHeader from './PublicHeader';
import MarketingFooter from './MarketingFooter';
import './contact-page.css';

type ContactDetails = { companyName?: string; email?: string; phone?: string; address?: string };
const defaults = { companyName: 'Renttrust', email: 'hello@renttrust.in', phone: '+91 98765 43210', address: 'SCO 12, Sector 67, Mohali, Punjab 160062, India' };

export default function ContactPage() {
  const [contact, setContact] = useState(defaults);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api<{ contact?: ContactDetails }>('/business-settings/public')
      .then((data) => setContact({ ...defaults, ...data.contact }))
      .catch(() => undefined);
  }, []);

  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const subject = `[${contact.companyName}] ${String(values.get('topic'))}`;
    const body = [
      `Name: ${values.get('name')}`,
      `Email: ${values.get('email')}`,
      `Phone: ${values.get('phone') || 'Not provided'}`,
      `Topic: ${values.get('topic')}`,
      '',
      String(values.get('message')),
    ].join('\n');
    window.location.href = `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setNotice('Your email app should open with the message ready. Press Send there to contact us.');
  };

  const phoneHref = `tel:${contact.phone.replace(/[^+\d]/g, '')}`;
  const whatsappNumber = contact.phone.replace(/\D/g, '');
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`;

  return <main className="landing-shell marketing-page contact-page">
    <PublicHeader />
    <section className="contact-hero">
      <div className="landing-container contact-hero-inner">
        <span className="contact-eyebrow"><i /> HERE WHEN YOU NEED US</span>
        <h1>Let’s make your<br /><em>next move easier.</em></h1>
        <p>Questions about finding a home, managing a property, or using Renttrust? Send our team a note.</p>
        <nav className="contact-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><span>Contact us</span></nav>
      </div>
      <div className="contact-hero-orb" aria-hidden="true" />
    </section>

    <section className="landing-container contact-main" aria-label="Contact Renttrust">
      <aside className="contact-details-panel">
        <span className="contact-panel-kicker">CONTACT DETAILS</span>
        <h2>We’re ready to<br />hear from you.</h2>
        <p>Reach out using the option that works best for you.</p>
        <div className="contact-details-list">
          <a className="contact-detail-item" href={`mailto:${contact.email}`}>
            <span className="contact-detail-icon" aria-hidden="true">✉</span>
            <span><small>EMAIL OUR TEAM</small><strong>{contact.email}</strong></span>
            <span className="contact-detail-arrow" aria-hidden="true">↗</span>
          </a>
          <a className="contact-detail-item" href={phoneHref}>
            <span className="contact-detail-icon" aria-hidden="true">☎</span>
            <span><small>CALL US</small><strong>{contact.phone}</strong></span>
            <span className="contact-detail-arrow" aria-hidden="true">↗</span>
          </a>
          <a className="contact-detail-item" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer">
            <span className="contact-detail-icon" aria-hidden="true">◉</span>
            <span><small>WHATSAPP</small><strong>Chat with Renttrust</strong></span>
            <span className="contact-detail-arrow" aria-hidden="true">↗</span>
          </a>
          <a className="contact-detail-item" href={mapHref} target="_blank" rel="noopener noreferrer">
            <span className="contact-detail-icon" aria-hidden="true">⌖</span>
            <span><small>OUR LOCATION</small><strong>{contact.address}</strong></span>
            <span className="contact-detail-arrow" aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="contact-panel-note"><span aria-hidden="true">✦</span><p>Tell us what you need and we’ll help point you in the right direction.</p></div>
      </aside>

      <section className="contact-form-panel" aria-labelledby="contact-form-title">
        <span className="contact-form-kicker">SEND A MESSAGE</span>
        <h2 id="contact-form-title">How can we help?</h2>
        <p className="contact-form-intro">Fill in the details below. Your email app will open with your message ready to send.</p>
        <form className="contact-message-form" onSubmit={sendMessage}>
          <div className="contact-form-grid">
            <label>Your name<input name="name" autoComplete="name" placeholder="Full name" required maxLength={120} /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={180} /></label>
            <label>Phone number <span>(optional)</span><input name="phone" type="tel" autoComplete="tel" placeholder="Your phone number" maxLength={30} /></label>
            <label>What is this about?<select name="topic" defaultValue="Rental enquiry"><option>Rental enquiry</option><option>Property listing</option><option>Tenant account</option><option>Landlord account</option><option>Payments and billing</option><option>Other question</option></select></label>
          </div>
          <label className="contact-message-label">Your message<textarea name="message" placeholder="Tell us a little about how we can help…" required minLength={10} maxLength={4000} rows={6} /></label>
          <div className="contact-form-actions">
            <button type="submit" className="contact-send-button">Prepare email <span aria-hidden="true">↗</span></button>
            <span>We’ll use your details only to respond to your message.</span>
          </div>
          {notice && <p className="contact-form-notice" role="status">{notice}</p>}
        </form>
      </section>
    </section>
    <MarketingFooter />
  </main>;
}
