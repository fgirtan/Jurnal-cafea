import type { Brew, Coffee, Grinder, Method, MethodType, Recipe, Valve } from './types';
import { appUrl } from './supabase';
import { METHOD_INFO, methodInfo } from './methods';
import { findRecipe, grindText, recipeFacts } from './recipes';
import { guideRatio, guideText, parseGuide, poursFromGuide, poursGuideText, scaleGuide } from './guide';
import { coffeeTitle, fmtNum } from './util';

/**
 * O rețetă trimisă altcuiva: textul de citit și un link care o deschide în aplicația lui.
 * Linkul poartă rețeta în el (fără server); id-urile tale (râșnița, metoda) nu pleacă.
 */

interface Packed {
  t: MethodType;
  n: string;
  d: number;
  w?: number;
  y?: number;
  tp?: number | null;
  tm?: number | null;
  g?: string;
  s?: string;
  gd?: string;
  v?: Valve | null;
  ot?: string;
  tt?: string;
  tmt?: string;
}

const toB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64 = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function packRecipe(r: Recipe, type: MethodType): string {
  const p: Packed = { t: type, n: r.name, d: r.dose };
  if (r.water != null) p.w = r.water;
  if (r.yield != null) p.y = r.yield;
  if (r.temp !== undefined) p.tp = r.temp;
  if (r.time !== undefined) p.tm = r.time;
  if (r.grind) p.g = r.grind;
  if (r.steps) p.s = r.steps;
  const g = guideText(r);
  if (g) p.gd = g;
  if (r.valve !== undefined) p.v = r.valve;
  if (r.outText) p.ot = r.outText;
  if (r.tempText) p.tt = r.tempText;
  if (r.timeText) p.tmt = r.timeText;
  return toB64(JSON.stringify(p));
}

// Linkul vine de la altcineva: fiecare câmp e verificat și tăiat la o lungime rezonabilă.
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const numIn = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const optNum = (v: unknown, lo: number, hi: number): number | null | undefined => (v === null ? null : numIn(v, lo, hi));

export function unpackRecipe(code: string | null): { type: MethodType; recipe: Recipe } | null {
  if (!code || code.length > 12_000) return null;
  let p: Record<string, unknown>;
  try {
    p = JSON.parse(fromB64(code));
  } catch {
    return null;
  }
  if (!p || typeof p !== 'object') return null;
  const type = typeof p.t === 'string' && p.t in METHOD_INFO ? (p.t as MethodType) : null;
  const name = str(p.n, 120);
  const dose = numIn(p.d, 1, 500);
  if (!type || !name || dose == null) return null;
  const r: Recipe = { id: 'shared', name, dose, grind: str(p.g, 160) ?? '', steps: str(p.s, 2000) ?? '' };
  const w = numIn(p.w, 1, 5000);
  if (w != null) r.water = w;
  const y = numIn(p.y, 1, 2000);
  if (y != null) r.yield = y;
  const tp = optNum(p.tp, 0, 100);
  if (tp !== undefined) r.temp = tp;
  const tm = optNum(p.tm, 1, 24 * 3600);
  if (tm !== undefined) r.time = tm;
  const gd = str(p.gd, 2000);
  if (gd && parseGuide(gd).length) r.guide = gd;
  if (p.v === null) r.valve = null;
  else if (p.v && typeof p.v === 'object') {
    const v = p.v as Record<string, unknown>;
    r.valve = { close: optNum(v.close, 0, 24 * 3600) ?? null, open: optNum(v.open, 0, 24 * 3600) ?? null, temp: optNum(v.temp, 0, 100) ?? null };
    const w = numIn(v.water, 1, 5000);
    if (w != null) r.valve.water = w;
  }
  const ot = str(p.ot, 80);
  if (ot) r.outText = ot;
  const tt = str(p.tt, 80);
  if (tt) r.tempText = tt;
  const tmt = str(p.tmt, 80);
  if (tmt) r.timeText = tmt;
  return { type, recipe: r };
}

export const recipeLink = (r: Recipe, type: MethodType) => `${appUrl()}#/shared?r=${packRecipe(r, type)}`;

/** Rețeta ca text de citit, fără link. */
export function recipeText(r: Recipe, type: MethodType): string {
  const lines = [`${r.name} (${methodInfo(type).label})`, recipeFacts(r).join(' · ')];
  if (r.steps) lines.push('', r.steps);
  const g = parseGuide(guideText(r));
  if (g.length) lines.push('', 'Pașii cu timp:', ...g.map((l) => `${Math.floor(l.at / 60)}:${String(l.at % 60).padStart(2, '0')} ${l.text}`));
  return lines.join('\n');
}

/** Meniul de partajare al telefonului; altfel copiază textul cu linkul. */
export async function shareRecipe(r: Recipe, type: MethodType, say: (m: string) => void) {
  const url = recipeLink(r, type);
  const text = recipeText(r, type);
  if (navigator.share) {
    try {
      await navigator.share({ title: r.name, text: `${text}\n\nDeschide rețeta în Jurnal de cafea:`, url });
    } catch {
      // Ai închis meniul: nimic de făcut.
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text}\n\nDeschide rețeta în Jurnal de cafea: ${url}`);
    say('Am copiat rețeta, cu linkul. O poți lipi într-un mesaj.');
  } catch {
    say('Nu am putut copia rețeta pe acest dispozitiv.');
  }
}

/** Rețeta unui preparat, ca s-o trimiți: valorile de atunci, pașii rețetei după care ai făcut-o. */
export function recipeFromBrew(b: Brew, coffee: Coffee | undefined, method: Method | undefined, grinder: Grinder | undefined): Recipe | null {
  if (b.dose == null || !method) return null;
  const base = findRecipe(b.recipe);
  const g = base ? guideText(base) : '';
  const r: Recipe = {
    id: 'from-brew',
    name: base ? `${base.name}, cu ${coffeeTitle(coffee)}` : `${coffeeTitle(coffee)} la ${method.name}`,
    dose: b.dose,
    temp: b.temp,
    time: b.time,
    grind: grindText(grinder, b.grind) || base?.grind || '',
    steps: base?.steps ?? '',
  };
  if (b.water != null) r.water = b.water;
  if (b.yield != null) r.yield = b.yield;
  const info = methodInfo(method.type);
  const scaled = g ? scaleGuide(g, guideRatio(base!, b.water == null ? '' : fmtNum(b.water), fmtNum(b.dose))) : '';
  // Turnările notate sunt ce ai făcut de fapt. Dacă sunt chiar cele din rețetă, pașii ei spun mai mult (swirl, amestecat).
  const asRecipe = scaled ? poursFromGuide({ ...base!, guide: scaled }) : null;
  const same = asRecipe && JSON.stringify(asRecipe.pours) === JSON.stringify(b.pours ?? null);
  const poured = info.pours && !same ? poursGuideText(b.pours, info.valve ? b.valve : null) : '';
  if (poured) r.guide = poured;
  else if (scaled) r.guide = scaled;
  if (info.valve) r.valve = b.valve ?? null;
  return r;
}
