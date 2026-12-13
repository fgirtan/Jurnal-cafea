// Conturi și sincronizare: jurnal fără cont mutat în cont, două conturi pe același telefon,
// două telefoane pe același cont, fără internet, parolă uitată.
import { chromium, devices } from 'playwright';
import { API, BASE, check, done, startFakeSupabase } from './lib.mjs';

await startFakeSupabase();
const state = async () => (await fetch(API + '/__state')).json();
const rowsOf = async (email, table, includeDeleted = false) => {
  const s = await state();
  const u = s.users.find((x) => x.email === email);
  return s.tables[table].filter((r) => r.user_id === u?.id && (includeDeleted || !r.deleted));
};
const b = await chromium.launch();
const errors = [];
async function phone() {
  const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ro-RO' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page };
}
const until = async (fn, ms = 10000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v || Date.now() - t0 > ms) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
};
const text = async (page, sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim();
async function signUp(page, email, pass) {
  await page.waitForSelector('.auth');
  await page.click('.segmented button:has-text("Cont nou")');
  await page.fill('input[type=email]', email);
  await page.fill('.password input', pass);
  await page.click('.auth-form button[type=submit]');
}
async function signIn(page, email, pass) {
  await page.waitForSelector('.auth');
  await page.fill('input[type=email]', email);
  await page.fill('.password input', pass);
  await page.click('.auth-form button[type=submit]');
}
async function addCoffee(page, brand, name) {
  await page.goto(BASE + '#/coffee/new');
  await page.fill('.field:has-text("Prăjitorie") input', brand);
  await page.fill('.field:has-text("Numele cafelei") input', name);
  await page.click('button:has-text("Salvează cafeaua")');
  await page.waitForSelector('.hero-name');
}
async function addBrew(page, method, dose) {
  await page.goto(BASE + '#/brew/new');
  await page.click(`.chips button:has-text("${method}")`);
  await page.waitForTimeout(150);
  await page.fill('.field:has-text("Doză") input', String(dose));
  await page.click('button:has-text("Salvează preparatul")');
  await page.waitForSelector('.brew-list');
}
async function signOut(page) {
  await page.goto(BASE + '#/settings');
  await page.click('button:has-text("Ieși din cont")');
  await page.waitForSelector('.auth');
}
const dbNames = (page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => n.startsWith('jurnal-cafea')).sort());

// ---------- 1. Telefonul 1: fără cont, cu date notate înainte ----------
const p1 = await phone();
await p1.page.goto(BASE);
await p1.page.waitForSelector('.auth');
check('la început apare ecranul de cont', await p1.page.isVisible('.auth'));
await p1.page.click('button:has-text("Folosește fără cont")');
await p1.page.waitForSelector('.page-header h1:has-text("Jurnal")');
await addCoffee(p1.page, 'Local Roasters', 'Yirgacheffe');
await addBrew(p1.page, 'V60', 15);
check('fără cont: preparatul e în jurnal', (await text(p1.page, '.brew-row')).includes('Yirgacheffe'));
// O rețetă a ta pe V60, pe telefon: trebuie să ajungă în cont odată cu jurnalul.
await p1.page.evaluate(async () => {
  const db = await new Promise((res) => { const r = indexedDB.open('jurnal-cafea'); r.onsuccess = () => res(r.result); });
  const all = await new Promise((res) => { const r = db.transaction('methods').objectStore('methods').getAll(); r.onsuccess = () => res(r.result); });
  const v60 = all.find((m) => m.type === 'v60');
  const tx = db.transaction('methods', 'readwrite');
  tx.objectStore('methods').put({ ...v60, recipes: [{ id: 'my-local-1', name: 'V60-ul meu de pe telefon', dose: 16, water: 260, grind: 'mediu', steps: '' }] });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
});
await p1.page.goto(BASE + '#/settings');
check('Setări fără cont: propune contul', (await text(p1.page, '.settings-block')).includes('fără cont'));

