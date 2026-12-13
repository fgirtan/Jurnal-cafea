// Căutarea în cafele și în jurnal: fără diacritice, mai multe cuvinte, cu filtrele existente.
import { createRequire } from 'node:module';
import { BASE, axeCheck, check, done } from './lib.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';
const names = () => page.locator('.coffee-name').allTextContents();

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');

await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const methods = await new Promise((res) => { const r = db.transaction('methods').objectStore('methods').getAll(); r.onsuccess = () => res(r.result); });
  const v60 = methods.find((m) => m.type === 'v60');
  const esp = methods.find((m) => m.type === 'espresso');
  const tx = db.transaction(['coffees', 'brews'], 'readwrite');
  const coffee = (id, brand, name, origin, notes, finished) => ({ id, brand, name, origin, region: '', producer: '', process: 'Natural', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: notes, weight: '', comments: '', finished, createdAt: 1 });
  tx.objectStore('coffees').put(coffee('c1', 'Origo', 'Guji Hambela', 'Etiopia', 'piersică, iasomie', false));
  tx.objectStore('coffees').put(coffee('c2', 'Mabó', 'Huila', 'Columbia', 'ciocolată', false));
  tx.objectStore('coffees').put(coffee('c3', 'Origo', 'Sítio Baixadão', 'Brazilia', 'alune', true));
  const now = Date.now();
  const brew = (i, coffeeId, m, extra) => ({ id: `b${i}`, coffeeId, methodId: m.id, grinderId: '', grind: '', dose: 15, water: 250, yield: null, time: 180, temp: 94, rating: 3, taste: 0, flavors: [], notes: '', date: now - i * 3_600_000, createdAt: i, ...extra });
  tx.objectStore('brews').put(brew(1, 'c1', v60, { flavors: ['Piersică'], notes: 'foarte dulce' }));
  tx.objectStore('brews').put(brew(2, 'c2', v60, { notes: 'puțin acru' }));
  tx.objectStore('brews').put(brew(3, 'c2', esp, { milk: { drink: 'Flat white', type: 'Ovăz', amount: 120 } }));
  tx.objectStore('brews').put(brew(4, 'c1', esp, {}));
  await new Promise((r) => (tx.oncomplete = r));
});
await page.reload();
await page.waitForSelector('.brew-row');

// ---------- Cafele ----------
await page.goto(BASE + '#/coffees');
await page.waitForSelector('.search input');
check('cafele: la început, doar cele active', JSON.stringify(await names()) === JSON.stringify(['Huila', 'Guji Hambela']), JSON.stringify(await names()));
await page.fill('.search input', 'origo');
check('„origo”: și cea terminată apare, sub „Terminate”', JSON.stringify(await names()) === JSON.stringify(['Guji Hambela', 'Sítio Baixadão']) && (await text('.finished h2')) === 'Terminate (1)', JSON.stringify(await names()));
await page.fill('.search input', 'sitio baixadao');
check('fără diacritice: „sitio baixadao”', JSON.stringify(await names()) === JSON.stringify(['Sítio Baixadão']), JSON.stringify(await names()));
await page.fill('.search input', 'PIERSICA etiopia');
check('mai multe cuvinte, litere mari, gust de pe pungă', JSON.stringify(await names()) === JSON.stringify(['Guji Hambela']), JSON.stringify(await names()));
await page.fill('.search input', 'kenya');
check('nimic găsit', (await text('.page p.muted.pad')) === 'Nicio cafea pentru „kenya”.', await text('.page'));
await axeCheck(page, 'cafele, căutare fără rezultat');
await page.click('.search-clear');
check('golește căutarea', (await page.inputValue('.search input')) === '' && (await names()).length === 2);

// ---------- Jurnal ----------
await page.goto(BASE + '#/');
await page.waitForSelector('.search input');
const coffeesOf = () => page.locator('.brew-coffee').allTextContents();
await page.fill('.search input', 'piersica');
check('jurnal: gustul ales la preparat', (await coffeesOf()).length === 1 && (await text('.search-count')) === 'Un preparat găsit.', JSON.stringify(await coffeesOf()));
await page.fill('.search input', 'mabo flat white');
check('jurnal: cafea + băutură', (await coffeesOf()).length === 1 && (await text('.brew-row')).includes('Flat white'), await text('.page'));
await page.fill('.search input', 'acru');
check('jurnal: din note', (await coffeesOf()).length === 1 && (await text('.brew-row')).includes('puțin acru'));
await page.fill('.search input', 'origo');
check('jurnal: după prăjitorie', (await coffeesOf()).length === 2 && (await text('.search-count')) === '2 preparate găsite.', await text('.search-count'));
await page.click('.chips .chip:has-text("V60")');
check('căutare + filtrul de metodă', (await coffeesOf()).length === 1);
await page.click('.chips .chip:has-text("Toate")');
await page.fill('.search input', 'nimic de gasit');
check('jurnal: nimic găsit', (await text('.search-count')) === 'Niciun preparat găsit.' && (await page.locator('.brew-row').count()) === 0);
await axeCheck(page, 'jurnal, căutare');
// căutarea rămâne la întoarcere în jurnal (în aceeași sesiune)
await page.fill('.search input', 'huila');
await page.goto(BASE + '#/coffees');
await page.goto(BASE + '#/');
await page.waitForSelector('.search input');
check('căutarea rămâne la întoarcere', (await page.inputValue('.search input')) === 'huila' && (await coffeesOf()).length === 2);

await b.close();
done(errors);
