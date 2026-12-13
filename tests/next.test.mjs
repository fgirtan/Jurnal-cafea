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
const val = (l) => page.inputValue(`input[aria-label="${l}"]`);
const vals = async () => ({
  grind: await val('gradul de râșnire'),
  dose: await val('doza'),
  water: await val('apa').catch(() => '-'),
  temp: await val('temperatura'),
});
const methodChip = (name) => page.locator('.chips[aria-label="Metodă"]').getByRole('button', { name, exact: true });
const nextBtn = (row, text) => page.locator(`[aria-label="Data viitoare: ${row}"] button`, { hasText: text });
const grinderSelect = () => page.locator('label.field:has(.field-label:text-is("Râșniță")) select');
const save = async () => {
  await page.click('button:has-text("Salvează preparatul"), button:has-text("Salvează modificările")');
  await page.waitForSelector('.brew-row');
};
const newBrew = async () => {
  await page.goto(BASE + '#/');
  await page.goto(BASE + '#/brew/new');
  await page.waitForSelector('input[aria-label="doza"]');
  await page.waitForTimeout(150);
};
const pickRecipe = async (name) => {
  await page.click('.recipes-btn');
  await page.waitForSelector('.sheet .recipe-card');
  await page.locator('.sheet .recipe-card', { has: page.locator('h3', { hasText: name }) }).first().locator('button:has-text("Folosește")').click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  await page.waitForSelector('.chosen-recipe');
};

await page.goto(BASE);
await page.waitForSelector('.auth');
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');

// râșniță și cafea
await page.goto(BASE + '#/grinder/new');
await page.fill('label.field:has-text("Nume") input', 'Comandante');
await page.fill('label.field:has-text("Cum se numesc treptele") input', 'clicuri');
check('râșnița: implicit „mai grosier”', (await page.textContent('[aria-label="Un număr mai mare înseamnă"] [aria-checked="true"]'))?.trim() === 'Mai grosier');
await page.screenshot({ path: 'n0-grinder.png' });
await page.click('button:has-text("Salvează")');
await page.waitForSelector('.gear-list');
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// 1. preparat V60 cu „Data viitoare”
await newBrew();
await methodChip('V60').click();
await page.waitForTimeout(150);
await pickRecipe('Tetsu Kasuya 4:6');
await grinderSelect().selectOption({ label: 'Comandante (manuală)' });
await page.fill('input[aria-label="gradul de râșnire"]', '24');
await page.getByRole('radio', { name: 'Acru', exact: true }).click();
const sugg = (await nextBtn('râșnire', 'Mai fin').textContent())?.trim();
check('acru → „Mai fin” sugerat', sugg === 'Mai fin · sugerat', sugg);
check('sugestia nu e bifată singură', (await nextBtn('râșnire', 'Mai fin').getAttribute('aria-checked')) === 'false');
await nextBtn('râșnire', 'Mai fin').click();
await nextBtn('temperatură', '+2°C').click();
await page.fill('input[aria-label="Notă pentru data viitoare"]', 'bloom 45 s');
check('fără „Salvează ca rețeta mea” dacă n-ai schimbat rețeta', !(await page.isVisible('.save-recipe')));
await page.locator('.next-time').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'n1-next.png' });
await save();

// 2. următorul preparat: cardul cu planul
await newBrew();
check('cardul apare', await page.isVisible('.next-plan'));
const items = await page.locator('.next-plan .next-items span').allTextContents();
check('cardul arată ce ți-ai propus', JSON.stringify(items) === JSON.stringify(['Mai fin', '+2°C']), JSON.stringify(items));
check('nota apare', (await page.textContent('.next-plan .next-note'))?.includes('bloom 45 s'));
const before = await vals();
check('pornește de la ultimul preparat', before.grind === '24' && before.temp === '92' && before.dose === '20', JSON.stringify(before));
await page.screenshot({ path: 'n2-plan.png' });
await page.click('.next-plan button:has-text("Aplică")');
const after = await vals();
check('Aplică: un clic mai fin și +2°C', after.grind === '23' && after.temp === '94' && after.dose === '20', JSON.stringify(after));
check('cardul spune că s-a aplicat', (await page.textContent('.next-plan .prev-label'))?.includes('Am aplicat'));
await page.screenshot({ path: 'n3-applied.png' });
await page.click('.next-plan button:has-text("Anulează")');
const undone = await vals();
check('Anulează revine la valorile dinainte', undone.grind === '24' && undone.temp === '92', JSON.stringify(undone));
check('după Anulează, butonul Aplică e înapoi', await page.isVisible('.next-plan button:has-text("Aplică")'));
await page.click('.next-plan button:has-text("Aplică")');
await save();

