import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Backup, Brew, Coffee, Grinder, Method } from './types';
import { BUILTIN_METHODS, methodInfo } from './methods';
import { uid } from './util';

export type StoreName = 'coffees' | 'grinders' | 'methods' | 'brews';
export const STORES: StoreName[] = ['coffees', 'grinders', 'methods', 'brews'];
type RecordOf<S extends StoreName> = CafeaDB[S]['value'];

/** O modificare locală care încă nu a ajuns pe server. */
export interface OutboxItem {
  key: string; // "store:id"
  store: StoreName;
  id: string;
  seq: number;
}

interface CafeaDB extends DBSchema {
  coffees: { key: string; value: Coffee };
  grinders: { key: string; value: Grinder };
  methods: { key: string; value: Method };
  brews: { key: string; value: Brew; indexes: { byDate: number } };
  outbox: { key: string; value: OutboxItem };
  meta: { key: string; value: unknown };
}

interface State {
  ready: boolean;
  coffees: Coffee[];
  grinders: Grinder[];
  methods: Method[];
  brews: Brew[]; // cele mai noi primele
}

/** Jurnalul de dinainte de conturi (sau folosit fără cont). */
export const LOCAL_DB = 'jurnal-cafea';
export const userDbName = (userId: string) => `jurnal-cafea-${userId}`;

let db: IDBPDatabase<CafeaDB> | null = null;
let currentUser: string | null = null;
let seq = Date.now();
let state: State = { ready: false, coffees: [], grinders: [], methods: [], brews: [] };
const listeners = new Set<() => void>();

/** Apelat după fiecare modificare locală, când suntem într-un cont (pornește sincronizarea). */
let localChangeHook: (() => void) | null = null;
export const onLocalChange = (fn: (() => void) | null) => void (localChangeHook = fn);

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

const sortBrews = (b: Brew[]) => [...b].sort((x, y) => y.date - x.date || y.createdAt - x.createdAt);
const sortByCreated = <T extends { createdAt: number }>(a: T[]) => [...a].sort((x, y) => x.createdAt - y.createdAt);

function openNamed(name: string) {
  return openDB<CafeaDB>(name, 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('coffees', { keyPath: 'id' });
        d.createObjectStore('grinders', { keyPath: 'id' });
        d.createObjectStore('methods', { keyPath: 'id' });
        d.createObjectStore('brews', { keyPath: 'id' }).createIndex('byDate', 'date');
      }
      if (oldVersion < 2) {
        d.createObjectStore('outbox', { keyPath: 'key' });
        d.createObjectStore('meta');
      }
    },
  });
}

function need(): IDBPDatabase<CafeaDB> {
  if (!db) throw new Error('Jurnalul nu este deschis.');
  return db;
}

export const getUserId = () => currentUser;

/** Deschide jurnalul local al unui cont (sau jurnalul fără cont, pentru userId = null). */
export async function initDB(userId: string | null): Promise<void> {
  closeDB();
  currentUser = userId;
  db = await openNamed(userId ? userDbName(userId) : LOCAL_DB);

  if (!userId) {
    // Fără cont: metodele standard se adaugă o singură dată, la prima pornire.
    const seeded = (await db.get('meta', 'seeded')) || localStorage.getItem('seeded');
    if (!seeded && (await db.count('methods')) === 0) await seedDefaultMethods();
    await db.put('meta', true, 'seeded');
  }
  await reloadState();
  navigator.storage?.persist?.().catch(() => {});
}

export function closeDB() {
  db?.close();
  db = null;
  currentUser = null;
  emit({ ready: false, coffees: [], grinders: [], methods: [], brews: [] });
}

export async function reloadState() {
  const d = need();
  const [coffees, grinders, methods, brews] = await Promise.all([d.getAll('coffees'), d.getAll('grinders'), d.getAll('methods'), d.getAll('brews')]);
  emit({ ready: true, coffees: sortByCreated(coffees), grinders: sortByCreated(grinders), methods: sortByCreated(methods), brews: sortBrews(brews) });
}

export function useData(): State {
  const [, force] = useState(0);
  const seen = useRef(state);
  seen.current = state;
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // S-a schimbat între randare și abonare? Atunci randează din nou.
    if (seen.current !== state) l();
    return () => void listeners.delete(l);
  }, []);
  return state;
}

export const getState = () => state;

// ---------- Scriere ----------

