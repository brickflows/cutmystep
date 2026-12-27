import { expect, it } from 'vitest';
import { problems, summarize } from '../src/lib/scan/summary';

it('groups findings by kind, without saying where they are', () => {
  const rules = ['small-hole', 'hole-near-bend', 'short-flange', 'units', 'odd-hole'];
  expect(summarize(rules.map((rule) => ({ rule })))).toEqual(['3 with holes', '1 with a bend', '1 with the file']);
});
it('puts rules it does not know under the file', () => {
  expect(summarize([{ rule: 'something-new' }])).toEqual(['1 with the file']);
});
it('counts problems', () => {
  expect([problems(1), problems(4)]).toEqual(['1 problem', '4 problems']);
});
