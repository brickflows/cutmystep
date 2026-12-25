/** Shared isometric drawing helpers. x and y run along the ground, z is up, units are mm. */
export type Vec = [number, number, number];

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The viewer looks along -(1,1,1), so a face is visible when its normal points this way. */
export const facesViewer = (n: Vec) => n[0] + n[1] + n[2] > 1e-6;

const round = (n: number) => Math.round(n * 10) / 10;
export const project = ([x, y, z]: Vec): [number, number] => [
  round((x - y) * Math.cos(Math.PI / 6)),
  round((x + y) / 2 - z),
];

export const path = (points: Vec[]) => 'M' + points.map((p) => project(p).join(' ')).join('L') + 'Z';

const LIGHT: Vec = [0.2, 0.52, 0.83];
const DARK_STEEL = [92, 104, 124];
const LIGHT_STEEL = [238, 242, 247];

/** Steel colour for a face with this unit normal. */
export function steel(normal: Vec): string {
  const lit = Math.min(1, Math.max(0, dot(normal, LIGHT)) * 1.15);
  return `rgb(${DARK_STEEL.map((d, i) => Math.round(d + (LIGHT_STEEL[i]! - d) * lit)).join(' ')})`;
}
