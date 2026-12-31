/**
 * The team's side: the makers (fabricators) we send work to, which one is making each job, and progress updates
 * for customers. Needs the makers migration (supabase/migrations/20261227191811_makers.sql). Team only.
 */
import { CALL_PROCESSES, PROCESSES } from './catalogue';
import { demo, isDemo } from './demo';
import type { MakerFacts, Need } from './match';
import type { Order } from './orders';
import { safeName } from './request';
import { supabase } from './supabase';

export interface Maker extends MakerFacts {
  code: string;
  contact: string;
  phone: string;
  whatsapp: boolean;
  email: string;
  city: string;
  address: string;
  machines: string;
  notes: string;
}
export type NewMaker = Omit<Maker, 'id'> & { id?: string };

export interface Job {
  request_id: string;
  maker_id: string | null;
  maker_cost_ngn: number | null;
  delivery_ngn: number | null;
  /** How many days they need, once we send them the job. */
  maker_days: number | null;
  maker_due: string | null;
  sent_at: string | null;
  notes: string;
}

/** What one maker said they'd charge for a request, and how long they'd take. Blank until they answer. */
export interface Quote {
  request_id: string;
  maker_id: string;
  asked_at: string | null;
  price_ngn: number | null;
  days: number | null;
}

/** What a maker can do: the ways customers pick to make a part, plus finishing. */
export const MAKER_PROCESSES = [...PROCESSES.map((p) => p.name), ...CALL_PROCESSES, 'Powder coating'];
/** What they can stock: every material customers can pick. */
export const MAKER_MATERIALS = [...new Set(PROCESSES.flatMap((p) => p.materials.map((m) => m.name)))];

export const blankMaker = (): NewMaker => ({
  code: '', name: '', contact: '', phone: '', whatsapp: true, email: '', state: 'Lagos', city: '', address: '',
  processes: [], materials: [], max_thickness: null, bed_length: null, bed_width: null, machines: '', rating: null, notes: '', active: true,
});
export const blankJob = (requestId: string): Job => ({ request_id: requestId, maker_id: null, maker_cost_ngn: null, delivery_ngn: null, maker_days: null, maker_due: null, sent_at: null, notes: '' });

/** What the part needs, as far as the order tells us. */
export function needOf(order: Pick<Order, 'report' | 'brief'>): Need {
  const spec = order.report.spec;
  return {
    process: spec?.process ?? '',
    material: spec?.material ?? '',
    thickness: spec?.thickness ?? order.report.thickness ?? null,
    size: order.report.size ?? null,
    state: order.brief.state || order.report.state || '',
  };
}

/** Jobs each maker is working on now: paid or in progress. */
export function busyMakers(jobs: Job[], orders: Pick<Order, 'id' | 'status'>[]): Map<string, number> {
  const live = new Set(orders.filter((o) => o.status === 'paid' || o.status === 'making').map((o) => o.id));
  const busy = new Map<string, number>();
  for (const j of jobs) if (j.maker_id && live.has(j.request_id)) busy.set(j.maker_id, (busy.get(j.maker_id) ?? 0) + 1);
  return busy;
}

const db = () => {
  if (!supabase) throw new Error('Supabase is not set up');
  return supabase;
};
const must = <T>({ data, error }: { data: T | null; error: unknown }): T => {
  if (error) throw error;
  return data as T;
};

const MAKER_COLUMNS = 'id, code, name, contact, phone, whatsapp, email, state, city, address, processes, materials, max_thickness, bed_length, bed_width, machines, rating, notes, active';
const fromRow = (m: Maker): Maker => ({ ...m, max_thickness: m.max_thickness == null ? null : Number(m.max_thickness) });

/** Every maker, or null before the makers migration is applied. */
export async function listMakers(): Promise<Maker[] | null> {
  if (import.meta.env.DEV && isDemo()) return demo.makers();
  const { data, error } = await db().from('makers').select(MAKER_COLUMNS).order('name');
  return error ? null : (data as Maker[]).map(fromRow);
}

