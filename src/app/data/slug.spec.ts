import { slugOf, slugify } from './slug';

describe('slugify', () => {
  it('lower-cases and hyphenates', () => {
    expect(slugify('Panchakarma & Detox')).toBe('panchakarma-and-detox');
    expect(slugify('  Liver  Health! ')).toBe('liver-health');
    expect(slugify('Śirodhārā')).toBe('sirodhara');
  });

  it('prefers a stored slug', () => {
    expect(slugOf({ name: 'Abc', slug: 'custom' })).toBe('custom');
    expect(slugOf({ name: 'Abc Def', slug: ' ' })).toBe('abc-def');
  });
});
