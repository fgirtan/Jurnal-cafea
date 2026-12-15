import type { MethodType, Pour, Pours, Recipe, Valve } from './types';
import { fmtNum, num, parseTime } from './util';

/**
 * Pașii cu timp ai rețetelor incluse, pentru cronometrul ghidat: un pas pe rând, „m:ss ce faci”.
 * Gramele sunt pentru apa din rețetă; la altă cantitate de apă se recalculează.
 * La V60 Switch supapa nu e scrisă aici: pașii ei vin din câmpurile supapei, ca să urmeze ce ai completat.
 */
const GUIDES: Record<string, string> = {
  // V60
  'v60-hoffmann': '0:00 Bloom: toarnă 60 g și fă swirl|0:45 Toarnă până la 300 g, până pe la 1:15|1:15 Toarnă până la 500 g, până pe la 1:45|1:45 Amestecă ușor o dată în fiecare sens, apoi swirl|3:30 Gata, s-a scurs',
  'v60-hoffmann-1': '0:00 Bloom: toarnă 50 g și fă swirl|0:45 Toarnă până la 100 g|1:10 Toarnă până la 150 g|1:30 Toarnă până la 200 g|1:50 Toarnă până la 250 g, apoi swirl|3:00 Gata, s-a scurs',
  'v60-kasuya': '0:00 Toarnă 60 g|0:45 Toarnă până la 120 g|1:30 Toarnă până la 180 g|2:10 Toarnă până la 240 g|2:40 Toarnă până la 300 g|3:30 Scoate filtrul',
  'v60-kasuya-dulce': '0:00 Toarnă 50 g|0:45 Toarnă până la 120 g|1:30 Toarnă până la 180 g|2:10 Toarnă până la 240 g|2:40 Toarnă până la 300 g|3:30 Scoate filtrul',
  'v60-kasuya-intens': '0:00 Toarnă 60 g|0:45 Toarnă până la 120 g|1:30 Toarnă până la 165 g|2:00 Toarnă până la 210 g|2:30 Toarnă până la 255 g|3:00 Toarnă până la 300 g|3:45 Gata, s-a scurs',
  'v60-rao': '0:00 Bloom: toarnă 66 g și amestecă ușor|0:45 Toarnă continuu restul, până la 360 g pe la 1:45|1:45 Un swirl blând|3:30 Gata, s-a scurs',
  'v60-o-turnare': '0:00 Bloom: toarnă 45 g|0:40 Toarnă lent și continuu până la 250 g, până pe la 1:15|1:15 Swirl|2:50 Gata, s-a scurs',
  'v60-5-egale': '0:00 Toarnă 60 g|0:30 Toarnă până la 120 g|1:00 Toarnă până la 180 g|1:30 Toarnă până la 240 g|2:00 Toarnă până la 300 g|3:30 Gata, s-a scurs',
  'v60-gheata': '0:00 Bloom: toarnă 60 g|0:45 Toarnă până la 280 g, până pe la 2:00|3:00 Gata: amestecă până se topește gheața',
  'v60-naturale': '0:00 Bloom: toarnă 50 g|0:45 Toarnă calm până la 150 g|1:15 Toarnă calm până la 250 g, fără swirl|2:45 Gata, s-a scurs',
  'v60-inchisa': '0:00 Bloom: toarnă 40 g|0:30 Toarnă până la 150 g|1:00 Toarnă până la 256 g|2:30 Gata, s-a scurs',
  'v60-foarte-deschisa': '0:00 Bloom: toarnă 45 g și amestecă|0:45 Toarnă până la 115 g|1:15 Toarnă până la 180 g|1:45 Toarnă până la 250 g|3:20 Gata, s-a scurs',
  'v60-mare': '0:00 Bloom: toarnă 75 g|0:45 Toarnă până la 200 g, până pe la 1:15|1:15 Toarnă până la 400 g, până pe la 2:00|2:00 Swirl|3:45 Gata, s-a scurs',
  'v60-pulsuri': '0:00 Bloom: toarnă 40 g|0:40 Toarnă până la 65 g|0:55 Toarnă până la 90 g|1:10 Toarnă până la 115 g|1:25 Toarnă până la 140 g|1:40 Toarnă până la 165 g|1:55 Toarnă până la 190 g|2:10 Toarnă până la 215 g|2:25 Toarnă până la 240 g|2:40 Toarnă până la 250 g|3:00 Gata, s-a scurs',
  'v60-concentrat': '0:00 Bloom: toarnă 40 g|0:40 Toarnă până la 120 g|1:10 Toarnă până la 200 g|2:30 Gata: completează cu lapte sau cu tonic și gheață',

  // V60 Switch (fără supapă, vezi mai sus)
  'sw-kasuya': '0:00 Toarnă 60 g|0:30 Toarnă până la 120 g și pune apa la răcit|1:15 Toarnă 160 g, până la 280 g|3:00 Gata, s-a scurs',
  'sw-hario': '0:00 Toarnă toată apa, 240 g, să se ude toată cafeaua|3:00 Gata, s-a scurs',
  'sw-fukahori': '0:00 Bloom: toarnă 50 g|0:30 Toarnă restul, până la 200 g, dintr-o turnare|2:20 Gata, s-a scurs',
  'sw-bloom-inchis': '0:00 Bloom: toarnă 45 g și fă swirl|0:45 Toarnă până la 150 g, până pe la 1:00|1:00 Toarnă până la 250 g, până pe la 1:30|3:00 Gata, s-a scurs',
  'sw-perc-imersie': '0:00 Bloom: toarnă 40 g|0:40 Toarnă până la 140 g, până pe la 0:55|1:15 Toarnă până la 240 g|3:15 Gata, s-a scurs',
  'sw-imersie': '0:00 Toarnă toată apa, 256 g, și amestecă ușor|3:00 Swirl|3:45 Gata, s-a scurs',
  'sw-deschis': '0:00 Bloom: toarnă 50 g|0:45 Toarnă până la 150 g|1:15 Toarnă până la 250 g, apoi swirl|3:00 Gata, s-a scurs',
  'sw-mica': '0:00 Toarnă toată apa, 200 g, și amestecă ușor|2:45 Gata, s-a scurs',
  'sw-mare': '0:00 Bloom: toarnă 75 g|0:45 Toarnă până la 250 g, până pe la 1:30|1:30 Toarnă restul, până la 400 g|3:45 Gata, s-a scurs',
  'sw-naturale': '0:00 Bloom: toarnă 50 g|0:40 Toarnă până la 150 g|1:00 Toarnă până la 250 g|2:45 Gata, fără swirl',
  'sw-inchisa': '0:00 Toarnă toată apa, 250 g, și amestecă scurt|3:00 Gata, s-a scurs',
  'sw-foarte-deschisa': '0:00 Bloom: toarnă 50 g și amestecă|0:45 Toarnă până la 250 g|3:30 Gata, s-a scurs',
  'sw-gheata': '0:00 Toarnă 150 g și amestecă ușor|2:30 Gata: amestecă până se topește gheața',
  'sw-concentrat': '0:00 Toarnă toată apa, 200 g, și amestecă|2:30 Gata: completează cu lapte sau cu tonic și gheață',

  // AeroPress
  'ap-hoffmann': '0:00 Toarnă toată apa, 200 g, și pune pistonul puțin, să nu picure|2:00 Ține pistonul și fă swirl|2:30 Presează ușor, ~30 s|3:00 Gata',
  'ap-stanica': '0:00 Toarnă 200 g (inversat)|2:00 Întoarce și presează',
  'ap-adler': '0:00 Toarnă apă până la cercul 2 și amestecă 10 s|0:10 Presează ușor, 20–30 s|1:00 Gata: completează cu apă după gust',
  'ap-concentrat': '0:00 Toarnă 150 g și amestecă de 10 ori (inversat)|1:30 Întoarce și presează până la șuierat|2:00 Diluează cu 100–150 g de apă fierbinte',
  'ap-inversat': '0:00 Bloom: toarnă 30 g|0:30 Toarnă până la 230 g și amestecă|1:45 Pune capacul cu filtrul, întoarce și presează 30 s|2:15 Gata',
  'ap-deschisa': '0:00 Toarnă toată apa, 240 g, amestecă de 3 ori și pune pistonul|2:00 Presează încet, ~30 s|2:30 Gata',
  'ap-inchisa': '0:00 Toarnă toată apa, 220 g, și amestecă scurt|1:00 Presează ușor, ~30 s|1:30 Gata',
  'ap-gheata': '0:00 Toarnă 110 g și amestecă bine|1:30 Presează direct peste gheață|2:00 Gata',
  'ap-espresso': '0:00 Toarnă 90 g și amestecă energic 10 s|0:45 Presează ferm|1:00 Gata: completează cu lapte spumat',
  'ap-bypass': '0:00 Toarnă 200 g și amestecă|1:30 Presează peste apa fierbinte din cană|2:00 Gata',
  'ap-filtru-dublu': '0:00 Toarnă toată apa, 220 g, amestecă de 3 ori și pune pistonul|1:30 Presează încet|2:00 Gata',
  'ap-rapida': '0:00 Toarnă toată apa, 200 g, și amestecă 10 s|0:45 Presează, ~15 s|1:00 Gata',
  'ap-lunga': '0:00 Toarnă toată apa, 240 g, fără să amesteci, și pune pistonul|3:30 Presează foarte încet|4:00 Gata',
  'ap-dulce': '0:00 Bloom: toarnă 40 g|0:30 Toarnă până la 220 g și amestecă de 5 ori|2:00 Presează încet|2:30 Gata',

  // French press
  'fp-hoffmann': '0:00 Toarnă toată apa, 500 g|4:00 Sparge crusta și ia spuma cu două linguri|9:00 Cobori pistonul doar până la suprafață și toarnă încet',
  'fp-clasic': '0:00 Toarnă toată apa, 500 g|1:00 Amestecă ușor|4:00 Presează încet și toarnă tot',
  'fp-bluebottle': '0:00 Toarnă toată apa, 600 g, și amestecă|4:00 Cobori pistonul doar până la suprafață și toarnă',
  'fp-intens': '0:00 Toarnă toată apa, 480 g|1:00 Amestecă|4:00 Presează',
  'fp-deschisa': '0:00 Toarnă toată apa, 510 g, și amestecă|6:00 Sparge crusta, ia spuma și presează ușor',
  'fp-inchisa': '0:00 Toarnă toată apa, 500 g, și amestecă scurt|3:30 Presează încet',
  'fp-gheata': '0:00 Toarnă 330 g|1:00 Amestecă|4:00 Presează și toarnă direct peste gheață',
  'fp-o-cana': '0:00 Toarnă toată apa, 320 g|1:00 Amestecă|4:00 Presează',
  'fp-litru': '0:00 Toarnă toată apa, 1000 g|1:00 Amestecă|4:30 Presează și toarnă imediat tot într-o carafă',
  'fp-bloom': '0:00 Bloom: toarnă 60 g|0:30 Toarnă până la 500 g și amestecă ușor|4:00 Presează încet',
  'fp-hartie': '0:00 Toarnă toată apa, 500 g, și amestecă|2:30 Presează și toarnă printr-un filtru de hârtie',
  'fp-cupping': '0:00 Toarnă toată apa, 300 g|4:00 Sparge crusta și ia spuma|8:00 Gustă cu lingura, fără să presezi',
  'fp-ceai': '0:00 Toarnă toată apa, 500 g, fără să amesteci|7:00 Ia spuma și cobori pistonul doar până la suprafață',
  'fp-3min': '0:00 Toarnă toată apa, 480 g, și amestecă o dată|3:00 Presează încet',
};

