/**
 * The battery tray drawn across the site. It is a real sheet metal layout: one flat
 * blank, four walls and two mounting tabs, bent up by `fold` (0 = flat, 1 = finished).
 */
import { add, facesViewer, path, project, steel, type Vec } from './iso';

type Point = [number, number];
export type Finish = 'steel' | 'wire' | 'sketch';

const LENGTH = 200;
const WIDTH = 120;
const WALL = 48;
const TAB = 26;
const THICK = 3;

/** A flat piece of the sheet. `u` runs along its bend line, `v` away from it, `n` is the inside face. */
interface Panel {
  origin: Vec;
  u: Vec;
  v: Vec;
  n: Vec;
  outline: Point[];
  holes: Point[][];
  bend?: [number, number];
}

function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
const circle = (x: number, y: number, r: number) => arc(x, y, r, 0, 345, 23);
const slot = (x: number, y: number, len: number, r: number): Point[] => [
  ...arc(x + len / 2, y, r, -90, 90, 8),
  ...arc(x - len / 2, y, r, 90, 270, 8),
];
/** A flange `w` wide and `h` tall, with its two free corners rounded. */
const flange = (w: number, h: number, r: number): Point[] => [
  [0, 0],
  [w, 0],
  ...arc(w - r, h - r, r, 0, 90, 5),
  ...arc(r, h - r, r, 90, 180, 5),
];

function bendUp(origin: Vec, u: Vec, v: Vec, n: Vec, angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const mix = (a: Vec, b: Vec, k: number): Vec => [a[0] * c + b[0] * k, a[1] * c + b[1] * k, a[2] * c + b[2] * k];
  return { origin, u, v: mix(v, n, s), n: mix(n, v, -s) };
}

/** Panels in back-to-front drawing order. */
export function trayPanels(fold: number): Panel[] {
  const angle = (Math.min(1, Math.max(0, fold)) * Math.PI) / 2;
  const up: Vec = [0, 0, 1];

  const wall = (origin: Vec, u: Vec, v: Vec, w: number, h: number, r: number, holes: Point[][]): Panel => ({
    ...bendUp(origin, u, v, up, angle),
    outline: flange(w, h, r),
    holes,
    bend: [0, w],
  });
  const tab = (on: Panel): Panel => ({
    ...bendUp(add(on.origin, on.v, WALL), on.u, on.v, on.n, -angle),
    outline: flange(WIDTH, TAB, 9),
    holes: [circle(24, 14, 5), circle(WIDTH - 24, 14, 5)],
    bend: [0, WIDTH],
  });

  const backEnd = wall([0, 0, 0], [0, 1, 0], [-1, 0, 0], WIDTH, WALL, 0.01, []);
  const frontEnd = wall([LENGTH, 0, 0], [0, 1, 0], [1, 0, 0], WIDTH, WALL, 0.01, [slot(WIDTH / 2, 25, 26, 7)]);
  const backSide = wall([0, 0, 0], [1, 0, 0], [0, -1, 0], LENGTH, WALL, 10, []);
  const frontSide = wall([0, WIDTH, 0], [1, 0, 0], [0, 1, 0], LENGTH, WALL, 10, [
    slot(50, 25, 30, 6),
    slot(LENGTH - 50, 25, 30, 6),
  ]);
  const base: Panel = {
    origin: [0, 0, 0],
    u: [1, 0, 0],
    v: [0, 1, 0],
    n: up,
    outline: [[0, 0], [LENGTH, 0], [LENGTH, WIDTH], [0, WIDTH]],
    holes: [30, 60, 90].flatMap((y) => [55, 145].map((x) => slot(x, y, 44, 5))),
  };
  return [tab(backEnd), backEnd, backSide, base, frontSide, frontEnd, tab(frontEnd)];
}

const at = (p: Panel, [u, v]: Point, depth = 0): Vec => add(add(add(p.origin, p.u, u), p.v, v), p.n, -depth);

/** SVG markup for the tray. Used at build time and again in the browser as the slider moves. */
export function trayMarkup(fold: number, finish: Finish = 'steel'): string {
  const panels = trayPanels(fold);
  const out: string[] = [];

  if (finish === 'steel') {
    const ground = (v: Vec): Vec => [v[0] - v[2] * 0.25 - 6, v[1] + v[2] * 0.1 + 14, -12];
    out.push(`<path class="shadow" d="${panels.map((p) => path(p.outline.map((q) => ground(at(p, q))))).join('')}"/>`);
  }

  for (const p of panels) {
    const inside = facesViewer(p.n);
    const face = (q: Point) => at(p, q, inside ? 0 : THICK);
    const paint = (n: Vec) => (finish === 'steel' ? ` fill="${steel(n)}"` : '');

    if (finish !== 'sketch') {
      // The sheet's thin edges.
      p.outline.forEach((a, i) => {
        const b = p.outline[(i + 1) % p.outline.length]!;
        const [du, dv] = [b[0] - a[0], b[1] - a[1]];
        const len = Math.hypot(du, dv);
        if (len < 0.1) return;
        const normal = add(add([0, 0, 0], p.u, dv / len), p.v, -du / len);
        if (facesViewer(normal)) {
          out.push(`<path class="edge"${paint(normal)} d="${path([at(p, a), at(p, b), at(p, b, THICK), at(p, a, THICK)])}"/>`);
        }
      });
    }

    const shape = [p.outline, ...p.holes].map((ring) => path(ring.map(face))).join('');
    const normal: Vec = inside ? p.n : [-p.n[0], -p.n[1], -p.n[2]];
    out.push(`<path class="face" fill-rule="evenodd"${paint(normal)} d="${shape}"/>`);
  }

  // Bend lines are marked on the flat blank and fade as the metal comes up.
  if (finish === 'steel' && fold < 1) {
    for (const p of panels) {
      if (!p.bend) continue;
      const [a, b] = p.bend.map((u) => project(at(p, [u, 0])));
      out.push(
        `<path class="bend" opacity="${(1 - fold).toFixed(2)}" d="M${a!.join(' ')}L${b!.join(' ')}"/>`,
      );
    }
  }
  return out.join('');
}
