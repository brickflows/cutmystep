import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { CALL_PROCESSES, inSentence, withProcess } from '../lib/catalogue';
import { clearDraft, loadDraft, newDraft, saveDraft, sendDraft, type Draft, type Kind } from '../lib/request';
import { SCANNABLE as SCANNED } from '../lib/scan/run';
import type { Message, Stage } from '../lib/scan/worker';
import { supabase } from '../lib/supabase';
import { Configure, startSpec, type Step as ConfigureStep } from './Configure';
import { PhoneField, phoneProblem } from './PhoneField';
import { StateField, stateProblem } from './StateField';
import { Review } from './Review';
import { SignIn } from './SignIn';

/** configure: how a part should be made (Configure.tsx). details: the short form for anything else. */
type Step = 'scan' | 'review' | 'configure' | 'details' | 'sign-in' | 'send' | 'sent';

const MAX_MB = 50;
const ACCEPT = '.step,.stp,.dxf,.dwg,.iges,.igs,.sldprt,.stl,.3mf,.obj,.pdf,image/*';
const STAGES: [Stage, string][] = [
  ['load', 'Loading the scanner'],
  ['read', 'Reading your file'],
  ['check', 'Checking holes, bends, edges and walls'],
];
/** Files read without the STEP reader, so there's nothing to load first. */
const QUICK = /\.(dxf|stl)$/i;
const DETAILS: Record<Kind, [title: string, text: string]> = {
  fix: ['We fix it, you approve it', "We'll contact you with a price for the fix. It counts towards the price of making the part."],
  make: ['Get a price', "We'll contact you to agree the price and the date. You pay after that."],
  talk: ['Talk to us', "Tell us what you need and we'll get back to you."],
  cad: ['Design it for me', "Tell us what the part is for and we'll send you a price for the CAD."],
};

interface Props {
  label?: string;
  prompt?: string;
  /** On an industry page: its name, saved with the request. */
  industry?: string;
}

