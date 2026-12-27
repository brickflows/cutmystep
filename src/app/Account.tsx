import { useEffect, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase';
import { SignIn } from './SignIn';

/** Where to go once signed in: back to the page that sent them here, or the dashboard. */
function destination() {
  const params = new URLSearchParams(location.search);
  const next = params.get('next');
  // Only pages on this site, never another address.
  const page = next && next.startsWith('/') && !next.startsWith('//') ? next : '/app';
  // Paystack sends customers back here with the payment reference. The dashboard checks it.
  const reference = params.get('reference');
  return reference ? `${page}${page.includes('?') ? '&' : '?'}reference=${encodeURIComponent(reference)}` : page;
}

/** The sign-in page. Anyone already signed in goes straight to their dashboard. */
export default function Account() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!supabase) return setChecking(false);
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) location.replace(destination());
      else setChecking(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && event === 'SIGNED_IN') location.replace(destination());
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (checking) return <p class="loading" role="status">Loading…</p>;
  return (
    <div class="panel sign-in">
      <h1>Sign in</h1>
      <SignIn returnTo={location.pathname + location.search} onDone={() => location.replace(destination())} />
    </div>
  );
}
