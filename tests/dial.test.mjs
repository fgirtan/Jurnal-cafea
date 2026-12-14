// Cadranul râșniței: la o Eureka Mignon, gradul se alege trăgând o bandă cu gradația butonului
// (0–19, câte 3 liniuțe între numere), cu atingere, tastatură și trecerea de la 19,75 la 0.
import { chromium, devices } from 'playwright';
import { BASE, axeCheck, check, done } from './lib.mjs';

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';
const tape = page.locator('.dial-tape');
const now = async () => Number(await tape.getAttribute('aria-valuenow'));
const grindInput = page.locator('input[aria-label="gradul de râșnire"]');
const PX = 64;

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');
await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const tx = db.transaction(['coffees', 'grinders'], 'readwrite');
  const t = Date.now();
  tx.objectStore('coffees').put({ id: 'c1', brand: 'Proba', name: 'Guji', origin: 'Etiopia', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '250', comments: '', finished: false, createdAt: t });
  // O Mignon salvată înainte de cadran: îl primește după nume.
  tx.objectStore('grinders').put({ id: 'g1', name: 'Eureka Mignon Manuale', type: 'electric', scale: '', step: 0.5, notes: '', createdAt: t });
  tx.objectStore('grinders').put({ id: 'g2', name: 'Comandante', type: 'manual', scale: 'clicuri', step: 1, notes: '', createdAt: t + 1 });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
});
await page.reload();
await page.waitForSelector('.tabbar');

await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.field:has-text("Râșniță") select');
await page.click('[aria-label="Metodă"] button:has-text("Espresso")');
await page.selectOption('.field:has-text("Râșniță") select', 'g2');
check('Comandante: fără cadran', (await tape.count()) === 0 && (await grindInput.count()) === 1);
await page.selectOption('.field:has-text("Râșniță") select', 'g1');
await tape.waitFor();
check('Mignon: cadranul apare singur', (await tape.getAttribute('role')) === 'slider' && (await tape.getAttribute('aria-valuetext')) === 'nesetat');
const dirs = await page.locator('.dial-dir span').allTextContents();
check('direcțiile ca pe buton: grosier în stânga, fin în dreapta', dirs.join('|') === '← Mai grosier|Mai fin →', dirs.join('|'));

// Numărul scris în căsuță se vede sub reper.
await grindInput.fill('10');
check('10 în căsuță: cadranul la 10', (await now()) === 10 && (await tape.getAttribute('aria-valuetext')) === '10');
const box = await tape.boundingBox();
const mid = box.x + box.width / 2;
const under = await page.evaluate(() => {
  const t = document.querySelector('.dial-tape');
  const c = t.getBoundingClientRect().left + t.getBoundingClientRect().width / 2;
  const labels = [...t.querySelectorAll('text')].map((x) => ({ n: x.textContent, d: Math.abs(x.getBoundingClientRect().left + x.getBoundingClientRect().width / 2 - c) }));
  labels.sort((a, b) => a.d - b.d);
  return labels.slice(0, 3).map((l) => l.n);
});
check('sub reper e 10, lângă el 9 și 11', under[0] === '10' && under.slice(1).sort().join() === '11,9', JSON.stringify(under));
const shortTicks = await page.evaluate(() => {
  const t = document.querySelector('.dial-tape');
  const xs = [...t.querySelectorAll('line:not(.dial-mark)')].map((l) => ({ x: Number(l.getAttribute('x1')), major: l.classList.contains('major') }));
  const i = xs.findIndex((l) => l.major);
  const j = xs.findIndex((l, k) => k > i && l.major);
  return j - i - 1;
});
check('între două numere: 3 liniuțe (pas de 0,25)', shortTicks === 3, String(shortTicks));

// Tras spre dreapta (spre „fin”) cu două numere: 10 → 8.
const y = box.y + box.height / 2;
await page.mouse.move(mid, y);
await page.mouse.down();
await page.mouse.move(mid + PX, y, { steps: 6 });
await page.mouse.move(mid + 2 * PX, y, { steps: 6 });
await page.mouse.up();
check('tras spre dreapta cu două numere: 8', (await now()) === 8 && (await grindInput.inputValue()) === '8', `${await now()} / ${await grindInput.inputValue()}`);
await page.mouse.move(mid, y);
await page.mouse.down();
await page.mouse.move(mid - PX / 2, y, { steps: 6 });
await page.mouse.up();
check('tras spre stânga o jumătate: 8,5', (await grindInput.inputValue()) === '8.5');
await page.mouse.click(mid + PX / 4, y);
check('atingere pe liniuța din dreapta: 8,75', (await grindInput.inputValue()) === '8.75');

