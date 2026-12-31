/** Runs the real migrations in Postgres, with small stand-ins for the parts Supabase provides. */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';

const ADA = '00000000-0000-0000-0000-00000000000a';
const BEN = '00000000-0000-0000-0000-00000000000b';
const CAT = '00000000-0000-0000-0000-00000000000c';
const ONE = '11111111-1111-1111-1111-111111111111';
const db = new PGlite();

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, phone text);
    insert into auth.users values ('${ADA}', 'ada@example.com', null), ('${BEN}', 'ben@example.com', null), ('${CAT}', null, '2348000000000');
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
const addMake = (user: string, id: string) =>
  as(user, `insert into requests (id, kind, file_name, file_path) values ('${id}', 'make', 'b.step', '${user}/${id}/b.step')`);
const joinTeam = (user: string) => db.query('insert into team (user_id) values ($1)', [user]);
const leaveTeam = (user: string) => db.query('delete from team where user_id = $1', [user]);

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

it('takes a design brief or an enquiry without a file, but not a part', async () => {
  const brief = '44444444-4444-4444-4444-444444444444';
  await as(ADA, `insert into requests (id, kind, note, brief) values ('${brief}', 'cad', 'A motor bracket', '{"use": "3D printing"}')`);
  expect(await as(ADA, `select kind, file_path, brief from requests where id = '${brief}'`))
    .toEqual([{ kind: 'cad', file_path: null, brief: { use: '3D printing' } }]);
  await as(ADA, `insert into requests (id, kind, note) values ('44444444-4444-4444-4444-444444444445', 'talk', '5,000 moulded caps')`);
  for (const kind of ['fix', 'make']) {
    await expect(as(ADA, `insert into requests (id, kind) values ('${crypto.randomUUID()}', '${kind}')`)).rejects.toThrow(/requests_file_check/);
  }
});

it('prices a fix at the fixed fee once one is set, and nothing else', async () => {
  const fix = '55555555-5555-5555-5555-555555555555';
  const part = '55555555-5555-5555-5555-555555555556';
  await db.query('update settings set fix_fee_ngn = 15000');
  try {
    await as(ADA, add(fix, `${ADA}/${fix}/a.step`));
    await addMake(ADA, part);
    expect(await as(ADA, `select kind, status, amount_ngn from requests where id in ('${fix}', '${part}') order by kind`)).toEqual([
      { kind: 'fix', status: 'priced', amount_ngn: 15000 },
      { kind: 'make', status: 'new', amount_ngn: null },
    ]);
    expect(await as('', 'select fix_fee_ngn from settings')).toEqual([{ fix_fee_ngn: 15000 }]);
    await expect(as(ADA, 'update settings set fix_fee_ngn = 1')).rejects.toThrow(/permission denied/);
  } finally {
    await db.query('update settings set fix_fee_ngn = null');
  }
});

it('keeps a history of every status, in order', async () => {
  const id = '66666666-6666-6666-6666-666666666666';
  await addMake(ADA, id);
  for (const status of ['priced', 'paid', 'making', 'making', 'done']) {
    await db.query("update requests set status = $1, amount_ngn = 9000 where id = $2", [status, id]);
  }
  expect((await as(ADA, `select status from request_events where request_id = '${id}' order by id`)).map((r) => (r as { status: string }).status))
    .toEqual(['new', 'priced', 'paid', 'making', 'done']);
  expect(await as(BEN, `select status from request_events where request_id = '${id}'`)).toEqual([]);
});

