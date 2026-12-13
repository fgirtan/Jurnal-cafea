export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** 28 → "28 s", 150 → "2:30" */
export function formatTime(sec: number | null | undefined): string {
  if (sec == null || Number.isNaN(sec)) return '';
  const s = Math.round(sec);
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Acceptă "28", "2:30", "2m30", "2.5m". Întoarce secunde sau null. */
export function parseTime(input: string): number | null {
  const t = input.trim().toLowerCase().replace(',', '.');
  if (!t) return null;
  let m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d+)\s*m(?:in)?\s*(\d+)?\s*s?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  m = t.match(/^(\d+(?:\.\d+)?)\s*m(?:in)?$/);
  if (m) return Math.round(Number(m[1]) * 60);
  m = t.match(/^(\d+(?:\.\d+)?)\s*s?$/);
  if (m) return Math.round(Number(m[1]));
  return null;
}

export function num(v: string): number | null {
  const n = Number(v.replace(',', '.'));
  return v.trim() === '' || Number.isNaN(n) ? null : n;
}

export function fmtNum(n: number | null | undefined): string {
  if (n == null) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

const dayFmt = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long' });
const dayYearFmt = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' });
const shortFmt = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' });

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(ts: number): string {
  const today = startOfDay(new Date());
  const day = startOfDay(new Date(ts));
  if (day === today) return 'Azi';
  if (day === today - 86400000) return 'Ieri';
  const d = new Date(ts);
  return d.getFullYear() === new Date().getFullYear() ? dayFmt.format(d) : dayYearFmt.format(d);
}

export const clock = (ts: number) => timeFmt.format(new Date(ts));
export const shortDate = (ts: number) => shortFmt.format(new Date(ts));
export const dayKey = (ts: number) => startOfDay(new Date(ts));

/** Zile de la data prăjirii (YYYY-MM-DD) până azi. */
export function daysSince(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const diff = startOfDay(new Date()) - new Date(y, m - 1, d).getTime();
  return Math.round(diff / 86400000);
}

export function formatIsoDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return dayYearFmt.format(new Date(y, m - 1, d));
}

/** Valoare pentru <input type="datetime-local"> */
export function toLocalInput(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): number {
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? Date.now() : t;
}

export function coffeeTitle(c: { brand: string; name: string; origin: string } | undefined): string {
  if (!c) return 'Cafea ștearsă';
  return [c.brand, c.name || c.origin].filter(Boolean).join(' ') || 'Cafea fără nume';
}

/** „20 de preparate”, „3 preparate”: de la 20 în sus (și la sute întregi) româna cere „de”. */
export function deNum(n: number): string {
  const r = n % 100;
  return r >= 20 || (r === 0 && n > 0) ? `${n} de` : String(n);
}

/** Text pentru căutare: fără diacritice și litere mari („Huila” găsește „huila”, „cafea” găsește „cafeá”). */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Toate cuvintele căutate apar undeva în câmpuri (în orice ordine). */
export function matches(query: string, fields: (string | null | undefined)[]): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(fields.filter(Boolean).join(' '));
  return words.every((w) => hay.includes(w));
}
