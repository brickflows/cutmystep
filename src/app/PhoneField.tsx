import { readPhone } from '../lib/contact';
import type { Reach } from '../lib/request';

/** What's wrong with the number, or nothing when we can call it. Nigerian numbers can be typed the local way. */
export function phoneProblem(phone: string | undefined): string {
  const typed = (phone ?? '').trim();
  if (readPhone(typed)) return '';
  return typed ? "That phone number doesn't look right. Type it like 0803 123 4567." : 'Add your phone number, so we can call you about delivery.';
}

interface Props {
  id: string;
  value: Partial<Reach>;
  onChange: (reach: Reach) => void;
  /** The label style of the form it sits in. */
  labelClass?: string;
}

/** The phone number on every form: we call about delivery, and send order updates on WhatsApp unless they untick it. */
export function PhoneField({ id, value, onChange, labelClass }: Props) {
  const phone = value.phone ?? '';
  const whatsapp = value.whatsapp !== false;
  return (
    <>
      <label class={labelClass} for={id}>Phone number <span>For delivery, and updates on your order</span></label>
      <input
        id={id} class="phone-input" type="tel" autoComplete="tel" inputMode="tel" maxLength={20} placeholder="0803 123 4567"
        value={phone} onInput={(e) => onChange({ phone: e.currentTarget.value, whatsapp })}
      />
      <label class="check">
        <input type="checkbox" checked={whatsapp} onChange={(e) => onChange({ phone, whatsapp: e.currentTarget.checked })} />
        <span>Send my updates on WhatsApp</span>
      </label>
    </>
  );
}
