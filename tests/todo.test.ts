import { expect, it } from 'vitest';
import { addDays, best, nextStep } from '../src/lib/todo';

const today = '2026-12-31';
const order = (status: string, more = {}) => ({ kind: 'make', status, due_date: null, ...more }) as Parameters<typeof nextStep>[0];
const job = (more = {}) => ({ maker_id: null, maker_cost_ngn: null, maker_due: null, sent_at: null, ...more });
const say = (o: ReturnType<typeof order>, j?: ReturnType<typeof job>, quotes: { price_ngn: number | null }[] = []) => {
  const next = nextStep(o, j, quotes, j?.maker_id ? 'LAG-01' : undefined, today);
  return next && `${next.tone}: ${next.text}`;
};

it('walks a part from the request to the finished job', () => {
  expect(say(order('new'))).toBe('now: Ask makers for a price');
  expect(say(order('new'), undefined, [{ price_ngn: null }, { price_ngn: null }])).toBe('wait: Waiting for a price from 2 makers');
  expect(say(order('new'), undefined, [{ price_ngn: 30000 }, { price_ngn: null }])).toBe('now: 1 price in: choose a maker');
  expect(say(order('new'), job({ maker_id: 'm1', maker_cost_ngn: 30000 }), [{ price_ngn: 30000 }])).toBe('now: Send the customer their price');
  expect(say(order('priced'))).toBe('wait: Waiting for the customer to pay');
  expect(say(order('paid'))).toBe('now: Choose a maker');
  expect(say(order('paid'), job({ maker_id: 'm1' }))).toBe('now: Send the job to LAG-01');
  expect(say(order('paid'), job({ maker_id: 'm1', sent_at: 'x' }))).toBe('now: Mark it in progress');
  expect(say(order('making'))).toBe('now: Give the customer a ready-by date');
  expect(say(order('making', { due_date: today }))).toBe('wait: Being made');
  expect(say(order('done'))).toBeNull();
  expect(say(order('cancelled'))).toBeNull();
});

it("doesn't ask makers about work our engineers do", () => {
  expect(say(order('new', { kind: 'cad' }))).toBe('now: Set a price');
  expect(say(order('new', { kind: 'talk' }))).toBe('now: Reply to the enquiry');
  expect(say(order('paid', { kind: 'fix' }))).toBe('now: Start it');
});

it('flags what is late, but not before the customer has paid or on the day itself', () => {
  expect(say(order('making', { due_date: '2026-12-30' }))).toBe('late: Past the date we gave the customer');
  expect(say(order('making', { due_date: '2027-01-05' }), job({ maker_id: 'm1', sent_at: 'x', maker_due: '2026-12-30' }))).toBe('late: LAG-01 is past the deadline');
  expect(say(order('priced', { due_date: '2026-12-30' }))).toBe('wait: Waiting for the customer to pay');
  expect(say(order('done', { due_date: '2026-12-30' }))).toBeNull();
});

it('counts days across the end of a month and a year', () => {
  expect(addDays('2026-12-30', 4)).toBe('2027-01-03');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
});

it('marks the cheapest and fastest only when there is something to compare', () => {
  const q = (maker_id: string, price_ngn: number | null, days: number | null) => ({ maker_id, price_ngn, days });
  expect(best([q('a', 30000, 4)])).toEqual({ cheapest: new Set(), fastest: new Set() });
  expect(best([q('a', 30000, 6), q('b', 25000, 6), q('c', null, 3), q('d', null, null)])).toEqual({ cheapest: new Set(['b']), fastest: new Set(['c']) });
});