// 3. fără plan, fără card
await newBrew();
check('fără plan nou, fără card', !(await page.isVisible('.next-plan')));
// direcția râșniței: număr mai mare = mai fin
await nextBtn('râșnire', 'Mai fin').click();
await save();
await page.goto(BASE + '#/gear');
await page.click('.gear-row:has-text("Comandante")');
await page.click('[aria-label="Un număr mai mare înseamnă"] button:has-text("Mai fin")');
await page.click('button:has-text("Salvează")');
await page.waitForSelector('.gear-list');
await newBrew();
await page.click('.next-plan button:has-text("Aplică")');
check('râșniță inversă: „Mai fin” urcă numărul', (await vals()).grind === '24', (await vals()).grind);
// Ai plecat fără să salvezi: ciorna păstrează și planul aplicat (fără să-l aplice a doua oară).
await page.goto(BASE + '#/');
await newBrew();
check('ciorna revine cu planul deja aplicat', (await page.isVisible('.draft-note')) && (await page.isVisible('.next-plan button:has-text("Anulează")')) && (await vals()).grind === '24', (await vals()).grind);
await page.click('.draft-note button:has-text("Începe din nou")');
// „Nu acum” ascunde cardul
await page.click('.next-plan button:has-text("Nu acum")');
check('„Nu acum” ascunde cardul', !(await page.isVisible('.next-plan')));
// treaptă care nu e număr
await page.fill('input[aria-label="gradul de râșnire"]', 'fin');
await nextBtn('râșnire', 'Mai grosier').click();
await nextBtn('doză', '+1 g').click();
await save();
await newBrew();
await page.click('.next-plan button:has-text("Aplică")');
const sk = (await page.textContent('.next-plan'))?.trim();
check('treaptă text: râșnirea rămâne, doza se schimbă', sk.includes('Nu am putut schimba râșnirea') && (await vals()).dose === '21' && (await vals()).grind === 'fin', `${sk} | ${JSON.stringify(await vals())}`);
await page.fill('input[aria-label="gradul de râșnire"]', '24');
await page.fill('input[aria-label="Notă pentru data viitoare"]', 'doar o notă');
await save();
await newBrew();
check('plan doar cu notă: „Am reținut”, fără Aplică', (await page.isVisible('.next-plan button:has-text("Am reținut")')) && !(await page.isVisible('.next-plan button:has-text("Aplică")')));

// editarea unui preparat păstrează alegerile și nu arată cardul
await page.goto(BASE + '#/');
await page.locator('.brew-row').nth(1).click();
await page.waitForSelector('input[aria-label="doza"]');
check('editare: alegerile rămân bifate', (await nextBtn('râșnire', 'Mai grosier').getAttribute('aria-checked')) === 'true' && (await nextBtn('doză', '+1 g').getAttribute('aria-checked')) === 'true');
check('editare: fără card de plan', !(await page.isVisible('.next-plan')));

// 4. „Rețeta mea” din formularul de preparat
await newBrew();
await pickRecipe('Hoffmann, o cană');
await grinderSelect().selectOption({ label: 'Comandante (manuală)' });
await page.fill('input[aria-label="gradul de râșnire"]', '24');
await page.fill('input[aria-label="doza"]', '16');
await page.fill('input[aria-label="temperatura"]', '93');
const diff = (await page.textContent('.save-recipe p'))?.trim();
check('arată ce ai schimbat față de rețetă', diff === 'Față de „Hoffmann, o cană” ai schimbat doza 15 g → 16 g și temperatura 95°C → 93°C.', diff);
await page.click('.save-recipe [role="switch"]');
check('numele propus', (await page.inputValue('.save-recipe label.field:has-text("Numele rețetei") input')) === 'Hoffmann, o cană, varianta mea');
await page.fill('.save-recipe label.field:has-text("Numele rețetei") input', 'Hoffmann 16 g');
await page.locator('.save-recipe').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'n4-save-recipe.png' });
await save();
const tag = await page.locator('.brew-row').first().locator('.recipe-tag').textContent();
check('jurnalul arată rețeta ta', tag?.trim() === 'Hoffmann 16 g', tag);

