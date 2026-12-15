// Turnările la V60 și Switch: bloom-ul (apă și durată), fiecare turnare cu pauza dinainte,
// la Switch apa cu supapa închisă și cât stă la infuzat. Plus cronometrul ghidat, rețetele și jurnalul.
import { chromium, devices } from 'playwright';
import { BASE, axeCheck, check, done } from './lib.mjs';

const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ro-RO' });
await ctx.addInitScript(() => {
  navigator.share = async (d) => { window.__shared = d; };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() ?? '';
const val = (label) => page.inputValue(`input[aria-label="${label}"]`);
const dur = async (label) => (await page.locator(`.duration[aria-label="${label}"] input`).evaluateAll((els) => els.map((e) => e.value))).join(':');
const setDur = async (label, m, s) => {
  await page.fill(`.duration[aria-label="${label}"] input[aria-label="Minute"]`, m);
  await page.fill(`.duration[aria-label="${label}"] input[aria-label="Secunde"]`, s);
};
const heads = () => page.locator('.pour-head').evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const rows = () => page.locator('.guide-list li').evaluateAll((els) => els.map((e) => e.textContent.trim()));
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
const save = () => page.click('button:has-text("Salvează preparatul"), button:has-text("Salvează modificările")');

await page.goto(BASE);
await page.getByRole('button', { name: /fără cont/i }).click();
await page.waitForSelector('.tabbar');
await page.goto(BASE + '#/method/new?type=switch');
await page.click('button:has-text("Salvează metoda")');
await page.waitForSelector('.gear-list');
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Proba');
await page.fill('.field:has-text("Numele cafelei") input', 'Guji');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');

// 1. Espresso nu are turnări; V60 le are, cu bloom-ul gata de completat.
await newBrew();
await methodChip('Espresso').click();
await page.waitForTimeout(150);
check('espresso: fără turnări', (await page.locator('.pours').count()) === 0);
await methodChip('V60').click();
await page.waitForTimeout(150);
check('V60: secțiunea Turnări, cu bloom-ul și fără turnări', (await page.locator('.pours').count()) === 1 && (await heads()).length === 1 && (await heads())[0].startsWith('Bloom'));
check('V60: fără supapă', (await page.locator('.valve').count()) === 0);

// 2. Bloom 50 g, 45 s; prima turnare propune ce a rămas din apă (250 − 50).
await page.fill('input[aria-label="apa la bloom"]', '50');
await setDur('Cât a durat bloom-ul', '0', '45');
await page.click('button:has-text("Adaugă o turnare")');
check('prima turnare: ce a rămas, 200 g', (await val('apa la turnarea 1')) === '200', await val('apa la turnarea 1'));
check('prima turnare începe la 0:45, fără pauză', (await heads())[1].includes('Turnarea 1') && (await heads())[1].includes('la 0:45') && (await page.locator('.duration[aria-label="Pauza dinainte de turnarea 1"]').count()) === 0, JSON.stringify(await heads()));
await page.fill('input[aria-label="apa la turnarea 1"]', '100');
await page.click('button:has-text("Adaugă o turnare")');
check('a doua: ca prima, 100 g', (await val('apa la turnarea 2')) === '100', await val('apa la turnarea 2'));
check('a doua: „până la 250 g”', (await text('.pour:nth-of-type(3) .field-hint')).includes('până la 250 g') || (await page.locator('.pour').nth(2).textContent()).includes('până la 250 g'));
await setDur('Pauza dinainte de turnarea 2', '0', '30');
check('a doua începe la 1:15', (await heads())[2].includes('la 1:15'), JSON.stringify(await heads()));
check('totalul: cât ai la Apă', (await text('.pour-total')) === 'Ai turnat 250 g, cât ai la Apă', await text('.pour-total'));

// 3. Cronometrul ghidat urmează turnările notate.
const r1 = await rows();
check('ghidul: bloom, turnările la momentele lor, ținta', JSON.stringify(r1) === JSON.stringify(['0:00Bloom: toarnă 50 g', '0:45Turnarea 1: toarnă 100 g, până la 150 g', '1:15Turnarea 2: toarnă 100 g, până la 250 g', '3:00Timpul țintă']), JSON.stringify(r1));

// 4. O turnare în plus, ștearsă; apoi a doua schimbată: totalul nu mai bate cu apa.
await page.click('button:has-text("Adaugă o turnare")');
check('a treia: copiază pauza de dinainte', (await dur('Pauza dinainte de turnarea 3')) === ':30');
await page.click('button[aria-label="Șterge turnarea 3"]');
check('ștearsă', (await page.locator('.pour').count()) === 3);
await page.fill('input[aria-label="apa la turnarea 2"]', '90');
check('totalul arată diferența', (await text('.pour-total')).startsWith('Ai turnat 240 g, la Apă ai 250 g'), await text('.pour-total'));
await page.click('.pour-total button:has-text("Pune 240 g la Apă")');
check('„Pune 240 g la Apă”', (await val('apa')) === '240' && (await text('.pour-total')) === 'Ai turnat 240 g, cât ai la Apă', await val('apa'));

// 5. Telefon îngust și accesibilitate.
await page.setViewportSize({ width: 320, height: 760 });
await page.waitForTimeout(150);
const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check('320 px: fără derulare în lateral', over <= 0, String(over));
const narrow = await page.locator('.pour').nth(2).evaluate((el) => {
  const fields = [...el.querySelectorAll('.pour-grid > .field')].map((f) => f.getBoundingClientRect());
  return { stacked: fields.length === 2 && fields[1].top > fields[0].top, fits: [...el.querySelectorAll('input')].every((i) => i.getBoundingClientRect().width >= 40) };
});
check('320 px: apa și pauza una sub alta, căsuțele încap', narrow.stacked && narrow.fits, JSON.stringify(narrow));
// 390 px (cele mai multe iPhone-uri): două coloane, iar cifrele nu se taie.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(150);
const at390 = await page.locator('.pour').nth(2).evaluate((el) => {
  const fields = [...el.querySelectorAll('.pour-grid > .field')].map((f) => f.getBoundingClientRect().top);
  const clipped = [...el.querySelectorAll('input')].filter((i) => i.scrollWidth > i.clientWidth).map((i) => i.getAttribute('aria-label'));
  return { side: fields.length === 2 && Math.abs(fields[0] - fields[1]) < 4, clipped };
});
check('390 px: apa și pauza alături, cifrele întregi', at390.side && at390.clipped.length === 0, JSON.stringify(at390));
await page.setViewportSize({ width: 412, height: 915 });
await page.locator('.pours').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'pours-v60.png', fullPage: false });
await axeCheck(page, 'preparat V60 cu turnări');

