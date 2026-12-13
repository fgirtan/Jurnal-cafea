import type { Brew, MethodDefaults, MethodType } from './types';

export interface MethodInfo {
  label: string;
  water: boolean; // are sens apa separat de yield
  yieldLabel: string;
  yieldHint: string;
  timeLabel: string;
  defaults: MethodDefaults;
  grindHint: string;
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
  },
  v60: {
    label: 'V60',
    water: true,
    yieldLabel: 'Yield',
    yieldHint: 'grame de băutură, opțional',
    timeLabel: 'Timp total',
    defaults: { dose: 15, water: 250, time: 180, temp: 94 },
    grindHint: 'mediu-fin',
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

export const BUILTIN_METHODS: MethodType[] = ['espresso', 'v60', 'aeropress', 'french', 'moka'];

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
