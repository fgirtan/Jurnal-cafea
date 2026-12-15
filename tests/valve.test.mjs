import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
let fails = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'PASS' : 'FAIL', label, extra); if (!ok) fails++; };
const dur = async (label) => (await page.locator(`.duration[aria-label="${label}"] input`).evaluateAll((els) => els.map((e) => e.value))).join(':');
const setDur = async (label, m, s) => {
  await page.fill(`.duration[aria-label="${label}"] input[aria-label="Minute"]`, m);
  await page.fill(`.duration[aria-label="${label}"] input[aria-label="Secunde"]`, s);
};
const methodChip = (name) => page.locator('.chips[aria-label="Metodă"]').getByRole('button', { name, exact: true });
const pickRecipe = async (name) => {
  await page.click('.recipes-btn');
  await page.waitForSelector('.sheet .recipe-card');
  await page.locator('.sheet .recipe-card', { has: page.locator('h3', { hasText: name }) }).first().locator('button:has-text("Folosește")').click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  await page.waitForSelector('.chosen-recipe');
};
const newBrew = async () => {
  await page.goto(BASE + '#/');
  await page.goto(BASE + '#/brew/new');
  await page.waitForSelector('input[aria-label="doza"]');
  await page.waitForTimeout(200);
};
const save = async () => {
  await page.click('button:has-text("Salvează preparatul"), button:has-text("Salvează modificările")');
};

await page.goto(BASE);
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');
await page.goto(BASE + '#/method/new?type=switch');
await page.click('button:has-text("Salvează metoda")');
await page.waitForSelector('.gear-list');
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// V60 nu are supapă
await newBrew();
await methodChip('V60').click();
await page.waitForTimeout(200);
check('V60: fără câmpurile supapei', !(await page.isVisible('.valve')));
check('V60: fără rândul „Imersie”', !(await page.isVisible('[aria-label="Data viitoare: imersie"]')));

// Switch: câmpurile, apoi Kasuya le completează
await methodChip('V60 Switch').click();
await page.waitForTimeout(200);
check('Switch: câmpurile supapei', await page.isVisible('.valve'));
check('Switch: rândul „Imersie” la Data viitoare', await page.isVisible('[aria-label="Data viitoare: imersie"]'));
await pickRecipe('Tetsu Kasuya, hibrid');
const k = { close: await dur('Închizi supapa la'), open: await dur('Cât stă la infuzat'), temp: await page.inputValue('input[aria-label="temperatura la imersie"]'), total: (await page.locator('.timer .duration input').evaluateAll((els) => els.map((e) => e.value))).join(':') };
check('Kasuya: închizi 1:15, stă 30 s, 70°C la imersie, total 3:00', k.close === '1:15' && k.open === ':30' && k.temp === '70' && k.total === '3:0', JSON.stringify(k));
check('Kasuya: 160 g cu supapa închisă, din pașii rețetei', (await page.inputValue('input[aria-label="apa turnată cu supapa închisă"]')) === '160');
check('rezumatul imersiei', (await page.textContent('.valve-sum'))?.trim() === 'Imersie 160 g, 30 s (1:15–1:45)', await page.textContent('.valve-sum'));
const facts = await page.locator('.chosen-recipe .recipe-facts span').allTextContents();
check('rețeta arată supapa', facts.includes('Imersie 30 s (1:15–1:45) · 70°C la imersie'), JSON.stringify(facts));
await page.locator('.valve').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'v1-valve.png' });

// validare: imersie de 0 s
await setDur('Cât stă la infuzat', '0', '0');
await save();
check('eroare dacă deschizi înainte să închizi', (await page.textContent('.error'))?.includes('Supapa se deschide după'), await page.textContent('.error').catch(() => ''));
await setDur('Cât stă la infuzat', '0', '30');
await page.locator('[aria-label="Data viitoare: imersie"] button', { hasText: '+15 s' }).click();
await save();
await page.waitForSelector('.brew-row');
const tag = await page.locator('.brew-row').first().locator('.puck-tag').allTextContents();
check('jurnalul arată supapa', tag.includes('Imersie 160 g, 30 s (1:15–1:45) · 70°C la imersie'), JSON.stringify(tag));
check('jurnalul arată turnările', tag.includes('2 turnări: 60 + 60 g'), JSON.stringify(tag));
await page.screenshot({ path: 'v2-journal.png' });

