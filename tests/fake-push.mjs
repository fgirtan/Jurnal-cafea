// Serviciu de notificări de probă: primește Web Push, verifică semnătura VAPID și decriptează cu http_ece
// (o implementare independentă de cea din funcția remind).
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ece = require('http_ece');
const PORT = 54400;
const subs = new Map(); // id -> {ecdh, auth}
const received = [];
const b64u = (b) => Buffer.from(b).toString('base64url');

async function verifyVapid(header, origin) {
  const m = /^vapid t=([^,]+),\s*k=(.+)$/.exec(header ?? '');
  if (!m) return 'bad header';
  const [h, c, sig] = m[1].split('.');
  const key = await crypto.webcrypto.subtle.importKey('raw', Buffer.from(m[2], 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(sig, 'base64url'), Buffer.from(`${h}.${c}`));
  if (!ok) return 'bad signature';
  const head = JSON.parse(Buffer.from(h, 'base64url'));
  const claims = JSON.parse(Buffer.from(c, 'base64url'));
  if (head.alg !== 'ES256') return 'bad alg';
  if (claims.aud !== origin) return `bad aud ${claims.aud}`;
  const left = claims.exp - Date.now() / 1000;
  if (!(left > 0 && left <= 24 * 3600)) return 'bad exp';
  if (!/^(mailto:|https:)/.test(claims.sub)) return 'bad sub';
  return { key: m[2], claims };
}

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const out = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(obj === undefined ? '' : JSON.stringify(obj)); };

  if (url.pathname === '/__sub') {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const auth = crypto.randomBytes(16);
    const id = crypto.randomUUID();
    subs.set(id, { ecdh, auth });
    return out(200, { endpoint: `http://localhost:${PORT}/push/${id}`, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } });
  }
  if (url.pathname === '/__received') return out(200, received);
  if (url.pathname === '/__clear') { received.length = 0; return out(200, {}); }

  const m = url.pathname.match(/^\/push\/(.+)$/);
  if (m && req.method === 'POST') {
    const sub = subs.get(m[1]);
    if (!sub) return out(410, { error: 'gone' });
    const vapid = await verifyVapid(req.headers.authorization, `http://localhost:${PORT}`);
    if (typeof vapid === 'string') { received.push({ id: m[1], error: vapid }); return out(403, { error: vapid }); }
    if (req.headers['content-encoding'] !== 'aes128gcm') return out(400, { error: 'encoding' });
    if (!req.headers.ttl) return out(400, { error: 'ttl' });
    try {
      const plain = ece.decrypt(body, { version: 'aes128gcm', privateKey: sub.ecdh, authSecret: sub.auth });
      received.push({ id: m[1], endpoint: `http://localhost:${PORT}/push/${m[1]}`, vapidKey: vapid.key, sub: vapid.claims.sub, urgency: req.headers.urgency, message: JSON.parse(plain.toString()) });
      return out(201);
    } catch (e) {
      received.push({ id: m[1], error: 'decrypt: ' + e.message });
      return out(400, { error: e.message });
    }
  }
  out(404, {});
}).listen(PORT, () => console.log('fake push on', PORT));
