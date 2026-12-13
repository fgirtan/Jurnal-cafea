// Generează iconițele PNG din favicon.svg (rulează o singură dată: npm run icons).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = readFileSync('public/icons/favicon.svg', 'utf8');
const inner = svg.replace(/^[\s\S]*?<rect[^>]*\/>/, '').replace(/<\/svg>\s*$/, '');

const variants = [
  { file: 'icon-192.png', size: 192, body: svg },
  { file: 'icon-512.png', size: 512, body: svg },
  { file: 'apple-touch-icon.png', size: 180, body: svg.replace('rx="14"', 'rx="0"') },
  // Maskable: fundal plin, desenul în zona sigură (80%).
  { file: 'icon-maskable-512.png', size: 512, body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1c302b"/><g transform="translate(6.4 6.4) scale(0.8)">${inner}</g></svg>` },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const v of variants) {
  await page.setViewportSize({ width: v.size, height: v.size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${v.size}px;height:${v.size}px}</style>${v.body}`);
  await page.locator('svg').screenshot({ path: `public/icons/${v.file}`, omitBackground: true });
  console.log('wrote', v.file);
}
await browser.close();
