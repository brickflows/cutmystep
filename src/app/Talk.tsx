import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { site } from '../config';
import { clearEnquiry, loadEnquiry, newEnquiry, saveEnquiry, sendEnquiry, type Enquiry } from '../lib/request';
import { supabase } from '../lib/supabase';
import { PhoneField, phoneProblem } from './PhoneField';
import { SignIn } from './SignIn';
import { StateField, stateProblem } from './StateField';

type Step = 'form' | 'sign-in' | 'sending' | 'sent';

const MAX_MB = 50;
export const PROCESSES = [
  'Plastic injection moulding', 'Batch production', 'CNC machining', 'Casting', 'Vacuum forming',
  'Powder coating & finishing', 'Assembly', 'Not sure yet',
];

/** Book a call about moulding, batches and other processes, or send the details and we reply. */
export default function Talk() {
  const [enquiry, setEnquiry] = useState<Enquiry>(newEnquiry);
  const [step, setStep] = useState<Step>('form');
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const change = (part: Partial<Enquiry>) => setEnquiry((x) => ({ ...x, ...part }));

  async function send(x: Enquiry, user: User) {
    setStep('sending');
    setError('');
    try {
      await sendEnquiry(supabase!, user.id, x);
      await clearEnquiry().catch(() => {});
      setStep('sent');
    } catch {
      setError("It didn't send. Check your internet and try again.");
      setStep('form');
    }
  }

  // Back from signing in with Google.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('resume')) return;
    void (async () => {
      history.replaceState(null, '', location.pathname);
      const saved = await loadEnquiry().catch(() => undefined);
      if (!saved) return;
      setEnquiry(saved);
      const { data } = (await supabase?.auth.getSession()) ?? {};
      if (data?.session) return send(saved, data.session.user);
      setError("Google sign-in didn't finish. Try again.");
      setStep('sign-in');
    })();
  }, []);

  async function next(e: Event) {
    e.preventDefault();
    if (enquiry.note.trim().length < 10) return setError('Tell us a little more about what you want made.');
    if (!(enquiry.quantity >= 1)) return setError('Roughly how many do you need?');
    const problem = stateProblem(enquiry.state) || phoneProblem(enquiry.phone);
    if (problem) return setError(problem);
    const { data } = (await supabase?.auth.getSession()) ?? {};
    if (data?.session) void send(enquiry, data.session.user);
    else {
      setError('');
      setStep('sign-in');
    }
  }


  if (step === 'sent') {
    return (
      <div class="talk-card panel done" role="status">
        <span class="tick" aria-hidden="true" />
        <h2>Thanks. We'll be in touch.</h2>
        <p>An engineer reads every enquiry and replies in your dashboard. If it's easier to talk it through, book a call.</p>
        <a class="btn" href={`/app/order?id=${enquiry.id}`}>{location.pathname.startsWith('/app') ? 'Open the order' : 'Open your dashboard'}</a>
        {site.bookingUrl && <a class="btn plain" href={site.bookingUrl} target="_blank" rel="noopener">Book a call</a>}
      </div>
    );
  }

  if (step === 'sign-in') {
    return (
      <div class="talk-card panel">
        <button class="link" onClick={() => setStep('form')}>← Back</button>
        <h2>Where do we reply?</h2>
        <p>Sign in and you'll follow the conversation from your dashboard.</p>
        {error && <p class="error" role="alert">{error}</p>}
        <SignIn returnTo={`${location.pathname}?resume=1`} beforeLeaving={() => saveEnquiry(enquiry)} onDone={(user) => send(enquiry, user)} />
      </div>
    );
  }

  return (
    <div class="talk-card panel">
      <h2>Talk to an engineer</h2>
      {site.bookingUrl ? (
        <>
          <p>A short call is usually enough to plan the right way to make it.</p>
          <a class="btn big" href={site.bookingUrl} target="_blank" rel="noopener">Book a call <span aria-hidden="true">↗</span></a>
          <p class="or">or send us the details</p>
        </>
      ) : (
        <p>Tell us what you want made. An engineer reads it and replies in your dashboard.</p>
      )}
      <form class="stack" onSubmit={next} noValidate>
        <label for="t-note">What do you want made?</label>
        <textarea
          id="t-note" rows={4} maxLength={2000}
          placeholder="e.g. A plastic cap for a 1 litre bottle, about 40 mm across. We have a sample we can send."
          value={enquiry.note} onInput={(e) => change({ note: e.currentTarget.value })}
        />
        <label for="t-process">Which process?</label>
        <select id="t-process" value={enquiry.process} onChange={(e) => change({ process: e.currentTarget.value })}>
          <option value="">Choose one</option>
          {PROCESSES.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label for="t-qty">Roughly how many?</label>
        <input
          id="t-qty" type="number" min="1" max="100000" inputMode="numeric"
          value={enquiry.quantity || ''} onInput={(e) => change({ quantity: Number(e.currentTarget.value) })}
        />
        <StateField id="t-state" value={enquiry.state} onChange={(state) => change({ state })} />
        <PhoneField id="t-phone" value={enquiry} onChange={change} />
        <label>A drawing, CAD file or photo <span>Optional</span></label>
        <button type="button" class="attach" onClick={() => picker.current!.click()}>
          {enquiry.file ? <><strong>{enquiry.file.name}</strong><span>Change</span></> : <><strong>Add a file</strong><span>Up to {MAX_MB} MB</span></>}
        </button>
        <input
          ref={picker} type="file" hidden
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!file) return;
            if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB.`);
            setError('');
            change({ file });
          }}
        />
        {error && <p class="error" role="alert">{error}</p>}
        <button class="btn plain big" disabled={step === 'sending'}>{step === 'sending' ? 'Sending…' : 'Send the details'}</button>
      </form>
    </div>
  );
}
