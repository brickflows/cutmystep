import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { getOrder, pay } from '../lib/orders';
import { clearDraft, loadDraft, newDraft, saveDraft, sendDraft, type Draft } from '../lib/request';
import { findingsFor } from '../lib/methods';
import { problems, summarize } from '../lib/scan/summary';
import { supabase } from '../lib/supabase';
import { PhoneField, phoneProblem } from './PhoneField';
import { SignIn } from './SignIn';
import { useFixFee } from './useFixFee';

type Step = 'loading' | 'ready' | 'sign-in' | 'working' | 'unpaid' | 'sent';

const MAX_MB = 50;
const ACCEPT = '.step,.stp,.dxf,.dwg,.iges,.igs,.sldprt,.sldasm,.stl,.3mf,.obj,.f3d,.ipt,.pdf';

/**
 * The checkout for "Let us fix it": the file, a note, sign-in, then the fixed fee through Paystack.
 * The database prices a fix at the fee as it arrives, so paying works like any other priced order.
 */
export default function Fix() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const fee = useFixFee();

  useEffect(() => {
    void (async () => {
      const params = new URLSearchParams(location.search);
      const { data } = (await supabase?.auth.getSession()) ?? {};
      setUser(data?.session?.user ?? null);
      const saved = await loadDraft().catch(() => undefined);
      if (params.has('resume')) history.replaceState(null, '', location.pathname);
      // A draft left over from some other visit is only picked up when the customer came here from a scan.
      if (saved && (params.has('from') || params.has('resume'))) setDraft({ ...saved, kind: 'fix' });
      if (params.has('resume') && !data?.session) setError("Google sign-in didn't finish. Try again.");
      setStep('ready');
    })();
  }, []);

  function choose(file?: File) {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB.`);
    if (!file.size) return setError('That file is empty.');
    setError('');
    setDraft({ ...newDraft(file), kind: 'fix' });
  }

  /** Opens Paystack if the fix is priced. Without a fee set, we price it by hand and contact them. */
  async function payFor(id: string) {
    setStep('working');
    setError('');
    const order = await getOrder(id).catch(() => null);
    if (order?.status !== 'priced') return setStep('sent');
    const result = await pay(id).catch(() => 'failed' as const);
    if (result === 'opened') return;
    if (result === 'closed') return setStep('sent');
    setError(result === 'changed' ? 'The price changed. Check it on your order page.' : "The payment page didn't open. Check your internet and try again.");
    setStep('unpaid');
  }

  async function go(u: User) {
    setStep('working');
    setError('');
    try {
      await sendDraft(supabase!, u.id, draft!);
      await clearDraft().catch(() => {});
    } catch {
      setError("Your file didn't send. Check your internet and try again.");
      return setStep('ready');
    }
    setSentId(draft!.id);
    await payFor(draft!.id);
  }

  const start = (e: Event) => {
    e.preventDefault();
    if (!draft) return picker.current!.click();
    const problem = phoneProblem(draft.phone);
    if (problem) return setError(problem);
    if (user) void go(user);
    else {
      setError('');
      setStep('sign-in');
    }
  };

  if (step === 'loading') return <div class="fix-card panel" role="status"><p>Loading…</p></div>;

  if (step === 'sent') {
    return (
      <div class="fix-card panel done" role="status">
        <span class="tick" aria-hidden="true" />
        <h2>We've got it</h2>
        <p>We'll look at {draft!.file.name} and send you the price for the fix. Follow it, and pay, from your dashboard.</p>
        <a class="btn" href={`/app/order?id=${sentId}`}>{location.pathname.startsWith('/app') ? 'Open the order' : 'Open your dashboard'}</a>
      </div>
    );
  }

  if (step === 'unpaid') {
    return (
      <div class="fix-card panel" role="status">
        <h2>Your file is saved, not paid yet</h2>
        <p>We start fixing it once it's paid. You can also pay later from your dashboard.</p>
        {error && <p class="error" role="alert">{error}</p>}
        <div class="stack">
          <button class="btn big" onClick={() => void payFor(sentId)}>Pay{fee && ` ${fee}`}</button>
          <a class="btn plain" href={`/app/order?id=${sentId}`}>Pay later</a>
        </div>
      </div>
    );
  }

  if (step === 'sign-in') {
    return (
      <div class="fix-card panel">
        <button class="link" onClick={() => setStep('ready')}>← Back</button>
        <h2>Where do we send your fixed file?</h2>
        <p>Sign in and you'll get it in your dashboard.</p>
        {error && <p class="error" role="alert">{error}</p>}
        <SignIn
          returnTo={`${location.pathname}?resume=1`}
          beforeLeaving={() => saveDraft(draft!)}
          onDone={(u) => { setUser(u); void go(u); }}
        />
      </div>
    );
  }

  // The problems for the way the customer picked to make it, as the scan result showed them.
  const report = draft?.scan?.report;
  const findings = !report ? [] : draft?.spec?.process ? findingsFor(draft.spec.process, report, draft.file.name) : report.findings;
  return (
    <form class="fix-card panel" onSubmit={start}>
      <p class="price">
        {fee ? <><strong>{fee}</strong><span>per file, paid once</span></> : <strong>One fixed price per file</strong>}
      </p>

      {draft ? (
        <div class="file-box">
          <span class="file-icon" aria-hidden="true">{(draft.file.name.split('.').pop() ?? '').slice(0, 4).toUpperCase()}</span>
          <div>
            <strong>{draft.file.name}</strong>
            <span>{findings.length ? `${problems(findings.length)} found: ${summarize(findings).join(', ')}` : draft.scan ? 'Scanned: nothing obvious, we check by hand' : "We'll check it by hand"}</span>
          </div>
          <button type="button" class="link" onClick={() => picker.current!.click()}>Change</button>
        </div>
      ) : (
        <button type="button" class="file-box empty" onClick={() => picker.current!.click()}>
          <strong>Choose the file to fix</strong>
          <span>STEP, DXF, IGES, SolidWorks, STL and more. Up to {MAX_MB} MB.</span>
        </button>
      )}
      <input ref={picker} type="file" accept={ACCEPT} hidden onChange={(e) => { choose(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />

      {draft && (
        <div class="stack">
          <label for="fix-note">Anything we should know? <span>Optional</span></label>
          <textarea
            id="fix-note" rows={3} maxLength={2000} placeholder="What it's for, the material, holes that must stay where they are…"
            value={draft.note} onInput={(e) => setDraft({ ...draft, note: e.currentTarget.value })}
          />
          <PhoneField id="fix-phone" value={draft} onChange={(reach) => setDraft({ ...draft, ...reach })} />
        </div>
      )}

      {error && <p class="error" role="alert">{error}</p>}
      <button class="btn big" disabled={step === 'working'}>
        {step === 'working' ? 'One moment…' : !draft ? 'Choose a file' : fee ? `Pay ${fee} and send` : 'Send it to us'}
      </button>
      <p class="small">{fee ? 'Secure payment by Paystack: card, bank transfer or USSD.' : "We'll send you the price before you pay anything."}</p>
    </form>
  );
}
