import { Timestamp } from 'firebase/firestore/lite';
import { fromFirestore } from './firestore-helpers';

describe('fromFirestore', () => {
  it('converts nested Timestamps to Dates', () => {
    const at = new Date('2026-12-06T10:00:00Z');
    const result = fromFirestore<{ a: Date; list: { b: Date }[]; n: number }>({
      a: Timestamp.fromDate(at),
      list: [{ b: Timestamp.fromDate(at) }],
      n: 3,
    });
    expect(result.a).toEqual(at);
    expect(result.list[0].b).toEqual(at);
    expect(result.n).toBe(3);
  });
});
