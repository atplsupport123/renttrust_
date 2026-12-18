import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { inr } from '../../lib/format';
import { api } from '../../lib/api';
import { PublicProperty } from './publicProperties';
import PublicHeader from './PublicHeader';
import MarketingFooter from './MarketingFooter';
import './landing.css';

export default function RentListingsPage() {
  const [properties, setProperties] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('All property types');

  useEffect(() => {
    api<PublicProperty[]>('/public/properties')
      .then(setProperties)
      .catch((reason: Error) => setError(reason.message || 'We could not load rentals right now.'))
      .finally(() => setLoading(false));
  }, []);

  const types = useMemo(() => [...new Set(properties.map((property) => property.type))].sort(), [properties]);
  const visibleProperties = useMemo(() => {
    const query = search.trim().toLowerCase();
    return properties.filter((property) => {
      const matchesSearch = !query || `${property.name} ${property.city} ${property.type} ${property.description ?? ''}`.toLowerCase().includes(query);
      return matchesSearch && (type === 'All property types' || property.type === type);
    });
  }, [properties, search, type]);

  return <main className="landing-shell marketing-page rent-listings-page">
    <PublicHeader />
    <section className="rent-page-hero">
      <div className="landing-container rent-page-hero-inner">
        <span className="section-kicker"><span /> FIND YOUR NEXT HOME</span>
        <h1>Homes available <em>for rent.</em></h1>
        <p>Browse every approved property currently listed by Renttrust owners.</p>
        <span className="rent-page-count">{loading ? 'Loading listings…' : `${visibleProperties.length} ${visibleProperties.length === 1 ? 'home' : 'homes'} available`}</span>
      </div>
    </section>

    <section className="public-listings landing-container rent-page-listings" aria-labelledby="rent-listings-title">
      <div className="rent-listings-toolbar">
        <div><h2 id="rent-listings-title">All available rentals</h2><p>Listings are published after owner and property approval.</p></div>
        <div className="rent-listing-filters">
          <label><span>Search by home or city</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="For example, Mohali" /></label>
          <label><span>Property type</span><select value={type} onChange={(event) => setType(event.target.value)}><option>All property types</option>{types.map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
      </div>

      {error && <div className="rent-listing-state" role="alert"><h3>Rentals could not load</h3><p>{error}</p><button type="button" onClick={() => window.location.reload()}>Try again</button></div>}
      {loading && <div className="rent-listing-state" role="status"><p>Loading approved properties…</p></div>}
      {!loading && !error && visibleProperties.length > 0 && <div className="public-listings-grid">
        {visibleProperties.map((property) => <article className="public-listing-card" key={property.id}>
          <div className="public-listing-photo" style={property.image ? { backgroundImage: `linear-gradient(0deg,rgba(10,20,37,.37),transparent 58%),url("${property.image}")` } : undefined}>
            {!property.image && <span className="public-listing-placeholder">{property.type === 'Apartment' ? '🏢' : property.type === 'Hostel' ? '🏨' : '🏠'}</span>}
            <span className="listing-verified">✓ Approved listing</span>
            <span className="listing-rooms">{property.available_units} {property.available_units === 1 ? 'room' : 'rooms'} available</span>
          </div>
          <div className="public-listing-info">
            <div className="public-listing-meta"><span>{property.type}</span>{property.rating ? <b>★ {property.rating}</b> : null}</div>
            <h3>{property.name}</h3>
            <p className="listing-location">⌖ {property.city}</p>
            {property.description && <p className="listing-description">{property.description}</p>}
            <div className="public-listing-bottom">
              <span><small>Starting from</small><b>{property.base_rent ? inr(property.base_rent) : 'Ask for rent'}{property.base_rent ? <small> / month</small> : null}</b></span>
              <Link to={`/properties/${property.id}`}>View home <span aria-hidden="true">→</span></Link>
            </div>
          </div>
        </article>)}
      </div>}
      {!loading && !error && visibleProperties.length === 0 && <div className="rent-listing-state"><span aria-hidden="true">⌂</span><h3>{properties.length ? 'No rentals match your search' : 'No approved rentals available yet'}</h3><p>{properties.length ? 'Try another city or property type.' : 'Please check again soon for new owner-approved listings.'}</p>{(search || type !== 'All property types') && <button type="button" onClick={() => { setSearch(''); setType('All property types'); }}>Clear filters</button>}</div>}
    </section>
    <MarketingFooter />
  </main>;
}