/** Scrie și șterge într-o singură tranzacție; în cont, marchează schimbările pentru server. */
async function write(changes: { store: StoreName; put?: { id: string }[]; del?: string[] }[]) {
  const d = need();
  const names = [...new Set(changes.map((c) => c.store)), 'outbox'] as (StoreName | 'outbox')[];
  const tx = d.transaction(names, 'readwrite');
  const ops: Promise<unknown>[] = [];
  for (const c of changes) {
    const os = tx.objectStore(c.store);
    for (const r of c.put ?? []) ops.push(os.put(r as never));
    for (const id of c.del ?? []) ops.push(os.delete(id));
    if (currentUser) {
      const ob = tx.objectStore('outbox');
      for (const id of [...(c.put ?? []).map((r) => r.id), ...(c.del ?? [])]) {
        ops.push(ob.put({ key: `${c.store}:${id}`, store: c.store, id, seq: ++seq }));
      }
    }
  }
  await Promise.all([...ops, tx.done]);

  const next: Partial<State> = {};
  for (const c of changes) {
    const removed = new Set([...(c.del ?? []), ...(c.put ?? []).map((r) => r.id)]);
    const list = [...(next[c.store] ?? state[c.store]) as { id: string }[]].filter((x) => !removed.has(x.id));
    list.push(...(c.put ?? []));
    (next as Record<string, unknown>)[c.store] = c.store === 'brews' ? sortBrews(list as Brew[]) : sortByCreated(list as never[]);
  }
  emit(next);
  if (currentUser) localChangeHook?.();
}

const put = <S extends StoreName>(store: S, value: RecordOf<S>) => write([{ store, put: [value] }]);
const remove = (store: StoreName, id: string) => write([{ store, del: [id] }]);

export const saveCoffee = (c: Coffee) => put('coffees', c);
export const saveGrinder = (g: Grinder) => put('grinders', g);
export const saveMethod = (m: Method) => put('methods', m);
export const saveBrew = (b: Brew) => put('brews', b);
export const deleteGrinder = (id: string) => remove('grinders', id);
export const deleteMethod = (id: string) => remove('methods', id);
export const deleteBrew = (id: string) => remove('brews', id);

/** Șterge cafeaua împreună cu preparatele ei. */
export function deleteCoffee(id: string) {
  const brewIds = state.brews.filter((b) => b.coffeeId === id).map((b) => b.id);
  return write([
    { store: 'coffees', del: [id] },
    { store: 'brews', del: brewIds },
  ]);
}

function defaultMethods(): Method[] {
  const now = Date.now();
  return BUILTIN_METHODS.map((type, i) => ({
    id: uid(),
    type,
    name: methodInfo(type).label,
    notes: '',
    defaults: { ...methodInfo(type).defaults },
    createdAt: now + i,
  }));
}

export function seedDefaultMethods() {
  return write([{ store: 'methods', put: defaultMethods() }]);
}

export function exportBackup(): Backup {
  return {
    app: 'jurnal-cafea',
    version: 1,
    exportedAt: new Date().toISOString(),
    coffees: state.coffees,
    grinders: state.grinders,
    methods: state.methods,
    brews: state.brews,
  };
}

/** Înlocuiește tot conținutul cu cel din backup. */
export async function importBackup(data: unknown) {
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'jurnal-cafea' || !Array.isArray(b.coffees) || !Array.isArray(b.brews)) {
    throw new Error('Fișierul nu este un backup din Jurnal de cafea.');
  }
  await write(
    STORES.map((s) => {
      const incoming = (b[s] ?? []) as { id: string }[];
      const keep = new Set(incoming.map((x) => x.id));
      return { store: s, put: incoming, del: (state[s] as { id: string }[]).map((x) => x.id).filter((id) => !keep.has(id)) };
    }),
  );
}

/** Golește jurnalul (în cont: de pe toate dispozitivele). */
export function wipeAll() {
  return write(STORES.map((s) => ({ store: s, del: (state[s] as { id: string }[]).map((x) => x.id) })));
}

// ---------- Pentru sincronizare ----------

export async function getOutbox(): Promise<OutboxItem[]> {
  return need().getAll('outbox');
}

export async function getRecord(store: StoreName, id: string) {
  return need().get(store, id);
}

