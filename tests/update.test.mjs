// Ciorna preparatului și actualizarea amânată cât ești într-un formular.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = 'http://localhost:4173/Jurnal-cafea/';
import { here } from './lib.mjs';
const DIST = here('../dist');
let fails = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) fails++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');
await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const tx = db.transaction(['coffees'], 'readwrite');
  tx.objectStore('coffees').put({ id: 'c1', brand: 'Test', name: 'Guji', origin: 'Etiopia', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '250', comments: '', finished: false, createdAt: Date.now() });
  await new Promise((r) => (tx.oncomplete = r));
});
await page.reload();
await page.waitForSelector('.tabbar');
// Service worker-ul trebuie să controleze pagina înainte de testul de actualizare.
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForSelector('.tabbar');
ok(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'service worker-ul controlează pagina');

// --- Ciorna ---
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.brew-form');
ok(await page.locator('.draft-note').count() === 0, 'fără ciornă la prima deschidere');
const dose = page.getByRole('textbox', { name: 'doza' });
await dose.fill('19.5');
await page.getByRole('radio', { name: '4 din 5' }).click();
await page.getByRole('button', { name: 'Cronometru' }).click();
await page.waitForTimeout(1300);
await page.reload();
await page.waitForSelector('.brew-form');
ok(await page.locator('.draft-note').isVisible(), 'după reîncărcare apare „Am păstrat ce ai completat”');
ok(await dose.inputValue() === '19.5', `doza a rămas (${await dose.inputValue()})`);
ok(await page.locator('.timer-live').isVisible(), 'cronometrul merge în continuare');
const shown = await page.locator('.timer-live').textContent();
ok(/^0:0[1-9]/.test(shown ?? ''), `cronometrul a continuat de unde era (${shown})`);
await page.getByRole('button', { name: 'Oprește' }).click();
const secs = await page.locator('.timer .duration input').last().inputValue();
ok(Number(secs) >= 1, `oprit, timpul s-a scris (${secs} s)`);

await page.getByRole('button', { name: 'Începe din nou' }).click();
ok(await page.locator('.draft-note').count() === 0, '„Începe din nou” scoate ciorna');
ok(await dose.inputValue() !== '19.5', `doza revine la propunere (${await dose.inputValue()})`);
await page.reload();
await page.waitForSelector('.brew-form');
ok(await page.locator('.draft-note').count() === 0, 'după „Începe din nou” nu mai revine ciorna');

// Altă intrare (din pagina unei cafele) nu preia ciorna de la „Prepară” din bara de jos.
await dose.fill('17');
await page.goto(BASE + '#/brew/new?coffee=c1');
await page.waitForSelector('.brew-form');
ok(await page.locator('.draft-note').count() === 0, 'ciorna nu apare când pornești din altă parte');
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.brew-form');
ok(await dose.inputValue() === '17' && await page.locator('.draft-note').isVisible(), 'înapoi la „Prepară”: ciorna e acolo');

// Salvarea șterge ciorna.
await page.getByRole('button', { name: 'Salvează preparatul' }).click();
await page.waitForSelector('.brew-row');
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.brew-form');
ok(await page.locator('.draft-note').count() === 0, 'după salvare nu mai e ciornă');

// --- Actualizarea amânată ---
await dose.fill('18.5');
await page.getByRole('button', { name: 'Cronometru' }).click();
await page.evaluate(() => (window.__same = 1));
// O „versiune nouă”: index.html schimbat și revizia lui în sw.js.
const idx = readFileSync(`${DIST}/index.html`, 'utf8');
const idx2 = idx.replace('</head>', '<meta name="build" content="v2"></head>');
const oldRev = createHash('md5').update(idx).digest('hex');
const newRev = createHash('md5').update(idx2).digest('hex');
const sw = readFileSync(`${DIST}/sw.js`, 'utf8');
ok(sw.includes(oldRev), 'revizia index.html găsită în sw.js');
writeFileSync(`${DIST}/index.html`, idx2);
writeFileSync(`${DIST}/sw.js`, sw.replace(oldRev, newRev));
try {
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting), null, { timeout: 15000 });
  ok(true, 'versiunea nouă s-a descărcat și așteaptă');
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => window.__same === 1), 'în formular, pagina NU s-a reîncărcat');
  ok(await page.locator('.timer-live').isVisible() && (await dose.inputValue()) === '18.5', 'cronometrul și doza sunt neatinse');

  // Ieși din formular: acum se aplică versiunea nouă.
  await page.locator('.tabbar a[href="#/"]').click();
  await page.waitForFunction(() => document.querySelector('meta[name=build]')?.getAttribute('content') === 'v2', null, { timeout: 15000 });
  ok(true, 'pe Jurnal, aplicația a trecut la versiunea nouă');
  await page.waitForSelector('.tabbar');
  await page.goto(BASE + '#/brew/new');
  await page.waitForSelector('.brew-form');
  ok((await dose.inputValue()) === '18.5' && (await page.locator('.timer-live').isVisible()), 'preparatul început e tot acolo după actualizare');
} finally {
  writeFileSync(`${DIST}/index.html`, idx);
  writeFileSync(`${DIST}/sw.js`, sw);
}

ok(errors.length === 0, `fără erori în pagină ${errors.length ? JSON.stringify(errors) : ''}`);
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
