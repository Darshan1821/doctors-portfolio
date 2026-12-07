/**
 * Writes sitemap.xml from the prerendered routes (PRD HERO-10). Runs after `ng build`.
 *   npm run build            (ng build && tsx scripts/sitemap.mts)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SITE = 'https://dr-shreya-patel.web.app';
const dist = resolve('dist/doctors-portfolio');
/** Redirects and error pages are not content. */
const EXCLUDE = new Set(['/home', '/feedback', '/not-found', '/treatment']);

const { routes } = JSON.parse(readFileSync(`${dist}/prerendered-routes.json`, 'utf8')) as {
  routes: Record<string, unknown>;
};

const priority = (path: string) =>
  path === '/' ? '1.0' : path.split('/').length === 2 ? '0.8' : '0.6';

/** Pages that ask not to be indexed (e.g. FAQ/blog with nothing published yet). */
const noindex = (p: string) => {
  const file = `${dist}/browser${p === '/' ? '' : p}/index.html`;
  return /<meta name="robots" content="noindex/.test(readFileSync(file, 'utf8'));
};

const urls = Object.keys(routes)
  .filter((p) => !EXCLUDE.has(p) && !noindex(p))
  .sort()
  .map(
    (p) =>
      `  <url><loc>${SITE}${p === '/' ? '/' : p}</loc><priority>${priority(p)}</priority></url>`,
  );

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
writeFileSync(`${dist}/browser/sitemap.xml`, xml);
console.log(`✔ sitemap.xml: ${urls.length} URLs`);
