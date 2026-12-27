import { describe, expect, it } from 'vitest';
import { readPhone, whatsappLink } from '../src/lib/contact';
import { INDUSTRIES } from '../src/data/industries';

// Every industry page shares one layout, so what keeps them from being near-copies (which Google ignores) is
// that each has its own title, description and content. These checks catch a block copied and not changed.
describe('industry pages', () => {
  const unique = (values: string[]) => new Set(values).size === values.length;

  it('have their own address, title and description', () => {
    expect(unique(INDUSTRIES.map((i) => i.slug))).toBe(true);
    expect(unique(INDUSTRIES.map((i) => i.title))).toBe(true);
    expect(unique(INDUSTRIES.map((i) => i.description))).toBe(true);
    expect(unique(INDUSTRIES.map((i) => i.headline.join(' ')))).toBe(true);
    for (const i of INDUSTRIES) expect(i.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('keep titles and descriptions to a length Google shows in full', () => {
    for (const i of INDUSTRIES) {
      expect(i.title.length, i.slug).toBeLessThanOrEqual(90);
      expect(i.description.length, i.slug).toBeGreaterThan(90);
      expect(i.description.length, i.slug).toBeLessThanOrEqual(180);
    }
  });

  it('are complete', () => {
    for (const i of INDUSTRIES) {
      expect(i.parts.length, i.slug).toBeGreaterThanOrEqual(4);
      expect(i.bring.length, i.slug).toBe(3);
      expect(i.tips.length, i.slug).toBe(3);
      expect(i.faq.length, i.slug).toBeGreaterThanOrEqual(3);
      expect(i.materials.length, i.slug).toBeGreaterThan(0);
      for (const p of i.parts) expect(p.how.length, `${i.slug}: ${p.name}`).toBeGreaterThan(0);
    }
  });

  it('share few questions word for word', () => {
    const questions = INDUSTRIES.flatMap((i) => i.faq.map(([q]) => q));
    expect(new Set(questions).size).toBeGreaterThan(questions.length * 0.9);
  });

  it('link only to industries that exist, and never to themselves', () => {
    const slugs = new Set(INDUSTRIES.map((i) => i.slug));
    for (const i of INDUSTRIES) {
      expect(i.related.length, i.slug).toBeGreaterThan(0);
      for (const r of i.related) {
        expect(slugs.has(r), `${i.slug} → ${r}`).toBe(true);
        expect(r).not.toBe(i.slug);
      }
    }
  });

  it('every industry is linked from at least one other', () => {
    const linked = new Set(INDUSTRIES.flatMap((i) => i.related));
    for (const i of INDUSTRIES) expect(linked.has(i.slug), i.slug).toBe(true);
  });
});

describe('phone numbers', () => {
  it('read Nigerian numbers typed the local way', () => {
    expect(readPhone('0803 123 4567')).toBe('+2348031234567');
    expect(readPhone('08031234567')).toBe('+2348031234567');
    expect(readPhone('+234 803 123 4567')).toBe('+2348031234567');
    expect(readPhone('2348031234567')).toBe('+2348031234567');
    expect(readPhone('(0703) 123-4567')).toBe('+2347031234567');
  });

  it('take numbers from other countries in full form', () => {
    expect(readPhone('+44 20 7946 0958')).toBe('+442079460958');
  });

  it('refuse what is not a number', () => {
    expect(readPhone('')).toBeNull();
    expect(readPhone('0803 123')).toBeNull();
    expect(readPhone('someone@example.com')).toBeNull();
  });

  it('make WhatsApp links', () => {
    expect(whatsappLink('+2348031234567')).toBe('https://wa.me/2348031234567');
  });
});
