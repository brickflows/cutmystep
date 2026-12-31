import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { handle } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default as string, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  try {
    return await handle(req, {
      key: Deno.env.get('RESEND_API_KEY') ?? '',
      from: 'Zip Fabrication <no-reply@zipfabrication.com>',
      to: 'micheal@zipfabrication.com',
      site: 'https://zipfabrication.com',
      fetch,
      async claim() {
        const { data, error } = await admin.rpc('claim_alerts');
        if (error) throw error;
        return data;
      },
      async sent(p_id) {
        const { error } = await admin.rpc('alert_sent', { p_id });
        if (error) throw error;
      },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'server' }, { status: 500 });
  }
});
