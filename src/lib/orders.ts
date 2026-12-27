/**
 * Everything the dashboard reads and does: a customer's requests ("orders"), their history, messages
 * and files, paying, the customer's profile, and the team's tools.
 *
 * The database rules decide who sees what. These functions only ask.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { demo, isDemo } from './demo';
import { safeName, type Kind, type Spec } from './request';
import { supabase } from './supabase';

export type Status = 'new' | 'priced' | 'paid' | 'making' | 'done' | 'cancelled';

export interface Order {
  id: string;
  user_id: string;
  kind: Kind;
  file_name: string | null;
  file_path: string | null;
  quantity: number;
  note: string;
  status: Status;
  amount_ngn: number | null;
  created_at: string;
  brief: { use?: string; deliverables?: string[]; deadline?: string | null; process?: string; industry?: string; state?: string };
  team_note: string;
  /**
   * The scan, plus how the customer wants a part made (from the upload's configurator), the number to reach them
   * on, the state to deliver to, and the industry page they came from.
   */
  report: {
    findings?: { rule: string }[]; size?: [number, number, number]; thickness?: number; spec?: Spec;
    contact?: { phone: string; whatsapp: boolean }; state?: string; industry?: string;
  };
  /** The date we told the customer it will be ready (makers migration). */
  due_date?: string | null;
}
export interface StatusEvent { id: number; status: Status; at: string }
/** A message on an order. The team can add a photo or video of the part being made. */
export interface Message { id: number; author: string; from_team: boolean; body: string; created_at: string; file_path?: string | null; file_name?: string | null }
export interface Profile { full_name: string; company: string; phone: string; address: string; toured_at: string | null }
export interface FileItem { name: string; path: string; created_at?: string }

const COLUMNS = 'id, user_id, kind, file_name, file_path, quantity, note, status, amount_ngn, created_at, brief, team_note, report';
// Before the customer-area migration is applied, brief and team_note don't exist yet; before the makers
// migration, due_date doesn't. Each read tries the newest columns first.
const OLD_COLUMNS = 'id, user_id, kind, file_name, file_path, quantity, note, status, amount_ngn, created_at, report';
const READS = [`${COLUMNS}, due_date`, COLUMNS, OLD_COLUMNS];
async function firstThatWorks<T>(run: (columns: string) => PromiseLike<{ data: T | null; error: unknown }>) {
  let result = await run(READS[0]!);
  for (const columns of READS.slice(1)) {
    if (!result.error) break;
    result = await run(columns);
  }
  return result;
}

export const KIND: Record<Kind, string> = { make: 'Part', fix: 'CAD fix', cad: 'CAD design', talk: 'Enquiry' };

/** The steps a request goes through, named for what it is. */
export function steps(kind: Kind): { status: Status; label: string; hint: string }[] {
  const making = { make: 'Being made', fix: 'Being fixed', cad: 'Being designed', talk: 'In progress' }[kind];
  const done = { make: 'Ready', fix: 'Fixed file ready', cad: 'Design ready', talk: 'Done' }[kind];
  return [
    { status: 'new', label: kind === 'cad' ? 'Brief sent' : 'Sent', hint: kind === 'talk' ? "We'll get back to you." : "We're checking it and working out a price." },
    { status: 'priced', label: 'Priced', hint: 'Your price is ready. Pay to start.' },
    { status: 'paid', label: 'Paid', hint: 'Payment received. We book it in.' },
    {
      status: 'making', label: making,
      hint: { make: 'Your part is being cut, bent, welded or printed.', fix: 'An engineer is correcting your model.', cad: 'An engineer is modelling your design.', talk: "We're working on it." }[kind],
    },
    {
      status: 'done', label: done,
      hint: { make: "Checked against your file and ready.", fix: 'Download it under Files.', cad: 'Download it under Files.', talk: 'All done.' }[kind],
    },
  ];
}

export function statusLabel(o: Pick<Order, 'kind' | 'status'>): string {
  if (o.status === 'cancelled') return 'Cancelled';
  if (o.status === 'new') return o.kind === 'talk' ? 'With us' : 'Being priced';
  if (o.status === 'priced') return 'Price ready';
  return steps(o.kind).find((s) => s.status === o.status)!.label;
}

/** Which tab an order sits under. */
export type Group = 'action' | 'active' | 'done' | 'cancelled';
export const group = (o: Pick<Order, 'status'>): Group =>
  o.status === 'priced' ? 'action' : o.status === 'done' ? 'done' : o.status === 'cancelled' ? 'cancelled' : 'active';

