import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { useEffect, useState } from 'preact/hooks';
import type { Backup, Brew, Coffee, Grinder, Method } from './types';
import { BUILTIN_METHODS, METHOD_INFO } from './methods';
import { uid } from './util';

interface CafeaDB extends DBSchema {
  coffees: { key: string; value: Coffee };
  grinders: { key: string; value: Grinder };
  methods: { key: string; value: Method };
  brews: { key: string; value: Brew; indexes: { byDate: number } };
}

type StoreName = 'coffees' | 'grinders' | 'methods' | 'brews';

interface State {
  ready: boolean;
  coffees: Coffee[];
  grinders: Grinder[];
  methods: Method[];
  brews: Brew[]; // cele mai noi primele
}

let db: IDBPDatabase<CafeaDB>;
let state: State = { ready: false, coffees: [], grinders: [], methods: [], brews: [] };
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

const sortBrews = (b: Brew[]) => [...b].sort((x, y) => y.date - x.date || y.createdAt - x.createdAt);
const sortByCreated = <T extends { createdAt: number }>(a: T[]) => [...a].sort((x, y) => x.createdAt - y.createdAt);

export async function initDB(): Promise<void> {
  db = await openDB<CafeaDB>('jurnal-cafea', 1, {
    upgrade(d) {
      d.createObjectStore('coffees', { keyPath: 'id' });
      d.createObjectStore('grinders', { keyPath: 'id' });
      d.createObjectStore('methods', { keyPath: 'id' });
      const brews = d.createObjectStore('brews', { keyPath: 'id' });
      brews.createIndex('byDate', 'date');
    },
  });

  let methods = await db.getAll('methods');
  if (methods.length === 0 && !localStorage.getItem('seeded')) {
    const now = Date.now();
    methods = BUILTIN_METHODS.map((type, i) => ({
      id: uid(),
      type,
      name: METHOD_INFO[type].label,
      notes: '',
      defaults: { ...METHOD_INFO[type].defaults },
      createdAt: now + i,
    }));
    const tx = db.transaction('methods', 'readwrite');
    await Promise.all([...methods.map((m) => tx.store.put(m)), tx.done]);
    localStorage.setItem('seeded', '1');
  }

  const [coffees, grinders, brews] = await Promise.all([db.getAll('coffees'), db.getAll('grinders'), db.getAll('brews')]);
  emit({ ready: true, coffees: sortByCreated(coffees), grinders: sortByCreated(grinders), methods: sortByCreated(methods), brews: sortBrews(brews) });

  // Cere browserului să nu șteargă datele când rămâne fără spațiu.
  navigator.storage?.persist?.().catch(() => {});
}

export function useData(): State {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}

export const getState = () => state;

async function put<S extends StoreName>(store: S, value: CafeaDB[S]['value']) {
  await db.put(store, value as never);
  const list = (state[store] as { id: string }[]).filter((x) => x.id !== value.id);
  list.push(value);
  emit({ [store]: store === 'brews' ? sortBrews(list as Brew[]) : sortByCreated(list as never[]) } as Partial<State>);
}

async function remove(store: StoreName, id: string) {
  await db.delete(store, id);
  emit({ [store]: (state[store] as { id: string }[]).filter((x) => x.id !== id) } as Partial<State>);
}

export const saveCoffee = (c: Coffee) => put('coffees', c);
export const saveGrinder = (g: Grinder) => put('grinders', g);
export const saveMethod = (m: Method) => put('methods', m);
export const saveBrew = (b: Brew) => put('brews', b);
export const deleteGrinder = (id: string) => remove('grinders', id);
export const deleteMethod = (id: string) => remove('methods', id);
export const deleteBrew = (id: string) => remove('brews', id);

/** Șterge cafeaua împreună cu preparatele ei. */
export async function deleteCoffee(id: string) {
  const brewIds = state.brews.filter((b) => b.coffeeId === id).map((b) => b.id);
  const tx = db.transaction(['coffees', 'brews'], 'readwrite');
  await Promise.all([tx.objectStore('coffees').delete(id), ...brewIds.map((b) => tx.objectStore('brews').delete(b)), tx.done]);
  emit({ coffees: state.coffees.filter((c) => c.id !== id), brews: state.brews.filter((b) => b.coffeeId !== id) });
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
  const stores: StoreName[] = ['coffees', 'grinders', 'methods', 'brews'];
  const tx = db.transaction(stores, 'readwrite');
  const ops: Promise<unknown>[] = [];
  for (const s of stores) {
    const os = tx.objectStore(s);
    ops.push(os.clear());
    for (const item of (b[s] ?? []) as never[]) ops.push(os.put(item));
  }
  await Promise.all([...ops, tx.done]);
  emit({
    coffees: sortByCreated(b.coffees),
    grinders: sortByCreated(b.grinders ?? []),
    methods: sortByCreated(b.methods ?? []),
    brews: sortBrews(b.brews),
  });
}

export async function wipeAll() {
  const stores: StoreName[] = ['coffees', 'grinders', 'methods', 'brews'];
  const tx = db.transaction(stores, 'readwrite');
  await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done]);
  emit({ coffees: [], grinders: [], methods: [], brews: [] });
}
