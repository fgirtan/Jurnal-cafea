// Trimite o rețetă: textul și linkul (meniul telefonului sau copiere), apoi deschiderea linkului la altcineva.
import { createRequire } from 'node:module';
import { BASE, axeCheck, check, done } from './lib.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const b = await chromium.launch();
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
};
const text = async (page, sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';
const enterLocal = async (page) => {
  await page.waitForSelector('.auth');
  await page.click('button:has-text("Folosește fără cont")');
};

// ---------- Cine trimite ----------
const sender = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
await sender.addInitScript(() => {
  navigator.share = async (d) => { window.__shared = d; };
});
const a = await sender.newPage();
watch(a);
await a.goto(BASE);
await enterLocal(a);
await a.waitForSelector('.page-header h1:has-text("Jurnal")');
await a.goto(BASE + '#/recipes/v60');
await a.waitForSelector('.recipe-card');
await a.locator('.recipe-card', { has: a.locator('h3', { hasText: 'Hoffmann, o cană' }) }).locator('button:has-text("Trimite")').click();
const s1 = await a.evaluate(() => window.__shared);
check('meniul telefonului: titlul', s1?.title === 'Hoffmann, o cană', JSON.stringify(s1));
check('textul: nume, valori, pași', s1?.text.startsWith('Hoffmann, o cană (V60)\n15 g → 250 g · ~95°C · mediu-fin · ~3:00\n\n5 turnări') && s1.text.includes('Pașii cu timp:\n0:00 Bloom: toarnă 50 g'), s1?.text);
check('linkul spre rețetă', /#\/shared\?r=[\w-]+$/.test(s1?.url ?? ''), s1?.url);
const link = s1.url.replace(/^.*#/, '#');

// din jurnal: preparatul meu, cu 300 g de apă
await a.goto(BASE + '#/coffee/new');
await a.fill('.field:has-text("Prăjitorie") input', 'Origo');
await a.fill('.field:has-text("Numele cafelei") input', 'Huila');
await a.click('button:has-text("Salvează cafeaua")');
await a.waitForSelector('.hero-name');
await a.goto(BASE + '#/recipes/v60');
await a.locator('.recipe-card', { has: a.locator('h3', { hasText: 'Hoffmann, o cană' }) }).locator('a:has-text("Prepară")').click();
await a.waitForSelector('.chosen-recipe');
await a.fill('input[aria-label="apa"]', '300');
await a.click('button:has-text("Salvează preparatul")');
await a.waitForSelector('.brew-row');
await a.click('.brew-row');
await a.waitForSelector('button:has-text("Trimite rețeta unui prieten")');
await a.click('button:has-text("Trimite rețeta unui prieten")');
const s2 = await a.evaluate(() => window.__shared);
check('din preparat: numele cu cafeaua', s2?.title === 'Hoffmann, o cană, cu Origo Huila', s2?.title);
check('din preparat: valorile mele (300 g) și pașii pentru 300 g', s2?.text.includes('15 g → 300 g') && s2.text.includes('0:00 Bloom: toarnă 60 g') && s2.text.includes('1:50 Toarnă până la 300 g'), s2?.text);
const brewLink = s2.url.replace(/^.*#/, '#');

// fără meniul de partajare: se copiază
const plain = await b.newContext({ ...devices['Desktop Chrome'], locale: 'ro-RO', permissions: ['clipboard-read', 'clipboard-write'] });
await plain.addInitScript(() => { delete Navigator.prototype.share; });
const c = await plain.newPage();
watch(c);
await c.goto(BASE);
await enterLocal(c);
await c.waitForSelector('.page-header h1:has-text("Jurnal")');
await c.goto(BASE + '#/recipes/french');
await c.waitForSelector('.recipe-card');
await c.locator('.recipe-card button:has-text("Trimite")').first().click();
await c.waitForSelector('.status.done');
const clip = await c.evaluate(() => navigator.clipboard.readText());
check('copiat: mesaj și text cu link', (await text(c, '.status.done')).startsWith('Am copiat rețeta') && clip.includes('Deschide rețeta în Jurnal de cafea: http') && clip.includes('#/shared?r='), clip.slice(-160));

// ---------- Cine primește (alt telefon, fără cont încă) ----------
const friend = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const f = await friend.newPage();
watch(f);
await f.goto(BASE + link);
await enterLocal(f);
await f.waitForSelector('.page-header h1:has-text("Rețetă primită")');
check('după „fără cont”, rețeta rămâne deschisă', (await text(f, '.recipe-card h3')) === 'Hoffmann, o cană');
check('pașii cu timp', (await f.locator('.shared-guide li').count()) === 6);
await axeCheck(f, 'rețetă primită');
await f.screenshot({ path: 's1-received.png' });
await f.click('button:has-text("Salvează și prepară")');
// prietenul n-are încă nicio cafea: o adaugă și revine la preparat, cu rețeta aleasă
await f.waitForSelector('.empty a:has-text("Adaugă o cafea")');
await f.click('.empty a:has-text("Adaugă o cafea")');
await f.fill('.field:has-text("Prăjitorie") input', 'Mabó');
await f.fill('.field:has-text("Numele cafelei") input', 'Kenya AA');
await f.click('button:has-text("Salvează cafeaua")');
await f.waitForSelector('.chosen-recipe');
check('după cafea, înapoi la preparat cu cafeaua nouă', (await f.locator('label.field:has-text("Cafea") select option:checked').first().textContent())?.includes('Kenya AA'));
check('prepară după ea: rețeta aleasă', (await text(f, '.chosen-recipe h3')) === 'Hoffmann, o cană' && (await f.inputValue('input[aria-label="apa"]')) === '250');
check('cronometrul are pașii', (await f.locator('.guide-list li').count()) === 6);
await f.goto(BASE + '#/');
await f.click('.draft-note button').catch(() => {});
await f.goto(BASE + link);
await f.waitForSelector('.page-header h1:has-text("Rețetă primită")');
check('a doua oară: „O ai deja”', (await text(f, '.status')).startsWith('O ai deja la rețetele tale') && !(await f.isVisible('button:has-text("Doar salvează")')));

// rețeta din preparat: valorile de atunci
await f.goto(BASE + brewLink);
await f.waitForSelector('.recipe-card');
check('rețeta din preparat ajunge cu 300 g', (await text(f, '.recipe-card')).includes('15 g → 300 g'), await text(f, '.recipe-card'));
await f.click('button:has-text("Doar salvează")');
await f.waitForSelector('.own-recipes .recipe-card');
check('salvată la „Rețetele mele”', (await f.locator('.own-recipes .recipe-card h3').allTextContents()).includes('Hoffmann, o cană, cu Origo Huila'));

// Switch, fără metoda Switch: o adaugi și revii la rețetă
await a.goto(BASE + '#/recipes/switch');
await a.waitForSelector('.recipe-card');
await a.locator('.recipe-card', { has: a.locator('h3', { hasText: 'Tetsu Kasuya, hibrid' }) }).locator('button:has-text("Trimite")').click();
const s3 = await a.evaluate(() => window.__shared);
await f.goto(BASE + s3.url.replace(/^.*#/, '#'));
await f.waitForSelector('.page-header h1:has-text("Rețetă primită")');
check('fără Switch: îndemn să-l adaugi', (await text(f, '.status')).includes('nu ai V60 Switch în echipament'));
await f.click('.status a:has-text("Adaugă V60 Switch")');
await f.click('button:has-text("Salvează metoda")');
await f.waitForSelector('.page-header h1:has-text("Rețetă primită")');
check('după ce adaugi metoda, revii la rețetă', (await text(f, '.recipe-card h3')) === 'Tetsu Kasuya, hibrid');
const sw = await f.locator('.shared-guide li').allTextContents();
check('Switch: supapa în pași', sw.some((l) => l.includes('Închide supapa')) && sw.some((l) => l.includes('Deschide supapa')), JSON.stringify(sw));

// ---------- Linkuri stricate sau cu altceva în ele ----------
await f.goto(BASE + '#/shared?r=nu-e-o-reteta');
await f.waitForSelector('.empty');
check('link stricat: mesaj clar', (await text(f, '.empty')).includes('Linkul nu e întreg'));
const evil = Buffer.from(JSON.stringify({ t: 'v60', n: '<img src=x onerror="window.__x=1">Rețetă', d: 15, w: 250, s: '<script>window.__x=2</script>' }), 'utf8')
  .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
await f.goto(BASE + `#/shared?r=${evil}`);
await f.waitForSelector('.recipe-card');
check('HTML din link rămâne text', (await f.locator('.recipe-card img').count()) === 0 && (await f.evaluate(() => window.__x)) === undefined && (await text(f, '.recipe-card h3')).startsWith('<img'));
const huge = Buffer.from(JSON.stringify({ t: 'v60', n: 'x', d: 9999 })).toString('base64');
await f.goto(BASE + `#/shared?r=${huge}`);
await f.waitForSelector('.empty');
check('valori absurde: respins', (await text(f, '.empty')).includes('Linkul nu e întreg'));

await b.close();
done(errors);
