import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { clearBrief, loadBrief, newBrief, saveBrief, sendBrief, type Brief as Data } from '../lib/request';
import { supabase } from '../lib/supabase';
import { PhoneField, phoneProblem } from './PhoneField';
import { SignIn } from './SignIn';

type Step = 'form' | 'sign-in' | 'sending' | 'sent';

const MAX_MB = 50;
const USES = ['Sheet metal or laser cutting', '3D printing', 'Machining', 'A school or final-year project', 'A product or prototype', 'Not sure yet'];
const DELIVERABLES = ['STEP model', 'PDF drawing', 'DXF for cutting', 'Native SolidWorks file', 'Renders'];

/** A CAD design brief: what the part is, what it's for and what they need back. We reply with a price. */
export default function Brief() {
  const [brief, setBrief] = useState<Data>(newBrief);
  const [step, setStep] = useState<Step>('form');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const change = (part: Partial<Data>) => setBrief((b) => ({ ...b, ...part }));

  async function send(b: Data, user: User) {
    setStep('sending');
    setError('');
    try {
      await sendBrief(supabase!, user.id, b);
      await clearBrief().catch(() => {});
      setSentTo(user.email ?? '');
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
      const saved = await loadBrief().catch(() => undefined);
      if (!saved) return;
      setBrief(saved);
      const { data } = (await supabase?.auth.getSession()) ?? {};
      if (data?.session) return send(saved, data.session.user);
      setError("Google sign-in didn't finish. Try again.");
      setStep('sign-in');
    })();
  }, []);

  async function next(e: Event) {
    e.preventDefault();
    if (brief.note.trim().length < 10) return setError('Tell us a little more about the part.');
    const problem = phoneProblem(brief.phone);
    if (problem) return setError(problem);
    const { data } = (await supabase?.auth.getSession()) ?? {};
    if (data?.session) void send(brief, data.session.user);
    else {
      setError('');
      setStep('sign-in');
    }
  }

  if (step === 'sent') {
    return (
      <div class="brief-card panel done" role="status">
        <span class="tick" aria-hidden="true" />
        <h2>Brief received</h2>
        <p>We'll read it and send you a price{sentTo && ` at ${sentTo}`}. Follow it, and message us, from your dashboard.</p>
        <a class="btn" href={`/app/order?id=${brief.id}`}>{location.pathname.startsWith('/app') ? 'Open the order' : 'Open your dashboard'}</a>
      </div>
    );
  }

  if (step === 'sign-in') {
    return (
      <div class="brief-card panel">
        <button class="link" onClick={() => setStep('form')}>← Back</button>
        <h2>Where do we send your price?</h2>
        <p>Sign in and you'll follow your design from your dashboard.</p>
        {error && <p class="error" role="alert">{error}</p>}
        <SignIn returnTo={`${location.pathname}?resume=1`} beforeLeaving={() => saveBrief(brief)} onDone={(user) => send(brief, user)} />
      </div>
    );
  }

  return (
    <form class="brief-card panel stack" onSubmit={next} noValidate>
      <h2>Start your CAD brief</h2>
      <label for="brief-note">What do you need designed?</label>
      <textarea
        id="brief-note" rows={5} maxLength={2000} required
        placeholder="e.g. A mounting bracket for a 24 V motor, about 120 × 80 mm, holes to match the motor face. It will be laser cut from 3 mm steel."
        value={brief.note} onInput={(e) => change({ note: e.currentTarget.value })}
      />

      <label for="brief-use">What will it be made with?</label>
      <select id="brief-use" value={brief.use} onChange={(e) => change({ use: e.currentTarget.value })}>
        <option value="">Choose one</option>
        {USES.map((u) => <option key={u}>{u}</option>)}
      </select>

      <fieldset>
        <legend>What do you need back?</legend>
        <div class="picks">
          {DELIVERABLES.map((d) => (
            <label key={d} class="pick">
              <input
                type="checkbox" checked={brief.deliverables.includes(d)}
                onChange={(e) => change({ deliverables: e.currentTarget.checked ? [...brief.deliverables, d] : brief.deliverables.filter((x) => x !== d) })}
              />
              <span>{d}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label for="brief-date">When do you need it? <span>Optional</span></label>
      <input id="brief-date" type="date" value={brief.deadline} min={new Date().toISOString().slice(0, 10)} onInput={(e) => change({ deadline: e.currentTarget.value })} />

      <PhoneField id="brief-phone" value={brief} onChange={change} />

      <label>A sketch, photo or old drawing <span>Optional, but it helps</span></label>
      <button type="button" class="attach" onClick={() => picker.current!.click()}>
        {brief.file ? <><strong>{brief.file.name}</strong><span>Change</span></> : <><strong>Add a file</strong><span>Photo, PDF, DWG, STEP… up to {MAX_MB} MB</span></>}
      </button>
      <input
        ref={picker} type="file" hidden accept="image/*,.pdf,.dwg,.dxf,.step,.stp,.iges,.igs,.sldprt,.stl"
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
      <button class="btn big" disabled={step === 'sending'}>{step === 'sending' ? 'Sending…' : 'Get a price for the design'}</button>
      <p class="small">Free to ask. You only pay if you accept the price.</p>
    </form>
  );
}
