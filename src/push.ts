// Alarmele de întreținere: notificări Web Push trimise de funcția Supabase „remind”, chiar cu aplicația închisă.
// Telefonul se abonează aici; serverul citește din jurnal când e timpul și trimite notificarea.
import { SUPABASE_KEY } from './config';
import { SUPABASE_BASE, supabase } from './supabase';

export type PushState =
  | 'local' // fără cont: serverul nu are de unde ști când e timpul
  | 'ios-install' // iPhone în Safari: notificările merg doar din aplicația de pe ecranul principal
  | 'unsupported'
  | 'denied'
  | 'off'
  | 'on';

const FUNCTION_URL = SUPABASE_BASE ? `${SUPABASE_BASE}/functions/v1/remind` : '';
const KEY_CACHE = 'pushKey';
const marker = (userId: string) => `push:${userId}`;

export class PushError extends Error {}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function fromB64u(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(sub: PushSubscription, key: string): boolean {
  const have = sub.options?.applicationServerKey;
  if (!have) return true; // browserul nu spune; o lăsăm așa
  const a = new Uint8Array(have);
  const b = fromB64u(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const r = await navigator.serviceWorker.getRegistration();
  if (r?.active) return r;
  // La prima deschidere, service worker-ul poate fi încă în instalare.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((res) => setTimeout(() => res(null), 8000))]);
}

async function callFunction<T>(body: Record<string, unknown>, token?: string): Promise<T> {
  if (!FUNCTION_URL) throw new PushError('Aplicația nu are server configurat.');
  let res: Response;
  try {
    res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token ?? SUPABASE_KEY}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new PushError(navigator.onLine ? 'Serverul de alarme nu răspunde.' : 'Fără internet. Încearcă din nou când ai conexiune.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PushError(`Serverul de alarme a răspuns cu o eroare (${res.status}${data?.error ? `: ${data.error}` : ''}).`);
  return data as T;
}

/** Cheia publică a serverului (VAPID), ținută și pe telefon ca apăsarea pe „Pornește” să nu aștepte rețeaua. */
async function serverKey(fresh = false): Promise<string> {
  const cached = localStorage.getItem(KEY_CACHE);
  if (cached && !fresh) return cached;
  const { publicKey } = await callFunction<{ publicKey: string }>({ action: 'key' });
  if (!publicKey) throw new PushError('Serverul de alarme nu a trimis cheia.');
  localStorage.setItem(KEY_CACHE, publicKey);
  return publicKey;
}

export async function pushState(userId: string | null): Promise<PushState> {
  if (!userId || !supabase || !FUNCTION_URL) return 'local';
  if (!supported()) return isIos() && !standalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' && localStorage.getItem(marker(userId)) === sub.endpoint ? 'on' : 'off';
}

async function saveSubscription(userId: string, sub: PushSubscription) {
  const keys = sub.toJSON().keys ?? {};
  if (!supabase) return;
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ user_id: userId, endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth, device: navigator.userAgent.slice(0, 200) }, { onConflict: 'user_id,endpoint' });
  if (error) {
    throw new PushError(
      /push_subscriptions|schema cache|does not exist/i.test(error.message)
        ? 'Serverul nu are încă tabelul pentru alarme (pasul cu alarms.sql).'
        : /fetch/i.test(error.message)
          ? 'Fără internet. Încearcă din nou când ai conexiune.'
          : `Telefonul nu a putut fi salvat pe server: ${error.message}`,
    );
  }
  localStorage.setItem(marker(userId), sub.endpoint);
}

/** Pornește alarmele pe acest telefon. Se cheamă direct din apăsarea pe buton (iPhone cere asta). */
export async function enablePush(userId: string): Promise<void> {
  if (!supported()) throw new PushError(isIos() ? 'Pe iPhone, deschide aplicația de pe ecranul principal.' : 'Browserul acesta nu primește notificări.');
  // Permisiunea întâi, cât timp apăsarea pe buton încă „contează”.
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new PushError(permission === 'denied' ? 'Ai refuzat notificările. Le poți permite din setările telefonului, la aplicația Cafea.' : 'Notificările nu au fost permise.');
  }
  const reg = await registration();
  if (!reg) throw new PushError('Aplicația nu e încă instalată complet. Închide-o și deschide-o din nou.');
  const key = await serverKey();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  try {
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(key) });
  } catch (err) {
    throw new PushError(`Telefonul nu a putut porni notificările (${(err as Error)?.message ?? err}).`);
  }
  await saveSubscription(userId, sub);
}

/** Oprește alarmele pe acest telefon (și la ieșirea din cont). */
export async function disablePush(userId: string): Promise<void> {
  localStorage.removeItem(marker(userId));
  const reg = supported() ? await navigator.serviceWorker.getRegistration() : undefined;
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const { endpoint } = sub;
  await sub.unsubscribe().catch(() => {});
  // Dacă nu merge acum (fără internet), serverul îl șterge singur când vede că abonamentul nu mai există.
  await supabase?.from('push_subscriptions').delete().eq('endpoint', endpoint);
}

/** La deschiderea paginii: abonamentul e tot pe server, cu cheia actuală? (repară fără să întrebe nimic) */
export async function refreshPush(userId: string): Promise<void> {
  if ((await pushState(userId)) !== 'on') {
    void serverKey(true).catch(() => {});
    return;
  }
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const key = await serverKey(true).catch(() => null);
  if (key && !sameKey(sub, key)) {
    await sub.unsubscribe().catch(() => {});
    const fresh = await reg!.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(key) });
    await saveSubscription(userId, fresh);
  } else {
    await saveSubscription(userId, sub);
  }
}

/** Cere serverului o alarmă de probă pe telefoanele contului. */
export async function testPush(): Promise<{ sent: number; failed: number }> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new PushError('Fără internet. Încearcă din nou când ai conexiune.');
  return callFunction({ action: 'test' }, token);
}

/** Bulina cu numărul de lucruri de făcut, pe iconița aplicației (unde telefonul o arată). */
export function setBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (n > 0) nav.setAppBadge?.(n).catch(() => {});
  else nav.clearAppBadge?.().catch(() => {});
}
