import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { clearDraft, loadDraft, newDraft, saveDraft, sendDraft, type Draft, type Kind } from '../lib/request';
import type { Message, Stage } from '../lib/scan/worker';
import { supabase } from '../lib/supabase';
import { Review } from './Review';
import { SignIn } from './SignIn';

type Step = 'scan' | 'review' | 'details' | 'sign-in' | 'send' | 'sent';

const MAX_MB = 50;
const SCANNED = /\.(step|stp|dxf)$/i;
const ACCEPT = '.step,.stp,.dxf,.dwg,.iges,.igs,.sldprt,.pdf,image/*';
const STAGES: [Stage, string][] = [
  ['load', 'Loading the scanner'],
  ['read', 'Reading your file'],
  ['check', 'Checking holes, bends and edges'],
];
const DETAILS: Record<Kind, [title: string, text: string]> = {
  fix: ['We fix it, you approve it', "We'll contact you with a price for the fix. It counts towards the price of making the part."],
  make: ['Get a price', "We'll contact you to agree the price and the date. You pay after that."],
  talk: ['Talk to us', "Tell us what you need and we'll get back to you."],
};

export default function Uploader() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>('scan');
  const [stage, setStage] = useState<Stage>('load');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const worker = useRef<Worker | null>(null);

  const change = (part: Partial<Draft>) => setDraft((d) => d && { ...d, ...part });

  function start(file: File) {
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB.`);
    if (!file.size) return setError('That file is empty.');
    setError('');
    worker.current?.terminate();
    const fresh = newDraft(file);
    setDraft(fresh);
    dialog.current!.showModal();
    if (!SCANNED.test(file.name)) return setStep('review');

    setStep('scan');
    setStage(/\.dxf$/i.test(file.name) ? 'read' : 'load');
    const w = new Worker(new URL('../lib/scan/worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const finish = (scan?: Draft['scan']) => {
      w.terminate();
      if (scan) setDraft({ ...fresh, scan });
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
      setStep('details');
    }
  }

  async function next(e: Event) {
    e.preventDefault();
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
  const back = { details: 'review', 'sign-in': 'details' }[step as string] as Step | undefined;

  return (
    <>
      <div
        class={`drop${over ? ' over' : ''}`} onDrop={drop} onDragLeave={() => setOver(false)}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      >
        <button class="btn big" onClick={() => picker.current!.click()}>Upload your STEP</button>
        <p>or drop it here. DXF, drawings and photos work too.</p>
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

      <dialog ref={dialog} aria-label="Your part" class={step === 'review' && draft?.scan ? 'wide' : ''}>
        {draft && (
          <>
            <header>
              {back ? <button class="link" onClick={() => { setError(''); setStep(back); }}>← Back</button> : <span class="file">{draft.file.name}</span>}
              <button class="link" onClick={() => dialog.current!.close()}>Close</button>
            </header>

            {step === 'scan' && (
              <div class="narrow" role="status">
                <h2>Scanning your part</h2>
                <ul class="stages">
                  {STAGES.filter(([s]) => s !== 'load' || !/\.dxf$/i.test(draft.file.name)).map(([s, label]) => {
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
                onAnswer={(i, a) => {
                  const answers = [...draft.answers];
                  answers[i] = a;
                  change({ answers });
                }}
                onNext={(kind) => { change({ kind }); setStep('details'); }}
              />
            )}

            {step === 'details' && (
              <form class="narrow stack" onSubmit={next}>
                <h2>{DETAILS[draft.kind][0]}</h2>
                <p>{DETAILS[draft.kind][1]}</p>
                <label for="quantity">How many do you need?</label>
                <input
                  id="quantity" type="number" min="1" max="100000" step="1" required inputMode="numeric"
                  value={draft.quantity || ''} onInput={(e) => change({ quantity: Number(e.currentTarget.value) })}
                />
                <label for="note">Anything we should know? <span>Optional</span></label>
                <textarea id="note" rows={3} maxLength={2000} value={draft.note} onInput={(e) => change({ note: e.currentTarget.value })} />
                {error && <p class="error" role="alert">{error}</p>}
                <button class="btn">Send to CutMySTEP</button>
              </form>
            )}

            {step === 'sign-in' && (
              <div class="narrow">
                <h2>Where do we reach you?</h2>
                <p>No password. This is also how you'll see your parts later.</p>
                {error && <p class="error" role="alert">{error}</p>}
                <SignIn returnTo="/?resume=1" beforeLeaving={() => saveDraft(draft)} onDone={(user) => send(draft, user)} />
              </div>
            )}

            {step === 'send' && <div class="narrow" role="status"><h2>Sending your part…</h2></div>}

            {step === 'sent' && (
              <div class="narrow" role="status">
                <h2>We've got it</h2>
                <p>We'll look at {draft.file.name} and contact you{sentTo && ` at ${sentTo}`}.</p>
                <a class="btn" href="/account">See your parts</a>
              </div>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
