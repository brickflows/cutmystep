/** Runs the scan off the main thread, so the page stays responsive on big files. */
import wasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url';
import { scanDxf } from './dxf';
import { scanStep } from './step';
import { scanStl } from './stl';
import type { Scan } from './types';

export type Stage = 'load' | 'read' | 'check';
export type Message = { stage: Stage } | { scan: Scan } | { error: string };

const send = (m: Message) => postMessage(m);

self.onmessage = async ({ data }: MessageEvent<{ file: File }>) => {
  try {
    const { file } = data;
    if (/\.dxf$/i.test(file.name)) {
      send({ stage: 'read' });
      const text = await file.text();
      send({ stage: 'check' });
      return send({ scan: scanDxf(text) });
    }
    if (/\.stl$/i.test(file.name)) {
      send({ stage: 'read' });
      const bytes = new Uint8Array(await file.arrayBuffer());
      send({ stage: 'check' });
      return send({ scan: scanStl(bytes) });
    }
    send({ stage: 'load' });
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error('The scanner did not load');
    const wasm = await response.arrayBuffer();
    send({ stage: 'read' });
    const bytes = new Uint8Array(await file.arrayBuffer());
    send({ scan: await scanStep(bytes, wasm, () => send({ stage: 'check' })) });
  } catch (e) {
    send({ error: e instanceof Error ? e.message : String(e) });
  }
};
