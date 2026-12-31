/** A customer's file on its way to us, and how it gets sent. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readPhone } from './contact';
import { findingsFor } from './methods';
import type { Scan } from './scan/types';

/**
 * How we reach the customer about this request: a call about delivery, and updates on WhatsApp unless they say
 * the number isn't on it. Every form asks, because email alone is easy to miss.
 */
export interface Reach {
  phone: string;
  whatsapp: boolean;
}

const PHONE_KEY = 'cms-phone';
/** The number they typed last time on this device, so they don't type it on every form. */
export function rememberedPhone(): string {
  try {
    return localStorage.getItem(PHONE_KEY) ?? '';
  } catch {
    return '';
  }
}
const newReach = (): Reach => ({ phone: rememberedPhone(), whatsapp: true });

const STATE_KEY = 'cms-state';
/** The state they deliver to, from last time on this device. */
export function rememberedState(): string {
  try {
    return localStorage.getItem(STATE_KEY) ?? '';
  } catch {
    return '';
  }
}
export function rememberState(state: string) {
  try {
    localStorage.setItem(STATE_KEY, state);
  } catch {
    // Private browsing can refuse storage.
  }
}

/** What goes with the request: the number in full international form (+234…). */
const contactOf = (r: Partial<Reach>) => ({ contact: { phone: readPhone(r.phone ?? '') ?? (r.phone ?? '').trim(), whatsapp: r.whatsapp !== false } });

/**
 * Remembers the number on this device, and on their profile when it has none yet, so the team sees it on every
 * order. Neither matters enough to fail the send: the number is on the request itself.
 */
async function keepPhone(client: SupabaseClient, userId: string, phone: string) {
  try {
    localStorage.setItem(PHONE_KEY, phone.trim());
  } catch {
    // Private browsing can refuse storage.
  }
  try {
    const { data } = await client.from('profiles').update({ phone: phone.trim() }).eq('id', userId).eq('phone', '').select('id');
    // No row yet: make one. If they already have a number on their profile, this insert is refused, which is fine.
    if (data && !data.length) await client.from('profiles').insert({ id: userId, phone: phone.trim() });
  } catch {
    // Before the customer-area migration there is no profiles table.
  }
}

/** fix: we fix their CAD model, for the fixed fee. make: get the part made. talk: anything else. cad: design it from a brief. */
export type Kind = 'fix' | 'make' | 'talk' | 'cad';
export type Answer = 'mistake' | 'purpose';

/**
 * How the customer wants a part made, from the choices in lib/catalogue.ts, kept as the words they saw.
 * An empty process or material, or no thickness, means "not sure: let our engineers choose".
 */
export interface Spec {
  process: string;
  material: string;
  thickness: number | null;
  extras: string[];
  when: string;
}

export interface Draft extends Reach {
  id: string;
  file: File;
  /** The industry page they uploaded from, by name, so we know which pages bring work. */
  industry?: string;
  /** The state to deliver a part to. */
  state?: string;
  /** Missing when we can't scan this kind of file, or couldn't read it. */
  scan?: Scan;
  /** The customer's answer to each finding, in the same order. */
  answers: (Answer | undefined)[];
  kind: Kind;
  quantity: number;
  note: string;
  /** Filled in by the configurator when they ask for a price. */
  spec?: Spec;
}

export const newDraft = (file: File): Draft => ({
  id: crypto.randomUUID(),
  file,
  answers: [],
  kind: 'make',
  quantity: 1,
  note: '',
  state: rememberedState(),
  ...newReach(),
});

/** A name Supabase Storage accepts. The customer's own file name is kept in the database. */
export const safeName = (name: string) => {
  const dot = name.lastIndexOf('.');
  const clean = (s: string) => s.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  const ext = dot > 0 ? clean(name.slice(dot + 1)) : '';
  return (clean(dot > 0 ? name.slice(0, dot) : name).slice(0, 80) || 'part') + (ext ? `.${ext}` : '');
};

/** Uploads the file and records the request. Safe to call again if it fails part way. */
export async function sendDraft(client: SupabaseClient, userId: string, draft: Draft) {
  const path = `${userId}/${draft.id}/${safeName(draft.file.name)}`;
  const upload = await client.storage.from('parts').upload(path, draft.file, { contentType: 'application/octet-stream' });
  if (upload.error && !/already exists|duplicate/i.test(upload.error.message)) throw upload.error;

  const report = draft.scan?.report;
  // The customer's choices ride along in the report (already a JSON column), so they work before the
  // customer-area migration adds `brief`.
  const spec = draft.kind !== 'cad' && draft.spec ? { spec: draft.spec } : {};
  // The problems recorded are the ones the customer saw: those for the way they picked to make it.
  const findings = report && (draft.spec ? findingsFor(draft.spec.process, report, draft.file.name) : report.findings);
  // The phone number, where a part goes and the page they came from ride along the same way.
  const extra = {
    ...spec, ...contactOf(draft),
    ...(draft.state && draft.kind !== 'fix' && draft.kind !== 'cad' ? { state: draft.state } : {}),
    ...(draft.industry ? { industry: draft.industry } : {}),
  };
  const { error } = await client.from('requests').insert({
    id: draft.id,
    kind: draft.kind,
    file_name: draft.file.name.slice(-200),
    file_path: path,
    quantity: draft.quantity,
    note: draft.note.trim(),
    report: report
      ? { ...report, findings: findings!.map((f, i) => ({ ...f, answer: draft.answers[i] ?? 'unsure' })), ...extra }
      : extra,
  });
  // 23505: this request is already saved, from an earlier try whose reply got lost.
  if (error && error.code !== '23505') throw error;
  if (draft.phone) await keepPhone(client, userId, draft.phone);
}