// 6. Salvat: în jurnal; data viitoare pornește de la ele.
await save();
await page.waitForSelector('.brew-row');
const tags = await page.locator('.brew-row').first().locator('.puck-tag').allTextContents();
check('jurnalul: „Bloom 50 g, 45 s · 2 turnări: 100 + 90 g”', tags.includes('Bloom 50 g, 45 s · 2 turnări: 100 + 90 g'), JSON.stringify(tags));
await newBrew();
check('data viitoare: aceleași turnări', (await val('apa la bloom')) === '50' && (await dur('Cât a durat bloom-ul')) === ':45' && (await val('apa la turnarea 2')) === '90' && (await dur('Pauza dinainte de turnarea 2')) === ':30');

// 7. O rețetă cu pași dă turnările ei, care țin pasul cu apa până le schimbi.
await pickRecipe('Hoffmann, o cană');
const h = await heads();
check('Hoffmann, o cană: bloom 50 g, 4 turnări la 0:45, 1:10, 1:30, 1:50', (await val('apa la bloom')) === '50' && (await dur('Cât a durat bloom-ul')) === ':45' && h.length === 5 && ['0:45', '1:10', '1:30', '1:50'].every((t, i) => h[i + 1].includes(`la ${t}`)), JSON.stringify(h));
await page.fill('input[aria-label="apa"]', '300');
await page.waitForTimeout(100);
check('apa 300 g: turnările cresc (60 g fiecare)', (await val('apa la bloom')) === '60' && (await val('apa la turnarea 4')) === '60' && (await text('.pour-total')) === 'Ai turnat 300 g, cât ai la Apă', await text('.pour-total'));
await page.fill('input[aria-label="apa la turnarea 4"]', '70');
await page.fill('input[aria-label="apa"]', '320');
await page.waitForTimeout(100);
check('schimbate de mână: nu se mai schimbă cu apa', (await val('apa la bloom')) === '60' && (await val('apa la turnarea 4')) === '70');