// pagina de rețete
await page.goto(BASE + '#/recipes/v60');
await page.waitForSelector('.recipe-card');
const own = page.locator('.own-recipes .recipe-card');
check('„Rețetele mele” are rețeta', (await own.count()) === 1 && (await own.first().locator('h3').textContent()) === 'Hoffmann 16 g');
const facts = await own.first().locator('.recipe-facts span').allTextContents();
check('valorile și râșnița ta', JSON.stringify(facts) === JSON.stringify(['16 g → 250 g', '93°C', 'Comandante: 24 clicuri', '3:00']), JSON.stringify(facts));
await page.screenshot({ path: 'n5-recipes.png' });
await own.first().locator('a:has-text("Prepară")').click();
await page.waitForSelector('.chosen-recipe');
await page.waitForTimeout(150);
const v5 = await vals();
check('Prepară din rețeta ta: valori + râșnița și treapta', v5.dose === '16' && v5.temp === '93' && v5.grind === '24' && (await grinderSelect().inputValue()) !== '', JSON.stringify(v5));
check('neschimbată → fără propunere de salvare', !(await page.isVisible('.save-recipe')));
// actualizează rețeta ta
await page.fill('input[aria-label="temperatura"]', '94');
await page.click('.save-recipe [role="switch"]');
check('rețeta ta: „Păstrează schimbările” + Actualizează/Rețetă nouă', (await page.textContent('.save-recipe .switch'))?.includes('Păstrează schimbările în rețeta mea') && (await page.isVisible('.save-recipe [aria-label="Unde păstrezi schimbările"]')));
await save();
await page.goto(BASE + '#/recipes/v60');
await page.waitForSelector('.recipe-card');
check('actualizată, tot una singură', (await own.count()) === 1 && (await own.first().locator('.recipe-facts').textContent()).includes('94°C'));
// rețetă nouă dintr-a ta
await own.first().locator('a:has-text("Prepară")').click();
await page.waitForSelector('.chosen-recipe');
await page.fill('input[aria-label="doza"]', '17');
await page.click('.save-recipe [role="switch"]');
await page.click('.save-recipe [aria-label="Unde păstrezi schimbările"] button:has-text("Rețetă nouă")');
check('„Rețetă nouă” schimbă numele propus', (await page.inputValue('.save-recipe label.field:has-text("Numele rețetei") input')) === 'Hoffmann 16 g, altă variantă');
await save();

// foaia din formular: ale tale primele
await newBrew();
const btn = (await page.textContent('.recipes-btn'))?.trim();
check('butonul numără și rețetele tale', btn?.includes('Rețete V60 (17)'), btn);
await page.click('.recipes-btn');
await page.waitForSelector('.sheet .recipe-card');
const groups = await page.locator('.sheet .recipe-group').allTextContents();
check('foaia: „Rețetele mele”, apoi „Rețete incluse”', JSON.stringify(groups) === JSON.stringify(['Rețetele mele', 'Rețete incluse']), JSON.stringify(groups));
const firstTwo = await page.locator('.sheet .recipe-card h3').evaluateAll((els) => els.slice(0, 2).map((e) => e.textContent));
check('ale tale sus, cea mai nouă prima', JSON.stringify(firstTwo) === JSON.stringify(['Hoffmann 16 g, altă variantă', 'Hoffmann 16 g']), JSON.stringify(firstTwo));
await page.screenshot({ path: 'n6-sheet.png' });
await page.keyboard.press('Escape');
await page.waitForSelector('.sheet', { state: 'detached' });
await page.waitForTimeout(200);
// pe espresso nu apar
await methodChip('Espresso').click();
await page.waitForTimeout(150);
check('pe Espresso nu apar rețetele de V60', (await page.textContent('.recipes-btn'))?.includes('(15)'));