export const title = (o: Pick<Order, 'file_name' | 'kind' | 'note'>) =>
  o.file_name ?? (o.kind === 'cad' ? 'Design brief' : o.note.split('\n')[0]!.slice(0, 60) || 'Enquiry');

const db = (): SupabaseClient => {
  if (!supabase) throw new Error('Supabase is not set up');
  return supabase;
};
const must = <T>({ data, error }: { data: T | null; error: unknown }): T => {
  if (error) throw error;
  return data as T;
};

/** A customer's own orders, or with `everyone`, all of them (team only). */
export async function listOrders(userId: string, everyone = false): Promise<Order[]> {
  if (import.meta.env.DEV && isDemo()) return demo.orders(everyone);
  const run = (columns: string) => {
    const query = db().from('requests').select(columns).order('created_at', { ascending: false }).limit(500);
    return everyone ? query : query.eq('user_id', userId);
  };
  const result = await firstThatWorks(run);
  return (must(result) as unknown as Order[]).map(fill);
}

export async function getOrder(id: string): Promise<Order | null> {
  if (import.meta.env.DEV && isDemo()) return demo.order(id);
  const result = await firstThatWorks((columns) => db().from('requests').select(columns).eq('id', id).maybeSingle());
  const row = must(result) as unknown as Order | null;
  return row && fill(row);
}
const fill = (o: Order): Order => ({ ...o, brief: o.brief ?? {}, team_note: o.team_note ?? '', report: o.report ?? {} });

/** The status history. Until the history table exists, it's pieced together from what the order shows. */
export async function getEvents(order: Order): Promise<StatusEvent[]> {
  if (import.meta.env.DEV && isDemo()) return demo.events(order);
  const { data, error } = await db().from('request_events').select('id, status, at').eq('request_id', order.id).order('id');
  if (!error && data?.length) return data as StatusEvent[];
  const reached = steps(order.kind).findIndex((s) => s.status === order.status);
  return [{ id: 0, status: 'new', at: order.created_at }, ...(reached > 0 ? [{ id: 1, status: order.status, at: order.created_at }] : [])];
}

export async function getMessages(orderId: string): Promise<Message[] | null> {
  if (import.meta.env.DEV && isDemo()) return demo.messages(orderId);
  const run = (columns: string) => db().from('messages').select(columns).eq('request_id', orderId).order('id');
  // Photos and videos on messages come with the makers migration.
  let { data, error } = await run('id, author, from_team, body, created_at, file_path, file_name');
  if (error) ({ data, error } = await run('id, author, from_team, body, created_at'));
  return error ? null : (data as unknown as Message[]);
}

/** A short-lived link to show a photo or play a video in the page, rather than download it. */
export async function viewLink(path: string): Promise<string> {
  if (import.meta.env.DEV && isDemo()) return path;
  const { data, error } = await db().storage.from('parts').createSignedUrl(path, 3600);
  if (error || !data) throw error ?? new Error('No link');
  return data.signedUrl;
}
export async function sendMessage(orderId: string, body: string) {
  if (import.meta.env.DEV && isDemo()) return demo.send(orderId, body);
  must(await db().from('messages').insert({ request_id: orderId, body }));
}

/** A short-lived link that downloads one of the customer's files. */
export async function fileLink(path: string, name: string): Promise<string> {
  // The demo has one real model, the sample part.
  if (import.meta.env.DEV && isDemo()) {
    if (!/\.(step|stp)$/i.test(name)) throw new Error('Not in the demo');
    return '/sample/bracket.step';
  }
  const { data, error } = await db().storage.from('parts').createSignedUrl(path, 600, { download: name });
  if (error || !data) throw error ?? new Error('No link');
  return data.signedUrl;
}

/** Files the team sent back for an order: fixed models, drawings, designs. */
export async function listDelivered(order: Pick<Order, 'id' | 'user_id'>): Promise<FileItem[]> {
  if (import.meta.env.DEV && isDemo()) return demo.delivered(order.id);
  const folder = `${order.user_id}/${order.id}/delivered`;
  const { data, error } = await db().storage.from('parts').list(folder, { sortBy: { column: 'created_at', order: 'desc' } });
  if (error || !data) return [];
  return data.filter((f) => f.id).map((f) => ({ name: f.name, path: `${folder}/${f.name}`, created_at: f.created_at ?? undefined }));
}

