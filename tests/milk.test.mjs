// Parcurge aplicația; pică dacă un pas nu merge sau apare o eroare în pagină.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const log = (...a) => console.log('•', ...a);
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
// Scris înainte de conturi: pornește direct în modul fără cont.
await ctx.addInitScript(() => localStorage.setItem('mode', 'local'));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

log('touch-action html/button:', await page.evaluate(() => [getComputedStyle(document.documentElement).touchAction, getComputedStyle(document.querySelector('button')).touchAction]));

await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("Espresso")');
await page.waitForTimeout(200);
log('milk section visible:', await page.isVisible('.milk'));
await page.click('.milk button[role=radio]:has-text("Cu lapte")');
await page.click('.milk .chip:has-text("Flat white")');
log('amount after Flat white:', await page.inputValue('input[aria-label="cantitatea de lapte"]'));
await page.click('.milk .chip:has-text("Cappuccino")');
log('amount after Cappuccino:', await page.inputValue('input[aria-label="cantitatea de lapte"]'));
await page.click('.milk .chip:has-text("Ovăz")');
await page.click('.flavor-chips .chip:has-text("Dulce")');
await page.click('.flavor-chips .chip:has-text("Fructat")');
await page.fill('input[aria-label="Alt gust"]', 'piersică');
await page.click('.add-flavor button');
await page.click('.taste-scale button:has-text("Echilibrat")');
await page.click('.cherries.input button[aria-label="5 din 5"]');
await page.screenshot({ path: 'milk-form.png', fullPage: true });
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-list');
log('journal row:', (await page.textContent('.brew-row')).replace(/\s+/g, ' '));
await page.screenshot({ path: 'milk-journal.png' });

// V60 has no milk section
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("V60")');
await page.waitForTimeout(200);
log('V60 milk visible:', await page.isVisible('.milk'), 'custom flavor offered again:', await page.isVisible('.flavor-chips .chip:has-text("piersică")'));
// new espresso prefilled with milk from last
await page.click('.chips button:has-text("Espresso")');
await page.waitForTimeout(200);
log('espresso prefill milk on / drink:', await page.isVisible('.milk .chip.active:has-text("Cappuccino")'), await page.inputValue('input[aria-label="cantitatea de lapte"]').catch(() => '-'));

// coffee detail history shows milk + flavors
await page.goto(BASE + '#/coffees');
await page.click('.coffee-card');
await page.waitForSelector('.method-history');
log('history:', (await page.textContent('.method-history')).replace(/\s+/g, ' '));
await page.screenshot({ path: 'milk-detail.png', fullPage: true });

// double-tap on a stepper button should not zoom
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.stepper');
const before = await page.evaluate(() => window.visualViewport.scale);
const box = await page.locator('button[aria-label="Crește doza"]').boundingBox();
await page.touchscreen.tap(box.x + 10, box.y + 10);
await page.touchscreen.tap(box.x + 10, box.y + 10);
await page.waitForTimeout(400);
log('viewport scale before/after double tap:', before, await page.evaluate(() => window.visualViewport.scale));
log('errors:', errors.length ? errors : 'none');
await b.close();
if (errors.length) {
  console.log('FAIL erori în pagină');
  process.exit(1);
}
console.log('ALL PASSED');
