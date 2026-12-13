// Parcurge aplicația; pică dacă un pas nu merge sau apare o eroare în pagină.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { here } from './lib.mjs';
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const shot = (p, n) => p.screenshot({ path: `${n}.png`, fullPage: true });
const log = (...a) => console.log('•', ...a);

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
// Scris înainte de conturi: pornește direct în modul fără cont.
await ctx.addInitScript(() => localStorage.setItem('mode', 'local'));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
// 401 de la Claude e simulat mai jos: browserul îl scrie în consolă, nu e o eroare a aplicației.
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });

await page.goto(BASE);
await page.waitForSelector('h1');
log('home title:', await page.textContent('h1'));
await shot(page, '01-empty');

// --- Coffee via OCR (no API key) ---
await page.click('text=Adaugă o cafea');
await page.waitForSelector('text=Cafea nouă');
await page.setInputFiles('input[type=file]:not([capture])', here('label.png'));
await page.waitForSelector('.status.done, .status.error', { timeout: 120000 });
log('ocr status:', (await page.textContent('.status')).slice(0, 160));
const vals = await page.$$eval('.form input, .form textarea', (els) => els.map((e) => [e.closest('label')?.querySelector('.field-label')?.textContent, e.value]).filter(([, v]) => v));
log('filled:', JSON.stringify(vals));
await shot(page, '02-ocr-filled');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');
log('detail name:', await page.textContent('.hero-name'));

// --- Grinder ---
await page.goto(BASE + '#/grinder/new');
await page.fill('input[placeholder="Marca și modelul"]', 'Comandante C40');
await page.fill('input[placeholder="clicuri"]', 'clicuri');
await page.click('button:has-text("Salvează râșnița")');
await page.waitForSelector('text=Comandante C40');
await page.goto(BASE + '#/grinder/new');
await page.fill('input[placeholder="Marca și modelul"]', 'Eureka Mignon');
await page.click('button[role=radio]:has-text("Electrică")');
await page.fill('input[placeholder="trepte 1–40"]', 'trepte');
await page.fill('.field:has-text("Pas la") input', '0.5');
await page.click('button:has-text("Salvează râșnița")');
await page.waitForSelector('text=Eureka Mignon');
await shot(page, '03-gear');

// --- Brews ---
async function brew({ method, grinder, grind, dose, yieldG, water, time, rating, taste, notes }) {
  await page.goto(BASE + '#/brew/new');
  await page.waitForSelector('.brew-form');
  await page.click(`.chips button:has-text("${method}")`);
  await page.selectOption('.field:has-text("Râșniță") select', { label: grinder });
  const set = async (label, v) => { if (v != null) await page.fill(`input[aria-label="${label}"]`, String(v)); };
  await set('gradul de râșnire', grind);
  await set('doza', dose);
  await set('apa', water);
  await set('yield', yieldG);
  if (time != null) {
    // Timpul are două căsuțe: minute și secunde.
    const [m, sec] = String(time).includes(':') ? String(time).split(':') : ['', String(time)];
    await page.fill('.timer input[aria-label="Minute"]', m);
    await page.fill('.timer input[aria-label="Secunde"]', String(Number(sec)));
  }
  if (rating) await page.click(`.cherries.input button[aria-label="${rating} din 5"]`);
  if (taste) await page.click(`.taste-scale button:has-text("${taste}")`);
  if (notes) await page.fill('textarea', notes);
  await page.click('button:has-text("Salvează preparatul")');
  await page.waitForSelector('.brew-list');
}
await brew({ method: 'Espresso', grinder: 'Eureka Mignon (electrică)', grind: '12', dose: 18, yieldG: 40, time: 22, rating: 2, taste: 'Acru', notes: 'Prea rapid, acru.' });
await brew({ method: 'Espresso', grinder: 'Eureka Mignon (electrică)', grind: '10.5', dose: 18, yieldG: 38, time: 29, rating: 4, taste: 'Echilibrat', notes: 'Afine, ciocolată. Foarte bun.' });
await brew({ method: 'V60', grinder: 'Comandante C40 (manuală)', grind: '24', dose: 15, water: 250, time: '3:05', rating: 5, taste: 'Echilibrat' });

