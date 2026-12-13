// Copies the Tesseract.js worker, WASM core and English language data into
// public/ocr so photo recognition works without a CDN (and offline once cached).
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const out = 'public/ocr';
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });

cpSync(join(pkgDir('tesseract.js'), 'dist/worker.min.js'), join(out, 'worker.min.js'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  cpSync(join(pkgDir('tesseract.js-core'), f), join(out, 'core', f));
}
const lang = join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz');
if (!existsSync(lang)) throw new Error('Lipsește eng.traineddata.gz');
cpSync(lang, join(out, 'lang', 'eng.traineddata.gz'));
console.log('OCR files copied to', out);
