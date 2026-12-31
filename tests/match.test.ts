import { describe, expect, it } from 'vitest';
import { busyMakers, needOf, type Job } from '../src/lib/makers';
import { fitsBed, rank, WEIGHTS, type MakerFacts, type Need } from '../src/lib/match';
import type { Order } from '../src/lib/orders';
import { customerMessage, dueDay, jobMessage, partLines, reference } from '../src/lib/whatsapp';

const maker = (m: Partial<MakerFacts> & Pick<MakerFacts, 'id'>): MakerFacts => ({
  name: m.id, state: 'Lagos', processes: ['Cutting and bending'], materials: ['Mild steel'], max_thickness: 6,
  bed_length: 3000, bed_width: 1500, rating: null, active: true, ...m,
});
const need = (n: Partial<Need> = {}): Need => ({ process: 'Cutting and bending', material: 'Mild steel', thickness: 3, size: [212, 110, 47], state: 'Lagos', ...n });

describe('fitsBed', () => {
  it('fits either way round, using the two longest sides', () => {
    expect(fitsBed([1400, 2900, 3], 3000, 1500)).toBe(true);
    expect(fitsBed([1400, 2900, 3], 1500, 3000)).toBe(true);
    expect(fitsBed([1600, 1600, 3], 3000, 1500)).toBe(false);
  });
});

describe('rank', () => {
  it('rules out makers who lack the process, material, thickness or bed size', () => {
    const fits = rank(need({ thickness: 8, size: [3200, 100, 10] }), [
      maker({ id: 'ok', max_thickness: 10, bed_length: 4000 }),
      maker({ id: 'no-process', processes: ['3D printing'], max_thickness: 10, bed_length: 4000 }),
      maker({ id: 'no-material', materials: ['Aluminium'], max_thickness: 10, bed_length: 4000 }),
      maker({ id: 'too-thin', max_thickness: 6, bed_length: 4000 }),
      maker({ id: 'too-small', max_thickness: 10 }),
    ]);
    expect(fits[0]!.maker.id).toBe('ok');
    expect(fits.filter((f) => f.able).map((f) => f.maker.id)).toEqual(['ok']);
    const why = (id: string) => fits.find((f) => f.maker.id === id)!.reasons.filter((r) => r.good === false).map((r) => r.text);
    expect(why('no-process')).toEqual(['Doesn’t do cutting and bending']);
    expect(why('no-material')).toEqual(['No mild steel listed']);
    expect(why('too-thin')).toEqual(['Only up to 6 mm; this is 8 mm']);
    expect(why('too-small')).toEqual(['Too big for their 3000 × 1500 mm machine']);
  });

  it('puts the nearest, best rated and least busy first', () => {
    const makers = [
      maker({ id: 'far', state: 'Kano', rating: 5 }),
      maker({ id: 'near', state: 'Lagos', rating: 3 }),
      maker({ id: 'near-busy', state: 'Lagos', rating: 5 }),
    ];
    const order = rank(need(), makers, new Map([['near-busy', 3]])).map((f) => f.maker.id);
    // near: 30 + 18 = 48. near-busy: 30 + 30 - 24 = 36. far: 30.
    expect(order).toEqual(['near', 'near-busy', 'far']);
  });

  it('gives new makers a fair chance, and counts unknowns against, without ruling them out', () => {
    const [unrated, unknown] = rank(need(), [maker({ id: 'unrated' }), maker({ id: 'unknown', materials: [], max_thickness: null })]);
    expect(unrated!.maker.id).toBe('unrated');
    expect(unrated!.score).toBe(WEIGHTS.sameState + WEIGHTS.unratedStars * WEIGHTS.perStar);
    expect(unknown!.able).toBe(true);
    expect(unknown!.score).toBe(unrated!.score - 2 * WEIGHTS.unknown);
  });

  it("doesn't rule anyone out for what the order doesn't say, and leaves paused makers out", () => {
    const fits = rank({ process: '', material: '', thickness: null, size: null, state: '' }, [
      maker({ id: 'a', processes: ['3D printing'], materials: ['PLA'] }),
      maker({ id: 'paused', active: false }),
    ]);
    expect(fits.map((f) => [f.maker.id, f.able])).toEqual([['a', true]]);
  });

  it("checks a welded frame's size against nothing: it isn't cut flat on a bed", () => {
    const fits = rank(need({ process: 'Welded frame', size: [5000, 2000, 800] }), [maker({ id: 'w', processes: ['Welded frame'] })]);
    expect(fits[0]!.able).toBe(true);
  });
});

