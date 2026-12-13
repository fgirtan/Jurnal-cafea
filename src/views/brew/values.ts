import { getState } from '../../db';
import { clock } from '../../methods';
import type { Brew, Method, MethodType, Valve } from '../../types';
import { fmtNum, formatTime, num, parseTime } from '../../util';
import type { BrewRecipe } from '../../recipes';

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
}

export const s = (n: number | null | undefined) => (n == null ? '' : fmtNum(n));
export const timeStr = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n)));

export function valuesFrom(b: Brew): Values {
  return {
    grinderId: b.grinderId, grind: b.grind, dose: s(b.dose), water: s(b.water), yield: s(b.yield), time: timeStr(b.time), temp: s(b.temp),
    milkOn: Boolean(b.milk), milkDrink: b.milk?.drink ?? '', milkType: b.milk?.type ?? '', milkAmount: s(b.milk?.amount),
    basket: b.basket ?? '', wdt: b.wdt ?? null,
    ...valveValues(b.valve),
  };
}

export function valveValues(vl: Valve | null | undefined): Pick<Values, 'valveClose' | 'valveOpen' | 'steepTemp'> {
  return { valveClose: timeStr(vl?.close), valveOpen: timeStr(vl?.open), steepTemp: s(vl?.temp) };
}

/** Supapa din formular; null dacă n-ai notat nimic (a stat deschisă, ca la V60). */
export function valveFrom(v: Values): Valve | null {
  const close = parseTime(v.valveClose);
  const open = parseTime(v.valveOpen);
  const temp = num(v.steepTemp);
  return close == null && open == null && temp == null ? null : { close, open, temp };
}

/** Valorile rețetei peste cele propuse. La cele incluse râșnița și gradul rămân ale tale; la ale tale vin din rețetă. */
export function withRecipe(v: Values, r: BrewRecipe): Values {
  const ownGrinder = r.grinderId && getState().grinders.some((g) => g.id === r.grinderId && !g.archived);
  return {
    ...v,
    ...(ownGrinder ? { grinderId: r.grinderId!, grind: r.grindSetting ?? v.grind } : {}),
    dose: s(r.dose),
    water: s(r.water),
    yield: s(r.yield),
    temp: r.temp === undefined ? v.temp : s(r.temp),
    time: r.time === undefined ? v.time : timeStr(r.time),
    ...(r.valve === undefined ? {} : valveValues(r.valve)),
  };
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
    // Felul în care folosești supapa e de obicei același de la o cafea la alta.
    ...valveValues(sameMethod?.valve),
  };
}
