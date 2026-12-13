import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'PASS' : 'FAIL', label, extra); if (!ok) fails++; };
const vals = async () => ({
  dose: await page.inputValue('input[aria-label="doza"]'),
  water: await page.inputValue('input[aria-label="apa"]').catch(() => '-'),
  temp: await page.inputValue('input[aria-label="temperatura"]'),
  time: (await page.locator('.duration[aria-label="Durată"] input').evaluateAll((els) => els.map((e) => e.value))).join(':'),
});
const methodChip = (name) => page.locator('.chips[aria-label="Metodă"]').getByRole('button', { name, exact: true });

await page.goto(BASE);
await page.waitForSelector('.auth');
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');

// Echipament: Switch-ul nu e adăugat singur, doar propus
await page.goto(BASE + '#/gear');
await page.waitForSelector('.gear-list');
const kinds = await page.locator('.gear-list .gear-kind').allTextContents();
check('Switch nu e printre metodele de start', !kinds.includes('V60 Switch'), JSON.stringify(kinds));
check('propunerea apare', await page.isVisible('a.link-btn:has-text("Ai și un V60 Switch?")'));
check('„standard care lipsesc” nu apare (toate standard există)', !(await page.isVisible('button:has-text("metodele standard")')));
await page.screenshot({ path: 's1-gear.png' });

// Rețete: chip-ul V60 Switch există; fără metodă → îndemn spre formular
await page.goto(BASE + '#/recipes/switch');
await page.waitForSelector('.recipe-card');
const chips = await page.locator('.chips[aria-label="Metodă"] .chip').allTextContents();
check('chip-uri rețete', JSON.stringify(chips) === JSON.stringify(['Espresso', 'V60', 'V60 Switch', 'AeroPress', 'French press', 'Moka']), JSON.stringify(chips));
check('15 rețete Switch', (await page.locator('.recipe-card').count()) === 15);
const status = (await page.textContent('.status'))?.trim();
check('îndemn „Ai un V60 Switch?”', status?.startsWith('Ai un V60 Switch? Adaugă-l în Echipament'), status);
check('link spre formular cu tipul', (await page.getAttribute('.status a', 'href')) === '#/method/new?type=switch');
check('fără butoane Prepară', (await page.locator('.recipe-card a:has-text("Prepară")').count()) === 0);
await page.screenshot({ path: 's2-recipes-none.png' });

// V60 fără metodă: textul vechi, dar link direct
await page.goto(BASE + '#/recipes/bogus');
await page.waitForSelector('.recipe-card');
check('tip necunoscut → V60', (await page.textContent('.chips .chip.active'))?.trim() === 'V60');

// adăugare din propunere
await page.goto(BASE + '#/gear');
await page.click('a.link-btn:has-text("Ai și un V60 Switch?")');
await page.waitForSelector('h1:has-text("Metodă nouă")');
const active = (await page.textContent('[aria-label="Tip metodă"] [aria-checked="true"]'))?.trim();
check('tipul V60 Switch e preselectat', active === 'V60 Switch', active);
const f = async (label) => page.inputValue(`.field:has(.field-label:text-is("${label}")) input`).catch(() => '?');
check('valori de pornire', (await f('Doză')) === '15' && (await f('Apă')) === '250', `${await f('Doză')} / ${await f('Apă')}`);
check('placeholder nume', (await page.getAttribute('.field:has-text("Nume") input', 'placeholder')) === 'V60 Switch');
check('fără „Sitele tale”', !(await page.isVisible('text=Sitele tale')));
await page.screenshot({ path: 's3-form.png' });
await page.click('button:has-text("Salvează metoda")');
await page.waitForSelector('.gear-list');
const kinds2 = await page.locator('.gear-list .gear-kind').allTextContents();
check('Switch în listă', kinds2.includes('V60 Switch'), JSON.stringify(kinds2));
check('propunerea dispare', !(await page.isVisible('a.link-btn:has-text("Ai și un V60 Switch?")')));
check('V60 rămâne separat', kinds2.includes('V60'));
await page.screenshot({ path: 's4-gear-after.png' });

// rețetele Switch acum au „Prepară”
await page.goto(BASE + '#/recipes/switch');
await page.waitForSelector('.recipe-card');
check('fără îndemn după adăugare', !(await page.isVisible('.status')));
check('Prepară pe fiecare rețetă', (await page.locator('.recipe-card a:has-text("Prepară")').count()) === 15);

