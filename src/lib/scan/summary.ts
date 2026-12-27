import type { Finding } from './types';

/**
 * What the customer sees after a scan: how many problems, and roughly what kind, but not where
 * or how to fix them. Fixing them is the service we sell.
 */
const GROUPS: [label: string, many: string, rules: string[]][] = [
  ['a hole', 'holes', ['hole-near-bend', 'small-hole', 'hole-near-edge', 'holes-close', 'odd-hole']],
  ['a bend', 'bends', ['short-flange', 'near-90', 'sharp-bend']],
  ['the drawing lines', 'the drawing lines', ['doubled', 'open']],
  ['the sheet', 'the sheet', ['thickness', 'not-sheet']],
  ['a thin wall', 'thin walls', ['thin-wall']],
  ['the size', 'the size', ['too-big']],
  ['the file', 'the file', ['units', 'bodies']],
];

export function summarize(findings: Pick<Finding, 'rule'>[]): string[] {
  const counts = new Map<number, number>();
  for (const f of findings) {
    const group = GROUPS.findIndex(([, , rules]) => rules.includes(f.rule));
    const at = group === -1 ? GROUPS.length - 1 : group;
    counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a - b)
    .map(([at, n]) => `${n} with ${n === 1 ? GROUPS[at]![0] : GROUPS[at]![1]}`);
}

export const problems = (n: number) => (n === 1 ? '1 problem' : `${n} problems`);
