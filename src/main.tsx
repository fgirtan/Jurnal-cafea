import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import './style.css';
import { App } from './app';
import { bootstrap } from './session';

registerSW({ immediate: true });

// Apăsarea pe o alarmă cu aplicația deja deschisă: du-te la pagina alarmei.
navigator.serviceWorker?.addEventListener('message', (e) => {
  const url = (e.data as { type?: string; url?: string } | null)?.url;
  if ((e.data as { type?: string })?.type === 'open' && url && new URL(url).origin === location.origin) location.href = url;
});

render(<App />, document.getElementById('app')!);
void bootstrap();
