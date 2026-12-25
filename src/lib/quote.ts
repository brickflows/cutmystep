export interface QuoteRequest {
  name: string;
  job: string;
  description: string;
  quantity: string;
  canSend: string;
  neededBy: string;
  area: string;
}

export type Channel = 'whatsapp' | 'email';
export type Contact = Record<Channel, string>;

/** The message the customer sends us, built from whatever they have filled in. */
export function quoteMessage(q: QuoteRequest): string {
  const lines = ["Hello CutMySTEP, I'd like a quote.", ''];
  const add = (label: string, value: string) => {
    if (value.trim()) lines.push(`${label}: ${value.trim()}`);
  };
  add('Name', q.name);
  add('Job', q.job);
  add('Part', q.description);
  add('Quantity', q.quantity);
  add('Needed by', q.neededBy);
  add('Area', q.area);
  if (q.canSend) lines.push('', `I'll attach ${q.canSend} here.`);
  return lines.join('\n');
}

/** A link that opens the message in WhatsApp or email, or null if that contact isn't set up. */
export function quoteLink(channel: Channel, contact: Contact, message: string): string | null {
  const text = encodeURIComponent(message);
  if (channel === 'whatsapp') {
    return /^[1-9]\d{7,14}$/.test(contact.whatsapp) ? `https://wa.me/${contact.whatsapp}?text=${text}` : null;
  }
  // Mail apps expect CRLF line breaks in a mailto body.
  const body = encodeURIComponent(message.replace(/\n/g, '\r\n'));
  return /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(contact.email)
    ? `mailto:${contact.email}?subject=${encodeURIComponent('Quote request')}&body=${body}`
    : null;
}
