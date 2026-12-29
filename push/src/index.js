/* FLAG27 notifications. Runs on a free Cloudflare account.
   The game asks this to buzz a mate's phone when somebody challenges them, asks to be friends, or says yes to that.
   It never takes the game's word for it: it checks who is asking, then looks in the game's own database, as them, to see that the challenge or request is really there.
   What it keeps (in KV): its own signing key; for each player who turned notifications on, the addresses of up to five of their phones; and for a minute to a week, that one player has buzzed another, so nobody can pester. */
const enc = new TextEncoder(), HOUR = 3600, DAY = 86400;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...l) => { const o = new Uint8Array(l.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return o; };
class Bad extends Error { constructor(code, m) { super(m); this.code = code; } }

/* ---------- who is asking: a Firebase sign-in token, checked against Google's published keys ---------- */
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'; let keys = null, keysAt = 0, keysTill = 0;
async function googleKey(kid) {
  if (!keys || Date.now() > keysTill || !keys[kid]) {
    if (keys && Date.now() < keysTill && Date.now() - keysAt < 6e4) throw new Bad(401, 'unknown key'); // asked moments ago: don't keep asking
    const r = await fetch(KEYS); if (!r.ok) throw new Bad(503, 'keys'); const age = Math.min(5 * HOUR, +(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [])[1] || HOUR);
    keys = Object.fromEntries((await r.json()).keys.map(k => [k.kid, k])); keysAt = Date.now(); keysTill = keysAt + age * 1e3;
  }
  if (!keys[kid]) throw new Bad(401, 'unknown key'); const { kty, n, e } = keys[kid];
  return crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}
async function whoIs(env, req) {
  const tok = (/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(req.headers.get('authorization') || '') || [])[1]; if (!tok || tok.length > 4096) throw new Bad(401, 'sign in');
  let h, p; const [a, b, c] = tok.split('.'); try { h = JSON.parse(new TextDecoder().decode(un64(a))); p = JSON.parse(new TextDecoder().decode(un64(b))); } catch (e) { throw new Bad(401, 'token'); }
  const now = Date.now() / 1e3; if (h.alg !== 'RS256' || !h.kid || p.aud !== env.PROJECT || p.iss !== 'https://securetoken.google.com/' + env.PROJECT || !isId(p.sub) || !(p.exp > now) || !(p.iat < now + 300)) throw new Bad(401, 'token');
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await googleKey(h.kid), un64(c), enc.encode(a + '.' + b))) throw new Bad(401, 'token');
  return { id: p.sub, tok };
}
const isId = s => typeof s === 'string' && /^[A-Za-z0-9]{1,64}$/.test(s);
/* the game's database, read as the player who is asking, so its own rules still apply */
async function look(env, me, path) { const r = await fetch(`${env.DB_URL}/${path}.json?auth=${me.tok}`); if (r.status === 401 || r.status === 403) return null; if (!r.ok) throw new Bad(503, 'database'); return r.json(); }

