// Cheia Claude în cont: o păstrează funcția label (în Deno, ca pe Supabase), criptată și verificată la
// Anthropic (unul de probă). Cheia veche de pe telefon se mută în cont, merge de pe alt telefon,
// modelul se schimbă din orice telefon, iar ștearsă dintr-un loc nu mai merge nicăieri.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';
import { API, BASE, axeCheck, check, done, here, startFakeSupabase, startServer, waitFor } from './lib.mjs';

const A = 'http://localhost:54500';
const GOOD = 'sk-ant-test-good-0000000000wxyz';
const NO_HAIKU = 'sk-ant-test-nohaiku-00000000abcd';
const FN = `${API}/functions/v1/label`;

await startFakeSupabase();
await startServer('fake-anthropic.mjs', `${A}/__requests`);
const deno = spawn(process.env.DENO_BIN ?? 'deno', ['run', '--allow-net', '--allow-env', here('../supabase/functions/label/index.ts')], {
  env: {
    ...process.env,
    DENO_NO_UPDATE_CHECK: '1',
    DENO_SERVE_ADDRESS: 'tcp:0.0.0.0:8001',
    SUPABASE_URL: API,
    SUPABASE_SERVICE_ROLE_KEY: 'service-test',
    LABEL_SECRET: Buffer.alloc(32, 7).toString('base64url'),
    ANTHROPIC_BASE_URL: A,
  },
  stdio: ['ignore', 'ignore', 'pipe'],
});
deno.stderr.on('data', (d) => !/Listening on|Download|Check|Warning/.test(d) && process.stdout.write('[label] ' + d));
process.on('exit', () => deno.kill());
await waitFor('http://localhost:8001/', 90_000); // prima pornire descarcă SDK-ul

const errors = [];
const b = await chromium.launch();
async function phone() {
  const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ro-RO' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page };
}
const text = async (page, sel) => (await page.textContent(sel))?.replace(/\s+/g, ' ').trim();
const until = async (fn, ms = 10000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v || Date.now() - t0 > ms) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
};
const requests = async () => (await fetch(`${A}/__requests`)).json();
const keyRows = async () => (await (await fetch(`${API}/__plain`)).json()).jc_claude_keys ?? [];
const userId = async (email) => (await (await fetch(`${API}/__state`)).json()).users.find((u) => u.email === email).id;
const tokenOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('jurnal-cafea-auth')).access_token);
const fn = (body, token) =>
  fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

async function signUp(page, email) {
  await page.goto(BASE);
  await page.waitForSelector('.auth');
  await page.click('.segmented button:has-text("Cont nou")');
  await page.fill('input[type=email]', email);
  await page.fill('.password input', 'parola-test');
  await page.click('.auth-form button[type=submit]');
  await page.waitForSelector('.tabbar');
}
async function signIn(page, email) {
  await page.goto(BASE);
  await page.waitForSelector('.auth');
  await page.fill('input[type=email]', email);
  await page.fill('.password input', 'parola-test');
  await page.click('.auth-form button[type=submit]');
  await page.waitForSelector('.tabbar');
}
const label = readFileSync(here('label.png'));
async function photo(page) {
  await page.goto(BASE + '#/coffee/new');
  await page.waitForSelector('.photo-panel');
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'punga.png', mimeType: 'image/png', buffer: label });
  await page.waitForSelector('.status.done, .status.error', { timeout: 20000 });
}
const lastRead = async () => (await requests()).filter((r) => r.path === '/v1/messages').at(-1);

// ---------- Același prompt cu sau fără cont ----------
const grab = (file, re) => readFileSync(here(file), 'utf8').match(re)?.[1];
const SYS = /const SYSTEM = `([\s\S]*?)`;/;
const FIELDS = /const FIELDS[^=]*= \[([\s\S]*?)\]/;
check('promptul de pe server e același cu cel din browser', grab('../supabase/functions/label/index.ts', SYS) === grab('../src/extract/claude.ts', SYS));
check('aceleași câmpuri', grab('../supabase/functions/label/index.ts', FIELDS) === grab('../src/extract/claude.ts', FIELDS));

// ---------- Fără cont, funcția nu răspunde ----------
check('fără token: 401', (await fn({ action: 'status' })).status === 401);
check('token fals: 401', (await fn({ action: 'status' }, 'nu-e-token')).status === 401);