// Tastatura: săgețile cu o liniuță, Page Up/Down cu un număr; cadranul se rotește.
await tape.focus();
await page.keyboard.press('ArrowRight');
check('→: 9', (await grindInput.inputValue()) === '9');
await page.keyboard.press('PageDown');
check('Page Down: 8', (await grindInput.inputValue()) === '8');
await page.keyboard.press('End');
check('End: 19,75', (await grindInput.inputValue()) === '19.75' && (await tape.getAttribute('aria-valuetext')) === '19,75');
await page.keyboard.press('ArrowRight');
check('după 19,75 vine 0', (await grindInput.inputValue()) === '0');
await page.keyboard.press('ArrowLeft');
check('înainte de 0 e 19,75', (await grindInput.inputValue()) === '19.75');
await page.keyboard.press('Home');
check('Home: 0, focusul rămâne pe cadran', (await grindInput.inputValue()) === '0' && (await page.evaluate(() => document.activeElement?.classList.contains('dial-tape'))));
await page.click('button[aria-label="Scade gradul de râșnire"]');
check('− de la 0 (pas 0,5): 19,5', (await grindInput.inputValue()) === '19.5');

// Lățime mică: cadranul nu iese din ecran.
await page.setViewportSize({ width: 320, height: 760 });
await page.waitForTimeout(150);
const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
const w = (await tape.boundingBox()).width;
check('la 320 px: fără derulare laterală, cadranul pe toată lățimea', !over && w > 240 && w <= 320, `${w}`);
await page.setViewportSize({ width: 412, height: 915 });
await tape.scrollIntoViewIfNeeded();
await page.screenshot({ path: 'dial.png', clip: { x: 0, y: (await tape.boundingBox()).y - 60, width: 412, height: 230 } });
await axeCheck(page, 'preparat cu cadranul Mignon');

await page.click('button:has-text("Salvează preparatul")');
await page.waitForFunction(() => !location.hash.startsWith('#/brew/new'));
const saved = await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  return new Promise((res) => { const r = db.transaction('brews').objectStore('brews').getAll(); r.onsuccess = () => res(r.result); });
});
check('preparatul salvat cu gradul de pe cadran', saved.length === 1 && saved[0].grind === '19.5' && saved[0].grinderId === 'g1', JSON.stringify(saved.map((x) => x.grind)));

// ---------- Echipament ----------
await page.goto(BASE + '#/grinder/g1');
await page.waitForSelector('[aria-label="Cadran"]');
check('Mignon: „Cu cadran gradat” ales, 20 de numere, 3 liniuțe', (await text('[aria-label="Cadran"] .active')) === 'Cu cadran gradat' && (await page.inputValue('.field:has-text("Numere pe cadran") input')) === '20' && (await page.inputValue('.field:has-text("Liniuțe între numere") input')) === '3');
check('hinturile: de la 0 la 19, pas de 0,25', (await text('.field:has-text("Numere pe cadran") .field-hint')) === 'de la 0 la 19' && (await text('.field:has-text("Liniuțe între numere") .field-hint')) === 'pas de 0,25');
await page.fill('.field:has-text("Numere pe cadran") input', '1');
await page.click('button:has-text("Salvează modificările")');
check('cadran cu un singur număr: refuzat', (await text('.error')).includes('între 2 și 100'));
await page.fill('.field:has-text("Numere pe cadran") input', '12');
await page.fill('.field:has-text("Liniuțe între numere") input', '1');
check('hint actualizat: pas de 0,5', (await text('.field:has-text("Liniuțe între numere") .field-hint')) === 'pas de 0,5');
await page.click('button:has-text("Salvează modificările")');
await page.waitForFunction(() => location.hash === '#/gear');
await page.goto(BASE + '#/brew/new');
await page.click('[aria-label="Metodă"] button:has-text("Espresso")');
await page.selectOption('.field:has-text("Râșniță") select', 'g1');
await tape.waitFor();
await tape.focus();
await page.keyboard.press('End');
check('cadranul cu 12 numere și o liniuță: End = 11,5', (await grindInput.inputValue()) === '11.5');

await page.goto(BASE + '#/grinder/g1');
await page.click('[aria-label="Cadran"] button:has-text("Doar numărul")');
check('„Doar numărul” ascunde câmpurile cadranului', (await page.locator('.field:has-text("Numere pe cadran")').count()) === 0);
await page.click('button:has-text("Salvează modificările")');
await page.waitForFunction(() => location.hash === '#/gear');
await page.goto(BASE + '#/brew/new');
await page.click('[aria-label="Metodă"] button:has-text("Espresso")');
await page.selectOption('.field:has-text("Râșniță") select', 'g1');
check('Mignon fără cadran, la alegerea ta: doar căsuța', (await tape.count()) === 0);

await page.goto(BASE + '#/grinder/new');
await page.waitForSelector('[aria-label="Cadran"]');
check('râșniță nouă: fără cadran', (await text('[aria-label="Cadran"] .active')) === 'Doar numărul');
await page.fill('.field:has-text("Nume") input', 'Eureka Mignon Silenzio');
check('numele Mignon propune cadranul', (await text('[aria-label="Cadran"] .active')) === 'Cu cadran gradat');
await axeCheck(page, 'râșniță cu cadran');

await b.close();
done(errors);
