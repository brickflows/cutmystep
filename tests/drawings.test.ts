import { describe, expect, it } from 'vitest';
import { backToFront, isBehind, standBoxes } from '../src/lib/frame';
import { trayMarkup, trayPanels } from '../src/lib/tray';

describe('tray', () => {
  it('starts as one flat sheet', () => {
    for (const p of trayPanels(0)) {
      expect(p.origin[2]).toBeCloseTo(0);
      expect(p.n[2]).toBeCloseTo(1);
    }
  });
  it('ends with upright walls and level tabs', () => {
    const [tab, wall] = trayPanels(1);
    expect(wall!.v[2]).toBeCloseTo(1);
    expect(tab!.origin[2]).toBeCloseTo(48);
    expect(tab!.v[2]).toBeCloseTo(0);
    expect(tab!.v[0]).toBeCloseTo(-1);
  });
  it('draws without bad numbers at any fold', () => {
    for (const f of [0, 0.3, 0.55, 1]) expect(trayMarkup(f)).not.toMatch(/NaN|undefined/);
  });
});

it('draws every tube of the stand after the ones behind it', () => {
  const order = backToFront(standBoxes());
  order.forEach((b, i) => order.slice(i + 1).forEach((later) => expect(isBehind(later, b)).toBe(false)));
});
