import load from 'occt-import-js';
import { scanSolid } from './sheet';
import type { Scan } from './types';

/** Reads and checks a STEP file. `onRead` runs once the file is read and checking starts. */
export async function scanStep(bytes: Uint8Array, wasmBinary?: ArrayBuffer, onRead?: () => void): Promise<Scan> {
  const occt = await load(wasmBinary && { wasmBinary });
  const result = occt.ReadStepFile(bytes, {
    linearUnit: 'millimeter',
    linearDeflectionType: 'absolute_value',
    linearDeflection: 0.1,
    angularDeflection: 0.2,
  });
  if (!result.success) throw new Error("This STEP file couldn't be read");
  onRead?.();
  return scanSolid(
    result.meshes.map((m) => ({ positions: m.attributes.position.array, index: m.index.array, faces: m.brep_faces })),
  );
}
