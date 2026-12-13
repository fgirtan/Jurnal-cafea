// Punga (cât a mai rămas), vârsta cafelei la fiecare preparat și graficul de reglare.
import { createRequire } from 'node:module';
import { BASE, axeCheck, check, done } from './lib.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');

// Cafeaua c1 prăjită acum 20 de zile, 250 g; 6 preparate V60 de câte 15 g, reglate de la 26 la 24 clicuri.
await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const methods = await new Promise((res) => { const r = db.transaction('methods').objectStore('methods').getAll(); r.onsuccess = () => res(r.result); });
  const v60 = methods.find((m) => m.type === 'v60');
  const tx = db.transaction(['coffees', 'grinders', 'brews'], 'readwrite');
  const day = 86_400_000;
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const roast = new Date(midnight.getTime() - 20 * day);
  const iso = `${roast.getFullYear()}-${String(roast.getMonth() + 1).padStart(2, '0')}-${String(roast.getDate()).padStart(2, '0')}`;
  const coffee = (id, name, roastDate) => ({ id, brand: 'Proba', name, origin: 'Etiopia', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate, altitude: '', tastingNotes: '', weight: '250', comments: '', finished: false, createdAt: 1 });
  tx.objectStore('coffees').put(coffee('c1', 'Guji', iso));
  tx.objectStore('coffees').put(coffee('c2', 'Huila', ''));
  tx.objectStore('grinders').put({ id: 'g1', name: 'Comandante', type: 'manual', scale: 'clicuri', step: 1, notes: '', createdAt: 1 });
  const plan = [[2, '26', 150, 2], [5, '25', 165, 3], [8, '24', 180, 4], [11, '23', 190, 5], [15, '24', 185, 4], [19, '24', 180, 3]];
  plan.forEach(([d, grind, time, rating], i) => {
    tx.objectStore('brews').put({ id: `b${i}`, coffeeId: 'c1', methodId: v60.id, grinderId: 'g1', grind, dose: 15, water: 250, yield: null, time, temp: 94, rating, taste: 0, flavors: [], notes: '', date: roast.getTime() + d * day + 9 * 3_600_000, createdAt: i });
  });
  await new Promise((r) => (tx.oncomplete = r));
});
await page.reload();
await page.waitForSelector('.brew-row');

// ---------- Jurnal: vârsta cafelei la fiecare preparat ----------
check('jurnal: zilele de la prăjire', (await text('.brew-row')).includes('19 zile de la prăjire'), await text('.brew-row'));

// ---------- Preparat nou: vârsta și punga ----------
await page.goto(BASE + '#/brew/new?coffee=c1');
await page.waitForSelector('.coffee-facts');
check('formular: vârsta și punga', (await text('.coffee-facts')) === '20 de zile de la prăjire · mai ai ~160 g în pungă', await text('.coffee-facts'));
await page.fill('input[aria-label="doza"]', '200');
check('formular: doza mai mare decât ce a rămas', (await text('.coffee-facts .warn')) === 'mai ai ~160 g, mai puțin decât doza', await text('.coffee-facts'));
await page.goto(BASE + '#/');
await page.click('.draft-note button').catch(() => {});

// ---------- Lista de cafele ----------
await page.goto(BASE + '#/coffees');
await page.waitForSelector('.coffee-card');
check('listă: cât a rămas', (await text('.coffee-card:has-text("Guji") .coffee-stats')).includes('~160 g rămase'), await text('.coffee-card:has-text("Guji") .coffee-stats'));
check('listă: nota pe vârstă, din toate cafelele', (await text('.age-ratings h3')) === 'La ce vârstă îți place cafeaua');
await axeCheck(page, 'cafele, cu nota pe vârstă');

// ---------- Fișa cafelei: punga ----------
await page.goto(BASE + '#/coffee/c1');
await page.waitForSelector('.bag');
check('punga: ~160 g rămase', (await text('.bag-left')) === '~160 g rămase', await text('.bag-left'));
check('punga: rezumat', (await text('.bag p')) === 'Din 250 g ai folosit 90 g în 6 preparate. Mai ies ~10 preparate de 15 g.', await text('.bag p'));
check('punga: bara la 64%', (await page.getAttribute('.bag-meter span', 'style'))?.includes('64%'), await page.getAttribute('.bag-meter span', 'style'));

