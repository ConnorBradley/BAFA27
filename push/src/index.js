import { DurableObject } from 'cloudflare:workers';
import { BAD, RUDE } from './words.js';
/* FLAG27's little server: notifications, the Around the League chat, feedback, and the real players who have put themselves in the game. Runs on a free Cloudflare account.

   NOTIFICATIONS
   The game asks this to buzz a mate's phone when somebody challenges them, asks to be friends, or says yes to that.
   It never takes the game's word for it: it checks who is asking, then looks in the game's own database, as them, to see that the challenge or request is really there.
   What it keeps (in KV): its own signing key; for each player who turned notifications on, the addresses of up to five of their phones; and for a minute to a week, that one player has buzzed another, so nobody can pester.

   THE CHAT AND FEEDBACK are in the League class near the end, with what they keep. */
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

/* ---------- Around the League: one chat for everybody, and the feedback box ----------
   Anybody can read it. To post you need an account, and what you type goes through say() first.
   What it keeps: messages for 30 days (2,000 at most) with who sent them; reports until somebody has dealt with them; who is banned; feedback until it is deleted; and for a day, a scrambled form of the network address feedback came from, so nobody can flood it. */
const KEEP = 30 * DAY * 1e3, MOST = 2000, SHOW = 60, ROOM = 500, CARD = /^[\p{L}\p{N} .'’&-]{2,32}$/u;
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e' };
const base = w => w.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, ''), plain = w => base(w).replace(/[^a-z0-9]/g, ''), leet = w => { const b = base(w); return b.replace(/[^a-z]/g, '').length <= b.replace(/[^0-9]/g, '').length ? '' : b.replace(/[0134578@$!|+€]/g, c => LEET[c]).replace(/[^a-z]/g, ''); };
/* the ways one word might be spelled: as typed, with numbers read as letters, and with stretched letters shortened */
const forms = w => { const o = new Set(); for (const q of [plain(w), leet(w)]) if (q) for (const z of [q, q.replace(/(.)\1{2,}/g, '$1'), q.replace(/(.)\1{2,}/g, '$1$1'), q.replace(/(.)\1+/g, '$1')]) if (z.length > 1) o.add(z); return [...o]; };
const hit = (set, w) => forms(w).some(f => set.has(fnv(f)));
/* tidies a message, or throws the reason it can't go up */
export function wash(x, max) {
  x = String(x == null ? '' : x).normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\u2800\u3164]/gu, c => /[\n\u200d]/.test(c) ? c : '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim(); if (!x) throw new Bad(400, 'Type something first.'); if ([...x].length > max) throw new Bad(400, `That’s too long. Keep it to ${max} letters.`);
  const T = x.split(' '), J = [], P = []; /* J: single words. P: two or three run together, in case one has been split up, matched exactly so 'an all star' isn't caught */ for (let i = 0; i < T.length; i++) { J.push(T[i]); for (const q of T[i].split(/[^\p{L}\p{N}@$!|+€]+/u)) J.push(q); if (i + 1 < T.length) P.push(T[i] + T[i + 1]); if (i + 2 < T.length) P.push(T[i] + T[i + 1] + T[i + 2]); } for (const m of x.match(/(?:(?<![\p{L}\p{N}])[\p{L}\p{N}@$!][ .,_*-]+){2,}[\p{L}\p{N}@$!](?![\p{L}\p{N}])/gu) || []) J.push(m);
  if (J.some(q => q && hit(BAD, q)) || P.some(q => BAD.has(fnv(plain(q))) || BAD.has(fnv(leet(q))))) throw new Bad(400, 'That can’t go up here. Keep it friendly.');
  return x.replace(/[\p{L}\p{N}@$!*'’]+/gu, w => hit(RUDE, w) || /^s?cunt/.test(plain(w)) && !/^scunthorpe/.test(plain(w)) || leet(w).includes('fuck') ? w[0] + '*'.repeat(Math.max(1, [...w].length - 1)) : w);
}
const LINK = /https?:|www\.|\b[\w-]+\.(com|net|org|co|uk|io|gg|me|ru|xyz|info|ie|link|ly|tv|app|dev|shop|site|online|club|fans|biz)\b/i, MAIL = /[\w.+-]+@[\w-]+\.\w/, TEL = /(?:\+\d{1,3}|(?<!\d)0)[\s().-]{0,2}\d(?:[\s().-]{0,2}\d){7,10}(?!\d)/;
const say = x => { const t = wash(x, 240); if (MAIL.test(t) || TEL.test(t)) throw new Bad(400, 'Keep phone numbers and email addresses out of the chat. Anybody can read it.'); if (LINK.test(t)) throw new Bad(400, 'Links aren’t allowed in the chat.'); return t; };
const n0 = (v, hi) => { v = Math.round(+v); if (!(v >= 0 && v <= hi)) throw new Bad(400, 'score'); return v; }, nm = s => { s = String(s || ''); if (!CARD.test(s) || wash(s, 32) !== s) throw new Bad(400, 'team'); return s; };
/* the three cards the game can post for you: a result, a score to beat, and a live game going spare */
const CARDS = {
  r: d => ({ w: nm(d.w), o: nm(d.o), s: [n0(d.s && d.s[0], 199), n0(d.s && d.s[1], 199)], e: ['season', 'cup', 'live', 'match', 'final'].includes(d.e) ? d.e : 'match' }),
  c: d => { if (!/^[\w-]{20,300}\.\w{1,8}$/.test(d.h)) throw new Bad(400, 'link'); return { h: d.h, s: n0(d.s, 24), w: nm(d.w), o: nm(d.o) }; },
  v: d => { if (!/^[\w-]{20,300}\.\w{1,8}$/.test(d.h)) throw new Bad(400, 'link'); return { h: d.h, w: nm(d.w), l: [3, 5, 10].includes(d.l) ? d.l : 3 }; }
};
const INFAMOUS = new Set([825071621,3104482549,561556729,2749555791,876513827,2151280369,3987239483,2981967932,3552172984,872452564,996717453,2743865285,99091489,1103274142,2076886307,1304039518,3387001059]); // the names of a few people nobody should be playing as
/* somebody's player: only what the game needs, and only if it's fit to be seen */
const named = (x, max) => { x = String(x == null ? '' : x).normalize('NFC').replace(/\s+/g, ' ').trim(); if (!/^[\p{L}][\p{L}\p{M} .'’-]*$/u.test(x) || [...x].length < 2 || [...x].length > max) throw new Bad(400, `Names can have letters, spaces, dots and dashes, up to ${max} of them.`); let y; try { y = wash(x, max); } catch (e) { y = ''; } if (y !== x || x.split(/[ .-]/).some(w => INFAMOUS.has(fnv(plain(w))))) throw new Bad(400, 'That name can’t go in. Try another.'); return x; };
const person = q => { const int = (v, lo, hi) => { v = Math.round(+v); if (!(v >= lo && v <= hi)) throw new Bad(400, 'That didn’t work. Check your number and try again.'); return v; }, side = s => { s = String(s || ''); if (!CARD.test(s) || wash(s, 32) !== s) throw new Bad(400, 'Pick your club.'); return s; }, o = { n: named(q.n, 20), m: int(q.m, 0, 99), c: side(q.c), o: int(q.o || 0, 0, 3), f: int(q.f || 0, 0, 3) }; if (!o.o && !o.f) throw new Bad(400, 'Say where you play.'); if (q.s) o.s = named(q.s, 20); if (q.d) o.d = side(q.d); if (Array.isArray(q.l)) { if (q.l.length !== 16) throw new Bad(400, 'That didn’t work. Try again.'); o.l = q.l.map(v => int(v, 0, 220)); } return o; };
const tag = async id => b64(await crypto.subtle.digest('SHA-256', enc.encode('league:' + id))).slice(0, 12);
export class League extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a).toArray(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.q('CREATE TABLE IF NOT EXISTS m(i INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, id TEXT, p TEXT, u TEXT, c INTEGER, k TEXT, x TEXT, d TEXT, h INTEGER DEFAULT 0)'); this.q('CREATE INDEX IF NOT EXISTS mt ON m(id, t)');
    this.q('CREATE TABLE IF NOT EXISTS r(m INTEGER, id TEXT, t INTEGER, PRIMARY KEY(m, id))'); this.q('CREATE TABLE IF NOT EXISTS b(id TEXT PRIMARY KEY, u TEXT, till INTEGER)'); this.q('CREATE TABLE IF NOT EXISTS f(i INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, id TEXT, u TEXT, x TEXT, w TEXT)'); this.q('CREATE TABLE IF NOT EXISTS a(k TEXT, t INTEGER)'); this.q('CREATE TABLE IF NOT EXISTS s(k TEXT PRIMARY KEY, v TEXT)');
    this.q('CREATE TABLE IF NOT EXISTS c(id TEXT PRIMARY KEY, p TEXT, t INTEGER, u TEXT, j TEXT, h INTEGER DEFAULT 0)'); this.q('CREATE TABLE IF NOT EXISTS cr(p TEXT, id TEXT, t INTEGER, PRIMARY KEY(p, id))');
  }
  get(k) { const r = this.q('SELECT v FROM s WHERE k=?', k)[0]; return r && r.v; }
  put(k, v) { this.q('INSERT INTO s VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v)); }
  out(r) { return { i: r.i, t: r.t, p: r.p, u: r.u, c: r.c, ...(r.k ? { k: r.k, d: JSON.parse(r.d) } : { x: r.x }) }; }
  last(n, before) { return this.q('SELECT * FROM m WHERE h=0 AND i<? AND t>? ORDER BY i DESC LIMIT ?', before || 1e15, Date.now() - KEEP, n).reverse().map(r => this.out(r)); }
  all(o) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) try { w.send(s); } catch (e) { } }
  count() { const n = this.ctx.getWebSockets().filter(w => w.readyState === 1).length; if (n !== this.n) { this.n = n; this.all({ a: 'n', n }); } return n; }
  latest() { const m = this.last(1)[0] || null; return { m, n: this.ctx.getWebSockets().filter(w => w.readyState === 1).length, d: this.q('SELECT COUNT(*) n FROM m WHERE h=0 AND t>?', Date.now() - DAY * 1e3)[0].n }; }

  async fetch(req) {
    const ip = req.headers.get('x-from') || '', two = new WebSocketPair(), all = this.ctx.getWebSockets(); if (all.length >= ROOM || ip && this.ctx.getWebSockets(ip).length >= 12) return new Response('full', { status: 503 });
    this.ctx.acceptWebSocket(two[1], ip ? [ip] : []); two[1].send(JSON.stringify({ a: 'all', l: this.last(SHOW), n: all.length + 1 })); this.count(); return new Response(null, { status: 101, webSocket: two[0] });
  }
  webSocketClose(w) { try { w.close(); } catch (e) { } this.count(); }
  webSocketError() { this.count(); }
  async webSocketMessage(w, raw) {
    let q = null; const no = (e, why) => { try { w.send(JSON.stringify({ a: 'no', q: q && q.q, why: e instanceof Bad ? e.message : 'That didn’t work. Try again.', ...why })); } catch (x) { } if (!(e instanceof Bad)) console.log('league', e && e.stack); };
    try {
      if (typeof raw !== 'string' || raw.length > 6000) return; q = JSON.parse(raw); if (!q || typeof q !== 'object') return; const me = w.deserializeAttachment();
      if (q.a === 'more') return void w.send(JSON.stringify({ a: 'more', l: this.last(SHOW, +q.i || 1) }));
      if (q.a === 'in') {
        const who = await whoIs(this.env, new Request('https://x', { headers: { authorization: 'Bearer ' + q.t } })), [pub, boss] = await Promise.all([look(this.env, who, 'pub/' + who.id), look(this.env, who, 'boss')]); if (!pub || !/^\w{3,12}$/.test(pub.u || '')) throw new Bad(403, 'Pick a name first.');
        const z = { id: who.id, p: await tag(who.id), u: pub.u, c: Number.isInteger(pub.c) ? pub.c : 50, t: +pub.t || 0, b: boss === who.id ? 1 : 0 }; if (z.b) this.put('boss', who.id); w.serializeAttachment(z); return void w.send(JSON.stringify({ a: 'you', p: z.p, u: z.u, b: z.b, till: this.banned(who.id) }));
      }
      if (!me) throw new Bad(401, 'Sign in to post.'); const now = Date.now();
      if (q.a === 'say') return this.post(me, q, w);
      if (q.a === 'club' && Number.isInteger(q.c) && q.c >= 0 && q.c < 400) { me.c = q.c; return w.serializeAttachment(me); }
      const m = this.q('SELECT * FROM m WHERE i=?', +q.i || 0)[0]; if (!m) throw new Bad(404, 'That message has gone.');
      if (q.a === 'del') { if (m.id !== me.id && !me.b) throw new Bad(403, 'Not yours'); this.gone([m.i], 1); return void w.send(JSON.stringify({ a: 'ok', q: q.q })); }
      if (q.a === 'rep') {
        if (m.id === me.id) return; if (this.q('SELECT COUNT(*) n FROM r WHERE id=? AND t>?', me.id, now - DAY * 1e3)[0].n >= 20) throw new Bad(429, 'That’s a lot of reports. Use Send feedback instead.');
        const had = this.q('SELECT COUNT(*) n FROM r WHERE m=?', m.i)[0].n; this.q('INSERT OR IGNORE INTO r VALUES(?,?,?)', m.i, me.id, now); const n = this.q('SELECT COUNT(*) n FROM r WHERE m=?', m.i)[0].n; if (n >= 3 && !m.h && this.get('ok' + m.i) !== '1') { this.q('UPDATE m SET h=2 WHERE i=?', m.i); this.all({ a: 'gone', i: [m.i] }); }
        w.send(JSON.stringify({ a: 'ok', q: q.q })); if (!had) await this.tell('rep', `${m.u} has been reported`, (m.x || 'A posted card').slice(0, 120), m.i); return;
      }
      if (q.a === 'ban' && me.b && m.id !== me.id) { this.ban(m.id, m.u, q.d); const l = this.q('SELECT i FROM m WHERE id=? AND t>?', m.id, now - DAY * 1e3).map(r => r.i); this.gone(l.concat(m.i), 1); return void w.send(JSON.stringify({ a: 'ok', q: q.q })); }
      throw new Bad(400, 'what');
    } catch (e) { no(e); }
  }
  banned(id) { const r = this.q('SELECT till FROM b WHERE id=?', id)[0]; return r && r.till > Date.now() ? r.till : 0; }
  ban(id, u, days) { const till = Date.now() + (days === 1 ? 1 : 3650) * DAY * 1e3; this.q('INSERT INTO b VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET till=excluded.till, u=excluded.u', id, u, till); for (const w of this.ctx.getWebSockets()) { const z = w.deserializeAttachment(); if (z && z.id === id) try { w.send(JSON.stringify({ a: 'ban', till })); } catch (e) { } } }
  gone(l, all) { for (const i of l) { this.q('DELETE FROM m WHERE i=?', i); this.q('DELETE FROM r WHERE m=?', i); } if (all && l.length) this.all({ a: 'gone', i: l }); }
  post(me, q, w) {
    const now = Date.now(), n = ms => this.q('SELECT COUNT(*) n FROM m WHERE id=? AND t>?', me.id, now - ms)[0].n; if (this.banned(me.id)) throw new Bad(403, 'You can’t post here at the moment.');
    if (n(2500) || n(6e4) >= 8) throw new Bad(429, 'Slow down a bit.'); if (n(DAY * 1e3) >= (now - me.t < DAY * 1e3 ? 40 : 150)) throw new Bad(429, 'That’s your lot for today.');
    const k = q.k && Object.hasOwn(CARDS, q.k) ? q.k : '', d = k ? JSON.stringify(CARDS[k](q.d || {})) : '', x = k ? '' : say(q.x), prev = this.q('SELECT x, d FROM m WHERE id=? AND t>? ORDER BY i DESC LIMIT 1', me.id, now - 6e5)[0]; if (prev && prev.x === x && prev.d === d) throw new Bad(400, 'You’ve just posted that.'); if (k && this.q("SELECT COUNT(*) n FROM m WHERE id=? AND k<>'' AND t>?", me.id, now - HOUR * 1e3)[0].n >= 6) throw new Bad(429, 'That’s enough of those for now. Say something instead.');
    if (k === 'v') { const old = this.q("SELECT i FROM m WHERE id=? AND k='v'", me.id).map(r => r.i); this.gone(old, 1); } /* one spare game at a time */
    const r = this.q('INSERT INTO m(t,id,p,u,c,k,x,d) VALUES(?,?,?,?,?,?,?,?) RETURNING *', now, me.id, me.p, me.u, me.c, k, x, d)[0]; this.all({ a: 'new', m: this.out(r) }); w.send(JSON.stringify({ a: 'ok', q: q.q, i: r.i }));
    if (r.i % 25 === 0) { this.q('DELETE FROM m WHERE t<? OR i<=?', now - KEEP, r.i - MOST); this.q('DELETE FROM r WHERE m NOT IN (SELECT i FROM m)'); this.q("DELETE FROM s WHERE k LIKE 'ok%' AND CAST(substr(k,3) AS INTEGER)<=?", r.i - MOST); }
  }
  /* a buzz for whoever runs the game, if they've turned notifications on */
  async tell(k, t, b, n) { const id = this.get('boss'); if (!id) return; const l = await phones(this.env, id); await Promise.all(l.map(s => send(this.env, s, { k, t, b, id: String(n), u: 'x' }, { ttl: 3 * DAY, topic: k + '-' + n }).catch(e => console.log('tell', e.message)))); }

  /* ---------- real players, in the game ----------
     Somebody signed in puts themselves in: a name, a number, a club, where they play and what they look like. Everybody's copy of the game fetches the list.
     What it keeps: that, their account and when, until they take it down. h: 1 taken down by whoever runs the game, 2 hidden after three reports */
  players(v) { const now = this.get('cv') || '0'; if (v === now) return { v: now }; return { v: now, l: this.q('SELECT p, j FROM c WHERE h=0 ORDER BY t DESC LIMIT 1500').map(r => ({ p: r.p, ...JSON.parse(r.j) })) }; }
  moved() { this.put('cv', Date.now().toString(36)); }
  async claim(me, q) {
    const now = Date.now(), one = () => this.q('SELECT * FROM c WHERE id=?', me.id)[0], mine = r => ({ me: r ? { p: r.p, ...JSON.parse(r.j), h: r.h } : null });
    if (q.a === 'me') return mine(one());
    if (q.a === 'drop') { const c = one(); if (c && c.h === 1) this.q("UPDATE c SET j='{\"n\":\"\",\"m\":0,\"c\":\"\"}' WHERE id=?", me.id); else this.unclaim(me.id); return { me: null }; }
    if (q.a === 'rep') { const c = this.q('SELECT * FROM c WHERE p=?', String(q.p))[0]; if (!c || c.id === me.id) return { ok: 1 }; if (this.q('SELECT COUNT(*) n FROM cr WHERE id=? AND t>?', me.id, now - DAY * 1e3)[0].n >= 10) throw new Bad(429, 'That’s a lot of reports. Use Send feedback instead.'); const had = this.q('SELECT COUNT(*) n FROM cr WHERE p=?', c.p)[0].n; this.q('INSERT OR IGNORE INTO cr VALUES(?,?,?)', c.p, me.id, now); if (this.q('SELECT COUNT(*) n FROM cr WHERE p=?', c.p)[0].n >= 3 && !c.h && this.get('okp' + c.p) !== '1') { this.q('UPDATE c SET h=2 WHERE p=?', c.p); this.moved(); } if (!had) { const j = JSON.parse(c.j); await this.tell('cl', 'A player has been reported', `${j.n}, ${j.m}, ${j.c}`, c.p); } return { ok: 1 }; }
    if (q.a !== 'put') throw new Bad(400, 'what'); if (this.banned(me.id)) throw new Bad(403, 'You can’t do that at the moment.'); if (q.ok !== true) throw new Bad(400, 'Tick the box to say it’s you, and that you’re happy to be in.');
    this.q('DELETE FROM a WHERE t<?', now - DAY * 1e3); if (this.q('SELECT COUNT(*) n FROM a WHERE k=?', 'c:' + me.id)[0].n >= 30) throw new Bad(429, 'That’s a lot of changes for one day. Try again tomorrow.');
    const old = one(); if (old && old.h === 1) throw new Bad(403, 'Your player was taken down. If you think that’s wrong, use Send feedback in Options.');
    const j = JSON.stringify(person(q)), z = JSON.parse(j), fl = s => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''); if (this.q('SELECT j FROM c WHERE id<>? AND h<>1', me.id).some(r => { const o = JSON.parse(r.j); return o.c === z.c && o.m === z.m && fl(o.n) === fl(z.n); })) throw new Bad(409, `Somebody’s already in as ${z.n}, number ${z.m}. If that should be you, use Send feedback in Options.`);
    this.q('INSERT INTO a VALUES(?,?)', 'c:' + me.id, now); this.q('INSERT INTO c VALUES(?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET u=excluded.u, j=excluded.j', me.id, await tag('player:' + me.id), now, me.u, j); this.moved(); if (!old) await this.tell('cl', `${z.n} is in the game`, `Number ${z.m}, ${z.c}`, 'new'); return mine(one());
  }
  unclaim(id) { const c = this.q('SELECT p FROM c WHERE id=?', id)[0]; if (!c) return; this.q('DELETE FROM c WHERE id=?', id); this.q('DELETE FROM cr WHERE p=?', c.p); this.moved(); }

  async feedback(who, ip, q) {
    const now = Date.now(), x = String(q.x == null ? '' : q.x).replace(/[\p{Cc}\p{Cf}]/gu, c => /\n/.test(c) ? c : '').trim().slice(0, 1500), w = String(q.w || '').replace(/[^\p{L}\p{N} .,:;/()_-]/gu, '').slice(0, 160); if (x.length < 2) throw new Bad(400, 'Type something first.');
    this.q('DELETE FROM a WHERE t<?', now - DAY * 1e3); if (this.q('SELECT COUNT(*) n FROM a WHERE k=? AND t>?', ip, now - HOUR * 1e3)[0].n >= 6 || this.q('SELECT COUNT(*) n FROM a')[0].n >= 300) throw new Bad(429, 'That’s plenty for now, thanks. Try again later.'); this.q('INSERT INTO a VALUES(?,?)', ip, now);
    const u = who && who.u || '', r = this.q('INSERT INTO f(t,id,u,x,w) VALUES(?,?,?,?,?) RETURNING i', now, who ? who.id : '', u, x, w)[0]; this.q('DELETE FROM f WHERE i<=?', r.i - 1000); await this.tell('fb', u ? `Feedback from ${u}` : 'New feedback', x.slice(0, 140), r.i); return { ok: 1 };
  }
  /* for whoever runs the game */
  async boss(q) {
    if (q.a === 'fdel') this.q('DELETE FROM f WHERE i=?', +q.i || 0); else if (q.a === 'unban') this.q('DELETE FROM b WHERE id IN (SELECT id FROM b WHERE u=?)', String(q.u));
    else if (q.a === 'keep') { this.q('DELETE FROM r WHERE m=?', +q.i || 0); this.q('UPDATE m SET h=0 WHERE i=?', +q.i || 0); this.put('ok' + (+q.i || 0), 1); }
    else if (q.a === 'del') this.gone([+q.i || 0], 1);
    else if (q.a === 'ban') { const m = this.q('SELECT * FROM m WHERE i=?', +q.i || 0)[0]; if (m) { this.ban(m.id, m.u, q.d); this.gone(this.q('SELECT i FROM m WHERE id=? AND t>?', m.id, Date.now() - DAY * 1e3).map(r => r.i).concat(m.i), 1); } }
    else if (q.a === 'pdel') { this.q('UPDATE c SET h=1 WHERE p=?', String(q.p)); this.q('DELETE FROM cr WHERE p=?', String(q.p)); this.moved(); } else if (q.a === 'pok') { this.q('UPDATE c SET h=0 WHERE p=?', String(q.p)); this.q('DELETE FROM cr WHERE p=?', String(q.p)); this.put('okp' + String(q.p).slice(0, 16), 1); this.moved(); }
    if (q.a === 'seen') this.put('seen', Date.now()); const seen = +this.get('seen') || 0;
    return { f: this.q('SELECT * FROM f ORDER BY i DESC LIMIT 100').map(f => ({ i: f.i, t: f.t, u: f.u, x: f.x, w: f.w, n: f.t > seen ? 1 : 0 })), r: this.q('SELECT m.*, COUNT(r.id) n FROM r JOIN m ON m.i=r.m GROUP BY m.i ORDER BY MAX(r.t) DESC LIMIT 50').map(m => ({ ...this.out(m), n: m.n, h: m.h ? 1 : 0 })), c: this.q('SELECT c.*, (SELECT COUNT(*) FROM cr WHERE cr.p=c.p) n FROM c ORDER BY n DESC, t DESC LIMIT 300').map(c => { const j = JSON.parse(c.j); return { p: c.p, t: c.t, u: c.u, n: j.n, m: j.m, c: j.c, d: j.d || '', r: c.n, h: c.h }; }), b: this.q('SELECT u, till FROM b WHERE till>? ORDER BY till DESC LIMIT 100', Date.now()) };
  }
  setBoss(id) { this.put('boss', id); }
  forget(id) { this.unclaim(id); this.q('DELETE FROM cr WHERE id=?', id); this.gone(this.q('SELECT i FROM m WHERE id=?', id).map(r => r.i), 1); this.q('DELETE FROM r WHERE id=?', id); this.q("UPDATE f SET id='', u='' WHERE id=?", id); for (const w of this.ctx.getWebSockets()) { const z = w.deserializeAttachment(); if (z && z.id === id) w.serializeAttachment(null); } }
}
/* a refusal loses its type on the way out of the room, so give it back */
const told = p => p.catch(e => { const m = String(e && e.message || ''); throw /^(Type something|That’s (plenty|too|a lot)|That name|That didn’t work|Names can|Pick (your|a name)|Say where|Tick the|Somebody’s already|Your player|You can’t)/.test(m) ? new Bad(/plenty|a lot/.test(m) ? 429 : 400, m) : e; });
const room = env => env.LEAGUE.get(env.LEAGUE.idFromName('all'));
/* a scrambled network address: enough to tell one from another, not enough to read back */
const from_ = async (env, req) => { const ip = req.headers.get('cf-connecting-ip') || ''; if (!ip) return ''; const v = await vapid(env); return b64(await crypto.subtle.digest('SHA-256', enc.encode(v.pub + ip.split(':').slice(0, 4).join(':') + new Date().toISOString().slice(0, 10)))).slice(0, 16); };

export default {
  async fetch(req, env) {
    const at = new URL(req.url).pathname, from = req.headers.get('origin'), cors = { 'access-control-allow-origin': env.SITE, vary: 'origin' }, out = (o, status = 200, h) => new Response(o === null ? null : JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors, ...h } });
    if (req.method === 'OPTIONS') return out(null, 204, { 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'authorization,content-type', 'access-control-max-age': '86400' });
    try {
      if (at === '/' && req.method === 'GET') return new Response('FLAG27’s server is running.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      if (at === '/key' && req.method === 'GET') return out({ key: (await vapid(env)).pub });
      if (at === '/league' && req.method === 'GET') { if (req.headers.get('upgrade') !== 'websocket') return out(await room(env).latest(), 200, { 'cache-control': 'public, max-age=15' }); if (from !== env.SITE) throw new Bad(403, 'not from here'); const h = new Headers(req.headers); h.set('x-from', await from_(env, req)); return room(env).fetch(new Request(req, { headers: h })); }
      if (at === '/players' && req.method === 'GET') return out(await room(env).players(new URL(req.url).searchParams.get('v') || ''));
      if (req.method !== 'POST' || !['/claim', '/sub', '/unsub', '/ping', '/feedback', '/boss', '/forget'].includes(at)) throw new Bad(404, 'nothing here'); if (from && from !== env.SITE) throw new Bad(403, 'not from here');
      if (at === '/feedback') { const raw = await req.text(); if (raw.length > 8000) throw new Bad(413, 'That’s too long.'); let q; try { q = JSON.parse(raw); } catch (e) { throw new Bad(400, 'json'); } if (!q || typeof q !== 'object') throw new Bad(400, 'json'); let who = null; if (req.headers.get('authorization')) try { who = await whoIs(env, req); const p = await look(env, who, 'pub/' + who.id); who = { id: who.id, u: p && /^\w{3,12}$/.test(p.u || '') ? p.u : '' }; } catch (e) { who = null; } return out(await told(room(env).feedback(who, await from_(env, req), q))); }
      const me = await whoIs(env, req), raw = await req.text(); if (raw.length > 4000) throw new Bad(413, 'too long'); let q; try { q = JSON.parse(raw); } catch (e) { throw new Bad(400, 'json'); } if (!q || typeof q !== 'object') throw new Bad(400, 'json');
      if (at === '/ping') return out(await ping(env, me, q.to, q.k)); if (at === '/claim') { const p = await look(env, me, 'pub/' + me.id); if (!p || !/^\w{3,12}$/.test(p.u || '')) throw new Bad(403, 'Pick a name for your account first.'); return out(await told(room(env).claim({ id: me.id, u: p.u }, q))); } if (at === '/forget') { await room(env).forget(me.id); return out({ ok: 1 }); }
      if (at === '/boss') { if (await look(env, me, 'boss') !== me.id) throw new Bad(403, 'not you'); const R = room(env); await R.setBoss(me.id); return out(await R.boss(q)); }
      const l = await phones(env, me.id);
      if (at === '/unsub') { const rest = q.all ? [] : l.filter(x => x.e !== q.endpoint); if (rest.length !== l.length) await keep(env, me.id, rest); return out({ n: rest.length }); }
      const s = clean(q), old = l.find(x => x.e === s.e); if (!old || old.p !== s.p || old.a !== s.a) await keep(env, me.id, l.filter(x => x.e !== s.e).concat(s).slice(-5)); return out({ key: (await vapid(env)).pub });
    } catch (e) { if (!(e instanceof Bad)) console.log('error', e && e.stack); return out({ error: e instanceof Bad ? e.message : 'something went wrong' }, e instanceof Bad ? e.code : 500); }
  }
};