// următorul: pornește de la ultimul și aplică +15 s imersie
await newBrew();
check('pornește cu supapa de data trecută', (await dur('Închizi supapa la')) === '1:15' && (await dur('Cât stă la infuzat')) === ':30');
check('cardul: „+15 s imersie”', (await page.locator('.next-plan .next-items span').allTextContents()).includes('+15 s imersie'));
await page.click('.next-plan button:has-text("Aplică")');
await page.waitForTimeout(200);
check('Aplică: stă 45 s', (await dur('Cât stă la infuzat')) === ':45', await dur('Cât stă la infuzat'));
check('rezumat după aplicare', (await page.textContent('.valve-sum'))?.trim() === 'Imersie 160 g, 45 s (1:15–2:00)', await page.textContent('.valve-sum'));
// mut închiderea: imersia rămâne de 45 s
await setDur('Închizi supapa la', '1', '30');
check('închiderea mutată, imersia la fel', (await dur('Cât stă la infuzat')) === ':45' && (await page.textContent('.valve-sum'))?.trim() === 'Imersie 160 g, 45 s (1:30–2:15)', await page.textContent('.valve-sum'));

// „De la început” și o rețetă de imersie
await pickRecipe('Imersie simplă (rețeta Hario)');
check('Hario: închisă de la început, stă 2:00, fără temperatură separată', (await dur('Închizi supapa la')) === ':0' && (await dur('Cât stă la infuzat')) === '2:0' && (await page.inputValue('input[aria-label="temperatura la imersie"]')) === '');
check('chip-ul „De la început” e activ', (await page.getAttribute('.valve-row .chip', 'aria-pressed')) === 'true');
check('rezumat: „Imersie 240 g, 2:00”', (await page.textContent('.valve-sum'))?.trim() === 'Imersie 240 g, 2:00', await page.textContent('.valve-sum'));
await pickRecipe('Supapa mereu deschisă');
check('„Supapa mereu deschisă” golește câmpurile', (await dur('Închizi supapa la')) === ':' && (await dur('Cât stă la infuzat')) === ':' && (await page.inputValue('input[aria-label="apa turnată cu supapa închisă"]')) === '' && !(await page.isVisible('.valve-sum')));
await page.click('.valve-row .chip');
await page.waitForTimeout(200);
const fromStart = [await dur('Închizi supapa la'), (await page.textContent('.valve-sum').catch(() => ''))?.trim()];
check('„De la început” pune 0:00', fromStart[0] === ':0' && fromStart[1] === 'Supapa închisă de la început', JSON.stringify(fromStart));

// rețeta mea păstrează supapa
await pickRecipe('Imersie simplă (rețeta Hario)');
await setDur('Cât stă la infuzat', '2', '30');
const diff = (await page.textContent('.save-recipe p'))?.trim();
check('schimbarea supapei apare la „ai schimbat”', diff?.includes('deschiderea supapei 2:00 → 2:30'), diff);
await page.click('.save-recipe [role="switch"]');
await page.fill('.save-recipe label.field:has-text("Numele rețetei") input', 'Hario 2:30');
await save();
await page.waitForSelector('.brew-row');
await page.goto(BASE + '#/recipes/switch');
await page.waitForSelector('.own-recipes .recipe-card');
const ownFacts = await page.locator('.own-recipes .recipe-card').first().locator('.recipe-facts span').allTextContents();
check('rețeta ta are imersia 2:30', ownFacts.includes('Imersie 240 g, 2:30'), JSON.stringify(ownFacts));
await page.locator('.own-recipes .recipe-card').first().locator('a:has-text("Modifică")').click();
await page.waitForSelector('h1:has-text("Rețeta mea")');
check('editorul are supapa', (await dur('Închizi supapa la')) === ':0' && (await dur('Cât stă la infuzat')) === '2:30');
await setDur('Închizi supapa la', '0', '30');
await page.click('button:has-text("Salvează modificările")');
await page.waitForSelector('.own-recipes .recipe-card');
const ownFacts2 = await page.locator('.own-recipes .recipe-card').first().locator('.recipe-facts span').allTextContents();
check('editorul salvează supapa: imersia rămâne 2:30, apa rămâne', ownFacts2.includes('Imersie 240 g, 2:30 (0:30–3:00)'), JSON.stringify(ownFacts2));
await page.screenshot({ path: 'v3-recipes.png' });

// fișa cafelei
await page.goto(BASE + '#/coffees');
await page.click('text=Huila');
await page.waitForSelector('.hero-name');
check('fișa cafelei arată supapa', (await page.textContent('main'))?.includes('Imersie 160 g, 30 s (1:15–1:45)'));

check('fără erori în pagină', errors.length === 0, JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