export default function Uploader({ label = 'Upload your STEP', prompt = 'or drop it here. DXF, STL, drawings and photos work too.', industry }: Props = {}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>('scan');
  const [stage, setStage] = useState<Stage>('load');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [configureAt, setConfigureAt] = useState<ConfigureStep>('start');
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const worker = useRef<Worker | null>(null);

  // A message about what was missing goes away as soon as they change something.
  const change = (part: Partial<Draft>) => {
    setError('');
    setDraft((d) => d && { ...d, ...part });
  };

  function start(file: File) {
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB.`);
    if (!file.size) return setError('That file is empty.');
    setError('');
    worker.current?.terminate();
    // The way to make it starts as the usual one for this kind of file, and is guessed again after the scan.
    const blank = { ...newDraft(file), ...(industry ? { industry } : {}) };
    const fresh = { ...blank, spec: startSpec(blank) };
    setDraft(fresh);
    dialog.current!.showModal();
    if (!SCANNED.test(file.name)) return setStep('review');

    setStep('scan');
    setStage(QUICK.test(file.name) ? 'read' : 'load');
    const w = new Worker(new URL('../lib/scan/worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const finish = (scan?: Draft['scan']) => {
      w.terminate();
      if (scan) setDraft({ ...fresh, scan, spec: startSpec({ ...fresh, scan }) });
      setStep('review');
    };
    w.onmessage = ({ data }: MessageEvent<Message>) => {
      if ('stage' in data) setStage(data.stage);
      else finish('scan' in data ? data.scan : undefined);
    };
    w.onerror = () => finish();
    w.postMessage({ file });
  }

  async function trySample() {
    try {
      const response = await fetch('/sample/bracket.step');
      if (!response.ok) throw new Error();
      start(new File([await response.blob()], 'bracket.step'));
    } catch {
      setError("The sample didn't load. Try again.");
    }
  }

  async function send(d: Draft, user: User) {
    setStep('send');
    setError('');
    try {
      await sendDraft(supabase!, user.id, d);
      await clearDraft().catch(() => {});
      setSentTo(user.email || (user.phone ? `+${user.phone.replace(/^\+/, '')}` : ''));
      setStep('sent');
    } catch {
      setError("It didn't send. Check your internet and try again.");
      toForm(d, 'quantity');
    }
  }

  /** The form after the scan: the configurator for a part, the short form for anything else. */
  function toForm(d: Draft, at: ConfigureStep) {
    if (d.kind !== 'make') return setStep('details');
    setConfigureAt(at);
    setStep('configure');
  }

  /** The fix page takes over from here: it gets the file and the scan through the browser's storage. */
  async function fix(d: Draft) {
    try {
      await saveDraft({ ...d, kind: 'fix' });
      // Inside the dashboard, the fix page opens there too, in place, with the menu still beside it (AppShell listens).
      if (location.pathname.startsWith('/app')) dispatchEvent(new CustomEvent('cms-go', { detail: '/app/fix?from=scan' }));
      else location.assign('/fix?from=scan');
    } catch {
      setError("That didn't open. Try again.");
    }
  }

  async function next(e?: Event) {
    e?.preventDefault();
    // Parts are delivered, so we need to know where to. CAD fixes and designs are files.
    const part = draft!.kind === 'make' || draft!.kind === 'talk';
    const problem = (part && stateProblem(draft!.state)) || phoneProblem(draft!.phone);
    if (problem) return setError(problem);
    const { data } = (await supabase?.auth.getSession()) ?? {};
    if (data?.session) void send(draft!, data.session.user);
    else {
      setError('');
      setStep('sign-in');
    }
  }

  // The rest of the page can start an upload too: the sample, and the button at the bottom.
  useEffect(() => {
    const click = (e: Event) => {
      const action = (e.target as Element).closest<HTMLElement>('[data-upload]')?.dataset.upload;
      if (action === 'sample') void trySample();
      if (action === 'file') picker.current!.click();
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);

  // Back from signing in with Google: pick up where the customer left off.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('resume')) return;
    void (async () => {
      const { data } = (await supabase?.auth.getSession()) ?? {};
      history.replaceState(null, '', location.pathname);
      const saved = await loadDraft().catch(() => undefined);
      if (!saved) return;
      setDraft(saved);
      dialog.current!.showModal();
      if (data?.session) return send(saved, data.session.user);
      setError("Google sign-in didn't finish. Try again.");
      setStep('sign-in');
    })();
  }, []);

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer?.files[0];
    if (file) start(file);
  };
  // CNC and moulding are quoted after a conversation, through the short form.
  const quote = draft?.kind === 'talk' && CALL_PROCESSES.includes(draft.spec?.process ?? '') ? draft.spec!.process : '';
  // The configurator has its own Back button, at the bottom.
  const back = step === 'details' ? 'review' : step === 'sign-in' ? 'form' : undefined;
  const goBack = () => {
    setError('');
    if (back === 'review') setStep('review');
    else toForm(draft!, 'quantity');
  };

  return (
    <>
      <div
        class={`drop${over ? ' over' : ''}`} onDrop={drop} onDragLeave={() => setOver(false)}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      >
        <button class="btn big" onClick={() => picker.current!.click()}>{label}</button>
        <p>{prompt}</p>
        <input
          ref={picker} type="file" accept={ACCEPT} hidden
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) start(file);
          }}
        />
        {draft && step !== 'sent' && (
          <button class="link" onClick={() => dialog.current!.showModal()}>Go back to {draft.file.name}</button>
        )}
        {!dialog.current?.open && error && <p class="error" role="alert">{error}</p>}
      </div>

      <dialog ref={dialog} aria-label="Your part" class={(step === 'review' && draft?.scan) || step === 'configure' ? 'wide' : ''}>
        {draft && (
          <>
            <header>
              {back ? <button class="link" onClick={goBack}>← Back</button> : <span class="file">{draft.file.name}</span>}
              <button class="link" onClick={() => dialog.current!.close()}>Close</button>
            </header>

            {step === 'scan' && (
              <div class="narrow" role="status">
                <h2>Scanning your part</h2>
                <ul class="stages">
                  {STAGES.filter(([s]) => s !== 'load' || !QUICK.test(draft.file.name)).map(([s, label]) => {
                    const at = STAGES.findIndex(([x]) => x === stage) - STAGES.findIndex(([x]) => x === s);
                    return <li key={s} class={at > 0 ? 'done' : at === 0 ? 'now' : ''}>{label}</li>;
                  })}
                </ul>
                <p class="hint">This happens on your device. We don't see your file until you send it.</p>
              </div>
            )}

            {step === 'review' && (
              <Review
                draft={draft}
                onFix={() => void fix(draft)}
                onRetry={() => { dialog.current!.close(); picker.current!.click(); }}
                onMethod={(name) => change({ spec: withProcess(draft.spec ?? startSpec(draft), name, draft.scan?.report.thickness) })}
                onNext={(kind) => {
                  const d = { ...draft, kind, spec: draft.spec ?? startSpec(draft) };
                  setDraft(d);
                  toForm(d, 'start');
                }}
              />
            )}

            {step === 'configure' && (
              <Configure
                draft={draft} error={error} startAt={configureAt} onChange={change}
                onBack={() => { setError(''); setStep('review'); }}
                onSend={() => void next()}
              />
            )}

            {step === 'details' && (
              <form class="narrow stack" onSubmit={next}>
                {quote ? (
                  <>
                    <h2>Get a quote for {inSentence(quote)}</h2>
                    <p>Tell us how many you need, and anything that matters, like the material or a tolerance. We'll reply with a quote, or book a call.</p>
                  </>
                ) : (
                  <>
                    <h2>{DETAILS[draft.kind][0]}</h2>
                    <p>{DETAILS[draft.kind][1]}</p>
                  </>
                )}
                <label for="quantity">How many do you need?</label>
                <input
                  id="quantity" type="number" min="1" max="100000" step="1" required inputMode="numeric"
                  value={draft.quantity || ''} onInput={(e) => change({ quantity: Number(e.currentTarget.value) })}
                />
                <label for="note">Anything we should know? <span>Optional</span></label>
                <textarea id="note" rows={3} maxLength={2000} value={draft.note} onInput={(e) => change({ note: e.currentTarget.value })} />
                {(draft.kind === 'make' || draft.kind === 'talk') && <StateField id="state" value={draft.state} onChange={(state) => change({ state })} />}
                <PhoneField id="phone" value={draft} onChange={change} />
                {error && <p class="error" role="alert">{error}</p>}
                <button class="btn">Send to Zip Fabrication</button>
              </form>
            )}

            {step === 'sign-in' && (
              <div class="narrow">
                <h2>Where do we reach you?</h2>
                <p>Sign in so we can send you the price. You follow it from your dashboard.</p>
                {error && <p class="error" role="alert">{error}</p>}
                <SignIn returnTo={`${location.pathname}?resume=1`}beforeLeaving={() => saveDraft(draft)} onDone={(user) => send(draft, user)} />
              </div>
            )}

            {step === 'send' && <div class="narrow" role="status"><h2>Sending your part…</h2></div>}

            {step === 'sent' && (
              <div class="narrow" role="status">
                <h2>We've got it</h2>
                <p>We'll look at {draft.file.name} and contact you{sentTo && ` at ${sentTo}`}.</p>
                <a class="btn" href={`/app/order?id=${draft.id}`}>Follow it in your dashboard</a>
              </div>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
