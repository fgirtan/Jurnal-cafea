import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase } from './supabase';
import {
  STORES, applyRemote, clearOutbox, getMeta, getOutbox, getRecord, getState, getUserId,
  onLocalChange, reloadState, seedDefaultMethods, setMeta, type OutboxItem, type RemoteRow, type StoreName,
} from './db';

export interface SyncStatus {
  phase: 'idle' | 'syncing' | 'offline' | 'error';
  lastSync: number | null;
  pending: number;
  error: string;
  initialDone: boolean; // prima sincronizare reușită în această sesiune
}

let status: SyncStatus = { phase: 'idle', lastSync: null, pending: 0, error: '', initialDone: false };
const listeners = new Set<() => void>();
const set = (next: Partial<SyncStatus>) => {
  status = { ...status, ...next };
  listeners.forEach((l) => l());
};

export function useSyncStatus(): SyncStatus {
  const [, force] = useState(0);
  const seen = useRef(status);
  seen.current = status;
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // S-a schimbat între randare și abonare? Atunci randează din nou.
    if (seen.current !== status) l();
    return () => void listeners.delete(l);
  }, []);
  return status;
}

let runningGen = -1; // generația sincronizării în curs (-1 = niciuna)
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;
let generation = 0; // crește la fiecare schimbare de cont, ca o sincronizare veche să nu scrie peste noul cont

export function scheduleSync(delay = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

// Cafelele au poze, deci vin câte puține pe pagină.
const PAGE: Record<StoreName, number> = { coffees: 20, grinders: 500, methods: 500, brews: 500 };
const MAX_BATCH_BYTES = 1_500_000;

async function push(userId: string, gen: number) {
  const items = await getOutbox();
  set({ pending: items.length });
  for (const store of STORES) {
    const mine = items.filter((i) => i.store === store);
    let batch: { item: OutboxItem; row: unknown }[] = [];
    let bytes = 0;
    const flush = async () => {
      if (!batch.length || !supabase) return;
      const { error } = await supabase.from(store).upsert(batch.map((b) => b.row) as never[], { onConflict: 'user_id,id' });
      if (error) throw error;
      if (gen !== generation) return;
      await clearOutbox(batch.map((b) => b.item));
      batch = [];
      bytes = 0;
    };
    for (const item of mine) {
      const rec = await getRecord(store, item.id);
      const row = rec
        ? { user_id: userId, id: item.id, data: rec, deleted: false }
        : { user_id: userId, id: item.id, data: {}, deleted: true };
      const size = JSON.stringify(row).length;
      if (batch.length && (bytes + size > MAX_BATCH_BYTES || batch.length >= 50)) await flush();
      batch.push({ item, row });
      bytes += size;
    }
    await flush();
  }
}

async function pull(userId: string, gen: number): Promise<number> {
  if (!supabase) return 0;
  let changed = 0;
  for (const store of STORES) {
    const since = (await getMeta<string>(`pulled:${store}`)) ?? '1970-01-01T00:00:00Z';
    // Un mic interval de suprapunere prinde rânduri scrise aproape simultan de pe alt dispozitiv.
    let cursor = new Date(new Date(since).getTime() - 10_000).toISOString();
    let first = true;
    for (;;) {
      let q = supabase.from(store).select('id,data,deleted,updated_at').eq('user_id', userId);
      q = first ? q.gte('updated_at', cursor) : q.gt('updated_at', cursor);
      const { data, error } = await q.order('updated_at', { ascending: true }).limit(PAGE[store]);
      if (error) throw error;
      if (gen !== generation) return changed;
      const rows = (data ?? []) as RemoteRow[];
      changed += await applyRemote(store, rows);
      if (rows.length) {
        cursor = rows[rows.length - 1].updated_at;
        if (Date.parse(cursor) > Date.parse(since)) await setMeta(`pulled:${store}`, cursor);
      }
      first = false;
      if (rows.length < PAGE[store]) break;
    }
  }
  return changed;
}

/** Cont nou: adaugă metodele standard, dar numai dacă pe server nu există nicio metodă (nici ștearsă). */
async function seedIfNewAccount(userId: string, gen: number) {
  if (!supabase || (await getMeta('seeded'))) return;
  const { count, error } = await supabase.from('methods').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw error;
  if (gen !== generation) return;
  if (!count && getState().methods.length === 0) {
    await seedDefaultMethods();
    await push(userId, gen);
  }
  await setMeta('seeded', true);
}

export async function syncNow(): Promise<void> {
  const userId = getUserId();
  if (!supabase || !userId) return;
  const gen = generation;
  if (runningGen === gen) {
    again = true;
    return;
  }
  if (navigator.onLine === false) {
    set({ phase: 'offline', pending: (await getOutbox().catch(() => [])).length });
    return;
  }
  runningGen = gen;
  set({ phase: 'syncing', error: '' });
  try {
    await push(userId, gen);
    const changed = await pull(userId, gen);
    if (gen !== generation) return;
    if (changed) await reloadState();
    await seedIfNewAccount(userId, gen);
    if (gen !== generation) return;
    set({ phase: 'idle', lastSync: Date.now(), pending: (await getOutbox()).length, initialDone: true });
  } catch (err) {
    if (gen !== generation) return;
    const offline = !navigator.onLine;
    const message = (err as { message?: string })?.message ?? String(err);
    set({
      phase: offline || /fetch|network|load failed/i.test(message) ? 'offline' : 'error',
      error: message,
      pending: (await getOutbox().catch(() => [])).length,
    });
  } finally {
    if (runningGen === gen) runningGen = -1;
    if (again && gen === generation) {
      again = false;
      scheduleSync(0);
    }
  }
}

const onOnline = () => void syncNow();
const onVisible = () => document.visibilityState === 'visible' && void syncNow();

export function startSync() {
  generation++;
  set({ phase: 'idle', lastSync: null, pending: 0, error: '', initialDone: false });
  onLocalChange(() => {
    getOutbox().then((o) => set({ pending: o.length })).catch(() => {});
    scheduleSync();
  });
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  clearInterval(interval);
  interval = setInterval(() => document.visibilityState === 'visible' && void syncNow(), 5 * 60_000);
  void syncNow();
}

export function stopSync() {
  generation++;
  onLocalChange(null);
  clearTimeout(timer);
  clearInterval(interval);
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onVisible);
  runningGen = -1;
  again = false;
  set({ phase: 'idle', lastSync: null, pending: 0, error: '', initialDone: false });
}
