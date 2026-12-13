import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' }); const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE); await page.getByRole('button', { name: /fără cont/i }).click(); await page.waitForSelector('.tabbar');
// O poză „veche”: 900 × 1200 JPEG cu zgomot, cum se salvau până acum.
const big = await page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d');
  const img = x.createImageData(900, 1200); for (let i = 0; i < img.data.length; i += 4) { const v = (i / 4) % 900; img.data[i] = (v * 7 + Math.random() * 90) % 255; img.data[i + 1] = (i / 3600) % 255; img.data[i + 2] = Math.random() * 120; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0); return c.toDataURL('image/jpeg', 0.8);
});
await page.evaluate(async (photo) => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const tx = db.transaction(['coffees'], 'readwrite');
  tx.objectStore('coffees').put({ id: 'c1', brand: 'Test', name: 'Guji', origin: 'Etiopia', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '250', comments: 'nota mea', finished: false, createdAt: 1, photo });
  await new Promise((r) => (tx.oncomplete = r));
}, big);
await page.reload(); await page.waitForSelector('.tabbar');
await page.waitForTimeout(4500);
const after = await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  return new Promise((res) => { const r = db.transaction('coffees').objectStore('coffees').get('c1'); r.onsuccess = () => res(r.result); });
});
ok(after.photo.startsWith('data:image/webp'), `poza veche convertită în WebP`);
ok(after.photo.length < big.length / 3, `de la ${Math.round(big.length / 1024)} KB la ${Math.round(after.photo.length / 1024)} KB`);
ok(after.comments === 'nota mea' && after.name === 'Guji', 'restul cafelei neatins');
const dims = await page.evaluate((src) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = src; }), after.photo);
ok(dims[1] === 600 && dims[0] === 450, `dimensiune ${dims.join('×')}`);
await page.goto(BASE + '#/coffee/c1'); await page.waitForSelector('.hero-photo');
ok(await page.locator('.hero-photo').evaluate((i) => i.naturalWidth > 0), 'poza se vede pe pagina cafelei');
// Poză nouă din formular (fișier încărcat)
await page.goto(BASE + '#/coffee/new'); await page.waitForSelector('.photo-panel');
const buf = Buffer.from(big.split(',')[1], 'base64');
await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'punga.jpg', mimeType: 'image/jpeg', buffer: buf });
await page.waitForSelector('.photo-frame img');
const src = await page.locator('.photo-frame img').getAttribute('src');
ok(src.startsWith('data:image/webp') && src.length < 120000, `poza nouă: WebP, ${Math.round(src.length / 1024)} KB`);
ok(errors.length === 0, 'fără erori ' + errors.join(' | '));
await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
