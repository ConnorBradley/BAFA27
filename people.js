/* Who is in each side. Real players who have put themselves in come first, then a few regulars, and made-up players fill what's left.
   A club's made-up players are always the same ones: same names, numbers and faces. */
(() => {
'use strict';
const LG = window.League, Q = window.NAMES; if (!LG || !Q) return;
const W = s => s ? s.split(' ') : [], G = Q.g.map(s => { const [a, b, c] = s.split('|'); return [W(a), W(b), W(c)]; }), FN = Object.fromEntries(Object.entries(Q.f).map(([k, v]) => [k, v.map(W)]));
const PLACE = { USA: 'us', CAN: 'us', AUS: 'us', GBR: 'en', IRL: 'ie', ASA: 'ws', MEX: 'es', PAN: 'es', ESP: 'es', BRA: 'pt', POR: 'pt', JPN: 'jp', CHN: 'cn', NGR: 'ng', AUT: 'de', GER: 'de', SUI: 'de', ITA: 'it', FRA: 'fr', BEL: 'nl', NED: 'nl', ISR: 'il', CRO: 'sl', SLO: 'sl', SVK: 'sl', CZE: 'sl', POL: 'sl', GEO: 'ge', DEN: 'nd', SWE: 'nd', NOR: 'nd', FIN: 'fi', HUN: 'hu', UKR: 'uk', TUR: 'tr' };
const TONES = { JPN: 'e', CHN: 'e', NGR: 'd', ASA: 'm', MEX: 'm', PAN: 'a', BRA: 'a', USA: 'a', GBR: 'a', FRA: 'a', CAN: 'a', NED: 'a', BEL: 'a', AUS: 'l', GER: 'l', SUI: 'l' };
const from = t => !t ? 'en' : t.cc ? { ENG: 'en', SCO: 'sc' }[t.cc] || PLACE[t.cc] || 'en' : t.fl ? PLACE[t.fl] || 'en' : t.lg === 1 ? 'ie' : /^(Cardiff|Swansea|Gwent|Rhondda)/.test(t.name) ? 'wa' : /^Cork/.test(t.name) ? 'ie' : t.lat > 55 ? 'sc' : 'en';
/* fourteen faces: ten who play and four on the side. women: 1 all of them, 0 none, 2 a few, which is how club sides are */
function looks(id, fl, women) {
  if (!window.Man || !Man.plain) return []; const g = LG.rng(id * 977 + 31), n = k => g() * k | 0, k = fl ? TONES[fl] || 'w' : 'c', out = []; let last = -1;
  for (let i = 0; i < 14; i++) { const X = women === 2 ? !n(6) : !!women, tone = k === 'a' ? n(9) : k === 'd' ? n(3) : k === 'm' ? 3 + n(4) : k === 'e' ? 5 + n(3) : (k === 'l' || k === 'c') && !n(4) ? n(6) : 5 + n(4), F1 = X ? k === 'e' ? [9, 9, 9, 1, 5] : [1, 5, 1, 5, 9] : tone < 3 ? [0, 3, 6, 8] : k === 'e' ? [4, 4, 4, 7, 2] : [2, 7, 10, 2, 7, 4]; let f; do f = F1[n(F1.length)]; while (f === last && n(3)); last = f; const o = Man.plain(f); o.t = tone; o.h = X ? [8, 9, 10, 8, 9, 10, 2][n(7)] : tone < 3 ? [0, 2, 3, 6, 6, 0][n(6)] : [2, 2, 3, 4, 5, 0, 1][n(7)]; o.c = k === 'e' || tone < 3 ? n(6) ? 0 : 1 : k === 'a' || k === 'm' ? n(4) : n(7); o.b = X ? 0 : k === 'e' ? n(2) : n(5); o.e = tone < 4 || k === 'e' ? n(2) : n(6); o.g = 0; o.w = n(5) ? 0 : X ? 1 : 1 + n(3); o.x = 0; o.bd = [0, 1, 1, 2, 2, 2, 3][n(7)]; o.cm = X ? 160 + n(20) : 172 + n(24); o.sl = n(5) ? 0 : 1 + n(3); o.sc = 1 + n(2); o.lg = n(4) ? 0 : 1; o.bt = n(5); o.gv = n(4) ? 1 : 0; o.X = X; out.push(o); }
  return out;
}
const mix = (a, b) => { let h = 2166136261; for (const v of [a, b, 5]) { h ^= v; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; } return h >>> 0; };
const back = n => { const w = String(n || '').trim().split(/\s+/); return w[w.length - 1].slice(0, 12).toUpperCase(); };
const made = {}, crowd = id => {
  if (made[id]) return made[id]; const t = LG.T[id], k = from(t), g = LG.rng(id * 7919 + 101), pick = (L, n) => { const a = L.slice(), o = []; while (o.length < n) { if (!a.length) a.push(...L); o.push(a.splice(g() * a.length | 0, 1)[0]); } return o; };
  const L = looks(id, t && t.fl, t && (t.fl || t.sex) ? t.sex : 2), at = Q.at[k], [S, M1, F1] = G[at[Math.abs(id) % at.length]], first = M1.length ? [M1, F1] : FN[k === 'ie' ? 'ie' : 'gb'], s = pick(S, 14), m = pick(first[0], 14), f = pick(first[1], 14), nums = new Set(id === 50 ? [7, 52, 11, 4, 80, 21, 3, 9, 33, 88] : []); while (nums.size < 14) nums.add(1 + g() * 98 | 0); const N = [...nums];
  return made[id] = s.map((q, i) => { const l = L[i], w = l ? l.X : t && t.sex === 1, name = (w ? f : m)[i] + ' ' + q; if (l) delete l.X; return { num: N[i], name, tag: back(name), look: l || null }; });
};
/* two of the Crows, who are there until they put themselves in */
const REG = [{ p: '#13', c: 'Manchester Crows', n: 'Luka', m: 13, o: 1, f: 0, l: { f: 2, t: 5, h: 2, c: 0, b: 0, e: 0, g: 0, w: 0, x: 0, cm: 181, bd: 2, sl: 0, sc: 1, lg: 0, bt: 1, gv: 0 } }, { p: '#87', c: 'Manchester Crows', n: 'Shanahan', m: 87, o: 2, f: 0, l: { f: 10, t: 8, h: 2, c: 3, b: 1, e: 4, g: 0, w: 0, x: 0, cm: 188, bd: 3, sl: 0, sc: 1, lg: 0, bt: 0, gv: 1 } }];
/* what a place on the pitch is called, and which of the ten it is. 0 to 4 have the ball, 5 to 9 don't, from left to right */
const OFF = [['', 'Not me'], ['Quarterback', 'Quarterback', [0]], ['Centre', 'Centre', [1]], ['Receiver', 'Receiver', [2, 3, 4]]], DEF = [['', 'Not me'], ['Blitzer', 'Blitzer', [7]], ['Safety', 'Middle or safety', [6, 8]], ['Corner', 'Corner', [5, 9]]];
const P = window.People = { OFF, DEF, back, list: [], ver: 0, me: null, crowd, /* the one person Connor made something for */ gift: q => !!q && /crows/i.test(q.c || '') && (/\bshanahan$/i.test(String(q.n || '').trim()) || +q.m === 87 && /^phil/i.test(String(q.n || '').trim())),
  /* what the server sent. A row is { p id, n name, m number, s how to say it, c club, d country, o and f where they play, l look } */
  take(l) { P.list = (Array.isArray(l) ? l : []).map(P.clean).filter(Boolean); P.ver++; },
  clean(q) { if (!q || typeof q !== 'object') return null; const n = String(q.n || '').replace(/[^\p{L}\p{M} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20), m = Math.round(+q.m), l = window.Man && Man.unpack ? Man.unpack(q.l) : null; if (n.length < 2 || !(m >= 0 && m <= 99)) return null; if (l && l.cp && !P.gift({ n, m, c: q.c })) delete l.cp; /* what they've won and have on */ if (l && q.g > 0) l.bl = q.g & 524287; return { p: String(q.p || '').slice(0, 16), n, m, s: String(q.s || '').slice(0, 20), c: String(q.c || ''), d: String(q.d || ''), o: Math.min(3, Math.max(0, q.o | 0)), f: Math.min(3, Math.max(0, q.f | 0)), l, /* the position and style on their FLAG UT card, if they've said yes to one */ x: (/^(QB|C|WR|BLZ|S|CB)\.([a-z]{2,6})$/.exec(q.x || '') || [''])[0], /* and their season, if it's been looked up: small whole numbers and nothing else */ ...(q.z && typeof q.z === 'object' && q.z.g > 0 ? { z: Object.fromEntries(['t', 'g', 'ptd', 'px', 'run', 'td', 'x1', 'x2', 'int', 'pbu', 'pull', 'sk', 'tfl', 'ca', 'cd'].filter(k => q.z[k] >= 0 && q.z[k] < 1000).map(k => [k, Math.round(q.z[k])])) } : {}) }; },
  /* everybody who has put themselves in for a club or a country, you first */
  of(name) { const me = P.me, l = P.list.filter(q => (q.c === name || q.d === name) && !(me && q.p === me.p)); if (me && (me.c === name || me.d === name)) l.unshift(me); return l; },
  /* the ten who play and whoever is waiting. seed changes from match to match, so when a club has more players than places they take turns. You always play for your own */
  side(id, seed) {
    const all = crowd(id), t = LG.T[id], real = t ? P.of(t.name) : [], key = n => String(n).toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''), regs = t ? REG.filter(q => q.c === t.name && !real.some(r => r.m === q.m || String(r.n).split(/\s+/).some(w => key(w) === key(q.n)))) : [], g = LG.rng(mix(seed | 0, id)), me = P.me && real[0] === P.me ? P.me : null;
    const L = [...real.filter(q => q !== me), ...regs].map(q => [g(), q]).sort((a, b) => a[0] - b[0]).map(q => q[1]); if (me) L.unshift(me); const on = Array(10).fill(null), used = new Set();
    for (const [T, k, a] of [[OFF, 'o', 0], [DEF, 'f', 5]]) { const over = []; for (const q of L) if (q[k]) { const i = T[q[k]][2].find(i => !on[i]); if (i != null) { on[i] = q; used.add(q); } else over.push(q); } for (const q of over) { let i = -1; for (let j = a; j < a + 5; j++) if (!on[j]) { i = j; break; } if (i >= 0) { on[i] = q; used.add(q); } } }
    const nums = new Set([...on, ...L].filter(Boolean).map(q => q.m)), num = n => { while (nums.has(n)) n = (n + 11) % 100 || 1; nums.add(n); return n; }, man = q => ({ num: q.m, name: q.n, tag: back(q.n), say: q.s || '', look: q.l, real: q.p, own: q === me });
    return { on: on.map((q, i) => q ? man(q) : Object.assign({}, all[i], { num: num(all[i].num) })), bench: [...L.filter(q => !used.has(q)).map(man), ...all.slice(10).map(q => Object.assign({}, q, { num: num(q.num) }))].slice(0, 4) };
  } };
})();
;(self.BVF=self.BVF||{})["people.js"]="2ca4e07367";
