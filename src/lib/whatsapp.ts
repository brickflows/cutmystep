/**
 * The messages the team sends on WhatsApp: a job for a maker, and an update for a customer. The team taps a button,
 * WhatsApp opens with the message typed in, and they check it and press send. When the WhatsApp Business API is
 * set up, the same words can go out by themselves.
 *
 * A maker never gets the customer's name or number: we handle delivery.
 */
import type { Job, Maker } from './makers';
import { naira } from './money';
import { steps, title, type Order } from './orders';

const dayFormat = new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
/** "Mon, 29 Dec" for a date like 2026-12-29. Read at midday, so no time zone moves it to another day. */
export const dueDay = (date: string) => dayFormat.format(new Date(`${date.slice(0, 10)}T12:00:00`));

/** A short reference for an order, the same in every message: the start of its id. */
export const reference = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase();

type Part = Pick<Order, 'id' | 'kind' | 'file_name' | 'note' | 'quantity' | 'report'>;

/** "Mild steel" reads "mild steel" mid-sentence; "PLA" stays "PLA". */
const midSentence = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** What the part is, in a few lines. */
export function partLines(order: Part): string[] {
  const spec = order.report.spec;
  const lines = [`${title(order)}, ${order.quantity} ${order.quantity === 1 ? 'piece' : 'pieces'}`];
  if (spec?.process) lines.push([spec.process, [spec.thickness && `${spec.thickness} mm`, midSentence(spec.material)].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  if (spec?.extras.length) lines.push(`Extras: ${spec.extras.join(', ')}`);
  const size = order.report.size;
  if (size) lines.push(`Size: ${size.map((n) => Math.round(n)).join(' × ')} mm`);
  if (order.note && order.file_name) lines.push(`Note: ${order.note}`);
  return lines;
}

/**
 * For a maker. Before we've agreed their price, it asks whether they can make it, for how much and how soon.
 * After, it's the job itself.
 */
export function jobMessage(order: Part, maker: Pick<Maker, 'name' | 'contact'>, job: Pick<Job, 'maker_cost_ngn' | 'maker_due' | 'notes'>, link: string | null): string {
  const ask = !job.maker_cost_ngn;
  const lines = [
    `Hello ${maker.contact || maker.name}, this is Zip Fabrication.`,
    ask ? 'Can you make this part? Please send your price and how soon it can be ready.' : 'Please make this part for us.',
    '',
    `Job ${reference(order.id)}`,
    ...partLines(order),
    ...(job.maker_cost_ngn ? [`Price agreed: ${naira(job.maker_cost_ngn)}`] : []),
    ...(job.maker_due ? [`Needed by: ${dueDay(job.maker_due)}`] : []),
    ...(job.notes.trim() ? [job.notes.trim()] : []),
    ...(link ? ['', `The file (the link works for 7 days): ${link}`] : []),
    '',
    ask ? 'Thank you.' : 'Please reply to confirm, and send us photos or short videos as you make it. Thank you.',
  ];
  return lines.join('\n');
}

/** Where the order is, in a sentence the customer understands. */
function where(order: Pick<Order, 'kind' | 'status' | 'amount_ngn'>): string {
  const file = order.kind === 'fix' || order.kind === 'cad';
  switch (order.status) {
    case 'new': return order.kind === 'talk' ? "We've got your request and we're looking at it." : "We're checking it and working out your price.";
    case 'priced': return `Your price is ready${order.amount_ngn ? `: ${naira(order.amount_ngn)}` : ''}. Pay on the order page to start.`;
    case 'paid': return "We've received your payment and booked it in.";
    case 'making': return { make: 'Your part is being made now.', fix: 'An engineer is fixing your model now.', cad: 'An engineer is designing it now.', talk: "We're working on it now." }[order.kind];
    case 'done': return file ? 'Your file is ready. Download it on the order page.' : "It's ready. We'll call you to arrange delivery.";
    case 'cancelled': return 'This order was cancelled. Reply here if that is a mistake.';
  }
}

/** For a customer: where their order is, how far along, when it will be ready, and the link to see it. */
export function customerMessage(order: Pick<Order, 'id' | 'kind' | 'status' | 'amount_ngn' | 'file_name' | 'note' | 'due_date'>, name: string, origin: string): string {
  const path = steps(order.kind);
  const pct = Math.round(((path.findIndex((s) => s.status === order.status) + 1) / path.length) * 100);
  const lines = [
    `Hello${name ? ` ${name}` : ''}, an update on your Zip Fabrication order: ${title(order)}.`,
    where(order),
    ...(order.status !== 'cancelled' && order.status !== 'done' ? [`Progress: ${pct}%`] : []),
    ...(order.due_date && order.status !== 'done' && order.status !== 'cancelled' ? [`Ready by: ${dueDay(order.due_date)}`] : []),
    '',
    `See it here: ${origin}/app/order?id=${order.id}`,
  ];
  return lines.join('\n');
}
