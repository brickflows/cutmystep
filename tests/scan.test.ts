import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scanDxf } from '../src/lib/scan/dxf';
import { scanStep } from '../src/lib/scan/step';

const scan = async (path: string) => (await scanStep(new Uint8Array(readFileSync(path)))).report;
const rules = async (name: string) => (await scan(`tests/files/${name}.step`)).findings.map((f) => f.rule);

describe('STEP files', () => {
  it('finds the three mistakes in the sample part, and nothing else', async () => {
    const report = await scan('public/sample/bracket.step');
    // The home page shows these same titles beside the drawing.
    expect(report.findings.map((f) => f.title)).toEqual([
      '2 holes are too close to a bend',
      '1 hole is too small to cut',
      '1 hole is 6.4 mm, not 6 mm',
    ]);
    expect(report.findings.map((f) => f.at.length)).toEqual([2, 1, 1]);
    expect(report).toMatchObject({ thickness: 2, bends: 4, holes: 9, size: [212, 110, 47] });
  });

  it.each(['clean-plate', 'clean-angle'])('finds nothing wrong with %s', async (name) => {
    expect(await rules(name)).toEqual([]);
  });

  it.each([
    ['crowded-plate', ['small-hole', 'hole-near-edge', 'holes-close', 'thickness']],
    ['short-flange', ['short-flange']],
    ['nearly-square', ['near-90']],
    ['sharp-corner', ['sharp-bend']],
    ['block', ['not-sheet']],
    ['two-pieces', ['bodies']],
  ])('%s gives %j', async (name, expected) => {
    expect(await rules(name)).toEqual(expected);
  });

  it('gives the inside angle of a bend', async () => {
    const report = await scan('tests/files/nearly-square.step');
    expect(report.findings[0]!.detail).toBe('Drawn at 88°.');
  });

  it('rejects a file that is not STEP', async () => {
    await expect(scanStep(new TextEncoder().encode('hello'))).rejects.toThrow();
  });
});

describe('DXF files', () => {
  const pair = (code: number, value: string | number) => `${code}\n${value}\n`;
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    pair(0, 'LINE') + pair(8, 0) + pair(10, x1) + pair(20, y1) + pair(11, x2) + pair(21, y2);
  const circle = (x: number, y: number, r: number) =>
    pair(0, 'CIRCLE') + pair(8, 0) + pair(10, x) + pair(20, y) + pair(40, r);
  const dxf = (entities: string, units?: number) =>
    (units === undefined ? '' : pair(0, 'SECTION') + pair(2, 'HEADER') + pair(9, '$INSUNITS') + pair(70, units) + pair(0, 'ENDSEC')) +
    pair(0, 'SECTION') + pair(2, 'ENTITIES') + entities + pair(0, 'ENDSEC') + pair(0, 'EOF');
  const square = line(0, 0, 100, 0) + line(100, 0, 100, 50) + line(100, 50, 0, 50) + line(0, 50, 0, 0);
  const found = (text: string) => scanDxf(text).report.findings.map((f) => f.rule);

  it('passes a clean drawing', () => {
    const { report } = scanDxf(dxf(square + circle(20, 25, 4), 4));
    expect(report).toMatchObject({ size: [100, 50, 0], holes: 1, findings: [] });
  });
  it('converts inches', () => {
    expect(scanDxf(dxf(square, 1)).report.size[0]).toBe(2540);
  });
  it('finds gaps, doubled lines, odd holes and missing units', () => {
    expect(found(dxf(line(0, 0, 100, 0) + line(100, 0, 100, 50) + line(100, 50, 0, 50) + line(0, 50, 0, 1), 4))).toEqual(['open']);
    expect(found(dxf(square + line(100, 0, 0, 0), 4))).toEqual(['doubled']);
    expect(found(dxf(square + circle(20, 25, 3) + circle(50, 25, 3) + circle(80, 25, 3.2), 4))).toEqual(['odd-hole']);
    expect(found(dxf(square))).toEqual(['units']);
  });
  it('rejects an empty drawing', () => {
    expect(() => scanDxf(dxf('', 4))).toThrow();
  });
});