export interface GuideLine {
  at: number; // secunde de la pornirea cronometrului
  text: string;
}

/** Un moment din cronometru: tot ce faci la secunda aceea. */
export interface GuideStep {
  at: number;
  lines: string[];
}

/** Pașii cu timp ai unei rețete: cei scriși de tine sau cei incluși. */
export const guideText = (r: Recipe | undefined): string => (r ? r.guide ?? GUIDES[r.id] ?? '' : '');

/** „0:45 Toarnă până la 100 g”, un pas pe rând (sau despărțiți cu |). Rândurile fără timp la început se ignoră. */
export function parseGuide(text: string): GuideLine[] {
  const out: GuideLine[] = [];
  for (const raw of text.split(/\n|\|/)) {
    const m = raw.trim().match(/^(\d{1,3}:\d{1,2}|\d{1,4}\s*s)\s*[-–—:.]?\s*(.+)$/);
    if (!m) continue;
    const at = parseTime(m[1].replace(/\s+/g, ''));
    const t = m[2].trim();
    if (at != null && t) out.push({ at, text: t });
  }
  return out.sort((a, b) => a.at - b.at);
}

const roundG = (n: number) => (n >= 100 ? Math.round(n / 5) * 5 : Math.round(n));

/** Recalculează gramele dintr-un text („până la 300 g”, „100–150 g”) pentru altă cantitate de apă. */
export function scaleGrams(text: string, ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0 || Math.abs(ratio - 1) < 0.01) return text;
  return text.replace(/(\d+(?:[.,]\d+)?)(\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*g\b/g, (_all, a: string, range: string | undefined, b: string | undefined) => {
    const x = fmtNum(roundG(Number(a.replace(',', '.')) * ratio));
    if (!range || !b) return `${x} g`;
    return `${x}–${fmtNum(roundG(Number(b.replace(',', '.')) * ratio))} g`;
  });
}