export async function saveMaker(maker: NewMaker): Promise<Maker> {
  if (import.meta.env.DEV && isDemo()) return demo.saveMaker(maker);
  const { id, ...fields } = maker;
  const query = id ? db().from('makers').update(fields).eq('id', id) : db().from('makers').insert(fields);
  return fromRow(must(await query.select(MAKER_COLUMNS).single()) as Maker);
}

export async function listJobs(): Promise<Job[]> {
  if (import.meta.env.DEV && isDemo()) return demo.jobs();
  const { data, error } = await db().from('jobs').select('*');
  return error ? [] : (data as Job[]);
}

/** The job for one request: blank if nobody's on it yet, or null before the makers migration is applied. */
export async function getJob(requestId: string): Promise<Job | null> {
  if (import.meta.env.DEV && isDemo()) return demo.job(requestId) ?? blankJob(requestId);
  const { data, error } = await db().from('jobs').select('request_id, maker_id, maker_cost_ngn, delivery_ngn, maker_days, maker_due, sent_at, notes').eq('request_id', requestId).maybeSingle();
  if (error) return null;
  return (data as Job | null) ?? blankJob(requestId);
}

export async function saveJob(job: Job) {
  if (import.meta.env.DEV && isDemo()) return demo.saveJob(job);
  must(await db().from('jobs').upsert({ ...job, updated_at: new Date().toISOString() }));
}

/** The prices makers gave for one request, or for every request. */
export async function listQuotes(requestId?: string): Promise<Quote[]> {
  if (import.meta.env.DEV && isDemo()) return demo.quotes(requestId);
  const query = db().from('quotes').select('request_id, maker_id, asked_at, price_ngn, days');
  return must(await (requestId ? query.eq('request_id', requestId) : query)) as Quote[];
}
export async function saveQuote(quote: Quote) {
  if (import.meta.env.DEV && isDemo()) return demo.saveQuote(quote);
  must(await db().from('quotes').upsert({ ...quote, updated_at: new Date().toISOString() }));
}
export async function removeQuote(quote: Pick<Quote, 'request_id' | 'maker_id'>) {
  if (import.meta.env.DEV && isDemo()) return demo.removeQuote(quote);
  must(await db().from('quotes').delete().eq('request_id', quote.request_id).eq('maker_id', quote.maker_id));
}

/** The date we tell the customer it will be ready, or null to clear it. */
export async function schedule(requestId: string, due: string | null) {
  if (import.meta.env.DEV && isDemo()) return demo.schedule(requestId, due);
  must(await db().rpc('team_schedule', { p_request: requestId, p_due: due }));
}

/** A download link for a maker, good for a week, so it still works when they open the message later. */
export async function makerLink(path: string, name: string): Promise<string> {
  if (import.meta.env.DEV && isDemo()) return `${location.origin}/sample/bracket.step`;
  const { data, error } = await db().storage.from('parts').createSignedUrl(path, 7 * 86400, { download: name });
  if (error || !data) throw error ?? new Error('No link');
  return data.signedUrl;
}

/**
 * A progress update for the customer: a message on the order, with a photo or video of their part being made.
 * The file goes in the customer's folder for this order, so they can open it.
 */
export async function postUpdate(order: Pick<Order, 'id' | 'user_id'>, caption: string, file?: File) {
  if (import.meta.env.DEV && isDemo()) return demo.postUpdate(order.id, caption, file);
  let file_path: string | null = null;
  if (file) {
    file_path = `${order.user_id}/${order.id}/updates/${Date.now()}-${safeName(file.name)}`;
    must(await db().storage.from('parts').upload(file_path, file, { contentType: file.type || 'application/octet-stream' }));
  }
  must(await db().from('messages').insert({ request_id: order.id, body: caption, file_path, file_name: file ? file.name.slice(-200) : null }));
}
