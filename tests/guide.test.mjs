// Cronometrul ghidat: pașii rețetei, gramele pentru apa ta, supapa la Switch, vibrație, sunet, ecran aprins.
import { createRequire } from 'node:module';
import { BASE, axeCheck, check, done } from './lib.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'ro-RO' });
// Vibrația, lumina ecranului și sunetul, numărate în pagină.
await ctx.addInitScript(() => {
  window.__vib = 0;
  window.__beep = 0;
  window.__wake = 0;
  window.__wakeOff = 0;
  navigator.vibrate = () => {
    window.__vib++;
    return true;
  };
  Object.defineProperty(navigator, 'wakeLock', {
    value: { request: async () => { window.__wake++; return { release: async () => { window.__wakeOff++; } }; } },
  });
  window.AudioContext = class {
    currentTime = 0;
    destination = {};
    resume() { return Promise.resolve(); }
    createOscillator() { return { frequency: { value: 0 }, connect: (g) => g, start: () => { window.__beep++; }, stop: () => {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (d) => d }; }
  };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.install();

const counts = () => page.evaluate(() => ({ vib: window.__vib, beep: window.__beep, wake: window.__wake, off: window.__wakeOff }));
const methodChip = (name) => page.locator('.chips[aria-label="Metodă"]').getByRole('button', { name, exact: true });
const listRows = () => page.locator('.guide-list li').evaluateAll((els) => els.map((e) => e.textContent.trim()));
const pickRecipe = async (name) => {
  await page.click('.recipes-btn');
  await page.waitForSelector('.sheet .recipe-card');
  await page.locator('.sheet .recipe-card', { has: page.locator('h3', { hasText: name }) }).first().locator('button:has-text("Folosește")').click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  await page.waitForSelector('.chosen-recipe');
};
const run = async (ms) => {
  await page.clock.runFor(ms);
  await page.waitForTimeout(50);
};

await page.goto(BASE);
await page.waitForSelector('.auth');
await page.click('button:has-text("Folosește fără cont")');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');

await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// 1. V60, Hoffmann o cană: pașii apar înainte de pornire
await page.goto(BASE + '#/brew/new');
await methodChip('V60').click();
await pickRecipe('Hoffmann, o cană');
let rows = await listRows();
check('pașii cu timp apar', rows.length === 6 && rows[0].startsWith('0:00') && rows[1] === '0:45Toarnă până la 100 g', JSON.stringify(rows));
check('îndemnul de pornire', (await page.textContent('.guide p.small'))?.includes('Pornește cronometrul la prima turnare'));

// 300 g de apă în loc de 250: gramele se recalculează
await page.fill('input[aria-label="apa"]', '300');
await page.waitForTimeout(50);
rows = await listRows();
check('gramele urmează apa (300 g)', rows[0].includes('60 g') && rows[1].includes('120 g') && rows[4].includes('300 g'), JSON.stringify(rows));
await page.screenshot({ path: 'g1-list.png' });
await axeCheck(page, 'pașii cu timp');

// 2. pornește: pasul curent, următorul, numărătoarea, ecranul aprins
await page.click('.timer button:has-text("Cronometru")');
await page.waitForSelector('.guide-now');
check('acum: bloom', (await page.textContent('.guide-step'))?.includes('Bloom: toarnă 60 g'), await page.textContent('.guide-step'));
check('urmează: în 45 s', (await page.textContent('.guide-next'))?.includes('în 45 s') && (await page.textContent('.guide-next'))?.includes('Toarnă până la 120 g'), await page.textContent('.guide-next'));
// Lumina se cere imediat după pornire (după desenare); pe un calculator lent, cu o clipă mai târziu.
let c = await counts();
for (let i = 0; i < 30 && !c.wake; i++) {
  await new Promise((r) => setTimeout(r, 100));
  c = await counts();
}
check('ecranul rămâne aprins', c.wake === 1, JSON.stringify(c));
check('fără semnal la pornire', c.vib === 0 && c.beep === 0, JSON.stringify(c));

await run(30_000);
check('numărătoarea scade (în 15 s)', (await page.textContent('.guide-next'))?.includes('în 15 s'), await page.textContent('.guide-next'));
await run(15_500);
check('la 0:45: pasul doi', (await page.textContent('.guide-step'))?.includes('Toarnă până la 120 g'), await page.textContent('.guide-step'));
c = await counts();
check('vibrație și sunet la pas', c.vib === 1 && c.beep === 1, JSON.stringify(c));
check('pasul curent marcat în listă', (await page.locator('.guide-list li.now').textContent())?.includes('0:45') && (await page.locator('.guide-list li.done').count()) === 1);
await page.screenshot({ path: 'g2-running.png' });
await axeCheck(page, 'cronometrul ghidat, pornit');

// fără sunet: doar vibrație
await page.click('.guide-head button');
check('butonul de sunet', (await page.getAttribute('.guide-head button', 'aria-pressed')) === 'false');
await run(25_000); // 1:10
c = await counts();
check('fără sunet: vibrează, nu sună', c.vib === 2 && c.beep === 1, JSON.stringify(c));
await page.click('.guide-head button');

// oprit: timpul se scrie, lumina se stinge
await page.click('.timer button:has-text("Oprește")');
const t = (await page.locator('.timer .duration input').evaluateAll((els) => els.map((e) => e.value))).join(':');
// 1:11 plus cât a durat verificarea de accesibilitate (ceasul merge în continuare)
const secs = Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
check('oprit și timpul scris (~1:11)', secs >= 71 && secs <= 80, t);
await page.waitForTimeout(150);
c = await counts();
check('ecranul nu mai e ținut aprins', c.off === 1, JSON.stringify(c));
check('lista revine fără marcaje', (await page.locator('.guide-list li.now').count()) === 0);

// 3. espresso fără pași: doar ținta
await methodChip('Espresso').click();
await page.waitForTimeout(100);
await page.fill('input[aria-label="yield"]', '36');
await page.fill('.timer input[aria-label="Minute"]', '');
await page.fill('.timer input[aria-label="Secunde"]', '28');
check('espresso: fără listă înainte de pornire', (await page.locator('.guide-list').count()) === 0);
await page.click('.timer button:has-text("Cronometru")');
await page.waitForSelector('.guide-now');
const target = await page.textContent('.guide-next');
check('espresso: ținta în ceașcă', target?.includes('în 28 s') && target.includes('Ținta: 36 g în ceașcă'), target);
await page.click('.timer button:has-text("Oprește")');

// 4. V60 Switch: supapa din câmpuri, la momentul ei
await page.goto(BASE + '#/method/new?type=switch');
await page.click('button:has-text("Salvează metoda")');
await page.waitForSelector('.gear-list');
await page.goto(BASE + '#/');
await page.goto(BASE + '#/brew/new');
await methodChip('V60 Switch').click();
await pickRecipe('Tetsu Kasuya, hibrid');
rows = await listRows();
check('Kasuya: închide supapa la 1:15, înainte de turnare', rows.some((r) => r === '1:15Închide supapa (apa pentru imersie la 70°C) · Toarnă 160 g, până la 280 g'), JSON.stringify(rows));
check('Kasuya: deschide la 1:45', rows.includes('1:45Deschide supapa'), JSON.stringify(rows));
// mut deschiderea la 2:00: ghidul urmează câmpul
await page.fill('.duration[aria-label="Deschizi supapa la"] input[aria-label="Minute"]', '2');
await page.fill('.duration[aria-label="Deschizi supapa la"] input[aria-label="Secunde"]', '0');
await page.waitForTimeout(50);
rows = await listRows();
check('supapa urmează câmpul (2:00)', rows.includes('2:00Deschide supapa') && !rows.includes('1:45Deschide supapa'), JSON.stringify(rows));

await pickRecipe('Imersie completă, 3 minute');
rows = await listRows();
check('imersie: supapa închisă de la început', rows[0] === '0:00Supapa închisă · Toarnă toată apa, 256 g, și amestecă ușor', JSON.stringify(rows));
check('imersie: swirl, apoi deschizi', rows.includes('3:00Swirl · Deschide supapa'), JSON.stringify(rows));

// 5. rețeta mea păstrează pașii cu timp, la gramele mele
await pickRecipe('Imersie simplă (rețeta Hario)');
await page.fill('input[aria-label="apa"]', '300');
await page.click('.save-recipe [role="switch"]');
await page.fill('.save-recipe label.field:has-text("Numele rețetei") input', 'Hario 300');
await page.click('button:has-text("Salvează preparatul")');
await page.waitForSelector('.brew-row');
await page.goto(BASE + '#/recipes/switch');
await page.waitForSelector('.own-recipes .recipe-card');
await page.click('.own-recipes .recipe-card a:has-text("Modifică")');
await page.waitForSelector('textarea.guide-input');
const g = await page.inputValue('textarea.guide-input');
check('rețeta mea: pașii la 300 g', g === '0:00 Toarnă toată apa, 300 g, să se ude toată cafeaua\n3:00 Gata, s-a scurs', JSON.stringify(g));

// editez pașii: un rând fără timp dă eroare
await page.fill('textarea.guide-input', '0:00 Toarnă 300 g\ndupă aia aștepți');
await page.click('button:has-text("Salvează modificările")');
check('rând fără timp: eroare', (await page.textContent('.error'))?.includes('după aia aștepți'), await page.textContent('.error').catch(() => ''));
await page.fill('textarea.guide-input', '0:00 Toarnă 300 g\n1:30 Amestecă o dată\n3:00 Gata');
await page.click('button:has-text("Salvează modificările")');
await page.waitForSelector('.own-recipes');
await page.click('.own-recipes .recipe-card a:has-text("Prepară")');
await page.waitForSelector('.guide-list');
rows = await listRows();
check('pașii scriși de mine, cu supapa', rows.length === 4 && rows[1] === '1:30Amestecă o dată' && rows[2] === '2:00Deschide supapa', JSON.stringify(rows));
await page.screenshot({ path: 'g3-own.png' });

await b.close();
done(errors);
