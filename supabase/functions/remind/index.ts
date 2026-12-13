// Jurnal de cafea: alarmele pentru întreținerea espressorului, trimise ca notificări Web Push.
//
// Pe Supabase: Edge Functions → Deploy a new function → Via Editor, numele „remind”; lipești tot
// fișierul în locul exemplului și apeși Deploy. Apoi, la funcție, oprește verificarea JWT
// („Verify JWT”): o cheamă ceasul din Postgres, fără cont. Ceasul e în supabase/alarms.sql.
//
// {action:"key"}  întoarce cheia publică a serverului (o generează la primul apel);
// {action:"test"} trimite o alarmă de probă pe telefoanele contului care o cere;
// {action:"run"}  (la 5 minute) trimite alarmele ajunse la termen și le repetă zilnic,
//                 la aceeași oră, până le bifezi în aplicație.
// Fără biblioteci: Web Crypto (RFC 8291 pentru criptare, RFC 8292 pentru VAPID) și fetch.

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY') ?? '';
// Cine trimite alarmele (cerut de serviciile de notificări): adresa aplicației.
const CONTACT = Deno.env.get('PUSH_CONTACT') ?? 'https://fgirtan.github.io/Jurnal-cafea/';
const DAY = 86_400_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- Baza de date (PostgREST, cu cheia de serviciu) ----------

async function db<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('apikey', SERVICE_KEY);
  if (SERVICE_KEY.startsWith('eyJ')) headers.set('Authorization', `Bearer ${SERVICE_KEY}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`baza de date ${res.status}: ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

// ---------- Octeți ----------

const enc = new TextEncoder();

function b64u(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64u(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---------- Cheile serverului (VAPID) ----------

interface Keys {
  public_key: string;
  private_jwk: JsonWebKey;
}

let keysCache: Keys | null = null;

async function vapidKeys(): Promise<Keys> {
  if (keysCache) return keysCache;
  const read = () => db<Keys[]>('jc_push_keys?select=public_key,private_jwk&id=eq.1');
  let rows = await read();
  if (!rows.length) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const public_key = b64u(await crypto.subtle.exportKey('raw', pair.publicKey));
    const private_jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    // Dacă două apeluri generează deodată, rămâne prima cheie și amândouă o citesc pe ea.
    await db('jc_push_keys?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ id: 1, public_key, private_jwk }),
    });
    rows = await read();
  }
  keysCache = rows[0];
  return keysCache;
}

async function vapidHeader(endpoint: string, keys: Keys): Promise<string> {
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT })));
  const key = await crypto.subtle.importKey('jwk', keys.private_jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${keys.public_key}`;
}

// ---------- Criptarea mesajului (aes128gcm, RFC 8291) ----------

interface Sub {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

async function encrypt(payload: Uint8Array, sub: Sub): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = unb64u(sub.p256dh);
  const authSecret = unb64u(sub.auth);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const one = new Uint8Array([1]);
  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\x00'), uaPublic, asPublic, one));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\x00'), one))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\x00'), one))).slice(0, 12);

  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(payload, new Uint8Array([2]))));

  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

// ---------- Trimiterea ----------

interface Message {
  title: string;
  body: string;
  tag: string;
  url: string;
}

type Outcome = 'ok' | 'gone' | 'retry' | 'failed';

async function send(sub: Sub, message: Message, keys: Keys): Promise<Outcome> {
  let body: Uint8Array<ArrayBuffer>;
  let auth: string;
  try {
    body = await encrypt(enc.encode(JSON.stringify(message)), sub);
    auth = await vapidHeader(sub.endpoint, keys);
  } catch (err) {
    console.error('abonament stricat', sub.endpoint, err);
    return 'failed';
  }
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: auth,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(DAY / 1000),
        Urgency: 'high',
      },
      body,
    });
    const detail = await res.text().catch(() => '');
    if (res.ok) return 'ok';
    if (res.status === 404 || res.status === 410) {
      // Telefonul a renunțat la abonament (aplicație ștearsă, ieșire din cont): îl uităm.
      await db(`push_subscriptions?user_id=eq.${sub.user_id}&endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' }).catch(console.error);
      return 'gone';
    }
    console.error('notificare refuzată', res.status, new URL(sub.endpoint).host, detail);
    return res.status === 429 || res.status >= 500 ? 'retry' : 'failed';
  } catch (err) {
    console.error('serviciul de notificări nu răspunde', new URL(sub.endpoint).host, err);
    return 'retry';
  }
}

// ---------- Alarmele de întreținere ----------

const KINDS: Record<string, { what: string; done: string }> = {
  descale: { what: 'decalcifiere', done: 'ultima decalcifiere' },
  service: { what: 'mentenanță', done: 'ultima mentenanță' },
  backflush: { what: 'backflush', done: 'ultimul backflush' },
};

interface Task {
  last?: string | null;
  every?: number;
  alarm?: boolean;
  at?: string;
  dueAt?: string | null;
}

interface MethodRow {
  user_id: string;
  id: string;
  data: { type?: string; name?: string; care?: Record<string, Task>; archived?: number | null };
}

interface SentRow {
  user_id: string;
  task: string;
  due_at: string;
  sent_at: string;
}

