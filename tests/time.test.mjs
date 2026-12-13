// Parcurge aplicația; pică dacă un pas nu merge sau apare o eroare în pagină.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const log = (...a) => console.log('•', ...a);
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['iPhone 13'] });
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

const mins = 'input[aria-label="Minute"]', secs = 'input[aria-label="Secunde"]';
const read = async () => [await page.inputValue(mins), await page.inputValue(secs)];

await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("V60")');
log('V60 defaults min/s:', await read(), 'inputmode:', await page.getAttribute(secs, 'inputmode'));
await page.fill(mins, '3');
await page.fill(secs, '5');
await page.click('.cherries.input button[aria-label="4 din 5"]');
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-list');
log('journal recipe:', (await page.textContent('.recipe')).replace(/\s+/g, ' '));

// espresso: only seconds, then 75s typed in seconds box normalizes on blur
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("Espresso")');
log('espresso defaults:', await read());
await page.fill(mins, '');
await page.fill(secs, '75');
await page.locator(mins).focus();
log('after typing 75 s and blur:', await read());
await page.fill(mins, '');
await page.fill(secs, '27');
// timer
await page.click('button:has-text("Cronometru")');
await page.waitForTimeout(1500);
log('live:', await page.textContent('.timer-live'));
await page.screenshot({ path: 'time-running.png' });
await page.click('button:has-text("Oprește")');
log('after stop:', await read());
await page.fill(secs, '29');
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-list');
log('first row recipe:', (await page.textContent('.brew-row .recipe')).replace(/\s+/g, ' '));

// edit existing v60 brew shows 3 / 5
await page.click('.brew-row >> nth=1');
await page.waitForSelector('.brew-form');
log('edit v60:', await read());
// "Folosește" from previous in a new brew
await page.goto(BASE + '#/brew/new');
await page.click('.chips button:has-text("V60")');
log('new v60 prefilled from last:', await read());
await page.screenshot({ path: 'time-form.png' });

// method form
await page.goto(BASE + '#/method/new');
await page.click('button[role=radio]:has-text("French press")');
log('method french default:', await read());
await page.fill(mins, '4');
await page.fill(secs, '30');
await page.fill('.field:has-text("Nume") input', 'French 4:30');
await page.click('button:has-text("Salvează metoda")');
await page.waitForSelector('text=French 4:30');
log('gear row:', (await page.textContent('.gear-row:has-text("French 4:30")')).replace(/\s+/g, ' '));
log('errors:', errors.length ? errors : 'none');
await b.close();
if (errors.length) {
  console.log('FAIL erori în pagină');
  process.exit(1);
}
console.log('ALL PASSED');
