/** Runs the real migration in Postgres, with small stand-ins for the parts Supabase provides. */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';

const ADA = '00000000-0000-0000-0000-00000000000a';
const BEN = '00000000-0000-0000-0000-00000000000b';
const ONE = '11111111-1111-1111-1111-111111111111';
const db = new PGlite();

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${ADA}'), ('${BEN}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
  `);
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
});

const as = (user: string, sql: string) =>
  db.transaction(async (tx) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}; set local request.uid = '${user}'`);
    return (await tx.query(sql)).rows;
  });
const add = (id: string, path: string, extra = ['', '']) =>
  `insert into requests (id, kind, file_name, file_path${extra[0]}) values ('${id}', 'fix', 'a.step', '${path}'${extra[1]})`;

it('lets a customer add and read their own request', async () => {
  await as(ADA, add(ONE, `${ADA}/${ONE}/a.step`));
  expect(await as(ADA, 'select user_id, status, quantity from requests')).toEqual([{ user_id: ADA, status: 'new', quantity: 1 }]);
});
it('hides it from everyone else', async () => {
  expect(await as(BEN, 'select id from requests')).toEqual([]);
  await expect(as('', 'select id from requests')).rejects.toThrow(/permission denied/);
});
it("refuses a path in someone else's folder", async () => {
  const id = '22222222-2222-2222-2222-222222222222';
  await expect(as(BEN, add(id, `${ADA}/${id}/a.step`))).rejects.toThrow(/row-level security/);
});
it('stops customers setting the status, amount or owner', async () => {
  const id = '33333333-3333-3333-3333-333333333333';
  for (const extra of [[', status', ", 'paid'"], [', amount_ngn', ', 1'], [', user_id', `, '${BEN}'`]]) {
    await expect(as(ADA, add(id, `${ADA}/${id}/a.step`, extra))).rejects.toThrow(/permission denied/);
  }
  await expect(as(ADA, "update requests set status = 'paid'")).rejects.toThrow(/permission denied/);
  await expect(as(ADA, 'delete from requests')).rejects.toThrow(/permission denied/);
});
it("keeps files in the customer's own folder", async () => {
  await as(ADA, `insert into storage.objects values ('parts', '${ADA}/${ONE}/a.step')`);
  expect(await as(BEN, 'select name from storage.objects')).toEqual([]);
  await expect(as(BEN, `insert into storage.objects values ('parts', '${ADA}/x/a.step')`)).rejects.toThrow(/row-level security/);
});

it('only marks a request paid for the full, current price, and only once', async () => {
  const pay = async (reference: string, kobo: number, currency = 'NGN') =>
    (await db.query<{ ok: boolean }>('select record_payment($1, $2, $3) ok', [reference, kobo, currency])).rows[0]!.ok;
  const status = async () => (await db.query<{ status: string }>('select status from requests where id = $1', [ONE])).rows[0]!.status;
  const price = (amount: number) => db.query("update requests set status = 'priced', amount_ngn = $1 where id = $2", [amount, ONE]);

  await price(5000);
  await db.query("insert into payments (reference, request_id, amount_ngn) values ('fix', $1, 5000)", [ONE]);
  expect(await pay('unknown', 500000)).toBe(false);
  expect(await pay('fix', 499999)).toBe(false);
  expect(await pay('fix', 500000, 'USD')).toBe(false);
  expect(await status()).toBe('priced');
  expect(await pay('fix', 500000)).toBe(true);
  expect(await status()).toBe('paid');

  // The part itself is priced next, at the same amount. The old payment must not settle it.
  await price(5000);
  expect(await pay('fix', 500000)).toBe(true);
  expect(await status()).toBe('priced');
});
it('keeps payments away from customers', async () => {
  await expect(as(ADA, 'select * from payments')).rejects.toThrow(/permission denied/);
  await expect(as(ADA, "select record_payment('fix', 500000, 'NGN')")).rejects.toThrow(/permission denied/);
});
