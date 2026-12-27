/** Scans a file off the main thread, for pages that only need the result (e.g. the 3D view on an order). */
import type { Scan } from './types';
import type { Message, Stage } from './worker';

/** Files the scanner reads: STEP and STL models, DXF drawings. */
export const SCANNABLE = /\.(step|stp|dxf|stl)$/i;

/** Resolves with the scan, or nothing if the file couldn't be read. `stop` ends it early. */
export function scanFile(file: File, onStage?: (stage: Stage) => void): { done: Promise<Scan | undefined>; stop: () => void } {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const done = new Promise<Scan | undefined>((resolve) => {
    worker.onmessage = ({ data }: MessageEvent<Message>) => {
      if ('stage' in data) return onStage?.(data.stage);
      worker.terminate();
      resolve('scan' in data ? data.scan : undefined);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(undefined);
    };
  });
  worker.postMessage({ file });
  return { done, stop: () => worker.terminate() };
}
