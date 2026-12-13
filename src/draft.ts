import { getUserId } from './db';

/**
 * Ciorna preparatului: ce ai completat (și cronometrul pornit) rămâne și dacă telefonul
 * închide aplicația între timp sau aplicația se actualizează. Ține câteva ore.
 */
export interface BrewDraft<T = Record<string, unknown>> {
  route: string; // id-ul preparatului sau „new”
  query: string; // de unde ai pornit („Prepară din nou”, o rețetă…)
  startedAt: number;
  savedAt: number;
  data: T;
}

const MAX_AGE = 4 * 3600_000;
const keyFor = (userId: string | null) => `brewDraft:${userId ?? 'local'}`;

export function loadDraft<T>(route: string, query: string): BrewDraft<T> | null {
  try {
    const d = JSON.parse(localStorage.getItem(keyFor(getUserId())) ?? 'null') as BrewDraft<T> | null;
    if (!d || d.route !== route || d.query !== query || Date.now() - d.savedAt > MAX_AGE) return null;
    return d;
  } catch {
    return null;
  }
}

export function saveDraft<T>(d: BrewDraft<T>) {
  try {
    localStorage.setItem(keyFor(getUserId()), JSON.stringify(d));
  } catch {
    // Spațiu plin: ciorna e doar o plasă de siguranță.
  }
}

export const clearDraft = (userId = getUserId()) => localStorage.removeItem(keyFor(userId));
