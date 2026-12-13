import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import './style.css';
import { App } from './app';
import { initDB } from './db';

registerSW({ immediate: true });

initDB()
  .catch((err) => {
    document.body.innerHTML = `<p style="padding:24px;font-family:sans-serif">Baza de date locală nu a putut fi deschisă: ${String(err?.message ?? err)}. Dacă folosești navigarea privată, deschide aplicația într-o fereastră normală.</p>`;
    throw err;
  })
  .then(() => render(<App />, document.getElementById('app')!));
