/** Reads an STL mesh (binary or text): its size, how many separate pieces, its thinnest wall, and a drawing. */
import { cross, dot, length, sub, unit } from './geometry';
import { mm } from './rules';
import { thinnestWall } from './sheet';
import type { Finding, Scan, Vec } from './types';

/** Every triangle's three corners, nine numbers per triangle. */
export function readStl(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.byteLength >= 84 ? view.getUint32(80, true) : 0;
  if (count && 84 + count * 50 === bytes.byteLength) {
    const out = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      const at = 84 + t * 50 + 12; // Skip the stored normal: it's often wrong, and worked out again anyway.
      for (let k = 0; k < 9; k++) out[t * 9 + k] = view.getFloat32(at + k * 4, true);
    }
    return out;
  }
  const text = new TextDecoder().decode(bytes);
  const numbers: number[] = [];
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) numbers.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!numbers.length || numbers.length % 9 || numbers.some((n) => !Number.isFinite(n))) throw new Error("This STL file couldn't be read");
  return new Float32Array(numbers);
}

export function scanStl(bytes: Uint8Array): Scan {
  const raw = readStl(bytes);
  // Join corners that sit on the same spot, so triangles know their neighbours.
  const points: Vec[] = [];
  const seen = new Map<string, number>();
  const ids = new Uint32Array(raw.length / 3);
  for (let i = 0; i < raw.length; i += 3) {
    const p: Vec = [raw[i]!, raw[i + 1]!, raw[i + 2]!];
    const key = p.map((v) => Math.round(v * 1000)).join();
    let id = seen.get(key);
    if (id === undefined) {
      id = points.push(p) - 1;
      seen.set(key, id);
    }
    ids[i / 3] = id;
  }
  const triangles: [number, number, number][] = [];
  for (let i = 0; i < ids.length; i += 3) {
    const t: [number, number, number] = [ids[i]!, ids[i + 1]!, ids[i + 2]!];
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) triangles.push(t);
  }
  if (!triangles.length) throw new Error('This STL file has no shape in it');

  const low: Vec = [Infinity, Infinity, Infinity];
  const high: Vec = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { low[i] = Math.min(low[i]!, p[i]!); high[i] = Math.max(high[i]!, p[i]!); }
  const size = sub(high, low).map((v) => Math.round(v * 10) / 10) as Vec;

  // Separate pieces: groups of triangles that share no corner with each other.
  const parent = points.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (const [a, b, c] of triangles) { parent[root(b)] = root(a); parent[root(c)] = root(a); }
  const pieces = new Set(triangles.map(([a]) => root(a))).size;

  const findings: Finding[] = [];
  const biggest = Math.max(...size);
  if (biggest < 10) findings.push({ rule: 'units', title: `The whole part is only ${mm(biggest)}`, detail: 'Check the units it was exported in.', at: [] });
  if (pieces > 1) findings.push({ rule: 'bodies', title: `The file has ${pieces} separate pieces`, detail: 'Should they be one part, or separate parts?', at: [] });

  return { report: { size, findings, thinnest: thinnestWall(points, triangles) }, drawing: draw(points, triangles) };
}

/** The mesh for the 3D view, with lines along its sharp edges and open borders. */
function draw(points: Vec[], triangles: [number, number, number][]) {
  const normals = triangles.map(([a, b, c]) => {
    const n = cross(sub(points[b]!, points[a]!), sub(points[c]!, points[a]!));
    return length(n) ? unit(n) : n;
  });
  const sides = new Map<string, number[]>();
  triangles.forEach((t, i) => t.forEach((a, k) => {
    const b = t[(k + 1) % 3]!;
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    const list = sides.get(key);
    if (list) list.push(i);
    else sides.set(key, [i]);
  }));
  const lines: number[] = [];
  const SHARP = Math.cos((35 * Math.PI) / 180);
  for (const [key, list] of sides) {
    if (list.length === 2 && dot(normals[list[0]!]!, normals[list[1]!]!) > SHARP) continue;
    const [a, b] = key.split('_').map(Number) as [number, number];
    lines.push(...points[a]!, ...points[b]!);
  }
  return { positions: new Float32Array(points.flat()), index: new Uint32Array(triangles.flat()), lines: new Float32Array(lines) };
}
