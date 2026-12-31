export type Contact = { email: string } | { phone: string };

/** Reads an email address or phone number. Nigerian numbers can be typed the local way. */
export function readContact(text: string): Contact | null {
  const value = text.trim();
  if (value.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? { email: value.toLowerCase() } : null;
  const digits = value.replace(/[\s().-]/g, '');
  if (/^0[789]\d{9}$/.test(digits)) return { phone: `+234${digits.slice(1)}` };
  if (/^(\+|00)?234[789]\d{9}$/.test(digits)) return { phone: `+${digits.replace(/^(\+|00)/, '')}` };
  return /^\+[1-9]\d{7,14}$/.test(digits) ? { phone: digits } : null;
}

/** A phone number in full international form (+234…), or null when it isn't one. */
export function readPhone(text: string): string | null {
  const contact = readContact(text);
  return contact && 'phone' in contact ? contact.phone : null;
}

/** A wa.me link: digits only, country code first. With text, WhatsApp opens with that message typed in, ready to send. */
export const whatsappLink = (phone: string, text?: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

/** A Nigerian number spaced out for reading: "+234 704 068 4933". */
export const showPhone = (phone: string) => phone.replace(/^\+?(234)(\d{3})(\d{3})(\d{4})$/, '+$1 $2 $3 $4');
