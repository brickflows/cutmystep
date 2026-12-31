import { expect, it } from 'vitest';
import { readContact, showPhone } from '../src/lib/contact';
import { safeName } from '../src/lib/request';

it.each([
  ['0803 123 4567', { phone: '+2348031234567' }],
  ['+234 803 123 4567', { phone: '+2348031234567' }],
  ['2348031234567', { phone: '+2348031234567' }],
  ['+44 7700 900123', { phone: '+447700900123' }],
  [' Ada@Example.com ', { email: 'ada@example.com' }],
  ['ada@example', null],
  ['0803', null],
  ['', null],
])('reads %j as a contact', (text, expected) => {
  expect(readContact(text)).toEqual(expected);
});

it.each([
  ['bracket.step', 'bracket.step'],
  ['Support ébauche (v2)/../x.STEP', 'Support-e-bauche-v2-x.STEP'],
  ['图纸.dxf', 'part.dxf'],
  ['noextension', 'noextension'],
])('stores %j under a safe name', (name, expected) => {
  expect(safeName(name)).toBe(expected);
});

it('spaces out Nigerian numbers and leaves others alone', () => {
  expect(showPhone('+2347040684933')).toBe('+234 704 068 4933');
  expect(showPhone('2347025580005')).toBe('+234 702 558 0005');
  expect(showPhone('+442079460000')).toBe('+442079460000');
});
