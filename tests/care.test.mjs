import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { here } from './lib.mjs';
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:4173/Jurnal-cafea/';
const S = 'http://localhost:54321', P = 'http://localhost:54400';
const procs = [];
const start = (cmd, args, env = {}) => {
  const p = spawn(cmd, args, { env: { ...process.env, DENO_NO_UPDATE_CHECK: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stderr.on('data', (d) => !/Listening on/.test(d) && process.stdout.write('[' + args.at(-1).split('/').pop() + ' ERR] ' + d));
  procs.push(p);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
start(process.execPath, [here('fake-supabase.mjs')]);
start(process.execPath, [here('fake-push.mjs')]);
// Funcția de alarme rulează în Deno, ca pe Supabase (DENO_BIN sau deno din PATH).
start(process.env.DENO_BIN ?? 'deno', ['run', '--allow-net', '--allow-env', here('../supabase/functions/remind/index.ts')], { SUPABASE_URL: S, SUPABASE_SERVICE_ROLE_KEY: 'service-test' });
await sleep(2500);

let fails = 0;
const check = (label, ok, extra = '') => { console.log(ok ? 'PASS' : 'FAIL', label, extra); if (!ok) fails++; };
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } };
const received = async () => j(await fetch(`${P}/__received`));
const plain = async () => j(await fetch(`${S}/__plain`));
const state = async () => j(await fetch(`${S}/__state`));
const until = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
const DAY = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return localDay(d); };

const b = await chromium.launch({ channel: 'chromium' });
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2, locale: 'ro-RO', timezoneId: 'Europe/Bucharest' });
await ctx.grantPermissions(['notifications'], { origin: 'http://localhost:4173' });
// Chromium fără serviciu de push: abonamentul vine de la serviciul de probă (aceleași chei ca un telefon).
await ctx.addInitScript(({ P }) => {
  const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const make = (d) => ({
    endpoint: d.endpoint,
    options: { userVisibleOnly: true, applicationServerKey: fromB64(d.appKey).buffer },
    toJSON: () => ({ endpoint: d.endpoint, keys: d.keys }),
    unsubscribe: async () => { localStorage.removeItem('fakeSub'); return true; },
  });
  PushManager.prototype.subscribe = async function (opts) {
    const d = await (await fetch(P + '/__sub')).json();
    d.appKey = toB64(opts.applicationServerKey);
    localStorage.setItem('fakeSub', JSON.stringify(d));
    return make(d);
  };
  PushManager.prototype.getSubscription = async function () {
    const s = localStorage.getItem('fakeSub');
    return s ? make(JSON.parse(s)) : null;
  };
}, { P });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const text = async (sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim();
const card = (label) => page.locator('.care-card', { has: page.locator(`h2:text-is("${label}")`) });

try {
  // Cont nou
  await page.goto(BASE);
  await page.waitForSelector('.auth');
  await page.click('.segmented button:has-text("Cont nou")');
  await page.fill('input[type=email]', 'eu@test');
  await page.fill('.password input', 'parola123');
  await page.click('.auth-form button[type=submit]');
  await page.waitForSelector('.page-header h1:has-text("Jurnal")');
  await until(async () => (await state()).tables.methods.length >= 5);
  const uid = (await state()).users[0].id;

  // Echipament → Întreținere
  await page.goto(BASE + '#/gear');
  await page.waitForSelector('.care-row');
  check('gear shows maintenance', (await text('.care-row')).includes('Backflush'), await text('.care-row'));
  await page.click('.care-row');
  await page.waitForSelector('.care-card');
  check('three tasks', (await page.locator('.care-card h2').allTextContents()).join('|') === 'Decalcifiere|Mentenanță|Backflush');
  await page.waitForTimeout(3000); console.log('  panel class:', await page.getAttribute('.alarm-panel', 'class'), '|', await text('.alarm-panel'), '| sw:', await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? String(!!r.active) : 'none'; }));
  await page.waitForSelector('.alarm-panel.off');
  check('panel: off', (await text('.alarm-panel')).includes('Pornește alarmele pe acest telefon'));
  await page.screenshot({ path: 'c0-empty.png' });

  // Backflush: acum 8 zile, alarmă
  const bf = card('Backflush');
  await bf.locator('input[type=date]').fill(daysAgo(8));
  await page.waitForTimeout(200);
  check('backflush late 1 day', (await bf.locator('.care-status').textContent()) === 'Întârziat 1 zi', await bf.locator('.care-status').textContent());
  check('backflush "when" line', (await bf.locator('.care-when').textContent()).startsWith('Acum 8 zile, următorul'), await bf.locator('.care-when').textContent());
  await bf.locator('.switch').click();
  await page.waitForSelector('.alarm-panel.on', { timeout: 10000 });
  check('panel: on after toggling alarm', (await text('.alarm-panel')).includes('Alarmele sună pe acest telefon'));
  check('alarm text (overdue)', /^Termenul a trecut: sună la câteva minute după ce pornești alarma, apoi zilnic la 09:00, până bifezi\.$/.test(await bf.locator('.care-alarm-text').textContent()), await bf.locator('.care-alarm-text').textContent());
  const subs = await until(async () => (await plain()).push_subscriptions.filter((s) => s.user_id === uid));
  check('subscription stored on server', subs.length === 1 && subs[0].endpoint.startsWith(P), JSON.stringify(subs.map((s) => s.endpoint)));

  // Decalcifiere: azi, apoi perioade
  const dc = card('Decalcifiere');
  await dc.locator('button:has-text("Am făcut azi")').click();
  await page.waitForTimeout(150);
  check('descale done today', (await dc.locator('.care-status').textContent()) === 'Peste 60 de zile' && (await dc.locator('button.btn.primary').textContent()).includes('Făcut azi'));
  await dc.locator('.care-presets .chip:has-text("3 luni")').click();
  await page.waitForTimeout(150);
  check('descale 3 months', (await dc.locator('.care-status').textContent()) === 'Peste 90 de zile');
  await dc.locator('.care-custom input').fill('45');
  await page.waitForTimeout(150);
  check('descale custom 45', (await dc.locator('.care-status').textContent()) === 'Peste 45 de zile' && (await dc.locator('.field-hint').textContent()) === '45 de zile');
  await dc.locator('.switch').click();
  await page.waitForTimeout(150);
  check('alarm text (future)', /^Sună pe \d+ \w+ la 09:00, apoi în fiecare zi la aceeași oră, până bifezi\.$/.test(await dc.locator('.care-alarm-text').textContent()), await dc.locator('.care-alarm-text').textContent());
  await page.screenshot({ path: 'c1-care.png', fullPage: true });

  // Sincronizat → ceasul serverului trimite backflush-ul
  const synced = await until(async () => {
    const m = (await state()).tables.methods.find((r) => r.user_id === uid && r.data.type === 'espresso');
    return m?.data.care?.backflush?.alarm && m?.data.care?.descale?.every === 45 && m?.data.care?.descale?.alarm ? m : null;
  });
  check('care synced to server', Boolean(synced));
  const espressoId = synced?.id;
  await fetch(`${S}/functions/v1/remind`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"run"}' });
  const got = await received();
  check('server sent backflush alarm', got.length === 1 && got[0].message?.title === 'E timpul pentru backflush' && got[0].message?.url === `#/care/${espressoId}`, JSON.stringify(got[0]?.message ?? got[0]));

  // Proba
  await fetch(`${P}/__clear`);
  await page.click('button:has-text("Trimite o alarmă de probă")');
  await page.waitForSelector('.alarm-msg');
  check('test message in app', (await text('.alarm-msg')).startsWith('Trimisă'), await text('.alarm-msg'));
  check('test reached push service', (await received()).some((r) => r.message?.title === 'Alarma merge'));

  // Service worker-ul arată notificarea și o deschide
  await page.goto(BASE + '#/');
  await page.waitForSelector('.page-header h1:has-text("Jurnal")');
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  await sw.evaluate(async (msg) => {
    const ev = new PushEvent('push', { data: JSON.stringify(msg) });
    self.dispatchEvent(ev);
  }, got[0].message).catch((e) => console.log('  dispatch push failed:', e.message));
  const notes = await until(() => sw.evaluate(async () => (await self.registration.getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag, url: n.data?.url }))).then((n) => (n.length ? n : null)), 4000);
  check('notification shown by service worker', notes?.[0]?.title === 'E timpul pentru backflush' && notes[0].tag === `care-${espressoId}-backflush`, JSON.stringify(notes));
  await sw.evaluate(async () => {
    const [n] = await self.registration.getNotifications();
    self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n }));
  });
  await until(async () => page.url().includes('#/care/'), 4000);
  check('tap opens the care page', page.url().endsWith(`#/care/${espressoId}`), page.url());

  // Jurnal: bannerul, bifat dintr-o apăsare
  await page.goto(BASE + '#/');
  await page.waitForSelector('.care-banner');
  check('journal banner', (await text('.care-banner')).includes('Backflush întârziat 1 zi'), await text('.care-banner'));
  await page.screenshot({ path: 'c2-banner.png' });
  await page.click('.care-banner button:has-text("Am făcut")');
  await page.waitForSelector('.care-banner', { state: 'detached' });
  const m2 = await until(async () => {
    const m = (await state()).tables.methods.find((r) => r.id === espressoId);
    return m?.data.care?.backflush?.last === localDay(new Date()) ? m : null;
  });
  check('marked done, old date in history', m2?.data.care.backflush.history?.[0] === daysAgo(8), JSON.stringify(m2?.data.care.backflush));
  check('new due date in 7 days', m2 && Math.round((Date.parse(m2.data.care.backflush.dueAt) - Date.now()) / DAY) >= 6);

  // Sitele tale, în Echipament
  await page.goto(BASE + `#/method/${espressoId}`);
  await page.waitForSelector('.baskets');
  for (const name of ['AVX convex basket', 'IMS Competition 20']) {
    await page.fill('.baskets input', name);
    await page.click('.baskets button:has-text("Adaugă")');
  }
  check('two baskets listed', (await page.locator('.basket-list li span').allTextContents()).join('|') === 'AVX convex basket|IMS Competition 20');
  await page.locator('.baskets').screenshot({ path: 'c4-baskets.png' });
  await page.click('button:has-text("Salvează modificările")');
  await page.waitForSelector('.gear-list');
  check('gear row shows 2 site', (await text(`a[href="#/method/${espressoId}"]`)).includes('2 site'), await text(`a[href="#/method/${espressoId}"]`));
  const m3 = await until(async () => { const m = (await state()).tables.methods.find((r) => r.id === espressoId); return m?.data.baskets?.length === 2 ? m : null; });
  check('method form keeps maintenance', m3?.data.care?.backflush?.last === localDay(new Date()) && m3?.data.care?.descale?.every === 45, JSON.stringify(m3?.data.care?.backflush));

  // Preparat espresso: sită + WDT
  await page.goto(BASE + '#/coffee/new');
  await page.fill('.field:has-text("Prăjitorie") input', 'Test Roasters');
  await page.fill('.field:has-text("Numele cafelei") input', 'Huila');
  await page.click('button:has-text("Salvează cafeaua")');
  await page.waitForSelector('.hero-name');
  await page.goto(BASE + '#/brew/new');
  await page.click('.chips button:has-text("Espresso")');
  await page.waitForSelector('.puck');
  check('chips are only your baskets', (await page.locator('.basket-chips .chip').allTextContents()).join('|') === 'AVX convex basket|IMS Competition 20', JSON.stringify(await page.locator('.basket-chips .chip').allTextContents()));
  await page.click('.basket-chips .chip:has-text("IMS Competition 20")');
  await page.click('.puck .segmented button:has-text("Cu WDT")');
  check('basket filled from chip', (await page.inputValue('.puck input')) === 'IMS Competition 20');
  await page.locator('.puck').screenshot({ path: 'c3-puck.png' });
  await page.click('button:has-text("Salvează preparatul")');
  await page.waitForSelector('.brew-row');
  check('journal shows basket + WDT', (await text('.brew-meta')).includes('IMS Competition 20 · WDT'), await text('.brew-meta'));
  // Următorul preparat pornește cu aceleași
  await page.goto(BASE + '#/brew/new');
  await page.click('.chips button:has-text("Espresso")');
  await page.waitForSelector('.puck');
  check('next brew keeps basket + WDT', (await page.inputValue('.puck input')) === 'IMS Competition 20' && (await page.getAttribute('.puck .segmented button:has-text("Cu WDT")', 'aria-checked')) === 'true');
  await page.fill('.puck input', 'VST 18 g');
  await page.click('.puck .segmented button:has-text("Fără WDT")');
  await page.click('button:has-text("Salvează preparatul")');
  await page.waitForSelector('.brew-row');
  check('typed basket, without WDT', (await text('.brew-list li:first-child .brew-meta')).includes('VST 18 g · fără WDT'), await text('.brew-list li:first-child .brew-meta'));
  await page.goto(BASE + '#/brew/new');
  await page.click('.chips button:has-text("Espresso")');
  await page.waitForSelector('.puck');
  check('typed basket joins your list', (await page.locator('.basket-chips .chip').allTextContents()).join('|') === 'AVX convex basket|IMS Competition 20|VST 18 g', JSON.stringify(await page.locator('.basket-chips .chip').allTextContents()));
  await page.click('.chips button:has-text("V60")');
  await page.waitForTimeout(150);
  check('V60: no basket/WDT', (await page.locator('.puck').count()) === 0);
  const brews = (await until(async () => { const r = (await state()).tables.brews.filter((x) => x.user_id === uid); return r.length === 2 ? r : null; })) ?? [];
  check('brews on server carry basket/wdt', brews.some((x) => x.data.basket === 'IMS Competition 20' && x.data.wdt === true) && brews.some((x) => x.data.basket === 'VST 18 g' && x.data.wdt === false), JSON.stringify(brews.map((x) => [x.data.basket, x.data.wdt])));

  // Ieșire din cont: alarmele se opresc pe telefon
  await page.goto(BASE + '#/settings');
  await page.click('button:has-text("Ieși din cont")');
  await page.waitForSelector('.auth');
  check('sign-out removes phone subscription', (await until(async () => (await plain()).push_subscriptions.filter((s) => s.user_id === uid).length === 0)) && !(await page.evaluate(() => localStorage.getItem('fakeSub'))));

  // Fără cont
  await page.click('button:has-text("Folosește fără cont")');
  await page.waitForSelector('.page-header h1:has-text("Jurnal")');
  await page.goto(BASE + '#/care');
  await page.waitForSelector('.alarm-panel.local');
  check('local mode: explains alarms need an account', (await text('.alarm-panel')).includes('au nevoie de cont'));
} catch (e) {
  console.error(e);
  fails++;
} finally {
  check('no page errors', errors.length === 0, JSON.stringify(errors));
  await b.close();
  procs.forEach((p) => p.kill());
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
}
