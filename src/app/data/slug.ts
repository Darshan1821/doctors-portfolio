/** URL slug from a display name: "Panchakarma & Detox" → "panchakarma-detox". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Stored slug when the admin set one, otherwise derived from the name. */
export const slugOf = (item: { slug?: string; name: string }): string =>
  item.slug?.trim() || slugify(item.name);