await page.click('.bag button:has-text("Am cântărit punga")');
await page.fill('.bag-weigh input', '20');
await page.click('.bag-weigh button:has-text("Salvează")');
await page.waitForSelector('.bag.low');
check('cântărită: 20 g, un preparat', (await text('.bag-left')) === '~20 g rămase' && (await text('.bag p')).includes('Mai iese un preparat de 15 g.'), await text('.bag'));
check('cântărită: de la ultima cântărire', (await text('.bag p')).startsWith('De la ultima cântărire (20 g) n-ai folosit încă nimic.'), await text('.bag p'));

await page.click('.bag button:has-text("Am cântărit punga")');
await page.fill('.bag-weigh input', '8');
await page.click('.bag-weigh button:has-text("Salvează")');
await page.waitForSelector('.bag.empty');
check('goală: propune „Am terminat punga”', (await text('.bag-left')) === 'ar trebui să fie goală' && (await page.isVisible('.bag button:has-text("Am terminat punga")')));
await page.screenshot({ path: 'c1-bag-empty.png' });
await page.click('.bag button:has-text("Am terminat punga")');
await page.waitForSelector('.danger-zone button:has-text("Am luat o pungă nouă")');
check('terminată: fără cardul pungii', !(await page.isVisible('.bag')));
await page.click('.danger-zone button:has-text("Am luat o pungă nouă")');
await page.waitForSelector('.bag');
check('pungă nouă: 250 g, numărătoarea de la zero', (await text('.bag-left')) === '~250 g rămase' && (await text('.bag p')).startsWith('De la ultima cântărire (250 g)'), await text('.bag'));

// ---------- Fișa cafelei: graficul de reglare ----------
check('grafic: trei rânduri', (await page.locator('.dialin-row').count()) === 3);
const titles = await page.locator('.dialin-row-title').allTextContents();
check('grafic: titluri', JSON.stringify(titles) === JSON.stringify(['Râșnire, Comandante (clicuri)', 'Timp total', 'Nota']), JSON.stringify(titles));
const labels = await page.locator('.dialin-row svg').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
check('grafic: descriere pentru cititoare de ecran', labels[0] === 'Râșnire, Comandante (clicuri): de la 26 la 24' && labels[2] === 'Nota: de la 2 din 5 la 3 din 5', JSON.stringify(labels));
check('grafic: cea mai bună marcată', (await page.locator('.dialin .dot.best').count()) === 3 && (await text('.dialin-legend')) === 'cea mai bună notă');
check('grafic: nimic ales la început', (await text('.dialin-readout')) === 'Atinge graficul ca să vezi un preparat.');
await page.focus('.dialin-plots');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
const r4 = await text('.dialin-readout');
check('tastatura: al patrulea preparat', r4.includes('11 zile de la prăjire, cea mai bună') && r4.includes('23 clicuri') && r4.includes('3:10') && r4.includes('5 din 5'), r4);
check('crosshair vizibil', (await page.locator('.dialin .crosshair').count()) === 3);
// atingere pe primul punct
const box = await page.locator('.dialin-row svg').first().boundingBox();
await page.mouse.click(box.x + 42, box.y + 20);
check('atingere: primul preparat', (await text('.dialin-readout')).includes('26 clicuri'), await text('.dialin-readout'));
await page.screenshot({ path: 'c2-dialin.png' });
await axeCheck(page, 'fișa cafelei, cu grafic');

await page.click('.dialin-head button');
const rowsT = await page.locator('.dialin-table tbody tr').count();
const bestRow = await text('.dialin-table tr.top');
check('tabel: 6 preparate, cea mai bună marcată', rowsT === 6 && bestRow.includes('(cea mai bună)') && bestRow.includes('11') && bestRow.includes('23') && bestRow.includes('3:10'), `${rowsT} ${bestRow}`);
await axeCheck(page, 'graficul ca tabel');

// ---------- Fișa cafelei: nota pe vârstă ----------
const ages = await page.locator('.age-ratings li').evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
check('vârsta: 3 perioade, 7–13 cea mai bună', ages.length === 3 && ages[1].startsWith('Zilele 7–13 · cea mai bună') && ages[1].includes('4,5'), JSON.stringify(ages));
check('istoric: vârsta la fiecare preparat', (await text('.history-row')).includes('19 zile de la prăjire'), await text('.history-row'));

// ---------- Ecran îngust ----------
await page.setViewportSize({ width: 320, height: 640 });
await page.click('.dialin-head button');
await page.waitForTimeout(100);
const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check('320 px: nimic nu iese din ecran', !over);
await page.screenshot({ path: 'c3-narrow.png', fullPage: true });

await b.close();
done(errors);
