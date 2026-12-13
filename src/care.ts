import type { CareKind, CareTask, Method } from './types';

/** Întreținerea espressorului: ce se face, cât de des de obicei. */
export interface CareInfo {
  kind: CareKind;
  label: string; // „Decalcifiere”
  done: string; // „Ultima decalcifiere” (lângă dată)
  what: string; // pentru „E timpul pentru …”
  none: string; // când nu e nicio dată
  dateOf: string; // „Pune data ultimei decalcifieri”
  next: string; // „următoarea” / „următorul”
  every: number; // perioada propusă, în zile
  presets: number[];
  about: string;
}

export const CARE: CareInfo[] = [
  {
    kind: 'descale',
    label: 'Decalcifiere',
    done: 'Ultima decalcifiere',
    what: 'decalcifiere',
    none: 'Nu ai notat încă nicio decalcifiere.',
    dateOf: 'ultimei decalcifieri',
    next: 'următoarea',
    every: 60,
    presets: [30, 60, 90, 180],
    about: 'Cu soluție anticalcar prin boiler și circuitul de apă. Cât de des depinde de cât de dură e apa.',
  },
  {
    kind: 'service',
    label: 'Mentenanță',
    done: 'Ultima mentenanță',
    what: 'mentenanță',
    none: 'Nu ai notat încă nicio mentenanță.',
    dateOf: 'ultimei mentenanțe',
    next: 'următoarea',
    every: 90,
    presets: [30, 90, 180, 365],
    about: 'Curățarea grupului și a dușului, garnitura, filtrul de apă din rezervor.',
  },
  {
    kind: 'backflush',
    label: 'Backflush',
    done: 'Ultimul backflush',
    what: 'backflush',
    none: 'Nu ai notat încă niciun backflush.',
    dateOf: 'ultimului backflush',
    next: 'următorul',
    every: 7,
    presets: [7, 14, 30],
    about: 'Cu filtrul orb și detergent pentru espressor, ca să cureți grupul și supapa.',
  },
];

export const careInfo = (kind: CareKind) => CARE.find((c) => c.kind === kind)!;

export const DEFAULT_ALARM_TIME = '09:00';

export function emptyTask(kind: CareKind): CareTask {
  return { last: null, every: careInfo(kind).every, alarm: false, at: DEFAULT_ALARM_TIME, dueAt: null, history: [] };
}

export const taskOf = (m: Method, kind: CareKind): CareTask => ({ ...emptyTask(kind), ...m.care?.[kind] });

const p2 = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const todayIso = () => isoDay(new Date());

function parseDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** Ziua în care e iar timpul (YYYY-MM-DD). */
export function dueDay(t: CareTask): string | null {
  const d = t.last ? parseDay(t.last) : null;
  if (!d) return null;
  d.setDate(d.getDate() + t.every);
  return isoDay(d);
}

/** Momentul alarmei, în ora telefonului, ca ISO; serverul nu trebuie să știe fusul orar. */
export function alarmMoment(t: CareTask): string | null {
  const d = t.last ? parseDay(t.last) : null;
  if (!d) return null;
  const [h, min] = (/^\d{1,2}:\d{2}$/.test(t.at) ? t.at : DEFAULT_ALARM_TIME).split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + t.every, h, min).toISOString();
}

/** Zile până e timpul: 0 = azi, negativ = întârziat. */
export function daysLeft(t: CareTask, today = todayIso()): number | null {
  const due = dueDay(t);
  if (!due) return null;
  return Math.round((parseDay(due)!.getTime() - parseDay(today)!.getTime()) / 86400000);
}

export function daysSinceDay(iso: string, today = todayIso()): number | null {
  const d = parseDay(iso);
  return d ? Math.round((parseDay(today)!.getTime() - d.getTime()) / 86400000) : null;
}

/** 1 zi, 2 zile, 20 de zile, 101 zile. */
export function daysWord(n: number): string {
  const a = Math.abs(n);
  if (a === 1) return '1 zi';
  const r = a % 100;
  return r === 0 && a > 0 || r >= 20 ? `${a} de zile` : `${a} zile`;
}

export function periodLabel(days: number): string {
  if (days === 7) return 'o săptămână';
  if (days % 7 === 0 && days < 30) return `${days / 7} săptămâni`;
  if (days === 30) return 'o lună';
  if (days === 365) return 'un an';
  if (days % 30 === 0 && days < 365) return `${days / 30} luni`;
  return daysWord(days);
}

export const presetLabel = (days: number) => (days === 7 ? '1 săpt.' : days % 7 === 0 && days < 30 ? `${days / 7} săpt.` : days === 30 ? '1 lună' : days === 365 ? '1 an' : days % 30 === 0 ? `${days / 30} luni` : `${days} zile`);

export type Tone = 'none' | 'ok' | 'soon' | 'due' | 'late';

export function status(t: CareTask, today = todayIso()): { tone: Tone; text: string; days: number | null } {
  const days = daysLeft(t, today);
  if (days == null) return { tone: 'none', text: 'Nenotat', days };
  if (days < 0) return { tone: 'late', text: `Întârziat ${daysWord(days)}`, days };
  if (days === 0) return { tone: 'due', text: 'Azi', days };
  if (days === 1) return { tone: 'soon', text: 'Mâine', days };
  return { tone: days <= 3 ? 'soon' : 'ok', text: `Peste ${daysWord(days)}`, days };
}

/** Sarcina cu data alarmei recalculată. */
export function withTask(m: Method, kind: CareKind, t: CareTask): Method {
  const task = { ...t, dueAt: alarmMoment(t) };
  return { ...m, care: { ...m.care, [kind]: task } };
}

/** „Am făcut-o”: data devine ultima, cea de dinainte trece în istoric. */
export function markDone(m: Method, kind: CareKind, day = todayIso()): Method {
  const t = taskOf(m, kind);
  if (t.last === day) return m;
  const history = t.last ? [t.last, ...t.history.filter((d) => d !== t.last && d !== day)] : t.history.filter((d) => d !== day);
  return withTask(m, kind, { ...t, last: day, history: history.slice(0, 30) });
}

/** Corectează data ultimei operații (fără să o mute pe cea veche în istoric). */
export function setLast(m: Method, kind: CareKind, day: string | null): Method {
  const t = taskOf(m, kind);
  return withTask(m, kind, { ...t, last: day || null, history: t.history.filter((d) => d !== day) });
}

/** Espressoarele din listă (cele arhivate nu mai au întreținere și nici alarme). */
export const espressoMachines = (methods: Method[]) => methods.filter((m) => m.type === 'espresso' && !m.archived);

export interface DueItem {
  method: Method;
  info: CareInfo;
  task: CareTask;
  days: number;
}

/** Ce e de făcut azi sau a rămas în urmă, la toate espressoarele. */
export function dueItems(methods: Method[], today = todayIso()): DueItem[] {
  const out: DueItem[] = [];
  for (const m of espressoMachines(methods)) {
    for (const info of CARE) {
      const task = m.care?.[info.kind];
      if (!task) continue;
      const days = daysLeft(task, today);
      if (days != null && days <= 0) out.push({ method: m, info, task, days });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

export const hasAnyCare = (m: Method) => CARE.some((c) => m.care?.[c.kind]?.last);
