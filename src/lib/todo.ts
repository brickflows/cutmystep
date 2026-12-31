/** What each order needs next, so the team can work down a list. */
import type { Job, Quote } from './makers';
import type { Order } from './orders';

/** A day like 2026-12-31, on this computer's calendar. */
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The day that many days after another. */
export function addDays(from: string, days: number): string {
  const [y, m, d] = from.split('-').map(Number);
  return localDay(new Date(y!, m! - 1, d! + days));
}
export const countDays = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export interface Next {
  text: string;
  /** late: past its date. now: it's on us. wait: it's on someone else, or on its way. */
  tone: 'late' | 'now' | 'wait';
}

/** Null once there's nothing left to do. */
export function nextStep(
  order: Pick<Order, 'kind' | 'status' | 'due_date'>,
  job: Pick<Job, 'maker_id' | 'maker_cost_ngn' | 'maker_due' | 'sent_at'> | undefined,
  quotes: Pick<Quote, 'price_ngn'>[],
  makerCode: string | undefined,
  today = localDay(),
): Next | null {
  const now = (text: string): Next => ({ text, tone: 'now' });
  const wait = (text: string): Next => ({ text, tone: 'wait' });
  const { kind, status } = order;
  if (status === 'done' || status === 'cancelled') return null;

  if (status === 'paid' || status === 'making') {
    if (order.due_date && order.due_date.slice(0, 10) < today) return { text: 'Past the date we gave the customer', tone: 'late' };
    if (kind === 'make' && job?.maker_due && job.sent_at && job.maker_due < today) return { text: `${makerCode ?? 'The maker'} is past the deadline`, tone: 'late' };
  }

  switch (status) {
    case 'new': {
      if (kind === 'talk') return now('Reply to the enquiry');
      if (kind !== 'make') return now('Set a price');
      if (job?.maker_cost_ngn) return now('Send the customer their price');
      const priced = quotes.filter((q) => q.price_ngn).length;
      if (priced) return now(`${priced} ${priced === 1 ? 'price' : 'prices'} in: choose a maker`);
      if (quotes.length) return wait(`Waiting for a price from ${quotes.length} ${quotes.length === 1 ? 'maker' : 'makers'}`);
      return now('Ask makers for a price');
    }
    case 'priced': return wait('Waiting for the customer to pay');
    case 'paid':
      if (kind !== 'make') return now('Start it');
      if (!job?.maker_id) return now('Choose a maker');
      if (!job.sent_at) return now(`Send the job to ${makerCode ?? 'the maker'}`);
      return now('Mark it in progress');
    case 'making':
      return order.due_date ? wait(kind === 'make' ? 'Being made' : 'In progress') : now('Give the customer a ready-by date');
  }
}

/** Which quotes are the cheapest and the quickest, once there are two to compare. */
export function best(quotes: Pick<Quote, 'maker_id' | 'price_ngn' | 'days'>[]): { cheapest: Set<string>; fastest: Set<string> } {
  const lowest = (key: 'price_ngn' | 'days') => {
    const given = quotes.filter((q) => q[key]);
    const min = Math.min(...given.map((q) => q[key]!));
    return new Set(given.length > 1 ? given.filter((q) => q[key] === min).map((q) => q.maker_id) : []);
  };
  return { cheapest: lowest('price_ngn'), fastest: lowest('days') };
}
