import type { Brew, MethodDefaults, MethodType, Milk, Pours, Valve } from './types';
import { fmtNum, formatTime } from './util';

export interface MethodInfo {
  label: string;
  water: boolean; // are sens apa separat de yield
  yieldLabel: string;
  yieldHint: string;
  timeLabel: string;
  defaults: MethodDefaults;
  grindHint: string;
  milk?: boolean; // arată opțiunea de lapte
  puck?: boolean; // arată filtrul din portafiltru și WDT
  valve?: boolean; // arată supapa (V60 Switch): când o închizi și când o deschizi
  pours?: boolean; // arată bloom-ul și turnările (V60, Switch)
}

export const METHOD_INFO: Record<MethodType, MethodInfo> = {
  espresso: {
    label: 'Espresso',
    water: false,
    yieldLabel: 'Yield',
    yieldHint: 'grame în ceașcă',
    timeLabel: 'Timp extracție',
    defaults: { dose: 18, yield: 36, time: 28, temp: 93 },
    grindHint: 'fin',
    milk: true,
    puck: true,
  },
  v60: {
    label: 'V60',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp total',
    defaults: { dose: 15, water: 250, time: 180, temp: 94 },
    grindHint: 'mediu-fin',
    pours: true,
  },
  switch: {
    label: 'V60 Switch',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp total',
    defaults: { dose: 15, water: 250, time: 180, temp: 93 },
    grindHint: 'mediu',
    valve: true,
    pours: true,
  },
  aeropress: {
    label: 'AeroPress',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp total',
    defaults: { dose: 15, water: 220, time: 120, temp: 88 },
    grindHint: 'mediu-fin',
  },
  french: {
    label: 'French press',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp infuzare',
    defaults: { dose: 30, water: 500, time: 240, temp: 95 },
    grindHint: 'grosier',
  },
  moka: {
    label: 'Moka',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp extracție',
    defaults: { dose: 16, water: 160, time: 240 },
    grindHint: 'fin-mediu',
  },
  other: {
    label: 'Altă metodă',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp',
    defaults: {},
    grindHint: '',
  },
};

/** Metodele pe care le are aproape oricine: vin gata adăugate în jurnal. */
export const BUILTIN_METHODS: MethodType[] = ['espresso', 'v60', 'aeropress', 'french', 'moka'];

/** Ustensile pe care nu le are toată lumea: nu se adaugă singure, doar le propunem. */
export const OPTIONAL_METHODS: MethodType[] = ['switch'];

/** Descrierea unui tip de metodă; un tip necunoscut (dintr-o versiune mai nouă) se vede ca „Altă metodă”. */
export const methodInfo = (type: MethodType): MethodInfo => METHOD_INFO[type] ?? METHOD_INFO.other;

/** Raportul cafea:apă (sau cafea:băutură la espresso). */
export function ratio(b: Pick<Brew, 'dose' | 'water' | 'yield'>, type: MethodType): string | null {
  if (!b.dose) return null;
  const out = type === 'espresso' ? b.yield : b.water ?? b.yield;
  if (!out) return null;
  const r = out / b.dose;
  return `1:${r >= 10 ? r.toFixed(1).replace(/\.0$/, '') : r.toFixed(1)}`;
}

export const TASTE = [
  { value: -2, label: 'Foarte acru' },
  { value: -1, label: 'Acru' },
  { value: 0, label: 'Echilibrat' },
  { value: 1, label: 'Amar' },
  { value: 2, label: 'Foarte amar' },
] as const;

export function tasteLabel(v: number | null): string {
  return TASTE.find((t) => t.value === v)?.label ?? '';
}

/** Sfat simplu de reglaj pornind de la gust. */
export function dialInHint(taste: number | null, type: MethodType): string | null {
  if (taste == null || taste === 0) return null;
  const finer = type === 'espresso' ? 'râșnește mai fin sau scoate mai mult yield' : 'râșnește mai fin sau lasă mai mult timp de contact';
  const coarser = type === 'espresso' ? 'râșnește mai grosier sau oprește extracția mai devreme' : 'râșnește mai grosier sau scurtează timpul';
  return taste < 0 ? `Sub-extras: data viitoare ${finer}.` : `Supra-extras: data viitoare ${coarser}.`;
}