// ---------- 2. Cont nou A, mutarea jurnalului local ----------
await p1.page.click('button:has-text("Intră în cont sau creează unul")');
await signUp(p1.page, 'ana@test.ro', 'parola-ana');
await p1.page.waitForSelector('.banner');
check('contul nou propune mutarea jurnalului', (await text(p1.page, '.banner')).includes('Mută în cont'));
check('contul nou primește metodele standard', (await until(async () => (await rowsOf('ana@test.ro', 'methods')).length === 5)) === true);
await p1.page.click('button:has-text("Mută în cont")');
await p1.page.waitForSelector('.banner.done');
check('după mutare, preparatul e în jurnalul contului', (await text(p1.page, '.brew-row')).includes('Yirgacheffe'));
await until(async () => (await rowsOf('ana@test.ro', 'brews')).length === 1);
const counts = [(await rowsOf('ana@test.ro', 'coffees')).length, (await rowsOf('ana@test.ro', 'methods')).length, (await rowsOf('ana@test.ro', 'brews')).length];
check('pe server: 1 cafea, 5 metode (fără dubluri), 1 preparat', counts.join() === '1,5,1', counts.join());
const aMethods = await rowsOf('ana@test.ro', 'methods');
const aBrew = (await rowsOf('ana@test.ro', 'brews'))[0];
check('preparatul arată spre V60-ul din cont', aMethods.some((m) => m.id === aBrew.data.methodId && m.data.type === 'v60'));
const accountV60 = await until(async () => (await rowsOf('ana@test.ro', 'methods')).find((m) => m.data.type === 'v60' && m.data.recipes?.length));
check('rețeta de pe telefon a ajuns pe V60-ul din cont', accountV60?.data.recipes?.some((r) => r.id === 'my-local-1'), JSON.stringify(accountV60?.data.recipes));
const names = await dbNames(p1.page);
check('jurnalul fără cont a fost șters de pe telefon', !names.includes('jurnal-cafea') && names.length === 1, JSON.stringify(names));

await p1.page.goto(BASE + '#/settings');
await p1.page.fill('input[type=password][placeholder^="sk-ant"]', 'sk-ant-test-ana');
await p1.page.click('button:has-text("Salvează")');
check('sincronizarea ajunge la „Totul e salvat”', Boolean(await until(async () => (await p1.page.textContent('.sync-line'))?.includes('Totul e salvat'))));

// ---------- 3. Ieșire, cont B pe același telefon ----------
await signOut(p1.page);
check('la ieșire se șterge copia contului', (await dbNames(p1.page)).length === 0, JSON.stringify(await dbNames(p1.page)));
check('la ieșire se șterge cheia Claude', (await p1.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('apiKey')))).length === 0);
await signUp(p1.page, 'bogdan@test.ro', 'parola-bogdan');
await p1.page.waitForSelector('.page-header h1:has-text("Jurnal")');
await p1.page.waitForTimeout(800);
check('B: jurnal gol, fără banda de mutare', (await p1.page.isVisible('.empty')) && !(await p1.page.isVisible('.banner')));
await p1.page.goto(BASE + '#/coffees');
check('B nu vede cafeaua lui A', !(await p1.page.isVisible('text=Yirgacheffe')));
await p1.page.goto(BASE + '#/settings');
check('B: câmpul cheii Claude e gol', (await p1.page.inputValue('input[placeholder^="sk-ant"]')) === '');
await addCoffee(p1.page, 'Bogdan Coffee', 'Huila');
await until(async () => (await rowsOf('bogdan@test.ro', 'coffees')).length === 1);
check('B pe server: 1 cafea, 5 metode; A tot 1 cafea',
  (await rowsOf('bogdan@test.ro', 'coffees')).length === 1 && (await rowsOf('bogdan@test.ro', 'methods')).length === 5 && (await rowsOf('ana@test.ro', 'coffees')).length === 1);

// ---------- 4. Telefonul 2: A intră și își găsește datele ----------
const p2 = await phone();
await p2.page.goto(BASE);
await signIn(p2.page, 'ana@test.ro', 'gresit123');
await p2.page.waitForSelector('.auth .error');
check('parolă greșită: mesaj clar', (await text(p2.page, '.auth .error')) === 'Email sau parolă greșită.');
await p2.page.fill('.password input', 'parola-ana');
await p2.page.click('.auth-form button[type=submit]');
await p2.page.waitForSelector('.brew-row', { timeout: 10000 });
check('telefonul 2 vede jurnalul lui A', (await text(p2.page, '.brew-row')).includes('Yirgacheffe'));
await p2.page.goto(BASE + '#/gear');
check('telefonul 2: 5 metode', (await p2.page.locator('.gear-section').nth(1).locator('.gear-row').count()) === 5);
await p2.page.goto(BASE + '#/coffees');
check('telefonul 2 nu vede cafeaua lui B', !(await p2.page.isVisible('text=Huila')));

