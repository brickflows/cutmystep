/** The welded stand on the "What we make" section: square tube, welded at every joint. */
import { path, project, steel, type Vec } from './iso';

export interface Box {
  min: Vec;
  max: Vec;
}

const AXES = [0, 1, 2] as const;

/** True when `a` has to be drawn before `b` for boxes that don't intersect. */
export const isBehind = (a: Box, b: Box) =>
  AXES.some((i) => a.max[i] <= b.min[i]) && !AXES.some((i) => b.max[i] <= a.min[i]);

export function backToFront(boxes: Box[]): Box[] {
  const left = [...boxes];
  const sorted: Box[] = [];
  while (left.length) {
    const i = left.findIndex((b) => !left.some((a) => a !== b && isBehind(a, b)));
    if (i < 0) throw new Error('Boxes overlap in a loop and cannot be ordered');
    sorted.push(...left.splice(i, 1));
  }
  return sorted;
}

const L = 170;
const W = 110;
const H = 165;
const T = 11;

export function standBoxes(): Box[] {
  const boxes: Box[] = [];
  for (const x of [0, L - T]) for (const y of [0, W - T]) boxes.push({ min: [x, y, 0], max: [x + T, y + T, H] });
  for (const z of [28, 92, H - T]) {
    for (const y of [0, W - T]) boxes.push({ min: [T, y, z], max: [L - T, y + T, z + T] });
    for (const x of [0, L - T]) boxes.push({ min: [x, T, z], max: [x + T, W - T, z + T] });
  }
  for (const x of [48, 80, 112]) boxes.push({ min: [x, T, 28], max: [x + T, W - T, 28 + T] });
  return boxes;
}

export function standMarkup(): string {
  const faces = backToFront(standBoxes()).map(({ min: [x, y, z], max: [X, Y, Z] }) => {
    const quads: [Vec, Vec[]][] = [
      [[0, 0, 1], [[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]],
      [[0, 1, 0], [[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]]],
      [[1, 0, 0], [[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]]],
    ];
    return quads.map(([n, q]) => `<path class="tube" fill="${steel(n)}" d="${path(q)}"/>`).join('');
  });

  const welds: [Vec, Vec][] = [28, 92, H - T].flatMap((z) => [
    ...[T, L - T].map((x): [Vec, Vec] => [[x, W, z], [x, W, z + T]]),
    ...[T, W - T].map((y): [Vec, Vec] => [[L, y, z], [L, y, z + T]]),
  ]);
  const beads = welds.map((w) => `<path class="weld" d="M${w.map((p) => project(p).join(' ')).join('L')}"/>`);
  return faces.join('') + beads.join('');
}
