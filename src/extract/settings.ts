import { getUserId } from '../db';

// Setările pentru citirea cu Claude, separate ca SDK-ul să se încarce doar când e nevoie.
export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (cel mai precis)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (mai ieftin)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cel mai ieftin)' },
] as const;
export const DEFAULT_MODEL = MODELS[0].id;

/** Cheia e ținută separat pentru fiecare cont de pe dispozitiv. */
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
