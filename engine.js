/* Play engine for 5v5 flag football (IFAF 2023 rules as used by BAFA).
   No drawing here: the same code runs the 3D match, the background simulations and the tests.
   Field: x is across (-12.5 to 12.5), y is upfield from the offence's own goal line (0) to the goal line they attack (50). Yards and seconds. */
(function (root) {
'use strict';
const DT = 1 / 30, HW = 12.5, GOAL = 50, MID = 25, BACK = 60, G = 10.7;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = (a, b) => Math.sqrt(a * a + b * b);
/* cutting: how much a corner costs, the drive out of it and for how long, how early the turn starts, and what a sharp cut costs a man defender */
const CUT = 2.1, OUT = 16, OUTT = .4, NR = .09, FLIP = .4, LATE = 8, BITE = .3, TURN = .14, RUN = .96, KEEP = 4.2, READ = 1.4, DEEP = 5.8, OPEN = 2.7, ROT = 1.7, FOOL = .5, HOLD = .2, TURNED = 1.7;
function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- Formations: C and QB are fixed; X, Y and Z move ---------- */
const FORMATIONS = {
  spread: { name: 'Spread', X: [-10.5, -.5], Y: [-5, -1], Z: [10.5, -.5] },
  twins:  { name: 'Twins right', X: [-10.5, -.5], Y: [5.2, -1], Z: [10.5, -.5] },
  trips:  { name: 'Trips right', X: [3.6, -1], Y: [7, -1], Z: [10.8, -.5] },
  bunch:  { name: 'Bunch right', X: [4.4, -1.6], Y: [6, -.5], Z: [7.6, -1.6] },
  stack:  { name: 'Stacks', X: [-8, -.5], Y: [-8, -2.3], Z: [8, -.5] },
  back:   { name: 'Back beside QB', X: [-10.5, -.5], Y: [-2.4, -5.2], Z: [10.5, -.5] },
  tight:  { name: 'Tight slots', X: [-4, -1], Y: [4, -1], Z: [9.5, -.5] },
};
/* ---------- Routes: [toward own sideline, upfield] from the start spot. end: go = keep running, sit = settle ---------- */
const ROUTES = {
  go:      { name: 'Go', d: 0, f: () => [[0, 34]], end: 'go' },
  hitch:   { name: 'Hitch', d: 5, f: d => [[0, d], [-.6, d - 1.2]], end: 'sit' },
  comeback:{ name: 'Comeback', d: 11, f: d => [[0, d], [2.2, d - 2]], end: 'sit' },
  slant:   { name: 'Slant', d: 3, f: d => [[0, d], [-9, d + 6], [-15, d + 9]], end: 'go' },
  out:     { name: 'Out', d: 5, f: d => [[0, d], [9, d]], end: 'go' },
  dig:     { name: 'In', d: 9, f: d => [[0, d], [-17, d]], end: 'go' },
  corner:  { name: 'Corner', d: 7, f: d => [[0, d], [7, d + 9]], end: 'go' },
  post:    { name: 'Post', d: 8, f: d => [[0, d], [-6, d + 11], [-8, d + 20]], end: 'go' },
  flat:    { name: 'Flat', d: 2, f: d => [[1.5, 1], [8, d]], end: 'go' },
  cross:   { name: 'Crosser', d: 5, f: d => [[-2.5, d], [-20, d + 1]], end: 'go' },
  wheel:   { name: 'Wheel', d: 0, f: () => [[3.6, .8], [5.4, 3.4], [5.8, 26]], end: 'go' },
  whip:    { name: 'Whip', d: 4, f: d => [[-2.6, d], [5.5, d + .6]], end: 'go' },
  sit:     { name: 'Sit', d: 5, f: d => [[0, d]], end: 'sit' },
  hitchgo: { name: 'Hitch and go', d: 5, f: d => [[0, d], [-.4, d - .7], [.8, d + 24]], end: 'go' },
  sluggo:  { name: 'Slant and go', d: 3, f: d => [[0, d], [-2.4, d + 2], [-1.6, d + 24]], end: 'go' },
  delay:   { name: 'Delay over middle', d: 5, f: d => [[0, d]], end: 'sit', wait: 1.1 },
};
/* ---------- Offence. p = passing order. h = hand-offs. run plays are barred on or inside the 5 ---------- */
const OFF = [
  { id: 'slantflat', n: 'Slant flat', f: 'spread', X: 'slant3', Y: 'flat2', Z: 'slant3', C: 'sit6', p: 'XYZC', t: 'Quick' },
  { id: 'stick', n: 'Stick', f: 'twins', X: 'slant3', Y: 'sit5', Z: 'go', C: 'flat2L', p: 'YCXZ', t: 'Quick' },
  { id: 'outs', n: 'Double outs', f: 'spread', X: 'out5', Y: 'sit6', Z: 'out5', C: 'hitch4', p: 'ZXYC', t: 'Quick' },
  { id: 'spacing', n: 'Spot bunch', f: 'bunch', X: 'flat2', Y: 'corner6', Z: 'sit5', C: 'cross4L', p: 'ZXYC', t: 'Quick' },
  { id: 'mesh', n: 'Mesh', f: 'twins', X: 'cross5', Y: 'cross4', Z: 'go', C: 'sit9', p: 'YXCZ', t: 'Cross' },
  { id: 'drive', n: 'Drive', f: 'twins', X: 'comeback10', Y: 'dig8', Z: 'cross3', C: 'flat2L', p: 'ZYCX', t: 'Cross' },
  { id: 'levels', n: 'Levels', f: 'trips', X: 'go', Y: 'dig9', Z: 'dig5', C: 'flat2L', p: 'ZYCX', t: 'Cross' },
  { id: 'smash', n: 'Smash', f: 'twins', X: 'dig9', Y: 'corner7', Z: 'hitch5', C: 'sit4L', p: 'YZXC', t: 'Medium' },
  { id: 'flood', n: 'Flood', f: 'twins', X: 'cross9', Y: 'out9', Z: 'go', C: 'flat2R', p: 'YCXZ', t: 'Medium' },
  { id: 'whips', n: 'Corner whip', f: 'stack', X: 'corner6', Y: 'whip4', Z: 'whip4', C: 'sit6', p: 'YZXC', t: 'Medium' },
  { id: 'verts', n: 'Four verticals', f: 'spread', X: 'go', Y: 'go', Z: 'go', C: 'go', p: 'YCXZ', t: 'Deep' },
  { id: 'postwheel', n: 'Post wheel', f: 'twins', X: 'dig8', Y: 'wheel', Z: 'post7', C: 'flat2L', p: 'ZYXC', t: 'Deep' },
  { id: 'hitchgo', n: 'Hitch and go', f: 'spread', X: 'hitchgo5', Y: 'flat2', Z: 'hitchgo5', C: 'sit5', p: 'ZXCY', t: 'Deep' },
  { id: 'leak', n: 'Centre delay', f: 'spread', X: 'go', Y: 'out6', Z: 'go', C: 'delay6', p: 'CYXZ', t: 'Medium' },
  { id: 'pashot', n: 'Play action shot', f: 'back', X: 'post8', Y: 'flat2', Z: 'comeback12', C: 'cross6R', p: 'XCZY', t: 'Deep', fake: 'Y' },
  { id: 'jet', n: 'Jet sweep', f: 'spread', X: 'go', Y: 'jet', Z: 'dig9', C: 'cross6L', p: '', t: 'Run', h: ['Y'], run: 1, jet: 'Y', lane: 9, QB: 'flat2L' },
  { id: 'draw', n: 'Back draw', f: 'back', X: 'go', Y: 'draw', Z: 'go', C: 'cross7L', p: '', t: 'Run', h: ['Y'], run: 1, lane: 5.5, QB: 'flat2L' },
  { id: 'reverse', n: 'Jet reverse', f: 'twins', X: 'rev', Y: 'jet', Z: 'go', C: 'cross6L', p: '', t: 'Run', h: ['Y', 'X'], run: 1, jet: 'Y', lane: 9, QB: 'wheelL' },
  { id: 'giveback', n: 'QB give and go', f: 'back', X: 'go', Y: 'draw', Z: 'dig10', C: 'cross6L', p: '', t: 'Run', h: ['Y', 'QB'], run: 1, lane: 7 },
  { id: 'jetpass', n: 'Jet pass', f: 'spread', X: 'cross8', Y: 'jet', Z: 'go', C: 'flat2R', p: 'ZQXC', t: 'Trick', h: ['Y'], jet: 'Y', QB: 'wheelL' },
  { id: 'throwback', n: 'QB throwback', f: 'back', X: 'post8', Y: 'draw', Z: 'dig9', C: 'cross6L', p: 'QXZC', t: 'Trick', h: ['Y'], QB: 'flat5L' },
  /* backward-pass plays */
  { id: 'dblpass', n: 'Double pass', free: 1, t: 'Trick', h: ['X'], v: 'p', run: 0, jet: null, fake: null, lane: 0, p: 'YZCQ', pos: { X: [-7, -1], Y: [-10.5, -0.5], Z: [10.5, -0.5] },
    r: { QB: { pts: [[5, -1], [2.8, 4.6]], end: 'go', wait: 0 }, C: { pts: [[0, 5], [-7, 5.7]], end: 'go', wait: 0 }, X: { pts: [[-8.3, -5.4]], end: 'go', wait: 0 }, Y: { pts: [[-11.5, -1.8], [-10.5, 30]], end: 'go', wait: 0.5 }, Z: { pts: [[9.9, 6.9], [4.1, 17.5], [1.1, 26.8]], end: 'go', wait: 0 } } },
  { id: 'flicker', n: 'Flea flicker', free: 1, t: 'Trick', h: ['Y','QB'], v: 'hp', run: 0, jet: null, fake: null, lane: 0, p: 'XZCY', pos: { X: [-10.5, -0.5], Y: [-2.4, -5.2], Z: [10.5, -0.5] },
    r: { QB: { pts: [], end: 'go', wait: 0 }, C: { pts: [[0, 5], [7, 6]], end: 'go', wait: 0 }, X: { pts: [[-10.5, 8], [-5, 18], [-3, 30]], end: 'go', wait: 0 }, Y: { pts: [[4, -3], [8, 2]], end: 'go', wait: 0 }, Z: { pts: [[10.5, 34]], end: 'go', wait: 0 } } },
  { id: 'crowsp', n: 'Crow special', free: 1, t: 'Trick', h: ['Y','X'], v: 'pp', run: 0, jet: null, fake: null, lane: 0, p: 'ZQC', pos: { X: [-6.4, -1.8], Y: [5.2, -1], Z: [8.9, -0.5] },
    r: { QB: { pts: [[-4, -1], [-8.3, 2.9], [-11, 20.1]], end: 'go', wait: 0 }, C: { pts: [[-0.3, 7.1], [7.5, 6.6]], end: 'go', wait: 0 }, X: { pts: [[1, -7]], end: 'go', wait: 0 }, Y: { pts: [[6.4, -6.2]], end: 'go', wait: 0 }, Z: { pts: [[10.4, 7.8], [4, 16]], end: 'go', wait: 0 } } },
  { id: 'thereback', n: 'There and back', free: 1, t: 'Trick', h: ['Y','QB'], v: 'pp', run: 0, jet: null, fake: null, lane: 0, p: 'CZXY', pos: { X: [-10.5, -0.5], Y: [5.2, -1], Z: [10.6, -1.3] },
    r: { QB: { pts: [], end: 'go', wait: 0 }, C: { pts: [[0.1, 4.7], [-7.7, 2.5]], end: 'go', wait: 0 }, X: { pts: [[-8.9, 7.7], [-5.9, 17.5], [-3, 30]], end: 'go', wait: 0 }, Y: { pts: [[7.4, -5.4], [8, -3], [9.2, 5.6]], end: 'go', wait: 0 }, Z: { pts: [[8, 13.5], [8, 10]], end: 'sit', wait: 0 } } },
  { id: 'potato', n: 'Hot potato', free: 1, t: 'Trick', h: ['Y','X','QB'], v: 'ppp', run: 0, jet: null, fake: null, lane: 0, p: 'CZYX', pos: { X: [-6.5, -4.2], Y: [5, -4], Z: [10.6, -1.3] },
    r: { QB: { pts: [], end: 'go', wait: 0 }, C: { pts: [[-1.5, 5.3], [11.5, 6.2]], end: 'go', wait: 0 }, X: { pts: [[-5, -7.4], [-8.5, 2.4], [-8, 12]], end: 'go', wait: 0 }, Y: { pts: [[7, -5.6], [7.6, 1.2]], end: 'go', wait: 0 }, Z: { pts: [[10.5, 10], [1.8, 19.8], [-0.4, 28.7]], end: 'go', wait: 0 } } },
  { id: 'revpitch', n: 'Reverse pitch', free: 1, t: 'Trick', h: ['Y','X'], v: 'hp', run: 1, jet: 'Y', fake: null, lane: 4, p: '', pos: { X: [-9, -2], Y: [5.2, -1], Z: [10.9, -0.5] },
    r: { QB: { pts: [[-4, -1], [-8.7, 3.1]], end: 'go', wait: 0 }, C: { pts: [[-0.6, 7.4], [-8.4, 8.8]], end: 'go', wait: 0 }, X: { pts: [[-5, -6.4], [3, 0]], end: 'go', wait: 0 }, Y: { pts: [[-6, -4], [-10, -1.5]], end: 'go', wait: 0 }, Z: { pts: [[11.5, 34]], end: 'go', wait: 0 } } },
  { id: 'revpass', n: 'Reverse pass', free: 1, t: 'Trick', h: ['Y','X'], v: 'hp', run: 0, jet: 'Y', fake: null, lane: -9, p: 'CQZ', pos: { X: [-4.6, -0.5], Y: [6.4, -1.1], Z: [9.2, -0.9] },
    r: { QB: { pts: [[5, -3], [3.9, 6.2], [8, 20]], end: 'go', wait: 0 }, C: { pts: [[2.3, 7], [10.9, 8.3]], end: 'go', wait: 0 }, X: { pts: [[-1.9, -5.4]], end: 'go', wait: 0 }, Y: { pts: [[-6, -4], [-10, -1.5]], end: 'go', wait: 0 }, Z: { pts: [[5.4, 32.7]], end: 'go', wait: 0 } } },
  /* end of backward-pass plays */
];
/* ---------- Defence: five jobs each ---------- */
const ZONES = { /* x, depth, half width, shallow, deep */
  flatL: [-9, 4.8, 4.6, 0, 15], hookL: [-4, 6, 4.4, 0, 15], hookM: [0, 6, 5.4, 0, 15], hookR: [4, 6, 4.4, 0, 15], flatR: [9, 4.8, 4.6, 0, 15],
  underL: [-6, 5.5, 6.6, 0, 15], underR: [6, 5.5, 6.6, 0, 15],
  halfL: [-6, 12.5, 7.5, 6, 60], halfR: [6, 12.5, 7.5, 6, 60], deepL: [-8.6, 12.5, 4.8, 6, 60], deepM: [0, 13, 7, 6, 60], deepR: [8.6, 12.5, 4.8, 6, 60],
  wallA: [-9.2, 6.5, 4.2, 0, 60], wallB: [-3.1, 6.5, 4.2, 0, 60], wallC: [3.1, 6.5, 4.2, 0, 60], wallD: [9.2, 6.5, 4.2, 0, 60],
};
const JOBS = { blitz: 'Blitz', delay: 'Delayed blitz', fake: 'Fake blitz, drop', man1: 'Man: far left', man2: 'Man: inside left', man3: 'Man: inside right', man4: 'Man: far right',
  flatL: 'Flat left', hookL: 'Hook left', hookM: 'Middle hook', hookR: 'Hook right', flatR: 'Flat right', underL: 'Under left', underR: 'Under right',
  halfL: 'Deep half left', halfR: 'Deep half right', deepL: 'Deep third left', deepM: 'Deep middle', deepR: 'Deep third right', wallA: 'Wall far left', wallB: 'Wall left', wallC: 'Wall right', wallD: 'Wall far right' };
const DEF = [
  { id: 'man0', n: 'Man blitz', j: ['man1', 'man2', 'blitz', 'man3', 'man4'], t: 'Man', b: 1 },
  { id: 'man1', n: 'Man free', j: ['man1', 'man2', 'deepM', 'man3', 'man4'], t: 'Man', b: 0 },
  { id: 'robber', n: 'Fake blitz robber', j: ['man1', 'man2', 'fake', 'man3', 'man4'], t: 'Man', b: 0 },
  { id: 'combo', n: 'Combo corners', j: ['man1', 'hookM', 'blitz', 'deepM', 'man4'], t: 'Mix', b: 1 },
  { id: 'c2b', n: 'Cover 2 blitz', j: ['underL', 'halfL', 'blitz', 'halfR', 'underR'], t: 'Zone', b: 1 },
  { id: 'c3b', n: 'Cover 3 blitz', j: ['deepL', 'hookM', 'blitz', 'deepM', 'deepR'], t: 'Zone', b: 1 },
  { id: 'c1z', n: '3-1 zone blitz', j: ['flatL', 'hookM', 'blitz', 'deepM', 'flatR'], t: 'Zone', b: 1 },
  { id: 'c2', n: '3-2 zone, no rush', j: ['flatL', 'halfL', 'hookM', 'halfR', 'flatR'], t: 'Zone', b: 0 },
  { id: 'prevent', n: 'Prevent', j: ['deepL', 'underL', 'deepM', 'underR', 'deepR'], t: 'Zone', b: 0 },
  { id: 'dbl', n: 'Double blitz zone', j: ['underL', 'blitz', 'deepM', 'blitz', 'underR'], t: 'Pressure', b: 2 },
  { id: 'dblman', n: 'Double blitz man', j: ['man1', 'blitz', 'manI', 'blitz', 'man4'], t: 'Pressure', b: 2 },
  { id: 'delayed', n: 'Delayed blitz', j: ['flatL', 'halfL', 'delay', 'halfR', 'flatR'], t: 'Pressure', b: 1 },
  { id: 'wall', n: 'Goal line wall', j: ['wallA', 'wallB', 'blitz', 'wallC', 'wallD'], t: 'Zone', b: 1 },
  /* inverts. a is where they line up, so what they show, and j is what they really do. Going to the strong side (s) means the side with more receivers: written here for strong right, and mirrored when it's the left */
  { id: 'invert', n: 'Strong invert', k: 'Safety down, corner back', w: 'Strong safety drops short, strong corner goes deep', a: ['flatL', 'halfL', 'blitz', 'halfR', 'flatR'], j: ['underL', 'halfL', 'blitz', 'underR', 'halfR'], t: 'Invert', b: 1, s: 1 },
  { id: 'invert2', n: 'Double invert', k: 'Both sides swap over', w: 'Both safeties drop short, both corners go deep', a: ['flatL', 'halfL', 'blitz', 'halfR', 'flatR'], j: ['halfL', 'underL', 'blitz', 'underR', 'halfR'], t: 'Invert', b: 1 },
  { id: 'sky', n: 'Cover 3 sky', k: 'One down, three deep', w: 'Strong safety drops short, the other three go deep', a: ['flatL', 'halfL', 'blitz', 'halfR', 'flatR'], j: ['deepL', 'deepM', 'blitz', 'underR', 'deepR'], t: 'Invert', b: 1, s: 1 },
  { id: 'swap', n: 'Middle swap', k: 'Safety and middle swap', w: 'The middle man goes deep and the safety drops in front', a: ['flatL', 'hookM', 'blitz', 'deepM', 'flatR'], j: ['flatL', 'deepM', 'blitz', 'hookM', 'flatR'], t: 'Invert', b: 1 },
  { id: 'roll', n: 'Roll strong', k: 'One deep turns into two', w: 'Shows one man deep, ends up with two', a: ['flatL', 'hookM', 'blitz', 'deepM', 'flatR'], j: ['underL', 'underR', 'blitz', 'halfL', 'halfR'], t: 'Invert', b: 1, s: 1 },
  { id: 'bail', n: 'Show man, play zone', k: 'Man look, two drop deep', w: 'Looks like man. The corners drop deep at the snap', a: ['man1', 'man2', 'blitz', 'man3', 'man4'], j: ['halfL', 'underL', 'blitz', 'underR', 'halfR'], t: 'Invert', b: 1 },
  { id: 'fakeinv', n: 'Fake blitz invert', k: 'Blitz look, then all drop', w: 'The blitzer drops, the safeties come short, the corners go deep', a: ['flatL', 'halfL', 'fake', 'halfR', 'flatR'], j: ['halfL', 'flatL', 'fake', 'flatR', 'halfR'], t: 'Invert', b: 0 },
];
/* drawn by hand: at is where each one lines up (from the man himself, for somebody in man) and z is the middle of the area he covers, both across and upfield from the ball, or null to go by the job. How wide an area is depends on how many share the work */
const over = p => p && [-p[0], p[1]], zoneAt = (c, deeps, shorts) => c[1] > 9 ? [c[0], Math.min(15, c[1]), deeps === 1 ? 13 : deeps === 2 ? 7.5 : 5, 6, 60] : [c[0], Math.max(2.5, c[1]), shorts < 3 ? 6.6 : shorts < 4 ? 5.4 : 4.5, 0, 15];
const OTHER = { man1: 'man4', man2: 'man3', man3: 'man2', man4: 'man1', wallA: 'wallD', wallB: 'wallC', wallC: 'wallB', wallD: 'wallA' }, other = j => OTHER[j] || j.replace(/[LR]$/, c => c === 'L' ? 'R' : 'L');
/* a call that goes to the strong side, turned round when that's the left */
const facing = (d, sx) => d.s && sx.reduce((n, x) => n + (x > 1 ? 1 : x < -1 ? -1 : 0), 0) < 0 ? Object.assign({}, d, { j: d.j.map(other).reverse(), a: d.a && d.a.map(other).reverse(), at: d.at && d.at.map(over).reverse(), z: d.z && d.z.map(over).reverse(), s: 0 }) : d;
JOBS.manI = 'Man: slot receiver';

const parseRoute = s => { const m = /^([a-z]+)(\d+)?([LR])?$/.exec(s) || []; return { k: m[1], d: m[2] ? +m[2] : null, s: m[3] || '' }; };
const leaves = o => o.sn ? !(o.h && o.h[o.h.length - 1] === 'QB') : !!(o.h && o.h.length && o.h[o.h.length - 1] !== 'QB'); // the quarterback gives the ball up for good, so becomes a receiver
/* a play's exchanges run in order: h says who gets the ball, v says how, h for a hand-off and p for a backward pass */
const viaOf = o => (o.h || []).map((_, i) => (o.v || '')[i] === 'p' ? 'p' : 'h').join('');
/* where each backward pass is caught, in yards from the ball. Always level with the thrower or behind, or it would be a forward pass */
function spots(o, L) {
  const V = viaOf(o), out = []; let y = o.sn ? L[o.sn].y : -5.2, x = o.sn ? L[o.sn].x : 0;
  (o.h || []).forEach((k, i) => {
    if (V[i] !== 'p') { out.push(null); y = Math.min(y, -4.9); return; }
    const l = L[k], q = l.pit, w = L.ct && L.ct[i]; let s = w ? [clamp(w[0], -11.6, 11.6), Math.min(w[1], y - .3)] /* somebody has said where */ : k === 'QB' && o.sn && !i ? [clamp(l.sx, -11.6, 11.6), Math.min(l.sy, y - .3)] /* the quarterback waits for it where he lines up */ : q && q[1] <= y + 1.2 ? [q[0], Math.min(q[1], y - .3)] : k === 'QB' ? [-(Math.sign(x) || 1) * 1.1, y - .9] : [clamp(l.sx * .88, -11, 11), y - .6];
    s[1] = Math.max(s[1], -11); out.push(s); x = s[0]; y = s[1];
  });
  return out;
}
function lineup(o, flip) { // start spots and route points relative to the line of scrimmage
  if (o.free) return drawn(o, flip);
  const F = FORMATIONS[o.f], m = flip ? -1 : 1, out = {};
  out.QB = { x: 0, y: -5.2, pts: [], end: 'sit', wait: 0 };
  for (const k of ['C', 'X', 'Y', 'Z']) {
    const s = k === 'C' ? [0, -.4] : F[k], r = parseRoute(o[k]);
    let side = r.s === 'L' ? -1 : r.s === 'R' ? 1 : s[0] < -.01 ? -1 : 1, x = s[0], y = s[1], pts = [], end = 'go', wait = 0;
    const R = ROUTES[r.k];
    if (R) { pts = R.f(r.d == null ? R.d : r.d).map(q => [x + side * q[0], q[1]]); end = R.end; wait = R.wait || 0; }
    out[k] = { x: x * m, y, sx: x * m, sy: y, pts: pts.map(q => [clamp(q[0], -11.7, 11.7) * m, q[1]]), end, wait, special: R ? '' : r.k };
    if (r.k === 'jet') { const dir = x < 0 ? 1 : -1; out[k].x = -dir * 3.6 * m; out[k].y = -4.2; out[k].jet = dir * m; }
  }
  if (leaves(o)) { const r = parseRoute(o.QB || 'flat2L'), R = ROUTES[r.k] || ROUTES.flat, side = r.s === 'R' ? 1 : -1; out.QB.pts = R.f(r.d == null ? R.d : r.d).map(q => [clamp(side * q[0], -11.7, 11.7) * m, q[1]]); out.QB.end = R.end; out.QB.wait = R.wait || 0; }
  if (o.run) { out.lane = (o.lane || 0) * m * (o.jet && F[o.jet][0] > 0 ? -1 : 1) * (o.h && o.h.length > 1 && o.jet ? -1 : 1); }
  return out;
}
/* a play drawn by hand: spots and route points are stored as they were drawn, in yards from the ball */
function drawn(o, flip) {
  const m = flip ? -1 : 1, out = {}, h = o.h || [], V = viaOf(o), cut = a => (a || []).map(q => [clamp(q[0], -11.7, 11.7) * m, q[1]]);
  out.lane = (o.lane || 0) * m; out.ct = o.ct && o.ct.map(q => q && [q[0] * m, q[1]]);
  for (const k of ['QB', 'C', 'X', 'Y', 'Z']) {
    const s = k === 'QB' ? o.sn && o.pos.QB || [0, -5.2] : k === 'C' ? [0, -.4] : o.pos[k], r = o.r[k] || { pts: [] }, dir = Math.sign((o.lane || 0) - s[0]) || 1, at = h.indexOf(k), gives = at >= 0 && h.lastIndexOf(k) < h.length - 1, sp = at >= 0 && V[at] === 'p' ? (k === 'QB' ? '' : 'pitch') : k !== 'QB' && h[0] === k ? (o.jet === k && -s[0] * dir > 4.4 ? 'jet' : 'draw') /* lined up too close for a jet: take it from where they stand */ : k !== 'QB' && at > 0 ? 'rev' : k === o.sn && !h.length ? 'snap' : '';
    const back = at >= 0 && V[at] === 'p' && !(o.ct && o.ct[at]) && k !== 'QB' && r.pts && r.pts.length && r.pts[0][1] < -3.4 ? 1 : 0; /* their first point is where they catch the backward pass */
    const q = out[k] = { x: s[0] * m, y: s[1], sx: s[0] * m, sy: s[1], pts: sp && !gives || k === 'QB' && !leaves(o) ? [] : k === o.sn && !h.length ? [] : cut(back ? r.pts.slice(1) : r.pts) /* whoever gives the ball back runs what was drawn */, pit: back ? cut(r.pts)[0] : null, end: r.pts && r.pts.length ? r.end || 'go' : 'sit', wait: r.wait || 0, special: sp }; if (r.end === 'stay') { q.end = 'sit'; if (at >= 0 && !o.run || gives || k === 'QB' && leaves(o) || k === o.sn && h.length) { q.pts = []; q.stay = 1; } } /* gives the ball up, then hangs about behind it to be thrown it back */
    if (sp === 'jet') { q.x = -dir * 3.6 * m; q.y = -4.2; q.jet = dir * m; }
    else if (o.mo && o.mo.k === k && !sp) { q.sx = o.mo.x * m; q.mot = Math.sign(s[0] - o.mo.x) * m; }
  }
  return out;
}
/* what sort of play it is, for a defence that gambles on one */
function kindOf(o) { if (o.run || o.h && o.h.length) return 'run'; const L = lineup(o, false), k = (o.p || 'X')[0], p = L[k === 'Q' ? 'QB' : k]; return p && p.pts.length && Math.max(...p.pts.map(q => q[1])) >= 9 ? 'deep' : 'short'; }
const isLegal = (o, los) => !(o.run && los >= GOAL - 5);

/* one player's ratings run from 1 to 10 and 5 is average. This turns them into what the engine uses */
const AVG = { spd: 1, hands: 1, rte: 0, thr: 1, cov: 0, pull: 1 };
/* raw: a card's own numbers out of 99, from FLAG UT. Bigger gaps than a squad's 1 to 10: somebody with 99 speed covers the ground about a fifth quicker than somebody with 60. mid is the match's middling speed, so low divisions don't run in treacle */
function skill(p) { if (!p) return AVG; if (p.raw) { const q = p.raw, e = k => clamp((q[k] - 72) / 27, -1.2, 1); return { spd: 1 + clamp((q.spd - (p.mid || 72)) * .0048, -.19, .15), hands: 1 + e('hands') * .1, rte: e('rte'), thr: 1 + e('thr') * .35, cov: e('cov'), pull: 1 + e('pull') * .2 }; } const e = k => (clamp(+p[k] || 5, 1, 10) - 5) / 5; return { spd: 1 + e('spd') * .07, hands: 1 + e('hands') * .08, rte: e('rte'), thr: 1 + e('thr') * .3, cov: e('cov'), pull: 1 + e('pull') * .16 }; }
const RAT = { qb: 1, spd: 1, hands: 1, blitz: 1, cov: 1, pull: 1 };

const BDOWN = 5.8, GIVE = .1; /* how far off a defender starts to break down, and how much ground he gives */
/* points a drive is worth by down and field position, every 2.5 yards. The quarterback decides with it. Same figures as ep.js, rounded */
const QV = [[1.15, 1.43, 1.82, 2.12, 2.4, 2.6, 2.82, 2.94, 3.17, 2.46, 2.67, 3.02, 3.33, 3.68, 3.94, 4.19, 4.46, 4.62, 4.71], [0.46, 0.74, 1.17, 1.57, 1.88, 2.16, 2.49, 2.75, 3.01, 1.46, 1.87, 2.18, 2.51, 2.98, 3.31, 3.61, 4.08, 4.41, 4.55], [-0.26, -0.02, 0.4, 0.77, 1, 1.35, 1.89, 2.3, 2.66, 0.47, 0.8, 0.88, 1.4, 1.9, 2.15, 2.55, 3.37, 3.84, 4.2], [-0.83, -0.78, -0.46, -0.19, -0.1, 0.15, 0.81, 1.27, 1.69, -0.43, -0.34, -0.27, 0.14, 0.66, 0.76, 0.89, 1.75, 2.29, 2.76]], Q0 = 1.15;
function qv(dn, y) { const a = QV[dn - 1], q = clamp(y / 2.5 - 1, 0, 18), i = Math.floor(q); return a[i] + (a[i === 8 || i === 18 ? i : i + 1] - a[i]) * (q - i); }
const PK = [.48, .28, .86, .12, .5]; /* a defender you send after the ball: chance of the pick when level with the receiver, for being first there, the same two for a swat, and how often a missed pick still knocks it loose */
const CR = 1.45, PB = .7; /* how near a defender must be to contest a catch, and how often he knocks it down */
const AC = 10, REA = .75; /* a defender's burst and reach, for judging how open a man is */
const SETL = 1, SETR = 2.4, SCR = 3; /* receivers after the route: settling, how far they may drift, and when they break off to help */
const WIND = .2; /* seconds from deciding to letting go */
const PLC = .5; /* how far from the middle of the target he puts it, away from the defender */
const HAND = .4; /* the ball leaves from the throwing shoulder, not the middle of his chest */
const SHO = .4, GATH = .9; /* the rusher's angle to the throwing shoulder, and how much he slows to gather */
const SG0 = .05, SG1 = .027, SG2 = .06; /* how far a throw strays: a little always, and more with distance */
const SINK = 10.5; /* once they're all this far past the line, the short men go with them */
const EYE = 3, HELP = 5, MIDW = .6, TOP = 3, STK = .6; /* zone play: pull of the quarterback's eyes, how far to go and help, splitting two men, cushion over the top, playing the sticks */
/* the odds of a catch by how open the man is (seconds the defender is late) and how far the throw, and of an interception. Measured from 40,000 random throws */
const CB = [.8513, .0008, .032, 14.2255, .646, .4131, 9.4168], IB = [.0101, .0242, .3944, 6.7966, .1203];
const odds = (m, d) => clamp(CB[0] - CB[1] * Math.max(0, d - 8) - CB[2] * Math.max(0, d - CB[3]), .08, .95) * (CB[4] + (1 - CB[4]) / (1 + Math.exp(-(m - CB[5]) * CB[6])));
const BW = -.3, TW = 1;
const WHD = 6.5;
const TA = .08, TB = .55, T0 = 1.4; /* how patient he is, in points */
function create(opt) {
  const S = { t: 0, live: true, los: opt.los, down: opt.down || 1, ltg: opt.ltg || (opt.los >= MID ? GOAL : MID), tryPts: opt.tryPts || 0, o: opt.o, d: opt.d, flip: !!opt.flip, ev: [], res: null, ctl: null, humanQB: false, fouls: opt.fouls !== false && !opt.street };
  /* street: full contact, no flags to pull and no fouls. Walls instead of touchlines. gb: which side has its gamebreaker on, O or D */
  const ST = opt.street || null; S.street = !!ST; S.gb = ''; S.loose = null;
  const rnd = S.rnd = rngOf(opt.seed == null ? (Math.random() * 1e9) | 0 : opt.seed);
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) / .7071; };
  const R = Object.assign({}, RAT, opt.rat), los = S.los, L = lineup(S.o, S.flip), TM = opt.team || {}, TO = TM.o || {}, TD = TM.d || [];
  const P = S.p = [];
  const add = (id, team, x, y, max, extra) => P.push(Object.assign({ i: P.length, id, team, x, y, vx: 0, vy: 0, max, acc: 13, stun: 0, cd: 0, wp: null, wi: 0, end: 'sit', wait: 0, juke: 0, jcd: 0, react: 0, special: '', k: AVG, mot: 0, sx: x, sy: y, jet: 0, job: '', z: null, man: null, hist: null, hx: null, hy: 0, hand: 0, ln: null, row: 0, imp: 0, held: false, vc: null, drive: 0, cut: -9, sharp: 0, flip: 0, late: 0, ph: 0, phT: 0, plant: 0, lev: 1, jump: 0, saw2: -9, lag: 0, gone: 0, sink: -1, bd: 0, bdT: 0, leap: 0, leapT: -9, whiff: 0, dive: 0, want: '', bite: 0, rot: 0, on: false, watch: false, saw: 0 }, extra));
  const sp = b => b * (1 + gauss() * .018);
  const kO = id => skill(TO[id]); let sk = kO('QB');
  add('QB', 'O', L.QB.x, los + L.QB.y, sp(6.6 * R.spd * sk.spd), { k: sk, wp: L.QB.pts.map(q => [q[0], Math.min(los + q[1], BACK - 1.2)]), end: L.QB.end, wait: L.QB.wait, stay: L.QB.stay || 0 });
  for (const k of ['C', 'X', 'Y', 'Z']) {
    const l = L[k]; sk = kO(k);
    add(k, 'O', l.x, los + l.y, sp((k === 'C' ? 7.4 : 7.95) * R.spd * sk.spd), { k: sk, acc: 17 * (1 + sk.rte * .25), wp: l.pts.map(q => [q[0], Math.min(los + q[1], BACK - 1.2)]), end: l.end, wait: l.wait, stay: l.stay || 0, special: l.special, sx: l.sx, sy: los + l.sy });
    if (l.jet) { const q = P[P.length - 1]; q.vx = l.jet * 5.2; q.jet = l.jet; }
    if (l.mot) { const q = P[P.length - 1]; q.vx = l.mot * 4; q.mot = l.mot; }
  }
  const elig = P.slice(1, 5).sort((a, b) => a.sx - b.sx || a.sy - b.sy);
  const slot = P.slice(2, 5).sort((a, b) => Math.abs(a.sx) - Math.abs(b.sx))[0];
  if (S.d.s) S.d = facing(S.d, elig.map(r => r.sx));
  const deeps = S.d.j.filter(j => ZONES[j] && ZONES[j][1] > 9).length; let nb = 0; const blitzers = S.d.j.filter(j => j === 'blitz' || j === 'delay' || j === 'fake').length;
  const side = rnd(), bx = (side < .5 ? -1 : 1) * (.6 + 1.6 * (side * 2 % 1)); /* a lone blitzer lines up either side of the ball */
  const shorts = S.d.j.filter(j => ZONES[j] && ZONES[j][1] <= 9).length;
  S.d.j.forEach((job, n) => {
    let x, y, e = { job }, sc = 7.85 * R.cov ** .5; const put = S.d.at && S.d.at[n];
    if (job === 'blitz' || job === 'delay' || job === 'fake') { x = blitzers > 1 ? (nb++ ? 2.6 : -2.6) : bx; y = los + 7.4; sc = 8.15 * R.blitz; if (job === 'fake') { e.z = S.d.z && S.d.z[n] ? zoneAt(S.d.z[n], deeps, shorts) : ZONES.hookM; sc = 7.85; } }
    else if (job.startsWith('man')) { const m = job === 'manI' ? slot : elig[+job[3] - 1]; e.man = m.i; e.hist = []; const mx = m.mot ? m.x : m.sx, help = S.d.j.includes('deepM') || S.d.j.includes('fake'); e.lev = m.id === 'C' ? -1 : (mx < 0 ? 1 : -1) * (help && Math.abs(mx) < 9 ? -1 : 1); /* inside leverage, unless there is help inside */ x = mx + e.lev * (m.id === 'C' ? .8 : .95); y = los + (los > 38 ? 4.6 : m.id === 'C' ? DEEP - .9 : DEEP); }
    else { let z = S.d.z && S.d.z[n] ? zoneAt(S.d.z[n], deeps, shorts) : ZONES[job]; if (deeps === 1 && z[1] > 9) { z = z.slice(); z[2] = 13; } e.z = z; x = z[0]; y = los + (z[1] > 9 ? 9.5 : z[1]);
      const al = !put && S.d.a && S.d.a[n]; if (al && al !== job && (ZONES[al] || /^man[1-4]$/.test(al))) { if (al.startsWith('man')) { const m = elig[+al[3] - 1]; x = m.sx + (m.id === 'C' ? -.8 : m.sx < 0 ? .95 : -.95); y = los + (los > 38 ? 4.6 : DEEP); } else { const q = ZONES[al]; x = q[0]; y = los + (q[1] > 9 ? 9.5 : q[1]); } if (hyp(x - z[0], y - los - Math.min(z[1], 9.5)) > 3.2) e.rot = ROT; } }
    if (put && e.man != null) { const m = P[e.man]; x = (m.mot ? m.x : m.sx) + put[0]; y = los + Math.max(1, put[1]); if (Math.abs(put[0]) > .3) e.lev = put[0] > 0 ? 1 : -1; } /* on a man, his spot is measured from the man */
    else if (put) { x = put[0]; y = los + Math.max(/^(blitz|delay|fake)$/.test(job) ? 7.2 : 1, put[1]); if (e.z && job !== 'fake' && hyp(x - e.z[0], y - los - Math.min(e.z[1], 9.5)) > 3.2) e.rot = ROT; }
    add('D' + (n + 1), 'D', x, Math.min(y, BACK - 1.5), sp(sc * (sk = skill(TD[n])).spd), Object.assign(e, { k: sk }, e.man != null ? { acc: 15 } : null));
  });
  /* what the defence has learned about you: q quick throws, w how much they shade receiver k, run, rep the same call again.
     Creeping up is beaten over the top, shading one receiver frees the others, and playing the run is beaten by a fake. */
  const RD = opt.read || null, fk = RD && RD.k ? P.findIndex(q => q.id === RD.k) : -1, fw = fk > 0 ? RD.w : 0;
  if (RD) { const free = P.slice(5).filter(d => d.job !== 'blitz' && d.job !== 'delay'), gap = (d, r) => hyp(d.x - r.sx, (d.y - los - 5) * .5);
    /* jump the route: head for where a quick ball would arrive, and give up the ground behind */
    for (const d of free) { d.sit = -1; const r = d.man != null ? P[d.man] : d.z && d.z[1] <= 9 ? P.slice(1, 5).sort((a, b) => gap(d, a) - gap(d, b))[0] : null; if (r && rnd() < RD.q * (1 - .7 * Math.min(1, fw))) { d.sit = r.i; d.sitT = 1.5 + rnd() * .35; d.y -= Math.min(Math.max(0, d.y - los - 3), 2.2); } }
    /* two on the favourite: one underneath, one over the top */
    if (fk > 0 && rnd() < fw) { const c = free.slice().sort((a, b) => (a.man === fk ? -9 : 0) + gap(a, P[fk]) - (b.man === fk ? -9 : 0) - gap(b, P[fk])); if (c[0]) { c[0].sit = fk; c[0].sitT = 2.3 + rnd() * .5; c[0].x += clamp(P[fk].sx - c[0].x, -2.5, 2.5) * .7; } const t = c.slice(1).filter(d => d.man == null || d.z).concat(c.slice(1))[0]; if (t && t !== c[0]) { t.over = fk; t.x += clamp(P[fk].sx - t.x, -3.5, 3.5) * .7; } } }
  // two defenders never share a start spot
  for (let a = 5; a < 10; a++) for (let b = a + 1; b < 10; b++) if (hyp(P[a].x - P[b].x, P[a].y - P[b].y) < 1.4) { const R = q => /^(blitz|delay|fake)$/.test(q.job), m = R(P[b]) && !R(P[a]) ? P[a] : P[b], o = m === P[b] ? P[a] : P[b]; m.x += m.x >= o.x ? 1.5 : -1.5; } /* and it's never the blitzer who shuffles over: that used to put him right on top of the centre */
  for (const q of P) if (q.team === 'D') { q.y = Math.min(q.y, BACK - 1.2); q.sx = q.x; q.sy = q.y; }
  S.humanD = !!opt.humanD; S.eye = -1; S.key = opt.key || ''; S.keyed = S.key ? (S.key === kindOf(S.o) ? 1 : -1) : 0; S.quick = S.keyed > 0 ? .5 : S.keyed < 0 ? 1.45 : 1; if (RD && RD.rep) { S.quick *= 1 - .45 * RD.rep; for (let i = 5; i < 10; i++) P[i].max *= 1 + .03 * RD.rep; } if (S.keyed) for (let i = 5; i < 10; i++) P[i].max *= S.keyed > 0 ? 1.035 : .97;
  /* the rulebook's quarterback is whoever takes the snap (IFAF 2-2-3), so the 7 seconds and the ban on running past the line go with the ball, not the shirt */
  S.sn = S.o.sn ? P.findIndex(q => q.id === S.o.sn) : 0; S.snLegal = false;
  S.carrier = S.sn; S.passer = S.sn; S.ball = null; S.hist = [S.sn]; S.next = (S.o.h || []).map(id => P.findIndex(q => q.id === id)); S.via = viaOf(S.o); S.spots = S.via.includes('p') ? spots(S.o, L).map(s => s && [s[0], los + s[1]]) : []; S.toss = 0; S.tHold = 0; S.released = false; S.qbLegal = false; S.thrown = false; S.dir = 1; S.maxY = -99;
  S.order = (S.o.run ? '' : S.o.p || '').split('').map(id => id === 'Q' ? 0 : P.findIndex(q => q.id === id)); if (leaves(S.o) && S.order.length && !S.order.includes(0)) S.order.push(0); S.crossed = false; S.elig0 = false; S.thrower = S.sn;
  /* right of way: a blitzer who signalled may run straight at the spot where the quarterback takes the snap */
  S.give = !ST && !!(S.d.at && S.d.at.some(Boolean)); for (const b of P) if (b.job === 'blitz') { const dx = (S.sn ? P[S.sn].x : 0) - b.x, dy = (S.sn ? P[S.sn].y : los - 5.2) - b.y, l = hyp(dx, dy); b.ln = [b.x, b.y, dx / l, dy / l, l]; b.row = 1; }
  /* so the centre releases on the other side of a lone blitzer */
  { const c = P[1], b = P.find(z => z.row); if (b && blitzers === 1 && c.wp && c.wp.length) { const sd = b.x > 0 ? -1.25 : 1.25, w = c.wp[0]; for (const z of c.wp) if (Math.abs(z[0]) < 1.25 && z[1] > los && z[1] < los + 8) z[0] = sd; if (w[1] - c.y > 3 && Math.abs(w[0] - c.x) < .5 * (w[1] - c.y)) c.wp.unshift([sd, los + 1.8]); c.held = c.wait > 0; }
    /* two or more, put wherever somebody has drawn them: he picks the gap he can get through, and keeps off their lines while they're coming */
    else if (b && blitzers >= 2 && S.d.at && c.wp && c.wp.length && P.some(z => z.row && S.d.at[z.i - 5])) { const L = P.filter(z => z.row), at = (z, y) => z.x + z.ln[2] * (z.y - y) / -z.ln[3], w0 = Math.min(2.4, Math.max(-2.4, c.wp[0][0])); let v = 0, bs = -9; for (let i = -8; i <= 8; i++) { const x = i * .3; let g = 9; for (const z of L) g = Math.min(g, Math.abs(x - at(z, los + 2.2))); const q = Math.min(1.6, g) - .12 * Math.abs(x) - .03 * Math.abs(x - w0); if (q > bs + 1e-9) { bs = q; v = x; } }
      for (const z of c.wp) if (z[1] > los && z[1] < los + 8) for (const e of L) { const x = at(e, z[1]); if (Math.abs(z[0] - x) < 1.25) z[0] = x + (v >= x ? 1.25 : -1.25); } if (c.wp[0][1] - c.y > 2) c.wp.unshift([v, los + 1.8]); c.held = c.wait > 0; }
    else if (b && blitzers === 2 && c.wp && c.wp.length) { const w = c.wp[0]; if (w[1] - c.y > 2 && Math.abs(w[0]) > .8) c.wp.unshift([0, los + 3]); c.held = c.wait > 0; } }
  if (S.sn) { S.elig0 = S.qbLegal = true; P[0].max *= 1.14; P[0].acc = 17; /* they line up expecting the usual man to get it, and need a moment to see that he hasn't */
    for (let i = 5; i < 10; i++) { const d = P[i]; d.wake = (d.job === 'blitz' || d.job === 'delay' || d.job === 'fake' ? .26 + rnd() * .22 : .42 + rnd() * .4) * S.quick * (RD ? 1 - .8 * RD.rep : 1); } }
  for (let i = 0; i < 5; i++) if (P[i].wp) corners(P[i]);
  S.arm = -1; S.armT = 0; S.see = P.map(() => gauss() * .11); S.hes = rnd() < .13 ? 4.5 : 0; S.pace = .38 + rnd() * .16; S.att = null; S.flagged = null; S.fakeDone = !S.o.fake; S.lane = L.lane || 0;
  if (S.next.length && !S.o.fake) S.order.length || (S.order = []);

  /* movement */
  function go(p, tx, ty, sp, arrive) {
    let dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy), v = p.stun > 0 ? Math.min(sp, 2.6) : sp;
    if (arrive) v = Math.min(v, Math.sqrt(2 * 9 * d)); if (d < .08) { v = 0; d = 1; }
    vel(p, dx / d * v, dy / d * v);
  }
  function vel(p, wx, wy) {
    let ax = wx - p.vx, ay = wy - p.vy, a = hyp(ax, ay), dot = p.vx * wx + p.vy * wy, v = hyp(p.vx, p.vy);
    const lim = (dot >= 0 && hyp(wx, wy) > v ? p.drive > 0 ? OUT : 9.5 : p.acc) * (p.flip > 0 ? .4 : 1) * DT;
    if (a > lim) { ax *= lim / a; ay *= lim / a; } p.vx += ax; p.vy += ay;
  }
  /* how fast each corner of a route can be taken, as a share of top speed: a post barely slows, a square cut breaks right down, a comeback all but stops */
  function corners(p) { const c = []; let a = [p.x, p.y]; for (let i = 0; i < p.wp.length; i++) { const b = p.wp[i], n = p.wp[i + 1]; let f = 1; if (n) { const ux = b[0] - a[0], uy = b[1] - a[1], wx = n[0] - b[0], wy = n[1] - b[1], l = hyp(ux, uy) * hyp(wx, wy); if (l > .1) { const t = Math.acos(clamp((ux * wx + uy * wy) / l, -1, 1)); f = clamp(1 - (t - .35) / CUT, .14, 1); } } c.push(f); a = b; } p.vc = c; }
  function route(p) {
    if (p.drive > 0) p.drive -= DT;
    if (p.wait > 0) { p.wait -= DT; vel(p, 0, 0); return; }
    if (p.held) { if (S.t < 2) for (let k = 5; k < 10; k++) if (P[k].row && P[k].y > p.y - .4) { vel(p, 0, 0); return; } p.held = false; } /* waits for the blitzer to go by */
    if (!p.wp || !p.wp.length) { vel(p, 0, 0); return; }
    if (S.give && p !== ghost && !S.thrown && !S.released && S.t < 2.4 && giveWay(p)) { vel(p, 0, 0); return; }
    if (p.wi >= p.wp.length) { if (p === ghost) { if (g0) { p.vx *= .985; p.vy *= .985; return; } } else if (SETL && settle(p)) return; const q = p.wp[p.wp.length - 1]; if (p.end === 'sit') go(p, q[0], q[1], p.max * .6, true); else { const e = clamp(q[0], -10.8, 10.8); go(p, e, q[1], p.max * .7, true); } return; }
    const q = p.wp[p.wi], last = p.wi === p.wp.length - 1; let d = hyp(q[0] - p.x, q[1] - p.y);
    const v = hyp(p.vx, p.vy);
    const f = last ? 1 : p.vc[p.wi], near = last ? .5 : f < 1 ? .3 + v * NR : .35 + v * .07;
    if (d < near) { p.wi++; if (f < .82) { p.drive = OUTT; p.cut = S.t; p.sharp = 1 - f; } return route(p); }
    let sp = p.max * .97; if (f < 1) { const c = p.max * f; sp = Math.min(sp, Math.sqrt(c * c + 1.6 * p.acc * (d - near))); } /* break down into the cut */
    go(p, q[0], q[1], sp, last && p.end === 'sit');
  }
  /* a blitzer sent from anywhere on the pitch can come straight across a route. Whoever's in it pulls up and lets him by, because standing still is allowed and getting in his way isn't */
  function giveWay(p) {
    const q = p.wp[Math.min(p.wi, p.wp.length - 1)], d = hyp(q[0] - p.x, q[1] - p.y); if (d < .3) return false; const wx = (q[0] - p.x) / d * p.max * .8, wy = (q[1] - p.y) / d * p.max * .8;
    for (let i = 5; i < 10; i++) { const b = P[i]; if (!b.row) continue; const [x0, y0, ux, uy, l] = b.ln, bs = (b.x - x0) * ux + (b.y - y0) * uy, s = (p.x - x0) * ux + (p.y - y0) * uy, gap = s - bs; if (gap < -.1 || gap > 8 || s > l - 1) continue; const tau = Math.max(0, gap - .5) / Math.max(b.vx * ux + b.vy * uy - wx * ux - wy * uy, 3); if (tau > .8) continue; const off = (p.x - x0) * uy - (p.y - y0) * ux, end = off + (wx * uy - wy * ux) * tau; if (off * end < 0 || Math.min(Math.abs(off), Math.abs(end)) < 1.3 && Math.abs(end) < Math.abs(off) + .9) return true; }
    return false;
  }
  /* the route is run. Against a zone he settles into the gap, against a man on his back he keeps moving away, and once the play breaks down
     the short men go long and the deep ones come back to the ball */
  function settle(p) {
    if (S.carrier < 0 || S.carrier !== S.passer || S.released && !S.toss) return false; const q = p.wp[p.wp.length - 1], c = P[S.carrier]; let sx = 0, sy = 0, near = 9, on = false;
    for (let k = 5; k < 10; k++) { const d = P[k], x = p.x - d.x, y = p.y - d.y, r = hyp(x, y) || .1; if (r > 5) continue; const w = (5 - r) / r; sx += x * w; sy += y * w; if (r < near) { near = r; on = d.man === p.i; } }
    if (S.t > SCR) { const deep = p.y > los + 13, s = Math.sign(c.x - p.x) || 1; go(p, clamp(p.x + (deep ? s * 2 : Math.abs(p.x) > 9 ? 0 : -s * 2) + sx * .5, -11, 11), deep ? Math.max(p.y - 4, los + 7) : Math.min(p.y + 4, BACK - 1), p.max * .85); return true; }
    if (near > 4.2) return false; const l = hyp(sx, sy) || 1, far = on && near < 2.4 ? 4 : SETR, tx = clamp(clamp(p.x + sx / l * 2, q[0] - far, q[0] + far), -11.2, 11.2), ty = clamp(clamp(p.y + sy / l * (on ? .6 : 1.4), q[1] - far * .5, q[1] + far * .5), los + 1, BACK - .8);
    go(p, tx, ty, p.max * (on && near < 2.4 ? .7 : .5), true); return true;
  }
  let g0 = false;
  const ghost = { x: 0, y: 0, vx: 0, vy: 0, wi: 0, wait: 0, wp: null, vc: null, drive: 0, cut: 0, sharp: 0, flip: 0, end: '', max: 0, acc: 0, stun: 0 };
  function ahead(p, q, w) { // run the route forward until the ball could arrive: gives the lead point
    const g = ghost; g0 = !!p.wp && p.wi >= p.wp.length && SETL; g.x = p.x; g.y = p.y; g.vx = p.vx; g.vy = p.vy; g.wi = p.wi; g.wait = p.wait; g.wp = p.wp; g.vc = p.vc; g.drive = p.drive; g.end = p.end; g.max = p.max; g.acc = p.acc;
    let t = 0; while (t < 2.4 && flight(hyp(g.x - q.x, g.y - q.y)) + (w || 0) > t) { route(g); g.x = clamp(g.x + g.vx * DT, -HW + .1, HW - .1); g.y = Math.min(g.y + g.vy * DT, BACK - .2); t += DT; }
    return [g.x, g.y];
  }
  const flight = d => d / 22 + .1 + Math.max(0, d - 14) * .014;
  /* how long a defender needs to cover s yards when he is already moving at u towards the spot: he has to turn and get up to speed first */
  const reach = (s, u, v) => { u = Math.min(u, v); const da = (v * v - u * u) / (2 * AC); return s < da ? (Math.sqrt(u * u + 2 * AC * s) - u) / AC : (v - u) / AC + (s - da) / v; };
  function look(r, w, shown) { // the passer's view of one receiver. w is how long before the ball leaves his hand: he throws to where the man will be, not where he is
    const q = P[S.passer < 0 ? S.carrier : S.passer], a = ahead(r, q, w), hw = .22 + (w || 0), dist = hyp(a[0] - q.x, a[1] - q.y), t = flight(dist);
    let m = 9, lane = 1;
    for (let k = 5; k < 10; k++) {
      const d = P[k], still = shown && S.t < d.rot * FOOL ? 0 : 1; /* he saw where they lined up, and it takes a moment to believe they've swapped */ const ex = d.x + d.vx * hw * still, ey = d.y + d.vy * hw * still, gx = a[0] - ex, gy = a[1] - ey, l = hyp(gx, gy), g = .24 + reach(Math.max(0, l - REA), l > .1 ? (d.vx * gx + d.vy * gy) / l * still : 0, d.max) - t; if (g < m) m = g;
      const ux = (a[0] - q.x) / dist, uy = (a[1] - q.y) / dist, al = (d.x - q.x - HAND) * ux + (d.y - q.y) * uy;
      if (al > 1.2 && al < dist * .9) { const s = al / dist, z = 2.1 - .6 * s + .5 * G * t * t * s * (1 - s), off = Math.abs((d.x - q.x - HAND) * uy - (d.y - q.y) * ux) - Math.max(0, t * s - .28) * 5; if (z < 2.75 && off < .7) lane *= off < .2 ? .5 : .72; }
    }
    let mv = 0; for (let i = r.wi; i < ghost.wi && r.vc && i < r.vc.length; i++) if (r.vc[i] < .45) mv++; if (mv > 1) m -= 1.2; /* never throws a double move before it has been sold */
    return { x: a[0], y: a[1], t, dist, m, lane };
  }
  /* what a throw is worth in points: caught, dropped or picked off, given the down and where the ball is */
  const now = S.tryPts ? .5 * S.tryPts : qv(S.down, los), miss = S.tryPts ? 0 : S.down >= 4 ? -Q0 : qv(S.down + 1, los);
  function worth(k, w) {
    if (Math.abs(w.x) > 12 || w.y > BACK - .6) return { v: -9, pc: 0 };
    const m = w.m + S.see[k], open = clamp(m, 0, .8), pc = P[k].k.hands * odds(m, w.dist) * w.lane, pi = IB[0] + IB[1] / (1 + Math.exp((m - IB[2]) * IB[3])) * (1 + IB[4] * Math.max(0, w.dist - 14)) + (1 - w.lane) * .1; /* fitted to what the engine really does with a throw that far and that open */
    const y = w.y + .8 + open * 4.5; let g; /* where he ends up */
    if (S.tryPts) g = w.y >= GOAL ? S.tryPts : clamp(1 - (GOAL - y) * .25, 0, .8) * S.tryPts;
    else { const td = 6.1 - Q0; g = w.y >= GOAL ? td : y >= GOAL ? td * .8 + .8 : y >= S.ltg && S.ltg < GOAL ? qv(1, y) : S.down >= 4 ? -Q0 : qv(S.down + 1, y); if (S.ltg < GOAL && y < S.ltg && y > S.ltg - 2.5 && S.down < 4) g += (qv(1, S.ltg) - g) * (y - S.ltg + 2.5) * .15; }
    const bad = S.tryPts ? -.3 : -qv(1, clamp(GOAL - w.y, 3, 40)) - .25;
    return { v: pc * g + pi * bad + (1 - pc - pi) * miss - now, pc };
  }
  S.openness = k => { const w = look(P[k]); return clamp(P[k].k.hands * odds(w.m, w.dist), .04, .93) * w.lane; };
  function nearestD(q) { let b = null, bd = 99; for (let k = 5; k < 10; k++) { const d = hyp(P[k].x - q.x, P[k].y - q.y); if (d < bd) { bd = d; b = P[k]; } } return [b, bd]; }

  /* on a run, the player with the ball can still throw back to the quarterback until they cross the line */
  S.canQB = () => S.live && !S.ball && !S.thrown && !S.crossed && S.elig0 && !!S.o.run && !S.next.length && S.carrier > 0 && S.carrier < 5 && P[S.carrier].y <= los;
  /* anyone holding the ball behind the line may throw: once forwards, and backwards as often as they like (IFAF 7-2-1 and 7-3-1) */
  S.canThrow = () => S.live && !S.ball && !S.crossed && S.carrier >= 0 && S.carrier < 5 && P[S.carrier].y <= los;
  const tossT = d => d / 15 + .1;
  function tossAt(r, c) { let T = tossT(hyp(r.x - c.x, r.y - c.y)), x = r.x, y = r.y; for (let i = 0; i < 2; i++) { x = clamp(r.x + r.vx * T * .9, -HW + .3, HW - .3); y = r.y + r.vy * T * .9; T = tossT(hyp(x - c.x, y - c.y)); } return [x, y, T]; }
  /* is this team-mate level with the ball or behind it? then it is a backward pass and the forward one is still in hand */
  S.isBack = k => { if (!S.canThrow() || k < 0 || k > 4 || k === S.carrier) return false; if (S.next[0] === k && S.via[0] === 'p') return true; const c = P[S.carrier], a = tossAt(P[k], c); return a[1] <= c.y - .02 && hyp(a[0] - c.x, a[1] - c.y) > 1; };
  S.pitch = function (k) {
    if (!S.canThrow() || k === S.carrier) return false; const from = S.carrier, c = P[from], r = P[k], s = S.next[0] === k && S.via[0] === 'p' && !(S.o.run && S.next.length === 1) && S.spots[0]; let a = tossAt(r, c); if (s && hyp(r.x - s[0], r.y - s[1]) < 3) a = [s[0], Math.min(s[1], c.y - .3), tossT(hyp(s[0] - c.x, s[1] - c.y))]; /* thrown to the spot they agreed on */ const d = hyp(a[0] - c.x, a[1] - c.y), [, press] = nearestD(c), sg = (.1 + .028 * d) * (press < 1.8 ? 1.6 : 1) * (hyp(c.vx, c.vy) > 4 ? 1.3 : 1) / c.k.thr;
    const x1 = clamp(a[0] + gauss() * sg, -HW - .4, HW + .4), y1 = Math.min(a[1] + gauss() * sg, c.y - .02); if (S.next[0] === k) { S.next.shift(); S.via = S.via.slice(1); S.spots.shift(); } else { S.next = []; S.via = ''; }
    S.ball = { x0: c.x, y0: c.y, x1, y1, z0: 1.5, z1: 1.3, T: a[2], t: 0, x: c.x, y: c.y, z: 1.5, tried: 0, k, back: 1 }; S.carrier = -1; S.passer = -1; S.thrower = from; S.released = true; S.toss++; S.tx = x1; if (from === 0 && !S.next.includes(0)) { S.elig0 = true; P[0].acc = 17; if (!P[0].stay && (!P[0].wp || !P[0].wp.length)) { const s = x1 > 0 ? -1 : 1; P[0].wp = [[s * 5, los - 1.5], [s * 8, los + 9]]; P[0].end = 'go'; P[0].wi = 0; } }
    if (P[from].wp && P[from].wp.length) corners(P[from]); S.ev.push({ e: 'pitch', by: from, k });
    /* a ball thrown wide looks like the play, so some defenders come up for it. The more there are, the fewer bite */
    const runs = !S.order.length; for (let i = 5; i < 10; i++) { const q = P[i], deep = q.z && q.z[1] > 9; q.react = Math.max(q.react, .16 + S.rnd() * .2 + (q.man != null && q.man !== k ? .1 : 0) + (runs ? .02 * Math.max(0, q.y - los) : 0)) * S.quick * (RD ? 1 - .5 * RD.run : 1); if (!runs && q.job !== 'blitz' && q.job !== 'delay' && S.rnd() < ((deep ? .1 : .27) + (RD ? .25 * RD.run - .2 * RD.rep : 0)) / S.toss) q.bite = .35 + S.rnd() * .4; }
    if (S.elig0 && !S.sn && (from === 0 || !S.next.length && !P.some(q => q.watch))) watchQB(); if (S.sn && from === S.sn || r.stay && from) away(P[from]); return true;
  };
  /* the man who took the snap has given it up, so he goes out as a receiver */
  function away(p) { if (p.stay || p.wp && p.wp.length) return; const s = p.x > 0 ? 1 : -1; p.wp = [[p.x + s * 3, los - 1.5], [clamp(p.x + s * 7, -10.5, 10.5), los + 7]]; p.end = 'go'; p.wi = 0; corners(p); }
  function lost() { const b = S.ball; S.ball = { ...b, dead: 1 }; S.ev.push({ e: 'pdrop', k: b.k }); end(b.y0 < 0 ? 'safety' : 'down', b.x0, b.y0, { drop: 1 }); } /* on the ground: dead, and it goes back to where it was thrown from (7-2-3) */
  function landBack() {
    const b = S.ball, r = P[b.k]; let dd = 99, d = P[5]; for (let i = 5; i < 10; i++) { const q = hyp(P[i].x - b.x1, P[i].y - b.y1); if (q < dd) { dd = q; d = P[i]; } }
    const dr = hyp(r.x - b.x1, r.y - b.y1), dist = hyp(b.x1 - b.x0, b.y1 - b.y0), c = clamp((1.4 - dd) / 1.4, 0, 1), roll = S.rnd(); b.x = b.x1; b.y = b.y1; b.z = b.z1;
    if (Math.abs(b.x1) > HW) return lost(); if (dd < 1.1 && roll < .16 * c * R.cov) { S.att = S.att || { k: b.k, dist, air: 0, err: 0 }; return pick(d); } if (dr > 1.7 || roll < .5 * c) return lost();
    if (S.rnd() > .975 * Math.min(1.02, R.hands * r.k.hands) * (1 - Math.max(0, dr - .4) * .4) * (1 - Math.max(0, dist - 7) * .01)) return lost();
    S.ball = null; S.carrier = r.i; S.hist.push(r.i); r.hx = null; r.jcd = .25; r.vx *= .8; r.vy *= .8; S.tHold = S.t; if (r.i === 0) { if (!S.qbLegal) P[0].max *= 1.14; S.qbLegal = true; } if (r.i === S.sn) S.snLegal = true; S.ev.push({ e: 'catch', k: r.i, back: 1 }); for (let i = 5; i < 10; i++) P[i].cd = Math.max(P[i].cd, .12);
    if (S.next.length) return; S.passer = S.thrown || S.o.run && !S.humanQB ? -1 : r.i; S.tHand = S.t;
  }
  S.throwTo = function (k, away) {
    if (S.humanQB && !away) { if (S.isBack(k)) return S.pitch(k); if (!S.thrown && S.canThrow() && S.carrier !== S.passer && k !== S.carrier) { S.passer = S.carrier; if (S.carrier > 0) S.elig0 = true; } else if (!S.thrown && S.canThrow() && S.toss && S.carrier > 0) S.elig0 = true; }
    if (k === 0 && S.canQB()) S.passer = S.carrier;
    if (!S.live || S.ball || S.carrier !== S.passer || k === S.passer || k === 0 && !S.elig0) return false; const q = P[S.passer]; if (q.y > los) return false;
    const [, press] = nearestD(q); let tx, ty, T;
    if (away) { tx = (q.x >= 0 ? 1 : -1) * 16; ty = los + 9; T = .9; S.att = { k: -1, away: 1 }; }
    else {
      const w = look(P[k]), sg = (SG0 + SG1 * w.dist + SG2 * Math.max(0, w.dist - 19)) * (press < 2.2 ? 1.35 : 1) * (hyp(q.vx, q.vy) > 3 ? q.vx < -2 ? 1.35 : 1.12 : 1) * (S.passer ? 1.35 : 1) / R.qb / P[S.passer].k.thr;
      /* the ball goes to the side away from the nearest defender */
      let ox = 0, oy = 0, od = 3.5; for (let i = 5; i < 10; i++) { const d = P[i], x = w.x - d.x - d.vx * .25, y = w.y - d.y - d.vy * .25, l = hyp(x, y); if (l < od) { od = l; ox = x / (l || 1); oy = y / (l || 1); } }
      T = w.t; tx = w.x + ox * PLC + gauss() * sg; ty = w.y + oy * PLC + gauss() * sg; S.att = { k, air: ty - los, m: w.m, err: hyp(tx - w.x, ty - w.y), dist: w.dist };
      if (Math.abs(w.x) > 11) tx = Math.sign(w.x) * Math.min(Math.abs(tx), 12.1);
    }
    S.ball = { x0: q.x + HAND, y0: q.y, x1: tx, y1: ty, z0: 2.1, z1: 1.45, T, t: 0, x: q.x + HAND, y: q.y, z: 2.1, tried: 0, k: away ? -1 : k }; S.carrier = -1; S.next = []; S.via = ''; S.released = true; S.thrown = true; S.fwd = S.thrower = S.passer; S.tThrow = S.t; S.ev.push({ e: 'throw', by: S.passer, k });
    for (let i = 5; i < 10; i++) P[i].react = (.16 + S.rnd() * .16) * (P[i].man != null ? 1.1 : P[i].z && P[i].z[1] <= 9 ? .8 : 1) /* a zone man has his eyes on the passer and goes on the throw, a man defender is watching his receiver */ * (S.t < P[i].rot * .8 ? TURNED : 1) /* still on his way across, with his back half turned */ * (1 - P[i].k.cov * .3) * S.quick * (RD ? P[i].sit === k && S.t < P[i].sitT + .3 ? .2 : P[i].over === k ? .25 : k === fk && fw > .2 ? 1 - .75 * Math.min(1, fw) : P[i].sit > 0 ? 1.35 : 1 : 1);
    return true;
  };
  /* a moving player in the blitzer's lane, close enough that he has to slow down or go round. Contact isn't needed, and standing still is allowed */
  function lanes() {
    for (let i = 5; i < 10; i++) { const b = P[i]; if (!b.row) continue; const [x0, y0, ux, uy, l] = b.ln, bs = (b.x - x0) * ux + (b.y - y0) * uy, dev = Math.abs((b.x - x0) * uy - (b.y - y0) * ux), vb = b.vx * ux + b.vy * uy;
      if (dev > 1.1 || S.t > .6 && vb < 3 || bs > l - 1.2) { b.row = 0; continue; }
      for (let k = S.sn ? 0 : 1; k < 5; k++) { const q = P[k]; if (hyp(q.vx, q.vy) < 1 || S.sn && k === S.carrier) continue; const s = (q.x - x0) * ux + (q.y - y0) * uy, gap = s - bs; if (gap < -.1 || gap > 4 || s > l - 1) continue; const tau = Math.max(0, gap - .5) / Math.max(vb - q.vx * ux - q.vy * uy, 3); if (tau > .4) continue; const off = (q.x - x0) * uy - (q.y - y0) * ux, vo = q.vx * uy - q.vy * ux; if (Math.abs(off + vo * tau) < 1 && ++q.imp >= 2) { S.flagged = { k, x: q.x, y: q.y }; S.ev.push({ e: 'flag', k }); return; } } }
  }
  function rush(d, c) { // straight at him, and round anybody in the way
    if (!S.released) for (let k = S.sn ? 0 : 1; k < 5; k++) { if (k === c.i) continue; const q = P[k], l = hyp(c.x - d.x, c.y - d.y) || 1, ux = (c.x - d.x) / l, uy = (c.y - d.y) / l, s = (q.x - d.x) * ux + (q.y - d.y) * uy, off = (q.x - d.x) * uy - (q.y - d.y) * ux; if (s > .2 && s < 1.9 && s < l && Math.abs(off) < .75) { const g = off > 0 ? -1.25 : 1.25; go(d, d.x + ux * 1.6 + uy * g, d.y + uy * 1.6 - ux * g, d.max); return; } }
    if (S.released || S.toss) { pursue(d, c); return; }
    /* aim at the throwing shoulder, so he has to slide to his weaker side, and gather in the last couple of yards instead of flying past */
    const dx = c.x - d.x, dy = c.y - d.y, q = hyp(dx, dy), t = Math.min(q / d.max, 1.1), sd = SHO * Math.min(1, q / 5); if (q < 2.9 && hyp(c.vx, c.vy) > 1.5 && q > 1.2) { d.bd = Math.min(1, d.bd + DT * 11); const v = GATH * d.max, tx = c.x + c.vx * .28 + sd * .4, ty = c.y + c.vy * .28, l = hyp(tx - d.x, ty - d.y) || 1; vel(d, (tx - d.x) / l * v, (ty - d.y) / l * v); return; }
    go(d, clamp(c.x + c.vx * t * .85 + sd, -HW, HW), c.y + c.vy * t * .85, d.max);
  }
  function end(type, x, y, extra) { S.live = false;
    if (S.flagged && type !== 'int' && type !== 'dtd' && type !== 'safety' && y - los > -5) { S.att = null; S.res = { type: 'foul', x, spot: los, yards: 0, t: S.t, att: null, pass: S.thrown, foul: 'Impeding the blitzer', team: 'O', yds: 5, flag: 'LOD', by: P[S.flagged.k].id, was: type }; S.ev.push({ e: 'dead', type: 'foul' }); return; } S.res = Object.assign({ type, x, spot: y, yards: y - los, t: S.t, att: S.att, pass: S.thrown, run: !S.thrown && !!S.hist.length && S.hist.length > 1 }, extra); S.ev.push({ e: 'dead', type }); }
  function foul(name, team, yds, spot, flag) { end('foul', 0, spot, { foul: name, team, yds, flag }); }
  function giveTo(k) { const from = S.carrier; S.carrier = k; S.hist.push(k); S.released = true; S.ev.push({ e: 'hand', from, k }); S.tHold = S.t; if (k === 0) { if (!S.qbLegal) P[0].max *= 1.14; S.qbLegal = true; } if (k === S.sn) S.snLegal = true; S.next.shift(); if (S.sn && from === S.sn) away(P[from]); S.via = S.via.slice(1); S.spots.shift(); if (from === 0 && !S.next.includes(0)) { S.elig0 = true; P[0].acc = 17; } if (S.next.length) return; S.passer = S.o.run ? -1 : k; S.tHand = S.t; if (!S.order.length) for (let i = 5; i < 10; i++) { const d = P[i], deep = d.job === 'blitz' ? .38 : d.man != null ? .3 + .035 * Math.max(0, d.y - los) : .22 + .03 * Math.max(0, d.y - los); d.react = deep * .8 + S.rnd() * .22 + (S.hist.length > 2 ? S.toss ? .28 : .5 : 0); d.react *= S.quick * (RD ? 1 - .5 * RD.run : 1); if (P[k].jet && d.z) d.react *= .55; d.saw = 1; } if (S.elig0 && !S.sn) watchQB(); }

  function watchQB() { // sometimes the nearest free defender stays with the quarterback
    let b = null, bd = 99; for (let i = 5; i < 10; i++) { const d = P[i]; if (d.man != null || d.z && d.z[1] > 9 || S.toss && (d.job === 'blitz' || d.job === 'delay')) continue; const q = hyp(d.x - P[0].x, d.y - P[0].y); if (q < bd) { bd = q; b = d; } }
    if (b && S.rnd() < (S.toss ? .6 : .5)) { b.watch = true; b.man = 0; b.lag = b.late = 0; b.hist = []; for (let i = 0; i < 8; i++) b.hist.push([P[0].x, P[0].y, P[0].vx, P[0].vy]); }
  }

  /* the ball carrier picks the best of a fan of headings */
  function runAI(p, foes) {
    const dir = p.team === 'O' ? 1 : -1; const top = p.max * (S.thrown ? .89 : .95); if ((S.tick % 5) && p.hx != null) { vel(p, p.hx * top, p.hy * top); return; }
    let best = -1e9, bx = 0, by = dir;
    { /* every lane is judged by how far he gets before the first man can cut him off, and what the others can still do about it */
      const spd = hyp(p.vx, p.vy);
      for (let a = -6; a <= 6; a++) {
        const th = a * .27, hx = Math.sin(th), hy = Math.cos(th) * dir, turn = spd > 2 ? 1 - Math.max(0, (p.vx * hx + p.vy * hy) / spd) : 0; let c1 = 1.8, c2 = 1.8;
        for (const d of foes) { const ddy = (d.y - p.y) * dir, q0 = hyp(d.x - p.x, d.y - p.y); if (q0 > 14 || ddy < -3) continue; const slow = Math.max(0, d.stun) + Math.max(0, d.react) * .7; let c = 1.8;
          for (let t = .12; t < 1.8; t += .16) { const run = Math.max(0, t - turn * .22) * p.max * .93, go = Math.max(0, t - slow), gx = p.x + hx * run - d.x - d.vx * Math.min(go, .3) * .7, gy = p.y + hy * run - d.y - d.vy * Math.min(go, .3) * .7; if (hyp(gx, gy) < .8 + d.max * Math.max(0, go - .12)) { c = t; break; } }
          if (c < c1) { c2 = c1; c1 = c; } else if (c < c2) c2 = c; }
        const free = Math.abs(hx) < .02 ? 1.8 : Math.max(0, ((hx > 0 ? HW - .7 - p.x : HW - .7 + p.x)) / (Math.abs(hx) * p.max)), t = Math.min(c1, free + .25); let s = (Math.cos(th) * (t + (Math.min(c2, free) - t) * .1) + .1 * t) * p.max * .5 - turn * 1.5; let pen = 0;
        for (const d of foes) { const ddx = d.x - p.x, ddy = (d.y - p.y) * dir; if (ddy < -2.5 || ddx * ddx + ddy * ddy > 100) continue;
          for (const t of [.25, .55, .9]) { const q = hyp(p.x + hx * p.max * t - d.x - d.vx * t * .6, p.y + hy * p.max * t - d.y - d.vy * t * .6); if (q < 3.2) pen += (3.2 - q) * (d.stun > 0 ? .2 : .5) * (1.15 - t * .6); } }
        s -= pen * .5; if (free < .35) s -= (.35 - free) * 4;
        if (p.hx != null) s += (hx * p.hx + hy * p.hy) * .3;
        if (s > best) { best = s; bx = hx; by = hy; }
      }
    }
    p.hx = bx; p.hy = by; vel(p, bx * top, by * top);
    if (ST) { if (p.jcd <= 0 && !p.mv) for (const d of foes) { const q = hyp(d.x - p.x, d.y - p.y); if (q > 2.7 || d.fl || d.stun > 0 || (d.y - p.y) * dir < -.6) continue; const r = S.rnd(); if (d.dive > 0 && r < .7) S.hurdle(p); else if (r < .26) S.juke(p); else if (r < .5) S.truck(p); else if (r < .62) S.hurdle(p); else p.jcd = .5; break; } return; }
    if (p.jcd <= 0) { for (const d of foes) if (hyp(d.x - p.x, d.y - p.y) < 1.7 && d.stun <= 0) { if (S.rnd() < .5) S.juke(p); else p.jcd = .5; break; } }
  }
  S.juke = p => { if (p.jcd > 0) return false; p.juke = .42; p.jcd = 1.7; S.ev.push({ e: 'juke', k: p.i }); return true; };
  /* ---------- street: everything that happens when bodies meet ---------- */
  /* knocked off his feet: he flies, lands, slides and gets up again after T seconds */
  const MVT = { truck: .6, hurdle: .62 }, fell = S.fell = (p, vx, vy, vz, T) => { p.fl = { t: 0, T, vx, vy, vz, z: vz > 0 ? .02 : 0 }; p.stun = T; p.mv = ''; p.mvT = 0; p.dive = p.juke = p.bd = p.leap = 0; p.want = ''; p.hx = null; p.eng = 0; };
  const move = (p, m) => { if (!ST || p.jcd > 0 || p.fl || p.mv || p.stun > 0) return false; p.mv = m; p.mvT = MVT[m]; p.jcd = 1.15; S.ev.push({ e: 'move', k: p.i, w: m }); return true; };
  S.truck = p => move(p, 'truck'); S.hurdle = p => { if (!move(p, 'hurdle')) return false; const v = hyp(p.vx, p.vy); if (v > .5 && v < 6) { p.vx *= 6 / v; p.vy *= 6 / v; } return true; };
  S.breaker = team => { if (!ST || S.gb || !S.live) return false; S.gb = team; S.gbT = S.t; for (const p of P) if (p.team === team) p.max *= team === 'O' ? p.i === 0 && !S.released ? 1.1 : 1.13 : 1.1; S.ev.push({ e: 'gb', w: team }); return true; };
  S.hit = function (d, manual) {
    const c = P[S.carrier]; if (!c || c.team === d.team || d.cd > 0 || d.stun > 0 || d.fl || c.fl) return 0;
    const dx = c.x - d.x, dy = c.y - d.y, q = hyp(dx, dy) || .01, mine = S.gb && S.gb === d.team, his = S.gb && S.gb === c.team, far = manual === 2;
    if (q > (manual ? far ? 1.45 : mine ? 2.3 : 1.8 : d.hold > 0 ? .85 : 1.12)) { if (manual) { d.cd = .45; S.ev.push({ e: 'miss', k: d.i }); } return 0; }
    const ux = dx / q, uy = dy / q, close = (d.vx - c.vx) * ux + (d.vy - c.vy) * uy, front = -(c.vx * ux + c.vy * uy), f = Math.max(0, close) + (manual ? 1.6 : 0) + (far ? 1 : 0) + (mine ? 6 : 0), gang = S.wrT && S.t - S.wrT < .7 ? .16 : 0, air = c.mv === 'hurdle';
    let pr = (.79 + .05 * (d.bd || 0) + (manual ? .07 : 0) + gang) * (d.team === 'D' ? R.pull * d.k.pull : .92) - (d.hold > 0 ? .3 : 0) + (c.i === S.sn && !S.released ? .08 : 0);
    if (c.juke > 0) pr -= .5; if (c.mv === 'truck') pr -= front > 2.5 ? .46 : .12; if (air) pr -= far || d.dive > 0 ? .85 : .34; if (his) pr = c.team === 'O' ? .08 + gang : pr * .6; if (mine) pr = Math.max(pr, manual ? .97 : .85);
    if (S.rnd() < pr) { /* down he goes. A hard one sends him flying, and now and then the ball comes out */
      const big = mine ? 2 : f > 8.4 || manual && f > 7.6 || air && f > 3.5 ? 1 : 0, l = hyp(d.vx, d.vy), nx = l > 2 ? (d.vx / l * .7 + ux * .3) : ux, ny = l > 2 ? (d.vy / l * .7 + uy * .3) : uy, v = big ? clamp(f * (mine ? .78 : .62), 5.5, 12) : 2.2 + f * .16, y = c.y, fum = c.team === 'O' || c.i > 4 ? S.rnd() < (ST.soft && !manual && c.team === 'O' ? mine ? .4 : big ? .065 : .008 : mine ? .8 : big ? .13 : .015) : false;
      S.puller = d.i; S.ev.push({ e: 'hit', k: d.i, on: c.i, big, f, air: air ? 1 : 0, far: far ? 1 : 0, fum: fum ? 1 : 0 });
      const ox = c.vx, oy = c.vy; fell(c, nx * v + ox * .2, ny * v + oy * .2, big ? 2.6 + v * .32 : air ? 2.2 : .9, big ? 2.6 : 1.9); if (far || !big || S.rnd() < .3) fell(d, d.vx * .55, d.vy * .55, far ? .4 : .7, big ? 1.5 : 1.3); else { d.stun = .5; d.vx *= .3; d.vy *= .3; }
      if (fum) { loosen(c, nx * v, ny * v); return 1; }
      if (c.team === 'D') end('int', c.x, y, { int: 1, touchback: y >= GOAL, fum: S.fum });
      else if (y < 0) end('safety', c.x, y, { sack: !S.thrown && !S.released });
      else end(c.i === S.sn && !S.released ? 'sack' : 'down', c.x, y, { caught: S.thrown });
      return 1;
    }
    S.wrT = S.t; d.cd = .6; const sd = c.vx * uy - c.vy * ux > 0 ? 1 : -1;
    if (his || c.mv === 'truck') { fell(d, -ux * (his ? 8 : 5.2) + c.vx * .35, -uy * (his ? 8 : 5.2) + c.vy * .35, his ? 4.2 : 2.4, his ? 2.8 : 2.1); if (!his) { c.vx *= .72; c.vy *= .72; } S.ev.push({ e: 'truck', k: c.i, on: d.i, gb: his ? 1 : 0 }); return 0; }
    if (air) { if (d.dive > 0 || S.rnd() < .5) fell(d, d.vx * .5, d.vy * .5, .3, 1.5); else d.stun = .8; S.ev.push({ e: 'hurdle', k: c.i, on: d.i }); return 0; }
    if (c.juke > 0) { if (S.rnd() < .55) { fell(d, d.vx * .5 + uy * sd * 1.5, d.vy * .5 - ux * sd * 1.5, .3, 2.1); S.ev.push({ e: 'ankles', k: c.i, on: d.i }); } else { d.stun = .75; S.ev.push({ e: 'miss', k: d.i, on: c.i }); } return 0; }
    if (far || S.rnd() < .6) fell(d, d.vx * .5, d.vy * .5, .4, 1.6); else d.stun = .7; c.trip = .38; S.ev.push({ e: 'broke', k: c.i, on: d.i }); return 0;
  };
  /* the ball is out */
  function loosen(c, vx, vy) { S.loose = { x: c.x, y: c.y, z: 1.2, vx: vx * .45 + gauss() * 1.6, vy: vy * .45 + gauss() * 1.6, vz: 4.6 + S.rnd() * 1.6, t: 0, by: c.i }; S.carrier = -1; S.passer = -1; S.next = []; S.via = ''; S.order = []; S.released = S.qbLegal = S.snLegal = true; S.fum = 1; S.arm = -1; S.ev.push({ e: 'fumble', k: c.i }); }
  function rolling() { const b = S.loose; b.t += DT; b.vz -= G * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    if (b.z < .12) { b.z = .12; if (Math.abs(b.vz) > .9) { b.vz = -b.vz * (.38 + S.rnd() * .22); b.vx = b.vx * .75 + gauss() * .8; b.vy = b.vy * .75 + gauss() * .8; } else { b.vz = 0; b.vx *= .94; b.vy *= .94; } }
    if (Math.abs(b.x) > HW - .2) { b.x = Math.sign(b.x) * (HW - .2); b.vx *= -.55; } if (b.y < -9.4 || b.y > BACK - .5) { b.y = clamp(b.y, -9.4, BACK - .5); b.vy *= -.55; }
    if (b.t > .4 && b.z < 1.3) { let k = -1, m = .85; for (const p of P) { if (p.fl || p.stun > 0) continue; const q = hyp(p.x - b.x, p.y - b.y); if (q < m) { m = q; k = p.i; } } if (k >= 0 && S.rnd() < .3) { const p = P[k]; S.loose = null; S.carrier = k; S.hist.push(k); p.hx = null; p.jcd = .3; if (k > 4) S.att = Object.assign({ k: -1, away: S.att ? 0 : 1 }, S.att, { int: 1 }); else { S.thrown = true; } for (const q of P) if (q.team !== p.team) { q.cd = .3; q.react = 0; } S.ev.push({ e: 'scoop', k, own: k < 5 ? 1 : 0 }); } }
    if (b.t > 9) { S.carrier = b.by; end('down', b.x, clamp(b.y, 0, 49.5), { fum: 1 }); } }
  /* a team-mate in front of the runner takes somebody out of the way */
  function block(p) {
    const c = P[S.carrier]; let t = p.bt; if (!t || t.fl || t.free > S.t || S.tick % 10 === p.i) { let b = null, bs = 13; for (let k = 5; k < 10; k++) { const d = P[k]; if (d.fl || d.free > S.t || d.y < c.y - 2.5) continue; let s = hyp(d.x - c.x, d.y - c.y) + .7 * hyp(d.x - p.x, d.y - p.y); for (let j = 0; j < 5; j++) if (j !== p.i && P[j].bt === d) s += 4.5; if (s < bs) { bs = s; b = d; } } t = p.bt = b; }
    if (!t) { go(p, clamp(c.x + (p.x > c.x ? 2.6 : -2.6), -HW + 1, HW - 1), c.y + 3.5, p.max * .95); return; }
    const l = hyp(c.x - t.x, c.y - t.y) || 1, q = hyp(t.x - p.x, t.y - p.y); go(p, t.x + (c.x - t.x) / l * .65 + t.vx * .18, t.y + (c.y - t.y) / l * .65 + t.vy * .18, p.max);
    if (q < 1.05) { if (!t.eng) { t.eng = S.t; t.engT = .45 + S.rnd() * 1.05; const im = hyp(p.vx - t.vx, p.vy - t.vy); if (im > 6 && S.rnd() < .3) { const ux = (t.x - p.x) / q, uy = (t.y - p.y) / q; fell(t, ux * 5.5 + p.vx * .3, uy * 5.5 + p.vy * .3, 2.2, 2.2); S.ev.push({ e: 'pancake', k: p.i, on: t.i }); return; } } t.hold = .1; if (S.t - t.eng > t.engT) { t.free = S.t + 1.3; t.eng = 0; t.hold = 0; p.bt = null; } }
  }
  S.shed = d => { if (d.eng) d.engT -= .22; };
  function pursue(d, c) { const q = hyp(c.x - d.x, c.y - d.y), t = Math.min(q / d.max, 1.1); go(d, clamp(c.x + c.vx * t * .85, -HW, HW), c.y + c.vy * t * .85, d.max); }
  /* Open-field defence as it is coached. The nearest man who can get in front breaks down: he slows, gets wide and low, stays between the runner and
     the goal and takes one side away. Team-mates close the side he leaves open, and the deepest man stays over the top in case the runner gets out. */
  function roles(c) {
    S.rt = S.tick; let f = null, fs = 1e9, l = null, lu = 0; const on = []; S.hT = 9; S.hS = 0;
    for (let k = 5; k < 10; k++) { const d = P[k]; if (d.react > 0 || d.stun > .12) continue; const dx = d.x - c.x, up = d.y - c.y, q = hyp(dx, up); if (up - Math.max(0, c.vy) * Math.max(0, Math.abs(dx) - 1) / d.max < .5 || held(k) && q > 3 && hyp(held(k).mx, held(k).my) > .15) continue; on.push(d); const s = q - (d === S.rF ? 1.2 : 0); if (s < fs) { fs = s; f = d; } }
    S.rF = f; const near = Math.min(GOAL - c.y, S.ltg > c.y ? S.ltg - c.y : 99); S.rN = near < 5 || !S.thrown && c.y < los + .5;
    if (f && near > 7) for (const d of on) { const up = d.y - c.y; if (d !== f && up > f.y - c.y + 2.5 && up > 5 && up > lu) { lu = up; l = d; } } S.rL = l;
    if (f) for (let k = 5; k < 10; k++) { const d = P[k]; if (d === f || d === l || d.react > .2 || d.stun > .2) continue; let t = hyp(d.x - c.x, d.y - c.y) / d.max; for (let i = 0; i < 3; i++) t = Math.max(0, hyp(d.x - c.x - c.vx * t, d.y - c.y - c.vy * t * .8) - 1.2) / d.max; /* only help that can really get there counts */ if (t < S.hT) { S.hT = t; S.hS = d.x > c.x ? 1 : -1; } }
    S.rS = Math.abs(c.x) > 6.5 ? -Math.sign(c.x) : S.hT < .9 ? -S.hS : c.x > 0 ? -1 : 1; /* the side he takes away: inside when the sideline can help, otherwise the side away from his nearest team-mate */
  }
  function swarm(d, c) {
    if (S.rt !== S.tick) roles(c); const dx = d.x - c.x, up = d.y - c.y, q = hyp(dx, up) || 1;
    if (ST) { if (d.hunt == null) d.hunt = S.rnd() < .62 ? 1 : 0; if (d.hunt || S.gb === 'D') { if (d !== S.rL || q < 5) return pursue(d, c); } } /* most of them come flying in */
    if (d === S.rF) {
      const cl = ((d.vx - c.vx) * dx + (d.vy - c.vy) * up) / -q, near = clamp(2.2 + .52 * Math.max(0, cl), 2.6, !S.thrown && c.y < los + .5 ? 3 : BDOWN); /* a run still behind the line is attacked, not waited for */
      if (q < near + (d.bd > 0 ? 1.4 : 0)) { d.bd = Math.min(1, d.bd + DT / .18); d.bdT += DT;
        if (q < 1.7 || S.hT < .3 && q < 2.6 || d.bdT > 1) { go(d, c.x + c.vx * .1, c.y + c.vy * .1 + .25, d.max * .85); return; } /* in reach, or help has arrived: go for the flag */
        if (Math.abs(c.vx) > 3.6 && (c.x - d.x) * Math.sign(c.vx) > .35) { d.bd = Math.max(.01, d.bd - DT / .1); const t = Math.min(q / d.max, .9); go(d, c.x + c.vx * (t + .3), c.y + c.vy * t + 1, d.max); return; } /* he has gone wide: out of the stance, turn and run to cut him off */
        vel(d, clamp((c.x + c.vx * .32 + S.rS * .5 - d.x) * 5, -5.2, 5.2), S.rN ? -1.6 : c.vy > 2.5 ? Math.min(c.vy * GIVE, 2.6) : -2.2); return; } /* mirror his hips and give a little ground, never the angle */
      const t = Math.min(q / d.max, 1.1); go(d, clamp(c.x + c.vx * t * .85 + S.rS * .4, -HW, HW), c.y + c.vy * t * .85 + .9, d.max); return;
    }
    if (d === S.rL) { go(d, clamp(c.x + c.vx * .35, -HW + 1, HW - 1), c.y + c.vy * .35 + 4.8, d.max * .92, true); return; }
    const t = Math.min(q / d.max, 1.1); if (S.rF && up > -1) go(d, clamp(c.x + c.vx * t * .85 - S.rS * Math.min(.9, q * .25), -HW, HW), c.y + c.vy * t * .85 + .2, d.max); else pursue(d, c);
  }
  /* a defender you control. leap: arms up or a jump. want: go and get the ball in the air, to pick it off or just knock it down. dive: throw yourself at the flag. place: where he lines up */
  /* who is on this player's stick. One human, or two when friends play each other: S.ctl and S.ctl2 */
  const held = i => S.ctl && S.ctl.k === i ? S.ctl : S.ctl2 && S.ctl2.k === i ? S.ctl2 : null;
  S.leap = function (d) { if (d.leap > 0 || d.stun > 0) return false; d.leap = .46; d.leapT = S.t; S.ev.push({ e: 'leap', k: d.i }); return true; };
  S.want = function (d, w) { if (w && (!S.ball || S.ball.dead || S.ball.back || S.ball.k < 0)) return false; if (d.want === w) return false; d.want = w; if (w) S.ev.push({ e: 'want', k: d.i, w }); return true; };
  S.dive = function (d) { const c = P[S.carrier]; if (!c || c.team === d.team || d.dive > 0 || d.stun > 0) return false; const t = .22, x = c.x + c.vx * t - d.x, y = c.y + c.vy * t - d.y, q = hyp(x, y) || 1; d.dive = .3; d.dx = x / q; d.dy = y / q; d.cd = 0; S.ev.push({ e: 'dive', k: d.i }); return true; };
  S.place = function (d, x, y) { d.x = d.sx = x; d.y = d.sy = y; if (d.job === 'blitz') { const dx = (S.sn ? P[S.sn].x : 0) - x, dy = (S.sn ? P[S.sn].y : los - 5.2) - y, l = hyp(dx, dy); d.ln = [x, y, dx / l, dy / l, l]; } return true; };
  /* heads for where the ball comes down and goes up as it arrives. your stick still bends his run */
  function hawk(p, u) {
    const b = S.ball, left = b.T - b.t, dx = b.x1 - p.x, dy = b.y1 - p.y, q = hyp(dx, dy), m = Math.min(p.max * 1.07, q / Math.max(.07, left - .1)); let vx = q ? dx / q * m : 0, vy = q ? dy / q * m : 0;
    if (u) { const n = hyp(u.mx, u.my); if (n > .15) { vx = vx * .7 + u.mx / n * p.max * .3; vy = vy * .7 + u.my / n * p.max * .3; } } p.hx = null; vel(p, vx, vy); if (left <= .25 && q < 2.9) S.leap(p);
  }
  S.pull = function (d, manual) {
    if (ST) return S.hit(d, manual);
    const c = P[S.carrier]; if (!c || c.team === d.team || d.cd > 0 || d.stun > 0) return 0;
    const q = hyp(c.x - d.x, c.y - d.y), bd = d.bd || 0; const far = manual === 2; if (q > (manual ? 1.8 : 1.35 + .2 * bd)) { if (manual) { d.cd = .35; S.ev.push({ e: 'miss', k: d.i }); } return 0; }
    const rel = hyp(c.vx - d.vx, c.vy - d.vy); const f = S.rF, held = d.team === 'D' && f && f !== d && f.bd > .3 && hyp(f.x - c.x, f.y - c.y) < 3.6 ? 1 : 0; /* a team-mate has him squared up, so he can't dodge both */ const fast = d.team === 'D' && !bd && !held && d.y > c.y && rel > 5.5; /* flying in from the front without breaking down is how you get run past */ let pr = (far ? .74 : manual ? fast ? .86 : .94 : fast ? .7 : .84 + .06 * bd + .08 * held) * (d.team === 'D' ? R.pull * d.k.pull : .85) - (c.juke > 0 ? .22 - .12 * Math.max(bd, held) : 0) - clamp(rel - 6, 0, 8) * .02 * (1 - .6 * bd) + (c.i === S.sn && c.y < los ? .06 : 0);
    if (S.fouls && S.rnd() < .012 && c.team === 'O' && c.y > los) { foul('Flag guarding', 'O', 5, c.y, 'LOD'); return 1; }
    if (S.rnd() < pr) {
      S.puller = d.i; S.ev.push({ e: 'pull', k: d.i, on: c.i }); const y = c.y;
      if (c.team === 'D') end('int', c.x, y, { int: 1, touchback: y >= GOAL });
      else if (y < 0) end('safety', c.x, y, { sack: !S.thrown && !S.released });
      else end(c.i === S.sn && !S.released ? 'sack' : 'down', c.x, y, { caught: S.thrown });
      return 1;
    }
    d.stun = far ? .9 : fast ? .55 : .35 - .1 * bd; d.cd = .5; S.ev.push({ e: 'miss', k: d.i }); return 0;
  };
  function land() {
    const b = S.ball, r = b.k >= 0 ? P[b.k] : null; S.ball = null;
    const fail = (why) => { S.ball = { ...b, dead: 1, x: b.x1, y: b.y1, z: b.z1 }; end('inc', b.x1, los, { why }); };
    if (Math.abs(b.x1) > 12.35 || b.y1 > BACK - .15) return fail(S.att.away ? 'away' : 'out');
    /* somebody you sent after it: how near he got, and whether he beat the receiver to the spot, decide it. going for the pick is the gamble, a swat is the safe one */
    for (let i = 5; i < 10; i++) { const j = P[i]; if (!j.want) continue; const q = hyp(j.x - b.x1, j.y - b.y1), rr = r ? hyp(r.x - b.x1, r.y - b.y1) : 9, lead = clamp(rr - q, -1.2, 1.2), sk = R.cov * (1 + j.k.cov * .25), c = Math.exp(-q * q / 5), pk = j.want === 'pick'; S.ev.push({ e: 'bid', k: i, w: j.want, q });
      if (q < 2.2) { const v = S.rnd(), I = clamp((rr > 1.75 ? .7 : PK[0] + PK[1] * lead) * c * sk, .02, .8), B = clamp((PK[2] + PK[3] * lead) * c * sk, .05, .93); if (pk ? v < I : v < .03) return pick(j); if (v < (pk ? I + PK[4] * B : B)) { S.ev.push({ e: 'break', k: i }); return fail('broken up'); } }
      if (q < 2.9) { j.whiff = 1; j.stun = Math.max(j.stun, pk ? .35 : .15); } }
    let dd = 999, d = P[5]; for (let i = 5; i < 10; i++) { if (P[i].whiff) continue; const q = hyp(P[i].x - b.x1, P[i].y - b.y1); if (q < dd) { dd = q; d = P[i]; } }
    const dr = r ? hyp(r.x - b.x1, r.y - b.y1) : 9, roll = S.rnd(), adv = clamp(dr - dd, -1, 1);
    if (dr > 1.75) { if (dd < .9 && S.rnd() < .3) return pick(d); return fail('wide'); }
    /* how contested it is depends on how close he is and where: cutting in front of a flat throw, or over the top of a deep one, beats trailing behind */
    const l = hyp(b.x1 - b.x0, b.y1 - b.y0) || 1, front = -((d.x - b.x1) * (b.x1 - b.x0) + (d.y - b.y1) * (b.y1 - b.y0)) / l, fac = clamp(1 + .4 * clamp(front, -1, 1) * (b.T < 1 ? 1 : -1), .6, 1.4);
    const c = Math.exp(-dd * dd / (CR * CR)); let pInt = dd < 1.2 ? (.12 + Math.max(0, S.att.dist - 14) * .006) * c * (1 + .7 * adv) * fac * R.cov * (1 + d.k.cov * .4) : 0, pBrk = c * (PB + .14 * adv) * fac * R.cov * (1 + d.k.cov * .22);
    const jmp = RD && S.att.k > 0 && (d.sit === S.att.k && S.tThrow < d.sitT + .2 || d.over === S.att.k); if (jmp) { const e = S.att.k === fk ? fw : 0; pInt = Math.min(.45, pInt * (2.6 + .6 * e) + .07 * c); pBrk = Math.min(.9 - pInt * .5, pBrk * (1.6 + .5 * e)); }
    if (S.fouls && c > .35 && S.rnd() < .022) return foul('Pass interference', 'D', 10, los, 'AFD');
    if (roll < pInt) return pick(d);
    if (roll < pInt + pBrk) { S.ev.push({ e: 'break', k: d.i }); return fail('broken up'); }
    if (S.rnd() > .95 * R.hands * r.k.hands * (1 - .22 * c) * (1 - Math.max(0, dr - .4) * .4) * (1 - clamp(S.att.err - .35 - Math.max(0, b.T - .45) * .55, 0, 2.5) * .22) * (1 - Math.max(0, S.att.dist - 13) * .016)) return fail(S.att.err > .5 + .45 * b.T ? 'off target' : 'dropped'); /* a longer flight gives time to adjust, but it is a harder catch */
    S.carrier = r.i; S.hist.push(r.i); r.hx = null; r.jcd = .25; r.vx *= .72; r.vy *= .72; S.att.done = 1; S.att.catchY = r.y; S.ev.push({ e: 'catch', k: r.i });
    for (let i = 5; i < 10; i++) { P[i].cd = .18; P[i].react = Math.max(P[i].react, i === d.i ? 0 : r.i === fk ? .02 : .12); if (r.i === fk) P[i].max *= 1 + .08 * fw; }
  }
  function pick(d) { S.ball = null; S.carrier = d.i; S.hist.push(d.i); d.hx = null; d.jcd = .3; S.att.int = 1; S.ev.push({ e: 'int', k: d.i }); for (let i = 0; i < 5; i++) { P[i].react = .3 + S.rnd() * .3; P[i].cd = .3; } }

  /* the quarterbacks who have given it up and hang about for it: off to one side and behind the ball, so throwing it to them is still a backward pass. It stops mattering once the forward pass has gone or the ball is over the line */
  const back1 = p => !S.thrown && !S.crossed && S.hist.includes(p.i) && (S.carrier >= 0 && S.carrier < 5 && S.carrier !== p.i || !!S.ball && !!S.ball.back && S.ball.k !== p.i);
  function recycle(p) { const c = S.ball ? { x: S.ball.x1, y: S.ball.y1 } : P[S.carrier]; let s = Math.sign(p.x - c.x) || 1; if (Math.abs(c.x + s * 6.5) > 11) s = -s; const deep = clamp(c.y - 1.1, Math.max(los - 11.5, 1.2), los - 4.6); go(p, clamp(c.x + s * 6.5, -11, 11), deep, p.max * .85, true); }
  const spare = q => { let b = -1, bd = 2.6; for (let i = 0; i < 5; i++) { const r = P[i]; if (i === q.i || !r.stay || !S.hist.includes(i) || !S.isBack(i) || r.y < 1) continue; const d = nearestD(r)[1], h = hyp(r.x - q.x, r.y - q.y); if (h > 2.5 && h < 13 && d > bd) { bd = d; b = i; } } return b; };
  function passAI() {
    const q = P[S.passer], [bd, press] = nearestD(q), t = S.t - (S.tHand || 0); let rush = 99;
    for (let k = 5; k < 10; k++) { const d = P[k]; if (d.job === 'blitz' || d.job === 'delay' && d.on || S.toss && d.y < los + 1) rush = Math.min(rush, hyp(d.x - q.x, d.y - q.y)); }
    // footwork
    if (S.passer === S.sn) { let wx = 0, wy = 0; if (S.t < .5) wy = -2.4; else if (rush < 6.5) { const s = (q.x - bd.x) >= 0 ? 1 : -1, dir = Math.abs(q.x) > 9 ? -Math.sign(q.x) : s; wx = dir * (rush < 4.5 ? 6 : 3.4); wy = q.y < los - 9 || q.y < 1.5 ? .5 : rush < 4 ? -2 : 0; } else if (S.t > 3) wx = Math.sign(P[S.order[0]].x - q.x) * 1.5; vel(q, wx, q.y + wy * .2 > los - 1.2 ? Math.min(0, wy) : wy); }
    else if (S.toss) { if (bd && press < 3.4) { const s = q.x >= bd.x ? 1 : -1; vel(q, Math.abs(q.x) > 10.5 && s * q.x > 0 ? 0 : s * 4.6, q.y > los - 2 ? -2 : -.8); } else vel(q, 0, q.y < los - 4 ? 1.8 : 0); }
    else { const s = q.jet || -Math.sign(q.sx) || 1; vel(q, Math.abs(q.x) > 10 ? 0 : s * 5, q.y > los - 2 ? -2 : 0); }
    if (rush < 2.1 && q.jcd <= 0 && S.passer === S.sn) { if (S.rnd() < .55) { S.juke(q); const s = q.x - bd.x >= 0 ? 1 : -1; q.vx += s * 3.2; } else q.jcd = .6; } /* a sidestep when the rusher is on him: a quick step beats backing away */
    if (S.arm >= 0) { if (S.t >= S.armT) { const k = S.arm; S.arm = -1; S.throwTo(k); } return; } /* the ball doesn't leave his hand the moment he decides */
    if (S.tick % 4) return;
    if (t < (S.toss ? .4 : S.o.fake ? 1.25 : S.passer ? .55 : .7)) return;
    const seen = rush < 3.4 ? 5 : Math.min(S.order.length, 1 + Math.floor(Math.max(0, t - (S.order[0] || S.sn ? .7 : 1.25)) / S.pace)); if (S.tick % 16 === 0) for (let i = 0; i < 5; i++) S.see[i] = S.see[i] * .5 + (S.rnd() - .5) * .3;
    S.eye = S.order[Math.min(S.order.length, Math.max(1, seen)) - 1];
    if ((S.toss || S.tHand && q.i !== S.sn) && S.toss < 6 && S.arm < 0 && (rush < 3.6 || t > 1.9) && P.some(p => p.stay)) { const k = spare(q); if (k >= 0) { S.pitch(k); return; } } /* covered or under pressure: back it goes */
    let bv = -99, bk = -1; for (let i = 0; i < seen && i < S.order.length; i++) { const k = S.order[i]; if (k === S.passer) continue; const w = worth(k, look(P[k], WIND, 1)); const v = w.v - i * .03 + (k === 0 && i === 0 && w.pc > .5 && !S.sn ? .8 : 0); if (v > bv) { bv = v; bk = k; } }
    let thr = (S.tryPts ? .35 : 1) * (TA - Math.max(0, (S.toss ? t + TW : S.t) - T0) * TB - (rush < 4.2 ? .35 : 0) - (rush < 2.6 ? .5 : 0) + (S.t < 3.2 && S.hes ? .6 : 0) + (S.humanD && S.t < 2.5 ? .18 : 0)); if (S.t > 6.3) thr = -5;
    if (bk >= 0 && bv > thr) { S.arm = bk; S.armT = S.t + WIND; S.eye = bk; }
    else if (S.toss && q.y > los - 9 && los < GOAL - 5 && t > .8 && openLane(q)) { S.passer = -1; q.hx = null; } /* nobody at home: keep it and run */
    else if (ST && !S.toss && (S.t > 3.8 || rush < 2.4) && S.rnd() < .35) { S.passer = -1; S.released = S.qbLegal = S.snLegal = true; q.max *= 1.12; q.acc = 17; q.hx = null; S.ev.push({ e: 'scram', k: q.i }); }
    else if ((rush < 1.9 || S.t > 6.6) && S.rnd() < .4) { if (S.down >= 4 || S.tryPts) bk >= 0 && S.throwTo(bk); else S.throwTo(-1, true); }
  }
  /* hold it too long and they stop waiting: the nearest underneath defender comes up, then the next one */
  function comeUp(d, c) { const h = S.t - S.tHand; if (h < .7 || d.z && d.z[1] > 9 && h < 3.2) return false; const q = hyp(d.x - c.x, d.y - c.y); let n = 0; for (let i = 5; i < 10; i++) { const e = P[i]; if (e !== d && !(e.z && e.z[1] > 9) && e.job !== 'blitz' && e.job !== 'delay' && hyp(e.x - c.x, e.y - c.y) < q) n++; } return n < Math.floor((h - .7) / 1.1) + 1; }
  const openLane = q => { for (let i = 5; i < 10; i++) { const d = P[i], a = hyp(d.x - q.x, d.y - q.y); if (a < 4.2 || hyp(d.x - q.x, d.y - los - 1.5) < 5.6) return false; } return true; };
  function defend(d) {
    const c = S.carrier >= 0 ? P[S.carrier] : null;
    if (c && c.team === 'D') { if (c === d) runAI(d, P.slice(0, 5)); else go(d, d.x, d.y - 2, 3); return; }
    if (d.react > 0) d.react -= DT;
    if (S.sn && !S.att && d.wake != null) {
      if (S.t < d.wake) { if (d.job === 'blitz') { if (S.t > .12) go(d, P[0].sx, P[0].sy, d.max); return; } } /* heads for the usual man first */
      else { d.wake = null; if (d.man === S.sn && S.carrier !== 0) { if (S.rnd() < .85) { d.man = 0; d.watch = true; d.lag = d.late = 0; d.hist = []; for (let i = 0; i < 5; i++) d.hist.push([P[0].x, P[0].y, P[0].vx, P[0].vy]); } else d.wake = S.t + .7; } }
    }
    if (S.toss && !S.thrown && !S.crossed && (S.ball || c && (c.i === S.passer || S.next.length) && c.y <= los)) { /* a backward pass is out: the rush and whoever has the new holder go to the ball, the rest have to respect a throw */
      const k = S.ball ? S.ball.k : c.i, tx = S.ball ? S.ball.x1 : c.x, ty = S.ball ? S.ball.y1 : c.y; if (d.watch && k !== 0) { cover(d); return; }
      if (d.job === 'blitz' || d.job === 'delay') { d.on = true; if (d.react > .1) vel(d, d.vx * .9, d.vy * .9); else if (S.ball) go(d, tx, ty, d.max); else pursue(d, c); return; }
      if (d.react <= 0 && (d.man === k || !S.order.length && !S.humanQB || c && !S.next.length && comeUp(d, c))) { if (S.ball) go(d, tx, ty, d.max); else pursue(d, c); return; }
      if (d.bite > 0) { d.bite -= DT; go(d, d.x + clamp(tx - d.x, -3, 3), los + 1, d.max * .75); return; } if (d.man != null) cover(d); else zone(d); return;
    }
    const free = S.released && !(c && c.i === S.passer && c.y < los && S.order.length && d.man != null);
    if (S.ball) { const b = S.ball, left = b.T - b.t, q = hyp(b.x1 - d.x, b.y1 - d.y); if (b.k < 0) { vel(d, 0, 0); return; }
      if (d.react <= 0 && (q < d.max * left + 5 || d.man === b.k)) { if (q < 1.3 && b.k >= 0) { const r = P[b.k]; go(d, b.x1 + r.vx * .3, b.y1 + r.vy * .3 + .5, d.max); } else go(d, b.x1, b.y1, d.max); return; } if (d.man === b.k) { cover(d); return; } if (d.react > 0 && d.z) { zone(d); return; } go(d, b.x1, b.y1 + 2, d.max * .85, true); return; }
    if (d.watch && !S.thrown && c && c.team === 'O' && c.y < los && !(S.sn && c.i === 0)) { cover(d); return; }
    if (c && (S.att || c.i !== 0 && (!S.order.length || c.y > los) || c.i === 0 && S.qbLegal) && c.i !== S.passer || c && c.y > los && S.released) { if (d.react > 0) { if (S.toss && !S.thrown && S.hist.length > 2 && c.y < los + 1 && !(d.z && d.z[1] > 9)) { const w = P[S.hist[S.hist.length - 2]]; go(d, w.x, Math.max(w.y, d.y - 3), d.max * .9); } /* still chasing the man who gave it away */ else if (d.man != null) cover(d); else if (d.z) zone(d); else if (S.hist.length > 1) { const w = P[S.hist[S.hist.length - 2]]; go(d, w.x, w.y, d.max * .9); } return; } swarm(d, c); return; }
    if (d.bite > 0) { d.bite -= DT; go(d, d.x * .7, los + 1, d.max * .7); return; }
    if (d.job === 'blitz' || d.job === 'delay' && (d.on = S.t > 1.15) || d.job === 'fake' && S.t < .45) { if (c) { if (S.t < .12) return; if (S.tHand && S.passer < 1 && d.react > 0) go(d, P[S.hist[S.hist.length - 2]].x, P[S.hist[S.hist.length - 2]].y, d.max * .9); else rush(d, c); } return; }
    if (d.job === 'delay') { go(d, d.x, los + 7.2, 2); return; }
    if (free && c && c.i !== 0 && d.man === c.i) { pursue(d, c); return; }
    if (RD && !S.released && S.t > .2) { const k = d.sit > 0 && S.t < d.sitT ? d.sit : d.over > 0 ? d.over : 0; if (k) { const r = P[k]; if (d.over !== k) { if (!d.aim || S.tick % 3 === 0) d.aim = ahead(r, P[S.sn]); const a = d.aim, l = hyp(a[0] - P[S.sn].x, a[1] - P[S.sn].y) || 1; go(d, a[0] - (a[0] - P[S.sn].x) / l * .45, a[1] - (a[1] - P[S.sn].y) / l * .45, d.max * (k === fk ? 1.04 + .08 * fw : 1.05), hyp(a[0] - d.x, a[1] - d.y) < 1.2); } else go(d, r.x + r.vx * .3, Math.max(r.y + r.vy * .4 + 1.9, los + 5.5), d.max * (1 + .05 * fw)); return; } }
    if (d.man != null) cover(d); else zone(d);
  }
  /* run with a man: match his speed and close the gap smoothly, so a defender doesn't fly past the side he breaks to */
  function chase(d, tx, ty, vx, vy, m) { let wx = vx + (tx - d.x) * 4, wy = vy + (ty - d.y) * 4; const l = hyp(wx, wy); if (l > m) { wx *= m / l; wy *= m / l; } vel(d, wx, wy); }
  /* man coverage the way it is coached. ph 0: backpedal and keep the cushion. ph 1: cushion broken, turn the hips and run, staying on top. ph 2: they have broken, so plant and drive on the near hip */
  function cover(d) {
    const r = P[d.man], o = d.hist[0], ox = o[0] + o[2] * .14, oy = o[1] + o[3] * .14, sp = hyp(o[2], o[3]), up = o[3], gap = d.y - oy;
    if (d.man === 0) { go(d, o[0] + o[2] * .26, Math.min(o[1] + up * .26 + (up < 2.2 ? .55 : clamp(gap, 1.05, 4.2)), BACK - .8), d.max); return; }
    if (r.cut > d.cut && S.t - r.cut > .15) { d.cut = S.t; d.ph = 2; d.phT = S.t; const n = r.wp && r.wp[r.wi], away = n && n[1] - r.y > 4 && n[1] - r.y > Math.abs(n[0] - r.x); /* turning upfield again: a double move */ d.flip = 0; d.plant = (.08 + FLIP * r.sharp) * (1 - d.k.cov * .35); if (!away && r.sharp > .78 && rnd() < BITE) { d.jump = .5; d.plant = .05; } } /* a hard stop: some drive on it, and a double move goes over their heads */
    if (S.t > .55 && d.ph < 2 && (Math.abs(o[2]) > 4.4 || sp < 2.4 && oy > los + 1.5)) { d.ph = 2; d.phT = S.t; d.flip = Math.max(d.flip, .1); }
    else if (d.ph === 0 && up > 3.6 && gap < (up > 6.4 ? OPEN + .4 : OPEN)) { d.ph = 1; d.flip = TURN; }
    else if (d.ph === 2 && S.t - d.phT > .45 && up > 3.2 && Math.abs(o[2]) < up * .7) { d.ph = 1; d.flip = Math.max(d.flip, .1); }
    if (d.ph === 0) { /* the pedal never stops: it speeds up with the stem and gives ground so the cushion shrinks slowly */
      const keep = los > 38 ? 3.4 : KEEP; let vy = clamp(up * .74 + (keep - gap) * 1.5, S.t < .7 ? 0 : -1.8, d.max * .7); if (S.t > .2 && S.t < .7) vy = Math.max(vy, READ); if (vy < 0 && d.y < los + 4.2 || d.y > BACK - 2 && vy > 0) vy = 0; vel(d, clamp((ox + d.lev * .95 - d.x) * 4, -3.4, 3.4), vy); return; }
    if (d.ph === 1) { if (gap < .2) chase(d, ox + o[2] * .2, Math.min(oy + up * .26 + .4, BACK - .8), o[2], Math.max(up, 0), d.max); else chase(d, ox + o[2] * .12 + d.lev * .6, Math.min(oy + up * .16 + clamp(gap, .7, 1.8), BACK - .8), o[2], up, d.max * RUN); return; } /* eyes on the hips costs a little speed */
    if (d.plant > 0) { d.plant -= DT; vel(d, 0, 0); return; } /* foot in the ground */
    if (sp < 2.4) { const ty = oy + (d.jump > 0 ? -.9 : 1.35); /* closes under control and stays on top until the ball is thrown */ go(d, ox + d.lev * .35, Math.min(ty, BACK - .8), d.max * (d.jump > 0 ? 1 : .72), !(d.jump > 0)); if (hyp(ox + d.lev * .35 - d.x, ty - d.y) < .5) vel(d, o[2], o[3]); return; }
    let ty = Math.min(oy + up * .24 + .55, BACK - .8); const wh = S.down >= 3 || S.tryPts ? clamp(S.ltg - los + .5, 1.5, WHD) : WHD;
    let tx = ox + o[2] * .24 - o[2] / sp * .3; if (oy < los + wh && oy < GOAL - 6) { ty = Math.max(ty, Math.min(los + wh, d.y)); if (d.y > oy + 1.5) tx += clamp(d.x - tx, -2.5, 2.5); } /* a man running to the flat may turn upfield: go across with him, keep your depth and stay a step or two inside, so the first cut can't be a trap. Only come down to the line to gain */
    chase(d, tx, ty, o[2], up, d.max);
  }
  /* zone rules as they are taught: eyes on the quarterback, cover whoever is in your area, stay between two, nobody gets behind the deep man,
     and if your area is empty go and help. Leaning on his eyes is also how a quarterback moves you */
  function zone(d) {
    if (S.t < d.rot && S.t < HOLD) { vel(d, 0, 0); return; } /* he has to stay put until the snap, or he gives it away */
    const z = d.z, deep = z[1] > 9, near = los > 38, eye = S.carrier === S.passer && S.t > .7 ? S.eye : -1; let zy = Math.min(los + z[1], BACK - 2.2), best = null, two = null, bs = 1e9, ts = 1e9;
    if (deep && near) zy = Math.min(zy, GOAL + 6.5); else if (!deep && S.down >= 3 && !S.tryPts) zy = Math.min(zy + clamp(S.ltg - los - 1 - z[1], -.5, 3) * STK, BACK - 2.2); /* knows where the line to gain is */
    for (let k = S.elig0 ? 0 : 1; k < 5; k++) { if (k === S.carrier || S.sn && k === 0 && d.wake != null && S.t < d.wake) continue; const r = P[k], x = r.x + r.vx * .3, y = r.y + r.vy * .3, dep = y - los; if (Math.abs(x - z[0]) > z[2] || dep < z[3] - (deep ? 2 : 0) || dep > z[4]) continue; const s = (deep ? -y - Math.max(0, r.vy) /* the fastest man upfield, not just the deepest */ + Math.abs(x - d.x) * .35 : hyp(x - d.x, (y - d.y)) - (dep > 2 ? 1 : 0) + (dep > 9 ? 3.5 : 0)) - (k === eye ? EYE : 0); if (s < bs) { two = best; ts = bs; bs = s; best = r; } else if (s < ts) { ts = s; two = r; } }
    /* everybody who was near his area has gone long, and nobody's coming into it: he sinks with them and gets under the nearest deep man who hasn't got company, between him and the quarterback */
    if (!deep) { let low = false, t = null, q0 = 1e9; for (let k = S.elig0 && P[0].y > los - 1 ? 0 : 1; k < 5; k++) { if (k === S.carrier) continue; const r = P[k], dep = r.y + r.vy * .3 - los; if (dep < SINK && Math.abs(r.x + r.vx * .5 - z[0]) < z[2] + 2.5) { low = true; break; } if (dep < SINK) continue; let q = Math.abs(r.x - d.x) + Math.abs(r.y - d.y) * .35 - (k === eye ? 2 : 0) - (d.sink === k ? 2 : 0); for (let i = 5; i < 10; i++) { const e = P[i]; if (i === d.i || e.job === 'blitz') continue; if (e.sink === k) q += 7; else if (hyp(e.x - r.x, e.y - r.y) < 2.6) q += 4; } if (q < q0) { q0 = q; t = r; } }
      d.gone = low || !t || q0 > 16 ? 0 : d.gone + DT; if (d.gone > .25) { const c = P[Math.max(0, S.passer)], l = hyp(t.x - c.x, t.y - c.y) || 1; d.sink = t.i; go(d, clamp(t.x + t.vx * .2 - (t.x - c.x) / l * 1.6, -HW + .8, HW - .8), Math.min(t.y + t.vy * .2 - 1.6, BACK - 1.5), d.max, true); return; } d.sink = -1; }
    if (!best) { let h = null, hs = HELP; for (let k = 1; k < 5; k++) { if (k === S.carrier) continue; const r = P[k], dep = r.y + r.vy * .3 - los; if (dep < 1) continue; let q = Math.abs(r.x + r.vx * .3 - z[0]) - z[2] + (deep ? Math.max(0, 9 - dep) * .5 : Math.max(0, dep - 12)) - (k === eye ? 2 : 0); for (let i = 5; i < 10; i++) if (i !== d.i && P[i].job !== 'blitz' && hyp(P[i].x - r.x, P[i].y - r.y) < 2.5) q += 1.5; if (q < hs) { hs = q; h = r; } }
      if (h && S.t > .8) { const w = .5; go(d, clamp(z[0] + (h.x + h.vx * .3 - z[0]) * w, -HW + 1, HW - 1), deep ? Math.min(Math.max(zy, h.y + h.vy * .3 + 3), BACK - 1) : Math.min(zy + (clamp(h.y - zy, -2, 4)) * w, BACK - 1), d.max * .85, true); return; }
      const run = S.t < d.rot; /* an invert: he isn't where his job is yet, so he turns and runs there */ go(d, z[0] + clamp(P[Math.max(0, S.passer)].x * .12, -1, 1), zy, d.max * (run ? 1 : deep ? .75 : .7), !run); return; }
    let bx = best.x + best.vx * .18, by = best.y + best.vy * .18; if (two && !deep) { const g = clamp(1 - (ts - bs) / 5, 0, 1) * MIDW; bx += (two.x + two.vx * .18 - bx) * g; by += (two.y + two.vy * .18 - by) * g; }
    const w = deep ? z[2] > 12 ? .35 /* the only deep man stays in the middle and leans */ : .55 : .86, tx = clamp(z[0] + (bx - z[0]) * w, -HW + .8, HW - .8), ty = deep ? Math.min(Math.max(zy - 1.5, by + (near ? 1.2 : TOP)), BACK - 1) : Math.min(by + .45, los + z[4] + 1, BACK - 1);
    go(d, tx, ty, d.max * .96, true);
  }

  const isRun = k => k >= 0 && k < 5 && S.released && (k !== S.passer || P[k].y > los);
  S.tick = 0;
  S.step = function () {
    if (!S.live) return; S.tick++; S.t += DT;
    for (const p of P) { if (p.stun > 0) p.stun -= DT; if (p.cd > 0) p.cd -= DT; if (p.juke > 0) p.juke -= DT; if (p.jcd > 0) p.jcd -= DT; if (p.bd > 0 && p !== S.rF) { p.bd = Math.max(0, p.bd - DT / .25); if (!p.bd) p.bdT = 0; } if (p.flip > 0) p.flip -= DT; if (p.jump > 0) { p.jump -= DT; if (p.jump <= 0) p.flip = .35; } if (p.leap > 0) p.leap -= DT; if (ST) { if (p.mvT > 0) { p.mvT -= DT; if (p.mvT <= 0) p.mv = ''; } if (p.trip > 0) p.trip -= DT; if (p.hold > 0) p.hold -= DT; else if (p.eng && S.t - p.eng > .3) p.eng = 0; } }
    for (let k = 5; k < 10; k++) { const d = P[k]; if (d.man != null) { const r = P[d.man]; if (!d.hist.length) for (let i = 0, lag = clamp(Math.round(8 + (r.k.rte - d.k.cov) * 2.6), 4, 13); i < lag; i++) d.hist.push([r.x, r.y, r.vx, r.vy]); d.hist.push([r.x, r.y, r.vx, r.vy]); if (!d.lag) d.lag = d.hist.length - 1; if (r.cut > d.saw2) { d.saw2 = r.cut; d.late = Math.round(LATE * r.sharp * (1 - d.k.cov * .35)); } if (d.late > 0) d.late--; else { d.hist.shift(); if (d.hist.length > d.lag && S.tick & 1) d.hist.shift(); } } } /* a sharp cut is seen a beat late, then caught up with */
    if (!S.fakeDone && S.t > .75) { S.fakeDone = true; S.ev.push({ e: 'fake' }); for (let k = 5; k < 10; k++) { const d = P[k]; if (d.job !== 'blitz' && d.job !== 'delay' && S.rnd() < (d.z && d.z[1] > 9 ? .15 : .42) /* the deep men are taught never to step up on a fake */ + (RD ? .35 * RD.run : 0)) d.bite = .35 + S.rnd() * .4; } }
    const cNow = S.carrier;
    for (const p of P) {
      const isC = p.i === S.carrier, u = held(p.i), mine = u && hyp(u.mx, u.my) > .15;
      if (p.fl) { const f = p.fl; f.t += DT; if (f.z > 0) { f.z += f.vz * DT; f.vz -= G * DT; if (f.z <= 0) f.z = 0; } else { f.vx *= .87; f.vy *= .87; } p.vx = f.vx; p.vy = f.vy; if (f.t >= f.T) { p.fl = null; p.stun = .05; p.vx = p.vy = 0; } continue; }
      if (ST && p.mv === 'hurdle') { p.hand = .5; continue; } /* nothing to push off in the air */
      if (p.dive > 0) { p.dive -= DT; p.hand = .5; p.vx = p.dx * 9.6; p.vy = p.dy * 9.6; const c = P[S.carrier]; if (c && c.team !== p.team && hyp(c.x - p.x, c.y - p.y) < 1.45 && !p.cd) { p.dive = 0; if (S.pull(p, 2)) return; } else if (p.dive <= 0) { p.stun = .9; p.dive = 0; S.ev.push({ e: 'miss', k: p.i }); } }
      else if (S.loose && !mine) { if (p.react > 0) p.react -= DT; const b = S.loose, t = Math.min(.5, hyp(b.x - p.x, b.y - p.y) / p.max); go(p, clamp(b.x + b.vx * t, -HW + .3, HW - .3), clamp(b.y + b.vy * t, -9, BACK - .6), p.max); }
      else if (p.want && S.ball && !S.ball.dead && !(p.stun > .12)) { p.hand = .5; hawk(p, u); }
      else if (mine) { const m = Math.min(1, hyp(u.mx, u.my)) * (p.team === 'D' && p.stun > .1 ? .3 : 1) /* a missed flag costs you a stride */, n = hyp(u.mx, u.my); vel(p, u.mx / n * p.max * m, u.my / n * p.max * m); if (p.juke > .3) p.vx += u.mx * 14 * DT; p.hx = null; p.hand = .5;
        /* ease off in front of the runner and he drops into the stance too */ if (p.team === 'D' && isRun(cNow)) { const c = P[cNow], v = hyp(p.vx, p.vy); if (p.y > c.y - .2 && hyp(p.x - c.x, p.y - c.y) < 5 && v < 4.6) p.bd = Math.min(1, p.bd + DT / .18 + (S.rF === p ? 0 : DT / .25)); else if (S.rF === p) p.bd = Math.max(0, p.bd - DT / .25); } }
      else if (p.team === 'D') { if (p.hand > 0) p.hand -= DT; defend(p); }
      else if (isC) {
        if (p.i === S.passer && !S.thrown) { // passer or hander
          if (S.next.length) { if (S.via[0] === 'p') vel(p, 0, S.t < .35 && p.i === S.sn ? -1.6 : 0); else if (S.t > .3 && p.i === S.sn) vel(p, 0, 0); else if (p.i === S.sn) vel(p, 0, p.y > los - 5 ? -1 : 0); else drift(p); }
          else if (S.humanQB) vel(p, 0, S.t < .5 && p.i === S.sn ? -2.2 : 0);
          else if (S.order.length) passAI();
        } else if (S.next.length && S.via[0] === 'p') { const [, z] = nearestD(p); vel(p, 0, z < 3 ? -2 : 0); }
        else if (S.next.length) drift(p);
        else if (S.humanQB && S.toss && !S.thrown && p.i === S.passer) vel(p, 0, 0);
        else if (S.elig0 && !S.humanQB && !(S.tick % 4) && S.canQB() && S.t - S.tHand > .3 && nearestD(p)[1] < 3.6 && backWorth()) S.throwTo(0);
        else if (S.o.run && !S.thrown && p.y < los - .4 && Math.abs(p.x - S.lane) > 1.2 && S.t - S.tHand < 1.7) go(p, S.lane, Math.max(los + 1.5, p.y + 1.5), p.max);
        else runAI(p, P.slice(5));
      }
      else if (S.carrier >= 0 && P[S.carrier].team === 'D') { if (p.react > 0) { p.react -= DT; vel(p, p.vx * .8, p.vy * .8); } else pursue(p, P[S.carrier]); }
      else if (S.ball && S.ball.k === p.i) { const b = S.ball, left = Math.max(.05, b.T - b.t), dx = b.x1 - p.x, dy = b.y1 - p.y, d = hyp(dx, dy); if (d < .25) vel(p, p.vx * .9, p.vy * .9); else vel(p, dx / d * Math.min(p.max * 1.03, d / left), dy / d * Math.min(p.max * 1.03, d / left)); }
      else if (S.toss + S.spots.length && S.next.includes(p.i) && S.spots[S.next.indexOf(p.i)]) { const s = S.spots[S.next.indexOf(p.i)].slice(), last = S.next.length === 1 && S.o.run; if (S.next[0] === p.i && S.carrier >= 0) s[1] = Math.min(s[1], P[S.carrier].y - .5); if (last && hyp(s[0] - p.x, s[1] - p.y) < 1.2) p.off = 1; if (p.off) go(p, S.lane, los + 1, p.max * .55); else go(p, s[0], s[1], p.max * .94, !last); } /* back to where the backward pass is coming */
      else if (S.next[0] === p.i || S.next[1] === p.i) meet(p);
      else if (p.stay && back1(p)) recycle(p);
      else if (ST && S.carrier >= 0 && S.carrier < 5 && !S.ball && !S.next.length && (S.att && S.att.done || S.released && S.carrier !== S.passer)) block(p);
      else if (S.att && S.att.done) { const c = P[S.carrier]; if (c && hyp(c.x - p.x, c.y - p.y) < 3) go(p, p.x + (p.x - c.x) * 3, p.y - 1, 4); else vel(p, p.vx * .94, p.vy * .94); }
      else if (S.o.fake && p.id === S.o.fake && !p.sold && S.t < 1.1) { /* the fake: brush past the quarterback on the side you came from, then get on with the route */ const mx = P[0].x + (p.sx < 0 ? -.85 : .85), my = P[0].y + .7; if (hyp(mx - p.x, my - p.y) < .8) { p.sold = S.t; route(p); } else go(p, mx, my, p.max * .68); }
      else if (p.i === 0) { if (S.elig0) route(p); else vel(p, 0, 0); }
      else if (p.jet && !p.wp.length) go(p, p.jet * 11, los + 1.5, p.max * .8);
      else route(p);
    }
    if (ST) for (const p of P) { if (p.hold > 0) { p.vx *= .55; p.vy *= .55; } if (p.trip > 0) { p.vx *= .93; p.vy *= .93; } if (p.i > 4 && !p.fl && !(p.dive > 0) && !p.cd && !held(p.i) && S.carrier >= 0 && S.carrier < 5 && isRun(S.carrier) && !(p.hold > 0)) { const c = P[S.carrier], q = hyp(c.x - p.x, c.y - p.y); if (q > 1.2 && q < 2.3 && S.rnd() < (p.y < c.y + .4 ? .05 : .014)) S.dive(p); } }
    for (const p of P) {
      p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.team === 'D' && !S.released && p.y < los + .35 && !(p.job === 'blitz' || p.job === 'delay')) { p.y = los + .35; if (p.vy < 0) p.vy = 0; }
      if (ST) { const lim = HW - .35; if (Math.abs(p.x) > lim) { const v = Math.abs(p.vx); p.x = Math.sign(p.x) * lim; if (p.vx * p.x > 0) { if (v > 3.2 && !(p.wl > S.t)) { p.wl = S.t + .5; S.ev.push({ e: 'wall', k: p.i, v }); } p.vx *= p.fl ? -.4 : 0; if (p.fl) p.fl.vx *= -.4; } } p.y = clamp(p.y, -9.4, BACK - .2); }
      if (p.i !== S.carrier) { p.x = clamp(p.x, -HW + .1, HW - .1); p.y = Math.min(p.y, BACK - .2); }
    }
    // non-contact: team-mates and opponents keep out of each other's space
    for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) { const A = P[a], B = P[b], dx = B.x - A.x, dy = B.y - A.y, d2 = dx * dx + dy * dy; if (d2 < .49 && d2 > 1e-6 && (S.tick & 1)) { const d = Math.sqrt(d2), f = (.7 - d) / 2 / d; if (A.fl || B.fl) continue; const ca = a === S.carrier ? .2 : 1, cb = b === S.carrier ? .2 : 1; A.x -= dx * f * ca; A.y -= dy * f * ca; B.x += dx * f * cb; B.y += dy * f * cb; } }
    if (S.fouls && !S.flagged && !S.thrown && !S.released) lanes();
    // hand-offs
    if (S.live && S.next.length && S.carrier >= 0 && S.via[0] === 'p') { if (!S.humanQB) { const c = P[S.carrier], r = P[S.next[0]], s = S.spots[0], held = S.t - S.tHold, a = tossAt(r, c), near = r.y <= c.y + .6 && hyp(r.x - s[0], r.y - s[1]) < (S.o.run && S.next.length === 1 ? 1.6 : 2.4); if (held > (S.hist.length === 1 ? .42 : .3) && near && (a[1] <= c.y - .1 || !(S.o.run && S.next.length === 1))) S.pitch(r.i); else if (held > 2.6) { S.next = []; S.via = ''; S.passer = S.o.run ? -1 : S.carrier; S.tHand = S.t; } } }
    else if (S.live && S.next.length && S.carrier >= 0) { const a = P[S.carrier], b = P[S.next[0]], first = S.hist.length === 1; if (S.t > (b.jet ? .3 : first ? .32 : .7) && hyp(a.x - b.x, a.y - b.y) < 1.35) giveTo(b.i); else if ((S.toss ? S.t - S.tHold > 2.6 : S.t > 3.2) && S.live) { S.next = []; S.via = ''; S.passer = S.carrier; } }
    // the ball
    if (S.ball) {
      const b = S.ball; b.t += DT; const s = Math.min(1, b.t / b.T); b.x = b.x0 + (b.x1 - b.x0) * s; b.y = b.y0 + (b.y1 - b.y0) * s; b.z = b.z0 + (b.z1 - b.z0) * s + .5 * G * b.T * b.T * s * (1 - s);
      if (s > .05 && s < .9 && b.z < 3.3 && b.k >= 0) for (let k = 5; k < 10; k++) { const d = P[k]; if (b.tried & 1 << k || d.want && s > .6) continue; const up = d.leap > .08; if (b.z > 2.7 && !up) continue; if (hyp(d.x - b.x, d.y - b.y) < (up ? 1.15 : .62)) { b.tried |= 1 << k; const aware = b.t > .2 || d.job === 'blitz'; if (S.rnd() < (up ? .85 : aware ? .34 : .12)) { if (S.rnd() < (up ? .3 : .24)) { if (b.back) S.att = S.att || { k: b.k, dist: 0, air: 0, err: 0 }; pick(d); } else if (b.back) { S.ev.push({ e: 'break', k }); lost(); } else { S.ev.push({ e: 'break', k }); S.ball = { ...b, dead: 1 }; end('inc', b.x, los, { why: 'batted' }); } break; } } }
      if (S.live && S.ball && b.t >= b.T) b.back ? landBack() : land();
    }
    if (S.loose) rolling();
    if (!S.live) return;
    const c = S.carrier >= 0 ? P[S.carrier] : null;
    if (c) {
      if (c.team === 'O') {
        if (ST) { if (c.i === S.sn && !S.released && c.y > los + .1) { S.released = S.snLegal = S.qbLegal = true; S.passer = -1; S.next = []; S.ev.push({ e: 'scram', k: c.i }); } }
        else if (c.i === S.sn && !(S.sn ? S.snLegal : S.qbLegal) && !S.thrown && c.y > los + .1) return foul('Illegal run by the quarterback', 'O', 5, los, 'LOD');
        if (c.y > los + .05) { S.crossed = true; if (S.via.includes('p')) { S.next = []; S.via = ''; } }
        if (c.y > los + .1 && c.i === S.passer) S.passer = -1;
        if (S.o.run === 1 && 0) return;
        if (!ST && !S.thrown && c.y > los && los >= GOAL - 5) return foul('Illegal run in the no-running zone', 'O', 5, los, 'LOD');
        if (!ST && Math.abs(c.x) > HW) { if (c.y < 0) return end('safety', c.x, c.y, {}); return end(c.i === S.sn && !S.released ? 'sack' : 'down', c.x, c.y, { oob: 1, caught: S.thrown }); }
        if (c.y >= GOAL) { if (!S.flagged) S.ev.push({ e: 'td' }); return end('td', c.x, GOAL, { td: 1, caught: S.thrown }); }
      } else {
        if (!ST && Math.abs(c.x) > HW) return end('int', c.x, c.y, { int: 1, oob: 1, touchback: c.y >= GOAL });
        if (c.y <= 0) { S.ev.push({ e: 'td' }); return end('dtd', c.x, 0, { int: 1, dtd: 1 }); }
      }
      if (!ST && S.t > 7 && c.i === S.sn && !S.released) return foul('Delay of pass (7 seconds)', 'O', 0, los, 'LOD');
      const foes = c.team === 'O' ? [5, 10] : [0, 5];
      for (let k = foes[0]; k < foes[1]; k++) { const d = P[k]; if (d.cd > 0 || d.stun > 0) continue; if (held(k) && d.hand > 0 && !(ST && hyp(c.x - d.x, c.y - d.y) < .75)) continue; if (hyp(c.x - d.x, c.y - d.y) < 1.3 + .2 * (d.bd || 0) && S.pull(d)) return; }
    }
    if (S.t > (ST ? 26 : 16)) end(S.ball ? 'inc' : 'down', 0, c ? c.y : los, {});
  };
  function backWorth() { const w = look(P[0]); return w.m > .25 && worth(0, w).v > (P[S.carrier].y < los - 2 ? BW : .3); } /* caught well behind the line, almost any completion beats keeping it */
  function meet(p) { // run to whoever has the ball
    const c = P[S.carrier < 0 ? 0 : S.carrier]; if (S.next[1] === p.i) { if (p.i === 0) go(p, clamp(S.lane, -3.5, 3.5) || 2, los - 5.5, 3, true); else go(p, p.x * .55, los - 6.4, p.max * .7, true); return; }
    if (p.jet) vel(p, p.jet * 6.6, clamp((c.y + .7 - p.y) * 3, -3, 3)); else go(p, c.x + (p.x > c.x ? .8 : -.8), c.y + (p.id === 'Y' ? .3 : 0), p.max * .9);
  }
  function drift(p) { const n = P[S.next[0]]; go(p, n.x, clamp(n.y, los - 6.5, los - 3), p.max * .75); }
  return S;
}
function play(opt) { const S = create(opt); while (S.live) S.step(); return S.res; }

