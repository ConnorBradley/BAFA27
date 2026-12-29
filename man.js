/* The squad. Real human shapes made with MakeHuman (CC0), hung on our own skeleton and dressed in the shader, so kits, numbers and all the movement carry over. */
(function () {
'use strict';
const T = window.THREE, S = window.SQUAD; if (!T || !S) return;
/* text back to numbers: see man/pack.py for the other half */
const AB = new Int16Array(128).fill(-1); { let n = 0; for (let c = 33; c < 127; c++) if (c !== 34 && c !== 92 && c !== 60) AB[c] = n++; AB[0] = n; }
const K = AB[0], N1 = K - 1; function un(s, w, prev) { const v = []; for (let i = 0; i < s.length; i++) { let q = AB[s.charCodeAt(i)]; if (q === N1) { q = N1 - 3 + AB[s.charCodeAt(i + 1)] * K * K + AB[s.charCodeAt(i + 2)] * K + AB[s.charCodeAt(i + 3)]; i += 3; } v.push(q & 1 ? -(q + 1) / 2 : q / 2); }
  const n = v.length / w, o = new Int32Array(v.length); for (let k = 0; k < w; k++) { let a = 0; for (let i = 0; i < n; i++) { a += v[k * n + i]; o[i * w + k] = a; } } if (prev) for (let i = 0; i < o.length; i++) o[i] += prev[i]; return o; }
const unoct = (a, q, out, at) => { for (let i = 0; i < a.length / 2; i++) { let x = a[i * 2] / q, y = a[i * 2 + 1] / q; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = t; } const l = Math.hypot(x, y, z) || 1; out[at + i * 3] = x / l; out[at + i * 3 + 1] = y / l; out[at + i * 3 + 2] = z / l; } };
const n0 = S.n, B0 = { uv: un(S.uv, 2), part: un(S.part, 1), si: un(S.si, 4), sw: un(S.sw, 4), ix: un(S.ix, 3), il: un(S.il, 3) }, R0 = { p: un(S.looks[0].p, 3), nm: un(S.looks[0].nm, 2), ao: un(S.looks[0].ao, 1), z: un(S.looks[0].z, 1) }, geos = [];
function geo(i) { if (geos[i]) return geos[i]; const L = S.looks[i], h = L.h, n = n0 + (h ? h.n : 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), A = new Float32Array(n * 3), SI = new Uint8Array(n * 4), SW = new Float32Array(n * 4);
  const c = i ? { p: un(L.p, 3, R0.p), nm: un(L.nm, 2, R0.nm), ao: un(L.ao, 1, R0.ao), z: un(L.z, 1, R0.z) } : R0; for (let k = 0; k < n0 * 3; k++) P[k] = c.p[k] / 4096; unoct(c.nm, 63, N, 0); for (let k = 0; k < n0 * 2; k++) U[k] = B0.uv[k] / 8191; for (let k = 0; k < n0; k++) { A[k * 3] = B0.part[k]; A[k * 3 + 1] = c.ao[k] / 40; A[k * 3 + 2] = c.z[k] / 63; let s = 0; for (let j = 0; j < 4; j++) s += B0.sw[k * 4 + j]; for (let j = 0; j < 4; j++) { SI[k * 4 + j] = B0.si[k * 4 + j]; SW[k * 4 + j] = B0.sw[k * 4 + j] / s; } }
  let ix = B0.ix, il = B0.il; if (h) { const p = un(h.p, 3), a = un(h.ao, 1), u = un(h.uv, 2), w = un(h.w, 1), cz = un(h.z, 1), join = (b, t) => { const q = un(t, 3), o = new Uint16Array(b.length + q.length); o.set(b); for (let k = 0; k < q.length; k++) o[b.length + k] = q[k] + n0; return o; }; for (let k = 0; k < h.n * 3; k++) P[n0 * 3 + k] = p[k] / 2048; unoct(un(h.nm, 2), 31, N, n0 * 3); for (let k = 0; k < h.n * 2; k++) U[n0 * 2 + k] = u[k] / 4095; for (let k = 0; k < h.n; k++) { const m = n0 + k; A[m * 3] = 5; A[m * 3 + 1] = a[k] / 20; A[m * 3 + 2] = cz[k] / 20; SI[m * 4] = 3; SI[m * 4 + 1] = 2; SW[m * 4 + 1] = w[k] / 20; SW[m * 4] = 1 - w[k] / 20; } ix = join(ix, h.ix); il = join(il, h.il); }
  const at = { position: new T.BufferAttribute(P, 3), normal: new T.BufferAttribute(N, 3), uv: new T.BufferAttribute(U, 2), aX: new T.BufferAttribute(A, 3), skinIndex: new T.BufferAttribute(SI, 4), skinWeight: new T.BufferAttribute(SW, 4) }, mk = q => { const g = new T.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new T.BufferAttribute(q instanceof Uint16Array ? q : Uint16Array.from(q), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.4); return g; };
  return geos[i] = [mk(ix), mk(il)]; }
/* tint of the skin picture, hair colour, how much beard */
const LOOK = [[[1.45, 1.38, 1.3], '#120d0b', .75], [[.9, .82, .78], '#6b4423', 0], [[.88, .8, .76], '#4a2413', .9], [[1.42, 1.3, 1.22], '#0f0c0b', .12], [[.8, .7, .62], '#120e0c', .4], [[.86, .77, .72], '#b08d58', 0], [[1.15, 1.08, 1.02], '#0d0b0a', 1], [[.86, .77, .7], '#2f2015', .6], [[1.7, 1.5, 1.36], '#17110d', .3], [[.86, .76, .68], '#14100e', 0], [[.86, .76, .71], '#4d4136', .25]], BOOT = ['#f5f5f0', '#17191c', '#ff5b1f', '#d9ff4a', '#2f7fe0'];
const texs = {}, px = (r, g, b, a) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, T.RGBAFormat); t.needsUpdate = true; return t; }, SOFT = px(178, 132, 108, 255), NONE = px(150, 150, 150, 0), FLAT = px(128, 128, 255, 255), wait = [];
const load = (f, u, k) => { const q = texs[f]; if (q && q.done) { u[k].value = q.t; return; } if (q) { q.on.push([u, k]); return; } const o = texs[f] = { on: [[u, k]] }; wait.push(new Promise(r => { const url = 'tex/' + f + '.webp', put = (src, bad) => new T.TextureLoader().load(src, t => { t.anisotropy = 4; o.t = t; o.done = true; o.on.forEach(([a, b]) => { a[b].value = t; }); if (src !== url) URL.revokeObjectURL(src); r(); }, undefined, bad);
    const go = n => { const bad = () => n ? setTimeout(() => go(n - 1), 900) : r(); fetch(url).then(q => { if (!q.ok) throw 0; return q.blob(); }).then(b => put(URL.createObjectURL(b), bad)).catch(() => put(url, bad)); }; go(3); })); };
