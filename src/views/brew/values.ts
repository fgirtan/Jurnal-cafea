import { getState } from '../../db';
import { clock } from '../../methods';
import type { Brew, Method, MethodType, Pours, Recipe, Valve } from '../../types';
import { fmtNum, formatTime, num, parseTime, uid } from '../../util';
import type { BrewRecipe } from '../../recipes';
import { guideRatio, guideText, poursFromGuide, scaleGuide } from '../../guide';

/** Valorile formularului de preparat, ca text, așa cum sunt în câmpuri. */
export interface Values {
  grinderId: string;
  grind: string;
  dose: string;
  water: string;
  yield: string;
  time: string;
  temp: string;
  milkOn: boolean;
  milkDrink: string;
  milkType: string;
  milkAmount: string;
  basket: string;
  wdt: boolean | null;
  valveClose: string; // secunde
  valveOpen: string; // secunde
  steepTemp: string;
  valveWater: string; // g turnate cu supapa închisă
  bloomWater: string;
  bloomTime: string; // secunde
  pours: PourValues[];
  poursAuto?: boolean; // turnările vin din pașii rețetei și le urmează (apa, doza) până le schimbi tu
}

/** O turnare, ca text; `id` ține doar rândul pe loc în formular. */
export interface PourValues {
  id: string;
  water: string;
  wait: string; // secunde de la începutul turnării dinainte
}

export const s = (n: number | null | undefined) => (n == null ? '' : fmtNum(n));
export const timeStr = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n)));

export function valuesFrom(b: Brew): Values {
  return {
    grinderId: b.grinderId, grind: b.grind, dose: s(b.dose), water: s(b.water), yield: s(b.yield), time: timeStr(b.time), temp: s(b.temp),
    milkOn: Boolean(b.milk), milkDrink: b.milk?.drink ?? '', milkType: b.milk?.type ?? '', milkAmount: s(b.milk?.amount),
    basket: b.basket ?? '', wdt: b.wdt ?? null,
    ...valveValues(b.valve),
    ...pourValues(b.pours),
  };
}

type ValveKeys = 'valveClose' | 'valveOpen' | 'steepTemp' | 'valveWater';
type PourKeys = 'bloomWater' | 'bloomTime' | 'pours';

export function valveValues(vl: Valve | null | undefined): Pick<Values, ValveKeys> {
  return { valveClose: timeStr(vl?.close), valveOpen: timeStr(vl?.open), steepTemp: s(vl?.temp), valveWater: s(vl?.water) };
}

/** Supapa din formular; null dacă n-ai notat nimic (a stat deschisă, ca la V60). */
export function valveFrom(v: Pick<Values, ValveKeys>): Valve | null {
  const close = parseTime(v.valveClose);
  const open = parseTime(v.valveOpen);
  const temp = num(v.steepTemp);
  const water = num(v.valveWater);
  if (close == null && open == null && temp == null && water == null) return null;
  return { close, open, temp, ...(water != null ? { water } : {}) };
}

export const newPour = (water = '', wait = ''): PourValues => ({ id: uid(), water, wait });

export function pourValues(p: Pours | null | undefined): Pick<Values, PourKeys> {
  return {
    bloomWater: s(p?.bloom?.water),
    bloomTime: timeStr(p?.bloom?.time),
    pours: (p?.pours ?? []).map((x) => newPour(s(x.water), timeStr(x.wait))),
  };
}

/** Bloom-ul și turnările din formular; null dacă n-ai notat nimic. Rândurile goale nu se păstrează. */
export function poursFrom(v: Pick<Values, PourKeys>): Pours | null {
  const bw = num(v.bloomWater);
  const bt = parseTime(v.bloomTime);
  const bloom = bw == null && bt == null ? null : { water: bw, time: bt };
  const pours = v.pours
    .map((p) => ({ water: num(p.water), wait: parseTime(p.wait) }))
    .filter((p) => p.water != null || p.wait != null)
    .map((p, i) => (i === 0 ? { ...p, wait: null } : p));
  return bloom || pours.length ? { bloom, pours } : null;
}

/** O ciornă de dinainte de turnări nu are câmpurile lor. */
export function withPourDefaults(v: Values): Values {
  const o: Partial<Values> = v;
  return { ...v, valveWater: o.valveWater ?? '', bloomWater: o.bloomWater ?? '', bloomTime: o.bloomTime ?? '', pours: o.pours ?? [] };
}

/**
 * Turnările din pașii rețetei, pentru apa și doza din formular; null dacă rețeta n-are pași cu grame
 * (atunci rămân cele de acum).
 */
export function recipePours(v: Values, r: Recipe): Pick<Values, PourKeys | 'valveWater' | 'poursAuto'> | null {
  const g = guideText(r);
  const got = g ? poursFromGuide({ ...r, guide: scaleGuide(g, guideRatio(r, v.water, v.dose)) }) : null;
  if (!got) return null;
  const valveWater = got.valveWater != null ? s(got.valveWater) : s(r.valve?.water) || (r.valve === undefined ? v.valveWater : '');
  return { ...pourValues(got.pours), valveWater, poursAuto: true };
}

