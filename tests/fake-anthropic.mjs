// Anthropic de probă pentru funcția label: verifică cheia ca API-ul adevărat și răspunde cu o etichetă citită.
// GET /__requests = ce a primit (fără cheile complete), POST /__reply = ce întoarce la următoarea citire.
import http from 'node:http';

const PORT = Number(process.env.ANTHROPIC_PORT ?? 54500);
export const GOOD = 'sk-ant-test-good-0000000000wxyz';
const NO_HAIKU = 'sk-ant-test-nohaiku-00000000abcd';
const requests = [];
let reply = null;

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'request-id': `req_${requests.length}` });
  res.end(JSON.stringify(body));
};
const fail = (res, status, type, message) => send(res, status, { type: 'error', error: { type, message } });

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let raw = '';
    for await (const c of req) raw += c;
    if (url.pathname === '/__requests') return send(res, 200, requests);
    if (url.pathname === '/__reply') {
      reply = JSON.parse(raw);
      return send(res, 200, {});
    }

    // SDK-ul trimite cheia ca „Authorization: Bearer”; API-ul primește și x-api-key.
    const key = req.headers['x-api-key'] ?? (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const body = raw ? JSON.parse(raw) : {};
    requests.push({
      method: req.method,
      path: url.pathname,
      key: key.slice(-4),
      beta: req.headers['anthropic-beta'] ?? '',
      model: body.model ?? url.pathname.split('/').pop(),
      fallbacks: body.fallbacks,
      format: body.output_config?.format?.type,
      effort: body.output_config?.effort,
      image: body.messages?.[0]?.content?.find?.((b) => b.type === 'image')?.source?.data?.length ?? 0,
      system: body.system ? body.system.slice(0, 40) : undefined,
    });
    if (key !== GOOD && key !== NO_HAIKU) return fail(res, 401, 'authentication_error', 'invalid x-api-key');

    const m = url.pathname.match(/^\/v1\/models\/([\w-]+)$/);
    if (req.method === 'GET' && m) {
      if (key === NO_HAIKU && m[1].includes('haiku')) return fail(res, 404, 'not_found_error', `model: ${m[1]}`);
      return send(res, 200, { type: 'model', id: m[1], display_name: m[1], created_at: '2026-01-01T00:00:00Z' });
    }
    if (req.method === 'POST' && url.pathname === '/v1/messages') {
      const fields = reply ?? {
        brand: 'Origo', name: 'Guji Hambela', origin: 'Etiopia', region: 'Guji', producer: '', process: 'Natural',
        varietal: 'Heirloom', roastLevel: 'Light', roastDate: '12.03.2026', altitude: '2100 m', tastingNotes: 'piersică, iasomie', weight: '250 g',
      };
      reply = null;
      return send(res, 200, {
        id: 'msg_test', type: 'message', role: 'assistant', model: body.model,
        content: [{ type: 'text', text: JSON.stringify(fields) }],
        stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 90 },
      });
    }
    return fail(res, 404, 'not_found_error', 'not found');
  })
  .listen(PORT);
