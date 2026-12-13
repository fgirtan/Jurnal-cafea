// Arhiva de echipament, jurnalul pe pagini, mutarea rețetelor și accesibilitatea (axe) pe ecranele principale.
import { chromium, devices } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BASE, check, done } from './lib.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const deNum = (n) => (n % 100 >= 20 || (n % 100 === 0 && n > 0) ? `${n} de` : String(n));
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');

// Date: 2 cafele, 2 râșnițe (una folosită), 100 de preparate pe 50 de zile, o rețetă a ta pe V60.
const ids = await page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea', 2); r.onsuccess = () => res(r.result); });
  const methods = await new Promise((res) => { const r = db.transaction('methods').objectStore('methods').getAll(); r.onsuccess = () => res(r.result); });
  const v60 = methods.find((m) => m.type === 'v60');
  const esp = methods.find((m) => m.type === 'espresso');
  const tx = db.transaction(['coffees', 'grinders', 'brews', 'methods'], 'readwrite');
  const now = Date.now();
  const coffee = (id, name) => ({ id, brand: 'Proba', name, origin: 'Etiopia', region: '', producer: '', process: 'Washed', varietal: '', roastLevel: '', roastDate: '', altitude: '', tastingNotes: '', weight: '250', comments: '', finished: false, createdAt: now });
  tx.objectStore('coffees').put(coffee('c1', 'Guji'));
  tx.objectStore('coffees').put(coffee('c2', 'Huila'));
  tx.objectStore('grinders').put({ id: 'g1', name: 'Comandante', type: 'manual', scale: 'clicuri', step: 1, notes: '', createdAt: now });
  tx.objectStore('grinders').put({ id: 'g2', name: 'Timemore', type: 'manual', scale: 'clicuri', step: 1, notes: '', createdAt: now + 1 });
  tx.objectStore('methods').put({ ...v60, recipes: [{ id: 'my-r1', name: 'V60-ul meu', dose: 15, water: 250, grind: 'mediu', steps: '', createdAt: now }] });
  for (let i = 0; i < 100; i++) {
    const m = i % 2 ? v60 : esp;
    tx.objectStore('brews').put({ id: `b${i}`, coffeeId: i % 3 ? 'c1' : 'c2', methodId: m.id, grinderId: 'g1', grind: '24', dose: 15, water: m.type === 'v60' ? 250 : null, yield: m.type === 'v60' ? null : 36, time: 30, temp: 93, rating: 3, taste: 0, flavors: [], notes: '', date: now - Math.floor(i / 2) * 86400000 - i * 1000, createdAt: now - i });
  }
  await new Promise((r) => (tx.oncomplete = r));
  return { v60: v60.id, esp: esp.id };
});
await page.reload();
await page.waitForSelector('.brew-row');

// ---------- Jurnalul pe pagini ----------
const rows = () => page.locator('.brew-row').count();
const first = await rows();
check('jurnalul arată întâi ~40 de preparate, cu zile întregi', first >= 40 && first <= 41, String(first));
check('butonul „Mai vechi” spune câte mai sunt', (await text('.more-btn')) === `Mai vechi (încă ${deNum(100 - first)} preparate)`, await text('.more-btn'));
await page.click('.more-btn');
check('„Mai vechi” aduce încă 80: aici, restul de 60, fără alt buton', (await rows()) === 100 && !(await page.isVisible('.more-btn')), String(await rows()));
await page.click('.chips .chip:has-text("V60")');
check('filtrul pornește din nou de la prima pagină', (await rows()) <= 41 && (await rows()) >= 40, String(await rows()));
await page.click('.chips .chip:has-text("Toate")');

