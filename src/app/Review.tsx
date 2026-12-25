import { lazy, Suspense } from 'preact/compat';
import { useState } from 'preact/hooks';
import type { Answer, Draft, Kind } from '../lib/request';

const Viewer = lazy(() => import('./Viewer'));

interface Props {
  draft: Draft;
  onAnswer: (finding: number, answer: Answer) => void;
  onNext: (kind: Kind) => void;
}

const number = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 });

export function Review({ draft, onAnswer, onNext }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const { scan, answers } = draft;

  if (!scan) {
    return (
      <div class="narrow">
        <h2>We'll check this one ourselves</h2>
        <p>Our scanner can't read this file. Send it and we'll tell you what we find.</p>
        <button class="btn" onClick={() => onNext('talk')}>Continue</button>
      </div>
    );
  }

  const { findings, size, thickness, bends, holes } = scan.report;
  const mistakes = answers.filter((a) => a === 'mistake').length;
  const facts = [
    size.filter((v, i) => i < 2 || v > 0).map((v) => number.format(v)).join(' × ') + ' mm',
    thickness && `${number.format(thickness)} mm thick`,
    !!bends && `${bends} ${bends === 1 ? 'bend' : 'bends'}`,
    !!holes && `${holes} ${holes === 1 ? 'hole' : 'holes'}`,
  ].filter(Boolean);

  const select = (i: number) => {
    setSelected(i);
    document.getElementById(`finding-${i}`)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <div class="review">
      <Suspense fallback={<div class="viewer" />}>
        <Viewer scan={scan} selected={selected} onSelect={select} />
      </Suspense>
      <div class="results">
        <div class="list">
          <p class="facts">{facts.join(' · ')}</p>
          <h2>
            {findings.length === 0 && 'Nothing looks wrong'}
            {findings.length === 1 && 'We spotted 1 thing'}
            {findings.length > 1 && `We spotted ${findings.length} things`}
          </h2>
          <p>
            {findings.length
              ? 'Is each one a mistake, or on purpose?'
              : "We'll still check it by hand before anything is cut."}
          </p>
          <ol>
            {findings.map((f, i) => (
              <li key={i} id={`finding-${i}`} class={selected === i ? 'on' : ''} onClick={() => setSelected(i)}>
                <span class="mark" aria-hidden="true">{i + 1}</span>
                <fieldset>
                  <legend>{f.title}</legend>
                  <p>{f.detail}</p>
                  <div class="choice">
                    {(['mistake', 'purpose'] as const).map((a) => (
                      <label key={a}>
                        <input
                          type="radio" name={`answer-${i}`} checked={answers[i] === a}
                          onFocus={() => setSelected(i)} onChange={() => onAnswer(i, a)}
                        />
                        <span>{a === 'mistake' ? 'Mistake' : 'On purpose'}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>
        </div>
        <div class="actions">
          <button class="btn" onClick={() => onNext(mistakes ? 'fix' : 'make')}>
            {mistakes ? `Fix ${mistakes === 1 ? 'it' : `these ${mistakes}`} for me` : 'Get a price'}
          </button>
          <button class="btn plain" onClick={() => onNext('talk')}>Talk to us</button>
        </div>
      </div>
    </div>
  );
}
