import type { Dial, Grinder } from './types';

/** Butonul Eureka Mignon: 0–19 pe o tură, cu 4 diviziuni între numere (pas de 0,25). */
export const MIGNON_DIAL: Dial = { count: 20, divisions: 4 };

const valid = (d: Dial) => Number.isInteger(d.count) && d.count >= 2 && d.count <= 100 && Number.isInteger(d.divisions) && d.divisions >= 1 && d.divisions <= 20;

/** Cadranul râșniței: cel ales în Echipament; la o Mignon nesetată încă, cel de pe butonul ei. */
export function dialOf(g?: Pick<Grinder, 'name' | 'dial'> | null): Dial | null {
  if (!g) return null;
  if (g.dial !== undefined) return g.dial && valid(g.dial) ? g.dial : null;
  return /mignon/i.test(g.name) ? MIGNON_DIAL : null;
}

/** Cadranul se rotește: după ultimul număr vine iar 0 (și invers). */
export function wrapDial(n: number, d: Dial): number {
  const w = ((n % d.count) + d.count) % d.count;
  return Math.round(w * 100) / 100;
}
