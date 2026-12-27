import { describe, expect, it } from 'vitest';
import { HOW, INDUSTRIES } from '../src/data/industries';
import { SERVICE_FOR, SERVICES } from '../src/data/services';
import { PROCESSES } from '../src/lib/catalogue';

// Like the industry pages: one layout, so each page needs its own words to be worth finding on Google.
describe('service pages', () => {
  const unique = (values: string[]) => new Set(values).size === values.length;

  it('have their own address, title and description', () => {
    expect(unique(SERVICES.map((s) => s.slug))).toBe(true);
    expect(unique(SERVICES.map((s) => s.title))).toBe(true);
    expect(unique(SERVICES.map((s) => s.description))).toBe(true);
    expect(unique(SERVICES.map((s) => s.headline.join(' ')))).toBe(true);
    for (const s of SERVICES) expect(s.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("don't share a title or address with an industry page", () => {
    const titles = new Set(INDUSTRIES.map((i) => i.title));
    for (const s of SERVICES) expect(titles.has(s.title), s.slug).toBe(false);
  });

  it('keep titles and descriptions to a length Google shows in full', () => {
    for (const s of SERVICES) {
      expect(s.title.length, s.slug).toBeLessThanOrEqual(90);
      expect(s.description.length, s.slug).toBeGreaterThan(90);
      expect(s.description.length, s.slug).toBeLessThanOrEqual(180);
    }
  });

  it('are complete', () => {
    for (const s of SERVICES) {
      expect(s.uses.length, s.slug).toBeGreaterThanOrEqual(4);
      expect(s.tips.length, s.slug).toBe(3);
      expect(s.faq.length, s.slug).toBeGreaterThanOrEqual(3);
      // Materials come from the upload page's list, or are written in for processes that aren't on it.
      const process = PROCESSES.find((p) => p.name === s.process);
      if (s.process) expect(process, `${s.slug}: no process called ${s.process} in catalogue.ts`).toBeDefined();
      expect((process?.materials ?? s.materials ?? []).length, s.slug).toBeGreaterThan(0);
    }
  });

  it('link only to services that exist, and never to themselves', () => {
    const slugs = new Set(SERVICES.map((s) => s.slug));
    for (const s of SERVICES) {
      expect(s.related.length, s.slug).toBeGreaterThan(0);
      for (const r of s.related) {
        expect(slugs.has(r), `${s.slug} → ${r}`).toBe(true);
        expect(r).not.toBe(s.slug);
      }
    }
  });

  it('cover every way of making parts the industry pages tag', () => {
    for (const how of Object.keys(HOW)) expect(SERVICE_FOR[how as keyof typeof HOW], how).toBeDefined();
  });
});