it('lets the team see, price and move along every request, and nobody else', async () => {
  const id = '77777777-7777-7777-7777-777777777777';
  await addMake(ADA, id);
  await expect(as(BEN, `select team_update('${id}', 'priced', 12000, 'Includes bending')`)).rejects.toThrow(/only the team/);
  expect(await as(BEN, 'select is_team() ok')).toEqual([{ ok: false }]);

  await joinTeam(BEN);
  try {
    expect(await as(BEN, 'select is_team() ok')).toEqual([{ ok: true }]);
    expect((await as(BEN, `select id from requests where id = '${id}'`)).length).toBe(1);
    await expect(as(BEN, `select team_update('${id}', 'priced', null, null)`)).rejects.toThrow(/needs an amount/);
    await as(BEN, `select team_update('${id}', 'priced', 12000, 'Includes bending')`);
    expect(await as(ADA, `select status, amount_ngn, team_note from requests where id = '${id}'`))
      .toEqual([{ status: 'priced', amount_ngn: 12000, team_note: 'Includes bending' }]);
    expect(await as(BEN, `select * from team_customer('${id}')`)).toEqual([{ email: 'ada@example.com', phone: null }]);
    expect(await as(BEN, `select name from storage.objects where name like '${ADA}/%'`)).not.toEqual([]);
    await as(BEN, `insert into storage.objects values ('parts', '${ADA}/${id}/delivered/b-fixed.step')`);
    await as(BEN, 'select team_set_fix_fee(20000)');
    expect(await as('', 'select fix_fee_ngn from settings')).toEqual([{ fix_fee_ngn: 20000 }]);
    await as(BEN, 'select team_set_fix_fee(0)');
    expect(await as('', 'select fix_fee_ngn from settings')).toEqual([{ fix_fee_ngn: null }]);
  } finally {
    await leaveTeam(BEN);
  }
  expect(await as(BEN, `select * from team_customer('${id}')`)).toEqual([]);
  await expect(as(ADA, 'select team_set_fix_fee(1)')).rejects.toThrow(/only the team/);
});

it('lets customers cancel only their own requests, and only before paying', async () => {
  const open = '88888888-8888-8888-8888-888888888888';
  const paid = '88888888-8888-8888-8888-888888888889';
  await addMake(ADA, open);
  await addMake(ADA, paid);
  await db.query("update requests set status = 'paid', amount_ngn = 1000 where id = $1", [paid]);
  expect(await as(BEN, `select cancel_request('${open}') ok`)).toEqual([{ ok: false }]);
  expect(await as(ADA, `select cancel_request('${paid}') ok`)).toEqual([{ ok: false }]);
  expect(await as(ADA, `select cancel_request('${open}') ok`)).toEqual([{ ok: true }]);
  expect(await as(ADA, `select id, status from requests where id in ('${open}', '${paid}') order by id`))
    .toEqual([{ id: open, status: 'cancelled' }, { id: paid, status: 'paid' }]);
});

it('marks who wrote each message, and keeps messages to the people on the request', async () => {
  const id = '99999999-9999-9999-9999-999999999999';
  await addMake(ADA, id);
  await as(ADA, `insert into messages (request_id, body) values ('${id}', 'Can it be 2 mm?')`);
  await expect(as(ADA, `insert into messages (request_id, body, from_team) values ('${id}', 'Fake', true)`)).rejects.toThrow(/permission denied/);
  await expect(as(CAT, `insert into messages (request_id, body) values ('${id}', 'Hello')`)).rejects.toThrow(/row-level security/);
  await joinTeam(BEN);
  try {
    await as(BEN, `insert into messages (request_id, body) values ('${id}', 'Yes, same price.')`);
  } finally {
    await leaveTeam(BEN);
  }
  expect(await as(ADA, `select author, from_team, body from messages where request_id = '${id}' order by id`)).toEqual([
    { author: ADA, from_team: false, body: 'Can it be 2 mm?' },
    { author: BEN, from_team: true, body: 'Yes, same price.' },
  ]);
  expect(await as(CAT, 'select id from messages')).toEqual([]);
  await expect(as(ADA, `insert into messages (request_id, body) values ('${id}', '   ')`)).rejects.toThrow(/check constraint/);
});

it("keeps each customer's profile to themselves and the team", async () => {
  await as(ADA, "insert into profiles (full_name, phone) values ('Ada Obi', '0800')");
  await as(ADA, "update profiles set address = '1 Marina, Lagos'");
  expect(await as(ADA, 'select id, full_name, address from profiles')).toEqual([{ id: ADA, full_name: 'Ada Obi', address: '1 Marina, Lagos' }]);
  expect(await as(BEN, 'select id from profiles')).toEqual([]);
  await expect(as(BEN, `insert into profiles (id, full_name) values ('${ADA}', 'Not Ada')`)).rejects.toThrow(/permission denied/);
  await as(BEN, "update profiles set full_name = 'Not Ada'");
  expect(await as(ADA, 'select full_name from profiles')).toEqual([{ full_name: 'Ada Obi' }]);
  await joinTeam(BEN);
  try {
    expect(await as(BEN, 'select full_name from profiles')).toEqual([{ full_name: 'Ada Obi' }]);
  } finally {
    await leaveTeam(BEN);
  }
});

