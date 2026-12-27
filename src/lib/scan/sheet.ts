/** Finds sheet metal problems in a solid model. */
import {
  along, area, basis, commonAxis, cross, dot, fitCircle, length, mean, narrowest, segmentGap, sub, unit,
  type Point,
} from './geometry';
import { count, mm, oddHoles, RULES, SLACK } from './rules';
import type { Body, Drawing, Finding, Scan, Vec } from './types';

interface Edge {
  a: number;
  b: number;
  /** The face on the other side, or -1. */
  next: number;
}
interface Face {
  triangles: [number, number, number][];
  /** Set for flat faces. */
  normal?: Vec;
  /** Set for round faces. */
  round?: { axis: Vec; centre: Vec; radius: number; hollow: boolean; sweep: number };
  edges: Edge[];
}
interface Solid {
  points: Vec[];
  faces: Face[];
}

function readSolid(body: Body): Solid {
  // Join the faces back together: each one comes with its own copy of the shared points.
  const points: Vec[] = [];
  const seen = new Map<string, number>();
  const ids: number[] = [];
  for (let i = 0; i < body.positions.length; i += 3) {
    const p: Vec = [body.positions[i]!, body.positions[i + 1]!, body.positions[i + 2]!];
    const key = p.map((v) => Math.round(v * 1000)).join();
    let id = seen.get(key);
    if (id === undefined) {
      id = points.push(p) - 1;
      seen.set(key, id);
    }
    ids.push(id);
  }

  const owner = new Map<string, number>();
  const faces = body.faces.map(({ first, last }, f): Face => {
    const triangles: Face['triangles'] = [];
    for (let t = first; t <= last; t++) {
      const tri = [0, 1, 2].map((k) => ids[body.index[t * 3 + k]!]!) as [number, number, number];
      if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]) continue;
      triangles.push(tri);
      tri.forEach((a, k) => owner.set(`${a}_${tri[(k + 1) % 3]}`, f));
    }
    return { triangles, edges: [] };
  });

  for (const face of faces) {
    const own = new Set<string>();
    for (const tri of face.triangles) tri.forEach((a, k) => own.add(`${a}_${tri[(k + 1) % 3]}`));
    for (const key of own) {
      const [a, b] = key.split('_').map(Number) as [number, number];
      if (!own.has(`${b}_${a}`)) face.edges.push({ a, b, next: owner.get(`${b}_${a}`) ?? -1 });
    }
    describe(face, points);
  }
  return { points, faces };
}

function triangleNormal(tri: [number, number, number], points: Vec[]): Vec {
  const [a, b, c] = tri.map((i) => points[i]!) as [Vec, Vec, Vec];
  return cross(sub(b, a), sub(c, a));
}

/** Works out whether a face is flat or round. */
function describe(face: Face, points: Vec[]) {
  const raw = face.triangles.map((t) => triangleNormal(t, points));
  const total = raw.reduce<Vec>((s, n) => along(s, n, 1), [0, 0, 0]);
  const whole = raw.reduce((s, n) => s + length(n), 0);
  if (!whole) return;
  if (length(total) / whole > 1 - 1e-6) {
    face.normal = unit(total);
    return;
  }
  // Skip slivers, whose direction is mostly rounding error.
  const normals = raw.filter((n) => length(n) > whole * 1e-4).map(unit);
  const axis = normals.length > 1 ? commonAxis(normals) : null;
  if (!axis) return;
  const [u, v] = basis(axis);
  const vertices = [...new Set(face.triangles.flat())].map((i) => points[i]!);
  const flat = vertices.map((p): Point => [dot(p, u), dot(p, v)]);
  const circle = fitCircle(flat);
  if (!circle || circle.error > Math.max(0.01, circle.r * 0.01)) return;

  const height = mean(vertices.map((p): Vec => [dot(p, axis), 0, 0]))[0];
  const centre = along(along(along([0, 0, 0], u, circle.x), v, circle.y), axis, height);
  const middle = mean(face.triangles[0]!.map((i) => points[i]!));
  const angles = flat.map((p) => Math.atan2(p[1] - circle.y, p[0] - circle.x)).sort((a, b) => a - b);
  const gap = Math.max(...angles.map((a, i) => (i ? a - angles[i - 1]! : a + 2 * Math.PI - angles.at(-1)!)));
  face.round = {
    axis,
    centre,
    radius: circle.r,
    hollow: dot(raw[0]!, sub(centre, middle)) > 0,
    sweep: 360 - (gap * 180) / Math.PI,
  };
}

