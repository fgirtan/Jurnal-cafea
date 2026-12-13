// Jurnal de cafea: citirea etichetelor cu Claude, cu cheia API a contului păstrată pe server.
// Cheia se introduce o dată și merge pe toate telefoanele contului; nu mai stă în browser.
//
// Pe Supabase: funcția „label”, cu „Verify JWT” oprit (contul îl verifică funcția, la Auth).
// Are nevoie de tabelul din supabase/label.sql și de secretul LABEL_SECRET (32 de octeți aleatori,
// în base64url), cu care se criptează cheile. Fără secret, cheile din baza de date nu se pot citi.
//
// {action:"status"}              dacă are contul o cheie: {key, hint: "…abcd", model}
// {action:"save", key?, model?}  verifică cheia la Anthropic și o păstrează criptată; doar model = schimbă modelul
// {action:"delete"}              șterge cheia contului
// {action:"read", image}         citește eticheta (JPEG în base64) și întoarce câmpurile găsite
//
// Promptul și câmpurile sunt aceleași ca în src/extract/claude.ts (citirea fără cont); testul le compară.

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY') ?? '';
const SECRET = Deno.env.get('LABEL_SECRET') ?? '';
// Doar pentru teste: un server Anthropic de probă.
const ANTHROPIC_BASE_URL = Deno.env.get('ANTHROPIC_BASE_URL') || undefined;

const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
const DEFAULT_MODEL = MODELS[0];
const MAX_IMAGE = 8_000_000; // caractere base64, cam 6 MB de JPEG

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** O eroare pe care o vede utilizatorul, cu un cod pentru aplicație. */
class Refuse extends Error {
  constructor(message: string, readonly code: string, readonly status = 400) {
    super(message);
  }
}

// ---------- Baza de date (PostgREST, cu cheia de serviciu) ----------

async function db<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('apikey', SERVICE_KEY);
  if (SERVICE_KEY.startsWith('eyJ')) headers.set('Authorization', `Bearer ${SERVICE_KEY}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
  const text = await res.text();
  if (!res.ok) {
    if (/jc_claude_keys/.test(text) && /does not exist|schema cache/.test(text)) {
      throw new Refuse('Serverul nu are încă tabelul pentru chei (pasul cu label.sql).', 'setup', 500);
    }
    throw new Error(`baza de date ${res.status}: ${text}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

interface Row {
  user_id: string;
  sealed: string;
  hint: string;
  model: string;
}

const rowOf = async (userId: string) =>
  (await db<Row[]>(`jc_claude_keys?select=user_id,sealed,hint,model&user_id=eq.${userId}`))[0] ?? null;

const saveRow = (row: Row) =>
  db('jc_claude_keys?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });

/** Contul din tokenul cererii, verificat la Supabase Auth. */
async function userOf(req: Request): Promise<string> {
  const authorization = req.headers.get('authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) throw new Refuse('Intră în cont ca să folosești cheia Claude.', 'auth', 401);
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: authorization } });
  const user = res.ok ? ((await res.json()) as { id?: string }) : {};
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) throw new Refuse('Intră din nou în cont.', 'auth', 401);
  return user.id;
}

// ---------- Criptarea cheilor (AES-GCM, legată de cont) ----------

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

let aesKey: CryptoKey | null = null;

async function cipherKey(): Promise<CryptoKey> {
  if (aesKey) return aesKey;
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = unb64u(SECRET.trim());
  } catch {
    raw = new Uint8Array();
  }
  if (raw.length !== 32) throw new Refuse('Serverul nu are încă secretul pentru chei (LABEL_SECRET).', 'setup', 500);
  aesKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return aesKey;
}

// Contul intră în criptare: o cheie copiată în rândul altui cont nu se mai poate deschide.
async function seal(userId: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(userId) }, await cipherKey(), enc.encode(plain));
  return `${b64u(iv)}.${b64u(data)}`;
}