/* ---------- Rules: what a result does to the game ---------- */
const start = (pos) => ({ pos, los: 5, down: 1, ltg: MID, tryPts: 0 });
function after(st, r) { // st {pos, los, down, ltg, tryPts}; returns {next, pts:[own, opp], msg, first}
  const o = st.pos, d = 1 - o, L = st.los, out = { pts: [0, 0], msg: '', next: null, stop: false };
  if (st.tryPts) {
    if (r.type === 'foul' && r.team === 'D') { out.next = { ...st, los: st.los + (GOAL - st.los) / 2 }; out.msg = r.foul + '. Try repeated from half the distance.'; return out; }
    if (r.type === 'td') { out.pts[0] = st.tryPts; out.msg = st.tryPts + '-point try is good'; } else if (r.type === 'dtd') { out.pts[1] = 2; out.msg = 'Try returned: 2 points to the defence'; } else if (r.type === 'safety') { out.pts[1] = 1; out.msg = 'Safety on the try: 1 point'; } else out.msg = 'Try is no good';
    out.next = start(st.tryTeamWasD ? o : d); out.next = start(1 - o); return out;
  }
  const on = (spot) => { // same team keeps it
    if (st.ltg === MID && spot >= MID) { out.first = true; out.next = { ...st, los: Math.min(spot, 49.5), down: 1, ltg: GOAL }; out.msg = 'First down'; }
    else if (st.down >= 4) { out.next = start(d); out.over = true; out.msg = 'Turnover on downs'; }
    else out.next = { ...st, los: clamp(spot, .5, 49.5), down: st.down + 1 };
  };
  switch (r.type) {
    case 'td': out.pts[0] = 6; out.msg = 'Touchdown'; out.next = { pos: o, los: 45, down: 1, ltg: GOAL, tryPts: 1, choose: true }; break;
    case 'dtd': out.pts[1] = 6; out.msg = 'Interception returned for a touchdown'; out.next = { pos: d, los: 45, down: 1, ltg: GOAL, tryPts: 1, choose: true }; break;
    case 'safety': out.pts[1] = 2; out.msg = 'Safety, 2 points'; out.next = start(d); break;
    case 'int': { let y = GOAL - r.spot; if (r.touchback || y <= 0) y = 5; out.next = { pos: d, los: clamp(y, .5, 49.5), down: 1, ltg: y >= MID ? GOAL : MID, tryPts: 0 }; out.msg = r.touchback ? 'Intercepted in the end zone, touchback' : 'Intercepted'; out.over = true; break; }
    case 'inc': on(L); if (!out.msg) out.msg = 'Incomplete'; break;
    case 'foul':
      if (r.flag === 'AFD') { const n = L + Math.min(10, (GOAL - L) / 2); out.next = { ...st, los: n, down: 1, ltg: n >= MID ? GOAL : st.ltg }; out.first = true; }
      else { const n = r.spot - Math.min(r.yds, r.spot / 2); on(n); out.first = false; }
      out.msg = r.foul + (r.yds ? ', ' + r.yds + ' yards' : '') + (r.flag === 'AFD' ? ', automatic first down' : ', loss of down') + (out.over ? '. Turnover on downs' : ''); break;
    default: on(r.spot); if (!out.msg) { const g = Math.round(r.spot - L); out.msg = (r.type === 'sack' ? 'Sack, ' : '') + (g === 0 ? 'no gain' : g > 0 ? 'gain of ' + g : 'loss of ' + -g); }
  }
  return out;
}
/* ---------- Expected points: built by simulating every call against every call (see EP below) ---------- */
/* street: every drive starts on your own 15. A touchdown is 6 and there are no tries. With a gamebreaker on it's 8, and it takes 2 off the other side */
const SS = 15, sstart = pos => ({ pos, los: SS, down: 1, ltg: MID, tryPts: 0 });
function afterStreet(st, r) {
  const o = st.pos, d = 1 - o, a = after(st, r), gb = r.gb || '';
  if (r.type === 'td' || r.type === 'dtd') { const w = r.type === 'td' ? o : d, on = gb === (w === o ? 'O' : 'D'); a.pts = [0, 0]; a.pts[w === o ? 0 : 1] = on ? 8 : 6; if (on) a.pts[w === o ? 1 : 0] = -2; a.next = sstart(1 - w); a.msg = on ? 'Gamebreaker touchdown' : 'Touchdown'; a.gb = on ? 1 : 0; }
  else if (r.type === 'safety') { a.next = sstart(d); a.msg = 'Buried in his own end zone, 2 points'; }
  else if (a.next && a.next.pos !== o) { if (r.type !== 'int') a.next = sstart(d); else { a.next.los = Math.max(a.next.los, 5); if (r.fum) a.msg = 'Ball ripped out'; } }
  if (a.next) { delete a.next.choose; a.next.tryPts = 0; } return a;
}
let EP = root.FLAG_EP || null;
const TRY = () => EP ? EP.tryV : .75;
function value(st) { // points the team with the ball expects to come out ahead by
  if (!EP) return (st.los / 50) * 5 - (st.down - 1) * .9;
  const a = EP.v[st.down - 1], q = clamp(st.los / 2.5 - 1, 0, a.length - 1), i = Math.floor(q), f = q - i; let lo = a[i], hi = a[Math.min(i + 1, a.length - 1)]; if (i === 8) hi = lo; // new series starts at the middle line
  return lo + (hi - lo) * f;
}
function pointsOf(st, r) { const a = after(st, r); if (st.tryPts) return a.pts[0] - a.pts[1]; let v = a.pts[0] - a.pts[1]; const n = a.next; if (n.tryPts) return v + (n.pos === st.pos ? 1 : -1) * (TRY() - value(start(0))); return v + (n.pos === st.pos ? value(n) : -value(n)); }
function good(st, r) { if (st.tryPts) return r.type === 'td'; if (r.type === 'td') return true; const a = after(st, r); return !!a.first; }

