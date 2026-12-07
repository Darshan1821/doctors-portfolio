import { Testimonial } from '../../../data/models';

/** Reviews longer than this get a clamp + "Read more" (≈ 5 lines in a card). */
export const CLAMP_CHARS = 260;

/** A review this long reads well in full on a card; used to pick featured reviews. */
const IDEAL_CHARS = 320;

export interface RatingSummary {
  average: number;
  /** One decimal, e.g. "5.0", "4.7". */
  label: string;
  count: number;
}

/** Average rating (1 decimal) and count; `null` when there are no ratings. */
export function ratingSummary(list: Testimonial[]): RatingSummary | null {
  const rated = list.filter((t) => t.ratings >= 1 && t.ratings <= 5);
  if (!rated.length) return null;
  const avg = rated.reduce((sum, t) => sum + t.ratings, 0) / rated.length;
  const average = Math.round(avg * 10) / 10;
  return { average, label: average.toFixed(1), count: rated.length };
}

/**
 * Display order: highest rating first, then reviews closest to an easy-to-read
 * length (detailed, but not a wall of text), then by id for stable prerendering.
 */
export function orderTestimonials(list: Testimonial[]): Testimonial[] {
  const distance = (t: Testimonial) => Math.abs(t.details.trim().length - IDEAL_CHARS);
  return [...list].sort(
    (a, b) => b.ratings - a.ratings || distance(a) - distance(b) || a.id.localeCompare(b.id),
  );
}

export const isLong = (t: Testimonial) => t.details.trim().length > CLAMP_CHARS;