async function unseal(userId: string, sealed: string): Promise<string> {
  const [iv, data] = sealed.split('.');
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv), additionalData: enc.encode(userId) }, await cipherKey(), unb64u(data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new Refuse('Cheia salvată nu mai poate fi citită. Introdu-o din nou în Setări.', 'no_key');
  }
}

// ---------- Claude ----------

const FIELDS = [
  'brand', 'name', 'origin', 'region', 'producer', 'process', 'varietal',
  'roastLevel', 'roastDate', 'altitude', 'tastingNotes', 'weight',
] as const;

const SCHEMA = {
  type: 'object',
  properties: Object.fromEntries(FIELDS.map((f) => [f, { type: 'string' }])),
  required: FIELDS,
  additionalProperties: false,
};

const SYSTEM = `You read photos of specialty coffee bags and labels and extract the coffee's details for a personal coffee journal written in Romanian.

Return one JSON object with these fields. Use an empty string for anything the label does not show; do not guess from general knowledge.
- brand: the roaster or brand name.
- name: the coffee's own name as printed (for example "Guji Hambela" or "Finca El Paraíso"), without repeating the brand.
- origin: country of origin, written in Romanian (Etiopia, Columbia, Brazilia, Kenya, Guatemala, Costa Rica, Peru, Rwanda, Burundi, Indonesia, Yemen, Honduras, El Salvador, Panama, Mexic...). For a blend of several countries write "Blend" followed by the countries in parentheses.
- region: region, area or town.
- producer: farm, estate, washing station, cooperative or producer.
- process: processing method in the usual English term: Washed, Natural, Honey (add the colour if given, e.g. "Red Honey"), Anaerobic Natural, Anaerobic Washed, Carbonic Maceration, Wet-hulled, or the exact experimental process printed.
- varietal: variety or varieties, comma separated.
- roastLevel: roast level or profile as printed (Light, Medium, Dark, Filter, Espresso, Omni).
- roastDate: roast date as YYYY-MM-DD if a full date is printed; otherwise empty.
- altitude: altitude with unit, e.g. "1900–2100 m".
- tastingNotes: tasting notes, comma separated, translated to Romanian.
- weight: net weight in grams as a number only, e.g. "250".`;

// Un minut de așteptare și o reîncercare: încape în limita de timp a unei funcții Supabase.
const claude = (apiKey: string) => new Anthropic({ apiKey, baseURL: ANTHROPIC_BASE_URL, timeout: 60_000, maxRetries: 1 });

/** Erorile de la Anthropic, spuse pe românește. */
function explain(err: unknown): never {
  if (err instanceof Refuse) throw err;
  if (err instanceof Anthropic.AuthenticationError) throw new Refuse('Cheia API nu e validă. Verific-o în Setări.', 'bad_key');
  if (err instanceof Anthropic.PermissionDeniedError || err instanceof Anthropic.NotFoundError) {
    throw new Refuse('Cheia API nu are acces la acest model. Alege alt model în Setări.', 'no_model');
  }
  if (err instanceof Anthropic.RateLimitError) throw new Refuse('Prea multe cereri sau credit epuizat. Încearcă din nou peste un minut.', 'busy', 429);
  if (err instanceof Anthropic.APIConnectionError) throw new Refuse('Serverul nu a putut contacta Claude. Încearcă din nou.', 'claude_down', 502);
  if (err instanceof Anthropic.APIError) {
    throw new Refuse(`Claude a răspuns cu o eroare (${err.status ?? 'necunoscută'}): ${err.message}`, 'claude_error', 502);
  }
  throw err;
}