/** 1 zi, 2 zile, 20 de zile, 101 zile. */
function daysWord(n: number): string {
  const a = Math.abs(n);
  if (a === 1) return '1 zi';
  const r = a % 100;
  return (r === 0 && a > 0) || r >= 20 ? `${a} de zile` : `${a} zile`;
}

const dayMonth = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function reminder(m: MethodRow, kind: string, t: Task, due: number, now: number): Message {
  const info = KINDS[kind];
  const lastAt = Date.parse(`${t.last}T12:00:00Z`);
  const since = Math.max(0, Math.round((now - lastAt) / DAY));
  const late = Math.floor((now - due) / DAY);
  const name = m.data.name && m.data.name !== 'Espresso' ? `${m.data.name}: ` : '';
  const when = Number.isFinite(lastAt) ? `${info.done} a fost pe ${dayMonth.format(new Date(lastAt))}, acum ${daysWord(since)}.` : '';
  return {
    title: `E timpul pentru ${info.what}`,
    body: `${name}${when.charAt(0).toUpperCase()}${when.slice(1)}${late >= 1 ? ` Întârziat ${daysWord(late)}.` : ''} Bifează în aplicație când e gata.`,
    tag: `care-${m.id}-${kind}`,
    url: `#/care/${m.id}`,
  };
}

/** Prima dată la termen, apoi în fiecare zi la aceeași oră, până se bifează (termenul se schimbă). */
function nextRing(due: number, prev?: SentRow): number {
  if (!prev || Date.parse(prev.due_at) !== due) return due;
  return due + DAY * (Math.floor((Date.parse(prev.sent_at) - due) / DAY) + 1);
}

async function run(now = Date.now()) {
  const subs = await db<Sub[]>('push_subscriptions?select=user_id,endpoint,p256dh,auth');
  if (!subs.length) return { methods: 0, sent: 0 };
  const users = `(${[...new Set(subs.map((s) => s.user_id))].join(',')})`;
  const [methods, sentRows] = await Promise.all([
    db<MethodRow[]>(`methods?select=user_id,id,data&deleted=is.false&user_id=in.${users}`),
    db<SentRow[]>(`jc_push_sent?select=user_id,task,due_at,sent_at&user_id=in.${users}`),
  ]);
  const sent = new Map(sentRows.map((r) => [`${r.user_id}|${r.task}`, r]));
  const done: SentRow[] = [];
  let delivered = 0;
  let keys: Keys | null = null;

  for (const m of methods) {
    // Un espressor arhivat nu mai sună.
    if (m.data?.type !== 'espresso' || !m.data.care || m.data.archived) continue;
    for (const kind of Object.keys(KINDS)) {
      const t = m.data.care[kind];
      if (!t?.alarm || !t.dueAt || !t.last) continue;
      const due = Date.parse(t.dueAt);
      if (!Number.isFinite(due) || now < due) continue;
      const task = `${m.id}:${kind}`;
      if (now < nextRing(due, sent.get(`${m.user_id}|${task}`))) continue;

      keys ??= await vapidKeys();
      const message = reminder(m, kind, t, due, now);
      const outcomes = await Promise.all(subs.filter((s) => s.user_id === m.user_id).map((s) => send(s, message, keys!)));
      delivered += outcomes.filter((o) => o === 'ok').length;
      // Reîncercăm peste 5 minute doar dacă n-a ajuns nicăieri și eroarea pare trecătoare.
      if (outcomes.includes('ok') || !outcomes.includes('retry')) {
        done.push({ user_id: m.user_id, task, due_at: new Date(due).toISOString(), sent_at: new Date(now).toISOString() });
      }
    }
  }

  if (done.length) {
    await db('jc_push_sent?on_conflict=user_id,task', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(done),
    });
  }
  return { methods: methods.length, sent: delivered };
}

/** Alarma de probă, pe telefoanele contului din tokenul cererii. */
async function test(req: Request): Promise<Response> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, Authorization: req.headers.get('authorization') ?? '' },
  });
  if (!res.ok) return json({ error: 'Intră din nou în cont.' }, 401);
  const user = (await res.json()) as { id?: string };
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) return json({ error: 'Intră din nou în cont.' }, 401);
  const subs = await db<Sub[]>(`push_subscriptions?select=user_id,endpoint,p256dh,auth&user_id=eq.${user.id}`);
  const keys = await vapidKeys();
  const outcomes = await Promise.all(
    subs.map((s) =>
      send(s, { title: 'Alarma merge', body: 'Așa te anunț când e timpul pentru backflush, decalcifiere sau mentenanță.', tag: 'test', url: '#/care' }, keys),
    ),
  );
  const ok = outcomes.filter((o) => o === 'ok').length;
  return json({ sent: ok, failed: outcomes.length - ok });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Folosește POST.' }, 405);
  try {
    if (!SUPABASE_URL || !SERVICE_KEY) throw new Error('Lipsesc SUPABASE_URL sau SUPABASE_SERVICE_ROLE_KEY.');
    const { action } = (await req.json().catch(() => ({}))) as { action?: string };
    if (action === 'key') return json({ publicKey: (await vapidKeys()).public_key });
    if (action === 'test') return await test(req);
    if (action === 'run') return json(await run());
    return json({ error: 'Acțiune necunoscută.' }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
