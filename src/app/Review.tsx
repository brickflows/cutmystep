import { lazy, Suspense } from 'preact/compat';
import { useMemo } from 'preact/hooks';
import { inSentence, METHODS } from '../lib/catalogue';
import { verdict, type Verdict } from '../lib/methods';
import type { Draft, Kind } from '../lib/request';
import { problems, summarize } from '../lib/scan/summary';
import { useFixFee } from './useFixFee';

const Viewer = lazy(() => import('./Viewer'));

interface Props {
  draft: Draft;
  /** Pay us to fix the model. */
  onFix: () => void;
  /** Close this and pick a corrected file. */
  onRetry: () => void;
  onNext: (kind: Kind) => void;
  /** The customer picked another way of making it. */
  onMethod: (name: string) => void;
}

const number = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 });

/** What the scan measured, in a few words: size, thickness, bends and holes. */
export function partFacts(scan: NonNullable<Draft['scan']>) {
  const { size, thickness, bends, holes } = scan.report;
  return [
    size.filter((v, i) => i < 2 || v > 0).map((v) => number.format(v)).join(' × ') + ' mm',
    thickness && `${number.format(thickness)} mm thick`,
    !!bends && `${bends} ${bends === 1 ? 'bend' : 'bends'}`,
    !!holes && `${holes} ${holes === 1 ? 'hole' : 'holes'}`,
  ].filter(Boolean) as string[];
}

/** "for laser cutting", "for 3D printing" */
const forMethod = (m: string) => `for ${inSentence(m)}`;

/** The ways to make it, as chips. Whether the part can be made is checked for the one picked. */
function Methods({ method, onMethod }: { method: string; onMethod: (m: string) => void }) {
  return (
    <fieldset class="methods">
      <legend>How will it be made?</legend>
      <div class="method-chips">
        {METHODS.map((m) => (
          <label key={m || 'none'}>
            <input type="radio" name="method" checked={method === m} onChange={() => onMethod(m)} />
            <span>{m || 'Not sure'}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A better way to make it, with a button to switch. */
function Better({ v, onMethod }: { v: Verdict; onMethod: (m: string) => void }) {
  if (!v.better) return null;
  return (
    <div class="better" role="note">
      <p>{v.better.text}</p>
      <div>{v.better.to.map((to) => <button key={to} type="button" class="btn sm plain" onClick={() => onMethod(to)}>Switch to {to}</button>)}</div>
    </div>
  );
}

export function Review({ draft, onFix, onRetry, onNext, onMethod }: Props) {
  const { scan } = draft;
  const method = draft.spec?.process ?? '';
  const v = verdict(method, scan?.report, draft.file.name);
  // The 3D view without markers: customers learn how many problems there are, not where.
  const plain = useMemo(() => scan && { ...scan, report: { ...scan.report, findings: [] } }, [scan]);
  const fee = useFixFee();

  if (!scan || !plain) {
    return (
      <div class="narrow">
        <h2>We'll check this one ourselves</h2>
        <p>Our scanner can't read this kind of file, so an engineer checks it by hand. Tell us how it will be made and we'll send you a price.</p>
        <Methods method={method} onMethod={onMethod} />
        <Better v={v} onMethod={onMethod} />
        <button class="btn" onClick={() => onNext(v.call ? 'talk' : 'make')}>{v.call ? 'Ask for a quote' : 'Continue'}</button>
        {!v.call && <button class="link" onClick={() => onNext('talk')}>Not a part to make? Talk to us</button>}
      </div>
    );
  }

  const { findings } = v;
  const groups = summarize(findings);

  return (
    <div class="review">
      <Suspense fallback={<div class="viewer" />}>
        <Viewer scan={plain} selected={null} onSelect={() => {}} />
      </Suspense>
      <div class="results">
        <div class="list">
          <p class="facts">{partFacts(scan).join(' · ')}</p>
          <Methods method={method} onMethod={onMethod} />
          <Better v={v} onMethod={onMethod} />

          {v.kind === 'choose' && (
            <>
              <h2>Pick how it will be made</h2>
              <p>Whether a part can be made depends on how it's made, so we check it for the way you pick. Not sure? Our engineers can suggest one.</p>
            </>
          )}
          {v.kind === 'by-hand' && (
            <>
              <h2>An engineer checks this one</h2>
              <p>{v.note}</p>
            </>
          )}
          {v.kind === 'checked' && findings.length === 0 && (
            <>
              <h2>Nothing looks wrong {forMethod(method)}</h2>
              <p>{v.note ?? "We'll still check it by hand before anything is made."}</p>
            </>
          )}
          {v.kind === 'checked' && findings.length > 0 && (
            <>
              <p class="verdict" role="status"><span aria-hidden="true">!</span>{problems(findings.length)} {forMethod(method)}</p>
              <h2>This part won't make as it is</h2>
              <ul class="groups">{groups.map((g) => <li key={g}>{g}</li>)}</ul>
              <p>
                Each one would cost you a wasted part, or one that doesn't fit. Fix the model and upload it again,
                or let our engineers fix it for you and send back a corrected file, ready to make.
              </p>
              {v.note && <p>{v.note}</p>}
              <ul class="locked" aria-hidden="true">
                {findings.slice(0, 3).map((_, i) => <li key={i}><span class="mark">{i + 1}</span><i /><i /></li>)}
              </ul>
            </>
          )}
        </div>
        <div class={findings.length ? 'actions stacked' : 'actions'}>
          {v.kind === 'choose' && (
            <>
              <button class="btn" onClick={() => onNext('make')}>Send it to our engineers</button>
              <button class="btn plain" onClick={() => onNext('talk')}>Talk to us</button>
            </>
          )}
          {v.kind === 'by-hand' && (v.call
            ? <button class="btn" onClick={() => onNext('talk')}>Ask for a quote</button>
            : (
              <>
                <button class="btn" onClick={() => onNext('make')}>Get a price</button>
                <button class="btn plain" onClick={() => onNext('talk')}>Talk to us</button>
              </>
            ))}
          {v.kind === 'checked' && (findings.length === 0 ? (
            <>
              <button class="btn" onClick={() => onNext('make')}>Get a price</button>
              <button class="btn plain" onClick={() => onNext('talk')}>Talk to us</button>
            </>
          ) : (
            <>
              <button class="btn" onClick={onFix}>Let us fix it{fee && ` · ${fee}`}</button>
              <button class="btn plain" onClick={onRetry}>Re-upload and try again</button>
            </>
          ))}
        </div>
        {v.kind === 'checked' && findings.length > 0 && (
          <p class="anyway"><button class="link" onClick={() => onNext('make')}>They're on purpose. Get a price anyway</button></p>
        )}
      </div>
    </div>
  );
}
