import { useEffect, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { SignIn } from './SignIn';

interface Row {
  id: string;
  file_name: string;
  quantity: number;
  status: 'new' | 'priced' | 'paid' | 'making' | 'done' | 'cancelled';
  amount_ngn: number | null;
  created_at: string;
}

const STATUS: Record<Row['status'], string> = {
  new: 'With us',
  priced: 'Price ready',
  paid: 'Paid',
  making: 'Being made',
  done: 'Done',
  cancelled: 'Cancelled',
};
const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Account() {
  // undefined while we check, null when signed out.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [paying, setPaying] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!supabase) return setUser(null);
    void supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = async () => {
    setFailed(false);
    const { data, error } = await supabase!
      .from('requests')
      .select('id, file_name, quantity, status, amount_ngn, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) setFailed(true);
    else setRows(data as Row[]);
  };
  useEffect(() => {
    setRows(null);
    if (!user) return;
    void (async () => {
      // Paystack sends customers back here with the payment's reference in the address.
      const reference = new URLSearchParams(location.search).get('reference');
      if (reference) {
        setNotice('Checking your payment…');
        const { data } = await supabase!.functions.invoke<{ paid: boolean }>('paystack', { body: { reference } });
        history.replaceState(null, '', location.pathname);
        setNotice(
          data?.paid
            ? 'Payment received. Thank you.'
            : "We haven't received a payment yet. If you were charged, this page will update once Paystack confirms it.",
        );
      }
      await load();
    })();
  }, [user?.id]);

  async function pay(request: string) {
    setPaying(request);
    setNotice('');
    const { data, response } = await supabase!.functions.invoke<{ url: string }>('paystack', { body: { request } });
    if (data?.url) return location.assign(data.url);
    setPaying('');
    if (response?.status === 409) {
      setNotice('That price has changed. Here is the latest.');
      return load();
    }
    setNotice(
      response?.status === 503
        ? "Online payment isn't open yet. We'll contact you about paying."
        : "We couldn't open the payment page. Try again.",
    );
  }

  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) {
    return (
      <div class="sign-in">
        <h1>Sign in</h1>
        <p>No password. We'll send you a code.</p>
        <SignIn returnTo="/account" onDone={setUser} />
      </div>
    );
  }

  return (
    <>
      <div class="title">
        <h1>Your parts</h1>
        <a class="btn" href="/">Upload a part</a>
      </div>
      {notice && <p class="notice" role="status">{notice}</p>}
      {failed && <p class="error" role="alert">Your parts didn't load. <button class="link" onClick={load}>Try again</button></p>}
      {!failed && !rows && <p role="status">Loading…</p>}
      {rows?.length === 0 && <p>Nothing here yet.</p>}
      {!!rows?.length && (
        <ul class="parts">
          {rows.map((r) => (
            <li key={r.id}>
              <div>
                <strong>{r.file_name}</strong>
                <span>{r.quantity} {r.quantity === 1 ? 'piece' : 'pieces'} · {day.format(new Date(r.created_at))}</span>
              </div>
              <div class="state">
                <strong class={r.status === 'priced' ? 'act' : ''}>{STATUS[r.status]}</strong>
                {r.amount_ngn && r.status !== 'priced' && <span>{naira.format(r.amount_ngn)}</span>}
                {r.amount_ngn && r.status === 'priced' && (
                  <button class="btn" disabled={!!paying} onClick={() => pay(r.id)}>
                    {paying === r.id ? 'Opening…' : `Pay ${naira.format(r.amount_ngn)}`}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p class="who">
        {user.email || `+${user.phone}`} <button class="link" onClick={() => supabase!.auth.signOut()}>Sign out</button>
      </p>
    </>
  );
}
