import type { Vec } from './types';

export type Point = [number, number];

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const along = (a: Vec, d: Vec, k: number): Vec => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec): Vec => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mean = (points: Vec[]): Vec => {
  const s: Vec = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) s[i]! += p[i]! / points.length;
  return s;
};

/** Two directions that make a flat coordinate system facing `n`. */
export function basis(n: Vec): [Vec, Vec] {
  const u = unit(cross(Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], n));
  return [u, cross(n, u)];
}

export function area(loop: Point[]): number {
  let s = 0;
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  });
  return s / 2;
}

/** Least-squares circle, with the worst distance of any point from it. */
export function fitCircle(points: Point[]): { x: number; y: number; r: number; error: number } | null {
  const n = points.length;
  const cx = points.reduce((s, p) => s + p[0], 0) / n;
  const cy = points.reduce((s, p) => s + p[1], 0) / n;
  let [uu, uv, vv, uw, vw] = [0, 0, 0, 0, 0];
  for (const [x, y] of points) {
    const u = x - cx;
    const v = y - cy;
    const w = u * u + v * v;
    uu += u * u;
    uv += u * v;
    vv += v * v;
    uw += u * w;
    vw += v * w;
  }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-12) return null;
  const a = (uw * vv - vw * uv) / det / 2;
  const b = (vw * uu - uw * uv) / det / 2;
  const [x, y] = [cx + a, cy + b];
  const r = Math.sqrt(a * a + b * b + (uu + vv) / n);
  const error = Math.max(...points.map((p) => Math.abs(Math.hypot(p[0] - x, p[1] - y) - r)));
  return { x, y, r, error };
}

/** Narrowest width of a shape, measured square to each of its sides. */
export function narrowest(loop: Point[]): number {
  let best = Infinity;
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) return;
    let [lo, hi] = [Infinity, -Infinity];
    for (const p of loop) {
      const d = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    best = Math.min(best, hi - lo);
  });
  return best;
}

function pointToSegment(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Gap between two segments that don't cross. */
export const segmentGap = (a: Point, b: Point, c: Point, d: Point) =>
  Math.min(pointToSegment(a, c, d), pointToSegment(b, c, d), pointToSegment(c, a, b), pointToSegment(d, a, b));

/** Direction the given unit normals all sit square to: the axis of a cylinder. */
export function commonAxis(normals: Vec[]): Vec | null {
  let best: Vec = [0, 0, 0];
  const first = normals[0]!;
  for (const n of normals) {
    const c = cross(first, n);
    if (length(c) > length(best)) best = c;
  }
  if (length(best) < 0.02) return null;
  const axis = unit(best);
  return normals.every((n) => Math.abs(dot(n, axis)) < 0.01) ? axis : null;
}
