/**
 * P10: adds a strict script policy to every built HTML page. Runs after `ng build`
 * (Angular's own `autoCsp` cannot be combined with prerendering).
 *
 * Each page gets `<meta http-equiv="Content-Security-Policy">` allowing only
 * same-origin scripts, the exact inline scripts on that page (by SHA-256 hash),
 * and the third-party scripts the app loads (Google sign-in, Turnstile, Cloudflare
 * Web Analytics).
 * The other directives come from the `Content-Security-Policy` header in
 * firebase.json; browsers apply both policies.
 *
 * Changing HTML invalidates the service worker's file hashes, so `ngsw.json` is
 * regenerated at the end.
 *   npm run build   (ng build && tsx scripts/sitemap.mts && tsx scripts/csp.mts)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const browser = resolve(process.argv[2] ?? 'dist/doctors-portfolio/browser');
const THIRD_PARTY = [
  'https://apis.google.com',
  'https://challenges.cloudflare.com',
  // Cloudflare Web Analytics beacon (core/analytics, public pages only).
  'https://static.cloudflareinsights.com',
];
/** Script types the browser executes (JSON-LD and transfer state are data). */
const EXECUTABLE = new Set(['', 'text/javascript', 'application/javascript', 'module']);
const MARK = 'data-app-csp';

function htmlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [path] : [];
  });
}

export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase() ?? '';
    if (!EXECUTABLE.has(type)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
  }
  return [...hashes];
}

export function withCsp(html: string): string {
  const cleaned = html.replace(new RegExp(`<meta ${MARK}[^>]*>`), '');
  const policy = [
    `script-src 'self' ${[...inlineScriptHashes(cleaned), ...THIRD_PARTY].join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');
  const meta = `<meta ${MARK} http-equiv="Content-Security-Policy" content="${policy}">`;
  // Right after <meta charset>, before any script.
  return cleaned.replace(/(<meta charset="[^"]*"\s*\/?>)/i, `$1${meta}`);
}

const files = htmlFiles(browser);
let changed = 0;
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const out = withCsp(html);
  if (!out.includes(MARK)) throw new Error(`No <meta charset> to anchor the CSP in ${file}`);
  if (out !== html) {
    writeFileSync(file, out);
    changed++;
  }
}
console.log(`CSP added to ${changed} of ${files.length} pages.`);

if (existsSync(join(browser, 'ngsw.json'))) {
  execFileSync(
    resolve('node_modules/.bin/ngsw-config'),
    [relative(process.cwd(), browser), 'ngsw-config.json', '/'],
    {
      stdio: 'inherit',
    },
  );
  console.log('Service worker manifest (ngsw.json) regenerated.');
}
