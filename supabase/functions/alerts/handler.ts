/**
 * Emails the team about new requests, payments and customers' messages. The database queues each alert and calls
 * this. The call carries nothing and we trust nothing in it: we only send what is waiting in the queue, to our own
 * address, so it does no harm if someone else calls it.
 */
export interface Alert {
  id: string;
  kind: 'request' | 'paid' | 'message';
  request_id: string;
  request_kind: string;
  file_name: string | null;
  note: string;
  quantity: number;
  amount_ngn: number | null;
  spec: { process?: string; material?: string; thickness?: number | null; when?: string } | null;
  state: string | null;
  message: string | null;
}
export interface Services {
  /** Resend API key, for sending only. Empty until it is added in Supabase. */
  key: string;
  from: string;
  to: string;
  site: string;
  fetch: typeof fetch;
  /** Takes the alerts that are waiting, so nobody else sends them. */
  claim(): Promise<Alert[]>;
  sent(id: string): Promise<void>;
}

const KIND: Record<string, string> = { make: 'part', fix: 'CAD fix', cad: 'design brief', talk: 'enquiry' };
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** The email for one alert: a subject, and a few plain lines. */
export function write(a: Alert): { subject: string; lines: string[]; button: string } {
  const what = KIND[a.request_kind] ?? 'request';
  const name = oneLine(a.file_name || a.note, 60) || what;
  if (a.kind === 'paid') {
    return { subject: `Paid: ${name}`, lines: [a.amount_ngn ? `The customer paid ${naira(a.amount_ngn)}.` : 'The customer paid.', a.request_kind === 'make' ? 'Send the job to the maker to start.' : 'You can start on it.'], button: 'Open the order' };
  }
  if (a.kind === 'message') {
    return { subject: `Message about ${name}`, lines: [(a.message ?? '').trim().slice(0, 500)], button: 'Reply on the order' };
  }
  const s = a.spec;
  return {
    subject: `New ${what}: ${name}`,
    lines: [
      a.request_kind === 'make' || a.request_kind === 'talk' ? `${a.quantity} ${a.quantity === 1 ? 'piece' : 'pieces'}` : '',
      [s?.process, [s?.thickness && `${s.thickness} mm`, s?.material].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      s?.when ? `Needed: ${s.when}` : '',
      a.state ? `Deliver to: ${a.state}` : '',
      a.file_name && a.note ? `Note: ${a.note.trim().slice(0, 500)}` : a.note.trim().slice(0, 500),
    ].filter(Boolean),
    button: 'Open and price it',
  };
}

export async function handle(req: Request, services: Services): Promise<Response> {
  if (req.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 });
  // Nothing is claimed yet, so whatever is waiting goes out once the key is there.
  if (!services.key) return Response.json({ error: 'not-ready' }, { status: 503 });

  let sent = 0;
  for (const alert of await services.claim()) {
    const { subject, lines, button } = write(alert);
    const link = `${services.site}/app/order?id=${alert.request_id}`;
    const response = await services.fetch('https://api.resend.com/emails', {
      method: 'POST',
      // The same alert is never delivered twice, even if we try it again.
      headers: { authorization: `Bearer ${services.key}`, 'content-type': 'application/json', 'idempotency-key': alert.id },
      body: JSON.stringify({
        from: services.from,
        to: [services.to],
        subject,
        text: [...lines, '', `${button}: ${link}`].join('\n'),
        html: `<div style="font-family: Inter, Arial, sans-serif; color: #0b1e2d; font-size: 16px; line-height: 1.5">${
          lines.map((l) => `<p style="margin: 0 0 8px">${escape(l).replace(/\n/g, '<br>')}</p>`).join('')
        }<p style="margin: 20px 0 0"><a href="${link}">${button}</a></p></div>`,
      }),
    });
    if (response.ok) {
      await services.sent(alert.id);
      sent++;
    } else console.error('Resend refused an alert:', response.status, (await response.text()).slice(0, 300));
  }
  return Response.json({ sent });
}
