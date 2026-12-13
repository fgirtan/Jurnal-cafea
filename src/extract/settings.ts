import { getUserId } from '../db';
import { cloudEnabled } from '../supabase';

// Setările pentru citirea cu Claude, separate ca SDK-ul să se încarce doar când e nevoie.
export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (cel mai precis)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (mai ieftin)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cel mai ieftin)' },
] as const;
export const DEFAULT_MODEL = MODELS[0].id;

/** Cu cont, cheia stă pe server (criptată) și merge pe toate telefoanele; fără cont, în browser. */
export const keyOnServer = () => cloudEnabled && Boolean(getUserId());

/** Cheia din browser: fără cont, sau una veche a contului, care se mută pe server la prima ocazie. */
const keyName = () => {
  const uid = getUserId();
  return uid ? `apiKey:${uid}` : 'apiKey';
};

export function getApiKey(): string {
  return localStorage.getItem(keyName()) ?? '';
}
export function setApiKey(key: string) {
  if (key) localStorage.setItem(keyName(), key);
  else localStorage.removeItem(keyName());
}
export function getModel(): string {
  return localStorage.getItem('model') ?? DEFAULT_MODEL;
}

/** Ce știe telefonul despre cheia din cont (ultima dată când a întrebat serverul). */
export interface ServerKey {
  hint: string;
  model: string;
}
export const serverKeyName = (uid: string) => `claudeKey:${uid}`;

export function getServerKey(): ServerKey | null {
  const uid = getUserId();
  const raw = uid ? localStorage.getItem(serverKeyName(uid)) : null;
  try {
    return raw ? (JSON.parse(raw) as ServerKey) : null;
  } catch {
    return null;
  }
}
export function setServerKey(info: ServerKey | null) {
  const uid = getUserId();
  if (!uid) return;
  if (info) {
    localStorage.setItem(serverKeyName(uid), JSON.stringify(info));
    localStorage.setItem('model', info.model);
  } else localStorage.removeItem(serverKeyName(uid));
}

/** Poza se citește cu Claude (și nu cu recunoașterea de pe telefon)? */
export const claudeReady = () => (keyOnServer() ? Boolean(getServerKey() || getApiKey()) : Boolean(getApiKey()));