/** Distance from a point on the surface, straight through the metal, to the other side. */
function depth(solid: Solid, from: Vec, direction: Vec): { distance: number; face: number } {
  let best = { distance: Infinity, face: -1 };
  solid.faces.forEach((face, f) => {
    for (const tri of face.triangles) {
      const [a, b, c] = tri.map((i) => solid.points[i]!) as [Vec, Vec, Vec];
      const ab = sub(b, a);
      const ac = sub(c, a);
      const p = cross(direction, ac);
      const det = dot(ab, p);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(from, a);
      const u = dot(s, p) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, ab);
      const v = dot(direction, q) / det;
      if (v < 0 || u + v > 1) continue;
      const d = dot(ac, q) / det;
      if (d > 1e-3 && d < best.distance) best = { distance: d, face: f };
    }
  });
  return best;
}

/**
 * How deep the material is at points spread evenly over the surface, measured straight in from each point:
 * the wall thickness there. Sorted, thinnest first. Big meshes get fewer points, so the scan stays quick.
 */
function wallDepths(solid: Pick<Solid, 'points' | 'faces'>): { depths: number[]; samples: number } {
  const triangles = solid.faces.flatMap((f) => f.triangles);
  const areas = triangles.map((t) => length(triangleNormal(t, solid.points)) / 2);
  const total = areas.reduce((s, a) => s + a, 0);
  const samples = Math.round(Math.min(300, Math.max(60, 4e7 / Math.max(1, triangles.length))));
  const depths: number[] = [];
  let [t, sum] = [0, areas[0] ?? 0];
  for (let i = 0; i < samples; i++) {
    const target = ((i + 0.5) / samples) * total;
    while (sum < target && t < triangles.length - 1) sum += areas[++t]!;
    const tri = triangles[t]!;
    const n = unit(triangleNormal(tri, solid.points));
    // An uneven spot in the triangle, so the line doesn't run exactly into an edge behind it.
    const [a, b, c] = tri.map((k) => solid.points[k]!) as [Vec, Vec, Vec];
    const from = along(along(along([0, 0, 0], a, 0.37), b, 0.34), c, 0.29);
    const d = depth(solid as Solid, from, [-n[0], -n[1], -n[2]]).distance;
    if (Number.isFinite(d)) depths.push(d);
  }
  return { depths: depths.sort((a, b) => a - b), samples };
}

/** The thinnest wall, ignoring the thinnest 2% of the surface (stray readings at sharp edges). */
function thinnestOf(depths: number[]): number | undefined {
  if (!depths.length) return undefined;
  return Math.round(depths[Math.floor(depths.length * 0.02)]! * 100) / 100;
}

/** The thinnest wall of any closed mesh, e.g. from an STL file. */
export function thinnestWall(points: Vec[], triangles: [number, number, number][]): number | undefined {
  return thinnestOf(wallDepths({ points, faces: [{ triangles, edges: [] }] }).depths);
}

/** The depth found over most of the surface, or nothing if the part isn't one even thickness. */
function sheetThickness({ depths, samples }: { depths: number[]; samples: number }): number | undefined {
  let best = { from: 0, n: 0 };
  depths.forEach((d, i) => {
    let j = i;
    while (j < depths.length && depths[j]! <= d * 1.03 + 0.01) j++;
    if (j - i > best.n) best = { from: i, n: j - i };
  });
  if (!depths.length || best.n < samples * 0.6) return undefined;
  const value = depths[best.from + Math.floor(best.n / 2)]!;
  return Math.round(value * 100) / 100;
}

