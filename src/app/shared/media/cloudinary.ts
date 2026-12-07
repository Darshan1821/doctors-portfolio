/**
 * Resized, auto-format (AVIF/WebP) delivery for Cloudinary images (free tier, ADR-004).
 * Other URLs are returned unchanged.
 */
export function cloudinaryUrl(url: string | undefined, width: number): string | undefined {
  if (!url) return undefined;
  const marker = '/image/upload/';
  const at = url.indexOf(marker);
  if (!url.includes('res.cloudinary.com') || at < 0) return url;
  const head = url.slice(0, at + marker.length);
  const tail = url.slice(at + marker.length);
  return `${head}f_auto,q_auto,c_limit,w_${width}/${tail}`;
}

export function cloudinarySrcset(url: string | undefined, widths: number[]): string | undefined {
  if (!url?.includes('res.cloudinary.com')) return undefined;
  return widths.map((w) => `${cloudinaryUrl(url, w)} ${w}w`).join(', ');
}
