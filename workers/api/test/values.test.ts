import { describe, expect, it } from 'vitest';
import { SERVER_TIME, decodeFields, encodeFields, serverTimeFields } from '../src/firestore/values';

describe('Firestore value codec', () => {
  it('round-trips nested data', () => {
    const when = new Date('2026-12-07T10:00:00.000Z');
    const data = {
      s: 'नमस्ते',
      i: 3,
      d: 1.5,
      b: true,
      n: null,
      t: when,
      a: [1, 'x'],
      m: { k: 'v', deep: { z: false } },
    };
    expect(decodeFields(encodeFields(data))).toEqual(data);
  });

  it('encodes integers as strings and skips undefined + SERVER_TIME', () => {
    const fields = encodeFields({ i: 42, u: undefined, at: SERVER_TIME });
    expect(fields).toEqual({ i: { integerValue: '42' } });
    expect(serverTimeFields({ i: 1, at: SERVER_TIME })).toEqual(['at']);
  });
});
