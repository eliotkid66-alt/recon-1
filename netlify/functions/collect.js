import { getStore } from '@netlify/blobs';

const H = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Content-Type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'cache-control': 'no-store'
};

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });

  const url = new URL(req.url);
  const id = (url.searchParams.get('id') || '').replace(/[^A-Za-z0-9\-_]/g, '');
  if (id.length < 2 || id.length > 64) return new Response('{"ok":false}', { status: 400, headers: H });

  const meta = getStore({ name: 'meta', consistency: 'strong' });
  const frames = getStore({ name: 'frames' });          // binaires (jpeg)

  // ---------- GET : lecture côté tableau de bord ----------
  if (req.method === 'GET') {
    const read = url.searchParams.get('read');
    if (read === 'meta') {
      const m = (await meta.get(id)) || '{}';
      return new Response(m, { headers: { ...H, 'content-type': 'application/json' } });
    }
    if (read === 'frame') {
      const buf = await frames.get(id + '.jpg', { type: 'arrayBuffer' });
      if (!buf) return new Response(null, { status: 404, headers: H });
      return new Response(buf, { headers: { ...H, 'content-type': 'image/jpeg' } });
    }
    return new Response('{"ok":true}', { headers: { ...H, 'content-type': 'application/json' } });
  }

  // ---------- POST : écriture ----------
  const kind = url.searchParams.get('kind') || '';
  const ctype = req.headers.get('content-type') || '';

  // image de secours : corps binaire brut
  if (kind === 'frame' || ctype.startsWith('image/')) {
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 5 * 1024 * 1024) {
      return new Response('{"ok":false}', { status: 400, headers: H });
    }
    await frames.set(id + '.jpg', buf, { contentType: 'image/jpeg' });
    return new Response('{"ok":true}', { headers: { ...H, 'content-type': 'application/json' } });
  }

  // JSON : meta (appareil/GPS/IP) ou hit
  let inc;
  try { inc = await req.json(); } catch { return new Response('{"ok":false}', { status: 400, headers: H }); }

  inc._server = {
    ip: req.headers.get('x-nf-client-connection-ip') || '',
    t: new Date().toISOString()
  };

  if (kind === 'meta') {
    await meta.setJSON(id, inc);
  } else {
    const hits = getStore({ name: 'hits', consistency: 'strong' });
    await hits.setJSON(`hit-${Date.now()}-${id}`, inc);
  }
  return new Response('{"ok":true}', { headers: { ...H, 'content-type': 'application/json' } });
};