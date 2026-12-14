import { getStore } from '@netlify/blobs';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Content-Type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'cache-control': 'no-store'
};

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: JSON_HEADERS });

  const url = new URL(req.url);
  const id = (url.searchParams.get('id') || '').replace(/[^A-Za-z0-9\-_]/g, '');
  if (id.length < 2 || id.length > 64) {
    return new Response('{"ok":false}', { status: 400, headers: JSON_HEADERS });
  }

  const store = getStore({ name: 'signal', consistency: 'strong' });

  // GET : lire offer / answer / ctrl / agent
  if (req.method === 'GET') {
    const get = url.searchParams.get('get') || 'all';
    const db = (await store.get(id, { type: 'json' })) || { offer: null, answer: null, ctrl: null, agent: null, ts: 0 };
    const out = { ok: true, age: Math.floor(Date.now() / 1000) - (db.ts || 0) };
    for (const k of ['offer', 'answer', 'ctrl', 'agent']) {
      if (get === 'all' || get === k) out[k] = db[k] ?? null;
    }
    return new Response(JSON.stringify(out), { headers: JSON_HEADERS });
  }

  // POST : écrire offer / answer / ctrl / agent
  if (req.method === 'POST') {
    let inc = {};
    try { inc = await req.json(); } catch {}
    const db = (await store.get(id, { type: 'json' })) || { offer: null, answer: null, ctrl: null, agent: null, ts: 0 };
    for (const k of ['offer', 'answer', 'ctrl', 'agent']) {
      if (Object.prototype.hasOwnProperty.call(inc, k)) db[k] = inc[k];
    }
    db.ts = Math.floor(Date.now() / 1000);
    await store.setJSON(id, db);
    return new Response('{"ok":true}', { headers: JSON_HEADERS });
  }

  return new Response('{"ok":false}', { status: 405, headers: JSON_HEADERS });
};