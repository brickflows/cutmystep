import { useState } from 'preact/hooks';
import { EXTRAS, guessProcess, nearestThickness, PROCESSES, THICKNESSES, WHEN } from '../lib/catalogue';
import type { Draft, Spec } from '../lib/request';
import { PhoneField } from './PhoneField';
import { partFacts } from './Review';
import { StateField } from './StateField';

/**
 * After the scan, a few short steps to say how the part should be made: material and thickness, extras, then how
 * many and by when. The way to make it was picked on the scan result, because the check depends on it; it's the
 * first step along the top, and clicking it goes back there. The chosen values show in the steps, and everything
 * so far in the panel on the right, like the big online fabricators. There's no instant price yet.
 */
type Part = 'material' | 'extras' | 'quantity';
/** Where to open: the first step, or the last one when coming back to it. */
export type Step = 'start' | 'quantity';

const TITLE: Record<Part, string> = { material: 'Material', extras: 'Extras', quantity: 'Quantity' };
const QUICK = [1, 2, 5, 10, 25, 50, 100];
const MAX = 100000;

/** First choices for a new part, guessed from the file. */
export function startSpec(draft: Draft): Spec {
  const process = guessProcess(draft.file.name, draft.scan);
  const sheet = PROCESSES.find((p) => p.name === process)?.sheet;
  return { process, material: '', thickness: sheet ? nearestThickness(draft.scan?.report.thickness) : null, extras: [], when: WHEN[0]! };
}

interface Props {
  draft: Draft;
  error: string;
  startAt: Step;
  onChange: (part: Partial<Draft>) => void;
  /** Back to the scan result, where the way to make it is picked. */
  onBack: () => void;
  onSend: () => void;
}