function loopsOf(face: Face): Edge[][] {
  const from = new Map<number, Edge[]>();
  for (const e of face.edges) from.set(e.a, [...(from.get(e.a) ?? []), e]);
  const loops: Edge[][] = [];
  for (const start of face.edges) {
    if (!from.get(start.a)?.includes(start)) continue;
    const loop: Edge[] = [];
    let edge: Edge | undefined = start;
    while (edge) {
      loop.push(edge);
      const list: Edge[] = from.get(edge.a)!;
      list.splice(list.indexOf(edge), 1);
      edge = from.get(edge.b)?.[0];
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

interface Bend {
  faces: number[];
  axis: Vec;
  centre: Vec;
  inside: number;
}

function findBends({ faces }: Solid, t: number): Bend[] {
  const near = Math.max(0.03, t * 0.03);
  const bends: Bend[] = [];
  faces.forEach((inner, i) => {
    const a = inner.round;
    if (!a?.hollow || a.sweep > 300) return;
    const outer = faces.findIndex((f) => {
      const b = f.round;
      if (!b || b.hollow || Math.abs(b.radius - a.radius - t) > near || Math.abs(dot(a.axis, b.axis)) < 0.999) return false;
      return length(cross(sub(b.centre, a.centre), a.axis)) < near;
    });
    if (outer >= 0) bends.push({ faces: [i, outer], axis: a.axis, centre: a.centre, inside: a.radius });
  });
  return bends;
}

function checkSheet(solid: Solid, t: number, single: boolean) {
  const { points, faces } = solid;
  const bends = findBends(solid, t);
  const bendOf = new Map(bends.flatMap((b) => b.faces.map((f): [number, Bend] => [f, b])));
  const slack = Math.max(SLACK, t * 0.02);

  const small: { at: Vec; width: number }[] = [];
  const nearEdge: { at: Vec; gap: number }[] = [];
  const nearHole: { at: Vec; gap: number }[] = [];
  const nearBend: { at: Vec; gap: number }[] = [];
  const short: { at: Vec; long: number }[] = [];
  const round: { at: Vec; diameter: number }[] = [];
  let holes = 0;

  // The two sides of the sheet carry the same shapes, so only look at one of each pair.
  const skins = new Set<number>();
  const done = new Set<number>();
  faces.forEach((face, f) => {
    if (!face.normal || done.has(f)) return;
    const n = face.normal;
    const biggest = face.triangles.reduce((a, b) =>
      length(triangleNormal(b, points)) > length(triangleNormal(a, points)) ? b : a,
    );
    const back = depth(solid, mean(biggest.map((i) => points[i]!)), [-n[0], -n[1], -n[2]]);
    if (Math.abs(back.distance - t) > slack || !faces[back.face]?.normal) return;
    skins.add(f);
    done.add(f).add(back.face);
  });

  for (const f of skins) {
    const face = faces[f]!;
    const [u, v] = basis(face.normal!);
    const flat = (i: number): Point => [dot(points[i]!, u), dot(points[i]!, v)];
    const level = dot(points[face.edges[0]!.a]!, face.normal!);
    const lift = ([x, y]: Point) => along(along(along([0, 0, 0], u, x), v, y), face.normal!, level);

    const loops = loopsOf(face)
      .map((edges) => ({ edges, shape: edges.map((e) => flat(e.a)) }))
      .sort((a, b) => Math.abs(area(b.shape)) - Math.abs(area(a.shape)));
    const [outside, ...cuts] = loops;
    if (!outside) continue;
    holes += cuts.length;

    const gapTo = (cut: (typeof loops)[0], edges: Edge[]) => {
      let gap = Infinity;
      for (const a of cut.edges) {
        for (const b of edges) gap = Math.min(gap, segmentGap(flat(a.a), flat(a.b), flat(b.a), flat(b.b)));
      }
      return gap;
    };

    const bendEdges = outside.edges.filter((e) => bendOf.has(e.next));
    const freeEdges = outside.edges.filter((e) => !bendOf.has(e.next));
    cuts.forEach((cut, i) => {
      const circle = cut.shape.length > 5 ? fitCircle(cut.shape) : null;
      const isRound = !!circle && circle.error < Math.max(0.01, circle.r * 0.01);
      const at = lift(isRound ? [circle.x, circle.y] : (mean(cut.shape.map((p): Vec => [p[0], p[1], 0])).slice(0, 2) as Point));
      const width = isRound ? circle.r * 2 : narrowest(cut.shape);
      if (isRound) round.push({ at, diameter: width });
      if (width < t * RULES.minHole - slack) small.push({ at, width });

      const edge = gapTo(cut, freeEdges);
      if (edge < t * RULES.minWeb - slack) nearEdge.push({ at, gap: edge });
      const bend = gapTo(cut, bendEdges);
      if (bend < t * RULES.holeToBend - slack) nearBend.push({ at, gap: bend });
      for (const other of cuts.slice(i + 1)) {
        const gap = gapTo(cut, other.edges);
        if (gap < t * RULES.minWeb - slack) nearHole.push({ at, gap });
      }
    });

    const touching = [...new Set(bendEdges.map((e) => bendOf.get(e.next)!))];
    if (touching.length === 1) {
      const bend = touching[0]!;
      const across = unit(cross(bend.axis, face.normal!));
      const start = dot(points[bendEdges[0]!.a]!, across);
      const reach = outside.edges.map((e) => Math.abs(dot(points[e.a]!, across) - start));
      const long = Math.max(...reach) + bend.inside + t;
      if (long < t * RULES.minFlange - slack) short.push({ at: mean(outside.edges.map((e) => points[e.a]!)), long });
    }
  }

  const findings: Finding[] = [];
  const least = (list: number[]) => mm(Math.min(...list));
  const add = <T extends { at: Vec }>(rule: string, list: T[], title: string, detail: () => string) => {
    if (list.length) findings.push({ rule, title, detail: detail(), at: list.map((x) => x.at) });
  };
  const are = (list: unknown[]) => (list.length === 1 ? 'is' : 'are');

  add('hole-near-bend', nearBend, `${count(nearBend.length, 'hole')} ${are(nearBend)} too close to a bend`, () =>
    `${least(nearBend.map((x) => x.gap))} away. Under ${mm(t * RULES.holeToBend)}, the hole can stretch when the metal bends.`);
  add('small-hole', small, `${count(small.length, 'hole')} ${are(small)} too small to cut`, () =>
    `${least(small.map((x) => x.width))} wide in ${mm(t)} sheet. Holes should be at least as wide as the sheet is thick.`);
  add('hole-near-edge', nearEdge, `${count(nearEdge.length, 'hole')} ${are(nearEdge)} too close to an edge`, () =>
    `${least(nearEdge.map((x) => x.gap))} of metal left. Under ${mm(t * RULES.minWeb)}, it can warp or tear.`);
  add('holes-close', nearHole, `${count(nearHole.length, 'pair')} of holes ${are(nearHole)} too close together`, () =>
    `${least(nearHole.map((x) => x.gap))} of metal left. Under ${mm(t * RULES.minWeb)}, it can warp or tear.`);
  add('short-flange', short, `${count(short.length, 'flange')} ${are(short)} too short to bend`, () =>
    `${least(short.map((x) => x.long))} long. In ${mm(t)} sheet, the press needs about ${mm(t * RULES.minFlange)}.`);
  findings.push(...oddHoles(round));

  // Bends that are nearly square.
  const skewed = bends.flatMap((b) => {
    const sides = new Map<number, Vec>();
    for (const e of faces[b.faces[0]!]!.edges) {
      const n = faces[e.next]?.normal;
      if (n && Math.abs(dot(n, b.axis)) < 0.01) sides.set(e.next, n);
    }
    const [m, n] = [...sides.values()];
    if (!m || !n) return [];
    const angle = 180 - (Math.acos(Math.min(1, Math.max(-1, dot(m, n)))) * 180) / Math.PI;
    const off = Math.abs(angle - 90);
    return off > 0.1 && off < RULES.nearRightAngle ? [{ at: b.centre, angle }] : [];
  });
  add('near-90', skewed, `${count(skewed.length, 'bend')} ${are(skewed)} nearly 90°, but not quite`, () =>
    `Drawn at ${Number(skewed[0]!.angle.toFixed(1))}°.`);

  // Inside corners with no radius. Files with several solids are usually welded, where that is normal.
  if (single) {
    const sharp: { at: Vec }[] = [];
    const pairs = new Set<string>();
    const isSkin = (f: number) => done.has(f);
    faces.forEach((face, f) => {
      if (!isSkin(f)) return;
      for (const e of face.edges) {
        const other = faces[e.next];
        const key = [f, e.next].sort((a, b) => a - b).join();
        if (!other?.normal || !isSkin(e.next) || pairs.has(key)) continue;
        const run = unit(sub(points[e.b]!, points[e.a]!));
        // Edges run anticlockwise, so this is positive when the two faces fold towards each other.
        const folds = -dot(cross(face.normal!, other.normal), run);
        if (folds < 0.3) continue;
        pairs.add(key);
        sharp.push({ at: mean([points[e.a]!, points[e.b]!]) });
      }
    });
    add('sharp-bend', sharp, `${count(sharp.length, 'bend')} ${sharp.length === 1 ? 'has' : 'have'} no radius`, () =>
      'Sheet always bends to a curve. Tell us the inside radius, or we can set one.');
  }

  if (!RULES.thicknesses.some((s) => Math.abs(s - t) <= 0.02)) {
    const nearest = RULES.thicknesses.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
    findings.push({
      rule: 'thickness',
      title: `${mm(t)} is an unusual thickness`,
      detail: `The nearest common sheet is ${mm(nearest)}.`,
      at: [],
    });
  }
  return { findings, bends: bends.length, holes };
}

function draw(solids: Solid[]): Drawing {
  const positions: number[] = [];
  const index: number[] = [];
  const lines: number[] = [];
  for (const { points, faces } of solids) {
    const base = positions.length / 3;
    for (const p of points) positions.push(...p);
    faces.forEach((face, f) => {
      for (const t of face.triangles) index.push(t[0] + base, t[1] + base, t[2] + base);
      for (const e of face.edges) if (e.next < 0 || f < e.next) lines.push(...points[e.a]!, ...points[e.b]!);
    });
  }
  return { positions: new Float32Array(positions), index: new Uint32Array(index), lines: new Float32Array(lines) };
}

export function scanSolid(bodies: Body[]): Scan {
  const solids = bodies.filter((b) => b.index.length).map(readSolid);
  if (!solids.length) throw new Error('No solid shapes in this file');

  const low: Vec = [Infinity, Infinity, Infinity];
  const high: Vec = [-Infinity, -Infinity, -Infinity];
  for (const s of solids) {
    for (const p of s.points) {
      for (let i = 0; i < 3; i++) {
        low[i] = Math.min(low[i]!, p[i]!);
        high[i] = Math.max(high[i]!, p[i]!);
      }
    }
  }
  const size = sub(high, low).map((v) => Math.round(v * 10) / 10) as Vec;
  const biggest = Math.max(...size);
  const findings: Finding[] = [];

  if (biggest < 10) {
    findings.push({ rule: 'units', title: `The whole part is only ${mm(biggest)}`, detail: 'Check the units it was exported in.', at: [] });
  } else if (biggest > RULES.sheetLength) {
    findings.push({
      rule: 'units',
      title: `The part is ${mm(biggest)} long`,
      detail: `A standard sheet is ${mm(RULES.sheetLength)}. Check the units, or it may need a join.`,
      at: [],
    });
  }
  if (solids.length > 1) {
    findings.push({
      rule: 'bodies',
      title: `The file has ${solids.length} separate pieces`,
      detail: 'Are they welded together, or separate parts?',
      at: [],
    });
  }

  let thickness: number | undefined;
  let [bends, holes, sheets] = [0, 0, 0];
  const merged = new Map<string, Finding>();
  // The thinnest wall anywhere, for 3D printing; the same readings tell a sheet's thickness.
  const walls = solids.map(wallDepths);
  const thinnest = thinnestOf(walls.flatMap((w) => w.depths).sort((a, b) => a - b));
  for (const [i, solid] of solids.entries()) {
    const t = sheetThickness(walls[i]!);
    if (!t || t > 25.5) continue;
    sheets++;
    thickness ??= t;
    const result = checkSheet(solid, t, solids.length === 1);
    bends += result.bends;
    holes += result.holes;
    for (const f of result.findings) {
      const same = merged.get(f.title + f.detail);
      if (same) same.at.push(...f.at);
      else merged.set(f.title + f.detail, f);
    }
  }
  findings.push(...merged.values());
  if (!sheets) {
    findings.push({
      rule: 'not-sheet',
      title: "This doesn't look like sheet metal",
      detail: "It isn't one even thickness. Send it and we'll tell you if we can make it.",
      at: [],
    });
    return { report: { size, findings, thinnest }, drawing: draw(solids) };
  }
  // Only quote one thickness when every piece shares it.
  const report = { size, bends, holes, findings, thinnest, ...(solids.length === 1 ? { thickness } : {}) };
  return { report, drawing: draw(solids) };
}
