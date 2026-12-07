import { cloudinarySrcset, cloudinaryUrl } from './cloudinary';

const src = 'https://res.cloudinary.com/demo/image/upload/v1/treatments/a';

describe('cloudinaryUrl', () => {
  it('adds format, quality and width transforms', () => {
    expect(cloudinaryUrl(src, 480)).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_480/v1/treatments/a',
    );
  });

  it('leaves other hosts alone', () => {
    expect(cloudinaryUrl('https://example.com/a.png', 480)).toBe('https://example.com/a.png');
    expect(cloudinarySrcset('https://example.com/a.png', [480])).toBeUndefined();
    expect(cloudinaryUrl(undefined, 480)).toBeUndefined();
  });
});
