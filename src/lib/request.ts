/** A customer's file on its way to us, and how it gets sent. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Scan } from './scan/types';

export type Kind = 'fix' | 'make' | 'talk';
export type Answer = 'mistake' | 'purpose';

export interface Draft {
  id: string;
  file: File;
  /** Missing when we can't scan this kind of file, or couldn't read it. */
  scan?: Scan;
  /** The customer's answer to each finding, in the same order. */
  answers: (Answer | undefined)[];
  kind: Kind;
  quantity: number;
  note: string;
}

export const newDraft = (file: File): Draft => ({
  id: crypto.randomUUID(),
  file,
  answers: [],
  kind: 'make',
  quantity: 1,
  note: '',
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
  const { error } = await client.from('requests').insert({
    id: draft.id,
    kind: draft.kind,
    file_name: draft.file.name.slice(-200),
    file_path: path,
    quantity: draft.quantity,
    note: draft.note.trim(),
    report: report
      ? { ...report, findings: report.findings.map((f, i) => ({ ...f, answer: draft.answers[i] ?? 'unsure' })) }
      : {},
  });
  // 23505: this request is already saved, from an earlier try whose reply got lost.
  if (error && error.code !== '23505') throw error;
}

// Signing in with Google leaves the page, so the draft waits in the browser until the customer is back.
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('cutmystep', 1);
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