/** A request for us to design a part: what it is, plus an optional sketch, photo or old drawing. */
export interface Brief extends Reach {
  id: string;
  file?: File;
  note: string;
  use: string;
  deliverables: string[];
  deadline: string;
}

export const newBrief = (): Brief => ({ id: crypto.randomUUID(), note: '', use: '', deliverables: ['STEP model', 'PDF drawing'], deadline: '', ...newReach() });

export async function sendBrief(client: SupabaseClient, userId: string, brief: Brief) {
  await sendWithoutFile(client, userId, brief.id, brief.file, {
    kind: 'cad',
    note: brief.note.trim(),
    brief: { use: brief.use, deliverables: brief.deliverables, deadline: brief.deadline || null },
    report: contactOf(brief),
  });
  if (brief.phone) await keepPhone(client, userId, brief.phone);
}

/**
 * An enquiry: moulding, batch runs or another process (the production page), or a part sent as a photo,
 * measurements or a drawing from an industry page. We reply with a price, or book a call.
 */
export interface Enquiry extends Reach {
  id: string;
  file?: File;
  note: string;
  process: string;
  quantity: number;
  /** The industry page it came from, by name. */
  industry?: string;
  /** The state to deliver to. */
  state?: string;
}
export const newEnquiry = (quantity = 100): Enquiry => ({ id: crypto.randomUUID(), note: '', process: '', quantity, state: rememberedState(), ...newReach() });

export async function sendEnquiry(client: SupabaseClient, userId: string, enquiry: Enquiry) {
  const brief = { process: enquiry.process, industry: enquiry.industry, state: enquiry.state };
  await sendWithoutFile(client, userId, enquiry.id, enquiry.file, {
    kind: 'talk',
    note: enquiry.note.trim(),
    quantity: enquiry.quantity,
    brief: Object.fromEntries(Object.entries(brief).filter(([, v]) => v)),
    report: contactOf(enquiry),
  });
  if (enquiry.phone) await keepPhone(client, userId, enquiry.phone);
}

/** Briefs and enquiries: the file is optional. Safe to call again if it fails part way. */
async function sendWithoutFile(client: SupabaseClient, userId: string, id: string, file: File | undefined, fields: Record<string, unknown>) {
  let path: string | null = null;
  if (file) {
    path = `${userId}/${id}/${safeName(file.name)}`;
    const upload = await client.storage.from('parts').upload(path, file, { contentType: 'application/octet-stream' });
    if (upload.error && !/already exists|duplicate/i.test(upload.error.message)) throw upload.error;
  }
  const { error } = await client.from('requests').insert({ id, file_name: file ? file.name.slice(-200) : null, file_path: path, ...fields });
  if (error && error.code !== '23505') throw error;
}

// Signing in with Google leaves the page, so the draft waits in the browser until the customer is back.
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('zip-fabrication', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('draft');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = run(open.result.transaction('draft', mode).objectStore('draft'));
      request.onsuccess = () => {
        resolve(request.result);
        open.result.close();
      };
      request.onerror = () => reject(request.error);
    };
  });
}
export const saveDraft = (draft: Draft) => store('readwrite', (s) => s.put(draft, 'draft'));
export const loadDraft = () => store<Draft | undefined>('readonly', (s) => s.get('draft'));
export const clearDraft = () => store('readwrite', (s) => s.delete('draft'));
export const saveBrief = (brief: Brief) => store('readwrite', (s) => s.put(brief, 'brief'));
export const loadBrief = () => store<Brief | undefined>('readonly', (s) => s.get('brief'));
export const clearBrief = () => store('readwrite', (s) => s.delete('brief'));
export const saveEnquiry = (enquiry: Enquiry) => store('readwrite', (s) => s.put(enquiry, 'enquiry'));
export const loadEnquiry = () => store<Enquiry | undefined>('readonly', (s) => s.get('enquiry'));
export const clearEnquiry = () => store('readwrite', (s) => s.delete('enquiry'));