// 5. editorul
await page.goto(BASE + '#/recipes/v60');
await page.waitForSelector('.recipe-card');
await own.filter({ has: page.locator('h3', { hasText: /^Hoffmann 16 g$/ }) }).locator('a:has-text("Modifică")').click();
await page.waitForSelector('h1:has-text("Rețeta mea")');
check('editorul are valorile', (await page.inputValue('label.field:has-text("Doză") input')) === '16' && (await page.inputValue('label.field:has-text("Grad de râșnire") input')) === '24');
await page.fill('label.field:has-text("Pași") textarea', 'Bloom 50 g, apoi 4 turnări.');
await page.screenshot({ path: 'n7-editor.png' });
await page.click('button:has-text("Salvează modificările")');
await page.waitForSelector('.recipe-card');
check('pașii salvați', (await own.filter({ has: page.locator('h3', { hasText: /^Hoffmann 16 g$/ }) }).locator('.recipe-steps').textContent()) === 'Bloom 50 g, apoi 4 turnări.');
// variantă dintr-o rețetă inclusă
await page.locator('.recipe-card', { has: page.locator('h3', { hasText: 'Tetsu Kasuya 4:6' }) }).first().locator('a:has-text("Variantă")').click();
await page.waitForSelector('h1:has-text("Rețetă nouă")');
check('variantă: nume și valori din rețeta inclusă', (await page.inputValue('label.field:has-text("Nume") input')) === 'Tetsu Kasuya 4:6, varianta mea' && (await page.inputValue('label.field:has-text("Doză") input')) === '20' && (await page.inputValue('label.field:has-text("Apă") input')) === '300');
await page.fill('label.field:has-text("Doză") input', '18');
await page.click('button:has-text("Salvează rețeta")');
await page.waitForSelector('.recipe-card');
const kas = own.filter({ has: page.locator('h3', { hasText: 'Tetsu Kasuya 4:6, varianta mea' }) });
check('variantă salvată, cu descrierea râșnirii păstrată', (await kas.count()) === 1 && (await kas.locator('.recipe-facts').textContent()).includes('grosier'), await kas.locator('.recipe-facts').textContent().catch(() => ''));
// rețetă nouă de la zero, cu validare
await page.click('.own-recipes a:has-text("Adaugă")');
await page.waitForSelector('h1:has-text("Rețetă nouă")');
await page.fill('label.field:has-text("Nume") input', '');
await page.click('button:has-text("Salvează rețeta")');
check('fără nume: eroare', (await page.textContent('.error'))?.includes('Scrie un nume'));
await page.fill('label.field:has-text("Nume") input', 'V60 de dimineață');
await page.click('button:has-text("Salvează rețeta")');
await page.waitForSelector('.recipe-card');
check('patru rețete ale tale', (await own.count()) === 4, String(await own.count()));
// ștergere
await own.filter({ has: page.locator('h3', { hasText: /^Hoffmann 16 g$/ }) }).locator('a:has-text("Modifică")').click();
await page.waitForSelector('h1:has-text("Rețeta mea")');
await page.click('button:has-text("Șterge rețeta")');
await page.waitForSelector('.recipe-card');
check('ștearsă', (await own.count()) === 3);
await page.goto(BASE + '#/');
await page.waitForSelector('.brew-row');
check('jurnalul merge și fără rețeta ștearsă', (await page.locator('.brew-row').count()) > 0);
// rută cu id inexistent
await page.goto(BASE + '#/recipe/my-nu-exista');
await page.waitForSelector('.empty');
check('rețetă inexistentă: mesaj', (await page.textContent('.empty-title')) === 'Rețeta nu mai există');

// formularul metodei nu pierde rețetele
await page.goto(BASE + '#/gear');
await page.click('.gear-row:has-text("V60")');
await page.waitForSelector('h1:has-text("Metodă")');
await page.click('button:has-text("Salvează modificările")');
await page.waitForSelector('.gear-list');
await page.goto(BASE + '#/recipes/v60');
await page.waitForSelector('.recipe-card');
check('după salvarea metodei, rețetele tale rămân', (await own.count()) === 3);

// dark
await page.emulateMedia({ colorScheme: 'dark' });
await newBrew();
await page.screenshot({ path: 'n8-dark-plan.png' });

check('fără erori în pagină', errors.length === 0, JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
