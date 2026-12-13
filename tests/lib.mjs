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