/** Scoate din coadă doar ce nu s-a mai modificat între timp. */
export async function clearOutbox(items: OutboxItem[]) {
  const tx = need().transaction('outbox', 'readwrite');
  await Promise.all([
    ...items.map(async (i) => {
      const cur = await tx.store.get(i.key);
      if (cur && cur.seq === i.seq) await tx.store.delete(i.key);
    }),
    tx.done,
  ]);
}

export interface RemoteRow {
  id: string;
  data: Record<string, unknown>;
  deleted: boolean;
  updated_at: string;
}

/** JSON cu cheile sortate: jsonb din Postgres schimbă ordinea cheilor, așa că nu o comparăm. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Aplică rândurile venite de pe server; schimbările locale încă netrimise au prioritate. Întoarce câte s-au schimbat. */
export async function applyRemote(store: StoreName, rows: RemoteRow[]): Promise<number> {
  const tx = need().transaction([store, 'outbox'], 'readwrite');
  const os = tx.objectStore(store);
  const ob = tx.objectStore('outbox');
  let changed = 0;
  for (const r of rows) {
    if (await ob.get(`${store}:${r.id}`)) continue;
    const local = await os.get(r.id);
    if (r.deleted) {
      if (local) {
        await os.delete(r.id);
        changed++;
      }
    } else if (!local || stable(local) !== stable({ ...r.data, id: r.id })) {
      await os.put({ ...(r.data as object), id: r.id } as never);
      changed++;
    }
  }
  await tx.done;
  return changed;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await need().get('meta', key)) as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  await need().put('meta', value, key);
}

// ---------- Mutarea jurnalului fără cont într-un cont ----------

async function localDbExists(): Promise<boolean> {
  if (indexedDB.databases) {
    const list = await indexedDB.databases();
    return list.some((d) => d.name === LOCAL_DB);
  }
  return true;
}

export interface LocalSummary {
  coffees: number;
  grinders: number;
  brews: number;
}

/** Ce conține jurnalul fără cont de pe acest dispozitiv (null dacă e gol). */
export async function localJournalSummary(): Promise<LocalSummary | null> {
  if (!(await localDbExists())) return null;
  const d = await openNamed(LOCAL_DB);
  const s = { coffees: await d.count('coffees'), grinders: await d.count('grinders'), brews: await d.count('brews') };
  d.close();
  if (s.coffees + s.grinders + s.brews === 0) {
    await deleteDB(LOCAL_DB);
    return null;
  }
  return s;
}

/** Copiază jurnalul fără cont în contul deschis, apoi îl șterge de pe dispozitiv. */
export async function moveLocalJournalIntoAccount() {
  if (!currentUser) throw new Error('Intră întâi în cont.');
  const src = await openNamed(LOCAL_DB);
  const [coffees, grinders, methods, brews] = await Promise.all([src.getAll('coffees'), src.getAll('grinders'), src.getAll('methods'), src.getAll('brews')]);
  src.close();

  // Metodele standard există deja în cont: refolosește-le în loc să apară de două ori,
  // dar cu rețetele tale de pe telefon adăugate la cele din cont.
  const methodMap = new Map<string, string>();
  const newMethods: Method[] = [];
  const merged = new Map<string, Method>();
  for (const m of methods) {
    const same = state.methods.find((x) => x.type === m.type && x.name.trim().toLowerCase() === m.name.trim().toLowerCase());
    if (!same) {
      newMethods.push(m);
      continue;
    }
    methodMap.set(m.id, same.id);
    if (m.recipes?.length) {
      const target = merged.get(same.id) ?? same;
      const have = new Set((target.recipes ?? []).map((r) => r.id));
      merged.set(same.id, { ...target, recipes: [...(target.recipes ?? []), ...m.recipes.filter((r) => !have.has(r.id))] });
    }
  }
  await write([
    { store: 'coffees', put: coffees },
    { store: 'grinders', put: grinders },
    { store: 'methods', put: [...newMethods, ...merged.values()] },
    { store: 'brews', put: brews.map((b) => ({ ...b, methodId: methodMap.get(b.methodId) ?? b.methodId })) },
  ]);
  await deleteDB(LOCAL_DB);
  localStorage.removeItem('seeded');
}

/** La ieșirea din cont, copia locală a contului se șterge de pe dispozitiv. */
export async function deleteUserCache(userId: string) {
  if (currentUser === userId) closeDB();
  await deleteDB(userDbName(userId));
}