function newAgg() { return { n: 0, y: 0, y2: 0, ep: 0, ep2: 0, conv: 0, td: 0, att: 0, comp: 0, int: 0, sack: 0, foul: 0, big: 0, pos: 0, hist: new Array(12).fill(0), tgt: {}, tc: {}, ty: {}, imp: {}, time: 0 }; }
function tally(A, st, r) {
  A.n++; let y = r.type === 'inc' ? 0 : r.type === 'int' || r.type === 'dtd' ? 0 : r.type === 'foul' ? (r.team === 'D' ? Math.min(10, (GOAL - st.los) / 2) : -r.yds) : r.yards;
  A.y += y; A.y2 += y * y; const e = pointsOf(st, r); A.ep += e; A.ep2 += e * e; if (good(st, r)) A.conv++; if (r.type === 'td') A.td++; if (y > 0) A.pos++;
  if (r.att && !r.att.away && r.type !== 'foul') { A.att++; const id = ['QB', 'C', 'X', 'Y', 'Z'][r.att.k]; A.tgt[id] = (A.tgt[id] || 0) + 1; A.ty[id] = (A.ty[id] || 0) + y; if (r.att.done) { A.comp++; A.tc[id] = (A.tc[id] || 0) + 1; } }
  if (r.int) A.int++; if (r.type === 'sack' || r.sack) A.sack++; if (r.type === 'foul') { A.foul++; if (r.by) A.imp[r.by] = (A.imp[r.by] || 0) + 1; } if (y >= 15) A.big++;
  const h = r.int ? 0 : y < 0 ? 1 : y < .5 ? 2 : Math.min(11, 3 + Math.floor((y - .5) / 3)); A.hist[h]++; A.time += r.t; return A;
}
function batch(o, d, st, n, seed, opt, A) { A = A || newAgg(); for (let i = 0; i < n; i++) tally(A, st, play(Object.assign({ o, d, los: st.los, down: st.down, ltg: st.ltg, tryPts: st.tryPts, seed: seed + i * 7919 }, opt))); return A; }
/* best mix for each side of a grid (rows want high, columns want low) */
function solve(M, iters) {
  const R = M.length, C = M[0].length, r = new Float64Array(R), c = new Float64Array(C), rs = new Float64Array(R), cs = new Float64Array(C); let i = 0, j = 0; iters = iters || 20000;
  for (let t = 0; t < iters; t++) { const w = t < iters / 4 ? .0001 : 1; r[i] += w; c[j] += w; for (let a = 0; a < R; a++) rs[a] += M[a][j]; for (let b = 0; b < C; b++) cs[b] += M[i][b]; let mx = -1e9, mn = 1e9; for (let a = 0; a < R; a++) if (rs[a] > mx) { mx = rs[a]; i = a; } for (let b = 0; b < C; b++) if (cs[b] < mn) { mn = cs[b]; j = b; } }
  const n = r.reduce((a, b) => a + b, 0), m = c.reduce((a, b) => a + b, 0); const ro = Array.from(r, v => v / n), co = Array.from(c, v => v / m); let v = 0; for (let a = 0; a < R; a++) for (let b = 0; b < C; b++) v += ro[a] * co[b] * M[a][b];
  return { o: ro, d: co, v };
}
/* steadier version: near-equal calls share the load instead of one winning on noise. tau is how big a difference has to be to matter */
function mix(M, tau, n) {
  const R = M.length, C = M[0].length, p = new Float64Array(R).fill(1 / R), q = new Float64Array(C).fill(1 / C), u = new Float64Array(Math.max(R, C)); n = n || 1200;
  const step = (len, val, x, w) => { let mx = -1e9, s = 0; for (let i = 0; i < len; i++) { u[i] = val(i) / tau; if (u[i] > mx) mx = u[i]; } for (let i = 0; i < len; i++) { u[i] = Math.exp(u[i] - mx); s += u[i]; } for (let i = 0; i < len; i++) x[i] += (u[i] / s - x[i]) * w; };
  for (let t = 0; t < n; t++) { const w = 1 / (t * .25 + 4); step(R, i => { let v = 0; for (let j = 0; j < C; j++) v += M[i][j] * q[j]; return v; }, p, w); step(C, j => { let v = 0; for (let i = 0; i < R; i++) v -= M[i][j] * p[i]; return v; }, q, w); }
  let v = 0; for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) v += p[i] * q[j] * M[i][j]; return { o: Array.from(p), d: Array.from(q), v };
}
const API = { DT, HW, GOAL, MID, FORMATIONS, ROUTES, ZONES, zoneAt, JOBS, OFF, DEF, RAT, parseRoute, lineup, leaves, viaOf, spots, skill, kindOf, isLegal, create, play, start, after, sstart, afterStreet, value, pointsOf, good, newAgg, tally, batch, solve, mix, setEP: e => { EP = e; }, getEP: () => EP };
root.Flag = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
/* background worker: {id, o, d, st, n, seed, opt} -> {id, A} */
if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
  try { importScripts('ep.js'); EP = root.FLAG_EP; } catch (e) { }
  root.onmessage = e => { const q = e.data; if (q.ep) { EP = q.ep; return; } root.postMessage({ id: q.id, A: batch(q.o, q.d, q.st, q.n, q.seed, q.opt) }); };
}
})(typeof self !== 'undefined' ? self : globalThis);
;(self.BVF=self.BVF||{})["engine.js"]="f461bfb577";
