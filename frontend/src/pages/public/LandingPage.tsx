import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';
import { PublicProperty, SAMPLE_PROPERTIES } from './publicProperties';
import PublicHeader from './PublicHeader';
import MarketingFooter from './MarketingFooter';
import './landing.css';

const Arrow = () => <span aria-hidden="true">↗</span>;
const CITY_SHORTCUTS = ['Chandigarh', 'Mohali', 'Delhi NCR', 'Bengaluru', 'Mumbai', 'Pune', 'Hyderabad', 'Jaipur'];
const RENT_SHORTCUTS = [10000, 15000, 25000, 35000, 50000];
const RENTAL_TABS = [
  { id: 'rent', label: 'For Rent', icon: '⌂' },
  { id: 'pg', label: 'PG & Hostel', icon: '▤' },
  { id: 'rooms', label: 'Rooms & Apartments', icon: '▥' },
  { id: 'coliving', label: 'Co-living', icon: '✦' },
] as const;

const features = [
  { icon: '✓', title: 'Trust starts with verification', text: 'Keep tenant and property records together with identity checks and clear verification status.' },
  { icon: '₹', title: 'Rent, without the guesswork', text: 'Track rent, bills and payment updates in one place. Tenants can pay online and follow every payment.' },
  { icon: '⌂', title: 'A calmer way to manage', text: 'Handle rooms, tenants, documents, maintenance issues and reminders from a single dashboard.' },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<PublicProperty[]>([]);
  const [selectedCity, setSelectedCity] = useState('All cities');
  const [activeRentalTab, setActiveRentalTab] = useState<(typeof RENTAL_TABS)[number]['id']>('rent');
  const [searchCity, setSearchCity] = useState('');
  const [searchCategory, setSearchCategory] = useState('All categories');
  const [maxRent, setMaxRent] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({ city: '', category: 'All categories', maxRent: 0, rentalTab: 'rent' as (typeof RENTAL_TABS)[number]['id'] });
  useEffect(() => {
    api<PublicProperty[]>('/public/properties').then(setProperties).catch(() => setProperties([]));
  }, []);
  const listings = properties.length >= 8
    ? properties.slice(0, 12)
    : [...properties, ...SAMPLE_PROPERTIES.filter((sample) => !properties.some((property) => property.city.toLowerCase() === sample.city.toLowerCase())).slice(0, 8 - properties.length)];
  const listingCities = [...new Set(listings.map((property) => property.city))];
  const filteredListings = listings.filter((property) => {
    const citySearch = appliedFilters.city.toLowerCase();
    const cityMatches = !citySearch || `${property.city} ${property.name} ${property.description ?? ''}`.toLowerCase().includes(citySearch);
    const categoryMatches = appliedFilters.category === 'All categories' || property.type.toLowerCase() === appliedFilters.category.toLowerCase();
    const priceMatches = !appliedFilters.maxRent || (Number(property.base_rent) > 0 && Number(property.base_rent) <= appliedFilters.maxRent);
    const intentMatches = appliedFilters.rentalTab === 'rent'
      || appliedFilters.rentalTab === 'pg' && ['PG', 'Hostel'].includes(property.type)
      || appliedFilters.rentalTab === 'rooms' && ['Rooms', 'Apartment', 'Studio', 'RK'].includes(property.type)
      || appliedFilters.rentalTab === 'coliving' && property.type === 'Co-living';
    return cityMatches && categoryMatches && priceMatches && intentMatches;
  });
  const verifiedCount = filteredListings.filter((property) => !property.sample).length;
  const applySearch = () => {
    const city = searchCity.trim();
    setAppliedFilters({ city, category: searchCategory, maxRent: Number(maxRent) || 0, rentalTab: activeRentalTab });
    const exactCity = listingCities.find((item) => item.toLowerCase() === city.toLowerCase());
    setSelectedCity(exactCity ?? 'All cities');
    window.setTimeout(() => document.getElementById('public-property-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const chooseCity = (city: string) => {
    setSearchCity(city === 'All cities' ? '' : city);
    setSelectedCity(city);
    setAppliedFilters((current) => ({ ...current, city: city === 'All cities' ? '' : city }));
  };
  const chooseRentalTab = (tab: (typeof RENTAL_TABS)[number]['id']) => {
    setActiveRentalTab(tab);
    setSearchCategory('All categories');
    setAppliedFilters((current) => ({ ...current, category: 'All categories', rentalTab: tab }));
  };
  const clearSearch = () => {
    setSearchCity(''); setSearchCategory('All categories'); setMaxRent(''); setSelectedCity('All cities'); setActiveRentalTab('rent');
    setAppliedFilters({ city: '', category: 'All categories', maxRent: 0, rentalTab: 'rent' });
  };
  if (user) return <Navigate to={`/${user.role}`} replace />;

  return (
    <main className="landing-shell">
      <PublicHeader />

      <section id="top" className="landing-hero">
        <div className="hero-photo" />
        <div className="hero-wash" />
        <div className="landing-container hero-content">
          <div className="hero-copy">
            <div className="eyebrow hero-eyebrow"><span>✦</span> THE RENTING EXPERIENCE, REIMAGINED</div>
            <h1>Find your place.<br /><em>Feel at home.</em></h1>
            <p>Renting and managing a home should feel simple. Renttrust brings people, payments and property details together with more clarity and confidence.</p>
            <div className="hero-ctas"><Link to="/register/tenant" className="landing-button">Find your next home <Arrow /></Link><a href="#services" className="hero-secondary"><span className="play-icon">▶</span> Discover Renttrust</a></div>
            <div className="hero-proof"><div className="proof-avatars"><span>R</span><span>A</span><span>M</span></div><div><strong>Built for better renting</strong><small>For tenants and property owners</small></div><span className="proof-stars">★★★★★</span></div>
          </div>
          <div className="hero-float-card glass-card">
            <div className="float-top"><span className="float-icon">✓</span><span className="float-status">TRUST, MADE VISIBLE</span><span className="float-dots">•••</span></div>
            <div className="float-score"><div><small>YOUR RENTAL JOURNEY</small><strong>In good hands.</strong></div><span className="score-ring">RT</span></div>
            <div className="float-progress"><span /></div>
            <div className="float-foot"><span>✓ Verified profiles</span><span>Secure payments</span></div>
            <div className="float-mini"><span className="mini-icon">⌂</span><span><b>Everything in one place</b><small>Rent · Documents · Updates</small></span><span className="mini-arrow">↗</span></div>
          </div>
          <div className="hero-caption"><span>01 / 03</span><i /> A more thoughtful way to rent</div>
        </div>
        <div className="landing-container trust-strip glass-card"><div><span className="trust-icon">◈</span><span><b>Verified profiles</b><small>More confidence, from day one</small></span></div><div><span className="trust-icon">₹</span><span><b>Clear rent tracking</b><small>Know what’s due and what’s paid</small></span></div><div><span className="trust-icon">⌂</span><span><b>One connected platform</b><small>For tenants and property owners</small></span></div><div className="trust-end">A little more trust<br /><strong>goes a long way.</strong></div></div>
      </section>

      <section className="public-listings landing-container" aria-labelledby="public-listings-title">
        <div className="property-search-hero">
          <div className="property-search-backdrop" />
          <div className="property-search-heading"><span className="search-kicker">RENTTRUST HOME FINDER</span><h2>Find a rental that feels <em>like you.</em></h2><p>Search available places by city, home type and monthly budget.</p></div>
          <div className="property-search-card glass-card">
            <div className="rental-tabs" role="tablist" aria-label="Rental property type">{RENTAL_TABS.map((tab) => <button type="button" key={tab.id} role="tab" aria-selected={activeRentalTab === tab.id} className={activeRentalTab === tab.id ? 'active' : ''} onClick={() => chooseRentalTab(tab.id)}><span>{tab.icon}</span>{tab.label}</button>)}</div>
            <form className="rental-search-form" onSubmit={(event) => { event.preventDefault(); applySearch(); }}>
              <label className="rental-field">PROPERTY TYPE<select value={searchCategory} onChange={(event) => setSearchCategory(event.target.value)}><option>All categories</option>{['PG', 'Hostel', 'Rooms', 'Apartment', 'Co-living', 'Studio', 'RK'].map((category) => <option key={category}>{category}</option>)}</select></label>
              <label className="rental-field rental-location-field">CITY OR AREA<span className="rental-input-wrap"><span aria-hidden="true">⌕</span><input list="renttrust-cities" value={searchCity} onChange={(event) => setSearchCity(event.target.value)} placeholder="Enter a city or area…" /><datalist id="renttrust-cities">{listingCities.map((city) => <option value={city} key={city} />)}</datalist></span></label>
              <label className="rental-field">MAX MONTHLY RENT<span className="rental-input-wrap"><span aria-hidden="true">₹</span><input type="number" min="0" inputMode="numeric" value={maxRent} onChange={(event) => setMaxRent(event.target.value)} placeholder="No limit" /></span></label>
              <button className="rental-search-button" type="submit"><span>⌕</span> Search homes</button>
            </form>
            <div className="search-shortcuts">
              <div className="shortcut-row"><span className="shortcut-label">POPULAR BUDGETS</span>{RENT_SHORTCUTS.map((amount) => <button type="button" key={amount} className={maxRent === String(amount) ? 'selected' : ''} onClick={() => setMaxRent(String(amount))}>₹{(amount / 1000).toLocaleString('en-IN')}k / mo</button>)}</div>
              <div className="shortcut-row city-shortcut-row"><span className="shortcut-label">POPULAR CITIES</span><button type="button" className={selectedCity === 'All cities' ? 'selected' : ''} onClick={() => chooseCity('All cities')}>All cities</button>{[...new Set([...listingCities.slice(0, 4), ...CITY_SHORTCUTS.filter((city) => listingCities.includes(city))])].slice(0, 8).map((city) => <button type="button" key={city} className={selectedCity === city ? 'selected' : ''} onClick={() => chooseCity(city)}>{city}</button>)}</div>
            </div>
          </div>
          <div className="search-trust-note"><span>✓</span> Browse available rental homes, PGs and rooms across cities</div>
        </div>
        <div className="section-kicker"><span /> FIND YOUR NEXT PLACE</div>
        <div className="public-listings-heading" id="public-property-results"><div><h2 id="public-listings-title">A place that feels <em>right.</em></h2><p>{appliedFilters.city || appliedFilters.category !== 'All categories' || appliedFilters.maxRent || appliedFilters.rentalTab !== 'rent' ? `${filteredListings.length} matching places for rent` : properties.length ? 'Explore administrator-approved rental homes across cities.' : 'Preview sample homes while new administrator-approved listings are prepared.'}</p></div><span className="live-count"><i className="live-dot" /> {verifiedCount} verified {verifiedCount === 1 ? 'home' : 'homes'}</span></div>
        <div className="public-listings-grid">{filteredListings.map((property) => <article className="public-listing-card" key={property.id}>
          <div className="public-listing-photo" style={property.image ? { backgroundImage: `linear-gradient(0deg,rgba(10,20,37,.37),transparent 58%),url("${property.image}")` } : undefined}>
            {!property.image && <span className="public-listing-placeholder">{property.type === 'Apartment' ? '🏢' : property.type === 'Hostel' ? '🏨' : '🏠'}</span>}
            <span className={property.sample ? 'listing-sample' : 'listing-verified'}>{property.sample ? 'Sample preview' : '✓ Admin verified'}</span><span className="listing-rooms">{property.available_units} {property.available_units === 1 ? 'room' : 'rooms'} available</span>
          </div>
          <div className="public-listing-info"><div className="public-listing-meta"><span>{property.type}</span>{property.rating ? <b>★ {property.rating}</b> : null}</div><h3>{property.name}</h3><p className="listing-location">⌖ {property.city}</p>{property.description && <p className="listing-description">{property.description}</p>}<div className="public-listing-bottom"><span><small>Starting from</small><b>{property.base_rent ? inr(property.base_rent) : 'Ask for rent'}{property.base_rent ? <small> / month</small> : null}</b></span><Link to={`/properties/${property.id}`} aria-label={`Explore ${property.name}`}>Explore <Arrow /></Link></div></div>
        </article>)}</div>
        {!filteredListings.length && <div className="rental-empty-state"><span>⌂</span><h3>{properties.length ? 'No rentals match these filters yet' : 'No verified rentals are published yet'}</h3><p>{properties.length ? 'Try another city, home type or monthly budget.' : 'Only properties approved and published by the Renttrust admin team appear here.'}</p>{properties.length > 0 && <button type="button" onClick={clearSearch}>Clear filters</button>}</div>}
        {properties.length < 8 && filteredListings.some((property) => property.sample) && <p className="listings-note">Sample cards are previews, not live rentals. Only properties published by the Renttrust admin team are available to enquire about.</p>}
      </section>

      <section className="intro-section landing-container" id="services">
        <div className="section-kicker"><span /> WHY RENTTRUST</div>
        <div className="intro-heading"><h2>Good homes deserve<br /><em>good experiences.</em></h2><p>From the first conversation to every rent payment, Renttrust gives everyone a clearer, more considered way to manage the details of renting.</p></div>
        <div className="feature-grid">{features.map((feature, index) => <article className={`feature-card feature-${index + 1}`} key={feature.title}><div className="feature-top"><span className="feature-icon">{feature.icon}</span><span className="feature-index">0{index + 1}</span></div><h3>{feature.title}</h3><p>{feature.text}</p><a href="#portals">Explore the platform <Arrow /></a><div className="feature-orb" /></article>)}</div>
      </section>

      <section className="experience-band" id="about"><div className="landing-container experience-inner"><div className="experience-copy"><div className="section-kicker light-kicker"><span /> THE RENTTRUST DIFFERENCE</div><h2>More than a place<br />to stay. <em>A place to belong.</em></h2><p>Thoughtful tools for the everyday moments that make a rental feel like home. Less chasing. More clarity. Better connections.</p><Link to="/register/landlord" className="band-link">Manage a property with confidence <Arrow /></Link><div className="band-steps"><div><b>01</b><span>Get verified<small>Build confidence from the start</small></span></div><div><b>02</b><span>Stay in sync<small>Keep details and updates together</small></span></div><div><b>03</b><span>Make it home<small>Focus on a better rental journey</small></span></div></div></div><div className="experience-art"><div className="art-glow" /><div className="art-window"><div className="window-head"><span /><span /><span /><i>renttrust / your home</i></div><div className="window-photo" /><div className="window-info"><span><b>A place to call yours</b><small>Thoughtfully connected living</small></span><span className="window-check">✓</span></div><div className="window-chips"><span>Verified</span><span>Rent tracked</span><span>Documents ready</span></div></div><div className="art-badge"><span>✦</span><b>Feel at home,<br />from day one.</b></div><div className="art-sparkle sparkle-one">✳</div><div className="art-sparkle sparkle-two">✦</div></div></div></section>

      <section className="home-trust-section landing-container" aria-labelledby="home-trust-title">
        <div className="home-trust-panel">
          <div className="home-trust-heading"><div className="home-trust-title-wrap"><span className="home-trust-emblem">✦</span><div><h2 id="home-trust-title">Why choose Renttrust?</h2><p>Thoughtful tools that make renting clearer for everyone.</p></div></div><span className="home-trust-badge"><i /> A more connected rental experience</span></div>
          <div className="home-trust-grid">
            <article className="home-trust-card trust-blue"><span className="home-trust-icon">✓</span><h3>Verified profiles</h3><p>Keep identity checks and property records together, with verification status easy to see.</p></article>
            <article className="home-trust-card trust-green"><span className="home-trust-icon">₹</span><h3>Clear rent tracking</h3><p>Follow rent, bills and payment updates in one place, with a clear record for both sides.</p></article>
            <article className="home-trust-card trust-gold"><span className="home-trust-icon">⌂</span><h3>Everything in one place</h3><p>Bring rooms, residents, documents and maintenance requests into one simple dashboard.</p></article>
            <article className="home-trust-card trust-violet"><span className="home-trust-icon">↗</span><h3>Better communication</h3><p>Keep important rental updates organized so tenants and owners can stay in sync.</p></article>
          </div>
        </div>
      </section>

      <section className="home-mobile-section landing-container" aria-labelledby="home-mobile-title">
        <div className="home-mobile-panel"><div className="mobile-copy"><span className="mobile-kicker"><span>▯</span> RENTTRUST ANDROID BETA</span><h2 id="home-mobile-title">Download the<br />Renttrust app.</h2><p>Keep rent updates, property details and important requests close at hand with the Renttrust Android app.</p><div className="mobile-actions"><a href="/downloads/renttrust-android.apk" download="Renttrust-Android.apk" className="mobile-action-primary"><span className="download-symbol" aria-hidden="true">↓</span><span>Download for Android<small>APK · 4.2 MB</small></span></a><div className="mobile-action-secondary mobile-store-soon" aria-label="iOS app coming soon"><span className="apple-symbol" aria-hidden="true">iOS</span><span>iOS app<small>Coming soon</small></span></div></div><p className="mobile-download-note">Beta APK for Android 7 and newer · direct download</p></div><div className="mobile-preview" aria-hidden="true"><div className="mobile-orbit orbit-one"/><div className="mobile-orbit orbit-two"/><div className="phone-frame"><div className="phone-speaker"/><div className="phone-screen"><div className="phone-status"><span>9:41</span><span>●●●</span></div><div className="phone-brand"><span className="phone-brand-mark">R</span><span>renttrust<small>YOUR HOME, IN SYNC</small></span><b>•••</b></div><div className="phone-greeting">Good morning,<br /><strong>Ananya 👋</strong></div><div className="phone-rent"><small>UPCOMING RENT</small><b>₹12,500</b><span>Due 5 June <i>On track</i></span></div><div className="phone-quick-label">YOUR HOME</div><div className="phone-quick"><span><i>▤</i> Payments</span><span><i>⌂</i> Documents</span><span><i>✦</i> Requests</span></div><div className="phone-bottom"><i>⌂</i><i>▤</i><i>♙</i></div></div></div><div className="mobile-float-note"><span>✓</span><b>Everything in sync</b></div></div></div>
      </section>

      <section className="closing-cta"><div className="landing-container closing-inner"><div><span className="section-kicker light-kicker"><span /> A BETTER RENTAL JOURNEY STARTS HERE</span><h2>Come on in.<br /><em>Make yourself at home.</em></h2></div><Link to="/register/tenant" className="landing-button closing-button">Get started with Renttrust <Arrow /></Link><div className="closing-orb" /></div></section>

      <MarketingFooter />
    </main>
  );
}
