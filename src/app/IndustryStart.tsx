import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { clearEnquiry, loadEnquiry, newEnquiry, saveEnquiry, sendEnquiry, type Enquiry } from '../lib/request';
import { STATES } from '../lib/states';
import { supabase } from '../lib/supabase';
import { PhoneField, phoneProblem } from './PhoneField';
import { SignIn } from './SignIn';
import Uploader from './Uploader';

type Mode = 'cad' | 'send';
type Step = 'form' | 'sign-in' | 'sending' | 'sent';

const MAX_MB = 50;
const ACCEPT = 'image/*,.pdf,.dwg,.dxf,.svg,.ai,.eps,.step,.stp,.iges,.igs,.stl';

interface Words { title: string; file: string; hint: string; ask: string; placeholder: string }
interface Props {
  /** The industry's name, saved with the request. */
  industry: string;
  /** What this trade usually has to hand: a CAD file, or a photo, part, drawing or logo. */
  start: Mode;
  send: Words;
}

/**
 * The first step on an industry page. Engineers and students mostly have a CAD file, so they get the scanner.
 * Mechanics, plumbers and designers mostly have a photo, the broken part, measurements, a drawing or a logo, so
 * they get a short form. Each can switch to the other.
 */
export default function IndustryStart({ industry, start, send }: Props) {
  // Back from Google sign-in, open the one they were using: the upload returns with ?resume=1, the form with ?resume=send.
  const [mode, setMode] = useState<Mode>(() => {
    const resume = new URLSearchParams(location.search).get('resume');
    return resume === 'send' ? 'send' : resume ? 'cad' : start;
  });

  if (mode === 'send') return <SendForm industry={industry} words={send} onCad={() => setMode('cad')} />;
  return (
    <div class="start-card">
      <h2>Upload your CAD file</h2>
      <p>Free scan, no sign-up. It checks holes, bends and walls before anything is cut.</p>
      <Uploader label="Upload your CAD file" prompt="or drop it here. STEP, DXF and STL are scanned straight away." industry={industry} />
      <button type="button" class="link switch" onClick={() => setMode('send')}>No CAD file? {send.title}</button>
    </div>
  );
}

function SendForm({ industry, words, onCad }: { industry: string; words: Words; onCad: () => void }) {
  const [enquiry, setEnquiry] = useState<Enquiry>(() => ({ ...newEnquiry(1), industry }));
  const [step, setStep] = useState<Step>('form');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const change = (part: Partial<Enquiry>) => setEnquiry((x) => ({ ...x, ...part }));

  async function deliver(x: Enquiry, user: User) {
    setStep('sending');
    setError('');
    try {
      await sendEnquiry(supabase!, user.id, x);
      await clearEnquiry().catch(() => {});
      setSentTo(user.email ?? '');
      setStep('sent');
    } catch {
      setError("It didn't send. Check your internet and try again.");
      setStep('form');
    }
  }

  // Back from signing in with Google.
  useEffect(() => {
    if (new URLSearchParams(location.search).get('resume') !== 'send') return;
    void (async () => {
      history.replaceState(null, '', location.pathname);
      const saved = await loadEnquiry().catch(() => undefined);
      if (!saved) return;
      setEnquiry(saved);
      const { data } = (await supabase?.auth.getSession()) ?? {};
      if (data?.session) return deliver(saved, data.session.user);
      setError("Google sign-in didn't finish. Try again.");
      setStep('sign-in');
    })();
  }, []);

  async function next(e: Event) {
    e.preventDefault();
    if (enquiry.note.trim().length < 10) return setError('Tell us a little more: what it is and roughly how big.');
    if (!(enquiry.quantity >= 1)) return setError('How many do you need?');
    if (!enquiry.state) return setError('Choose the state we should deliver to.');
    const problem = phoneProblem(enquiry.phone);
    if (problem) return setError(problem);
    const { data } = (await supabase?.auth.getSession()) ?? {};
    if (data?.session) void deliver(enquiry, data.session.user);
    else {
      setError('');
      setStep('sign-in');
    }
  }

  if (step === 'sent') {
    return (
      <div class="start-card done" role="status">
        <span class="tick" aria-hidden="true" />
        <h2>We've got it</h2>
        <p>
          An engineer will look at it and send you a price{sentTo && ` at ${sentTo}`}. We'll call or WhatsApp you on {(enquiry.phone ?? '').trim()} about
          delivery.
        </p>
        <a class="btn" href={`/app/order?id=${enquiry.id}`}>Follow it in your dashboard</a>
      </div>
    );
  }

  if (step === 'sign-in') {
    return (
      <div class="start-card">
        <button type="button" class="link" onClick={() => setStep('form')}>← Back</button>
        <h2>Where do we send your price?</h2>
        <p>Sign in and you'll follow it from your dashboard.</p>
        {error && <p class="error" role="alert">{error}</p>}
        <SignIn returnTo={`${location.pathname}?resume=send`} beforeLeaving={() => saveEnquiry(enquiry)} onDone={(user) => deliver(enquiry, user)} />
      </div>
    );
  }

  return (
    <form class="start-card stack" onSubmit={next} noValidate>
      <h2>{words.title}</h2>
      <p>Free to ask. An engineer looks at it and sends you a price. You pay only if you accept it.</p>

      <label>{words.file} <span>Optional, but it helps</span></label>
      <button type="button" class="attach" onClick={() => picker.current!.click()}>
        {enquiry.file
          ? <><strong>{enquiry.file.name}</strong><span>Change</span></>
          : <><strong>Add a photo or file</strong><span>{words.hint}</span></>}
      </button>
      <input
        ref={picker} type="file" accept={ACCEPT} hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB.`);
          setError('');
          change({ file });
        }}
      />

      <label for="s-note">{words.ask}</label>
      <textarea
        id="s-note" rows={4} maxLength={2000} placeholder={words.placeholder}
        value={enquiry.note} onInput={(e) => change({ note: e.currentTarget.value })}
      />

      <div class="pair">
        <div class="stack">
          <label for="s-qty">How many?</label>
          <input
            id="s-qty" type="number" min="1" max="100000" inputMode="numeric"
            value={enquiry.quantity || ''} onInput={(e) => change({ quantity: Number(e.currentTarget.value) })}
          />
        </div>
        <div class="stack">
          <label for="s-state">Deliver to</label>
          <select id="s-state" value={enquiry.state ?? ''} onChange={(e) => change({ state: e.currentTarget.value })}>
            <option value="">Choose a state</option>
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <PhoneField id="s-phone" value={enquiry} onChange={change} />

      {error && <p class="error" role="alert">{error}</p>}
      <button class="btn big" disabled={step === 'sending'}>{step === 'sending' ? 'Sending…' : 'Get a price'}</button>
      <button type="button" class="link switch" onClick={onCad}>Have a CAD file? Upload it instead</button>
    </form>
  );
}
