import { beforeEach, expect, it, vi } from 'vitest';
import { handle, write, type Alert, type Services } from '../supabase/functions/alerts/handler';

const alert: Alert = {
  id: 'a1', kind: 'request', request_id: 'r1', request_kind: 'make', file_name: 'bracket.step', note: '', quantity: 4, amount_ngn: null,
  spec: { process: 'Laser cutting', material: 'Mild steel', thickness: 3, when: 'Within a week' }, state: 'Lagos', message: null,
};
let services: Services;
let resend: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resend = vi.fn(async () => Response.json({ id: 'e1' }));
  services = {
    key: 're_example', from: 'Us <no-reply@site.test>', to: 'team@site.test', site: 'https://site.test',
    fetch: resend as unknown as typeof fetch, claim: vi.fn(async () => [alert]), sent: vi.fn(async () => {}),
  };
});
const call = (body = '{}') => handle(new Request('https://x/alerts', { method: 'POST', body }), services);

it('emails the team what the request is, with a link to it', async () => {
  expect(await (await call()).json()).toEqual({ sent: 1 });
  const [url, init] = resend.mock.calls[0]!;
  expect(url).toBe('https://api.resend.com/emails');
  expect(init.headers['idempotency-key']).toBe('a1');
  const sent = JSON.parse(init.body);
  expect(sent).toMatchObject({ to: ['team@site.test'], subject: 'New part: bracket.step' });
  expect(sent.text).toBe('4 pieces\nLaser cutting, 3 mm Mild steel\nNeeded: Within a week\nDeliver to: Lagos\n\nOpen and price it: https://site.test/app/order?id=r1');
  expect(services.sent).toHaveBeenCalledWith('a1');
});

it('only ever writes to the team, whatever the call says', async () => {
  await call(JSON.stringify({ to: 'someone@else.test', subject: 'Spam' }));
  expect(JSON.parse(resend.mock.calls[0]![1].body)).toMatchObject({ to: ['team@site.test'], subject: 'New part: bracket.step' });
});

it('leaves an alert waiting when Resend refuses it, and still sends the rest', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  services.claim = async () => [alert, { ...alert, id: 'a2' }];
  resend.mockResolvedValueOnce(new Response('no', { status: 422 }));
  expect(await (await call()).json()).toEqual({ sent: 1 });
  expect(services.sent).toHaveBeenCalledTimes(1);
  expect(services.sent).toHaveBeenCalledWith('a2');
});

it('takes nothing from the queue until the key is there', async () => {
  services.key = '';
  expect((await call()).status).toBe(503);
  expect(services.claim).not.toHaveBeenCalled();
});

it("shows a customer's words as text, never as HTML, and keeps the subject on one line", async () => {
  services.claim = async () => [{ ...alert, kind: 'message', file_name: null, note: 'Gate\nhinge', message: '<img src=x> & more' }];
  await call();
  const sent = JSON.parse(resend.mock.calls[0]![1].body);
  expect(sent.subject).toBe('Message about Gate hinge');
  expect(sent.html).toContain('&#60;img src=x&#62; &#38; more');
  expect(sent.html).not.toContain('<img');
});

it('says how much was paid', () => {
  expect(write({ ...alert, kind: 'paid', amount_ngn: 38500 })).toMatchObject({ subject: 'Paid: bracket.step', lines: ['The customer paid ₦38,500.', 'Send the job to the maker to start.'] });
  expect(write({ ...alert, kind: 'paid', request_kind: 'cad', amount_ngn: 5000 }).lines).toEqual(['The customer paid ₦5,000.', 'You can start on it.']);
});
