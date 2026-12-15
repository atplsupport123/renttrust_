import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, tokenStore } from '../../lib/api';
import { useAuth } from '../../auth/AuthContext';
import { User } from '../../types';

/** Landing page after Google / Facebook / Apple sign-in. The API puts the result in the URL hash. */
export default function SocialCallback() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  // Read the hash once: effects can run twice in development, and the hash is cleared below.
  const [params] = useState(() => new URLSearchParams(window.location.hash.slice(1)));

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    const token = params.get('token');
    if (!token) { setError(params.get('error') ?? 'Sign-in failed. Try again.'); return; }
    tokenStore.set(token);
    api<User>('/auth/me')
      .then((u) => { setUser(u); navigate(`/${u.role}`, { replace: true }); })
      .catch((e) => { tokenStore.clear(); setError(e.message); });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      {error
        ? <div className="text-center space-y-3"><p className="text-red-600">{error}</p><Link className="btn-soft" to="/">Back to sign in</Link></div>
        : <p>Signing you in…</p>}
    </div>
  );
}