// ---------- Arhivarea unei râșnițe ----------
await page.goto(BASE + '#/grinder/g2');
check('râșniță nefolosită: se poate șterge, fără arhivare', (await page.isVisible('button:has-text("Șterge râșnița")')) && !(await page.isVisible('button:has-text("Arhivează")')));
await page.goto(BASE + '#/grinder/g1');
check('râșniță folosită: „Arhivează”, nu „Șterge”', (await page.isVisible('button:has-text("Arhivează râșnița")')) && !(await page.isVisible('button:has-text("Șterge")')));
check('explică ce rămâne', (await text('.form-actions')).includes('cele 100 de preparate vechi o arată în continuare'), await text('.form-actions'));
await page.click('button:has-text("Arhivează râșnița")');
await page.waitForSelector('.gear-section');
check('Echipament: râșnița nu mai e în listă', !(await page.locator('.gear-section').first().textContent()).includes('Comandante'));
check('Echipament: „Arată arhiva (1)”', (await text('.archive .link-btn')) === 'Arată arhiva (1)');
await page.click('.archive .link-btn');
check('arhiva o arată, cu preparatele ei', (await text('.archive .gear-list')).includes('Comandante') && (await text('.archive .gear-list')).includes('100 de preparate'));
await page.goto(BASE);
check('jurnalul arată în continuare râșnița arhivată', (await text('.brew-row')).includes('Comandante'));
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.brew-form');
const grinderOpts = await page.locator('.field:has-text("Râșniță") select option').allTextContents();
check('preparat nou: râșnița arhivată nu e propusă', !grinderOpts.some((o) => o.includes('Comandante')), JSON.stringify(grinderOpts));
check('preparat nou: propune râșnița din listă, fără treapta celeilalte', (await page.inputValue('.field:has-text("Râșniță") select')) === 'g2' && (await page.inputValue('input[aria-label="gradul de râșnire"]')) === '');
await page.goto(BASE + '#/brew/b1');
await page.waitForSelector('.brew-form');
check('preparat vechi: râșnița arhivată apare, marcată', (await page.locator('.field:has-text("Râșniță") select option:checked').textContent()).includes('arhivată'));
await page.goto(BASE + '#/grinder/g1');
check('râșniță arhivată: banda cu „Readu în listă” și „Șterge definitiv”', (await page.isVisible('.archived-note button:has-text("Readu în listă")')) && (await page.isVisible('button:has-text("Șterge definitiv")')));
await page.click('button:has-text("Readu în listă")');
await page.waitForSelector('.gear-section');
check('readusă în listă', (await page.locator('.gear-section').first().textContent()).includes('Comandante') && !(await page.isVisible('.archive')));

// ---------- Arhivarea unei metode ----------
await page.goto(BASE + `#/method/${ids.v60}`);
check('metodă cu preparate și rețetă: „Arhivează metoda”, fără ștergere', (await page.isVisible('button:has-text("Arhivează metoda")')) && !(await page.isVisible('button:has-text("Șterge")')));
check('spune ce rămâne', (await text('.form-actions')).includes('Cele 50 de preparate și rețeta ta rămân în jurnal.'), await text('.form-actions'));
await page.click('button:has-text("Arhivează metoda")');
await page.waitForSelector('.gear-section');
check('Echipament: V60 nu mai e printre metode', !(await page.locator('.gear-section').nth(1).locator('.gear-name').allTextContents()).includes('V60'));
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.brew-form');
const chips = await page.locator('.chips[aria-label="Metodă"] .chip').allTextContents();
check('preparat nou: V60 nu mai e printre metode', !chips.includes('V60'), JSON.stringify(chips));
await page.goto(BASE + '#/coffee/c1');
check('pagina cafelei păstrează istoricul pe V60', (await page.locator('.method-history h3').allTextContents()).includes('V60'));
await page.goto(BASE + '#/recipes/v60');
check('rețeta ta rămâne la Rețete', (await text('main')).includes('V60-ul meu'));
await page.goto(BASE + `#/method/${ids.v60}`);
check('metodă arhivată cu preparate: rămâne în arhivă, fără ștergere', (await text('.form-actions')).includes('rămâne în arhivă') && !(await page.isVisible('button:has-text("Șterge")')));
await page.click('button:has-text("Readu în listă")');
await page.waitForSelector('.gear-section');
check('V60 readus', (await page.locator('.gear-section').nth(1).locator('.gear-name').allTextContents()).includes('V60'));

// ---------- Accesibilitate: contrast și structură, luminos și întunecat ----------
const screens = [['Jurnal', '#/'], ['Cafele', '#/coffees'], ['Cafea nouă', '#/coffee/new'], ['Cafea', '#/coffee/c1'], ['Preparat nou', '#/brew/new'],
  ['Echipament', '#/gear'], ['Rețete', '#/recipes/v60'], ['Întreținere', '#/care'], ['Setări', '#/settings']];
for (const scheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: scheme });
  for (const [name, hash] of screens) {
    await page.goto(BASE + hash);
    await page.waitForTimeout(300);
    await page.addScriptTag({ content: axe });
    const bad = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] });
      return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical' || v.id === 'empty-heading')
        .map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0].target.join(' ')}`);
    });
    check(`axe ${scheme}: ${name}`, bad.length === 0, bad.join(' | '));
  }
}

// ---------- Ecran îngust ----------
await page.emulateMedia({ colorScheme: 'light' });
await page.setViewportSize({ width: 320, height: 640 });
for (const [name, hash] of screens) {
  await page.goto(BASE + hash);
  await page.waitForTimeout(200);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`320 px: ${name} nu iese din ecran`, over <= 0, `${over}px`);
}

await b.close();
done(errors);
