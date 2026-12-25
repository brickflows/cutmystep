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
