// Server de probă: imită endpointurile Supabase (GoTrue + PostgREST) folosite de aplicație.
// "RLS": fiecare cerere REST vede și scrie doar rândurile cu user_id = sub din token.
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = 54321;
const users = new Map(); // email -> {id,email,password,created_at}
const tokens = new Map(); // access_token -> userId
const refresh = new Map(); // refresh_token -> userId
const tables = { coffees: new Map(), grinders: new Map(), methods: new Map(), brews: new Map() }; // key user:id -> row
const SERVICE = 'service-test';
// Tabele simple (alarms.sql): cheia primară și cine are voie.
const plain = {
  push_subscriptions: { pk: ['user_id', 'endpoint'], rows: [], user: true },
  jc_push_sent: { pk: ['user_id', 'task'], rows: [], user: false },
  jc_push_keys: { pk: ['id'], rows: [], user: false },
  jc_claude_keys: { pk: ['user_id'], rows: [], user: false },
};
const FN_PORT = Number(process.env.FN_PORT ?? 8000);
const LABEL_PORT = Number(process.env.LABEL_PORT ?? 8001);
const log = [];
let lastTs = 0;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function issue(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp, iat: exp - 3600, session_id: randomUUID() })}.sig`;
  const rt = randomUUID();
  tokens.set(access, user.id);
  refresh.set(rt, user.id);
  return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: rt, user: publicUser(user) };
}
const publicUser = (u) => ({
  id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at, confirmed_at: u.created_at,
  created_at: u.created_at, updated_at: u.created_at, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
  identities: [{ id: u.id, user_id: u.id, provider: 'email', identity_data: { sub: u.id, email: u.email } }], is_anonymous: false,
});
const byId = (id) => [...users.values()].find((u) => u.id === id);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
}
const authErr = (res, status, error_code, msg, extra = {}) => send(res, status, { code: status, error_code, msg, ...extra });

function readBody(req) {
  return new Promise((r) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => r(d ? JSON.parse(d) : {}));
  });
}
function caller(req) {
  const t = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (t === SERVICE || (!t && req.headers.apikey === SERVICE)) return '__service';
  return tokens.get(t) ?? null;
}
function match(row, params) {
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    const [op, ...rest] = v.split('.');
    const val = rest.join('.');
    const x = row[k];
    if (op === 'eq' && String(x) !== val) return false;
    if (op === 'is' && String(x) !== val) return false;
    if (op === 'in' && !val.replace(/^\(|\)$/g, '').split(',').includes(String(x))) return false;
    if (k === 'updated_at' && (op === 'gte' || op === 'gt')) {
      const a = Date.parse(x), bb = Date.parse(val);
      if (op === 'gte' ? a < bb : a <= bb) return false;
    }
  }
  return true;
}
const nextTs = () => {
  lastTs = Math.max(Date.now(), lastTs + 1);
  return new Date(lastTs).toISOString().replace('Z', '+00:00');
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, x-supabase-api-version');
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  log.push(`${req.method} ${p}${url.search}`);

  // ----- control pentru test -----
  if (p === '/__state') {
    const out = {};
    for (const [t, m] of Object.entries(tables)) out[t] = [...m.values()];
    return send(res, 200, { users: [...users.values()].map((u) => ({ id: u.id, email: u.email })), tables: out, log: log.slice(-400) });
  }
  if (p === '/__plain') return send(res, 200, Object.fromEntries(Object.entries(plain).map(([k, t]) => [k, t.rows])));
  if (p === '/__reset_sent') { plain.jc_push_sent.rows = []; return send(res, 200, {}); }
  if (p === '/__recovery') {
    const u = users.get(url.searchParams.get('email'));
    return u ? send(res, 200, issue(u)) : send(res, 404, {});
  }

  // ----- auth -----
  if (p === '/auth/v1/signup' && req.method === 'POST') {
    const { email, password } = await readBody(req);
    if (users.has(email)) return authErr(res, 422, 'user_already_exists', 'User already registered');
    if (!password || password.length < 8) return authErr(res, 422, 'weak_password', 'Password should be at least 8 characters.', { weak_password: { reasons: ['length'] } });
    const u = { id: randomUUID(), email, password, created_at: new Date().toISOString() };
    users.set(email, u);
    return send(res, 200, issue(u));
  }
  if (p === '/auth/v1/token' && req.method === 'POST') {
    const body = await readBody(req);
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') {
      const u = users.get(body.email);
      if (!u || u.password !== body.password) return authErr(res, 400, 'invalid_credentials', 'Invalid login credentials');
      return send(res, 200, issue(u));
    }
    if (grant === 'refresh_token') {
      const id = refresh.get(body.refresh_token);
      if (!id) return authErr(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token');
      refresh.delete(body.refresh_token);
      return send(res, 200, issue(byId(id)));
    }
  }
  if (p === '/auth/v1/user') {
    const id = caller(req);
    if (!id) return authErr(res, 401, 'bad_jwt', 'invalid JWT');
    const u = byId(id);
    if (req.method === 'PUT') {
      const body = await readBody(req);
      if (body.password) {
        if (body.password === u.password) return authErr(res, 422, 'same_password', 'New password should be different from the old password.');
        u.password = body.password;
      }
    }
    return send(res, 200, publicUser(u));
  }
  if (p === '/auth/v1/logout') {
    const t = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    tokens.delete(t);
    return send(res, 204);
  }
  if (p === '/auth/v1/recover') return send(res, 200, {});

  // ----- funcțiile (rulează în Deno: remind pe FN_PORT, label pe LABEL_PORT) -----
  if (p === '/functions/v1/remind' || p === '/functions/v1/label') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const port = p.endsWith('/label') ? LABEL_PORT : FN_PORT;
    try {
      const r = await fetch(`http://localhost:${port}/`, { method: req.method, headers: { 'content-type': 'application/json', authorization: req.headers.authorization ?? '' }, body: Buffer.concat(chunks) });
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      return res.end(await r.text());
    } catch (e) {
      return send(res, 502, { error: 'function down' });
    }
  }

  // ----- REST: tabele simple -----
  const mp = p.match(/^\/rest\/v1\/(\w+)$/);
  if (mp && plain[mp[1]]) {
    const t = plain[mp[1]];
    const who = caller(req);
    const service = who === '__service';
    if (!who || (!service && !t.user)) return send(res, 401, { code: '42501', message: `permission denied for table ${mp[1]}` });
    const visible = (r) => service || r.user_id === who;
    if (req.method === 'GET') {
      const rows = t.rows.filter((r) => visible(r) && match(r, url.searchParams));
      const sel = (url.searchParams.get('select') ?? '*').split(',');
      return send(res, 200, rows.map((r) => (sel[0] === '*' ? r : Object.fromEntries(sel.map((c) => [c, r[c]])))));
    }
    if (req.method === 'DELETE') {
      const before = t.rows.length;
      t.rows = t.rows.filter((r) => !(visible(r) && match(r, url.searchParams)));
      log.push(`deleted ${before - t.rows.length} from ${mp[1]}`);
      return send(res, 204);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const prefer = req.headers.prefer ?? '';
      for (const r0 of Array.isArray(body) ? body : [body]) {
        const r = { ...r0 };
        if (t.user && !service) {
          r.user_id ??= who;
          if (r.user_id !== who) return send(res, 403, { code: '42501', message: `new row violates row-level security policy for table "${mp[1]}"` });
        }
        const i = t.rows.findIndex((x) => t.pk.every((k) => String(x[k]) === String(r[k])));
        if (i >= 0) {
          if (/ignore-duplicates/.test(prefer)) continue;
          if (!/merge-duplicates/.test(prefer)) return send(res, 409, { code: '23505', message: 'duplicate key' });
          t.rows[i] = { ...t.rows[i], ...r };
        } else t.rows.push(r);
      }
      return send(res, 201, undefined);
    }
  }

  // ----- REST -----
  const m = p.match(/^\/rest\/v1\/(\w+)$/);
  if (m && tables[m[1]]) {
    const table = tables[m[1]];
    const uid = caller(req);
    if (!uid) return send(res, 401, { code: '42501', message: `permission denied for table ${m[1]}` });
    if (req.method === 'GET' || req.method === 'HEAD') {
      let rows = [...table.values()].filter((r) => uid === '__service' || r.user_id === uid); // RLS
      rows = rows.filter((r) => match(r, url.searchParams));
      rows.sort((a, b) => Date.parse(a.updated_at) - Date.parse(b.updated_at));
      const limit = Number(url.searchParams.get('limit') ?? 1e9);
      const page = rows.slice(0, limit);
      const sel = (url.searchParams.get('select') ?? '*').split(',');
      const out = page.map((r) => (sel[0] === '*' ? r : Object.fromEntries(sel.map((c) => [c, r[c]]))));
      const range = `0-${Math.max(page.length - 1, 0)}/${rows.length}`;
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Range': page.length ? range : `*/${rows.length}` });
        return res.end();
      }
      return send(res, 200, out, { 'Content-Range': range });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const list = Array.isArray(body) ? body : [body];
      for (const r of list) {
        if ((r.user_id ?? uid) !== uid) return send(res, 403, { code: '42501', message: `new row violates row-level security policy for table "${m[1]}"` });
      }
      for (const r of list) {
        const key = `${uid}:${r.id}`;
        table.set(key, { user_id: uid, id: r.id, data: r.data ?? {}, deleted: !!r.deleted, updated_at: nextTs() });
      }
      return send(res, 201, undefined);
    }
  }
  send(res, 404, { message: 'not found ' + p });
});
server.listen(PORT, () => console.log('fake supabase on', PORT));
