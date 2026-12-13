import { AuthClient } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

// Citite înainte ca Supabase să curețe adresa: linkul din emailul de resetare a parolei
// sau o eroare (de exemplu link expirat).
const hash = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
export const recoveryInUrl = hash.get('type') === 'recovery' && hash.has('access_token');
export const urlAuthError = hash.get('error_description')?.replace(/\+/g, ' ') ?? '';
if (urlAuthError) history.replaceState(null, '', location.pathname + location.search);

export const AUTH_STORAGE_KEY = 'jurnal-cafea-auth';

// Doar autentificarea și baza de date: clientul complet Supabase (cu realtime, storage, functions)
// ar tripla codul descărcat la prima deschidere.
function createSlimClient(url: string, key: string) {
  const auth = new AuthClient({
    url: `${url}/auth/v1`,
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    storageKey: AUTH_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  });
  const rest = new PostgrestClient(`${url}/rest/v1`, {
    headers: { apikey: key },
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const { data } = await auth.getSession();
      // Toate cererile aplicației sunt ale unui cont: fără sesiune reînnoită (de obicei, fără internet),
      // nu trimitem cererea anonim, ci o tratăm ca pe o lipsă de conexiune și reîncercăm mai târziu.
      if (!data.session) throw new TypeError('Failed to fetch: sesiunea nu a putut fi reînnoită');
      const headers = new Headers(init?.headers);
      headers.set('apikey', key);
      headers.set('Authorization', `Bearer ${data.session.access_token}`);
      return fetch(input, { ...init, headers });
    },
  });
  return { auth, from: (table: string) => rest.from(table) };
}

/** Adresa proiectului, fără /rest/v1 sau /auth/v1 la coadă (oricum ar fi fost copiată). */
export const SUPABASE_BASE = SUPABASE_URL ? SUPABASE_URL.replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/, '') : '';

export const supabase = SUPABASE_BASE && SUPABASE_KEY ? createSlimClient(SUPABASE_BASE, SUPABASE_KEY) : null;

export const cloudEnabled = supabase !== null;

/** Adresa aplicației, pentru linkurile din emailuri (resetarea parolei). */
export const appUrl = () => new URL(import.meta.env.BASE_URL, location.origin).href;