// Prefill check: new espresso should take values from last espresso with this coffee
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("Espresso")');
await page.waitForTimeout(200);
log('prefill espresso grind/dose/yield/time:', await page.inputValue('input[aria-label="gradul de râșnire"]'), await page.inputValue('input[aria-label="doza"]'), await page.inputValue('input[aria-label="yield"]'), await page.inputValue('.timer input[aria-label="Secunde"]'));
log('previous box:', (await page.textContent('.previous')).replace(/\s+/g, ' '));
await page.click('button[aria-label="Crește gradul de râșnire"]');
log('grind after + (step 0.5):', await page.inputValue('input[aria-label="gradul de râșnire"]'));
await page.click('.taste-scale button:has-text("Amar")');
log('hint:', await page.textContent('.hint'));
await shot(page, '04-brew-form');

// timer
await page.click('button:has-text("Cronometru")');
await page.waitForTimeout(1300);
await page.click('button:has-text("Oprește")');
log('timer value:', await page.inputValue('.timer input[aria-label="Secunde"]'));

await page.goto(BASE);
await page.waitForSelector('.brew-list');
await shot(page, '05-journal');

await page.goto(BASE + '#/coffees');
await page.waitForSelector('.coffee-card');
await shot(page, '06-coffees');
await page.click('.coffee-card');
await page.waitForSelector('.method-history');
log('history sections:', await page.$$eval('.method-history h3', (h) => h.map((x) => x.textContent)));
log('best espresso:', (await page.textContent('.method-history:has(h3:text("Espresso")) .best')).replace(/\s+/g, ' '));
await shot(page, '07-coffee-detail');

// --- Claude extraction with mocked API ---
let captured;
await page.route('https://api.anthropic.com/**', async (route) => {
  captured = { url: route.request().url(), headers: route.request().headers(), body: JSON.parse(route.request().postData()) };
  await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
    content: [{ type: 'text', text: JSON.stringify({ brand: 'Proba Roasters', name: 'Guji Hambela', origin: 'Etiopia', region: 'Guji', producer: 'Buku Abel', process: 'Natural', varietal: 'Heirloom, 74110', roastLevel: 'Light', roastDate: '2026-12-02', altitude: '2000–2200 m', tastingNotes: 'afine, iasomie, ciocolată neagră', weight: '250 g' }) }],
  }) });
});
await page.goto(BASE + '#/settings');
await page.fill('input[type=password]', 'sk-ant-test-key');
await page.click('button:has-text("Salvează")');
await page.goto(BASE + '#/coffee/new');
await page.setInputFiles('input[type=file]:not([capture])', here('label.png'));
await page.waitForSelector('.status.done, .status.error', { timeout: 30000 });
log('claude status:', await page.textContent('.status'));
const b = captured?.body;
log('request:', captured?.url, 'model', b?.model, 'fallbacks', b?.fallbacks, 'output_config', JSON.stringify(b?.output_config?.effort), b?.output_config?.format?.type, 'img', b?.messages?.[0]?.content?.[0]?.source?.media_type, (b?.messages?.[0]?.content?.[0]?.source?.data ?? '').length, 'beta hdr', captured?.headers?.['anthropic-beta'], 'browser hdr', captured?.headers?.['anthropic-dangerous-direct-browser-access']);
log('brand/weight:', await page.inputValue('.field:has-text("Prăjitorie") input'), await page.inputValue('.field:has-text("Gramaj") input'));

// error path: 401
await page.unroute('https://api.anthropic.com/**');
await page.route('https://api.anthropic.com/**', (r) => r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) }));
await page.goto(BASE + '#/coffees');
await page.goto(BASE + '#/coffee/new');
await page.setInputFiles('input[type=file]:not([capture])', here('label.png'));
await page.waitForSelector('.status.error', { timeout: 30000 });
log('401 status:', await page.textContent('.status'));
await shot(page, '08-claude-error');

// backup round trip
await page.goto(BASE + '#/settings');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Descarcă backup")')]);
await dl.saveAs('backup.json');
const bk = JSON.parse(require('fs').readFileSync('backup.json', 'utf8'));
log('backup counts:', bk.coffees.length, bk.grinders.length, bk.methods.length, bk.brews.length);

// dark mode screenshots
await page.emulateMedia({ colorScheme: 'dark' });
await page.goto(BASE);
await page.waitForSelector('.brew-list');
await shot(page, '09-journal-dark');

log('errors:', errors.length ? errors : 'none');
await browser.close();
if (errors.length) {
  console.log('FAIL erori în pagină');
  process.exit(1);
}
console.log('ALL PASSED');
