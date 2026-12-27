import { lazy, Suspense } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { fileLink } from '../../lib/orders';
import { findingsFor } from '../../lib/methods';
import { SCANNABLE, scanFile } from '../../lib/scan/run';
import type { Scan } from '../../lib/scan/types';
import { Icon } from './ui';

const Viewer = lazy(() => import('../Viewer'));

interface Props {
  path: string;
  name: string;
  /** The way the customer picked to make it: the team sees where its problems are. */
  method?: string;
  /** Team members see numbered markers on the problems; customers see the part only. */
  marks: boolean;
}

/** Saves data on phones: the STEP reader is a 7.6 MB download the first time, so it waits for a tap there. */
const startsOnItsOwn = () => matchMedia('(min-width: 900px)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * The model that was sent, in 3D, to turn around and zoom: so the customer can see it's the right file (CAD files
 * are often called things like part111_222.stp), and the team can see what they're making.
 */
export function ModelView({ path, name, method, marks }: Props) {
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>(startsOnItsOwn() ? 'loading' : 'idle');
  const [scan, setScan] = useState<Scan | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    if (state !== 'loading') return;
    let stop = () => {};
    let gone = false;
    void (async () => {
      try {
        const response = await fetch(await fileLink(path, name));
        if (!response.ok) throw new Error();
        const job = scanFile(new File([await response.blob()], name));
        stop = job.stop;
        const result = await job.done;
        if (gone) return;
        if (!result) throw new Error();
        // Older requests have no way picked: the team sees everything the scan found.
        const findings = !marks ? [] : method !== undefined ? findingsFor(method, result.report, name) : result.report.findings;
        setScan({ ...result, report: { ...result.report, findings } });
        setState('idle');
      } catch {
        if (!gone) setState('failed');
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, [state, path]);

  if (!SCANNABLE.test(name)) return null;
  return (
    <div class="model">
      {scan ? (
        <Suspense fallback={<div class="viewer" />}>
          <Viewer scan={scan} selected={selected} onSelect={setSelected} />
        </Suspense>
      ) : (
        <div class="model-wait">
          {state === 'loading' && <><span class="spinner" aria-hidden="true" /><p role="status">Opening the model…</p></>}
          {state === 'idle' && (
            <button class="btn plain" onClick={() => setState('loading')}><Icon name="box" size={15} />Show it in 3D</button>
          )}
          {state === 'failed' && (
            <>
              <p role="alert">This model didn't open here. Download it to check it in your CAD program.</p>
              <button class="link" onClick={() => setState('loading')}>Try again</button>
            </>
          )}
        </div>
      )}
      {scan && <p class="model-hint">Drag to turn it, scroll or pinch to zoom.{marks && !!scan.report.findings.length && ' Numbers mark the problems the scan found.'}</p>}
    </div>
  );
}
