// Erzeugt das App-Icon (eigene Grafik) als Android-Vektor und PNGs.
// Aufruf: node scripts/generate-icons.mjs  (nutzt das vorinstallierte Chromium über Playwright)
import { writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const res = 'android/app/src/main/res';
const BG = '#1d2547';
const PHONE = '#f4f1ff';
const TILES = ['#e8902a', '#2c5fd4', '#0f8f8a', '#c94a5e', '#8f6ae6', '#4fae78'];

const rr = (x, y, w, h, r) => `M${x + r},${y} h${w - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(w - 2 * r)} a${r},${r} 0 0 1 ${-r},${-r} v${-(h - 2 * r)} a${r},${r} 0 0 1 ${r},${-r} z`;
const star = (cx, cy, s) => `M${cx},${cy - s} L${cx + s * 0.28},${cy - s * 0.28} L${cx + s},${cy} L${cx + s * 0.28},${cy + s * 0.28} L${cx},${cy + s} L${cx - s * 0.28},${cy + s * 0.28} L${cx - s},${cy} L${cx - s * 0.28},${cy - s * 0.28} z`;

// Koordinaten im 108er-Raster (adaptive Icons, sichere Zone = mittlere 66)
const shapes = [
  { d: rr(37, 27, 34, 54, 7), fill: PHONE },
  { d: rr(46, 31, 16, 2.6, 1.3), fill: '#c9c3e6' },
];
const tilePos = [[42, 37], [56, 37], [42, 50], [56, 50], [42, 63], [56, 63]];
tilePos.forEach(([x, y], i) => shapes.push({ d: rr(x, y, 10, 10, 3), fill: TILES[i] }));
shapes.push({ d: star(76, 30, 6), fill: '#f6c453' });
shapes.push({ d: star(31, 76, 3.5), fill: '#f6c453' });

// Android Vector Drawable (Vordergrund)
const vector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
${shapes.map((s) => `    <path android:fillColor="${s.fill}" android:pathData="${s.d}"/>`).join('\n')}
</vector>
`;
writeFileSync(join(res, 'drawable/ic_launcher_foreground_vec.xml'), vector);

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground_vec"/>
</adaptive-icon>
`;
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptive);
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive);
writeFileSync(join(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n    <color name="splash_background">#10131a</color>\n</resources>\n`);

// Splash: eigene Grafik statt Vorlage
for (const dir of readdirSync(res)) {
  const f = join(res, dir, 'splash.png');
  if (existsSync(f)) rmSync(f);
}
writeFileSync(join(res, 'drawable/splash.xml'), `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_background"/>
    <item android:gravity="center" android:width="160dp" android:height="160dp" android:drawable="@drawable/ic_launcher_foreground_vec"/>
</layer-list>
`);

// SVG für PNGs (Legacy-Icons < Android 8) und Web-Favicon
const svg = (round, full) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${full ? '0 0 108 108' : '18 18 72 72'}" width="512" height="512">
${round ? `<circle cx="54" cy="54" r="${full ? 54 : 36}" fill="${BG}"/>` : `<rect x="${full ? 0 : 18}" y="${full ? 0 : 18}" width="${full ? 108 : 72}" height="${full ? 108 : 72}" rx="${full ? 0 : 14}" fill="${BG}"/>`}
${shapes.map((s) => `<path d="${s.d.replace(/,/g, ' ')}" fill="${s.fill}"/>`).join('')}
</svg>`;
writeFileSync('public/favicon.svg', svg(false, false));
writeFileSync('public/icon.svg', svg(false, false));

const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage();
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
async function png(markup, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true });
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
for (const [dpi, s] of Object.entries(sizes)) {
  await png(svg(false, false), s, join(res, `mipmap-${dpi}/ic_launcher.png`));
  await png(svg(true, false), s, join(res, `mipmap-${dpi}/ic_launcher_round.png`));
  await png(svg(false, true).replace(`<rect x="0" y="0" width="108" height="108" rx="0" fill="${BG}"/>`, ''), Math.round(s * 2.25), join(res, `mipmap-${dpi}/ic_launcher_foreground.png`));
}
await browser.close();
console.log('Icons erzeugt.');