async function readLabel(apiKey: string, model: string, image: string): Promise<Record<string, string>> {
  // Haiku nu are fallback pe server; Opus și Sonnet reîncearcă automat pe alt model dacă cererea e refuzată.
  const fallback = model.startsWith('claude-haiku')
    ? {}
    : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };

  let response;
  try {
    response = await claude(apiKey).beta.messages.create({
      model,
      max_tokens: 16000,
      ...fallback,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: 'Extract the coffee details from this bag.' },
          ],
        },
      ],
    });
  } catch (err) {
    explain(err);
  }

  if (response.stop_reason === 'refusal') throw new Refuse('Claude nu a putut procesa poza. Completează datele manual.', 'refusal');
  if (response.stop_reason === 'max_tokens') throw new Refuse('Răspunsul a fost tăiat. Încearcă din nou.', 'cut');

  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Refuse('Răspunsul lui Claude nu a putut fi citit. Încearcă din nou.', 'bad_reply', 502);
  }
  const out: Record<string, string> = {};
  for (const f of FIELDS) {
    const v = parsed[f];
    if (typeof v === 'string' && v.trim()) out[f] = v.trim();
  }
  if (out.roastDate && !/^\d{4}-\d{2}-\d{2}$/.test(out.roastDate)) delete out.roastDate;
  if (out.weight) out.weight = out.weight.replace(/[^\d.,]/g, '');
  return out;
}

// ---------- Acțiuni ----------

const status = (row: Row | null) => (row ? { key: true, hint: row.hint, model: row.model } : { key: false });

const pickModel = (m: unknown, fallback: string) => {
  if (m === undefined || m === null || m === '') return fallback;
  if (typeof m !== 'string' || !MODELS.includes(m)) throw new Refuse('Model necunoscut.', 'bad_request');
  return m;
};

async function save(userId: string, body: Record<string, unknown>) {
  const row = await rowOf(userId);
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  if (!key) {
    // Doar alt model, pentru cheia deja salvată.
    if (!row) throw new Refuse('Scrie întâi cheia API.', 'no_key');
    const model = pickModel(body.model, row.model);
    await saveRow({ ...row, model });
    return status({ ...row, model });
  }
  if (!/^sk-ant-[\w-]{10,250}$/.test(key)) throw new Refuse('Cheia nu arată ca o cheie API Claude (începe cu sk-ant-).', 'bad_key');
  const model = pickModel(body.model, row?.model ?? DEFAULT_MODEL);
  // Verificarea nu costă nimic: cere doar datele modelului ales, cu cheia nouă.
  try {
    await claude(key).models.retrieve(model);
  } catch (err) {
    explain(err);
  }
  const fresh = { user_id: userId, sealed: await seal(userId, key), hint: `…${key.slice(-4)}`, model };
  await saveRow(fresh);
  return status(fresh);
}

async function read(userId: string, body: Record<string, unknown>) {
  const raw = typeof body.image === 'string' ? body.image : '';
  const image = raw.slice(raw.indexOf(',') + 1);
  if (!image || image.length > MAX_IMAGE || !/^[A-Za-z0-9+/]+=*$/.test(image)) throw new Refuse('Poza nu a ajuns întreagă.', 'bad_request');
  const row = await rowOf(userId);
  if (!row) throw new Refuse('Contul nu are o cheie Claude. Adaug-o în Setări.', 'no_key');
  return { fields: await readLabel(await unseal(userId, row.sealed), row.model, image) };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Folosește POST.' }, 405);
  try {
    if (!SUPABASE_URL || !SERVICE_KEY) throw new Error('Lipsesc SUPABASE_URL sau SUPABASE_SERVICE_ROLE_KEY.');
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const userId = await userOf(req);
    if (body.action === 'status') return json(status(await rowOf(userId)));
    if (body.action === 'save') return json(await save(userId, body));
    if (body.action === 'delete') {
      await db(`jc_claude_keys?user_id=eq.${userId}`, { method: 'DELETE' });
      return json({ key: false });
    }
    if (body.action === 'read') return json(await read(userId, body));
    return json({ error: 'Acțiune necunoscută.', code: 'bad_request' }, 400);
  } catch (err) {
    if (err instanceof Refuse) return json({ error: err.message, code: err.code }, err.status);
    // Doar mesajul: obiectul erorii poate purta date din cerere.
    console.error(err instanceof Error ? err.message : String(err));
    return json({ error: 'Serverul a avut o problemă. Încearcă din nou.', code: 'server' }, 500);
  }
});
