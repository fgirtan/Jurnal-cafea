import { registerSW } from 'virtual:pwa-register';

// Versiunea nouă a aplicației se descarcă în fundal și așteaptă. O pornim doar când nu ești
// într-un formular, ca reîncărcarea să nu șteargă ce ai scris (sau cronometrul pornit).

/** Paginile pe care o reîncărcare ar pierde ce ai completat. */
export function onForm(hash = location.hash): boolean {
  const [a, b, c] = hash.replace(/^#\/?/, '').split('?')[0].split('/');
  if (a === 'coffee') return b === 'new' || c === 'edit';
  return ['brew', 'grinder', 'method', 'recipe', 'care', 'settings'].includes(a);
}

const openedAt = Date.now();
let waiting = false;
let apply: ((reload?: boolean) => Promise<void>) | null = null;

function applyIfSafe() {
  if (waiting && apply && !onForm() && !document.querySelector('[data-busy]')) {
    waiting = false;
    void apply(true);
  }
}

export function startUpdates() {
  let lastCheck = Date.now();
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true;
      // Găsită chiar la deschidere: o pornim pe loc, dacă nu ai intrat direct într-un formular.
      if (Date.now() - openedAt < 15_000) applyIfSafe();
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Pe telefon aplicația poate sta deschisă zile întregi: verificăm din când în când dacă e o versiune nouă.
      const check = () => {
        if (navigator.onLine === false || Date.now() - lastCheck < 30 * 60_000) return;
        lastCheck = Date.now();
        void registration.update().catch(() => {});
      };
      setInterval(check, 60 * 60_000);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
  });
  // Momentele bune: când ajungi pe o pagină fără formular sau când ieși din aplicație.
  addEventListener('hashchange', applyIfSafe);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && applyIfSafe());
}