// ---------- Telefonul 1: cheia veche de pe telefon se mută în cont ----------
const p1 = await phone();
await signUp(p1.page, 'ana@test.ro');
const ana = await userId('ana@test.ro');
await p1.page.evaluate(([k, uid]) => localStorage.setItem(`apiKey:${uid}`, k), [GOOD, ana]);
await p1.page.goto(BASE + '#/settings');
await p1.page.waitForSelector('.key-saved', { timeout: 10000 });
check('cheia veche s-a mutat: mesaj', (await text(p1.page, '.settings-block .status.done')).includes('Am mutat cheia Claude'));
check('în Setări: se termină în wxyz', (await text(p1.page, '.key-saved')).includes('wxyz'));
check('pe telefon nu mai e cheia', (await p1.page.evaluate((uid) => localStorage.getItem(`apiKey:${uid}`), ana)) === null);
let rows = await keyRows();
check('pe server: un rând, criptat', rows.length === 1 && rows[0].user_id === ana && !rows[0].sealed.includes(GOOD) && !rows[0].sealed.includes('wxyz') && rows[0].hint === '…wxyz', JSON.stringify(rows));
check('modelul implicit: Opus', rows[0].model === 'claude-opus-5-5');
const checked = (await requests()).filter((r) => r.path.startsWith('/v1/models/'));
check('cheia verificată la Anthropic (fără cost: doar datele modelului)', checked.length === 1 && checked[0].key === 'wxyz' && checked[0].model === 'claude-opus-5-5', JSON.stringify(checked));
const sealed1 = rows[0].sealed;

// O cheie greșită nu o înlocuiește pe cea bună.
await p1.page.fill('input[type=password]', 'sk-ant-api03-gresita-00000000');
await p1.page.click('.settings-block button:has-text("Salvează")');
await p1.page.waitForSelector('.settings-block .status.error');
check('cheie respinsă de Anthropic: mesaj', (await text(p1.page, '.settings-block .status.error')).includes('Cheia API nu e validă'));
await p1.page.fill('input[type=password]', 'nu-e-o-cheie');
await p1.page.click('.settings-block button:has-text("Salvează")');
await until(async () => (await text(p1.page, '.settings-block .status.error')).includes('sk-ant-'));
check('altceva decât o cheie: mesaj', (await text(p1.page, '.settings-block .status.error')).includes('începe cu sk-ant-'));
check('cheia bună a rămas', (await keyRows())[0].sealed === sealed1);

// Doar alt model, fără să scrii din nou cheia.
await p1.page.fill('input[type=password]', '');
await p1.page.selectOption('.settings-block select', 'claude-haiku-5-5');
await p1.page.click('.settings-block button:has-text("Salvează")');
await until(async () => (await text(p1.page, '.settings-block .status.done')) === 'Am schimbat modelul.');
check('modelul schimbat în cont', (await keyRows())[0].model === 'claude-haiku-5-5' && (await keyRows())[0].sealed === sealed1);
await axeCheck(p1.page, 'Setări, cheie în cont');

// Poza trece prin server, cu modelul din cont.
await photo(p1.page);
check('poza citită prin server', (await text(p1.page, '.status.done')).startsWith('Am completat'), await text(p1.page, '.status'));
check('câmpurile completate', (await p1.page.inputValue('.field:has-text("Prăjitorie") input')) === 'Origo' && (await p1.page.inputValue('.field:has-text("Numele cafelei") input')) === 'Guji Hambela');
check('gramajul doar cu cifre, data invalidă ignorată', (await p1.page.inputValue('.field:has-text("Gramaj") input')) === '250' && (await p1.page.inputValue('.field:has-text("Data prăjirii") input')) === '');
let r = await lastRead();
check('cererea la Claude: Haiku, fără fallback, JSON, effort low, cu poza', r.model === 'claude-haiku-5-5' && r.beta === '' && r.fallbacks === undefined && r.format === 'json_schema' && r.effort === 'low' && r.image > 1000 && r.key === 'wxyz', JSON.stringify(r));

