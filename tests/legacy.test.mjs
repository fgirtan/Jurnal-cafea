// Parcurge aplicația; pică dacă un pas nu merge sau apare o eroare în pagină.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// jurnal vechi (versiunea 1 a bazei, cum e acum pe telefon)
await page.goto(BASE + 'icons/favicon.svg');
await page.evaluate(() => new Promise((res, rej) => {
  const r = indexedDB.open('jurnal-cafea', 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('coffees', { keyPath: 'id' });
    d.createObjectStore('grinders', { keyPath: 'id' });
    d.createObjectStore('methods', { keyPath: 'id' });
    d.createObjectStore('brews', { keyPath: 'id' }).createIndex('byDate', 'date');
  };
  r.onsuccess = () => {
    const d = r.result;
    const tx = d.transaction(['coffees', 'methods'], 'readwrite');
    tx.objectStore('coffees').put({ id: 'c1', brand: 'Vechi', name: 'Kenya AA', origin: 'Kenya', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '', comments: '', finished: false, createdAt: 1 });
    tx.objectStore('methods').put({ id: 'm1', type: 'v60', name: 'V60', notes: '', defaults: { dose: 15, water: 250, yield: null, time: 180, temp: 94 }, createdAt: 1 });
    tx.oncomplete = () => { d.close(); localStorage.setItem('seeded', '1'); res(); };
  };
  r.onerror = () => rej(r.error);
}));
await page.goto(BASE);
// Cu conturi: întâi ecranul de cont; „fără cont” deschide jurnalul vechi, neatins.
await page.waitForSelector('.auth');
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1');
const fails = [];
const check = (label, ok) => { console.log(ok ? 'PASS' : 'FAIL', label); if (!ok) fails.push(label); };
await page.goto(BASE + '#/coffees');
check('cafeaua din jurnalul vechi se vede', await page.isVisible('text=Kenya AA'));
await page.goto(BASE + '#/gear');
check('metodele nu se adaugă din nou peste cele vechi', (await page.locator('.gear-section').nth(1).locator('.gear-row').count()) === 1);
await page.goto(BASE + '#/settings');
check('Setări: secțiunea de cont', await page.isVisible('h2:has-text("Cont")'));
await b.close();
if (errors.length || fails.length) {
  console.log('FAIL', JSON.stringify(errors));
  process.exit(1);
}
console.log('ALL PASSED');
