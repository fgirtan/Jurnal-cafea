// Sesiunea rămâne deschisă fără internet (și cu tokenul expirat), modificările se trimit când revine conexiunea,
// iar o sesiune refuzată de server te scoate din cont.
import { chromium, devices } from 'playwright';
import { BASE, API, check, done, startFakeSupabase } from './lib.mjs';

await startFakeSupabase();
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.goto(BASE);
await page.waitForSelector('.auth');
await page.click('.segmented button:has-text("Cont nou")');
await page.fill('input[type=email]', 'stay@test.ro');
await page.fill('.password input', 'parola-stay');
await page.click('.auth-form button[type=submit]');
await page.waitForSelector('.page-header h1:has-text("Jurnal")');
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Stay Roasters');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');
await page.waitForTimeout(2500);
// o oră mai târziu: tokenul a expirat
const expire = () => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('jurnal-cafea-auth'));
  s.expires_at = Math.floor(Date.now() / 1000) - 60;
  localStorage.setItem('jurnal-cafea-auth', JSON.stringify(s));
});
await expire();
// fără conexiune la server
await page.route(API + '/**', (r) => r.abort('internetdisconnected'));
await page.goto(BASE + '#/');
await page.reload();
await page.waitForSelector('.page-header h1', { timeout: 10000 });
await page.waitForTimeout(1500);
check('fără internet, cu tokenul expirat: rămâi în jurnal', !(await page.isVisible('.auth')));
await page.goto(BASE + '#/coffees');
check('cafeaua salvată se vede offline', await page.isVisible('text=Stay Roasters'));
await page.goto(BASE + '#/coffee/new');
await page.fill('.field:has-text("Prăjitorie") input', 'Fara Semnal');
await page.click('button:has-text("Salvează cafeaua")');
await page.waitForSelector('.hero-name');
await page.goto(BASE + '#/settings');
await page.waitForTimeout(2500);
// Serverul nu răspunde (navigator.onLine rămâne true): fie încă încearcă, fie spune că nu e internet.
check('Setări: modificarea așteaptă, fără eroare', /^(Fără internet\. O modificare|Se sincronizează)/.test((await page.textContent('.sync-line'))?.trim() ?? ''), (await page.textContent('.sync-line'))?.trim());
// revine conexiunea
await page.unroute(API + '/**');
await page.evaluate(() => window.dispatchEvent(new Event('online')));
const t0 = Date.now();
let ok = false;
while (Date.now() - t0 < 40000) {
  const st = await (await fetch(API + '/__state')).json();
  if (st.tables.coffees.some((r) => r.data.brand === 'Fara Semnal')) { ok = true; break; }
  await page.waitForTimeout(500);
  if ((Date.now() - t0) % 5000 < 600) await page.evaluate(() => window.dispatchEvent(new Event('online')));
}
check('la revenirea conexiunii, cafeaua ajunge pe server', ok);
check('și rămâi în cont', !(await page.isVisible('.auth')));
check('tokenul s-a reînnoit', await page.evaluate(() => JSON.parse(localStorage.getItem('jurnal-cafea-auth')).expires_at * 1000 > Date.now()));
// sesiune refuzată de server (ex. ieșire de pe toate dispozitivele): refresh token invalid
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('jurnal-cafea-auth'));
  s.expires_at = Math.floor(Date.now() / 1000) - 60;
  s.refresh_token = 'revocat';
  localStorage.setItem('jurnal-cafea-auth', JSON.stringify(s));
});
await page.reload();
await page.waitForTimeout(3000);
check('sesiune refuzată de server: ecranul de cont', await page.isVisible('.auth'));
await b.close();
done(errors);
