import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';
import { PublicProperty, SAMPLE_PROPERTIES } from './publicProperties';
import MarketingFooter from './MarketingFooter';
import './marketing-pages.css';
import './landing.css';

type PropertyDetails = PublicProperty & {
  years_old?: number | null;
  gate_open?: string | null;
  gate_close?: string | null;
  available_rooms?: Array<{ type: string; rent: number }>;
};

export default function PropertyDetailsPage() {
  const { id = '' } = useParams();
  const [property, setProperty] = useState<PropertyDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    if (id.startsWith('sample-')) {
      const sample = SAMPLE_PROPERTIES.find((item) => item.id === id);
      setProperty(sample ?? null);
      setLoading(false);
      if (!sample) setError('This sample property could not be found.');
      return () => { active = false; };
    }
    api<PropertyDetails>(`/public/properties/${encodeURIComponent(id)}`)
      .then((item) => { if (active) setProperty(item); })
      .catch((reason: Error) => { if (active) setError(reason.message || 'This property is not available right now.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const photos = property?.images?.length ? property.images : property?.image ? [property.image] : [];
  const amenities = [...(property?.amenities ?? []), ...(property?.facilities ?? [])];

  return (
    <main className="landing-shell property-detail-shell">
      <header className="landing-header"><div className="landing-container landing-nav">
        <Link className="landing-brand" to="/" aria-label="Renttrust home"><span className="brand-mark">R</span><span>rent<span>trust</span><small>RENT WITH CONFIDENCE</small></span></Link>
        <div className="detail-nav-actions"><Link to="/" className="detail-back">← Back to homes</Link><Link to="/login/tenant" className="nav-login">Customer Login</Link></div>
      </div></header>

      <div className="landing-container property-detail-wrap">
        {loading ? <div className="detail-message glass-card">Loading property details…</div> : error || !property ? <section className="detail-message glass-card"><span className="detail-message-icon">⌂</span><h1>Property unavailable</h1><p>{error || 'This property is not available right now.'}</p><Link className="landing-button" to="/">Back to explore</Link></section> : <>
          <div className="property-detail-breadcrumb"><Link to="/">Home</Link><span>›</span><span>{property.city}</span><span>›</span><span>{property.name}</span></div>
          <section className="property-detail-main">
            <div className="property-gallery">
              {photos.length ? <img className="property-main-photo" src={photos[0]} alt={`${property.name} property`} /> : <div className="property-main-photo property-photo-placeholder">{property.type === 'Apartment' ? '🏢' : property.type === 'Hostel' ? '🏨' : '🏠'}</div>}
              {photos.length > 1 && <div className="property-thumbnails">{photos.slice(1, 4).map((photo, index) => <img src={photo} key={`${photo.slice(0, 32)}-${index}`} alt={`${property.name}, photo ${index + 2}`} />)}</div>}
              {property.sample && <span className="detail-sample-label">Sample property preview</span>}
            </div>
            <article className="property-detail-copy glass-card">
              <div className="detail-property-labels"><span>{property.type}</span><span>{property.sample ? 'Sample preview' : '✓ Live on Renttrust'}</span></div>
              <h1>{property.name}</h1>
              <p className="detail-location">⌖ {property.city}</p>
              <div className="detail-price"><small>Starting from</small><strong>{property.base_rent ? inr(property.base_rent) : 'Ask for rent'}{property.base_rent ? <span> / month</span> : null}</strong></div>
              <div className="detail-facts"><div><strong>{property.available_units}</strong><span>{property.available_units === 1 ? 'Room available' : 'Rooms available'}</span></div><div><strong>{property.rating ? `★ ${property.rating}` : property.type}</strong><span>{property.rating ? 'Resident rating' : 'Property type'}</span></div>{property.years_old != null && <div><strong>{property.years_old} yrs</strong><span>Property age</span></div>}</div>
              <p className="detail-description">{property.description || 'A comfortable place to settle in, with the details you need to make the right choice.'}</p>
              <Link className="landing-button detail-enquire" to="/register/tenant">Create your customer profile <span>↗</span></Link>
              <p className="detail-login-note">Already a member? <Link to="/login/tenant">Customer Login</Link></p>
            </article>
          </section>

          <section className="property-detail-extra">
            <article className="detail-info-card"><div className="section-kicker"><span /> ABOUT THIS PLACE</div><h2>A little more about <em>{property.name}</em></h2><p>{property.description || `${property.type} accommodation in ${property.city}, with rooms available for your next stay.`}</p>{property.sample && <p className="detail-sample-note">This is an example listing to preview how property details appear. Live listings are managed in the Renttrust admin panel.</p>}</article>
            <article className="detail-info-card"><div className="section-kicker"><span /> AMENITIES & FEATURES</div><h2>Made for everyday <em>comfort.</em></h2>{amenities.length ? <div className="amenity-list">{amenities.map((amenity, index) => <span key={`${amenity}-${index}`}><i>✓</i>{amenity}</span>)}</div> : <p>Contact the property team for amenity details.</p>}{property.gate_open && <p className="detail-gate-time">Gate hours: {property.gate_open.slice(0, 5)} – {property.gate_close?.slice(0, 5) ?? '—'}</p>}</article>
          </section>
          {property.available_rooms?.length ? <section className="detail-rooms-card"><div className="section-kicker"><span /> ROOM OPTIONS</div><h2>Available rooms</h2><div className="detail-room-list">{property.available_rooms.map((room, index) => <div key={`${room.type}-${room.rent}-${index}`}><span><b>{room.type}</b><small>Available to book</small></span><strong>{inr(room.rent)} <small>/ month</small></strong></div>)}</div></section> : null}
        </>}
      </div>
      <MarketingFooter />
    </main>
  );
}
