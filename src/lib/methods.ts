/**
 * Whether a part can be made, depends on how it will be made. The scan measures the part once; this decides
 * which of its findings matter for the way the customer picked, adds the checks only that way needs, and
 * suggests a better way when there is one. Ways with no automatic checks yet are checked by an engineer.
 */
import { CALL_PROCESSES } from './catalogue';
import { mm, PRINT, SLACK } from './scan/rules';
import type { Finding, Report } from './scan/types';

export interface Verdict {
  /** checked: the findings are for this way of making it. by-hand: an engineer checks it. choose: none picked yet. */
  kind: 'checked' | 'by-hand' | 'choose';
  findings: Finding[];
  /** What an engineer checks, or a limit of the automatic check. */
  note?: string;
  /** Better ways to make it, and why. */
  better?: { text: string; to: string[] };
  /** Quoted through a conversation rather than the upload steps. */
  call?: boolean;
}

const BEND_RULES = ['short-flange', 'near-90', 'sharp-bend', 'hole-near-bend'];
const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

export function verdict(method: string, report: Report | undefined, fileName: string): Verdict {
  const byHand = (note: string, more: Partial<Verdict> = {}): Verdict => ({ kind: 'by-hand', findings: [], note, ...more });
  if (!method) return { kind: 'choose', findings: [] };
  if (method === 'CNC machining') {
    return byHand("We check CNC parts by hand: tool access, inside corners, tolerances and the material. Send it and we'll quote.", { call: true });
  }
  if (method === 'Injection moulding') {
    return byHand('Moulding needs a mould made first, so an engineer plans it with you: wall thickness, draft angles and how many you need.', { call: true });
  }
  if (CALL_PROCESSES.includes(method)) return byHand('An engineer checks this one by hand and sends you a quote.', { call: true });
  if (!report) return byHand("Our scanner can't read this kind of file, so an engineer checks it by hand.");

  const dxf = /\.dxf$/i.test(fileName);
  const stl = /\.stl$/i.test(fileName);
  const bends = report.bends ?? 0;
  const solid = report.findings.some((f) => f.rule === 'not-sheet');
  const notSheet = solid ? { text: "It isn't one even thickness, so it can't be cut from sheet. Solid parts like this are usually 3D printed or machined.", to: ['3D printing', 'CNC machining'] } : undefined;

  if (method === 'Laser cutting' || method === 'Cutting and bending') {
    if (stl) {
      return byHand("An STL is a mesh of triangles, so it can't be cut accurately. Send a STEP or a DXF to have it cut.", {
        better: { text: 'STL files are made for 3D printing.', to: ['3D printing'] },
      });
    }
    if (method === 'Laser cutting') {
      if (bends) {
        return {
          kind: 'checked', findings: report.findings.filter((f) => !BEND_RULES.includes(f.rule)),
          better: { text: `It has ${n(bends, 'bend')}, and laser cutting on its own makes flat parts.`, to: ['Cutting and bending'] },
        };
      }
      return { kind: 'checked', findings: report.findings, better: notSheet };
    }
    if (dxf) return { kind: 'checked', findings: report.findings, note: "A DXF is flat, so it can't show the bends. Say where it bends in your note." };
    if (!bends && !solid) {
      return { kind: 'checked', findings: report.findings, better: { text: 'It has no bends, so laser cutting on its own is enough, and usually costs less.', to: ['Laser cutting'] } };
    }
    return { kind: 'checked', findings: report.findings, better: notSheet };
  }

  if (method === 'Welded frame') return byHand('We check welded frames by hand: how the pieces meet, and where the welds go.');

  if (method === '3D printing') {
    if (dxf) {
      return byHand('A DXF is a flat drawing. To 3D print it, send a 3D model: a STEP or an STL.', {
        better: { text: 'DXF drawings are made for cutting.', to: ['Laser cutting'] },
      });
    }
    return { kind: 'checked', findings: printFindings(report) };
  }
  return byHand('An engineer checks this one by hand.');
}

/** What matters for 3D printing: the units, whether it fits a printer, thin walls, and separate pieces. */
function printFindings(report: Report): Finding[] {
  const found: Finding[] = [];
  const biggest = Math.max(...report.size);
  if (biggest < 10) found.push({ rule: 'units', title: `The whole part is only ${mm(biggest)}`, detail: 'Check the units it was exported in.', at: [] });
  const sides = [...report.size].sort((a, b) => a - b);
  const bed = [...PRINT.bed].sort((a, b) => a - b);
  if (sides.some((s, i) => s > bed[i]! + SLACK)) {
    found.push({
      rule: 'too-big',
      title: `At ${report.size.join(' × ')} mm, it's bigger than most printers`,
      detail: `Most take parts up to ${PRINT.bed.join(' × ')} mm. Bigger ones are printed in pieces and joined.`,
      at: [],
    });
  }
  if (report.thinnest !== undefined && report.thinnest < PRINT.minWall - SLACK) {
    found.push({
      rule: 'thin-wall',
      title: `Some walls are only ${mm(report.thinnest)} thick`,
      detail: `Printed walls thinner than ${mm(PRINT.minWall)} can break, or not print at all.`,
      at: [],
    });
  }
  const pieces = report.findings.find((f) => f.rule === 'bodies');
  if (pieces) found.push({ ...pieces, detail: 'Should they print as one part, or as separate parts?' });
  return found;
}

/** The problems to record with a request: the ones that matter for the way the customer picked. */
export const findingsFor = (method: string, report: Report, fileName: string) => verdict(method, report, fileName).findings;
