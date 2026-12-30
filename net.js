/* Two phones, one match. Everything goes through free public message relays (two at once, in case one is down), scrambled with a key that only exists in the link, so there is no account and no server of ours.
   Two kinds of message: tell() always arrives, once and in order. blip() is for things that are out of date a moment later, like where the players are. */
(function () {
'use strict';
const HUBS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now(), rid = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/* the smallest MQTT client that will do: connect, listen to one topic, publish */
function hub(url, sub, onUp, onMsg) {
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }, pk = (h, body) => { const l = []; let n = body.length; do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; l.push(d); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = h; o.set(l, 1); o.set(body, 1 + l.length); return o; };
  let ws = null, up = false, dead = false, back = 600, beat = 0, timer = 0;
  const lost = () => { up = false; clearInterval(beat); if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch (e) { } ws = null; } if (!dead) { clearTimeout(timer); timer = setTimeout(dial, back); back = Math.min(back * 1.7, 8000); } };
  function dial() {
    if (dead) return; try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return lost(); } ws.binaryType = 'arraybuffer'; const w = ws, give = setTimeout(() => { if (!up && ws === w) lost(); }, 9000);
    ws.onopen = () => ws && ws.send(pk(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('b27' + rid(9).replace(/[-_]/g, 'x'))])); ws.onclose = ws.onerror = () => { clearTimeout(give); lost(); };
    ws.onmessage = e => { const b = new Uint8Array(e.data); let i = 0; while (i < b.length) { const k = b[i] >> 4; let n = 0, m = 1, d; i++; do { d = b[i++]; n += (d & 127) * m; m *= 128; } while (d & 128); const q = b.subarray(i, i + n); i += n;
      if (k === 2) { if (q[1]) return lost(); ws.send(pk(0x82, [0, 1, ...str(sub), 0])); beat = setInterval(() => { try { ws.send(new Uint8Array([0xC0, 0])); } catch (x) { } }, 25000); } else if (k === 9) { up = true; back = 600; clearTimeout(give); onUp(); } else if (k === 3) { const t = (q[0] << 8 | q[1]) + 2; onMsg(q.slice(t)); } } };
  }
  dial(); return { get up() { return up; }, send(topic, data) { if (!up || !ws || ws.readyState !== 1 || ws.bufferedAmount > 60000) return false; const t = str(topic), o = new Uint8Array(t.length + data.length); o.set(t); o.set(data, t.length); try { ws.send(pk(0x30, o)); } catch (e) { return false; } return true; }, close() { dead = true; clearTimeout(timer); lost(); }, kick() { if (!up) { back = 600; clearTimeout(timer); if (!ws) dial(); } } };
}
/* code: what's in the link. host: true for whoever made it. on: { up(peer), down(), msg(m), blip(m), state() } */
function open(code, host, on, hubs) {
  const me = rid(6); let key = null, base = '', L = [], peer = null, heard = 0, was = false, sentAt = 0, shut = false, rtt = 0; let outN = 0, box = [], inN = 0, hold = {}, blipO = 0, blipI = 0;
  const ready = (async () => { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); base = 'bafa27/' + [...(await h(code + '/room')).slice(0, 12)].map(v => v.toString(16).padStart(2, '0')).join(''); key = await crypto.subtle.importKey('raw', (await h(code + '/key')).slice(0, 16), 'AES-GCM', false, ['encrypt', 'decrypt']); if (shut) return; L = (hubs || HUBS).map((u, i) => { const l = { i, last: 0, h: null }; l.h = hub(u, base + (host ? '/g' : '/h'), () => { on.state && on.state(); hi(); }, d => got(d, l)); return l; }); })();
  /* encryption is async, so a queue keeps messages in the order they were written */
  let line = Promise.resolve(); const put = (m, all) => { sentAt = now(); line = line.then(async () => { if (shut || !key) return; m.f = me; if (m.to || peer) m.o = m.to || peer; m.k = inN; m.z = Math.round(now()); if (m.r == null && lastZ) { m.y = lastZ; m.w = Math.round(now() - lastAt); } const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(m)))), d = new Uint8Array(12 + c.length); d.set(iv); d.set(c, 12); const top = base + (host ? '/h' : '/g'), t = now(), live = L.filter(l => l.h.up && t - l.last < 4000); (all || !live.length ? L : [live[0]]).forEach(l => l.h.send(top, d)); }).catch(() => { }); };
  let lastZ = 0, lastAt = 0; const hi = () => put({ t: 'hi' }, true);
  async function got(d, l) {
    let m; try { m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12)))); } catch (e) { return; } if (shut || !m || !m.f || m.f === me) return; const t = now();
    if (m.f !== peer) { /* somebody new. The first to turn up gets the seat. After that, only if the seat has gone cold */ if (peer && t - heard < 5000) { if (host && m.t === 'hi') put({ t: 'full', to: m.f }, true); return; } if (m.t === 'full' && m.o !== me) return; peer = m.f; outN = 0; box = []; inN = 0; hold = {}; blipI = 0; was = false; if (m.t !== 'full') { hi(); } }
    if (m.o && m.o !== me) return; heard = l.last = t; if (m.t === 'full') { on.full && on.full(); return; } if (m.y) { const r = m.z ? t - m.y - (m.w || 0) : 0; if (r > 0 && r < 4000) rtt = rtt ? rtt * .8 + r * .2 : r; } if (m.z > lastZ || !lastZ || Math.abs(m.z - lastZ) > 1e5) { lastZ = m.z; lastAt = t; }
    if (!was) { was = true; on.up && on.up(); } box = box.filter(b => b.n > m.k);
    if (m.t === 'm') { if (m.n > inN) hold[m.n] = m.d; let any = false; while (hold[inN + 1] !== undefined) { const x = hold[++inN]; delete hold[inN]; any = true; on.msg(x); } if (any || m.n <= inN) put({ t: 'k' }); } else if (m.t === 'b') { if (m.n > blipI) { blipI = m.n; on.blip(m.d); } }
  }
  const tick = setInterval(() => { if (shut) return; const t = now(); for (const b of box) if (t - b.t > 700) { b.t = t; put({ t: 'm', n: b.n, d: b.d }, true); } if (t - sentAt > 1300) put({ t: peer ? 'k' : 'hi' }, true); if (was && t - heard > 5000) { was = false; on.down && on.down(); } L.forEach(l => l.h && l.h.kick && !l.h.up && t % 5000 < 260 && l.h.kick()); }, 250);
  return { me, tell(d) { const n = ++outN; box.push({ n, d, t: now() }); put({ t: 'm', n, d }, true); }, blip(d) { if (peer) put({ t: 'b', n: ++blipO, d }); }, get here() { return was; }, get relays() { return L.filter(l => l.h && l.h.up).length; }, get rtt() { return rtt; }, get quiet() { return was ? now() - heard : 1e9; }, get owed() { return box.length; }, close() { shut = true; clearInterval(tick); setTimeout(() => L.forEach(l => l.h && l.h.close()), 400); }, ready };
}
window.Net = { open, code: () => rid(9), rid };
})();
;(self.BVF=self.BVF||{})["net.js"]="6b93c842db";