/* ---------- this sender's own key, made the first time it is needed ---------- */
let mine = null;
async function vapid(env) {
  if (mine) return mine; let k = await env.KV.get('key', 'json');
  if (!k) { const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); k = { pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey) }; await env.KV.put('key', JSON.stringify(k)); }
  const { kty, crv, x, y, d } = k.jwk; return mine = { pub: k.pub, key: await crypto.subtle.importKey('jwk', { kty, crv, x, y, d, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
}

/* ---------- one message to one phone (RFC 8291 and 8292). Only that phone can read it ---------- */
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
async function seal(sub, text) {
  const ua = un64(sub.p), auth = un64(sub.a), me = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const both = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(auth, both, cat(enc.encode('WebPush: info\0'), ua, pub), 32), salt = crypto.getRandomValues(new Uint8Array(16)), cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, body);
}
async function send(env, sub, msg, o) {
  const v = await vapid(env), head = b64(enc.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(enc.encode(JSON.stringify({ aud: new URL(sub.e).origin, exp: Math.floor(Date.now() / 1e3) + 12 * HOUR, sub: env.CONTACT })));
  const jwt = head + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(head)));
  const r = await fetch(sub.e, { method: 'POST', redirect: 'manual', headers: { authorization: `vapid t=${jwt}, k=${v.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(o.ttl), urgency: o.urgent ? 'high' : 'normal', topic: o.topic }, body: await seal(sub, JSON.stringify(msg)) });
  if (!r.ok) console.log('push', new URL(sub.e).host, r.status, (await r.text()).slice(0, 200)); return r.status;
}

/* ---------- phones ---------- */
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/;
function clean(s) { // only the real push services, so this can't be pointed at anything else
  try { const u = new URL(s.endpoint), p = un64(s.keys.p256dh), a = un64(s.keys.auth); if (s.endpoint.length < 1200 && p.length === 65 && p[0] === 4 && a.length === 16 && !u.username && u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname)) return { e: u.href, p: b64(p), a: b64(a) }; } catch (e) { } throw new Bad(400, 'address');
}
const phones = async (env, id) => await env.KV.get('s:' + id, 'json') || [], keep = (env, id, l) => l.length ? env.KV.put('s:' + id, JSON.stringify(l)) : env.KV.delete('s:' + id);

/* ---------- what it says. Each one is looked up before anything is sent ---------- */
const SAY = {
  inv: { async real(env, me, to) { const q = await look(env, me, `inv/${to}/${me.id}`); return q && !q.r && Date.now() - q.t < 6e5 && q; }, text: (u, q) => [`${u} wants a game`, `${[3, 5, 10].includes(q.l) ? q.l : 3} minute halves. They’re waiting for you now.`], ttl: 600, urgent: true, gap: 60 },
  ask: { real: async (env, me, to) => await look(env, me, `reqs/${to}/${me.id}`), text: u => [`${u} wants to be friends`, 'Say yes and you can challenge each other in one tap.'], ttl: 3 * DAY, gap: DAY },
  yes: { real: async (env, me, to) => await look(env, me, `friends/${me.id}/${to}`), text: u => [`${u} is now your friend`, 'Fancy a game?'], ttl: 3 * DAY, gap: 7 * DAY }
};
async function ping(env, me, to, k) {
  const s = Object.hasOwn(SAY, k) && SAY[k]; if (!s || !isId(to) || to === me.id) throw new Bad(400, 'what'); const l = await phones(env, to); if (!l.length) return { n: 0 };
  const real = await s.real(env, me, to); if (!real) throw new Bad(403, 'not there'); const pub = await look(env, me, 'pub/' + me.id), u = pub && String(pub.u); if (!u || !/^\w{3,12}$/.test(u)) throw new Bad(403, 'no name');
  const once = `d:${k}:${me.id}:${to}`; if (await env.KV.get(once)) return { n: l.length, again: true }; await env.KV.put(once, '1', { expirationTtl: s.gap });
  /* topic: a newer one of the same thing from the same person replaces an old one that hasn't arrived */
  const [t, b] = s.text(u, real), codes = await Promise.all(l.map(x => send(env, x, { k, t, b, id: me.id, u }, { ttl: s.ttl, urgent: s.urgent, topic: (k + '-' + me.id).slice(0, 32) }).catch(e => { console.log('push', e.message); return 0; })));
  const gone = l.filter((x, i) => codes[i] === 404 || codes[i] === 410); if (gone.length) await keep(env, to, l.filter(x => !gone.includes(x)));
  return { n: codes.filter(c => c >= 200 && c < 300).length, codes };
}

export default {
  async fetch(req, env) {
    const at = new URL(req.url).pathname, from = req.headers.get('origin'), cors = { 'access-control-allow-origin': env.SITE, vary: 'origin' }, out = (o, status = 200, h) => new Response(o === null ? null : JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors, ...h } });
    if (req.method === 'OPTIONS') return out(null, 204, { 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'authorization,content-type', 'access-control-max-age': '86400' });
    try {
      if (at === '/' && req.method === 'GET') return new Response('FLAG27 notifications are running.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      if (at === '/key' && req.method === 'GET') return out({ key: (await vapid(env)).pub });
      if (req.method !== 'POST' || !['/sub', '/unsub', '/ping'].includes(at)) throw new Bad(404, 'nothing here'); if (from && from !== env.SITE) throw new Bad(403, 'not from here');
      const me = await whoIs(env, req), raw = await req.text(); if (raw.length > 4000) throw new Bad(413, 'too long'); let q; try { q = JSON.parse(raw); } catch (e) { throw new Bad(400, 'json'); } if (!q || typeof q !== 'object') throw new Bad(400, 'json');
      if (at === '/ping') return out(await ping(env, me, q.to, q.k));
      const l = await phones(env, me.id);
      if (at === '/unsub') { const rest = q.all ? [] : l.filter(x => x.e !== q.endpoint); if (rest.length !== l.length) await keep(env, me.id, rest); return out({ n: rest.length }); }
      const s = clean(q), old = l.find(x => x.e === s.e); if (!old || old.p !== s.p || old.a !== s.a) await keep(env, me.id, l.filter(x => x.e !== s.e).concat(s).slice(-5)); return out({ key: (await vapid(env)).pub });
    } catch (e) { if (!(e instanceof Bad)) console.log('error', e && e.stack); return out({ error: e instanceof Bad ? e.message : 'something went wrong' }, e instanceof Bad ? e.code : 500); }
  }
};
