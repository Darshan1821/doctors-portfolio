import { describe, expect, it } from 'vitest';
import {
  QUESTIONS,
  decodePrakriti,
  encodePrakriti,
  prakritiLabel,
  scorePrakriti,
} from './prakriti';

describe('prakriti', () => {
  it('every question has one option per dosha and a unique id', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) expect(q.options).toHaveLength(3);
  });

  it('scores to 100% with one or two leading doshas', () => {
    const allPitta = scorePrakriti(QUESTIONS.map(() => 1));
    expect(allPitta).toEqual({ vata: 0, pitta: 100, kapha: 0, dominant: ['pitta'] });

    const r = scorePrakriti([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
    expect(r.vata + r.pitta + r.kapha).toBe(100);
    expect(prakritiLabel(r)).toMatch(/^(Vata|Pitta)-(Vata|Pitta)$/);

    const thirds = scorePrakriti([0, 1, 2]);
    expect(thirds.vata + thirds.pitta + thirds.kapha).toBe(100);
  });

  it('round-trips through a link and rejects junk', () => {
    const r = scorePrakriti([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(decodePrakriti(encodePrakriti(r))).toEqual(r);
    expect(decodePrakriti('v50p50k50')).toBeNull();
    expect(decodePrakriti('<script>')).toBeNull();
    expect(decodePrakriti(null)).toBeNull();
  });
});