const FN = `
uniform vec3 uShirt,uShorts,uTrim,uSkin,uHair,uSock,uBoot,uBelt,uYokeA,uYokeB;uniform float uRef,uGlove,uBand,uYoke,uSide,uBeard,uVest;uniform vec2 uSh,uEyeC,uBrow;uniform sampler2D uNum,tSkin,tKit,tFold,uCity;varying vec3 vB;varying vec3 vA;varying vec2 vU;
float hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ed(float a,float v){float w=fwidth(v)*.75+1e-5;return smoothstep(a-w,a+w,v);}
vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012522878;}
/* hair cards thin out with distance unless the cut-off follows the size on screen */
float thick(vec2 u){vec2 a=dFdx(u)*2048.,b=dFdy(u)*2048.;return 1.+.38*clamp(.5*log2(max(max(dot(a,a),dot(b,b)),1.)),0.,5.);}
vec4 dress(vec3 p,out float ro,out float cl,out float sk){
 int k=int(vA.x+.5);float ax=abs(p.x);float q=(ax-uSh.x)*.5-(p.y-uSh.y)*.866;vec3 c;float al=1.;ro=.8;cl=0.;sk=0.;
 if(k==0){
  vec3 t=lin(texture2D(tSkin,vU).rgb);c=min(t*uSkin,vec3(.95));ro=.56;sk=1.;
  if(p.y>uSh.y-.02&&ax<.16){float n1=vn(vec3(p.x*300.,p.y*70.,p.z*110.));float s=max(0.,-vA.z);c=mix(c,uHair*(.4+.7*n1),smoothstep(.12,.8,s*(.55+.75*n1))*.95);float g=vn(p*vec3(620.))*.6+vn(p*vec3(300.))*.4;float b=smoothstep(.12,.75,max(0.,vA.z)*(.72+.5*g));c=mix(c,uHair*(.55+.6*g),b*uBeard*(.5+.45*g));ro=mix(ro,.78,b*uBeard);ro-=.07*smoothstep(.0,-.05,p.z+.11);}
  if(p.y<.7&&ax<.3){float so=1.-ed(.318,p.y);float band=ed(.285,p.y)*(1.-ed(.303,p.y));vec3 s=mix(uSock,uTrim,band*step(uRef,.5));s*=.93+.07*sin(p.y*900.)*step(.03,1.-fwidth(p.y)*140.);c=mix(c,s,so);cl=so;sk=1.-so;ro=mix(ro,.86,so);}
  if(p.y<1.3&&p.y>.75){float gl=ed(.505,q)*uGlove;float cuff=ed(.505,q)*(1.-ed(.535,q));vec3 g=mix(uTrim*.92,uShirt*.5,cuff);c=mix(c,g,gl);cl=mix(cl,.6,gl);ro=mix(ro,.62,gl);sk*=1.-gl;float wb=ed(.47,q)*(1.-ed(.5,q))*step(p.x,0.)*step(uRef,.5);c=mix(c,uTrim*.9,wb);sk*=1.-wb;}
 }else if(k==1){
  float arm=smoothstep(uSh.x-.04,uSh.x+.05,ax-max(0.,1.2-p.y)*.35);float y=1.03+(p.y-1.03)*.49/(uSh.y-1.03);float x=ax*.24/uSh.x;c=uShirt;cl=1.;
  float side=ed(.175,x)*(1.-ed(1.42,y))*(1.-step(.5,arm));c=mix(c,uTrim,side*.9*step(uRef,.5)*uSide);
  if(uYoke>.5){float m=max(smoothstep(.3,.5,arm),ed(0.,x-.115-(1.57-y)*.62)*ed(1.3,y));float u=y*1.15+x*.75+sin(x*46.+p.z*9.)*.006,v=x*1.1-y*.5+p.z*.35;float barb=abs(fract(u*27.)-.5);float cut=abs(fract(v*13.+floor(u*27.)*.37)-.5);float ln=max(1.-ed(.17,barb),(1.-ed(.05,cut))*.85);c=mix(c,mix(uYokeA,uYokeB,ln),m);}
  if(uRef>.5)c=mix(vec3(.9),vec3(.02),step(.5,fract((arm>.4?q*9.:p.x*9.)+.25)));
  float bv=step(-.02,p.z);if(uVest>.5){vec2 w=vec2(mix(p.x,-p.x,1.-bv)/.44+.5,(y-1.035)/.225);if(w.y<1.&&w.x>0.&&w.x<1.)c=mix(c,vec3(.072,.07,.078),texture2D(uCity,w).a);}
  float tr=max(ed(.83,vA.z),ed(.8,-vA.z));c=mix(c,uRef>.5?vec3(.02):uTrim*(uVest>.5?mix(.6,1.,ed(1.47,y)):1.),tr);
  if(uVest>.5){float e=ed(.3,arm)*(1.-ed(.52,arm));c=mix(c,uTrim*mix(.6,1.,ed(1.47,y)),e);if(arm>.52){if(q>.098)al=0.;c=min(lin(texture2D(tSkin,vec2(.726,.945)).rgb)*uSkin,vec3(.95));cl=0.;sk=1.;ro=.56;}}
  float bk=step(-.02,p.z);vec2 uv=(vec2(mix(p.x,-p.x,1.-bk),y)-vec2(0.,mix(1.325,1.335,bk)))/mix(.235,.27,bk)+.5;if(uRef<.5&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.&&arm<.5){vec4 t=texture2D(uNum,uv);c=mix(c,t.rgb*t.rgb,clamp(t.a*1.03-.03,0.,1.));}
 }else if(k==2){c=uShorts;cl=1.;ro=.82;c=mix(c,uTrim,(1.-ed(.684,p.y))*step(uRef,.5)*uSide);}
 else if(k==3){c=uBelt;ro=.42;float b=1.-ed(.027,ax);c=mix(c,vec3(.5),b*step(p.z,0.));}
 else if(k==4){vec3 t=texture2D(tKit,vU).rgb;float l=dot(t,vec3(.3,.6,.1));c=mix(uBoot*(.35+2.2*l),vec3(.92)*pow(l*1.25,1.6),smoothstep(.3,.5,l));ro=.45;float so=1.-ed(.018,p.y);c=mix(c,vec3(.03),so);}
 else if(k==5&&vA.z>.1){float g=vn(p*vec3(210.))*.6+vn(p*vec3(430.))*.4;al=smoothstep(.34,.5,vA.z+(g-.5)*.14);c=uHair*(.35+1.5*g*g);ro=.92;}
 else if(k==5){vec4 t=texture2D(tKit,vU);al=t.a*thick(vU);float l=t.r;c=uHair*(.2+1.35*l*l*l+.3*l);ro=.74;}
 else if(k==6){vec3 t=lin(texture2D(tKit,vU+uEyeC).rgb);c=t*mix(.3,.62,vA.y);ro=.12;}
 else if(k==7){vec4 t=texture2D(tKit,vU+uBrow);al=t.a*.82*thick(vU);c=mix(uHair*.8,uSkin*.12,.35);ro=.85;}
 else{vec4 t=texture2D(tKit,vU);al=t.a*.9;c=vec3(.012);}
 return vec4(c,al);}
`;
function material(b) { const u = b.u, m = new T.MeshStandardMaterial({ skinning: true, roughness: .8, metalness: 0, side: T.DoubleSide }); m.extensions = { derivatives: true }; m.u = u; m.alphaToCoverage = true; m.shadowSide = T.FrontSide;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aX;uniform float uVest;uniform vec2 uSh;varying vec3 vB;varying vec3 vA;varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;vA=aX;vU=uv;if(uVest>.5&&abs(aX.x-1.)<.5){float m=smoothstep(uSh.x-.005,uSh.x+.05,abs(position.x)-max(0.,1.2-position.y)*.35);float q=(abs(position.x)-uSh.x)*.5-(position.y-uSh.y)*.866;transformed-=normal*(.012+.013*smoothstep(.02,.09,q))*m;}').replace('#include <project_vertex>', `#include <project_vertex>
{float d=-mvPosition.z,k=aX.x,e=min(.012,d*d*.00004)*(k>5.5&&k<6.5?1.:k>4.5?-.7:0.);float z=mvPosition.z-e;gl_Position.z=(projectionMatrix[2][2]*z+projectionMatrix[3][2])/(-z)*gl_Position.w;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FN).replace('#include <map_fragment>', 'float dRo,dCl,dSk;diffuseColor=dress(vB,dRo,dCl,dSk);float aa=(diffuseColor.a-.42)/max(fwidth(diffuseColor.a),.0001)+.5;if(aa<=0.)discard;diffuseColor.a=min(aa,1.);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dRo;')
      .replace('#include <normal_fragment_maps>', `{int k=int(vA.x+.5);vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        if((k==1||k==2)&&dSk<.5){vec3 t=texture2D(tFold,vU).xyz*2.-1.;vec2 a=dFdx(vU),b=dFdy(vU);float dt=a.x*b.y-a.y*b.x;if(abs(dt)>1e-14){vec3 S=(dx*b.y-dy*a.y)*sign(dt),R=(dy*a.x-dx*b.x)*sign(dt);float l=max(dot(S,S),dot(R,R));if(l>0.)normal=normalize(normal*t.z+(S*t.x+R*t.y)*inversesqrt(l)*2.*(gl_FrontFacing?1.:-1.));}}
        vec3 q=vB;float n=(vn(q*vec3(17.,8.,17.)+3.)*.62+vn(q*vec3(38.,20.,38.))*.24)*dCl*.007+(vn(q*420.)*.00009+vn(q*190.)*.00012)*dSk+(k==5&&vA.z>.1?vn(q*210.)*.0035:0.);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dd=dot(dx,r1);vec3 gr=sign(dd)*(dFdx(n)*r1+dFdy(n)*r2);normal=normalize(abs(dd)*normal-gr);}`)
      .replace('#include <aomap_fragment>', 'float ao=mix(.38,1.,vA.y);reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(.6,1.,ao);reflectedLight.indirectSpecular*=ao;float fr=1.-saturate(dot(normalize(vViewPosition),normal));reflectedLight.indirectDiffuse+=diffuseColor.rgb*pow(fr,3.)*.5*ao;reflectedLight.directDiffuse+=dSk*diffuseColor.rgb*vec3(.10,.018,.008)*ao;'); };
  m.customProgramCacheKey = () => 'squad1'; return m; }
