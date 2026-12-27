/**
 * The limits the scanner checks against. T is the sheet thickness.
 *
 * These are common starting points from published sheet metal design guides, which
 * differ between shops. Adjust them to match what our fabricators can really do.
 */
export const RULES = {
  /** Narrowest hole or slot, in T. */
  minHole: 1,
  /** Metal left between a hole and an edge, or between two holes, in T. */
  minWeb: 1,
  /** Metal left between a hole and the start of a bend, in T. */
  holeToBend: 2,
  /** Shortest flange, measured from the outside of the bend, in T. */
  minFlange: 4,
  /** Bends this close to 90 degrees, but not on it, are queried. */
  nearRightAngle: 3,
  /** Hole sizes within this fraction of each other are queried. */
  nearSameHole: 0.08,
  /** Common sheet thicknesses in mm. */
  thicknesses: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 16, 20, 25],
  /** Longest side of a standard 8 x 4 ft sheet, in mm. */
  sheetLength: 2440,
};

/**
 * 3D printing limits, for a common desktop printer (FDM, 0.4 mm nozzle). General guide values: change them to the
 * printers our fabricators really use.
 */
export const PRINT = {
  /** The biggest part one printer takes, in mm, any way round. */
  bed: [220, 220, 250] as const,
  /** Thinnest wall that prints reliably (two passes of a 0.4 mm nozzle), in mm. */
  minWall: 0.8,
};

/** Measured sizes carry a little rounding from the mesh, so limits get this much slack. */
export const SLACK = 0.02;

export const mm = (n: number) => `${Number(n.toFixed(n < 10 ? 2 : 1))} mm`;
export const count = (n: number, one: string, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

interface Hole {
  diameter: number;
  at: import('./types').Vec;
}

/** Holes that are nearly, but not quite, the same size as the others. */
export function oddHoles(holes: Hole[]): import('./types').Finding[] {
  const sizes: Hole[][] = [];
  for (const h of [...holes].sort((a, b) => a.diameter - b.diameter)) {
    const last = sizes.at(-1);
    if (last && h.diameter - last[0]!.diameter < 0.03) last.push(h);
    else sizes.push([h]);
  }
  return sizes.slice(1).flatMap((big, i) => {
    const small = sizes[i]!;
    const [a, b] = [small[0]!.diameter, big[0]!.diameter];
    if ((b - a) / b > RULES.nearSameHole) return [];
    const [odd, usual] = big.length <= small.length ? [big, small] : [small, big];
    return [
      {
        rule: 'odd-hole',
        title: `${count(odd.length, 'hole')} ${odd.length === 1 ? 'is' : 'are'} ${mm(odd[0]!.diameter)}, not ${mm(usual[0]!.diameter)}`,
        detail: `${count(usual.length, 'similar hole')} ${usual.length === 1 ? 'is' : 'are'} ${mm(usual[0]!.diameter)}.`,
        at: odd.map((h) => h.at),
      },
    ];
  });
}
