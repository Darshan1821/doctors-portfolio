import { excerpt } from './structured-data';
import { SITE_DEFAULTS, resolveSettings, telUrl, whatsappUrl } from '../../../data/site-content';

describe('site content', () => {
  it('falls back to defaults and keeps saved values', () => {
    expect(resolveSettings(undefined).phone).toBe(SITE_DEFAULTS.phone);
    const s = resolveSettings({ whatsapp: '+91 90000 00000', socials: { youtube: 'y' } });
    expect(s.whatsapp).toBe('919000000000');
    expect(s.socials.instagram).toBe(SITE_DEFAULTS.socials.instagram);
    expect(s.socials.youtube).toBe('y');
  });

  it('builds contact links', () => {
    expect(telUrl('+91 99746 67545')).toBe('tel:+919974667545');
    expect(whatsappUrl('91999', 'Hi there')).toBe('https://wa.me/91999?text=Hi%20there');
  });

  it('excerpt strips tags and cuts on a word boundary', () => {
    expect(excerpt('<p>Hello <b>world</b></p>')).toBe('Hello world');
    const long = 'word '.repeat(60);
    const out = excerpt(long, 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith('…')).toBe(true);
  });
});