/* gives an athlete one of the eleven bodies: joints where this person's joints are, colours, textures */
function wear(b, i, u) { const w = i % 11, L = S.looks[w], B = b.bone, C = c => new T.Color(c).convertSRGBToLinear(), l = LOOK[w]; b.man = L; b.u = u; const add = (k, v) => { u[k] = { value: v }; };
  B.armL.position.set(L.sh[0], L.sh[1] - 1.36, L.sh[2]); B.armR.position.set(-L.sh[0], L.sh[1] - 1.36, L.sh[2]); B.head.position.set(0, L.head[1] - 1.36, L.head[2]); b.shY = L.sh[1] - 1.36;
  add('uSh', new T.Vector2(-L.sh[0], L.sh[1])); add('uEyeC', new T.Vector2(L.eye[0], L.eye[1])); add('uBrow', new T.Vector2(L.brow[0], L.brow[1])); add('tSkin', SOFT); add('tKit', NONE); add('tFold', FLAT); load(L.skin, u, 'tSkin'); load('kit', u, 'tKit'); load('folds', u, 'tFold');
  u.uSkin.value.setRGB(l[0][0], l[0][1], l[0][2]); u.uHair.value.copy(C(l[1])); u.uBeard.value = l[2]; u.uBoot.value.copy(C(BOOT[(i * 3) % 5])); u.uGlove.value = i % 10 ? 1 : 0; b.geo = geo(w); const m = b.mat = material(b); return new T.SkinnedMesh(b.geo[1], m); }
/* the fine mesh when somebody is close enough to see it, the light one otherwise */
function detail(b, cam, near) { if (!b.geo) return; const d = b.g.position.distanceTo(cam.position) * Math.tan(cam.fov * .00873) * 2.2, g = b.geo[d < near ? 0 : 1]; if (b.mesh.geometry !== g) b.mesh.geometry = g; }
window.Man = { wear, detail, ready: () => Promise.all(wait), looks: S.looks };
})();