/** Aceleași turnări (fără id-urile rândurilor)? */
export const samePours = (a: Pick<Values, PourKeys | 'valveWater'>, b: Pick<Values, PourKeys | 'valveWater'>) =>
  JSON.stringify([poursFrom(a), num(a.valveWater)]) === JSON.stringify([poursFrom(b), num(b.valveWater)]);

/** Valorile rețetei peste cele propuse. La cele incluse râșnița și gradul rămân ale tale; la ale tale vin din rețetă. */
export function withRecipe(v: Values, r: BrewRecipe): Values {
  const ownGrinder = r.grinderId && getState().grinders.some((g) => g.id === r.grinderId && !g.archived);
  const out: Values = {
    ...v,
    ...(ownGrinder ? { grinderId: r.grinderId!, grind: r.grindSetting ?? v.grind } : {}),
    dose: s(r.dose),
    water: s(r.water),
    yield: s(r.yield),
    temp: r.temp === undefined ? v.temp : s(r.temp),
    time: r.time === undefined ? v.time : timeStr(r.time),
    ...(r.valve === undefined ? {} : valveValues(r.valve)),
  };
  return { ...out, ...recipePours(out, r) };
}

export const joinRo = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} și ${xs[xs.length - 1]}`);

/** Ce ai schimbat față de rețetă, ca „doza 20 → 18 g”. */
export function recipeChanges(v: Values, r: BrewRecipe, type: MethodType, water: boolean): string[] {
  const out: string[] = [];
  const cmp = (what: string, now: number | null, was: number | null | undefined, fmt: (n: number) => string) => {
    if (was === undefined || now === (was ?? null)) return;
    out.push(`${what} ${was == null ? '—' : fmt(was)} → ${now == null ? '—' : fmt(now)}`);
  };
  const g = (n: number) => `${fmtNum(n)} g`;
  cmp('doza', num(v.dose), r.dose, g);
  if (type === 'espresso') cmp('yield-ul', num(v.yield), r.yield ?? null, g);
  else if (water) cmp('apa', num(v.water), r.water ?? null, g);
  cmp('temperatura', num(v.temp), r.temp, (n) => `${fmtNum(n)}°C`);
  cmp('timpul', parseTime(v.time), r.time, formatTime);
  if (r.valve !== undefined) {
    cmp('închiderea supapei', parseTime(v.valveClose), r.valve?.close ?? null, clock);
    cmp('deschiderea supapei', parseTime(v.valveOpen), r.valve?.open ?? null, clock);
    cmp('temperatura la imersie', num(v.steepTemp), r.valve?.temp ?? null, (n) => `${fmtNum(n)}°C`);
  }
  if (r.grinderId && r.grinderId !== v.grinderId) out.push('râșnița');
  else if (r.grindSetting && v.grind.trim() !== r.grindSetting) out.push(`râșnirea ${r.grindSetting} → ${v.grind.trim() || '—'}`);
  return out;
}

/** Pornește de la ultima rețetă cu aceeași cafea și metodă, apoi de la ultima cu metoda, apoi de la valorile metodei. */
export function suggestedValues(coffeeId: string, method: Method | undefined): Values {
  const { brews, grinders } = getState();
  // O râșniță arhivată nu se mai propune: treapta ei nu spune nimic despre alta.
  const usable = (id: string | undefined) => (id && grinders.some((g) => g.id === id && !g.archived) ? id : undefined);
  const lastGrind = (grinderId: string) => brews.find((b) => b.methodId === method?.id && b.grinderId === grinderId)?.grind ?? '';
  const combo = brews.find((b) => b.coffeeId === coffeeId && b.methodId === method?.id);
  const sameMethod = brews.find((b) => b.methodId === method?.id);
  const grinderId = usable(sameMethod?.grinderId) ?? usable(brews[0]?.grinderId) ?? grinders.find((g) => !g.archived)?.id ?? '';
  if (combo) {
    const v = valuesFrom(combo);
    return usable(v.grinderId) || !v.grinderId ? v : { ...v, grinderId, grind: grinderId ? lastGrind(grinderId) : '' };
  }
  const d = method?.defaults ?? {};
  return {
    grinderId,
    grind: grinderId ? lastGrind(grinderId) : '',
    dose: s(d.dose),
    water: s(d.water),
    yield: s(d.yield),
    time: timeStr(d.time),
    temp: s(d.temp),
    milkOn: false,
    milkDrink: '',
    milkType: getState().brews.find((b) => b.milk?.type)?.milk?.type ?? '',
    milkAmount: '',
    // Filtrul și WDT rămân de obicei aceleași de la o cafea la alta.
    basket: sameMethod?.basket ?? '',
    wdt: sameMethod?.wdt ?? null,
    // Felul în care folosești supapa și în care torni e de obicei același de la o cafea la alta.
    ...valveValues(sameMethod?.valve),
    ...pourValues(sameMethod?.pours),
  };
}