it('keeps makers\' prices to the team', async () => {
  const id = 'aaaaaaaa-0000-0000-0000-000000000001';
  await addMake(ADA, id);
  await joinTeam(BEN);
  let maker = '';
  try {
    maker = ((await as(BEN, "insert into makers (code, name) values ('LAG-01', 'Sample') returning id")) as { id: string }[])[0]!.id;
    await as(BEN, `insert into quotes (request_id, maker_id, asked_at) values ('${id}', '${maker}', now())`);
    await as(BEN, `insert into quotes (request_id, maker_id, price_ngn, days) values ('${id}', '${maker}', 30000, 4)
      on conflict (request_id, maker_id) do update set price_ngn = excluded.price_ngn, days = excluded.days`);
    await as(BEN, `insert into jobs (request_id, maker_id, maker_cost_ngn, maker_days) values ('${id}', '${maker}', 30000, 4)`);
    expect(await as(BEN, 'select price_ngn, days from quotes')).toEqual([{ price_ngn: 30000, days: 4 }]);
  } finally {
    await leaveTeam(BEN);
  }
  for (const user of [ADA, BEN]) {
    expect(await as(user, 'select * from quotes')).toEqual([]);
    await expect(as(user, `insert into quotes (request_id, maker_id) values ('${id}', '${maker}')`)).rejects.toThrow(/row-level security/);
  }
  await expect(as('', 'select * from quotes')).rejects.toThrow(/permission denied/);
});

it('queues one alert for each thing the team should know, and hands each out once', async () => {
  const id = 'aaaaaaaa-0000-0000-0000-000000000002';
  const waiting = async () => (await db.query<{ kind: string }>('select kind from alerts where request_id = $1 order by created_at', [id])).rows.map((r) => r.kind);
  const say = (user: string, body: string) => as(user, `insert into messages (request_id, body) values ('${id}', '${body}')`);

  // Alerts can't be delivered here (there's no pg_net), and that must not stop the request.
  await addMake(ADA, id);
  expect(await waiting()).toEqual(['request']);
  await say(ADA, 'Hello');
  await say(ADA, 'Are you there?');
  expect(await waiting()).toEqual(['request', 'message']);
  await joinTeam(BEN);
  try {
    await say(BEN, 'Yes');
    await as(BEN, `select team_update('${id}', 'priced', 5000, null)`);
    expect(await waiting()).toEqual(['request', 'message']);
  } finally {
    await leaveTeam(BEN);
  }
  await say(ADA, 'Thanks, one more thing');
  await db.query("insert into payments (reference, request_id, amount_ngn) values ('alert-1', $1, 5000)", [id]);
  await db.query("select record_payment('alert-1', 500000, 'NGN')");
  expect(await waiting()).toEqual(['request', 'message', 'message', 'paid']);

  await db.query('update alerts set sent_at = now() where request_id <> $1', [id]);
  const claim = async () => (await db.query<{ id: string; kind: string; message: string | null }>('select * from claim_alerts()')).rows;
  const first = await claim();
  expect(first.map((a) => a.kind).sort()).toEqual(['message', 'message', 'paid', 'request']);
  expect(first.find((a) => a.kind === 'message')!.message).toBe('Thanks, one more thing');
  expect(await claim()).toEqual([]);

  // One that didn't go out is tried again; one that did isn't.
  for (const a of first.slice(1)) await db.query('select alert_sent($1)', [a.id]);
  await db.query("update alerts set claimed_at = now() - interval '6 minutes'");
  expect((await claim()).map((a) => a.id)).toEqual([first[0]!.id]);

  for (const user of [ADA, '']) {
    await expect(as(user, 'select * from alerts')).rejects.toThrow(/permission denied/);
    await expect(as(user, 'select * from claim_alerts()')).rejects.toThrow(/permission denied/);
  }
});