// ---------- Telefonul 2: același cont, cheia e deja acolo ----------
const p2 = await phone();
await signIn(p2.page, 'ana@test.ro');
await p2.page.goto(BASE + '#/coffee/new');
await p2.page.waitForSelector('.photo-panel');
check('alt telefon: nu mai cere cheia', await until(async () => (await p2.page.locator('text=adaugă o cheie Claude').count()) === 0));
await p2.page.goto(BASE + '#/settings');
await p2.page.waitForSelector('.key-saved');
check('alt telefon: cheia și modelul din cont', (await text(p2.page, '.key-saved')).includes('wxyz') && (await p2.page.inputValue('.settings-block select')) === 'claude-haiku-5-5');
check('alt telefon: câmpul de cheie gol', (await p2.page.inputValue('input[type=password]')) === '');
// O cheie fără acces la modelul ales e refuzată.
await p2.page.fill('input[type=password]', NO_HAIKU);
await p2.page.click('.settings-block button:has-text("Salvează")');
await p2.page.waitForSelector('.settings-block .status.error');
check('cheie fără acces la model: mesaj', (await text(p2.page, '.settings-block .status.error')).includes('nu are acces la acest model'));
await p2.page.fill('input[type=password]', '');
await p2.page.selectOption('.settings-block select', 'claude-opus-5-5');
await p2.page.click('.settings-block button:has-text("Salvează")');
await until(async () => (await keyRows())[0]?.model === 'claude-opus-5-5');
await photo(p2.page);
r = await lastRead();
check('alt telefon: citire cu Opus și fallback pe server', r.model === 'claude-opus-5-5' && r.beta === 'server-side-fallback-2026-07-01' && r.fallbacks === 'default', JSON.stringify(r));
check('alt telefon: nicio cheie în browser', !(await p2.page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('apiKey') || localStorage.getItem(k).includes('sk-ant-')))));

// ---------- Ștearsă de pe telefonul 1, nu mai merge nici pe 2 ----------
await p1.page.goto(BASE + '#/settings');
await p1.page.waitForSelector('.key-saved');
await p1.page.click('button:has-text("Șterge cheia")');
await p1.page.waitForSelector('.settings-block .status.done:has-text("ștearsă din cont")');
check('ștearsă: nu mai apare în Setări', (await p1.page.locator('.key-saved').count()) === 0 && (await keyRows()).length === 0);
await photo(p2.page);
check('telefonul 2 află că nu mai e cheia', (await text(p2.page, '.status.error')).includes('Contul nu are o cheie Claude'));
check('telefonul 2 oferă citirea offline', (await p2.page.locator('button:has-text("Citește offline")').count()) === 1);
check('telefonul 2 nu mai ține minte cheia', (await p2.page.evaluate((uid) => localStorage.getItem(`claudeKey:${uid}`), ana)) === null);

// ---------- Cheia unui cont nu se deschide în alt cont ----------
await fn({ action: 'save', key: GOOD }, await tokenOf(p1.page));
const p3 = await phone();
await signUp(p3.page, 'bogdan@test.ro');
const bogdan = await userId('bogdan@test.ro');
const t3 = await tokenOf(p3.page);
check('alt cont: nu vede cheia Anei', (await (await fn({ action: 'status' }, t3)).json()).key === false);
const anaRow = (await keyRows()).find((x) => x.user_id === ana);
await fetch(`${API}/rest/v1/jc_claude_keys`, { method: 'POST', headers: { apikey: 'service-test', 'content-type': 'application/json' }, body: JSON.stringify({ ...anaRow, user_id: bogdan }) });
const stolen = await (await fn({ action: 'read', image: label.toString('base64') }, t3)).json();
check('rândul copiat în alt cont nu se poate citi', stolen.code === 'no_key' && /nu mai poate fi citită/.test(stolen.error), JSON.stringify(stolen));
check('acțiune necunoscută: 400', (await fn({ action: 'altceva' }, t3)).status === 400);
check('poză stricată: 400', (await fn({ action: 'read', image: '<script>' }, await tokenOf(p1.page))).status === 400);

// ---------- Ieșirea din cont uită cheia de pe telefon ----------
await p1.page.goto(BASE + '#/');
await p1.page.goto(BASE + '#/settings');
await p1.page.waitForSelector('.key-saved');
await p1.page.click('button:has-text("Ieși din cont")');
await p1.page.waitForSelector('.auth');
check('după ieșire: nimic despre cheie pe telefon', (await p1.page.evaluate((uid) => localStorage.getItem(`claudeKey:${uid}`), ana)) === null);
check('după ieșire: cheia rămâne în cont', (await keyRows()).some((x) => x.user_id === ana));

// ---------- Fără cont, cheia stă în browser, ca înainte ----------
const p4 = await phone();
await p4.page.goto(BASE);
await p4.page.click('button:has-text("Folosește fără cont")');
await p4.page.waitForSelector('.tabbar');
await p4.page.goto(BASE + '#/settings');
check('fără cont: textul spune că stă în browser', (await text(p4.page, '.settings-block:has(.section-title:has-text("Citirea"))')).includes('Rămâne doar în acest browser'));
const before = (await requests()).length;
await p4.page.fill('input[type=password]', GOOD);
await p4.page.click('.settings-block button:has-text("Salvează")');
await p4.page.waitForSelector('.settings-block .status.done');
check('fără cont: salvată pe telefon, fără server', (await p4.page.evaluate(() => localStorage.getItem('apiKey'))) === GOOD && (await requests()).length === before);

await b.close();
done(errors);
