import { Testimonial } from '../../../data/models';
import { isLong, orderTestimonials, ratingSummary } from './testimonials';

const t = (id: string, ratings: number, chars: number): Testimonial => ({
  id,
  ratings,
  details: 'x'.repeat(chars),
  displayName: id,
  published: true,
});

describe('testimonials', () => {
  it('summarises ratings', () => {
    expect(ratingSummary([t('a', 5, 10), t('b', 4, 10)])).toEqual({
      average: 4.5,
      label: '4.5',
      count: 2,
    });
    expect(ratingSummary([t('a', 5, 10)])?.label).toBe('5.0');
    expect(ratingSummary([])).toBeNull();
  });

  it('orders by rating, then readable length, then id', () => {
    const order = orderTestimonials([
      t('long', 5, 900),
      t('ideal', 5, 300),
      t('low', 4, 300),
      t('short', 5, 60),
    ]);
    expect(order.map((x) => x.id)).toEqual(['ideal', 'short', 'long', 'low']);
  });

  it('flags long reviews for clamping', () => {
    expect(isLong(t('a', 5, 261))).toBe(true);
    expect(isLong(t('a', 5, 200))).toBe(false);
  });
});
