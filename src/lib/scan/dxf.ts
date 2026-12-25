/** Finds problems in a flat DXF drawing. */
import DxfParser from 'dxf-parser';
import { count, mm, oddHoles, RULES } from './rules';
import type { Finding, Scan, Vec } from './types';
import type { Point } from './geometry';

interface Stroke {
  points: Point[];
  closed: boolean;
  circle?: { at: Vec; diameter: number };
}

const TOUCH = 0.05;
/** DXF $INSUNITS codes, as mm per unit. */
const UNITS: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };

function arc(x: number, y: number, r: number, from: number, to: number): Point[] {
  while (to <= from) to += 2 * Math.PI;
  const n = Math.max(4, Math.ceil(((to - from) / (2 * Math.PI)) * 48));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}

/** One side of a polyline. `bulge` is the DXF measure of how far it curves. */
function side(a: Point, b: Point, bulge = 0): Point[] {
  if (!bulge) return [a, b];
  const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!chord) return [a, b];
  const r = (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge));
  const off = (chord * (1 - bulge * bulge)) / (4 * bulge);
  const x = (a[0] + b[0]) / 2 - (off * (b[1] - a[1])) / chord;
  const y = (a[1] + b[1]) / 2 + (off * (b[0] - a[0])) / chord;
  const from = Math.atan2(a[1] - y, a[0] - x);
  const to = Math.atan2(b[1] - y, b[0] - x);
  return bulge > 0 ? arc(x, y, r, from, to) : arc(x, y, r, to, from).reverse();
}

// The parser's types leave out most fields, so read entities loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function stroke(e: any): Stroke | null {
  switch (e.type) {
    case 'LINE':
      return { points: [[e.vertices[0].x, e.vertices[0].y], [e.vertices[1].x, e.vertices[1].y]], closed: false };
    case 'CIRCLE':
      return {
        points: arc(e.center.x, e.center.y, e.radius, 0, 2 * Math.PI),
        closed: true,
        circle: { at: [e.center.x, e.center.y, 0], diameter: e.radius * 2 },
      };
    case 'ARC':
      return { points: arc(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle), closed: false };
    case 'LWPOLYLINE':
    case 'POLYLINE': {
      const v = e.vertices as { x: number; y: number; bulge?: number }[];
      const ring = e.shape ? [...v, v[0]!] : v;
      const points = ring.slice(1).flatMap((b, i) => side([ring[i]!.x, ring[i]!.y], [b.x, b.y], ring[i]!.bulge));
      return { points, closed: !!e.shape };
    }
    case 'ELLIPSE': {
      const { center: c, majorAxisEndPoint: m, axisRatio: k } = e;
      const points = arc(0, 0, 1, e.startAngle, e.endAngle).map(
        ([x, y]): Point => [c.x + m.x * x - m.y * k * y, c.y + m.y * x + m.x * k * y],
      );
      return { points, closed: Math.abs(e.endAngle - e.startAngle - 2 * Math.PI) < 1e-3 };
    }
    case 'SPLINE': {
      // Close enough for a preview and for finding the ends.
      const p = (e.fitPoints?.length ? e.fitPoints : e.controlPoints) as { x: number; y: number }[] | undefined;
      return p && p.length > 1 ? { points: p.map((q): Point => [q.x, q.y]), closed: !!e.closed } : null;
    }
    default:
      return null;
  }
}

export function scanDxf(text: string): Scan {
  const file = new DxfParser().parseSync(text);
  const unitCode = Number(file?.header?.['$INSUNITS'] ?? 0);
  const scale = UNITS[unitCode] ?? 1;
  const at = (p: Point): Point => [p[0] * scale, p[1] * scale];
  const strokes = (file?.entities ?? []).map(stroke).filter((s): s is Stroke => !!s && s.points.length > 1);
  if (!strokes.length) throw new Error('No lines in this drawing');
  for (const s of strokes) {
    s.points = s.points.map(at);
    if (s.circle) {
      s.circle.at = s.circle.at.map((v) => v * scale) as Vec;
      s.circle.diameter *= scale;
    }
  }

  const all = strokes.flatMap((s) => s.points);
  const range = (i: 0 | 1) => {
    let [lo, hi] = [Infinity, -Infinity];
    for (const p of all) {
      lo = Math.min(lo, p[i]);
      hi = Math.max(hi, p[i]);
    }
    return hi - lo;
  };
  const size: Vec = [Math.round(range(0) * 10) / 10, Math.round(range(1) * 10) / 10, 0];
  const findings: Finding[] = [];

  if (!UNITS[unitCode]) {
    findings.push({
      rule: 'units',
      title: "The drawing doesn't say what units it uses",
      detail: `We read it as millimetres, so it is ${mm(size[0])} by ${mm(size[1])}.`,
      at: [],
    });
  } else if (Math.max(...size) > RULES.sheetLength) {
    findings.push({
      rule: 'units',
      title: `The part is ${mm(Math.max(...size))} long`,
      detail: `A standard sheet is ${mm(RULES.sheetLength)}. Check the units, or it may need a join.`,
      at: [],
    });
  }

  // The same line drawn twice gets cut twice.
  const seen = new Set<string>();
  const doubled: Vec[] = [];
  const unique = strokes.filter((s) => {
    const ends = s.points.map((p) => `${Math.round(p[0] / TOUCH)},${Math.round(p[1] / TOUCH)}`);
    const key = [ends.join(' '), [...ends].reverse().join(' ')].sort()[0]!;
    if (!seen.has(key)) return !!seen.add(key);
    const m = s.points[Math.floor(s.points.length / 2)]!;
    doubled.push(s.circle?.at ?? [m[0], m[1], 0]);
    return false;
  });
  if (doubled.length) {
    findings.push({
      rule: 'doubled',
      title: `${count(doubled.length, 'line')} ${doubled.length === 1 ? 'is' : 'are'} drawn twice`,
      detail: 'The laser would cut there twice.',
      at: doubled,
    });
  }

  const ends = unique.filter((s) => !s.closed).flatMap((s) => [s.points[0]!, s.points.at(-1)!]);
  const loose = ends.filter((a, i) => !ends.some((b, j) => i !== j && Math.hypot(a[0] - b[0], a[1] - b[1]) < TOUCH));
  if (loose.length) {
    findings.push({
      rule: 'open',
      title: `${count(loose.length, 'line end')} ${loose.length === 1 ? "doesn't" : "don't"} join up`,
      detail: 'Cut lines need to make closed shapes. If these are bend lines, mark this as on purpose.',
      at: loose.map((p): Vec => [p[0], p[1], 0]),
    });
  }

  const circles = unique.flatMap((s) => (s.circle ? [s.circle] : []));
  findings.push(...oddHoles(circles));

  const lines = unique.flatMap((s) => s.points.slice(1).flatMap((b, i) => [...s.points[i]!, 0, ...b, 0]));
  return {
    report: { size, holes: circles.length, findings },
    drawing: { positions: new Float32Array(), index: new Uint32Array(), lines: new Float32Array(lines) },
  };
}
