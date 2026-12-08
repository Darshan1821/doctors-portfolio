import { describe, expect, it } from 'vitest';
import { BEACON_SRC, addBeacon, isPublicPath } from './web-analytics';

describe('web analytics', () => {
  it('treats the signed-in areas as private', () => {
    for (const p of ['/patient', '/patient/records/rx/1', '/doctor/today', '/admin'])
      expect(isPublicPath(p)).toBe(false);
    for (const p of ['/', '/treatments/amlapitta', '/doctors/shreya-patel', '/administration'])
      expect(isPublicPath(p)).toBe(true);
  });

  it('adds the beacon once, without SPA tracking, and only with a token', () => {
    const doc = document.implementation.createHTMLDocument('t');
    expect(addBeacon(doc, '', '/clinics')).toBe(false);
    expect(addBeacon(doc, 'abc123', '/clinics')).toBe(true);
    expect(addBeacon(doc, 'abc123', '/clinics')).toBe(false);
    const scripts = doc.querySelectorAll(`script[src="${BEACON_SRC}"]`);
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0].getAttribute('data-cf-beacon')!)).toEqual({
      token: 'abc123',
      spa: false,
    });
  });

  it('stays off on private pages', () => {
    const doc = document.implementation.createHTMLDocument('t');
    expect(addBeacon(doc, 'abc123', '/patient/appointments')).toBe(false);
  });
});