/** Cât de mare e preparatul față de rețetă: după apă, iar dacă rețeta n-are apă, după doză. */
export function guideRatio(r: Recipe, water: string, dose: string): number {
  const w = num(water);
  if (r.water && w) return w / r.water;
  const d = num(dose);
  if (r.dose && d) return d / r.dose;
  return 1;
}

/** Pașii cu timp, rescriși pentru altă cantitate (rețetele tale le păstrează așa). */
export function scaleGuide(text: string, ratio: number): string {
  return parseGuide(text).map((l) => `${formatClock(l.at)} ${scaleGrams(l.text, ratio)}`).join('\n');
}

/** 0 → „0:00”, 75 → „1:15”. */
export const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec) % 60).padStart(2, '0')}`;

/** Când închizi supapa: notată, sau 0 dacă e notată doar deschiderea. */
const closeOf = (v: Valve | null | undefined) => (v ? v.close ?? (v.open != null ? 0 : null) : null);

/**
 * Pașii cu timp din turnările notate: bloom-ul, fiecare turnare (pauza se socotește de la începutul turnării dinainte)
 * și, la Switch, apa pentru imersie: când închizi supapa sau, dacă e închisă de la început, după bloom.
 */
export function poursGuide(p: Pours | null | undefined, valve?: Valve | null): GuideLine[] {
  const out: GuideLine[] = [];
  let total = 0;
  let at: number | null = 0;
  if (p?.bloom) {
    const w = p.bloom.water;
    if (w != null) total += w;
    out.push({ at: 0, text: w != null ? `Bloom: toarnă ${fmtNum(w)} g` : 'Bloom' });
    at = p.bloom.time;
  }
  const many = (p?.pours.length ?? 0) > 1;
  p?.pours.forEach((x, i) => {
    if (i > 0) at = at != null && x.wait != null ? at + x.wait : null;
    if (x.water != null) total += x.water;
    if (at == null) return;
    const what = x.water != null ? `oarnă ${fmtNum(x.water)} g${total !== x.water ? `, până la ${fmtNum(total)} g` : ''}` : 'oarnă';
    out.push({ at, text: many ? `Turnarea ${i + 1}: t${what}` : `T${what}` });
  });
  const w = valve?.water;
  if (w != null && w > 0) {
    const close = closeOf(valve);
    const when = close != null && close > 0 ? close : !p?.pours.length ? (p?.bloom ? p.bloom.time : 0) : null;
    total += w;
    if (when != null) out.push({ at: when, text: `Toarnă ${fmtNum(w)} g pentru imersie${total !== w ? `, până la ${fmtNum(total)} g` : ''}` });
  }
  return out;
}

/** Pașii cu timp din turnări, ca text de rețetă („0:45 Toarnă 100 g, până la 150 g”). */
export const poursGuideText = (p: Pours | null | undefined, valve?: Valve | null) =>
  poursGuide(p, valve).map((l) => `${formatClock(l.at)} ${l.text}`).join('\n');

/**
 * Turnările unei rețete cu pași, ca să pornești de la ele: bloom-ul, fiecare turnare cu pauza dinainte și,
 * la Switch, apa turnată cât supapa e închisă. Null dacă rețeta nu are pași cu grame.
 */
export function poursFromGuide(r: Recipe): { pours: Pours | null; valveWater: number | null } | null {
  const close = closeOf(r.valve);
  const open = r.valve?.open ?? null;
  let bloom: Pours['bloom'] = null;
  const pours: Pour[] = [];
  let total = 0;
  let immersion = 0;
  let lastAt: number | null = null;
  let any = false;
  const n = (x: string) => Number(x.replace(',', '.'));
  for (const l of parseGuide(guideText(r))) {
    // „până la 300 g” e cântarul (tot ce ai turnat); altfel gramele sunt ce torni acum.
    const to = l.text.match(/până la (\d+(?:[.,]\d+)?)\s*g\b/);
    const g = to ? null : l.text.match(/(\d+(?:[.,]\d+)?)\s*g\b/);
    if (!to && !g) continue;
    const amount = to ? n(to[1]) - total : n(g![1]);
    if (!(amount > 0)) continue;
    any = true;
    if (bloom && bloom.time == null) bloom.time = l.at;
    total += amount;
    if (!bloom && !pours.length && !immersion && l.at === 0 && /^bloom/i.test(l.text)) {
      bloom = { water: amount, time: null };
      continue;
    }
    if (close != null && l.at >= close && (open == null || l.at < open)) {
      immersion += amount;
      continue;
    }
    pours.push({ water: amount, wait: lastAt == null ? null : l.at - lastAt });
    lastAt = l.at;
  }
  if (!any) return null;
  return { pours: bloom || pours.length ? { bloom, pours } : null, valveWater: immersion || null };
}

/**
 * Tot ce îți spune cronometrul, în ordine: pașii rețetei (cu gramele pentru apa ta) și supapa la Switch.
 * Fără pașii rețetei, turnările notate. Fără pași deloc, doar ținta de timp, ca să știi cât mai e.
 */
export function guideSteps({ recipe, type, valve, water, dose, out, time, valveClose, valveOpen, steepTemp, pours, valveWater }: {
  recipe?: Recipe;
  type: MethodType;
  valve: boolean;
  water: string;
  dose: string;
  out: string; // yield-ul, la espresso
  time: string; // secunde
  valveClose: string;
  valveOpen: string;
  steepTemp: string;
  pours?: Pours | null; // turnările notate, la V60 și Switch
  valveWater?: string; // g turnate cu supapa închisă
}): GuideStep[] {
  const ratio = recipe ? guideRatio(recipe, water, dose) : 1;
  const lines = parseGuide(guideText(recipe)).map((l) => ({ ...l, text: scaleGrams(l.text, ratio), order: 1 }));
  const own = lines.length > 0;
  const open = valve ? parseTime(valveOpen) : null;
  let close = valve ? parseTime(valveClose) : null;
  if (close == null && open != null) close = 0; // deschiderea notată fără închidere: a stat închisă de la început
  if (!own) {
    const vw = valve ? num(valveWater ?? '') : null;
    lines.push(...poursGuide(pours, vw != null ? { close, open, water: vw } : null).map((l) => ({ ...l, order: 1 })));
  }
  if (valve) {
    const t = num(steepTemp);
    if (close != null) {
      const text = close === 0 ? 'Supapa închisă' : `Închide supapa${t != null ? ` (apa pentru imersie la ${fmtNum(t)}°C)` : ''}`;
      lines.push({ at: close, text, order: 0 }); // închizi întâi, apoi torni
    }
    if (open != null && (close == null || open > close)) lines.push({ at: open, text: 'Deschide supapa', order: 2 }); // după swirl
  }
  const target = parseTime(time);
  if (!own && target != null && target > 0) {
    const y = num(out);
    lines.push({ at: target, text: type === 'espresso' && y != null ? `Ținta: ${fmtNum(y)} g în ceașcă` : 'Timpul țintă', order: 3 });
  }
  lines.sort((a, b) => a.at - b.at || a.order - b.order);
  const steps: GuideStep[] = [];
  for (const l of lines) {
    const last = steps[steps.length - 1];
    if (last && last.at === l.at) last.lines.push(l.text);
    else steps.push({ at: l.at, lines: [l.text] });
  }
  return steps;
}