// ---------- 5. Modificări care circulă între telefoane ----------
await addBrew(p2.page, 'Espresso', 18);
await until(async () => (await rowsOf('ana@test.ro', 'brews')).length === 2);
await signOut(p1.page);
await signIn(p1.page, 'ana@test.ro', 'parola-ana');
check('telefonul 1 vede ambele preparate', (await until(async () => (await p1.page.locator('.brew-row').count()) === 2)) === true);
await p1.page.click('.brew-row:has-text("V60")');
await p1.page.click('button:has-text("Șterge preparatul")');
check('ștergerea ajunge pe server', Boolean(await until(async () => (await rowsOf('ana@test.ro', 'brews', true)).some((r) => r.deleted))));
await p2.page.goto(BASE + '#/settings');
await p2.page.click('button:has-text("Sincronizează acum")');
await p2.page.goto(BASE);
check('telefonul 2 vede ștergerea', (await until(async () => (await p2.page.locator('.brew-row').count()) === 1)) === true);

// ---------- 6. Fără internet ----------
await p2.ctx.setOffline(true);
await addCoffee(p2.page, 'Offline Roasters', 'Sidamo');
await p2.page.goto(BASE + '#/settings');
await p2.page.waitForTimeout(2500);
check('fără internet: o spune și ține modificarea', (await text(p2.page, '.sync-line')).startsWith('Fără internet'), await text(p2.page, '.sync-line'));
check('cafeaua nu e încă pe server', !(await rowsOf('ana@test.ro', 'coffees')).some((r) => r.data.name === 'Sidamo'));
await p2.ctx.setOffline(false);
check('cu internet, cafeaua ajunge pe server', Boolean(await until(async () => (await rowsOf('ana@test.ro', 'coffees')).some((r) => r.data.name === 'Sidamo'), 20000)));
await p1.page.goto(BASE + '#/settings');
await p1.page.click('button:has-text("Sincronizează acum")');
await p1.page.goto(BASE + '#/coffees');
check('telefonul 1 vede cafeaua făcută offline', await until(() => p1.page.isVisible('text=Sidamo')));

// ---------- 7. Parolă uitată ----------
const p3 = await phone();
await p3.page.goto(BASE);
await p3.page.waitForSelector('.auth');
await p3.page.click('button:has-text("Ai uitat parola?")');
await p3.page.fill('input[type=email]', 'ana@test.ro');
await p3.page.click('.auth-form button[type=submit]');
await p3.page.waitForSelector('.auth .status');
check('parolă uitată: mesajul de email trimis', (await text(p3.page, '.auth .status')).includes('link pentru parola nouă'));
const rec = await (await fetch(API + '/__recovery?email=ana@test.ro')).json();
const frag = new URLSearchParams({ access_token: rec.access_token, expires_at: rec.expires_at, expires_in: rec.expires_in, refresh_token: rec.refresh_token, token_type: 'bearer', type: 'recovery' });
await p3.page.goto(BASE + '#' + frag);
await p3.page.reload();
await p3.page.waitForSelector('text=Alege o parolă nouă');
await p3.page.fill('.password input', 'scurta');
await p3.page.click('.auth-form button[type=submit]');
check('parola nouă trebuie să aibă cel puțin 8 caractere', await p3.page.evaluate(() => !document.querySelector('.password input').checkValidity()));
await p3.page.fill('.password input', 'parola-noua');
await p3.page.click('.auth-form button[type=submit]');
await p3.page.waitForSelector('.page-header h1:has-text("Jurnal")');
const hashNow = await p3.page.evaluate(() => location.hash);
check('după parola nouă: jurnalul, fără tokenul în adresă', !hashNow.includes('access_token') && (await until(async () => (await p3.page.locator('.brew-row').count()) > 0)) === true, hashNow);
await signOut(p3.page);
await signIn(p3.page, 'ana@test.ro', 'parola-noua');
await p3.page.waitForSelector('.page-header h1:has-text("Jurnal")');
check('intră cu parola nouă', true);

// ---------- 8. Reîncărcare: sesiunea rămâne ----------
await p2.page.reload();
await p2.page.waitForSelector('.page-header h1');
check('după reîncărcare rămâi în cont', !(await p2.page.isVisible('.auth')));

await b.close();
done(errors);
