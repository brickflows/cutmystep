import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = (name: string) => JSON.parse(Deno.env.get(name)!).default as string;
const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(url, key('SUPABASE_SECRET_KEYS'), { auth });
/** Acts as the customer, so the database rules decide what they can see. */
const as = (token: string) =>
  createClient(url, key('SUPABASE_PUBLISHABLE_KEYS'), { auth, global: { headers: { Authorization: `Bearer ${token}` } } });

Deno.serve(async (req) => {
  try {
    return await handle(req, {
      secret: Deno.env.get('PAYSTACK_SECRET_KEY') ?? '',
      webhookSecret: Deno.env.get('PAYSTACK_WEBHOOK_SECRET') ?? '',
      fetch,
      async customer(token) {
        const { data } = await admin.auth.getUser(token);
        return data.user;
      },
      async request(token, id) {
        const { data } = await as(token).from('requests').select('status, amount_ngn').eq('id', id).maybeSingle();
        return data;
      },
      async savePayment(reference, request_id, amount_ngn) {
        const { error } = await admin.from('payments').insert({ reference, request_id, amount_ngn });
        if (error) throw error;
      },
      async recordPayment(p_reference, p_kobo, p_currency) {
        const { data, error } = await admin.rpc('record_payment', { p_reference, p_kobo, p_currency });
        if (error) throw error;
        return data === true;
      },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'server' }, { status: 500, headers: { 'access-control-allow-origin': '*' } });
  }
});
