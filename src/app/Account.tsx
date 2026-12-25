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
    if (user) void load();
  }, [user?.id]);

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
                {r.amount_ngn && <span>{naira.format(r.amount_ngn)}</span>}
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
