// Unelte comune pentru testele din browser (rulate de tests/run.mjs).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BASE = 'http://localhost:4173/Jurnal-cafea/';
export const API = 'http://localhost:54321';
export const here = (name) => fileURLToPath(new URL(name, import.meta.url));

const procs = [];
process.on('exit', () => procs.forEach((p) => p.kill()));

/** Pornește un server de probă (Supabase, push) și așteaptă să răspundă. */
export async function startServer(file, url, env = {}) {
  const p = spawn(process.execPath, [here(file)], { env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'] });
  procs.push(p);
  await waitFor(url);
  return p;
}

export async function waitFor(url, ms = 15000) {
  const t0 = Date.now();
  for (;;) {
    try {
      await fetch(url);
      return;
    } catch {
      if (Date.now() - t0 > ms) throw new Error(`${url} nu răspunde`);
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}

/** Supabase de probă (autentificare + tabele, cu „RLS” pe user_id). */
export const startFakeSupabase = (env = {}) => startServer('fake-supabase.mjs', `${API}/__state`, env);

let fails = 0;
export function check(label, ok, extra = '') {
  console.log(ok ? 'PASS' : 'FAIL', label, ok ? '' : extra);
  if (!ok) fails++;
}

/** Încheie testul: cod de ieșire 1 dacă a picat ceva. */
export function done(errors = []) {
  check('fără erori în pagină', errors.length === 0, JSON.stringify(errors));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
}

/** Verifică ecranul curent cu axe (contrast și structură), în tema deschisă și în cea închisă. */
export async function axeCheck(page, name) {
  const { readFileSync } = await import('node:fs');
  const { createRequire } = await import('node:module');
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300); // culorile butoanelor au o tranziție scurtă
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: axe });
    const bad = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] });
      return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical' || v.id === 'empty-heading')
        .map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0].target.join(' ')}`);
    });
    check(`axe ${scheme}: ${name}`, bad.length === 0, bad.join(' | '));
  }
  await page.emulateMedia({ colorScheme: 'light' });
}
