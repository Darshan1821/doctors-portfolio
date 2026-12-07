/**
 * Converts source images to responsive AVIF + WebP (PRD §5: no image > 300 kB).
 *
 *   npm run images -- --src ../shreya-portfolio/src/assets
 *
 * Reads from --src (never modifies it) and writes to public/images/<name>-<width>.<ext>
 * plus public/images/manifest.json (intrinsic sizes for NgOptimizedImage).
 */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const { values } = parseArgs({
  options: {
    src: { type: 'string', default: 'images-src' },
    out: { type: 'string', default: 'public/images' },
  },
});

const WIDTHS = [480, 960, 1600];
const srcDir = resolve(values.src!);
const outDir = resolve(values.out!);
await mkdir(outDir, { recursive: true });

const files = (await readdir(srcDir)).filter((f) => /\.(png|jpe?g)$/i.test(f));
const manifest: Record<string, { width: number; height: number; widths: number[] }> = {};
let before = 0;
let after = 0;

for (const file of files) {
  const input = join(srcDir, file);
  const name = basename(file, extname(file));
  const image = sharp(input);
  const meta = await image.metadata();
  before += (await sharp(input).toBuffer()).length;
  const original = meta.width ?? WIDTHS[0];
  const largest = WIDTHS[WIDTHS.length - 1];
  // Standard widths below the original, plus the original itself (capped).
  const widths = [...new Set([...WIDTHS.filter((w) => w < original), Math.min(original, largest)])];
  for (const width of widths) {
    const resized = sharp(input).resize({ width, withoutEnlargement: true });
    const avif = await resized.clone().avif({ quality: 50, effort: 6 }).toBuffer();
    const webp = await resized.clone().webp({ quality: 72 }).toBuffer();
    await writeFile(join(outDir, `${name}-${width}.avif`), avif);
    await writeFile(join(outDir, `${name}-${width}.webp`), webp);
    after += webp.length;
  }
  manifest[name] = { width: meta.width ?? 0, height: meta.height ?? 0, widths };
  console.log(`✔ ${file} → ${widths.join(', ')}px`);
  if (name === 'logo') await writeLogoMark(input);
}

/** The logo PNG has wide transparent margins; `logo-mark` is the lotus trimmed tight (+4% air). */
async function writeLogoMark(input: string): Promise<void> {
  const trimmed = await sharp(input).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
  const pad = Math.round(Math.max(trimmed.info.width, trimmed.info.height) * 0.04);
  const mark = await sharp(trimmed.data)
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = mark.info;
  const widths = [...new Set([96, 192, width].filter((w) => w <= width))];
  for (const w of widths) {
    const resized = sharp(mark.data).resize({ width: w });
    await writeFile(
      join(outDir, `logo-mark-${w}.avif`),
      await resized.clone().avif({ quality: 60 }).toBuffer(),
    );
    await writeFile(
      join(outDir, `logo-mark-${w}.webp`),
      await resized.clone().webp({ quality: 85 }).toBuffer(),
    );
  }
  manifest['logo-mark'] = { width, height, widths };
  console.log(`✔ logo-mark (trimmed) → ${widths.join(', ')}px`);
}

await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `\n${files.length} images. Source ${(before / 1e6).toFixed(1)} MB → WebP set ${(after / 1e6).toFixed(1)} MB (all widths).`,
);
