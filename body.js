/* The athletes. One smooth body is sculpted in code (a distance field turned into a mesh), hung on a skeleton,
   and dressed in the shader so kit edges and shirt numbers stay sharp at any distance. Units are yards, facing -z. */
(function () {
'use strict';
const T = window.THREE; if (!T) return;
const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const ell = (x, y, z, cx, cy, cz, a, b, c) => { x -= cx; y -= cy; z -= cz; const p = x / a, q = y / b, r = z / c, k0 = Math.sqrt(p * p + q * q + r * r), u = p / a, v = q / b, w = r / c, k1 = Math.sqrt(u * u + v * v + w * w); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = cl(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), p = x - ax - t * dx, q = y - ay - t * dy, r = z - az - t * dz; return Math.sqrt(p * p + q * q + r * r) - r1 - (r2 - r1) * t; };
/* joints in the rest pose; arms hang 30 degrees out */
const A = [.5, -.866], SH = [.215, 1.585], J = { elbow: [SH[0] + A[0] * .29, SH[1] + A[1] * .29], wrist: [SH[0] + A[0] * .55, SH[1] + A[1] * .55], hip: [.105, 1.0], knee: [.115, .56], ankle: [.12, .11] };
function field(v) { // v: {w: build, hair: 0 short | 1 bun | 2 full}
  const w = v.w, e = J.elbow, r = J.wrist, W = 1 + w * .1, M = 1 + w * .14;
  return (x, y, z) => { // x is mirrored by the caller
    let d = 9;
    if (y > .9 && y < 1.8 && x < .4) { // trunk, with the shirt already on it
      d = ell(x, y, z, 0, 1.03, .012, .172 * W, .14, .132 * W); d = smin(d, ell(x, y, z, 0, 1.2, .0, .158 * W, .17, .116 * W), .09); d = smin(d, ell(x, y, z, 0, 1.42, .004, .2 * W, .2, .136 * M), .1);
      d = smin(d, cap(x, y, z, 0, 1.582, .014, .165, 1.568, .012, .082, .076 * M), .08); d = smin(d, cap(x, y, z, .02, 1.69, .024, .16, 1.59, .016, .045, .06), .05); d = smin(d, ell(x, y, z, .088, 1.475, -.078, .095 * W, .07, .058 * M), .05); d = smin(d, ell(x, y, z, .1, 1.5, .08, .09, .1, .05), .06);
      d = Math.min(d, Math.max(Math.abs(y - 1.022) - .02, ell(x, y, z, 0, 1.03, .012, .19 * W, .3, .15 * W))); // belt
    }
    if (y > 1.55 && y < 1.75) d = smin(d, cap(x, y, z, 0, 1.6, .016, 0, 1.68, .008, .062 * M, .054), .05);
    if (y < 1.14) { // legs and shorts
      let l = cap(x, y, z, .105, .98, .0, .115, .56, -.006, .1 * M, .062); l = smin(l, ell(x, y, z, .118, .78, -.03, .07 * M, .16, .07 * M), .05); l = smin(l, cap(x, y, z, .115, .56, -.006, .12, .13, .018, .06, .036), .035); l = smin(l, ell(x, y, z, .122, .41, .034, .05 * M, .115, .054), .035); l = smin(l, ell(x, y, z, .115, .565, -.03, .042, .045, .036), .03);
      let f = cap(x, y, z, .12, .052, .062, .13, .042, -.135, .05, .046); f = smin(f, ell(x, y, z, .12, .1, .03, .05, .075, .062), .04); f = Math.max(f, .004 - y); l = smin(l, f, .03);
      let s = cap(x, y, z, .1, .98, .004, .128, .66, .0, .118 * W, .124 * M); s = smin(s, ell(x, y, z, .075, .985, .07, .1, .1, .078), .06); s = Math.max(s, .665 - y + z * .06, y - 1.06); s = Math.max(s, Math.min(.016 + (.9 - y) * .11 - x, .9 - y)); /* two legs to the shorts, not one skirt */      d = smin(d, smin(l, s, .004), .03);
    }
    if (x > .1 && y > .85) { // arm, hand and sleeve
      let a = smin(ell(x, y, z, SH[0] + .006, SH[1] - .012, .004, .08 * M, .085, .08 * M), cap(x, y, z, SH[0], SH[1], .004, e[0], e[1], .006, .064 * M, .047), .04); a = smin(a, cap(x, y, z, SH[0] + .07, SH[1] - .121, -.02, SH[0] + .11, SH[1] - .19, -.018, .042 * M, .036), .03); a = smin(a, cap(x, y, z, e[0], e[1], .006, r[0], r[1], -.006, .047, .029), .03); a = smin(a, cap(x, y, z, e[0] + .02, e[1] - .035, .006, e[0] + .06, e[1] - .104, 0, .047 * M, .038), .03);
      let h = ell(x, y, z, r[0] + .032, r[1] - .056, -.008, .027, .052, .04); h = smin(h, cap(x, y, z, r[0] + .05, r[1] - .087, -.02, r[0] + .054, r[1] - .125, -.034, .025, .019), .02); h = smin(h, cap(x, y, z, r[0] + .052, r[1] - .088, .006, r[0] + .062, r[1] - .132, -.006, .024, .018), .02); h = smin(h, cap(x, y, z, r[0] + .01, r[1] - .035, -.034, r[0] + .018, r[1] - .075, -.058, .015, .012), .02); a = smin(a, h, .02);
      const q = (x - SH[0]) * A[0] + (y - SH[1]) * A[1]; let s = cap(x, y, z, SH[0] - .01, SH[1] - .002, .006, SH[0] + A[0] * .2, SH[1] + A[1] * .2, .004, .085 * M, .078 * M); s = Math.max(s, q - .18); a = smin(a, s, .004);
      d = smin(d, a, .035);
    }
    return d;
  };
}
/* the head has its own space, then sits a little lower and larger on the neck. v: hair 0 cropped | 1 bun | 2 full | 3 swept, jaw, nose */
const HS = 1.06, HY = 1.715, HC = 1.76, hairline = (x, z) => { const b = ss(-.072, .028, z); return (1.955 - x * x * 1.6) * (1 - b) + (1.848 - ss(.05, .1, z) * .012) * b; };
function headField(v) { const j = v.jaw || 0, n = v.nose || 0, st = v.hair;
  return (x, py, pz) => { x /= HS; const y = HC + (py - HY) / HS, z = pz / HS;
    let d = ell(x, y, z, 0, 1.932, .012, .081, .096, .099); d = smin(d, ell(x, y, z, 0, 1.878, -.03, .067, .088, .071), .035); // skull, face
    d = smin(d, cap(x, y, z, .05 + j * .006, 1.858, .004, .02 + j * .006, 1.806, -.074, .021, .017), .024); d = smin(d, ell(x, y, z, 0, 1.803, -.082, .021 + j * .006, .015, .017), .016); // jaw, chin
    d = smin(d, ell(x, y, z, .046, 1.873, -.064, .021, .015, .02), .02); d = smin(d, cap(x, y, z, 0, 1.912, -.093, .043, 1.91, -.074, .0125, .011), .014); // cheekbone, brow
    const so = Math.hypot(x - .0315, y - 1.892, z + .112) - .0185; d = -smin(-d, so, .012); d = Math.min(d, Math.hypot(x - .031, y - 1.8915, z + .0835) - .0128); // socket, eye
    d = smin(d, cap(x, y, z, 0, 1.902, -.094, 0, 1.867, -.119 - n * .006, .0078, .0118 + n * .002), .012); d = smin(d, ell(x, y, z, .0115, 1.8635, -.107, .0082, .0066, .0095), .006); // nose
    d = smin(d, ell(x, y, z, 0, 1.8385, -.0955, .021, .006, .0088), .009); d = smin(d, ell(x, y, z, 0, 1.8285, -.0938, .018, .0066, .0088), .009); // lips
    const e = ell(x, y - z * .1, z, .0845, 1.887, .012, .0085, .0265, .0165); d = smin(d, e, .008); d = Math.max(d, -(Math.hypot(x - .096, y - 1.888, z - .008) - .0095)); // ear
    d = smin(d, cap(x, y, z, 0, 1.6, .02, 0, 1.815, .02, .06, .049), .024); d = smin(d, cap(x, y, z, .014, 1.63, -.03, .056, 1.835, .03, .014, .017), .03); // neck
    const hl = hairline(x, z); let hr;
    if (st === 2) { const w = Math.sin(x * 95) * Math.sin(y * 88 + 1) * Math.sin(z * 92) * .0035; hr = ell(x, y, z, 0, 1.952, .022, .116, .112, .124) + w; hr = Math.max(hr, (hl - .006 - y) * .8); }
    else if (st === 3) { hr = ell(x, y, z, 0, 1.944, .012, .09, .108, .108); hr = smin(hr, ell(x, y, z, .012, 2.022, -.036, .062, .028, .066), .03); hr = Math.max(hr, (hl - y) * .85) + Math.sin((x + z * .6) * 150) * .0012; }
    else { hr = Math.max(ell(x, y, z, 0, 1.932, .013, .0855, .1015, .1045), (hl - y) * .85); if (st === 1) { hr = Math.max(ell(x, y, z, 0, 1.934, .014, .089, .105, .109), (hl - y) * .85); hr = smin(hr, ell(x, y, z, 0, 1.99, .118, .044, .042, .038), .016); } }
    return smin(d, hr, .0035) * HS; }; }
/* where each vertex hangs on the skeleton */
const BN = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
function weigh(x, y, z) {
  const w = new Array(16).fill(0), ax = Math.abs(x), s = x < 0 ? 0 : 1, arm = y > .85 ? ss(.185, .275, ax - Math.max(0, 1.25 - y) * .35) : 0, q = (ax - SH[0]) * A[0] + (y - SH[1]) * A[1];
  const a = 4 + s * 3, f = ss(.24, .34, q), h = ss(.53, .59, q); w[a] += arm * (1 - f); w[a + 1] += arm * f * (1 - h); w[a + 2] += arm * f * h;
  const t = 1 - arm, leg = 1 - ss(.86, 1.03, y); if (leg > 0) { const r = ss(-.035, .035, x), k = 1 - ss(.5, .62, y), o = 1 - ss(.07, .15, y + (z < -.05 ? -.05 : 0)); for (const [b, m] of [[10, 1 - r], [13, r]]) { w[b] += t * leg * m * (1 - k); w[b + 1] += t * leg * m * k * (1 - o); w[b + 2] += t * leg * m * k * o; } }
  const u = t * (1 - leg), p = ss(1.03, 1.2, y), c = ss(1.24, 1.44, y), n = ss(1.65, 1.735, y); w[0] += u * (1 - p); w[1] += u * p * (1 - c); w[2] += u * c * (1 - n); w[3] += u * n;
  const o = w.map((v, i) => [v, i]).sort((m, n) => n[0] - m[0]).slice(0, 4), sum = o.reduce((m, n) => m + n[0], 0) || 1; return [o.map(v => v[1]), o.map(v => v[0] / sum)];
}
function net(f, h, N, y0, ny, z0, nz, e, out) { // surface nets over a box, mirrored in x, with true normals and shading in the folds
  const nx = N * 2 + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), base = out.P.length / 3;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= N; i++) { const d = f(i * h, y0 + j * h, z0 + k * h); D[id(N + i, j, k)] = d; D[id(N - i, j, k)] = d; }
  const map = new Int32Array(nx * ny * nz).fill(-1), P = [], ix = out.ix;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const g = []; let m = 0; for (let c = 0; c < 8; c++) { const d = D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; g.push(d); if (d < 0) m |= 1 << c; } if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) { if (c & b) continue; const a = g[c], e2 = g[c | b]; if (a < 0 === e2 < 0) continue; const t = a / (a - e2); x += (c & 1) + (b === 1 ? t : 0); y += (c >> 1 & 1) + (b === 2 ? t : 0); z += (c >> 2) + (b === 4 ? t : 0); n++; }
    map[id(i, j, k)] = base + P.length / 3; P.push((i - N + x / n) * h, y0 + (j + y / n) * h, z0 + (k + z / n) * h);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const d = D[id(i, j, k)] < 0; if (d !== D[id(i + 1, j, k)] < 0) quad(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], d); if (d !== D[id(i, j + 1, k)] < 0) quad(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], d); if (d !== D[id(i, j, k + 1)] < 0) quad(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], d); }
  const n = P.length / 3, F = (x, y, z) => f(Math.abs(x), y, z);
  for (let i = 0; i < n; i++) { let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a, b, c; for (let r = 0; r < 2; r++) { a = F(x + e, y, z) - F(x - e, y, z); b = F(x, y + e, z) - F(x, y - e, z); c = F(x, y, z + e) - F(x, y, z - e); const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; if (!r) { const d = cl(F(x, y, z), -h * .5, h * .5); x -= a * d; y -= b * d; z -= c * d; } }
    out.P.push(x, y, z); out.N.push(a, b, c); out.O.push(y > 1.7 ? cl(.62 + .38 * (F(x + a * .035, y + b * .035, z + c * .035) / .035 * .5 + F(x + a * .11, y + b * .11, z + c * .11) / .11 * .5), .5, 1) : cl(.35 + .65 * (F(x + a * .035, y + b * .035, z + c * .035) / .035 * .5 + F(x + a * .11, y + b * .11, z + c * .11) / .11 * .5), .3, 1)); const q = weigh(x, y, z); out.SI.push(...q[0]); out.SW.push(...q[1]); }
}
function sculpt(v, h) { const out = { P: [], N: [], O: [], SI: [], SW: [], ix: [] }; net(field(v), h, Math.ceil(.64 / h), -.03, Math.ceil(1.82 / h), -.24, Math.ceil(.48 / h), .006, out); const q = h > .03 ? .0145 : .0112; net(headField(v), q, Math.ceil(.135 / q), 1.6, Math.ceil(.46 / q), -.155, Math.ceil(.335 / q), .0022, out);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(out.N, 3)); g.setAttribute('ao', new T.Float32BufferAttribute(out.O, 1)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(out.SI, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(out.SW, 4)); g.setIndex(out.ix); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.4); return g;
}
const GL_FN = `
uniform vec3 uShirt,uShorts,uTrim,uSkin,uHair,uSock,uBoot,uBelt;uniform float uRef,uGlove,uBand,uYoke,uSide,uBeard,uHk;uniform vec3 uEye;uniform vec3 uYokeA,uYokeB;uniform sampler2D uNum;varying vec3 vB;varying float vAo;
float hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ed(float a,float v){float w=fwidth(v)*.75+1e-5;return smoothstep(a-w,a+w,v);}
vec4 dress(vec3 p,out float ro,out float cloth){
 float ax=abs(p.x);float arm=p.y>.85?smoothstep(.185,.275,ax-max(0.,1.25-p.y)*.35):0.;float q=(ax-.215)*.5-(p.y-1.585)*.866;
 vec3 c;ro=.82;cloth=1.;
 vec3 sk=uSkin*(.94+.1*vn(p*26.));sk=mix(sk,sk*vec3(1.05,.93,.9),.5*vn(p*9.));vec3 shirt=uShirt;
 float side=ed(.158,ax)*(1.-ed(1.5,p.y))*(1.-arm);shirt=mix(shirt,uTrim,side*.9*step(uRef,.5)*uSide);
 if(uYoke>.5&&p.y>.9){float m=max(smoothstep(.3,.5,arm),ed(0.,ax-.1-(1.635-p.y)*.62)*ed(1.36,p.y));float u=p.y*1.15+ax*.75+sin(ax*46.+p.z*9.)*.006,v=ax*1.1-p.y*.5+p.z*.35;float barb=abs(fract(u*27.)-.5);float cut=abs(fract(v*13.+floor(u*27.)*.37)-.5);float ln=max(1.-ed(.17,barb),(1.-ed(.05,cut))*.85);vec3 y=mix(uYokeA,uYokeB,ln);shirt=mix(shirt,y,m);}
 if(uRef>.5)shirt=mix(vec3(.9),vec3(.02),step(.5,fract((arm>.4?q*9.:p.x*9.)+.25)));
 bool isArm=arm>.35&&p.y>.85;
 vec3 h=vec3(p.x/1.06,1.76+(p.y-1.715)/1.06,p.z/1.06);float hx=abs(h.x);
 if(h.y>1.772&&ax<.2){ // head
  c=sk;ro=.58;cloth=.15;
  c=mix(c,c*vec3(1.12,.86,.82),.35*(1.-smoothstep(.0,.03,length(vec2(hx-.044,h.y-1.862))))*step(h.z,-.03));c=mix(c,c*vec3(1.1,.84,.8),.4*(1.-smoothstep(.006,.02,length(h.xy-vec2(0.,1.866))))*step(h.z,-.1));
  float bk=smoothstep(-.072,.028,h.z);float line=mix(1.955-hx*hx*1.6,1.848-smoothstep(.05,.1,h.z)*.012,bk)+(vn(vec3(h.x,0.,h.z)*140.)-.5)*.006;
  float ear=step(.0775,hx)*step(-.008,h.z)*step(h.z,.034)*step(h.y,1.916)*step(1.858,h.y);
  float hr=ed(line,h.y)*(1.-ear*step(uHk,1.5));float fade=uHk<.5?mix(1.,smoothstep(line,line+.045,h.y)*.55+.45,bk):1.;vec3 str=uHk>1.5&&uHk<2.5?h*vec3(120.):vec3(h.x*150.,h.y*26.,h.z*46.);
  c=mix(c,uHair*(.5+.95*vn(str)),hr*fade);ro=mix(ro,.8,hr);
  if(h.z<.02&&uBeard>.01){float jl=1.86+smoothstep(-.07,.0,h.z)*.03-smoothstep(.03,.0,hx)*.017;float bd=1.-smoothstep(jl-.024,jl+.006,h.y+(vn(h*120.)-.5)*.008);float mst=(1.-smoothstep(.55,1.15,length(vec2(h.x,h.y-1.8505-h.x*h.x*-6.)/vec2(.028,.0062))))*.85*step(h.z,-.08);bd=max(bd,mst)*(1.-(1.-smoothstep(.7,1.25,length(vec2(h.x,h.y-1.8335)/vec2(.021,.0105))))*step(h.z,-.08))*(1.-smoothstep(1.80,1.775,h.y));c=mix(c,uHair*(.7+.7*vn(h*170.)),bd*uBeard*(.5+.5*vn(h*230.)));}
  float bn=uBand*ed(1.9615,h.y)*(1.-ed(1.989,h.y));c=mix(c,uTrim*.92,bn);
  if(h.z<-.06){vec2 e=vec2(hx-.0312,h.y-1.8915);float lid=length(e/vec2(.0132,.0062));float w=1.-ed(1.,lid);c=mix(c,c*.55,(1.-smoothstep(1.,1.45,lid))*.8);c=mix(c,vec3(.78,.76,.74),w);float ir=length(e-vec2(0.,.0004));c=mix(c,uEye,w*(1.-ed(.0062,ir)));c=mix(c,vec3(.008),w*(1.-ed(.0031,ir)));c=mix(c,vec3(1.6),w*(1.-ed(.0012,length(vec2(h.x-sign(h.x)*.0312-.0022,e.y-.0026)))));c=mix(c,vec3(.015),w*ed(.0036,e.y+e.x*e.x*22.)*.9);ro=mix(ro,.12,w);
   float bx=hx-.0325;float by=h.y-(1.9085+bx*.2-bx*bx*9.);float br=(1.-ed(.0205,abs(bx)))*(1.-ed(mix(.0042,.0022,smoothstep(-.01,.02,bx)),abs(by)));c=mix(c,uHair*.75,br*(.72+.28*vn(h*210.)));
   vec2 m=vec2(h.x,h.y-1.8335);float lip=1.-ed(1.,length(m/vec2(.0212,.0108-abs(m.x)*.12)));c=mix(c,sk*vec3(1.12,.8,.78),lip*.7);float ml=1.-ed(1.,length(vec2(m.x,m.y+m.x*m.x*5.)/vec2(.0205,.0013)));c=mix(c,sk*.34,ml*.8);float no=1.-ed(1.,length(vec2(hx-.0082,h.y-1.8605)/vec2(.0042,.0024)));c=mix(c,sk*.22,no*step(h.z,-.1)*.75);}
 }else if(isArm){
  float sl=.188;float s=1.-ed(sl,q);float cuff=ed(sl-.022,q)*s;c=mix(sk,mix(shirt,uTrim,cuff*step(uRef,.5)),s);cloth=s;ro=mix(.55,.82,s);
  float wb=ed(.505,q)*(1.-ed(.545,q));c=mix(c,uTrim,wb*step(p.x,0.));float gl=ed(.55,q)*uGlove;c=mix(c,mix(uShirt*.35,uTrim,ed(.6,q)),gl);
 }else if(p.y>1.043){
  float nk=length(vec2(p.x,p.z-.008));float col=1.625+(p.z<0.?-.028*smoothstep(.07,.0,ax):.012);float n=ed(col,p.y)*(1.-ed(.098,nk));c=mix(shirt,uTrim,ed(col-.02,p.y)*(1.-ed(.115,nk))*step(uRef,.5));c=mix(c,sk,n);cloth=1.-n;ro=mix(.82,.58,n);cloth=mix(cloth,.15,n);
  vec2 uv=vec2(p.z<0.?-p.x:p.x,p.y);vec2 sz=p.z<0.?vec2(.245,.245):vec2(.28,.28);float cy=p.z<0.?1.385:1.39;uv=(uv-vec2(0.,cy))/sz+.5;if(uRef<.5&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.&&abs(p.z)>.02){vec4 t=texture2D(uNum,uv);c=mix(c,t.rgb*t.rgb,t.a);}
 }else if(p.y>1.0&&ax<.24){c=uBelt;ro=.45;cloth=0.;float bk=1.-ed(.026,ax);c=mix(c,vec3(.55),bk*step(p.z,0.));}
 else if(p.y>.655){c=uShorts;float st=ed(.228,ax);c=mix(c,uTrim,st*step(uRef,.5)*uSide);c=mix(c,uTrim,(1.-ed(.682,p.y))*step(uRef,.5)*uSide);}
 else if(p.y>.33){c=sk;ro=.55;cloth=0.;}
 else{float bt=p.y+max(0.,-p.z-.02)*.28-max(0.,p.z-.03)*.35;float b=1.-ed(.1,bt);float so=ed(.285,p.y)*(1.-ed(.312,p.y));c=mix(uSock,uTrim,so*step(uRef,.5));c=mix(c,uBoot,b);ro=mix(.85,.35,b);cloth=1.-b;float sole=1.-ed(.02,p.y);c=mix(c,vec3(.03),sole);float sw=b*(1.-ed(.011,abs(p.y-.055-p.z*.22)))*step(p.z,.02);c=mix(c,uTrim,sw);}
 return vec4(c,1.);}
`;
let blank = null;
function material() {
  if (!blank) { const c = document.createElement('canvas'); c.width = c.height = 4; blank = new T.CanvasTexture(c); }
  const u = { uBeard: { value: 0 }, uHk: { value: 0 }, uEye: { value: new T.Color(.05, .025, .012) }, uShirt: { value: new T.Color() }, uShorts: { value: new T.Color() }, uTrim: { value: new T.Color() }, uSkin: { value: new T.Color() }, uHair: { value: new T.Color() }, uSock: { value: new T.Color() }, uBoot: { value: new T.Color() }, uBelt: { value: new T.Color(.02, .02, .025) }, uYoke: { value: 0 }, uVest: { value: 0 }, uCity: { value: null }, uSide: { value: 1 }, uYokeA: { value: new T.Color() }, uYokeB: { value: new T.Color() }, uRef: { value: 0 }, uGlove: { value: 1 }, uBand: { value: 0 }, uNum: { value: blank } };
  const m = new T.MeshStandardMaterial({ skinning: true, roughness: .8, metalness: 0 }); m.extensions = { derivatives: true }; m.u = u;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;varying vec3 vB;varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;vAo=ao;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GL_FN).replace('#include <map_fragment>', 'float dRo,dCl;diffuseColor=dress(vB,dRo,dCl);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dRo;')
      .replace('#include <normal_fragment_maps>', `{vec3 q=vB;float n=vn(q*vec3(17.,8.,17.)+3.)*.62+vn(q*vec3(38.,20.,38.))*.24;n*=dCl*.018;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);vec3 gr=sign(dt)*(dFdx(n)*r1+dFdy(n)*r2);normal=normalize(abs(dt)*normal-gr);}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vAo;reflectedLight.directDiffuse*=mix(.55,1.,vAo);float rim=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.);reflectedLight.indirectDiffuse+=diffuseColor.rgb*rim*.55*vAo;'); };
  m.customProgramCacheKey = () => 'athlete4'; return m;
}
const geos = {}, VAR = [{ w: 0, hair: 0, jaw: .6, nose: .3 }, { w: -.55, hair: 1, jaw: -.7, nose: -.6 }, { w: .1, hair: 2, jaw: 0, nose: .8 }, { w: .7, hair: 3, jaw: 1, nose: 0 }];
const geo = (i, h) => geos[i] || (geos[i] = sculpt(VAR[i], h));
const flagG = (() => { const g = new T.PlaneGeometry(.062, .23, 1, 3); g.translate(0, -.115, 0); return g; })();
const AX = [new T.Vector3(.866, -.5, 0), new T.Vector3(.866, .5, 0)], E = new T.Euler();
function make(i, fine, gi) { gi = gi == null ? i % 4 : gi;
  const g = new T.Group(), b = { g, face: 0, sp: 0, ph: i * 1.7, idle: i * 2.3, bank: 0, hv: [0, 0], hy: 1.04 }, bone = {}, mk = (n, p, x, y, z) => { const o = bone[n] = new T.Bone(); o.name = n; o.position.set(x, y, z); if (p) bone[p].add(o); return o; };
  mk('hips', null, 0, 1.04, 0); mk('spine', 'hips', 0, .1, 0); mk('chest', 'spine', 0, .22, 0); mk('head', 'chest', 0, .4, 0);
  for (const [s, k] of [[-1, 'L'], [1, 'R']]) { mk('arm' + k, 'chest', s * SH[0], SH[1] - 1.36, 0); mk('fore' + k, 'arm' + k, s * A[0] * .29, A[1] * .29, 0); mk('hand' + k, 'fore' + k, s * A[0] * .26, A[1] * .26, 0); mk('leg' + k, 'hips', s * .105, -.04, 0); mk('shin' + k, 'leg' + k, s * .01, -.44, 0); mk('foot' + k, 'shin' + k, s * .005, -.45, 0); }
  b.bone = bone; let m = b.mat = material(); const mesh = b.mesh = window.Man ? Man.wear(b, i, m.u) : new T.SkinnedMesh(geo(gi, fine), m); m = b.mat; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; g.add(bone.hips); g.add(mesh); g.updateMatrixWorld(true); mesh.bind(new T.Skeleton(BN.map(n => bone[n]))); m.u.uHk.value = VAR[gi].hair;
  const M = b.M = { flag: new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .6 }) };
  const strip = p => { const q = new T.Group(), a = new T.Mesh(flagG, M.flag), r = new T.Group(), c = new T.Mesh(flagG, M.flag); a.castShadow = c.castShadow = true; r.position.y = -.228; r.add(c); q.add(a, r); q.low = r; p.add(q); return q; };
  b.flags = [-1, 1].map(s => { const q = strip(bone.hips); q.rotation.y = s * 1.35; if (b.man) { const w = new T.Group(); w.position.set(s * (b.man.hip + .008), -.012, .02); w.rotation.z = s * .1; bone.hips.add(w); w.add(q); q.hang = w; } else q.position.set(s * .2, -.02, .02); return q; }); b.helds = [bone.handL, bone.handR].map((h, i) => { const q = strip(h); q.position.set(i ? .05 : -.05, -.09, -.01); q.visible = false; q.paint = mt => q.traverse(o => { if (o.isMesh) o.material = mt; }); return q; });
  return b;
}
const turn = (a, b, k) => { let d = (b - a) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return a + d * k; };
/* ---------- movement ----------
   Feet come first: a planted foot stays on its spot in the world until it leaves the turf, then swings to where the body will be.
   Hips, knees and ankles are solved from the feet, so nothing skates in a run, a backpedal, a shuffle or a cut. */
const L1 = .44, L2 = .45, SOLE = .108, TOE = .11, PI2 = Math.PI * 2, mixn = (a, b, t) => a + (b - a) * t, frac = v => v - Math.floor(v), wrap = d => { d %= PI2; return d > Math.PI ? d - PI2 : d < -Math.PI ? d + PI2 : d; };
const v1 = new T.Vector3(), v2 = new T.Vector3(), vX = new T.Vector3(), vY = new T.Vector3(), vZ = new T.Vector3(), m4 = new T.Matrix4(), qH = new T.Quaternion(), qI = new T.Quaternion(), qA = new T.Quaternion(), qB = new T.Quaternion(), qF = new T.Quaternion(), aX = new T.Vector3(1, 0, 0), aY = new T.Vector3(0, 1, 0);
/* smooth curve through heights at five moments of the swing */
const KT = [0, .28, .54, .8, 1]; function curve(t, y) { let i = 0; while (i < 3 && t > KT[i + 1]) i++; const h = KT[i + 1] - KT[i], u = (t - KT[i]) / h, tn = j => j === 0 ? (y[1] - y[0]) / KT[1] : j === 4 ? (y[4] - y[3]) / (1 - KT[3]) * .5 : (y[j + 1] - y[j - 1]) / (KT[j + 1] - KT[j - 1]), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * tn(i) + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * tn(i + 1); }
/* two-bone leg to an ankle position in the athlete's own frame; returns how far the shin tips forward */
function solve(B, n, sd, x, y, z, yaw, hipYaw) {
  v1.set(sd * .105, -.04, 0).applyQuaternion(qH).add(B.hips.position); v2.set(x, y, z).sub(v1); let l = v2.length(); const M = L1 + L2 - .004; if (l > M) { v2.multiplyScalar(M / l); l = M; } else if (l < .34) { v2.multiplyScalar(.34 / l); l = .34; }
  v2.applyQuaternion(qI); vY.copy(v2).multiplyScalar(-1 / l); const ky = wrap(yaw - hipYaw) * .6 - sd * .1; vZ.set(Math.sin(ky), 0, Math.cos(ky)); vX.crossVectors(vY, vZ).normalize(); vZ.crossVectors(vX, vY); m4.makeBasis(vX, vY, vZ);
  const a = Math.acos(cl((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1)), k = Math.PI - Math.acos(cl((L1 * L1 + L2 * L2 - l * l) / (2 * L1 * L2), -1, 1)); const L = B['leg' + n]; L.quaternion.setFromRotationMatrix(m4).multiply(qA.setFromAxisAngle(aX, a)); B['shin' + n].rotation.set(-k, 0, 0);
  qA.copy(qH).multiply(L.quaternion).multiply(B['shin' + n].quaternion); vY.set(0, 1, 0).applyQuaternion(qA); return Math.atan2(-vY.z * Math.cos(yaw) - vY.x * Math.sin(yaw), vY.y); // qA: the shin, kept for the foot
}
/* two-bone arm to a world point (palm on the target), eased in over the ordinary arm pose */
const U1 = .29, U2 = .35, w1 = new T.Vector3(), w2 = new T.Vector3(), w3 = new T.Vector3(), w4 = new T.Vector3(), w5 = new T.Vector3(), mA = new T.Matrix4(), mB = new T.Matrix4(), qR = new T.Quaternion();
function reach(b, i, tgt, w, flex) { const B = b.bone, n = i ? 'R' : 'L', sg = i ? 1 : -1, arm = B['arm' + n]; w1.copy(tgt); B.chest.worldToLocal(w1).sub(arm.position); const l = cl(w1.length(), .16, U1 + U2 - .008); w1.normalize();
  const k = Math.PI - Math.acos(cl((U1 * U1 + U2 * U2 - l * l) / (2 * U1 * U2), -1, 1)), ax = sg * A[0], ay = A[1], ck = Math.cos(k), sk = Math.sin(k);
  w2.set(ax * (U1 + ck * U2), ay * (U1 + ck * U2), -sk * U2).normalize(); w3.set(ax, ay, 0); w3.addScaledVector(w2, -w3.dot(w2)); if (w3.lengthSq() < 1e-5) w3.set(0, 0, 1).addScaledVector(w2, -w2.z); w3.normalize(); w4.crossVectors(w2, w3); mA.makeBasis(w2, w3, w4);
  w3.set(sg * .62, -.75, .28); w3.addScaledVector(w1, -w3.dot(w1)).normalize(); w4.crossVectors(w1, w3); mB.makeBasis(w1, w3, w4); mB.multiply(mA.transpose()); qR.setFromRotationMatrix(mB); arm.quaternion.slerp(qR, w); B['fore' + n].quaternion.setFromAxisAngle(AX[i], mixn(flex, k, w)); }
/* o: look, eye (where the head turns), eyeUp, ready 1 (stance) | 2 (centre), up 1|2, hold 1 (tuck) | 2 (two hands), cock 0-1, jump, lunge 0-1, low 0-1, dive, hands [left, right] as {x,y,z,w}, cheer, sad */
function pose(b, x, y, vx, vy, dt, o, Z) {
  const v = Math.hypot(vx, vy), f = Math.min(1, dt * 13), B = b.bone, wz = Z(y); b.idle += dt;
  const G = b.gait || (b.gait = { ph: frac(b.ph), vx: 0, vy: 0, yaw: 0, sd: 0, bw: 0, hy: 1.02, hz: 0, w: .12, ln: .05, foot: [{}, {}], x, z: wz, fresh: true, eye: 0, eu: 0, dv: 0, tq: 0, lo: 0, bk: 0, pl: 0, ps: 1, hw: [0, 0], ht: [new T.Vector3(), new T.Vector3()] });
  const moved = Math.hypot(x - G.x, wz - G.z); if (moved > .9 + v * dt * 4) { G.fresh = true; G.vx = vx; G.vy = vy; b.hv[0] = vx; b.hv[1] = vy; b.bank = b.push = G.yaw = G.bw = G.sd = G.of = G.dv = G.tq = G.lo = G.hw[0] = G.hw[1] = 0; if (o.look != null) b.face = o.look; } else for (const h of G.ht) { h.x += x - G.x; h.z += wz - G.z; } /* hands that are reaching travel with him */ G.x = x; G.z = wz;
  const want = o.look != null ? o.look : v > .7 ? Math.atan2(-vx, vy) : b.face; b.face += cl(wrap(want - b.face) * Math.min(1, dt * 11), -8.5 * dt, 8.5 * dt); const cf = Math.cos(b.face), sf = Math.sin(b.face);
  /* smoothed velocity, and the same in the athlete's frame: forward and to the right */
  const kv = Math.min(1, dt * 14); G.vx += (vx - G.vx) * kv; G.vy += (vy - G.vy) * kv; const s = b.sp = Math.hypot(G.vx, G.vy), jog = ss(.5, 2.6, s), run = ss(2.6, 7.4, s), mf = -G.vx * sf + G.vy * cf, mr = G.vx * cf + G.vy * sf;
  const ax = dt > 0 ? (vx - b.hv[0]) / dt : 0, ay = dt > 0 ? (vy - b.hv[1]) / dt : 0; b.hv[0] = vx; b.hv[1] = vy; const lat = cl((ax * cf + ay * sf) / 13, -1, 1), fwd = cl((-ax * sf + ay * cf) / 12, -1, 1), q6 = Math.min(1, dt * 6.5); const jk = o.juke ? Math.sin((1 - o.juke) * PI2) * .5 * (o.juke > 0 ? 1 : -1) * (o.jside || 1) : 0; b.bank += (lat * .4 * jog + jk - b.bank) * (o.juke ? Math.min(1, dt * 20) : q6); b.push = (b.push || 0) + (fwd * (.34 + .1 * (o.brk || 0)) * ss(.3, 2, v) - (b.push || 0)) * (o.brk ? Math.min(1, dt * 11) : q6);
  /* which way the hips point: square in a backpedal or a slow shuffle, turned to run when the ground has to be covered */
  const th = Math.atan2(mr, mf), rear = Math.abs(th) > 1.95, open = rear ? wrap(th - Math.PI) * .7 : th * mixn(.12, .82, ss(2.6, 4.8, s) * (Math.abs(th) > .9 ? 1 : 0) + (Math.abs(th) <= .9 ? 1 : 0)); G.yaw += (cl(-open, -1.2, 1.2) * jog - G.yaw) * Math.min(1, dt * 8);
  const rel = th + G.yaw, q9 = Math.min(1, dt * 9); G.bw += ((s > .5 ? ss(.05, .75, -Math.cos(rel)) : 0) - G.bw) * q9; G.sd += ((s > .5 ? Math.sin(rel) * ss(.35, .85, Math.abs(Math.sin(rel))) : 0) - G.sd) * q9; const bw = G.bw, sdw = Math.abs(G.sd), fw = Math.max(0, 1 - bw - sdw);
  /* rhythm: steps a second, share of the cycle on the ground, distance covered in one cycle */
  const sc = Math.max(s, .3), cad = (1.9 + .32 * sc + 2.1 * (G.bk || 0)) * fw + Math.min(4.9, 2.5 + .5 * sc) * bw + Math.min(5, 2.9 + .62 * sc) * sdw + (fw + bw + sdw > .01 ? 0 : 2), tot = Math.max(.01, fw + bw + sdw), SLn = 2 * sc / (cad / tot), be = ((.62 - .28 * ss(.8, 3, s) - .1 * run) * fw + (.58 - .2 * ss(.8, 4, s)) * bw + (.56 - .12 * ss(.8, 3, s)) * sdw) / tot;
  const jump = o.jump || 0;
  G.pd = (G.pd || 0) + ((o.ped || 0) - (G.pd || 0)) * Math.min(1, dt * 8); const ped = G.pd; /* low and square in a backpedal */
  /* breaking down for a cut: hips sink, steps get short and quick, feet wide; then the outside foot goes out and the body drops inside it */
  G.bk += ((o.brk || 0) - G.bk) * Math.min(1, dt * 15); const C = o.cut, bk = G.bk; if (C) G.ps = C.s; G.pl += ((C ? C.w : 0) - G.pl) * Math.min(1, dt * (C && C.w > G.pl ? 24 : 11)); const pl = G.pl, out = G.ps > 0 ? 0 : 1;
  /* breaking down in front of a runner: feet wide and chopping, hips low, back flat, arms out */
  G.bd = (G.bd || 0) + ((o.bd || 0) - (G.bd || 0)) * Math.min(1, dt * 13); const bd = G.bd;
  /* where a foot belongs when standing */
  const rd = o.ready === 2 ? 2 : o.ready ? 1 : 0, wid = rd === 2 ? .25 : rd ? .21 : o.lunge ? .2 : mixn(.125, .06 * fw + .15 * bw + .31 * sdw, jog); G.w += (mixn(wid, .31, bd) - G.w) * f; const aim = o.cock != null ? 2 : o.hold === 2 ? 1 : 0, stag = (aim ? aim === 2 ? .3 : .15 : rd === 1 ? .11 : rd ? .02 : .03) * (1 - jog), fy0 = b.face + G.yaw, cy = Math.cos(fy0), sy = Math.sin(fy0);
  const tx = -(b.bank * .62) * jog, tz = (b.push * .5) * jog, dx = s > .05 ? G.vx / s : 0, dz = s > .05 ? -G.vy / s : 0, D = be * SLn, lead = D * (mixn(.5, .4, run) * fw + .5 * bw + .5 * sdw) / tot * ss(.1, .9, s);
  const home = (i, left) => { const sg = i ? 1 : -1, lx = sg * (G.w + .07 * bk) + tx + (i === out ? sg * .3 * pl : 0), lz = (i ? stag : -stag) + tz, k = lead + left; return [x + lx * cy + lz * sy + dx * k, wz - lx * sy + lz * cy + dz * k]; };
  G.of = (G.of || 0) + (G.sd * .24 - (G.of || 0)) * Math.min(1, dt * 3); const off = i => i ? 0 : .5 - G.of, set = (F, i, X, Zz, yw) => { F.on = true; F.x = X; F.z = Zz; F.yaw = yw; };
  if (G.fresh) { G.fresh = false; for (let i = 0; i < 2; i++) { const h = home(i, 0), F = G.foot[i]; set(F, i, h[0], h[1], fy0 + (i ? -.1 : .1)); F.n = 0; F.a = F.at = F.ry = F.pt = F.fp = null; } G.ph = .02; }
  /* advance by ground covered; standing still, only shuffle the feet if they have ended up somewhere awkward */
  let go = s > .3 ? Math.min(moved / SLn, dt * 3) : 0; if (s <= .3 && !jump) { let bad = false; for (let i = 0; i < 2; i++) { const F = G.foot[i], h = home(i, 0); if (!F.on || Math.hypot(F.x - h[0], F.z - h[1]) > .13 || Math.abs(wrap(F.yaw - fy0)) > .55) bad = true; } if (bad) go = dt * (aim === 2 ? 2.9 : 1.7); } if (C && C.tc > 0 && C.tc < .42 && s > 1.5) { const need = frac((out ? 0 : 1 - (.5 - G.of)) - G.ph), nat = go / Math.max(dt, .001), a = need / C.tc, b2 = (need + 1) / C.tc, r1 = Math.abs(a - nat) < Math.abs(b2 - nat) ? a : b2; go = dt * cl(r1, nat * .6, nat * 1.7); } if (bd > .35 && s < 2.4 && !jump) go = Math.max(go, dt * 2.7 * bd); G.ph = frac(G.ph + go);
  /* eyes on the ball; a dive; getting down to flag height */
  { let d = o.eye == null ? 0 : wrap(o.eye - b.face); if (Math.abs(d) > 2.4 && d * G.eye < 0) d = -d; G.eye += (cl(d, -1.3, 1.3) - G.eye) * Math.min(1, dt * 9); G.eu += ((o.eyeUp || 0) - G.eu) * Math.min(1, dt * 9); G.dv += cl((o.dive || 0) - G.dv, -2.6 * dt, 5 * dt); G.lo += ((o.low || 0) - G.lo) * Math.min(1, dt * 12); } const dv = ss(0, 1, G.dv);
  /* trunk */
  const br = Math.sin(b.idle * 2.1) * .012, c1 = Math.cos(PI2 * G.ph), Lw = .05 + .06 * jog * fw + .1 * run * fw + .34 * jog * bw + .2 * jog * sdw + b.push * (1 - bw * .6) + (o.sad ? .22 : 0) + (rd === 2 ? 1.42 : rd ? .42 : 0) + (o.lunge ? .5 * o.lunge : 0) + .5 * G.lo + .3 * bd + .16 * bk + .2 * ped + .1 * pl - (o.cheer ? .12 : 0) + 1.35 * dv + (aim === 2 ? .3 * ss(.35, .9, o.cock) : 0); G.tq += ((aim === 2 ? mixn(-.55, .7, ss(.3, .8, o.cock)) : aim ? -.42 : 0) - G.tq) * Math.min(1, dt * (aim === 2 ? 20 : 8)); G.ln += (Lw - G.ln) * Math.min(1, dt * 11); const lean = G.ln, hs = mixn(mixn(.35, .55, Math.max(bw, rd === 2 ? .8 : rd ? .7 : 0)), .95, dv);
  const pel = (.05 * jog + .1 * run) * fw + .05 * jog * bw, tw = (.1 * jog + .2 * run) * fw + .08 * jog * bw, roll = .035 * jog * Math.sin(PI2 * (G.ph + .5 - be * .5)), up = G.yaw;
  const hipYaw = G.yaw + pel * c1 + G.tq * .35; E.set(-lean * hs, hipYaw, -b.bank * .6 - roll - G.ps * .2 * pl, 'YXZ'); qF.setFromEuler(E); B.hips.quaternion.slerp(qF, Math.min(1, dt * 34)); qH.copy(B.hips.quaternion); qI.copy(qH).conjugate();
  const coc = G.tq * .65, r = (n, rx, ry, rz, q) => { const R = B[n].rotation; R.x += (rx - R.x) * q; R.y += (ry - R.y) * q; R.z += (rz - R.z) * q; }, q30 = Math.min(1, dt * 30); r('spine', -lean * (1 - hs) * .55 + br, -up * .34 - (pel + tw * .5) * c1, -b.bank * .25 + roll * .8 - G.ps * .1 * pl, q30); r('chest', -lean * (1 - hs) * .45 + br, -up * .4 - tw * .6 * c1 + coc + G.eye * .2, -b.bank * .15 + roll * .5, q30); r('head', lean * (rd === 2 ? .6 : .82) + (o.sad ? -.5 : 0) + G.eu, -up * .26 + tw * c1 - G.tq * .95 + G.eye * .8, b.bank * .55, q30);
  /* hip height: sinks on each landing, highest in the air; low and quiet going backwards or sideways */
  const hb = (1.02 - .045 * jog - .02 * run) * fw + (1.02 - .15 * jog) * bw + (1.02 - .14 * jog) * sdw, hh = (hb / tot || 1.02) - (rd === 2 ? .42 : rd ? .15 : 0) - (o.lunge ? .15 * o.lunge : 0) - .17 * G.lo - .2 * bd * (1 - .5 * G.lo) - .13 * bk - .09 * ped - .1 * pl - Math.abs(b.push) * .1 - Math.abs(b.bank) * .12; G.hy += ((tot > .05 ? hh : 1.02 - (rd === 2 ? .42 : rd ? .15 : 0)) - G.hy) * Math.min(1, dt * 12);
  const bob = (-Math.cos(2 * PI2 * (G.ph - be * .5)) * (.034 * jog - .008 * run) * (1 - sdw) - Math.cos(PI2 * (G.ph - be * .5 - .12)) * .03 * sdw * jog) * (1 - bw * .45); G.hz += ((aim === 2 ? -.13 : rd === 2 ? .3 : rd ? .09 : .06 * bw * jog + .04 * sdw) - G.hz) * f; b.hy = mixn(G.hy + bob + jump, .2 + .5 * Math.sin(Math.PI * Math.min(1, G.dv)) * (1 - G.dv * .5), dv); B.hips.position.set(jk * .3, b.hy, G.hz - .5 * dv);
  /* feet */
  for (let i = 0; i < 2; i++) { const F = G.foot[i], sg = i ? 1 : -1, n = i ? 'R' : 'L', p = frac(G.ph + off(i)), toeOut = -sg * (rd ? .2 : .07 + .1 * (1 - jog)), fyw = fy0 + toeOut; const land = (.16 * (1 - run) * jog - .05 * run) * fw - .5 * bw * jog - .12 * sdw * jog, leave = -(.55 * ss(.2, 1.2, s) + .45 * run) * fw - .12 * bw - .5 * sdw * jog; let px, pz, py, pitch, yw, sw = 0;
    const ball = (X, Zz, pt, yy, sgn) => { const a = Math.min(0, pt), fwdOff = -TOE * Math.cos(a) - SOLE * Math.sin(a); return [X + sgn * fwdOff * -Math.sin(yy), Zz + sgn * fwdOff * -Math.cos(yy), SOLE * Math.cos(a) - TOE * Math.sin(a)]; };
    if (F.on && (p >= be || p < F.q - .3)) { if (p >= be) { F.on = false; F.a = F.at; } else { const h = home(i, 0), q = ball(h[0], h[1], land, fyw, -1); set(F, i, q[0], q[1], fyw); } }
    else if (!F.on && p < be) { const h = home(i, -Math.min(p * SLn, D)); set(F, i, h[0] + -Math.sin(fyw) * TOE, h[1] - Math.cos(fyw) * TOE, fyw); }
    F.q = p;
    if (F.on) { const t = cl(p / be, 0, 1); /* a spot out of reach is dragged, never stretched to */
      const ddx = F.x - x, ddz = F.z - wz, dd = Math.hypot(ddx, ddz), mx = .78; if (dd > mx) { F.x = x + ddx * mx / dd; F.z = wz + ddz * mx / dd; }
      const roll1 = fw + sdw > bw ? ss(mixn(.5, .34, run), 1, t) : ss(.6, 1, t); pitch = s > .3 ? mixn(land * (1 - ss(0, bw > .5 ? .5 : .24, t)) + (bw > .3 ? -.1 * bw * jog : 0), leave, roll1 * roll1 * .4 + roll1 * .6) : 0; if (F.n < -.62) pitch = Math.min(pitch, F.n + .62); if (o.lunge) pitch = Math.min(pitch, i ? -.5 : 0); F.pt = F.pt == null ? pitch : F.pt + (pitch - F.pt) * Math.min(1, dt * 40); pitch = F.pt; const q = ball(F.x, F.z, pitch, F.yaw, 1); px = q[0]; pz = q[1]; py = q[2]; yw = F.yaw; }
    else { const t = cl((p - be) / (1 - be), 0, 1), h = home(i, (1 - t) * (1 - be) * SLn), A0 = F.a || [h[0], h[1], SOLE, fyw, 0], e = t + (t * t * (3 - 2 * t) - t) * .86, cx = h[0], cz = h[1]; px = A0[0] + (cx - A0[0]) * e; pz = A0[1] + (cz - A0[1]) * e;
      const st = ss(.2, 1.2, s), H = [A0[2], (.2 + .06 * jog + .27 * run) * fw + (.17 + .05 * jog) * bw + .18 * sdw, (.17 + .08 * jog + .2 * run) * fw + (.18 + .08 * jog) * bw + .2 * sdw, (.13 + .03 * jog + .11 * run) * fw + (.15 + .05 * jog) * bw + .15 * sdw, SOLE * Math.cos(Math.min(0, land)) - TOE * Math.sin(Math.min(0, land))]; if (tot < .05) { H[1] = H[2] = .17; H[3] = .13; } else for (let j = 1; j < 4; j++) H[j] = mixn(.15, H[j] / tot, st); py = curve(t, H); yw = A0[3] + wrap(fyw - A0[3]) * ss(.1, .8, t); sw = ss(0, .26, t) * (1 - ss(.68, 1, t)); pitch = mixn(A0[4], land, t); F.t = t; }
    if (jump > .001) { const j = ss(0, .07, jump), lx = sg * .13, lz = .1 + i * .16, X = x + lx * cy + lz * sy, Zz = wz - lx * sy + lz * cy; px = mixn(px, X, j); pz = mixn(pz, Zz, j); py = Math.max(py, mixn(py, .14 + jump + i * .1, j)); pitch = mixn(pitch, -.75, j); if (j > .5) { const h = home(i, 0); set(F, i, h[0] - Math.sin(fyw) * TOE, h[1] - Math.cos(fyw) * TOE, fyw); F.pt = -.4; } }
    if (dv > .01) { const lx = sg * .11, lz = -.5 * dv + .78, X = x + lx * cf + lz * sf, Zz = wz - lx * sf + lz * cf; px = mixn(px, X, dv); pz = mixn(pz, Zz, dv); py = mixn(py, .14 + i * .1 * (1 - G.dv), dv); pitch = mixn(pitch, -1.35, dv); F.on = false; F.a = null; }
    /* nothing teleports: a foot covers ground at a believable speed and pivots with the hips */
    const P = F.at; if (P && dt > 0) { const ex = px - P[0], ez = pz - P[1], ey = py - P[2], el = Math.hypot(ex, ez, ey), mx = (7 + 2.5 * Math.max(s, v)) * dt + jump; if (el > mx) { const kk = mx / el; px = P[0] + ex * kk; pz = P[1] + ez * kk; py = P[2] + ey * kk; } }
    const rt = cl(wrap(yw - b.face - hipYaw), -.95, .95); F.ry = F.ry == null ? rt : F.ry + cl(rt - F.ry, -11 * dt, 11 * dt); yw = b.face + hipYaw + F.ry;
    if (sw) pitch = mixn(pitch, (F.n || 0) + mixn(-.3, .12, ss(.1, .6, F.t)), sw); if (F.fp != null) pitch = F.fp + cl(pitch - F.fp, -24 * dt, 24 * dt); F.fp = pitch; if (pitch < 0) py = Math.max(py, SOLE * Math.cos(pitch) - (TOE + (F.on ? 0 : .05)) * Math.sin(pitch) - .004);
    const sc = b.sc || 1, ddx = px - x, ddz = pz - wz, lx = (ddx * cf - ddz * sf) / sc, lz = (ddx * sf + ddz * cf) / sc, ly = hipYaw + F.ry; F.n = -solve(B, n, sg, lx, py, lz, ly, hipYaw);
    F.at = [px, pz, py, yw, pitch]; qB.setFromAxisAngle(aY, ly).multiply(qF.setFromAxisAngle(aX, pitch)); B['foot' + n].quaternion.copy(qA.conjugate().multiply(qB)); }
  /* arms: opposite the legs, elbows closing in front and opening behind; short and tight in a backpedal */
  const k = ss(1, 7, s); for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1, n = i ? 'R' : 'L', w = -Math.cos(PI2 * (G.ph + (i ? 0 : .5) + .04)); // -1 behind, 1 in front
    const am = (.24 * ss(.2, 1.2, s) + .28 * jog + .42 * run) * fw + .3 * jog * bw + .16 * jog * sdw; let a = .06 + .1 * jog + (.24 * bw + .3 * sdw) * jog + w * am, out = .1 + .05 * jog + .1 * jog * (bw + sdw) - .06 * Math.max(0, w) * run, el = .28 + (1.22 * fw + 1.35 * bw + 1.2 * sdw) * jog + w * (.08 + .26 * jog * fw + .1 * run), free = 1;
    if (o.ready === 1) { a = .75; out = .22; el = .75; free = 0; } if (o.ready === 2) { a = i ? 1.52 : 1.0; out = i ? -.3 : .02; el = i ? .05 : .5; free = 0; } if (o.lunge) { a = i ? 1.55 : .3; out = i ? .15 : .7; el = .25; free = 0; }
    if (bd > .02 && !o.hold && !o.up) { a = mixn(a, .62 + .08 * Math.sin(b.idle * 13 + i * 2), bd); out = mixn(out, .78, bd); el = mixn(el, .8, bd); free *= 1 - bd; }
    if (o.hold === 1 && i) { a = -.12 + w * am * .16; out = .1; el = 1.72; } if (o.hold === 2) { a = .5; out = -.36; el = 1.55; free = 0; } if (o.up === 1 && i === (o.upArm == null ? 1 : o.upArm)) { a = 2.85; out = .16; el = .12; free = 0; } if (o.up === 2) { a = 2.75; out = .4 + Math.sin(b.idle * 9 + i) * .12; el = .3; free = 0; } if (o.cheer === 2) { a = 1.35; out = 1.0; el = 2.1; free = 0; } if (o.sad) { a = -.25; out = .75; el = 1.45; free = 0; }
    /* the player of the moment. 1 waves off an incomplete pass, 2 flexes after a sack, 3 signals first down with the arm that isn't holding the ball */
    if (o.mood && o.mt > .2 && s < 2.2) { const t = o.mt; if (o.mood === 1 && t < 1.9) { a = 1.0; out = .42 - .72 * Math.cos((t - .2) * 8.4); el = .12; free = 0; } if (o.mood === 2 && t < 2.3) { a = 1.42; out = 1.15; el = 2.0 + .16 * Math.sin(t * 9); free = 0; } if (o.mood === 3 && !i && t < 1.9) { a = t < .55 ? 2.5 : 1.5; out = .02; el = t < .55 ? .9 : .06; free = 0; } }
    if (o.cock != null) { const c = o.cock; free = 0; if (i) { a = 1.55 + Math.sin(Math.min(1, c * 1.15) * 3.14) * 1.35 - c * .75; out = .95 - c * .85; el = 1.95 - c * 1.8; } else { a = 1.1 - c * 1.3; out = .45; el = .7 + c; } }
    const st = b['a' + i] = b['a' + i] || [a, out, el, 0]; st[3] = mixn(st[3] || 0, free, Math.min(1, dt * 7)); const q = Math.min(1, dt * (o.cock != null ? 34 : 15 + 23 * st[3])), am2 = (o.cock != null ? 34 : 17) * dt, to = (j, w2) => { st[j] += cl((w2 - st[j]) * q, -am2, am2); }; to(0, a); to(1, out); to(2, el); E.set(st[0], 0, sg * (st[1] - .5236), 'XYZ'); B['arm' + n].quaternion.setFromEuler(E); if (b.shY) B['arm' + n].position.y = b.shY + .05 * ss(1.1, 2.7, Math.max(st[0], G.hw[i] * 2.2 * ss(1.3, 1.9, G.ht[i].y))); /* the shoulder rides up with a raised arm */ B['fore' + n].quaternion.setFromAxisAngle(AX[i], st[2]); B['hand' + n].rotation.x = o.hold ? .3 : .12 + k * .2 - w * .12 * jog; }
  b.g.position.set(x, 0, wz); b.g.rotation.y = b.face; let kn = null; if (o.ready === 2 && !o.hands) { b.g.updateMatrixWorld(true); B.shinL.getWorldPosition(w5); const u = b.sc || 1; { const sn = Math.sin(b.face), cs = Math.cos(b.face); kn = { x: w5.x + (-sn * .07 - cs * .035) * u, y: w5.y + .02 * u, z: w5.z + (-cs * .07 + sn * .035) * u, w: 1 }; } } /* over the ball: one hand on it, the other on the knee */
  for (let i = 0; i < 2; i++) { const h = o.hands ? o.hands[i] : i ? null : kn, tw2 = h ? h.w : 0; G.hw[i] += cl(tw2 - G.hw[i], -7 * dt, 11 * dt); if (h) { if (G.hw[i] < .06) G.ht[i].set(h.x, h.y, h.z); else G.ht[i].lerp(w1.set(h.x, h.y, h.z), Math.min(1, dt * 40)); } if (G.hw[i] > .01) { b.g.updateMatrixWorld(true); reach(b, i, G.ht[i], ss(0, 1, G.hw[i]), b['a' + i][2]); } }
  if (dt > 0) { const lim = 26 * dt; for (const n of ['armL', 'armR', 'foreL', 'foreR']) { const q = B[n].quaternion, p = (G.aq || (G.aq = {}))[n]; if (!p || moved > .9 + v * dt * 4) G.aq[n] = q.clone(); else { p.rotateTowards(q, o.cock != null ? lim * 1.6 : lim); q.copy(p); } } }
  const back = 1 - 2 * Math.min(1, bw * 1.2); b.flags.forEach((q, i) => { const lift = k * 1.15 * back; q.rotation.x += (-lift + Math.sin(b.idle * 8 + i * 2) * (.05 + k * .14) - q.rotation.x) * f; q.low.rotation.x += (-lift * .45 + Math.sin(b.idle * 11 + i * 3) * (.08 + k * .3) - q.low.rotation.x) * f; });
  for (const q of b.helds) if (q.visible) { q.rotation.x = Math.sin(b.idle * 6) * .25; q.low.rotation.x = Math.sin(b.idle * 7 + 1) * .35; }
  if (b.cp) capeStep(b, dt, vx, -vy);
}
/* ---------- a cape: a sheet of points hung from the shoulders, with weight, wind and the body to get round. Only ever one or two on the pitch ---------- */
const CN = 11, CR = 11, cP = new T.Vector3(), cA = new T.Vector3(), cB = new T.Vector3(), cQ = new T.Vector3(); let capeM = null;
function cape(b, on) {
  if (!on) { if (b.cp) { b.g.remove(b.cp.m); b.bone.chest.remove(b.cp.k); b.cp.m.geometry.dispose(); b.cp = null; } return; } if (b.cp) return;
  const n = CN * CR, g = new T.BufferGeometry(), ix = []; for (let r = 0; r < CR - 1; r++) for (let c = 0; c < CN - 1; c++) { const a = r * CN + c; ix.push(a, a + CN, a + 1, a + 1, a + CN, a + CN + 1); } g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
  if (!capeM) capeM = { c: new T.MeshStandardMaterial({ color: 0x040406, roughness: .82, metalness: 0, side: T.DoubleSide, shadowSide: T.DoubleSide }), k: new T.MeshStandardMaterial({ color: 0xb9bcc4, roughness: .3, metalness: .85 }) };
  const m = new T.Mesh(g, capeM.c); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; b.g.add(m); const k = new T.Group(); for (const e of [0, CN - 1]) { const q = new T.Mesh(new T.SphereGeometry(.021, 12, 8), capeM.k); hem(b, e, q.position); q.position.y += .004; q.position.z -= .006; q.scale.z = .6; k.add(q); } b.bone.chest.add(k);
  b.cp = { m, k, p: new Float32Array(n * 3), o: new Float32Array(n * 3), t: 0, fresh: true };
}
/* where the top edge sits: round the back of the neck from one collarbone to the other, lying on whatever shoulders these are */
const hemG = {}, hem = (b, c, out) => { const w = b.man ? b.own + '/' + (b.lk ? JSON.parse(b.lk).f : '') : 'x', H = hemG[w] || (hemG[w] = (() => { const L = [], q = window.Man && b.man ? Man._.body(b.lk ? JSON.parse(b.lk).f : b.own) : null; const near = (x, z, r) => { let y = 0; for (let i = 0; i < q.p.length; i += 3) if (q.p[i + 1] < 1.66 && q.p[i + 1] > y && Math.hypot(q.p[i] - x, q.p[i + 2] - z) < r) y = q.p[i + 1]; return y; }, bk = (x, y) => { let z = .06; for (let i = 0; i < q.p.length; i += 3) if (Math.abs(q.p[i] - x) < .045 && Math.abs(q.p[i + 1] - y) < .035 && q.p[i + 2] > z) z = q.p[i + 2]; return z; };
    for (let c = 0; c < CN; c++) { const u = c / (CN - 1) * 2 - 1, e = Math.abs(u), g = Math.sign(u), t = Math.min(1, e / .56), f = Math.max(0, (e - .56) / .44); let x = g * (.2 * t - .035 * f), y = 1.545 + .012 * t, z = .12; if (q) { if (!f) z = bk(x, y) + .02; else { z = .075 - .19 * f; y = near(x, z, .034) + .014; if (y < 1.42) y = 1.5; } } L.push([x, y - 1.36, z]); } return L; })()); const h = H[c]; return out.set(h[0], h[1], h[2]); };
function capeStep(b, dt, vx, vz) {
  const Q = b.cp, p = Q.p, o = Q.o, sc = b.g.scale.x || 1, chest = b.bone.chest; b.g.updateMatrixWorld(true); const len = 1.4 * sc / (CR - 1), at = (r, c) => (r * CN + c) * 3, wd = r => (.066 + .08 * Math.pow(r / (CR - 1), .8)) * sc;
  const pin = () => { for (let c = 0; c < CN; c++) { chest.localToWorld(hem(b, c, cP)); const i = at(0, c); p[i] = o[i] = cP.x; p[i + 1] = o[i + 1] = cP.y; p[i + 2] = o[i + 2] = cP.z; } };
  const bx = Math.sin(b.face), bz = Math.cos(b.face); pin(); if (Q.fresh || Math.hypot(p[at(1, 5)] - p[at(0, 5)], p[at(1, 5) + 2] - p[at(0, 5) + 2]) > 1.2) { Q.fresh = false; for (let r = 1; r < CR; r++) for (let c = 0; c < CN; c++) { const i = at(r, c), q = at(0, c), u = c - (CN - 1) / 2; p[i] = o[i] = p[q] * .55 + b.g.position.x * .45 + bx * (.1 + r * .012) + bz * u * wd(r) * .8; p[i + 1] = o[i + 1] = p[q + 1] - r * len; p[i + 2] = o[i + 2] = p[q + 2] * .55 + b.g.position.z * .45 + bz * (.1 + r * .012) - bx * u * wd(r) * .8; } }
  const N = Math.max(1, Math.min(4, Math.round(dt * 120))), h = Math.min(dt, .05) / N; b.bone.hips.getWorldPosition(cA); chest.localToWorld(cB.set(0, .02, 0)); const J = ['shinL', 'shinR', 'legL', 'legR'].map(n => b.bone[n].getWorldPosition(new T.Vector3())); const F = ['footL', 'footR'].map(n => b.bone[n].getWorldPosition(new T.Vector3()));
  const AL = b.bone.armL.getWorldPosition(new T.Vector3()), AR = b.bone.armR.getWorldPosition(new T.Vector3()), nk = chest.localToWorld(new T.Vector3(0, .14, .0)); const caps = [[cA, cB, .165], [AL, AR, .108], [cB, nk, .135], [J[2], J[0], .1], [J[3], J[1], .1], [J[0], F[0], .075], [J[1], F[1], .075]]; if (dt > 0) for (let s = 0; s < N; s++) { Q.t += h; const gx = Math.sin(Q.t * 1.7) * .9 + Math.sin(Q.t * 4.3) * .5, gz = Math.cos(Q.t * 1.3) * .8;
    for (let r = 1; r < CR; r++) for (let c = 0; c < CN; c++) { const i = at(r, c), x = p[i], y = p[i + 1], z = p[i + 2], ux = (x - o[i]) / h, uy = (y - o[i + 1]) / h, uz = (z - o[i + 2]) / h, fl = Math.sin(Q.t * 11 - r * .9 + c * .5) * (.6 + Math.hypot(vx, vz) * .55) * r / CR, d = 1.7; o[i] = x; o[i + 1] = y; o[i + 2] = z; p[i] = x + ux * h * .995 + (d * (gx - ux) + bz * fl) * h * h; p[i + 1] = y + uy * h * .995 + (-10.7 - d * .55 * uy + fl * .5) * h * h; p[i + 2] = z + uz * h * .995 + (d * (gz - uz) - bx * fl) * h * h; }
    for (let it = 0; it < 7; it++) {
      const tie = (i, j, L, hard, only) => { const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.hypot(dx, dy, dz) || 1e-6; if (only && l < L) return; const k = (l - L) / l * hard, a = i < CN * 3 ? 0 : j < CN * 3 ? 1 : .5; p[i] += dx * k * a; p[i + 1] += dy * k * a; p[i + 2] += dz * k * a; const e = 1 - a; p[j] -= dx * k * (j < CN * 3 ? 0 : e); p[j + 1] -= dy * k * (j < CN * 3 ? 0 : e); p[j + 2] -= dz * k * (j < CN * 3 ? 0 : e); };
      for (let r = 1; r < CR; r++) for (let c = 0; c < CN; c++) { tie(at(r - 1, c), at(r, c), len, 1); if (c) { tie(at(r, c - 1), at(r, c), wd(r), .9, true); tie(at(r - 1, c - 1), at(r, c), Math.hypot(len, wd(r)), .5, true); tie(at(r - 1, c), at(r, c - 1), Math.hypot(len, wd(r)), .5, true); } if (c > 1) { const i = at(r, c - 2), j = at(r, c), L = wd(r) * 1.72, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.hypot(dx, dy, dz) || 1e-6; if (l < L) { const k = (l - L) / l * .22; p[i] += dx * k; p[i + 1] += dy * k; p[i + 2] += dz * k; p[j] -= dx * k; p[j + 1] -= dy * k; p[j + 2] -= dz * k; } } }
      for (let i = CN * 3; i < p.length; i += 3) { for (const [A1, B1, R] of caps) { const ax = B1.x - A1.x, ay = B1.y - A1.y, az = B1.z - A1.z, t = Math.min(1, Math.max(0, ((p[i] - A1.x) * ax + (p[i + 1] - A1.y) * ay + (p[i + 2] - A1.z) * az) / (ax * ax + ay * ay + az * az || 1))), dx = p[i] - A1.x - ax * t, dy = p[i + 1] - A1.y - ay * t, dz = p[i + 2] - A1.z - az * t, l = Math.hypot(dx, dy, dz) || 1e-6, W = R * sc; if (l < W) { const k = (W - l) / l; p[i] += dx * k; p[i + 1] += dy * k; p[i + 2] += dz * k; } }
        /* it stays behind him, clear of his back and his shorts */ const y = p[i + 1], t = Math.min(1, Math.max(0, (y - cA.y) / (cB.y - cA.y || 1))), mx = cA.x + (cB.x - cA.x) * t, mz = cA.z + (cB.z - cA.z) * t, f = (p[i] - mx) * bx + (p[i + 2] - mz) * bz, lt = Math.abs((p[i] - mx) * bz - (p[i + 2] - mz) * bx) / sc, lim = (y > cA.y ? .165 : .08 + .105 * Math.max(0, 1 - (cA.y - y) / (.55 * sc))) * Math.sqrt(Math.max(.06, 1 - lt * lt * 9)) * sc; if (f < lim && y < cB.y + .09 * sc) { p[i] += bx * (lim - f); p[i + 2] += bz * (lim - f); } if (p[i + 1] < .02) p[i + 1] = .02; } } }
  const P = Q.m.geometry.attributes.position, cf = Math.cos(b.face), sf = Math.sin(b.face), gx0 = b.g.position.x, gy0 = b.g.position.y, gz0 = b.g.position.z; for (let i = 0; i < p.length; i += 3) { const x = p[i] - gx0, z = p[i + 2] - gz0; P.array[i] = (x * cf - z * sf) / sc; P.array[i + 1] = (p[i + 1] - gy0) / sc; P.array[i + 2] = (x * sf + z * cf) / sc; } P.needsUpdate = true; Q.m.geometry.computeVertexNormals();
}
/* for a photograph: the cape swept out behind the shoulders, where you can see it from the front, in place of wherever it was hanging. Gives back how to undo it */
function capeShow(b) {
  const Q = b.cp; if (!Q) return () => { }; const P = Q.m.geometry.attributes.position, s = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }; b.g.updateMatrixWorld(true);
  for (let c = 0; c < CN; c++) { b.bone.chest.localToWorld(hem(b, c, cP)); b.g.worldToLocal(cP); const hx = cP.x, hy = cP.y, hz = cP.z, u = c / (CN - 1) * 2 - 1, e = Math.abs(u); for (let r = 0; r < CR; r++) { const t = r / (CR - 1), k = s(t * 3.6), i = (r * CN + c) * 3, fold = Math.sin(u * 8.5 + t * 2.4) * .045 * k; P.array[i] = hx + (u * (.44 + .16 * t) + (.03 * t) - hx) * k; P.array[i + 1] = hy - 1.15 * Math.pow(t, 1.35) + e * e * .105 * Math.sin(Math.PI * Math.min(1, t * 2.6)) + e * .05 * k * (1 - t) + .15 * Math.sin(Math.PI * Math.min(1, t * 3)) * s((1 - e) * 2.2); /* up and over the shoulders, with a collar stood up behind the neck */ P.array[i + 2] = hz + (.13 + .12 * t + fold - hz) * s(t * 4.5); } }
  P.needsUpdate = true; Q.m.geometry.computeVertexNormals(); const col = capeM.c.color.getHex(), ro = capeM.c.roughness; capeM.c.color.setHex(0x0e0d10); capeM.c.roughness = .62; return () => { capeM.c.color.setHex(col); capeM.c.roughness = ro; Q.fresh = true; };
}
window.Athlete = { make, pose, sculpt, VAR, cape, capeShow };
})();
;(self.BVF=self.BVF||{})["body.js"]="fa4ac29add";
