// Parcurge aplicația; pică dacă un pas nu merge sau apare o eroare în pagină.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const log = (...a) => console.log('•', ...a);
const vals = async () => ({
  dose: await page.inputValue('input[aria-label="doza"]'),
  water: await page.inputValue('input[aria-label="apa"]').catch(() => '-'),
  yield: await page.inputValue('input[aria-label="yield"]'),
  temp: await page.inputValue('input[aria-label="temperatura"]'),
  time: (await page.locator('.duration input').evaluateAll((els) => els.map((e) => e.value))).join(':'),
});
await page.goto(BASE);
await page.waitForSelector('.auth');
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');

// pagina de rețete
await page.goto(BASE + '#/gear');
await page.click('a:has-text("Rețete pentru fiecare metodă")');
await page.waitForSelector('.recipe-card');
const counts = {};
for (const t of ['V60', 'AeroPress', 'French press', 'Espresso', 'Moka']) {
  await page.click(`.chips .chip:has-text("${t}")`);
  await page.waitForTimeout(100);
  counts[t] = await page.locator('.recipe-card').count();
}
log('recipes per method:', counts);
await page.click('.chips .chip:has-text("AeroPress")');
await page.screenshot({ path: 'r1-page.png' });

// cafea
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// formular: V60 → Kasuya
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("V60")');
await page.waitForTimeout(150);
log('button:', (await page.textContent('.recipes-btn')).trim());
await page.click('.recipes-btn');
await page.waitForSelector('.sheet .recipe-card');
log('sheet cards:', await page.locator('.sheet .recipe-card').count(), '| body scroll locked:', await page.evaluate(() => document.body.style.overflow));
await page.screenshot({ path: 'r2-sheet.png' });
await page.click('.sheet .recipe-card:has-text("Tetsu Kasuya 4:6") button:has-text("Folosește")');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.waitForSelector('.chosen-recipe');
log('after Kasuya:', JSON.stringify(await vals()), '| sheet closed:', !(await page.isVisible('.sheet')));
await page.screenshot({ path: 'r3-chosen.png' });
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-row');
log('journal row meta:', (await page.textContent('.brew-meta')).trim());

// editare: rețeta rămâne
await page.click('.brew-row');
await page.waitForSelector('.chosen-recipe');
log('edit shows recipe:', (await page.textContent('.chosen-recipe h3')).trim());

// espresso turbo, apoi schimbare pe V60 golește rețeta
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("Espresso")');
await page.waitForTimeout(150);
await page.click('.recipes-btn');
await page.click('.sheet .recipe-card:has-text("Turbo shot") button');
log('after Turbo:', JSON.stringify(await vals()));
await page.click('.chips button:has-text("V60")');
await page.waitForTimeout(150);
log('switch to V60 clears recipe:', !(await page.isVisible('.chosen-recipe')));

// French cold brew: temperatura și timpul se golesc
await page.click('.chips button:has-text("French")');
await page.waitForTimeout(150);
await page.click('.recipes-btn');
await page.click('.sheet .recipe-card:has-text("Cold brew") button');
log('after Cold brew:', JSON.stringify(await vals()));
// închidere cu Escape
await page.click('.recipes-btn');
await page.keyboard.press('Escape');
log('Escape closes sheet:', !(await page.isVisible('.sheet')));

// din pagina de rețete: Prepară
await page.goto(BASE + '#/recipes/espresso');
await page.click('.recipe-card:has-text("Allongé") a:has-text("Prepară")');
await page.waitForSelector('.chosen-recipe');
log('from page, Allongé:', JSON.stringify(await vals()), '| method active:', (await page.textContent('.chips .chip.active')).trim());
// dark mode look
await page.emulateMedia({ colorScheme: 'dark' });
await page.screenshot({ path: 'r4-dark.png' });
log('errors:', errors.length ? errors : 'none');
await b.close();
if (errors.length) {
  console.log('FAIL erori în pagină');
  process.exit(1);
}
console.log('ALL PASSED');
