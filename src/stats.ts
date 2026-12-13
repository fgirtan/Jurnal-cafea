import type { Brew, Coffee } from './types';
import { dayKey, deNum, fmtNum } from './util';

// ---------- Punga: cât a mai rămas ----------

/** Gramajul de pe pungă: „250”, „250 g”, „1 kg”, „0,5 kg”. */
export function bagGrams(weight: string): number | null {
  const t = weight.trim().toLowerCase().replace(',', '.');
  const m = t.match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  if (!(n > 0)) return null;
  return /kg/.test(t) ? n * 1000 : n;
}

export interface BagState {
  start: number; // gramele de la care numărăm (gramajul pungii sau ultima cântărire)
  weighed: boolean; // pornim de la o cântărire, nu de la gramajul de pe pungă
  used: number;
  count: number; // preparate de atunci
  left: number; // niciodată sub zero
  per: number | null; // doza obișnuită
  servings: number | null; // câte preparate mai ies
  low: boolean; // ajunge pentru cel mult un preparat
  empty: boolean;
}

/** Gramajul (sau ultima cântărire) minus dozele notate de atunci; null fără gramaj. */
export function bagState(c: Coffee, brews: Brew[]): BagState | null {
  const start = c.bag?.left ?? bagGrams(c.weight);
  if (start == null || start <= 0) return null;
  const since = c.bag?.at ?? -Infinity;
  const mine = brews.filter((b) => b.coffeeId === c.id);
  const counted = mine.filter((b) => b.date > since);
  const used = counted.reduce((sum, b) => sum + (b.dose ?? 0), 0);
  const left = Math.max(0, start - used);
  // Doza obișnuită: media ultimelor 5 cu cafeaua asta, altfel a ultimelor 5 din jurnal.
  const doses = (mine.some((b) => b.dose) ? mine : brews).flatMap((b) => (b.dose ? [b.dose] : [])).slice(0, 5);
  const per = doses.length ? doses.reduce((a, b) => a + b, 0) / doses.length : null;
  const servings = per ? Math.floor(left / per) : null;
  return {
    start,
    weighed: Boolean(c.bag),
    used,
    count: counted.length,
    left,
    per,
    servings,
    empty: left <= 0 || servings === 0,
    low: servings != null && servings <= 1,
  };
}

/** „~40 g rămase”, rotunjit ca să nu pară mai precis decât e. */
export const leftText = (g: number) => `~${fmtNum(g >= 20 ? Math.round(g / 5) * 5 : Math.round(g))} g`;

// ---------- Vârsta cafelei: zile de la prăjire ----------

/** Zile de la prăjire până în ziua preparatului; null fără dată sau dacă preparatul e dinainte. */
export function roastAge(roastDate: string, ts: number): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(roastDate)) return null;
  const [y, m, d] = roastDate.split('-').map(Number);
  const days = Math.round((dayKey(ts) - new Date(y, m - 1, d).getTime()) / 86_400_000);
  return days >= 0 ? days : null;
}

/** „12 zile de la prăjire”, „o zi de la prăjire”, „ziua prăjirii”. */
export function ageText(n: number): string {
  if (n === 0) return 'ziua prăjirii';
  return n === 1 ? 'o zi de la prăjire' : `${deNum(n)} zile de la prăjire`;
}

export const AGE_BUCKETS: { label: string; from: number; to: number }[] = [
  { label: 'Primele 6 zile', from: 0, to: 6 },
  { label: 'Zilele 7–13', from: 7, to: 13 },
  { label: 'Zilele 14–20', from: 14, to: 20 },
  { label: 'Zilele 21–29', from: 21, to: 29 },
  { label: 'De la 30 de zile', from: 30, to: Infinity },
];

export interface AgeRow {
  label: string;
  avg: number;
  count: number;
}

/**
 * Nota medie pe vârsta cafelei, din preparatele cu notă și cu data prăjirii.
 * Null dacă sunt prea puține ca să spună ceva (sub `min` preparate sau o singură perioadă).
 */
export function ratingByAge(brews: Brew[], coffees: Coffee[], min = 4): AgeRow[] | null {
  const roast = new Map(coffees.map((c) => [c.id, c.roastDate]));
  const rows = AGE_BUCKETS.map((b) => ({ ...b, sum: 0, count: 0 }));
  let total = 0;
  for (const b of brews) {
    if (!b.rating) continue;
    const age = roastAge(roast.get(b.coffeeId) ?? '', b.date);
    if (age == null) continue;
    const row = rows.find((r) => age >= r.from && age <= r.to);
    if (!row) continue;
    row.sum += b.rating;
    row.count++;
    total++;
  }
  const used = rows.filter((r) => r.count > 0);
  if (total < min || used.length < 2) return null;
  return used.map((r) => ({ label: r.label, avg: r.sum / r.count, count: r.count }));
}