/** The team sends a file back to the customer. */
export async function deliver(order: Pick<Order, 'id' | 'user_id'>, file: File) {
  if (import.meta.env.DEV && isDemo()) return;
  const path = `${order.user_id}/${order.id}/delivered/${safeName(file.name)}`;
  must(await db().storage.from('parts').upload(path, file, { contentType: 'application/octet-stream' }));
}

export type PayResult = 'opened' | 'changed' | 'closed' | 'failed';
/** Opens Paystack's checkout for a priced order. Paystack sends the customer back to /account, then here. */
export async function pay(orderId: string): Promise<PayResult> {
  if (import.meta.env.DEV && isDemo()) return 'closed';
  const { data, response } = await db().functions.invoke<{ url: string }>('paystack', { body: { request: orderId } });
  if (data?.url) {
    sessionStorage.setItem('cms-paying', orderId);
    location.assign(data.url);
    return 'opened';
  }
  return response?.status === 409 ? 'changed' : response?.status === 503 ? 'closed' : 'failed';
}
export async function confirmPayment(reference: string): Promise<boolean> {
  const { data } = await db().functions.invoke<{ paid: boolean }>('paystack', { body: { reference } });
  return !!data?.paid;
}

export async function cancel(orderId: string): Promise<boolean> {
  if (import.meta.env.DEV && isDemo()) return true;
  return must(await db().rpc('cancel_request', { p_request: orderId })) === true;
}

/** Null until they've saved anything, or before the profiles table exists. */
export async function getProfile(userId: string): Promise<Profile | null> {
  if (import.meta.env.DEV && isDemo()) return demo.profile();
  const { data, error } = await db().from('profiles').select('full_name, company, phone, address, toured_at').eq('id', userId).maybeSingle();
  return error ? null : (data as Profile | null);
}
export async function saveProfile(userId: string, fields: Partial<Profile>) {
  if (import.meta.env.DEV && isDemo()) return demo.saveProfile(fields);
  const updated = must(await db().from('profiles').update(fields).eq('id', userId).select('full_name')) as unknown[];
  if (!updated.length) must(await db().from('profiles').insert(fields));
}

// The team -------------------------------------------------------------------------------------------

export async function isTeam(): Promise<boolean> {
  if (import.meta.env.DEV && isDemo()) return true;
  const { data, error } = await db().rpc('is_team');
  return !error && data === true;
}
export async function teamUpdate(orderId: string, status: Status, amount: number | null, note: string) {
  if (import.meta.env.DEV && isDemo()) return demo.teamUpdate(orderId, status, amount, note);
  must(await db().rpc('team_update', { p_request: orderId, p_status: status, p_amount: amount, p_note: note }));
}
export async function teamCustomer(orderId: string): Promise<{ email: string | null; phone: string | null; profile: Profile | null }> {
  if (import.meta.env.DEV && isDemo()) return { email: 'ada@example.com', phone: null, profile: demo.profile() };
  const order = await getOrder(orderId);
  const [{ data }, profile] = await Promise.all([db().rpc('team_customer', { p_request: orderId }), order ? getProfile(order.user_id) : null]);
  const row = (data as { email: string | null; phone: string | null }[] | null)?.[0];
  return { email: row?.email ?? null, phone: row?.phone ?? null, profile };
}
/** Customer names for the team's list. */
export async function names(userIds: string[]): Promise<Map<string, string>> {
  if (import.meta.env.DEV && isDemo()) return new Map(userIds.map((id) => [id, id === 'demo' ? 'Ada Obi' : 'Tunde Bello']));
  if (!userIds.length) return new Map();
  const { data } = await db().from('profiles').select('id, full_name, company').in('id', [...new Set(userIds)]);
  return new Map(((data ?? []) as { id: string; full_name: string; company: string }[]).map((p) => [p.id, p.full_name || p.company]));
}

/** What fixing a model costs, in naira, or null while it isn't set. */
export async function fixFee(): Promise<number | null> {
  if (import.meta.env.DEV && isDemo()) return 15000;
  if (!supabase) return null;
  const { data, error } = await supabase.from('settings').select('fix_fee_ngn').maybeSingle();
  return error ? null : ((data as { fix_fee_ngn: number | null } | null)?.fix_fee_ngn ?? null);
}
export async function setFixFee(fee: number) {
  if (import.meta.env.DEV && isDemo()) return;
  must(await db().rpc('team_set_fix_fee', { p_fee: fee }));
}
