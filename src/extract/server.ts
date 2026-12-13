// Cheia Claude a contului, ținută pe server de funcția Supabase „label” (supabase/functions/label).
// Telefonul nu o mai păstrează: o trimite o dată, iar pozele se citesc prin server.
import type { CoffeeFields } from '../types';
import { SUPABASE_KEY } from '../config';
import { getUserId } from '../db';
import { SUPABASE_BASE, supabase } from '../supabase';
import { getApiKey, getModel, getServerKey, setApiKey, setServerKey, type ServerKey } from './settings';

const FUNCTION_URL = SUPABASE_BASE ? `${SUPABASE_BASE}/functions/v1/label` : '';

export class KeyError extends Error {
  constructor(message: string, readonly code = '') {
    super(message);
  }
}

interface Status {
  key: boolean;
  hint?: string;
  model?: string;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!FUNCTION_URL || !supabase) throw new KeyError('Aplicația nu are server configurat.');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new KeyError(navigator.onLine ? 'Intră din nou în cont.' : 'Fără internet. Încearcă din nou când ai conexiune.', 'offline');
  let res: Response;
  try {
    res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new KeyError(navigator.onLine ? 'Serverul nu răspunde. Încearcă din nou.' : 'Fără internet. Încearcă din nou când ai conexiune.', 'offline');
  }
  const out = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    // Funcția încă nepublicată: Supabase răspunde 404 fără mesajul nostru.
    if (res.status === 404 && !out.code) throw new KeyError('Serverul nu are încă funcția pentru chei.', 'setup');
    throw new KeyError(out.error ?? `Serverul a răspuns cu o eroare (${res.status}).`, out.code ?? '');
  }
  return out as T;
}

const remember = (s: Status): ServerKey | null => {
  const info = s.key && s.hint ? { hint: s.hint, model: s.model ?? getModel() } : null;
  setServerKey(info);
  return info;
};

/** Întreabă serverul dacă are contul o cheie (și ține minte răspunsul pentru când e offline). */
export async function refreshServerKey(): Promise<ServerKey | null> {
  return remember(await call<Status>({ action: 'status' }));
}

const checked = new Map<string, Promise<void>>();
/** Ca mai sus, dar o dată pe cont și pe deschidere a aplicației, fără erori (fără internet rămâne ce știa telefonul). */
export function checkServerKeyOnce(): Promise<void> {
  const uid = getUserId() ?? '';
  let p = checked.get(uid);
  if (!p) {
    p = refreshServerKey().then(
      () => {},
      () => void checked.delete(uid),
    );
    checked.set(uid, p);
  }
  return p;
}

/** Salvează o cheie nouă (verificată la Anthropic) sau doar alt model pentru cheia din cont. */
export async function saveServerKey(key: string, model: string): Promise<ServerKey | null> {
  return remember(await call<Status>({ action: 'save', key: key || undefined, model }));
}

export async function deleteServerKey(): Promise<void> {
  remember(await call<Status>({ action: 'delete' }));
}

/**
 * O cheie rămasă în browser de dinainte (contul o ținea pe telefon) se mută pe server.
 * Întoarce true dacă a mutat-o. O cheie respinsă de Anthropic se șterge; fără internet, rămâne pe mai târziu.
 */
export async function moveLocalKey(): Promise<boolean> {
  const key = getApiKey();
  if (!key) return false;
  try {
    await saveServerKey(key, getServerKey()?.model ?? getModel());
  } catch (err) {
    if (err instanceof KeyError && err.code === 'bad_key') setApiKey('');
    throw err;
  }
  setApiKey('');
  return true;
}

/** Citește eticheta prin server, cu cheia din cont. */
export async function readOnServer(jpegDataUrl: string): Promise<Partial<CoffeeFields>> {
  if (getApiKey()) await moveLocalKey();
  try {
    return (await call<{ fields: Partial<CoffeeFields> }>({ action: 'read', image: jpegDataUrl.slice(jpegDataUrl.indexOf(',') + 1) })).fields;
  } catch (err) {
    // Cheia a fost ștearsă de pe alt telefon.
    if (err instanceof KeyError && err.code === 'no_key') setServerKey(null);
    throw err;
  }
}
