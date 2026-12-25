import { useState } from 'preact/hooks';
import type { AuthError, User } from '@supabase/supabase-js';
import { site } from '../config';
import { readContact, type Contact } from '../lib/contact';
import { supabase } from '../lib/supabase';

interface Props {
  onDone: (user: User) => void;
  /** Where Google sends the customer back to. */
  returnTo: string;
  beforeLeaving?: () => Promise<unknown>;
}

function explain(error: AuthError, checking: boolean): string {
  if (error.status === 429) return 'Too many tries. Wait a minute, then try again.';
  if (checking && (error.code === 'otp_expired' || error.status === 403)) return 'That code is wrong or has expired.';
  if (error.code === 'phone_provider_disabled') return "Phone codes aren't available yet. Use your email.";
  return checking ? "We couldn't check the code. Try again." : "We couldn't send a code. Try again.";
}

export function SignIn({ onDone, returnTo, beforeLeaving }: Props) {
  const [text, setText] = useState('');
  const [sentTo, setSentTo] = useState<Contact | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const client = supabase;
  const { google, phone } = site.signIn;

  if (!client) return <p class="notice">Sign-in opens when we launch. Your file hasn't left this device.</p>;

  /** Runs one step at a time and turns a lost connection into a message. */
  async function run(step: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setError((await step()) ?? '');
    } catch {
      setError("We couldn't connect. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  const sendCode = (contact: Contact) =>
    run(async () => {
      const result = await client.auth.signInWithOtp(contact);
      if (result.error) return explain(result.error, false);
      setCode('');
      setSentTo(contact);
    });

  const withGoogle = () =>
    run(async () => {
      await beforeLeaving?.();
      const redirectTo = new URL(returnTo, location.origin).href;
      const result = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
      if (result.error) return "We couldn't open Google. Try again.";
    });

  const start = (e: Event) => {
    e.preventDefault();
    const contact = readContact(text);
    if (!contact || ('phone' in contact && !phone)) {
      setError(phone ? 'Enter a full email address or phone number.' : 'Enter a full email address.');
    } else void sendCode(contact);
  };

  const check = (e: Event) => {
    e.preventDefault();
    void run(async () => {
      const token = code.replace(/\s/g, '');
      if (!token) return 'Enter the code we sent you.';
      const { data, error } = await client.auth.verifyOtp(
        'email' in sentTo! ? { ...sentTo, token, type: 'email' } : { ...sentTo!, token, type: 'sms' },
      );
      if (error) return explain(error, true);
      if (data.user) onDone(data.user);
    });
  };

  const problem = <p class="error" id="sign-in-error" role="alert">{error}</p>;

  if (sentTo) {
    return (
      <form class="stack" onSubmit={check} noValidate>
        <label for="code">Enter the code we sent to {'email' in sentTo ? sentTo.email : sentTo.phone}</label>
        <input
          id="code" key="code" class="code" value={code} onInput={(e) => setCode(e.currentTarget.value)}
          inputMode="numeric" autoComplete="one-time-code" maxLength={12} aria-describedby="sign-in-error" autoFocus
        />
        {problem}
        <button class="btn" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
        <div class="row">
          <button type="button" class="link" disabled={busy} onClick={() => sendCode(sentTo)}>Send a new code</button>
          <button type="button" class="link" onClick={() => { setSentTo(null); setError(''); }}>
            {phone ? 'Use another email or number' : 'Use another email'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form class="stack" onSubmit={start} noValidate>
      {google && (
        <>
          <button type="button" class="btn plain" disabled={busy} onClick={withGoogle}>
            <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Continue with Google
          </button>
          <p class="or">or</p>
        </>
      )}
      <label for="contact">{phone ? 'Email or phone number' : 'Email'}</label>
      <input
        id="contact" key="contact" value={text} onInput={(e) => setText(e.currentTarget.value)}
        inputMode="email" autoComplete="username" autoCapitalize="none" spellcheck={false} aria-describedby="sign-in-error"
      />
      {problem}
      <button class="btn" disabled={busy}>{busy ? 'Sending…' : 'Send me a code'}</button>
    </form>
  );
}