// 8. Switch: Kasuya are două turnări, apoi 160 g cu supapa închisă, 30 s la infuzat.
await newBrew();
await methodChip('V60 Switch').click();
await page.waitForTimeout(150);
await pickRecipe('Tetsu Kasuya, hibrid');
check('Kasuya: fără bloom, 60 + 60 g la 0:00 și 0:30', (await val('apa la bloom')) === '' && (await val('apa la turnarea 1')) === '60' && (await val('apa la turnarea 2')) === '60' && (await heads())[2].includes('la 0:30'), JSON.stringify(await heads()));
check('Kasuya: 160 g cu supapa închisă, stă 30 s', (await val('apa turnată cu supapa închisă')) === '160' && (await dur('Cât stă la infuzat')) === ':30');
check('Kasuya: totalul cu imersia', (await text('.pour-total')) === 'Ai turnat 280 g cu imersia, cât ai la Apă', await text('.pour-total'));
// Fără rețetă, ghidul spune și imersia: la închiderea supapei.
await page.click('.chosen-recipe button:has-text("Fără rețetă")');
await page.waitForTimeout(100);
const r2 = await rows();
check('ghidul Switch din turnări', JSON.stringify(r2.slice(0, 4)) === JSON.stringify(['0:00Turnarea 1: toarnă 60 g', '0:30Turnarea 2: toarnă 60 g, până la 120 g', '1:15Închide supapa (apa pentru imersie la 70°C) · Toarnă 160 g pentru imersie, până la 280 g', '1:45Deschide supapa']), JSON.stringify(r2));
await page.fill('input[aria-label="apa turnată cu supapa închisă"]', '170');
await setDur('Cât stă la infuzat', '1', '0');
await page.locator('.valve').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'pours-switch.png' });
await axeCheck(page, 'preparat Switch cu turnări și imersie');
await save();
await page.waitForSelector('.brew-row');
const swTags = await page.locator('.brew-row').first().locator('.puck-tag').allTextContents();
check('jurnalul Switch: turnările și imersia', swTags.includes('2 turnări: 60 + 60 g') && swTags.includes('Imersie 170 g, 1:00 (1:15–2:15) · 70°C la imersie'), JSON.stringify(swTags));

// 9. Deschis din nou: totul e acolo; trimis unui prieten, pașii sunt turnările tale.
await page.locator('.brew-row').first().click();
await page.waitForSelector('button:has-text("Trimite rețeta unui prieten")');
check('preparatul salvat: turnările și imersia', (await val('apa la turnarea 2')) === '60' && (await val('apa turnată cu supapa închisă')) === '170' && (await dur('Cât stă la infuzat')) === '1:0');
await page.click('button:has-text("Trimite rețeta unui prieten")');
const shared = await page.evaluate(() => window.__shared);
check('rețeta trimisă: pașii din turnări', shared?.text.includes('Pașii cu timp:\n0:00 Turnarea 1: toarnă 60 g\n0:30 Turnarea 2: toarnă 60 g, până la 120 g\n1:15 Toarnă 170 g pentru imersie, până la 290 g'), shared?.text);
// Prietenul o deschide și pornește de la ea: aceleași turnări.
await page.goto(shared.url.replace(/^.*#/, BASE + '#'));
await page.waitForSelector('button:has-text("Salvează și prepară")');
await page.click('button:has-text("Salvează și prepară")');
await page.waitForSelector('.chosen-recipe');
check('din rețeta primită: aceleași turnări', (await val('apa la turnarea 2')) === '60' && (await val('apa turnată cu supapa închisă')) === '170' && (await dur('Cât stă la infuzat')) === '1:0', JSON.stringify(await heads()));

// 10. O ciornă de dinainte de turnări se deschide fără erori.
await newBrew();
await methodChip('V60').click();
await page.fill('input[aria-label="doza"]', '16');
await page.waitForTimeout(100);
await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('brewDraft:local'));
  for (const k of ['bloomWater', 'bloomTime', 'pours', 'valveWater', 'poursAuto']) delete d.data.v[k];
  localStorage.setItem('brewDraft:local', JSON.stringify(d));
});
await page.goto(BASE + '#/');
await page.goto(BASE + '#/brew/new');
await page.waitForSelector('.draft-note');
check('ciornă veche: doza păstrată, turnările goale', (await val('doza')) === '16' && (await val('apa la bloom')) === '' && (await page.locator('.pour').count()) === 1);

await b.close();
done(errors);
