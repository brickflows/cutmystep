/**
 * Takes payments with Paystack. Three things call it:
 * - the "Pay" button, with { request }, to open a checkout
 * - the account page after checkout, with { reference }, to confirm the payment
 * - Paystack itself, with a signed event, in case the customer never comes back to the site
 *
 * The amount always comes from the database, never from the browser.
 */
export interface Services {
  /** Paystack secret key. Empty until it is added in Supabase. */
  secret: string;
  fetch: typeof fetch;
  /** The signed-in customer, or null. */
  customer(token: string): Promise<{ email?: string } | null>;
  /** One of this customer's own requests, or null. */
  request(token: string, id: string): Promise<{ status: string; amount_ngn: number | null } | null>;
  savePayment(reference: string, request: string, amount: number): Promise<void>;
  /** Marks the payment received. False if it is unknown, or not the full amount in naira. */
  recordPayment(reference: string, kobo: number, currency: string): Promise<boolean>;
}

const PAYSTACK = 'https://api.paystack.co/transaction';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
};
const reply = (body: object, status = 200) => Response.json(body, { status, headers: CORS });

/** Checks that an event really came from Paystack: it signs the body with our secret key. */
async function isSigned(body: string, signature: string, secret: string): Promise<boolean> {
  if (!/^[0-9a-f]{128}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes, text.encode(body));
}

export async function handle(req: Request, services: Services): Promise<Response> {
  const { secret } = services;
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!secret) return reply({ error: 'not-ready' }, 503);
  const text = await req.text();

  const signature = req.headers.get('x-paystack-signature');
  if (signature !== null) {
    if (!(await isSigned(text, signature, secret))) return reply({ error: 'signature' }, 401);
    const { event, data } = JSON.parse(text);
    if (event === 'charge.success') await services.recordPayment(data.reference, data.amount, data.currency);
    // Always accept a genuine event, or Paystack keeps sending it.
    return reply({ ok: true });
  }

  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
  const customer = token ? await services.customer(token) : null;
  if (!customer) return reply({ error: 'sign-in' }, 401);

  let body: { request?: unknown; reference?: unknown };
  try {
    body = JSON.parse(text) ?? {};
  } catch {
    return reply({ error: 'body' }, 400);
  }
  const headers = { authorization: `Bearer ${secret}`, 'content-type': 'application/json' };

  if (typeof body.reference === 'string') {
    const response = await services.fetch(`${PAYSTACK}/verify/${encodeURIComponent(body.reference)}`, { headers });
    const { data } = await response.json();
    const paid =
      response.ok && data?.status === 'success' && data.reference === body.reference &&
      (await services.recordPayment(data.reference, data.amount, data.currency));
    return reply({ paid });
  }

  if (typeof body.request !== 'string') return reply({ error: 'body' }, 400);
  const request = await services.request(token, body.request);
  if (request?.status !== 'priced' || !request.amount_ngn) return reply({ error: 'nothing-due' }, 409);
  if (!customer.email) return reply({ error: 'email' }, 409);

  const reference = `cms-${crypto.randomUUID()}`;
  await services.savePayment(reference, body.request, request.amount_ngn);
  const origin = req.headers.get('origin');
  const response = await services.fetch(`${PAYSTACK}/initialize`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      reference,
      email: customer.email,
      amount: request.amount_ngn * 100, // Paystack counts in kobo.
      currency: 'NGN',
      ...(origin && { callback_url: `${origin}/account` }),
      metadata: { request: body.request },
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.data?.authorization_url) {
    console.error('Paystack refused the checkout:', response.status, result.message);
    return reply({ error: 'paystack' }, 502);
  }
  return reply({ url: result.data.authorization_url });
}
