// Draws the Android app's icons and splash screens (node scripts/android-icons.mjs): the same
// lime ">_" as public/favicon.svg, written into android/app/src/main/res. Run it again after
// changing the look; the PNGs it writes are kept in git.
// The ">_" is drawn with shapes, not a font, so it looks the same on every computer.
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const res = fileURLToPath(new URL('../android/app/src/main/res', import.meta.url));
const LIME = '#b6f24a';
const INK = '#0b0d10';
const BG = '#09090b'; // the site's dark background (--bg in src/styles.css)

// ">_" in the favicon's 32×32 box.
const glyph = `<g fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.6 11 L14.6 16 L9.6 21"/></g><rect x="16.6" y="19.7" width="7" height="2.6" rx="1" fill="${INK}"/>`;
const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const square = svg(32, 32, `<rect width="32" height="32" rx="7" fill="${LIME}"/>${glyph}`);
const round = svg(32, 32, `<circle cx="16" cy="16" r="16" fill="${LIME}"/>${glyph}`);
// Adaptive icon foreground: 108 box, of which the launcher shows about the middle 72.
const foreground = svg(108, 108, `<g transform="translate(18 18) scale(2.25)">${glyph}</g>`);

const png = (src, size) => sharp(src, { density: 1200 }).resize(size, size).png().toBuffer();
const write = async (dir, name, buf) => writeFileSync(join(res, dir, name), await buf);

const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENSITY)) {
  await write(`mipmap-${d}`, 'ic_launcher.png', png(square, 48 * k));
  await write(`mipmap-${d}`, 'ic_launcher_round.png', png(round, 48 * k));
  await write(`mipmap-${d}`, 'ic_launcher_foreground.png', png(foreground, 108 * k));
}
writeFileSync(
  join(res, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${LIME}</color>\n</resources>\n`,
);

// Splash screens: the icon in the middle of the dark background, in every size Capacitor made.
for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const file = join(res, dir, 'splash.png');
  const meta = await sharp(file).metadata().catch(() => null);
  if (!meta) continue;
  const { width, height } = meta;
  const icon = Math.round(Math.min(width, height) * 0.22);
  await write(
    dir,
    'splash.png',
    sharp({ create: { width, height, channels: 4, background: BG } })
      .composite([{ input: await png(square, icon), gravity: 'centre' }])
      .png()
      .toBuffer(),
  );
}
console.log('Android icons and splash screens written.');
