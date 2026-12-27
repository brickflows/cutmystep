import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verdict } from '../src/lib/methods';
import { scanStep } from '../src/lib/scan/step';
import { readStl, scanStl } from '../src/lib/scan/stl';
import type { Report } from '../src/lib/scan/types';

const step = async (path: string) => (await scanStep(new Uint8Array(readFileSync(path)))).report;
const rules = (v: ReturnType<typeof verdict>) => v.findings.map((f) => f.rule);

/** A closed box, as triangles wound so they face outwards. */
function box(x: number, y: number, z: number, at: [number, number, number] = [0, 0, 0]): number[] {
  const p = (i: number, j: number, k: number) => [at[0] + i * x, at[1] + j * y, at[2] + k * z];
  const quads = [
    [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
    [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
    [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)],
    [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
    [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
  ];
  return quads.flatMap(([a, b, c, d]) => [...a!, ...b!, ...c!, ...a!, ...c!, ...d!]);
}

function binaryStl(corners: number[]): Uint8Array {
  const count = corners.length / 9;
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) for (let k = 0; k < 9; k++) view.setFloat32(84 + t * 50 + 12 + k * 4, corners[t * 9 + k]!, true);
  return bytes;
}

function textStl(corners: number[]): Uint8Array {
  let text = 'solid part\n';
  for (let t = 0; t < corners.length; t += 9) {
    text += 'facet normal 0 0 0\nouter loop\n';
    for (let k = 0; k < 9; k += 3) text += `vertex ${corners[t + k]} ${corners[t + k + 1]} ${corners[t + k + 2]}\n`;
    text += 'endloop\nendfacet\n';
  }
  return new TextEncoder().encode(text + 'endsolid part\n');
}

describe('checks depend on how the part is made', () => {
  it('checks the sample bracket for cutting and bending, and suggests that over plain laser cutting', async () => {
    const report = await step('public/sample/bracket.step');
    expect(report.thinnest).toBe(2);
    const bent = verdict('Cutting and bending', report, 'bracket.step');
    expect(bent.kind).toBe('checked');
    expect(rules(bent)).toEqual(['hole-near-bend', 'small-hole', 'odd-hole']);
    const flat = verdict('Laser cutting', report, 'bracket.step');
    expect(rules(flat)).toEqual(['small-hole', 'odd-hole']);
    expect(flat.better?.to).toEqual(['Cutting and bending']);
  });

  it('finds nothing wrong with the bracket for 3D printing: it fits, and its walls are 2 mm', async () => {
    const report = await step('public/sample/bracket.step');
    expect(verdict('3D printing', report, 'bracket.step')).toMatchObject({ kind: 'checked', findings: [] });
  });

  it('suggests plain laser cutting for a flat plate picked for bending', async () => {
    const report = await step('tests/files/clean-plate.step');
    expect(verdict('Cutting and bending', report, 'clean-plate.step').better?.to).toEqual(['Laser cutting']);
  });

  it('says a solid block can\'t be cut from sheet, and suggests printing or machining', async () => {
    const report = await step('tests/files/block.step');
    const v = verdict('Laser cutting', report, 'block.step');
    expect(rules(v)).toEqual(['not-sheet']);
    expect(v.better?.to).toEqual(['3D printing', 'CNC machining']);
    expect(rules(verdict('3D printing', report, 'block.step'))).toEqual([]);
  });

  it('flags parts too big for a printer and walls too thin to print', () => {
    const report: Report = { size: [300, 100, 10], thinnest: 0.5, findings: [] };
    expect(rules(verdict('3D printing', report, 'tray.step'))).toEqual(['too-big', 'thin-wall']);
  });

  it('leaves CNC and moulding to an engineer, and asks for a choice when there is none', () => {
    const report: Report = { size: [50, 50, 50], findings: [] };
    expect(verdict('CNC machining', report, 'a.step')).toMatchObject({ kind: 'by-hand', call: true });
    expect(verdict('Injection moulding', report, 'a.step')).toMatchObject({ kind: 'by-hand', call: true });
    expect(verdict('', report, 'a.step').kind).toBe('choose');
    expect(verdict('Laser cutting', undefined, 'photo.jpg').kind).toBe('by-hand');
  });

  it('points STL files to 3D printing and DXF drawings to cutting', () => {
    const report: Report = { size: [50, 50, 50], findings: [] };
    expect(verdict('Laser cutting', report, 'part.stl')).toMatchObject({ kind: 'by-hand', better: { to: ['3D printing'] } });
    expect(verdict('3D printing', report, 'part.dxf')).toMatchObject({ kind: 'by-hand', better: { to: ['Laser cutting'] } });
  });
});

describe('STL files', () => {
  it('reads binary and text STL the same way', () => {
    const corners = box(20, 10, 4);
    expect(Array.from(readStl(binaryStl(corners)))).toEqual(corners);
    expect(Array.from(readStl(textStl(corners)))).toEqual(corners);
  });

  it('measures a thin plate and finds its walls too thin to print', () => {
    const { report, drawing } = scanStl(binaryStl(box(20, 10, 0.5)));
    expect(report.size).toEqual([20, 10, 0.5]);
    expect(report.thinnest).toBe(0.5);
    expect(rules(verdict('3D printing', report, 'plate.stl'))).toEqual(['thin-wall']);
    // A box has 12 sharp edges, each drawn once.
    expect(drawing.lines.length).toBe(12 * 6);
  });

  it('passes a sturdy block, and counts separate pieces', () => {
    expect(rules(verdict('3D printing', scanStl(binaryStl(box(30, 30, 30))).report, 'block.stl'))).toEqual([]);
    const two = scanStl(binaryStl([...box(10, 10, 10), ...box(10, 10, 10, [20, 0, 0])])).report;
    expect(rules(verdict('3D printing', two, 'two.stl'))).toEqual(['bodies']);
  });

  it('rejects a file that is not STL', () => {
    expect(() => scanStl(new TextEncoder().encode('hello'))).toThrow();
  });
});
