// Testele din browser: construiește aplicația pentru un Supabase de probă (localhost:54321),
// pornește `vite preview` și rulează pe rând fiecare tests/*.test.mjs.
//   npm test                    toate
//   npm test -- switch valve    doar cele care conțin „switch” sau „valve” în nume
//   npm test -- --no-build      fără build (folosește dist/ existent)
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { BASE, here, waitFor } from './lib.mjs';

const root = here('..');
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const env = {
  ...process.env,
  VITE_SUPABASE_URL: 'http://localhost:54321',
  VITE_SUPABASE_KEY: 'sb_publishable_test',
  BASE_PATH: '/Jurnal-cafea/',
};

if (!args.includes('--no-build')) {
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, env, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const preview = spawn(process.execPath, [here('../node_modules/vite/bin/vite.js'), 'preview', '--port', '4173', '--strictPort'], { cwd: root, env, stdio: 'ignore' });
process.on('exit', () => preview.kill());
await waitFor(BASE);

// Pozele de ecran și fișierele scrise de teste ajung în tests/.out (nu intră în git).
const out = here('.out');
mkdirSync(out, { recursive: true });
const files = readdirSync(here('.'))
  .filter((f) => f.endsWith('.test.mjs') && (!only.length || only.some((o) => f.includes(o))))
  .sort();

const failed = [];
for (const f of files) {
  console.log(`\n=== ${f}`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [here(f)], { cwd: out, env, stdio: 'inherit', timeout: 5 * 60_000 });
  const ok = r.status === 0;
  console.log(`--- ${f}: ${ok ? 'ok' : 'PICAT'} (${Math.round((Date.now() - t0) / 1000)} s)`);
  if (!ok) failed.push(f);
}
console.log(failed.length ? `\nAu picat: ${failed.join(', ')}` : `\nAu trecut toate cele ${files.length} teste.`);
process.exit(failed.length ? 1 : 0);
