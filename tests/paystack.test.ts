import { createHmac } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { handle, type Services } from '../supabase/functions/paystack/handler';

const secret = 'sk_test_example';
let services: Services;
let paystack: ReturnType<typeof vi.fn>;

beforeEach(() => {
  paystack = vi.fn(async () => Response.json({ data: { authorization_url: 'https://checkout.paystack.com/abc' } }));
  services = {
    secret,
    fetch: paystack as unknown as typeof fetch,
    customer: async (t) => (t === 'ada' ? { email: 'ada@example.com' } : null),
    request: async (_, id) => ({ priced: { status: 'priced', amount_ngn: 45000 }, new: { status: 'new', amount_ngn: null } })[id] ?? null,
    savePayment: vi.fn(async () => {}),
    recordPayment: vi.fn(async () => true),
  };
});
const call = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer ada' }) =>
  handle(new Request('https://x/paystack', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), services);

it('opens a checkout for the price in the database, in kobo', async () => {
  const response = await call({ request: 'priced', amount_ngn: 1 }, { authorization: 'Bearer ada', origin: 'https://site.test' });
  expect(await response.json()).toEqual({ url: 'https://checkout.paystack.com/abc' });
  const sent = JSON.parse(paystack.mock.calls[0]![1].body);
  expect(sent).toMatchObject({ amount: 4500000, currency: 'NGN', email: 'ada@example.com', callback_url: 'https://site.test/account' });
  expect(services.savePayment).toHaveBeenCalledWith(sent.reference, 'priced', 45000);
});

it.each(['new', 'someone-elses'])('refuses when nothing is due: %s', async (request) => {
  expect((await call({ request })).status).toBe(409);
  expect(paystack).not.toHaveBeenCalled();
});

it('needs a signed-in customer', async () => {
  expect((await call({ request: 'priced' }, {})).status).toBe(401);
  expect((await call({ request: 'priced' }, { authorization: 'Bearer nope' })).status).toBe(401);
});

it('says so when Paystack is not set up', async () => {
  services.secret = '';
  expect((await call({ request: 'priced' })).status).toBe(503);
});

it('confirms a payment only when Paystack says it went through', async () => {
  const data = { status: 'success', reference: 'r1', amount: 4500000, currency: 'NGN' };
  paystack.mockResolvedValueOnce(Response.json({ data }));
  expect(await (await call({ reference: 'r1' })).json()).toEqual({ paid: true });
  expect(services.recordPayment).toHaveBeenCalledExactlyOnceWith('r1', 4500000, 'NGN');

  for (const change of [{ status: 'abandoned' }, { reference: 'other' }]) {
    paystack.mockResolvedValueOnce(Response.json({ data: { ...data, ...change } }));
    expect(await (await call({ reference: 'r1' })).json()).toEqual({ paid: false });
  }
  expect(services.recordPayment).toHaveBeenCalledTimes(1);
});

it('accepts events signed by Paystack and rejects forged ones', async () => {
  const event = JSON.stringify({ event: 'charge.success', data: { reference: 'r1', amount: 4500000, currency: 'NGN' } });
  const sign = (key: string) => createHmac('sha512', key).update(event).digest('hex');
  for (const bad of [sign('wrong'), 'zz', '']) {
    expect((await call(event, { 'x-paystack-signature': bad })).status).toBe(401);
  }
  expect(services.recordPayment).not.toHaveBeenCalled();
  expect((await call(event, { 'x-paystack-signature': sign(secret) })).status).toBe(200);
  expect(services.recordPayment).toHaveBeenCalledExactlyOnceWith('r1', 4500000, 'NGN');
});