export function Configure({ draft, error, startAt, onChange, onBack, onSend }: Props) {
  const spec = draft.spec ?? startSpec(draft);
  const process = PROCESSES.find((p) => p.name === spec.process);
  const steps: Part[] = [...(process ? (['material'] as const) : []), ...(process?.extras.length ? (['extras'] as const) : []), 'quantity'];
  const [at, setAt] = useState<Part>(startAt === 'quantity' ? 'quantity' : steps[0]!);
  const here = Math.max(0, steps.indexOf(at));
  const step = steps[here]!;
  const [seen, setSeen] = useState(startAt === 'quantity' ? steps.length - 1 : 0);

  const set = (part: Partial<Spec>) => onChange({ spec: { ...spec, ...part } });
  const go = (i: number) => {
    setAt(steps[i]!);
    setSeen((s) => Math.max(s, i));
    document.querySelector('.cfg-main')?.scrollTo(0, 0);
  };
  const fromFile = nearestThickness(draft.scan?.report.thickness);
  const facts = draft.scan ? partFacts(draft.scan) : [];
  const bends = draft.scan?.report.bends ?? 0;
  const ext = (draft.file.name.split('.').pop() || 'file').slice(0, 4).toUpperCase();
  const quantity = (n: number) => onChange({ quantity: Math.min(MAX, Math.max(1, Math.round(n) || 1)) });

  const label = (s: Part, i: number) => {
    if (i > seen) return TITLE[s];
    if (s === 'material') {
      const t = spec.thickness ? `${spec.thickness} mm` : '';
      return spec.material ? `${t} ${spec.material}`.trim() : t || 'Engineers choose';
    }
    if (s === 'extras') return spec.extras.length ? `${spec.extras.length} ${spec.extras.length === 1 ? 'extra' : 'extras'}` : 'No extras';
    return `${draft.quantity} ${draft.quantity === 1 ? 'piece' : 'pieces'}`;
  };

  const last = here === steps.length - 1;
  return (
    <div class="cfg">
      <ol class="cfg-steps" aria-label="Steps">
        <li class="done">
          <button type="button" title="Change how it's made" onClick={onBack}>
            <span class="n" aria-hidden="true">✓</span>{spec.process || 'Engineers choose how'}
          </button>
        </li>
        {steps.map((s, i) => (
          <li key={s} class={i === here ? 'now' : i <= seen ? 'done' : ''}>
            <button type="button" disabled={i > seen} aria-current={i === here ? 'step' : undefined} onClick={() => go(i)}>
              <span class="n" aria-hidden="true">{i < here || (i <= seen && i !== here) ? '✓' : i + 2}</span>{label(s, i)}
            </button>
          </li>
        ))}
      </ol>

      <div class="cfg-body">
        <div class="cfg-main">
          {step === 'material' && process && (
            <>
              <fieldset>
                <legend><h2>What should it be made from?</h2></legend>
                <p class="lede">{process.name} works with these. Not sure? Leave it to us.</p>
                <div class="cfg-cards">
                  {process.materials.map((m) => (
                    <label class="cfg-card" key={m.name}>
                      <input type="radio" name="material" checked={spec.material === m.name} onChange={() => set({ material: m.name })} />
                      <strong>{m.name}</strong>
                      <span>{m.text}</span>
                    </label>
                  ))}
                  <label class="cfg-card wide">
                    <input type="radio" name="material" checked={!spec.material} onChange={() => set({ material: '' })} />
                    <strong>Not sure, you choose</strong>
                    <span>Tell us what the part does in your note, and we'll suggest a material with your price.</span>
                  </label>
                </div>
              </fieldset>
              {process.sheet && (
                <fieldset>
                  <legend class="cfg-label">Thickness</legend>
                  <div class="cfg-chips">
                    {THICKNESSES.map((t) => (
                      <label key={t}>
                        <input type="radio" name="thickness" checked={spec.thickness === t} onChange={() => set({ thickness: t })} />
                        <span>{t} mm{t === fromFile && <small>your file</small>}</span>
                      </label>
                    ))}
                    <label>
                      <input type="radio" name="thickness" checked={spec.thickness === null} onChange={() => set({ thickness: null })} />
                      <span>Not sure</span>
                    </label>
                  </div>
                  {fromFile && spec.thickness && spec.thickness !== fromFile && (
                    <p class="cfg-note">Your model is {fromFile} mm thick. We'll check its holes and bends still work at {spec.thickness} mm.</p>
                  )}
                </fieldset>
              )}
            </>
          )}

          {step === 'extras' && process && (
            <fieldset>
              <legend><h2>Anything extra?</h2></legend>
              <p class="lede">Optional. Skip this if your part doesn't need any.</p>
              {process.name === 'Cutting and bending' && bends > 0 && (
                <p class="cfg-info">Bending is included: your part has {bends} {bends === 1 ? 'bend' : 'bends'}.</p>
              )}
              <div class="cfg-cards">
                {process.extras.map((e) => (
                  <label class="cfg-card box" key={e}>
                    <input
                      type="checkbox" checked={spec.extras.includes(e)}
                      onChange={(ev) => set({ extras: ev.currentTarget.checked ? [...spec.extras, e] : spec.extras.filter((x) => x !== e) })}
                    />
                    <strong>{e}</strong>
                    <span>{EXTRAS[e]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {step === 'quantity' && (
            <>
              <h2>How many, and by when?</h2>
              <p class="lede">One part is fine. Bigger batches usually cost less per part.</p>
              <div class="cfg-qty">
                <div class="qty">
                  <button type="button" aria-label="One fewer" disabled={draft.quantity <= 1} onClick={() => quantity(draft.quantity - 1)}>−</button>
                  <input
                    type="number" min="1" max={MAX} step="1" inputMode="numeric" aria-label="How many" value={draft.quantity}
                    onInput={(e) => e.currentTarget.value && quantity(Number(e.currentTarget.value))}
                  />
                  <button type="button" aria-label="One more" onClick={() => quantity(draft.quantity + 1)}>+</button>
                </div>
                <div class="cfg-chips" role="group" aria-label="Common amounts">
                  {QUICK.map((n) => (
                    <button type="button" key={n} aria-pressed={draft.quantity === n} onClick={() => quantity(n)}><span>{n}</span></button>
                  ))}
                </div>
              </div>
              <fieldset>
                <legend class="cfg-label">When do you need it?</legend>
                <div class="cfg-chips">
                  {WHEN.map((w) => (
                    <label key={w}>
                      <input type="radio" name="when" checked={spec.when === w} onChange={() => set({ when: w })} />
                      <span>{w}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label class="cfg-label" for="cfg-note">Anything we should know? <span>Optional</span></label>
              <textarea
                id="cfg-note" rows={3} maxLength={2000} value={draft.note}
                placeholder="What the part does, a colour for powder coating, a tolerance that matters…"
                onInput={(e) => onChange({ note: e.currentTarget.value })}
              />
              <StateField id="cfg-state" value={draft.state} onChange={(state) => onChange({ state })} labelClass="cfg-label" />
              <PhoneField id="cfg-phone" value={draft} onChange={onChange} labelClass="cfg-label" />
            </>
          )}
        </div>

        <aside class="cfg-summary" aria-label="Your part">
          <div class="cfg-part">
            <span class="cfg-ext" aria-hidden="true">{ext}</span>
            <div><strong>{draft.file.name}</strong>{facts.length > 0 && <small>{facts.join(' · ')}</small>}</div>
          </div>
          <dl>
            <dt>Process</dt><dd>{spec.process || 'Engineers choose'}</dd>
            {process && <><dt>Material</dt><dd>{spec.material || 'Engineers choose'}</dd></>}
            {process?.sheet && <><dt>Thickness</dt><dd>{spec.thickness ? `${spec.thickness} mm` : 'Engineers choose'}</dd></>}
            {!!process?.extras.length && <><dt>Extras</dt><dd>{spec.extras.join(', ') || 'None'}</dd></>}
            <dt>Quantity</dt><dd>{draft.quantity}</dd>
            <dt>Needed</dt><dd>{spec.when}</dd>
            {draft.state && <><dt>Deliver to</dt><dd>{draft.state}</dd></>}
          </dl>
          <div class="cfg-price">
            <span>Price</span>
            <strong>From our engineers</strong>
            <p>We check your file by hand and send you a price in naira, with delivery included. You pay only if you accept it.</p>
          </div>
          <p class="cfg-safe">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
            Your design stays yours. Only our engineers and the fabricator making it see your file.
          </p>
        </aside>
      </div>

      <div class="cfg-foot">
        <button type="button" class="btn plain" onClick={() => (here ? go(here - 1) : onBack())}>Back</button>
        {error && <p class="error" role="alert">{error}</p>}
        <button type="button" class="btn" onClick={() => (last ? onSend() : go(here + 1))}>
          {last ? 'Send for a price' : `Next: ${TITLE[steps[here + 1]!]}`}
        </button>
      </div>
    </div>
  );
}
