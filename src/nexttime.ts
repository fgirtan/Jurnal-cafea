import type { Grinder, MethodType, NextTime } from './types';
import { fmtNum, num } from './util';
import { dialOf, wrapDial } from './dial';

/** Cât înseamnă o atingere pe fiecare buton din „Data viitoare”. */
export const nextSteps = (type: MethodType) => ({
  dose: 1,
  out: type === 'espresso' ? 2 : 10,
  temp: 2,
  time: type === 'espresso' ? 2 : 15,
  steep: 15,
});

export const outWord = (type: MethodType) => (type === 'espresso' ? 'yield' : 'apă');

const signed = (n: number, unit: string) => `${n > 0 ? '+' : '−'}${fmtNum(Math.abs(n))}${unit}`;

/** Doar ce ai ales; null dacă nu ai ales nimic. */
export function cleanNext(n: NextTime): NextTime | null {
  const out: NextTime = {};
  for (const k of ['grind', 'dose', 'out', 'temp', 'time', 'steep'] as const) if (n[k]) out[k] = n[k];
  const note = n.note?.trim();
  if (note) out.note = note;
  return Object.keys(out).length ? out : null;
}

/** „Mai fin”, „+1 g doză”, „+2°C”… pentru card și jurnal. Nota vine separat. */
export function nextLabels(n: NextTime, type: MethodType): string[] {
  const l: string[] = [];
  if (n.grind) l.push(n.grind < 0 ? 'Mai fin' : 'Mai grosier');
  if (n.dose) l.push(`${signed(n.dose, ' g')} doză`);
  if (n.out) l.push(`${signed(n.out, ' g')} ${outWord(type)}`);
  if (n.temp) l.push(signed(n.temp, '°C'));
  if (n.time) l.push(`${signed(n.time, ' s')} timp`);
  if (n.steep) l.push(`${signed(n.steep, ' s')} imersie`);
  return l;
}

export interface Tweakable {
  grind: string;
  dose: string;
  water: string;
  yield: string;
  temp: string;
  time: string; // secunde
  valveOpen?: string; // secunde: când deschizi supapa (V60 Switch)
}

const str = (n: number) => String(Math.max(0, Math.round(n * 100) / 100));

/**
 * Aplică planul peste valorile din formular. Râșnirea se mută cu pasul râșniței, în direcția ei;
 * ce nu se poate aplica (un câmp gol, o treaptă care nu e număr) apare în `skipped`.
 */
export function applyNext<V extends Tweakable>(v: V, n: NextTime, type: MethodType, water: boolean, grinder?: Grinder): { values: V; skipped: string[] } {
  const out = { ...v };
  const skipped: string[] = [];
  const bump = (key: keyof Tweakable, delta: number | undefined, what: string, fix = (x: number) => x) => {
    if (!delta) return;
    const rec = out as Record<keyof Tweakable, string | undefined>;
    const cur = num(rec[key] ?? '');
    if (cur == null) skipped.push(what);
    else rec[key] = str(fix(cur + delta));
  };
  // Pe un cadran, sub 0 se continuă de la capătul celălalt.
  const dial = dialOf(grinder);
  if (n.grind) bump('grind', n.grind * (grinder?.step || 1) * (grinder?.higherIsFiner ? -1 : 1), 'râșnirea', dial ? (x) => wrapDial(x, dial) : undefined);
  bump('dose', n.dose, 'doza');
  bump(type !== 'espresso' && water ? 'water' : 'yield', n.out, type === 'espresso' ? 'yield-ul' : 'apa');
  bump('temp', n.temp, 'temperatura');
  bump('time', n.time, 'timpul');
  // Imersia mai lungă înseamnă supapa deschisă mai târziu.
  bump('valveOpen', n.steep, 'imersia');
  return { values: out, skipped };
}

/** Sugestia din echilibru: acru → mai fin, amar → mai grosier. */
export const suggestedGrind = (taste: number | null) => (taste == null || taste === 0 ? 0 : taste < 0 ? -1 : 1);