describe('needOf and busyMakers', () => {
  it('reads what a part needs from the order', () => {
    const order = { brief: {}, report: { spec: { process: 'Laser cutting', material: 'Aluminium', thickness: null, extras: [], when: '' }, thickness: 2, size: [10, 20, 2] as [number, number, number], state: 'Oyo' } };
    expect(needOf(order)).toEqual({ process: 'Laser cutting', material: 'Aluminium', thickness: 2, size: [10, 20, 2], state: 'Oyo' });
    expect(needOf({ brief: { state: 'Kano' }, report: {} })).toEqual({ process: '', material: '', thickness: null, size: null, state: 'Kano' });
  });

  it('counts only paid and in-progress jobs', () => {
    const job = (request_id: string, maker_id: string): Job => ({ request_id, maker_id, maker_cost_ngn: null, delivery_ngn: null, maker_days: null, maker_due: null, sent_at: null, notes: '' });
    const busy = busyMakers([job('a', 'm1'), job('b', 'm1'), job('c', 'm1'), job('d', 'm2')], [
      { id: 'a', status: 'paid' }, { id: 'b', status: 'making' }, { id: 'c', status: 'done' }, { id: 'd', status: 'priced' },
    ]);
    expect([...busy]).toEqual([['m1', 2]]);
  });
});

const order: Order = {
  id: '3f2a91c0-1111-2222-3333-444455556666', user_id: 'u', kind: 'make', file_name: 'motor-bracket.step', file_path: 'u/x/motor-bracket.step',
  quantity: 4, note: 'Holes 8 mm please', status: 'making', amount_ngn: 38500, created_at: '2026-12-20T10:00:00Z', brief: {}, team_note: '',
  report: { spec: { process: 'Cutting and bending', material: 'Mild steel', thickness: 3, extras: ['Powder coating'], when: '' }, size: [212.4, 110, 47], contact: { phone: '+2348031234567', whatsapp: true } },
  due_date: '2026-12-29',
};

describe('WhatsApp messages', () => {
  it('names the day, whatever the time zone', () => {
    expect(dueDay('2026-12-29')).toBe('Tue, 29 Dec');
  });

  it('describes the part for a maker', () => {
    expect(reference(order.id)).toBe('3F2A91C0');
    expect(partLines(order)).toEqual([
      'motor-bracket.step, 4 pieces',
      'Cutting and bending, 3 mm mild steel',
      'Extras: Powder coating',
      'Size: 212 × 110 × 47 mm',
      'Note: Holes 8 mm please',
    ]);
  });

  it('asks a maker for a price first, then sends the job, and never gives them the customer', () => {
    const who = { name: 'Sample Laser', contact: 'Musa' };
    const ask = jobMessage(order, who, { maker_cost_ngn: null, maker_due: null, notes: '' }, 'https://files.example/x');
    expect(ask).toContain('Hello Musa, this is Zip Fabrication.');
    expect(ask).toContain('Can you make this part? Please send your price');
    expect(ask).toContain('The file (the link works for 7 days): https://files.example/x');
    const job = jobMessage(order, who, { maker_cost_ngn: 42000, maker_due: '2026-12-28', notes: 'Deburr the edges.' }, null);
    expect(job).toContain('Please make this part for us.');
    expect(job).toContain('Price agreed: ₦42,000');
    expect(job).toContain('Needed by: Mon, 28 Dec');
    expect(job).toContain('Deburr the edges.');
    expect(job).not.toContain('The file');
    for (const text of [ask, job]) expect(text).not.toMatch(/2348031234567|38,500/);
  });

  it('tells a customer where their order is, how far along, and when it will be ready', () => {
    const text = customerMessage(order, 'Ada', 'https://cutmystep.example');
    expect(text.split('\n')).toEqual([
      'Hello Ada, an update on your Zip Fabrication order: motor-bracket.step.',
      'Your part is being made now.',
      'Progress: 80%',
      'Ready by: Tue, 29 Dec',
      '',
      `See it here: https://cutmystep.example/app/order?id=${order.id}`,
    ]);
    const done = customerMessage({ ...order, status: 'done' }, '', 'https://x');
    expect(done).toContain("It's ready. We'll call you to arrange delivery.");
    expect(done).not.toContain('Progress');
    expect(customerMessage({ ...order, status: 'priced' }, '', 'https://x')).toContain('Your price is ready: ₦38,500.');
  });
});