// cafea
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// preparat cu Switch, rețeta Kasuya
await page.goto(BASE + '#/brew/new');
await methodChip('V60 Switch').click();
await page.waitForTimeout(150);
const btn = (await page.textContent('.recipes-btn'))?.trim();
check('butonul de rețete', btn?.includes('Rețete V60 Switch (15)'), btn);
await page.click('.recipes-btn');
await page.waitForSelector('.sheet .recipe-card');
check('foaia arată rețetele Switch', (await page.textContent('#sheet-title'))?.trim() === 'Rețete V60 Switch' && (await page.locator('.sheet .recipe-card').count()) === 15);
await page.screenshot({ path: 's5-sheet.png' });
await page.click('.sheet .recipe-card:has-text("Tetsu Kasuya, hibrid") button:has-text("Folosește")');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.waitForSelector('.chosen-recipe');
const v = await vals();
check('Kasuya completează formularul', v.dose === '20' && v.water === '280' && v.temp === '90' && v.time === '3:0', JSON.stringify(v));
await page.screenshot({ path: 's6-chosen.png', fullPage: false });

// schimbare pe V60: rețeta Switch nu rămâne, iar foaia V60 nu are rețete Switch
await methodChip('V60').click();
await page.waitForTimeout(150);
check('pe V60 rețeta Switch se golește', !(await page.isVisible('.chosen-recipe')));
await page.click('.recipes-btn');
await page.waitForSelector('.sheet .recipe-card');
check('foaia V60 fără rețete Switch', (await page.locator('.sheet .recipe-card:has-text("supapa")').count()) === 0 && (await page.locator('.sheet .recipe-card').count()) === 15);
await page.keyboard.press('Escape');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.waitForTimeout(200);

// înapoi pe Switch, Kasuya și salvăm
await methodChip('V60 Switch').click();
await page.waitForTimeout(150);
await page.click('.recipes-btn');
await page.click('.sheet .recipe-card:has-text("Tetsu Kasuya, hibrid") button:has-text("Folosește")');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-row');
const meta = (await page.textContent('.brew-row'))?.trim();
check('jurnalul arată V60 Switch', meta?.includes('V60 Switch'), meta);
await page.screenshot({ path: 's7-journal.png' });

// un nou preparat Switch pornește de la ultimul
await page.goto(BASE + '#/brew/new');
await methodChip('V60 Switch').click();
await page.waitForTimeout(200);
const v2 = await vals();
check('următorul Switch pornește de la ultimul', v2.dose === '20' && v2.water === '280', JSON.stringify(v2));

// cold brew: temperatura și timpul se golesc
await page.click('.recipes-btn');
await page.click('.sheet .recipe-card:has-text("Cold brew peste noapte") button:has-text("Folosește")');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.waitForSelector('.chosen-recipe');
const v3 = await vals();
check('cold brew golește temperatura și timpul', v3.temp === '' && v3.time === ':' || v3.time === '', JSON.stringify(v3));

// fișa cafelei grupează pe metodă
await page.goto(BASE + '#/coffees');
await page.click('text=Huila');
await page.waitForSelector('.hero-name');
const detail = await page.textContent('main');
check('fișa cafelei arată V60 Switch', detail?.includes('V60 Switch'));

// ?type= cu valori ciudate
await page.goto(BASE + '#/method/new?type=toString');
await page.waitForSelector('h1:has-text("Metodă nouă")');
check('?type=toString → V60', (await page.textContent('[aria-label="Tip metodă"] [aria-checked="true"]'))?.trim() === 'V60');
await page.goto(BASE + '#/method/new?type=aeropress');
await page.waitForSelector('h1:has-text("Metodă nouă")');
check('?type=aeropress → AeroPress', (await page.textContent('[aria-label="Tip metodă"] [aria-checked="true"]'))?.trim() === 'AeroPress');

// dark mode, o privire
await page.emulateMedia({ colorScheme: 'dark' });
await page.goto(BASE + '#/recipes/switch');
await page.waitForSelector('.recipe-card');
await page.screenshot({ path: 's8-dark.png' });

check('fără erori în pagină', errors.length === 0, JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
