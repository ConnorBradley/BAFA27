/* Bodies that have been hit. Fifteen points held together by rods, thrown about by gravity, the floor and the fence, and then read back onto the player's skeleton.
   Only for show: the engine has already decided what happens and where he ends up. Units are yards, up is +y, upfield is -z. */
(function () {
'use strict';
const T = window.THREE; if (!T) return;
const G = 10.7, H = 1 / 120, V = (x, y, z) => new T.Vector3(x, y, z), cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
/* the points, and how far each is from the floor when it's lying on it */
const PEL = 0, CH = 1, HD = 2, SL = 3, SR = 4, EL = 5, ER = 6, WL = 7, WR = 8, HL = 9, HR = 10, KL = 11, KR = 12, FL = 13, FR = 14, N = 15;
const RAD = [.13, .13, .12, .1, .1, .06, .06, .05, .05, .11, .11, .075, .075, .07, .07], MASS = [1, 1, 1.6, 1, 1, 2.2, 2.2, 3, 3, 1, 1, 1.7, 1.7, 2.2, 2.2]; /* mass here is how easily it's moved: hands and feet more than hips */
const BONE = ['hips', null, null, 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];
const ALL = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
const ROD = [[PEL, CH], [HL, HR], [SL, SR], [PEL, HL], [PEL, HR], [CH, SL], [CH, SR], [HL, SL], [HR, SR], [HL, SR], [HR, SL], [CH, HD], [SL, HD], [SR, HD], [SL, EL], [EL, WL], [SR, ER], [ER, WR], [HL, KL], [KL, FL], [HR, KR], [KR, FR]];
/* joints that only go so far: two points that can't come nearer than this share of how far apart they start out */
const FAR = [[HL, FL, .42], [HR, FR, .42], [CH, KL, .5], [CH, KR, .5], [PEL, HD, .9], [KL, KR, .2, 1], [FL, FR, .16, 1], [SL, WL, .3], [SR, WR, .3], [EL, PEL, .3, 1], [ER, PEL, .3, 1], [WL, HD, .17, 1], [WR, HD, .17, 1]];
const a = V(), b = V(), c = V(), X = V(), Y = V(), Z = V(), m = new T.Matrix4(), m2 = new T.Matrix4(), q = new T.Quaternion(), qG = new T.Quaternion(), qH = new T.Quaternion(), qC = new T.Quaternion(), qS = new T.Quaternion(), qL = new T.Quaternion(), qT = new T.Quaternion();

/* man: one of the players. vel: how fast he leaves, up included. spin: turns about an axis, in radians a second. opt: wall (half the width of the court), hold (who he has hold of), floor(point, speed) and fence(point, speed) are told about knocks */
function make(man, vel, spin, opt) {
  const B = man.bone, sc = man.g.scale.x || 1, p = [], o = []; man.g.updateMatrixWorld(true);
  for (let i = 0; i < N; i++) { const v = V(); if (BONE[i]) B[BONE[i]].getWorldPosition(v); else if (i === CH) { B.armL.getWorldPosition(v); v.add(B.armR.getWorldPosition(a)).multiplyScalar(.5); } else { B.head.getWorldPosition(v); v.y += .0; } p.push(v); }
  /* the middle of the head, not the top of the neck */ { B.head.getWorldQuaternion(q); p[HD].add(a.set(0, .13 * sc, -.02).applyQuaternion(q)); }
  const L = { hw: p[WL].distanceTo(p[EL]) }, rods = ROD.map(([i, j]) => [i, j, p[i].distanceTo(p[j])]);
  /* how far the two ends of each limb can be apart when it's straight */
  const full = (i, j, k) => p[i].distanceTo(p[j]) + p[j].distanceTo(p[k]), far = FAR.map(([i, j, s, abs]) => [i, j, abs ? s * sc : s * (i === HL ? full(HL, KL, FL) : i === HR ? full(HR, KR, FR) : i === SL ? full(SL, EL, WL) : i === SR ? full(SR, ER, WR) : i === CH ? 1 * sc : p[i].distanceTo(p[j]))]);
  const cm = V(); for (const v of p) cm.add(v); cm.multiplyScalar(1 / N);
  for (let i = 0; i < N; i++) { const v = V().copy(p[i]).sub(cm), w = V().crossVectors(spin, v).add(vel), lag = i >= EL && i <= WR || i >= KL ? .82 : 1; w.x *= lag; w.z *= lag; w.x += (Math.random() - .5) * .8; w.z += (Math.random() - .5) * .8; w.y += (Math.random() - .5) * .5; o.push(V().copy(p[i]).addScaledVector(w, -H)); }
  const r = { man, p, o, rods, far, L, t: 0, acc: 0, w: 1, up: 0, rest: 0, air: 0, wall: opt && opt.wall || 0, hold: null, to: null, opt: opt || {}, hitF: 0, hitW: 0, sc, start: null };
  r.start = ALL.map(n => B[n].quaternion.clone()); r.bl = 0; return r;
}
const pull = (p, i, j, len, k, wi, wj) => { a.copy(p[j]).sub(p[i]); const d = a.length() || 1e-5, f = (d - len) / d * k / (wi + wj); p[i].addScaledVector(a, f * wi); p[j].addScaledVector(a, -f * wj); };
function step(r) {
  const { p, o } = r, W = r.wall; r.t += H; let low = 9, mv = 0;
  for (let i = 0; i < N; i++) { b.copy(p[i]).sub(o[i]); const dr = p[i].y < RAD[i] * 1.6 ? .985 : .9992; o[i].copy(p[i]); p[i].addScaledVector(b, dr); p[i].y -= G * H * H; }
  /* carried along with the spot the engine says he's at */
  if (r.to) { const k = r.air > .12 ? .004 : .012; const dx = (r.to[0] - p[PEL].x) * k, dz = (r.to[1] - p[PEL].z) * k; for (let i = 0; i < N; i++) { p[i].x += dx; p[i].z += dz; o[i].x += dx * .6; o[i].z += dz * .6; } }
  /* his hands locked round somebody */
  if (r.hold && r.hold.t > 0) { const h = r.hold, q = h.r.p; h.t -= H; for (const [i, j] of [[WL, HL], [WR, HR]]) { a.copy(q[j]).sub(p[i]); const f = .1; p[i].addScaledVector(a, f); q[j].addScaledVector(a, -f * .25); } a.copy(q[PEL]).sub(p[HD]); const d = a.length(); if (d > .42) { p[HD].addScaledVector(a, .05); p[CH].addScaledVector(a, .06); q[PEL].addScaledVector(a, -.02); } else if (d < .26) { p[HD].addScaledVector(a, -.08 * (.26 - d) / .26); } }
  /* which way his front is, so knees and elbows only bend the way they should */
  X.copy(p[HR]).sub(p[HL]).normalize(); Y.copy(p[CH]).sub(p[PEL]).normalize(); Z.crossVectors(X, Y); /* +Z is his back */
  for (let n = 0; n < 7; n++) {
    for (const [i, j, l] of r.rods) pull(p, i, j, l, 1, MASS[i], MASS[j]);
    for (const [i, j, l] of r.far) { const d = p[i].distanceTo(p[j]); if (d < l) pull(p, i, j, l, .7, MASS[i], MASS[j]); }
    for (const [h, k, f] of [[HL, KL, FL], [HR, KR, FR]]) { c.copy(p[h]).add(p[f]).multiplyScalar(.5).sub(p[k]); const d = c.dot(Z); if (d < .012) { const e = (.012 - d) * .5; p[k].addScaledVector(Z, -e); p[f].addScaledVector(Z, e * .5); p[h].addScaledVector(Z, e * .3); } }
    for (const [s, e, w] of [[SL, EL, WL], [SR, ER, WR]]) { c.copy(p[s]).add(p[w]).multiplyScalar(.5).sub(p[e]); const d = c.dot(Z); if (d > -.01) { const f = (d + .01) * .4; p[e].addScaledVector(Z, f); p[w].addScaledVector(Z, -f * .5); } }
    for (let i = 0; i < N; i++) { const R = RAD[i] * r.sc; if (p[i].y < R) { const vy = (p[i].y - o[i].y) / H; if (n === 0 && vy < -2.4 && r.opt.floor && r.t - r.hitF > .07) { r.hitF = r.t; r.opt.floor(p[i], -vy, i); } p[i].y = R; if (n === 0) { const b2 = vy < -1.5 ? -vy * .22 * H : 0; o[i].y = R - b2; o[i].x += (p[i].x - o[i].x) * .16; o[i].z += (p[i].z - o[i].z) * .16; } else if (o[i].y > R) o[i].y = R; }
      if (W && Math.abs(p[i].x) > W - R) { const s = Math.sign(p[i].x), v = (p[i].x - o[i].x) / H * s; if (v > 2.5 && r.opt.fence && r.t - r.hitW > .12) { r.hitW = r.t; r.opt.fence(p[i], v); } p[i].x = s * (W - R); if (v > 0) { o[i].x = p[i].x + s * v * .38 * H; } } }
  }
  for (let i = 0; i < N; i++) { b.copy(p[i]).sub(o[i]); const v = b.length() / H; if (v > 26) { o[i].copy(p[i]).addScaledVector(b, -26 / v); } low = Math.min(low, p[i].y - RAD[i]); mv = Math.max(mv, v); }
  r.air = low; r.rest = mv < 1.1 && low < .05 ? r.rest + H : 0;
}
/* dt seconds of falling */
function tick(r, dt) { r.acc += Math.min(dt, .06); let n = 0; while (r.acc >= H && n++ < 10) { step(r); r.acc -= H; } r.bl = Math.min(1, r.bl + dt / .1); }
const basis = (out, x, y) => { /* x is roughly his right, y is exact */ Y.copy(y).normalize(); X.copy(x).addScaledVector(Y, -x.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(Y, -Y.x); X.normalize(); Z.crossVectors(X, Y); m.makeBasis(X, Y, Z); return out.setFromRotationMatrix(m); };
const sv = new WeakMap();
/* put the bones back how the ordinary animation left them, before it carries on */
function restore(man) { const s = sv.get(man); if (!s || !s.on) return; s.on = false; ALL.forEach((n, i) => man.bone[n].quaternion.copy(s.q[i])); man.bone.hips.position.copy(s.h); }
/* lay the fallen body over whatever pose he's in. w: 1 all of it, 0 none, in between while he gets up */
function apply(r, w) {
  const man = r.man, B = man.bone, p = r.p; let s = sv.get(man); if (!s) sv.set(man, s = { q: ALL.map(() => new T.Quaternion()), h: V(), on: false }); if (!s.on) { ALL.forEach((n, i) => s.q[i].copy(B[n].quaternion)); s.h.copy(B.hips.position); s.on = true; } if (w <= 0) return;
  man.g.updateMatrixWorld(true); man.g.getWorldQuaternion(qG).conjugate(); const inv = m2.copy(man.g.matrixWorld).invert(); const put = (n, wq, par, k) => { const loc = q.copy(par).conjugate().multiply(wq), bn = B[n], i = ALL.indexOf(n), f = r.bl < 1 && w >= 1 ? r.bl : w; if (r.bl < 1 && w >= 1) bn.quaternion.copy(r.start[i]).slerp(loc, f); else bn.quaternion.slerp(loc, f); };
  const right = V().copy(p[HR]).sub(p[HL]), up = V().copy(p[CH]).sub(p[PEL]); basis(qH, right, up); a.copy(p[PEL]).applyMatrix4(inv); B.hips.position.lerp(a, w);
  const G0 = qG.clone().conjugate(); /* world turn of the whole player */ put('hips', qH, G0);
  const sr = V().copy(p[SR]).sub(p[SL]); basis(qC, sr, up); qS.copy(qH).slerp(qC, .5); put('spine', qS, qH); put('chest', qC, qS); up.copy(p[HD]).sub(p[CH]); basis(qT, sr, up); qT.slerp(qC, .25); put('head', qT, qC);
  for (const [n, h, k, f] of [['L', HL, KL, FL], ['R', HR, KR, FR]]) { a.copy(p[k]).sub(p[h]).normalize(); b.copy(p[f]).sub(p[k]).normalize(); c.crossVectors(b, a).addScaledVector(right, .35 / (right.length() || 1)); const hinge = V().copy(c); basis(qL, hinge, V().copy(a).negate()); put('leg' + n, qL, qH); const qK = qT; basis(qK, hinge, V().copy(b).negate()); put('shin' + n, qK, qL); const i = ALL.indexOf('foot' + n); B['foot' + n].quaternion.slerp(q.setFromAxisAngle(X.set(1, 0, 0), -.5), w); }
  for (const [n, s1, e, h, sg] of [['L', SL, EL, WL, -1], ['R', SR, ER, WR, 1]]) { /* the arms hang out at an angle in the rest pose, so turn that direction onto this one, with the elbow hinge lined up */
    a.copy(p[e]).sub(p[s1]).normalize(); b.copy(p[h]).sub(p[e]).normalize(); const kn = Math.acos(cl(a.dot(b), -1, 1)); c.copy(b).addScaledVector(a, -b.dot(a)); if (c.lengthSq() < .004) c.copy(V(0, 0, -1).applyQuaternion(qC)).addScaledVector(a, -a.dot(V(0, 0, -1).applyQuaternion(qC))); c.normalize(); X.crossVectors(a, c); m.makeBasis(a, c, X); Y.set(sg * .5, -.866, 0); Z.set(0, 0, -1); const E3 = V().crossVectors(Y, Z), M2 = new T.Matrix4().makeBasis(Y, Z, E3).transpose(); m.multiply(M2); qL.setFromRotationMatrix(m); put('arm' + n, qL, qC);
    const ax = V().crossVectors(Y, Z).normalize(); q.setFromAxisAngle(ax, kn); const i = ALL.indexOf('fore' + n), bn = B['fore' + n]; if (r.bl < 1 && w >= 1) bn.quaternion.copy(r.start[i]).slerp(q, r.bl); else bn.quaternion.slerp(q, w); }
}
const flat = r => { /* +1 on his back, -1 on his front */ Z.crossVectors(X.copy(r.p[HR]).sub(r.p[HL]), Y.copy(r.p[CH]).sub(r.p[PEL])).normalize(); return Z.y < 0 ? 1 : -1; };
window.Ragdoll = { make, tick, apply, restore, flat, PEL, CH, HD };
})();
;(self.BVF=self.BVF||{})["ragdoll.js"]="743787f783";
