import { describe, expect, it } from 'vitest';
import { quoteLink, quoteMessage, type QuoteRequest } from '../src/lib/quote';

const full: QuoteRequest = {
  name: 'Ada',
  job: 'Sheet metal',
  description: 'Bracket & plate, 50% thicker',
  quantity: '4',
  canSend: 'a photo',
  neededBy: '',
  area: 'Yaba',
};

describe('quoteMessage', () => {
  it('includes what was filled in and leaves out what was not', () => {
    const text = quoteMessage(full);
    expect(text).toContain('Part: Bracket & plate, 50% thicker');
    expect(text).toContain("I'll attach a photo here.");
    expect(text).not.toContain('Needed by');
  });
  it('promises no attachment when there is none', () => {
    expect(quoteMessage({ ...full, canSend: '' })).not.toContain('attach');
  });
});

describe('quoteLink', () => {
  const none = { whatsapp: '', email: '' };
  it('returns null while contact details are placeholders', () => {
    expect(quoteLink('whatsapp', none, 'hi')).toBeNull();
    expect(quoteLink('email', none, 'hi')).toBeNull();
  });
  it('rejects a local number, which wa.me cannot open', () => {
    expect(quoteLink('whatsapp', { ...none, whatsapp: '08000000000' }, 'hi')).toBeNull();
  });
  it('carries the message through intact', () => {
    const message = quoteMessage(full);
    const wa = new URL(quoteLink('whatsapp', { ...none, whatsapp: '2348000000000' }, message)!);
    expect(wa.pathname).toBe('/2348000000000');
    expect(wa.searchParams.get('text')).toBe(message);
    const mail = new URL(quoteLink('email', { ...none, email: 'hello@example.com' }, message)!);
    expect(mail.searchParams.get('body')).toBe(message.replace(/\n/g, '\r\n'));
  });
});
