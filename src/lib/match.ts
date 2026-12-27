/**
 * Which maker should make a part. First, who CAN make it: they do the process, stock the material, cut that
 * thickness, and their machine takes a part that size. Then, of those, who is BEST: near where it's delivered,
 * well rated, and not already busy. Every point comes with a reason, so the team can see why and choose otherwise.
 *
 * The weights are a starting point. Change them as you learn which makers deliver.
 */
import type { Vec } from './scan/types';

export interface MakerFacts {
  id: string;
  name: string;
  state: string;
  processes: string[];
  materials: string[];
  max_thickness: number | null;
  bed_length: number | null;
  bed_width: number | null;
  rating: number | null;
  active: boolean;
}

/** What the part needs, from the order. Empty or null means we don't know yet, so it doesn't rule anyone out. */
export interface Need {
  process: string;
  material: string;
  thickness: number | null;
  size: Vec | null;
  state: string;
}

export interface Reason {
  /** true counts for them, false rules them out or counts against, null is only worth knowing. */
  good: boolean | null;
  text: string;
}
export interface Fit<M extends MakerFacts = MakerFacts> {
  maker: M;
  /** They can make it, as far as we know. */
  able: boolean;
  score: number;
  reasons: Reason[];
}

export const WEIGHTS = {
  /** Same state as the delivery: quicker and cheaper to get it there. */
  sameState: 30,
  /** Per star of rating, out of 5. */
  perStar: 6,
  /** Not rated yet counts as this many stars, so new makers still get a chance. */
  unratedStars: 2.5,
  /** Taken off for each job they're already working on. */
  perBusyJob: 8,
  maxBusy: 40,
  /** Taken off when we don't know whether they can do something the part needs. */
  unknown: 10,
};

/** Processes where the part has to fit flat on the machine's bed. */
const FLAT = ['Laser cutting', 'Cutting and bending', '3D printing'];

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Whether a part of this size fits a bed, either way round, using its two longest sides. */
export function fitsBed(size: Vec, length: number, width: number): boolean {
  const [a, b] = [...size].sort((x, y) => y - x);
  const [l, w] = [length, width].sort((x, y) => y - x);
  return a! <= l! && b! <= w!;
}

export function rank<M extends MakerFacts>(need: Need, makers: M[], busy: Map<string, number> = new Map()): Fit<M>[] {
  const fits = makers.filter((m) => m.active).map((maker) => {
    const reasons: Reason[] = [];
    let able = true;
    let score = 0;

    if (need.process) {
      if (!maker.processes.length) {
        reasons.push({ good: null, text: 'What they do isn’t listed' });
        score -= WEIGHTS.unknown;
      } else if (maker.processes.includes(need.process)) {
        reasons.push({ good: true, text: `Does ${lower(need.process)}` });
      } else {
        reasons.push({ good: false, text: `Doesn’t do ${lower(need.process)}` });
        able = false;
      }
    }

    if (need.material) {
      if (!maker.materials.length) {
        reasons.push({ good: null, text: 'Materials not listed' });
        score -= WEIGHTS.unknown;
      } else if (maker.materials.includes(need.material)) {
        reasons.push({ good: true, text: `Has ${lower(need.material)}` });
      } else {
        reasons.push({ good: false, text: `No ${lower(need.material)} listed` });
        able = false;
      }
    }

    if (need.thickness) {
      if (maker.max_thickness == null) {
        reasons.push({ good: null, text: 'Thickest sheet not listed' });
        score -= WEIGHTS.unknown;
      } else if (need.thickness <= maker.max_thickness) {
        reasons.push({ good: true, text: `Cuts up to ${maker.max_thickness} mm` });
      } else {
        reasons.push({ good: false, text: `Only up to ${maker.max_thickness} mm; this is ${need.thickness} mm` });
        able = false;
      }
    }

    if (need.size && (!need.process || FLAT.includes(need.process))) {
      if (maker.bed_length == null || maker.bed_width == null) {
        reasons.push({ good: null, text: 'Machine size not listed' });
      } else if (fitsBed(need.size, maker.bed_length, maker.bed_width)) {
        reasons.push({ good: true, text: 'Their machine takes this size' });
      } else {
        reasons.push({ good: false, text: `Too big for their ${maker.bed_length} × ${maker.bed_width} mm machine` });
        able = false;
      }
    }

    if (need.state && maker.state) {
      if (maker.state === need.state) {
        reasons.push({ good: true, text: `In ${maker.state}, where it’s going` });
        score += WEIGHTS.sameState;
      } else {
        reasons.push({ good: null, text: `In ${maker.state}; it’s going to ${need.state}` });
      }
    }

    if (maker.rating == null) {
      reasons.push({ good: null, text: 'Not rated yet' });
      score += WEIGHTS.unratedStars * WEIGHTS.perStar;
    } else {
      reasons.push({ good: maker.rating >= 3, text: `Rated ${maker.rating} of 5` });
      score += maker.rating * WEIGHTS.perStar;
    }

    const jobs = busy.get(maker.id) ?? 0;
    reasons.push({ good: jobs === 0 ? true : null, text: jobs === 0 ? 'Free now' : `${jobs} ${jobs === 1 ? 'job' : 'jobs'} in progress` });
    score -= Math.min(WEIGHTS.maxBusy, jobs * WEIGHTS.perBusyJob);

    return { maker, able, score, reasons };
  });
  return fits.sort((a, b) => Number(b.able) - Number(a.able) || b.score - a.score || a.maker.name.localeCompare(b.maker.name));
}
