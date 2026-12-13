import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import './style.css';
import { App } from './app';
import { bootstrap } from './session';

registerSW({ immediate: true });

render(<App />, document.getElementById('app')!);
void bootstrap();
