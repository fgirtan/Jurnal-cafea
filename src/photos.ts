import { getState, saveCoffee } from './db';
import { storedPhoto } from './image';

// Pozele salvate înainte de micșorare (~250 KB) se refac o singură dată, în fundal, la ~40 KB.
// Pe cont, versiunea mică ajunge apoi singură și pe celelalte telefoane.
const BIG = 120_000; // caractere de data URL, ~90 KB
const tried = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

export function shrinkPhotosSoon(delay = 3000) {
  clearTimeout(timer);
  timer = setTimeout(() => void shrinkPhotos(), delay);
}

async function shrinkPhotos() {
  if (running) return;
  running = true;
  try {
    for (const c of getState().coffees) {
      if (!c.photo || c.photo.length < BIG || tried.has(c.id)) continue;
      tried.add(c.id);
      try {
        const small = await storedPhoto(c.photo);
        // Între timp cafeaua s-ar fi putut schimba: pornim de la ce e acum în jurnal.
        const now = getState().coffees.find((x) => x.id === c.id);
        if (now && now.photo === c.photo && small.length < c.photo.length * 0.8) await saveCoffee({ ...now, photo: small });
      } catch {
        // O poză care nu se poate citi rămâne cum e.
      }
    }
  } finally {
    running = false;
  }
}
