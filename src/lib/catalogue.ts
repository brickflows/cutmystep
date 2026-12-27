/**
 * What a customer can choose after uploading a part: how it's made, what from, extras, how many and when.
 * TODO(Mike): match these to what your fabricators really do and stock. Rename, add or remove freely; old orders
 * keep the words they were sent with. There are no prices here on purpose: the team prices each order by hand
 * until real rates are decided, and then this is where instant prices would come from.
 */
import type { Spec } from './request';
export interface Choice {
  name: string;
  text: string;
}

export interface Process extends Choice {
  /** Cut from sheet, so it has a thickness. */
  sheet: boolean;
  materials: Choice[];
  /** Extra work the customer can add. Empty skips that step. */
  extras: string[];
}

const METALS: Choice[] = [
  { name: 'Mild steel', text: 'Strong and the cheapest. Rusts unless painted or powder coated.' },
  { name: 'Stainless steel', text: "Doesn't rust. Harder to cut and bend, so it costs more." },
  { name: 'Aluminium', text: "Light and doesn't rust. Softer than steel." },
  { name: 'Galvanised steel', text: 'Mild steel with a zinc coat that slows rust.' },
];

const PLASTICS: Choice[] = [
  { name: 'PLA', text: 'Cheap and crisp. For models and fit checks; softens in hot sun.' },
  { name: 'PETG', text: 'Tougher than PLA, and copes better with heat and the outdoors.' },
  { name: 'ABS', text: 'Tough and heat resistant. For housings and parts that get handled.' },
  { name: 'TPU', text: 'Flexible and rubbery. Grips, seals and bumpers.' },
];

export const PROCESSES: Process[] = [
  { name: 'Laser cutting', text: 'Flat parts cut from sheet. Plates, gaskets, panels and brackets.', sheet: true, materials: METALS, extras: ['Tapped holes', 'Countersunk holes', 'Powder coating'] },
  { name: 'Cutting and bending', text: 'Cut, then bent on a press brake. Enclosures, trays, L and U brackets.', sheet: true, materials: METALS, extras: ['Tapped holes', 'Countersunk holes', 'Powder coating', 'Welding'] },
  { name: 'Welded frame', text: 'Pieces cut and welded together. Frames, stands, racks and mounts.', sheet: false, materials: METALS, extras: ['Powder coating', 'Tapped holes'] },
  { name: '3D printing', text: 'Prototypes, jigs, housings and fit checks, before you commit to metal.', sheet: false, materials: PLASTICS, extras: [] },
];

/** Ways we make things through a conversation, not the upload steps: we check the file by hand and quote. */
export const CALL_PROCESSES = ['CNC machining', 'Injection moulding'];

/** A way of making it, mid-sentence: "laser cutting", but "CNC machining" and "3D printing" stay as they are. */
export const inSentence = (name: string) => name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

/** Every way to make a part, in the order the scan result offers them. "" is "Not sure". */
export const METHODS = [...PROCESSES.map((p) => p.name), ...CALL_PROCESSES, ''];

export const EXTRAS: Record<string, string> = {
  'Tapped holes': 'Threads cut into holes, so screws go straight in.',
  'Countersunk holes': 'Holes shaped so screw heads sit flush.',
  'Powder coating': 'A tough painted finish. Put the colour in your note.',
  Welding: 'Bent pieces welded where they meet, for corners that hold.',
};

/** Common sheet thicknesses, in mm. */
export const THICKNESSES = [0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

export const WHEN = ['No rush', 'Within a week', 'As soon as possible'];

/** The likely way to make a file: from its type, and for a scanned sheet part, whether it has bends. */
export function guessProcess(fileName: string, scan?: { report: { thickness?: number; bends?: number } }): string {
  if (/\.(stl|3mf|obj)$/i.test(fileName)) return '3D printing';
  if (scan?.report.bends) return 'Cutting and bending';
  if (scan?.report.thickness || /\.dxf$/i.test(fileName)) return 'Laser cutting';
  return '';
}

/** The listed thickness closest to the model's, or nothing. */
export const nearestThickness = (t?: number) =>
  t ? THICKNESSES.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)) : null;

/** The choices after switching to another way of making it: keeps what still applies. */
export function withProcess(spec: Spec, name: string, fileThickness?: number): Spec {
  const p = PROCESSES.find((x) => x.name === name);
  return {
    ...spec,
    process: name,
    material: p?.materials.some((m) => m.name === spec.material) ? spec.material : '',
    thickness: p?.sheet ? (spec.thickness ?? nearestThickness(fileThickness)) : null,
    extras: spec.extras.filter((e) => p?.extras.includes(e)),
  };
}