/** Băuturi cu lapte și cantitatea obișnuită de lapte (ml), folosită ca propunere. */
export const MILK_DRINKS = [
  { name: 'Macchiato', ml: 20 },
  { name: 'Cortado', ml: 60 },
  { name: 'Flat white', ml: 120 },
  { name: 'Cappuccino', ml: 150 },
  { name: 'Latte', ml: 220 },
] as const;

export const MILK_TYPES = ['Vacă', 'Ovăz', 'Migdale', 'Soia', 'Cocos', 'Fără lactoză'] as const;

export function milkLabel(m: Milk | null | undefined): string {
  if (!m) return '';
  const what = [m.drink, m.type && `lapte de ${m.type.toLowerCase()}`.replace('lapte de fără lactoză', 'lapte fără lactoză')].filter(Boolean).join(' cu ');
  const label = what ? what.charAt(0).toUpperCase() + what.slice(1) : 'Cu lapte';
  return [label, m.amount ? `${m.amount} ml` : ''].filter(Boolean).join(', ');
}

/** Descriptori de gust, pornind de la roata de arome. */
export const FLAVORS = [
  'Dulce', 'Fructat', 'Citric', 'Fructe de pădure', 'Floral', 'Ciocolată', 'Caramel',
  'Nucă', 'Condimentat', 'Ierbos', 'Pământos', 'Prăjit', 'Cremos', 'Astringent',
] as const;

/** Aceeași sită, oricum ar fi scrisă (litere mari, spații). */
export const sameBasket = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** „IMS Competition 20 · WDT” pentru jurnal și istoric. */
export function puckLabel(b: Pick<Brew, 'basket' | 'wdt'>): string {
  const wdt = b.wdt === true ? 'WDT' : b.wdt === false ? 'fără WDT' : '';
  return [b.basket?.trim(), wdt].filter(Boolean).join(' · ');
}

/** Un moment din preparat, mereu ca m:ss („0:00”, „1:15”). */
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/** „Imersie 160 g, 30 s (1:15–1:45) · 70°C la imersie”, pentru jurnal și rețete. Gol dacă supapa n-a fost notată. */
export function valveLabel(v: Valve | null | undefined): string {
  if (!v) return '';
  const from = v.close ?? 0;
  const w = v.water != null ? `${fmtNum(v.water)} g` : '';
  let s = '';
  if (v.open != null && v.open > from) s = `Imersie ${[w, formatTime(v.open - from)].filter(Boolean).join(', ')}${from === 0 ? '' : ` (${clock(from)}–${clock(v.open)})`}`;
  else if (v.open != null) s = `Supapa ${clock(from)}–${clock(v.open)}`;
  else if (v.close != null) s = v.close === 0 ? 'Supapa închisă de la început' : `Supapa închisă la ${clock(v.close)}`;
  if (w && !s.startsWith('Imersie')) s = s ? `${s}, ${w} la imersie` : `Imersie ${w}`;
  const t = v.temp != null ? `${fmtNum(v.temp)}°C la imersie` : '';
  return [s, t].filter(Boolean).join(' · ');
}

/** „Bloom 50 g, 45 s · 3 turnări: 100 + 50 + 50 g”, pentru jurnal. Gol dacă n-ai notat turnările. */
export function poursLabel(p: Pours | null | undefined): string {
  if (!p) return '';
  const out: string[] = [];
  if (p.bloom) {
    const bits = [p.bloom.water != null ? `${fmtNum(p.bloom.water)} g` : '', p.bloom.time != null ? formatTime(p.bloom.time) : ''].filter(Boolean);
    out.push(bits.length ? `Bloom ${bits.join(', ')}` : 'Bloom');
  }
  const n = p.pours.length;
  if (n) {
    const ws = p.pours.map((x) => x.water);
    const known = ws.every((w) => w != null);
    if (n === 1) out.push(known ? `o turnare de ${fmtNum(ws[0]!)} g` : 'o turnare');
    else out.push(known ? `${n} turnări: ${ws.map((w) => fmtNum(w!)).join(' + ')} g` : `${n} turnări`);
  }
  return out.join(' · ');
}
