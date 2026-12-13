import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session as AuthSession, User } from '@supabase/auth-js';
import { closeDB, deleteUserCache, initDB } from './db';
import { AUTH_STORAGE_KEY, recoveryInUrl, supabase, urlAuthError } from './supabase';
import { startSync, stopSync, syncNow } from './sync';
import { go } from './router';
import { disablePush } from './push';
import { clearDraft } from './draft';

export type Session =
  | { phase: 'loading' }
  | { phase: 'auth'; notice: string } // ecranul de intrare în cont
  | { phase: 'local' } // fără cont, datele doar pe acest dispozitiv
  | { phase: 'user'; userId: string; email: string; recovering: boolean }
  | { phase: 'error'; message: string }; // baza de date locală nu s-a deschis

let session: Session = { phase: 'loading' };
const listeners = new Set<() => void>();
const set = (s: Session) => {
  session = s;
  listeners.forEach((l) => l());
};

export function useSession(): Session {
  const [, force] = useState(0);
  const seen = useRef(session);
  seen.current = session;
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // S-a schimbat între randare și abonare? Atunci randează din nou.
    if (seen.current !== session) l();
    return () => void listeners.delete(l);
  }, []);
  return session;
}

export const getSession = () => session;

// Toate schimbările de cont trec pe rând, ca două evenimente apropiate să nu deschidă baze diferite.
let queue: Promise<unknown> = Promise.resolve();
const serial = (fn: () => Promise<void>): Promise<void> => {
  const p = queue.then(fn).catch((err) => {
    console.error(err);
    set({ phase: 'error', message: String((err as Error)?.message ?? err) });
  });
  queue = p;
  return p;
};

const LOCAL_MODE = 'mode';

/** După autentificare: o rețetă primită pe link rămâne deschisă; altfel, jurnalul. */
const landing = () => (location.hash.startsWith('#/shared?') ? location.hash : '/');

async function enterUser(user: User, recovering = false) {
  if (session.phase === 'user' && session.userId === user.id) {
    set({ ...session, email: user.email ?? session.email, recovering: session.recovering || recovering });
    return;
  }
  const fromAuth = session.phase === 'auth';
  stopSync();
  await initDB(user.id);
  localStorage.removeItem(LOCAL_MODE);
  if (fromAuth) go(landing(), true);
  set({ phase: 'user', userId: user.id, email: user.email ?? '', recovering });
  startSync();
}

async function enterLocal() {
  const fromAuth = session.phase === 'auth';
  stopSync();
  await initDB(null);
  if (fromAuth) go(landing(), true);
  set({ phase: 'local' });
}

function showAuth(notice = '') {
  stopSync();
  closeDB();
  set({ phase: 'auth', notice });
}

/**
 * Contul salvat pe dispozitiv, chiar dacă sesiunea nu s-a putut reînnoi acum (fără internet).
 * Supabase îl păstrează și îl reînnoiește singur când revine conexiunea; dacă serverul îl refuză
 * de-a binelea, trimite SIGNED_OUT.
 */
function savedUser(): User | null {
  try {
    const saved = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null');
    return saved?.refresh_token && saved?.user?.id ? (saved.user as User) : null;
  } catch {
    return null;
  }
}

function onAuthEvent(event: string, s: AuthSession | null) {
  return serial(async () => {
    switch (event) {
      case 'INITIAL_SESSION': {
        const offlineUser = s ? null : savedUser();
        if (s) await enterUser(s.user, recoveryInUrl);
        else if (offlineUser) await enterUser(offlineUser);
        else if (localStorage.getItem(LOCAL_MODE) === 'local') await enterLocal();
        else showAuth(urlAuthError ? `Linkul nu mai e valid: ${urlAuthError}. Cere unul nou.` : '');
        break;
      }
      case 'SIGNED_IN':
      case 'TOKEN_REFRESHED':
      case 'USER_UPDATED':
        if (s) await enterUser(s.user);
        break;
      case 'PASSWORD_RECOVERY':
        if (s) await enterUser(s.user, true);
        break;
      case 'SIGNED_OUT':
        if (session.phase === 'user') showAuth();
        break;
    }
  });
}

/** Pornește aplicația: fără Supabase configurat, merge ca înainte, doar pe dispozitiv. */
export async function bootstrap() {
  if (!supabase) return serial(enterLocal);
  // Deschide imediat contul salvat pe dispozitiv: fără internet, Supabase încearcă până la ~30 s
  // să reînnoiască sesiunea înainte să răspundă, iar jurnalul local nu are de ce să aștepte.
  const saved = savedUser();
  if (saved && !recoveryInUrl) void serial(() => enterUser(saved));
  // Apelurile către Supabase nu au voie să ruleze direct în callback (s-ar bloca), deci le amânăm.
  supabase.auth.onAuthStateChange((event, s) => void setTimeout(() => void onAuthEvent(event, s), 0));
}

/** Din ecranul de cont: folosește aplicația fără cont. */
export const continueWithoutAccount = () =>
  serial(async () => {
    localStorage.setItem(LOCAL_MODE, 'local');
    await enterLocal();
  });

/** Din modul fără cont: du-mă la ecranul de intrare în cont. */
export const goToSignIn = () =>
  serial(async () => {
    localStorage.removeItem(LOCAL_MODE);
    showAuth();
  });

export const finishRecovery = () => {
  if (session.phase === 'user') set({ ...session, recovering: false });
};

/** Iese din cont și șterge de pe dispozitiv copia jurnalului și cheia Claude a contului. */
export const signOut = () =>
  serial(async () => {
    if (!supabase || session.phase !== 'user') return;
    const { userId } = session;
    await syncNow().catch(() => {});
    stopSync();
    // Alarmele contului nu mai sună pe acest telefon.
    await disablePush(userId).catch(() => {});
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await deleteUserCache(userId).catch(() => {});
    localStorage.removeItem(`apiKey:${userId}`);
    localStorage.removeItem(`claudeKey:${userId}`);
    clearDraft(userId);
    showAuth();
  });
