// VINNIE "TWO TANKS" BOLOGNESE, waist up: arms crossed over the gut, a gold rope chain, a stogie clamped in the
// corner of a smirk. 128x128 canvas, light from the upper left, the face turned a little to screen right
// (towards the driver card). The loop: a slow breath, a drag on the cigar (the ember glows, the eyes narrow,
// the cigar tips up), the chain catches the light, a curl of smoke rises and drifts off, a blink.
const W = 128, H = 128;

// ---- generated pieces ---------------------------------------------------------------------------------
// The cigar from the mouth corner (x0, y0 = its top edge there) rising to the right; the ember at the tip.
function cigar(x0, y0, len, slope) {
  const px = [], put = (x, y, mat, t) => px.push([x, y, mat, t]);
  for (let i = 0; i <= len + 1; i++) {
    const x = x0 + i, t = y0 - Math.round(i * slope);
    if (i === len + 1) { put(x, t + 1, 'cigar', 0); put(x, t + 2, 'ember', 3); put(x, t + 3, 'cigar', 0); continue; } // the glowing tip
    put(x, t, 'cigar', 0); put(x, t + 4, 'cigar', 0);
    if (i === len) { put(x, t + 1, 'ember', 2); put(x, t + 2, 'ember', 4); put(x, t + 3, 'ember', 1); continue; }
    if (i === len - 1) { put(x, t + 1, 'smoke', 3); put(x, t + 2, 'ember', 2); put(x, t + 3, 'smoke', 1); continue; } // the ash ring
    if (i === 3 || i === 4) { put(x, t + 1, 'gold', 4 - (i - 3)); put(x, t + 2, 'gold', 2); put(x, t + 3, 'gold', 1); continue; } // the band
    put(x, t + 1, 'cigar', 3); put(x, t + 2, 'cigar', 2); put(x, t + 3, 'cigar', 1);
  }
  return px;
}

// The rope chain: beads along a curve, each with a dark gold outline and a lit upper-left.
function chain(points, glintAt = -1) {
  const pts = [];
  for (let k = 0; k < points.length - 1; k++) {
    const [ax, ay] = points[k], [bx, by] = points[k + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2.6);
    for (let s = 0; s < n; s++) pts.push([Math.round(ax + (bx - ax) * s / n), Math.round(ay + (by - ay) * s / n)]);
  }
  pts.push(points[points.length - 1]);
  const px = [];
  for (const [x, y] of pts) for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [2, 0], [-1, 1], [2, 1], [0, 2], [1, 2], [-1, 2], [2, -1], [2, 2]]) px.push([x + dx, y + dy, 'gold', 0]);
  pts.forEach(([x, y], k) => {
    px.push([x, y, 'gold', 3], [x + 1, y, 'gold', 2], [x, y + 1, 'gold', 2], [x + 1, y + 1, 'gold', 1]);
    if (k % 2) px.push([x, y, 'gold', 4]);
  });
  if (glintAt >= 0) {
    const [x, y] = pts[glintAt];
    for (const [dx, dy, t] of [[0, 0, 'O'], [1, 0, 'Y'], [-1, 0, 'Y'], [0, 1, 'Y'], [0, -1, 'Y'], [2, 0, 'O'], [-2, 0, 'O'], [0, -2, 'O'], [0, 2, 'O'], [-3, 0, 'Y'], [3, 0, 'Y'], [0, -3, 'Y'], [0, 3, 'Y']]) {
      px.push([x + dx, y + dy, t === 'O' ? 'tank' : 'gold', t === 'O' ? 4 : 4]);
    }
  }
  return px;
}

// A thin wisp off the ember: a 1 px line wavering upward, thinning out at the top.
function wisp(x0, y0, phase, n = 11) {
  const px = [];
  for (let k = 0; k < n; k++) {
    if (k > n - 4 && (k + phase) % 2) continue;
    const x = x0 + Math.round(Math.sin(k * 0.6 + phase * 2.2) * 1.4 + k * 0.2);
    px.push([x, y0 - k, 'smoke', k < 4 ? 2 : 1]);
  }
  return px;
}

// The curl that leaves the cigar after a drag, at stage 1..4: a ring of smoke turning as it rises and spreads.
// The curl that leaves the cigar after a drag, at stage 1..4: a short chain of soft blobs drifting up and right
// along an S path, swelling as it rises, thinning to a checker and gone by the time the loop comes round.
function curl(x0, y0, stage) {
  const path = s => [x0 + 9 * s + 3.2 * Math.sin(s * 7), y0 - 40 * s];
  const head = 0.1 + 0.19 * (stage - 1), tone = new Map();
  for (const ds of [0.13, 0.065, 0]) {
    const s = Math.max(0.01, head - ds), [cx, cy] = path(s), r = 1.1 + s * 6.5 - ds * 6;
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
      if (d > r) continue;
      const lit = (-dx * 0.55 - dy * 0.75) / (r || 1), edge = d > r - 1;
      let t = lit > 0.35 ? 3 : lit > -0.3 ? 2 : 1;
      if (edge && t > 1) t--;
      const key = `${x},${y}`;
      tone.set(key, Math.max(tone.get(key) ?? 0, t));
    }
  }
  const px = [];
  for (const [key, t] of tone) {
    const [x, y] = key.split(',').map(Number);
    if (stage === 4 && (t === 1 || (x + y) % 2)) continue;       // fading: the lit core only, every other pixel
    if (stage === 3 && t === 1 && (x + y) % 2) continue;          // starting to thin at the edge
    px.push([x, y, 'smoke', stage === 4 ? t - 1 : t]);
  }
  return px;
}

// A small puff of breath smoke (the exhale from the corner of the mouth); fade 1 thins it to a checker.
function puff(cx, cy, r, fade = 0) {
  const px = [];
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > r || (fade && (x + y) % 2)) continue;
    const lit = (-dx * 0.55 - dy * 0.75) / r;
    px.push([x, y, 'smoke', fade ? 1 : d > r - 1 ? (lit > 0.3 ? 2 : 1) : lit > 0.2 ? 3 : 2]);
  }
  return px;
}

// The fist of the front forearm gripping the far biceps, pixel by pixel: the back of the hand facing us, four thick
// fingers wrapped round the arm (the big knuckles in a ridge, the middle knuckles lit where each finger bends away),
// the thumb hooked over the top, a gold signet on the pinky. Tones: 0 outline .. 4 highlight.
function fist() {
  const px = new Map(), put = (x, y, t, mat = 'skin') => px.set(`${x},${y}`, [x, y, mat, t]), del = (x, y) => px.delete(`${x},${y}`);
  // the back of the hand, widening from the wrist; lit from the upper left
  for (let x = 85; x <= 97; x++) {
    const top = Math.round(79 - (x - 85) * 0.25), bot = Math.round(95 - (x - 85) * 0.1);
    for (let y = top; y <= bot; y++) {
      const v = (y - top) / (bot - top), u = (x - 85) / 12, l = 1 - v * 0.9 - u * 0.1;
      put(x, y, l > 0.62 ? 3 : l > 0.2 ? 2 : 1);
    }
    if (x > 86) { put(x, top - 1, 0); put(x, bot + 1, 0); }
  }
  // the fingers, index to pinky: [top outline row, length]
  const F = [[76, 12], [80, 13], [84, 12], [88, 10]];
  F.forEach(([yt, len], f) => {
    const rows = f === 3 ? 2 : 3, x0 = 97, x1 = x0 + len;
    for (let x = x0; x < x1; x++) {
      const bend = x >= x1 - 3; // the middle bone, turning away round the arm: a tone darker
      put(x, yt, 0);
      for (let r = 1; r <= rows; r++) {
        let t = r === 1 ? 3 : r === rows ? 2 : 3;
        if (bend) t = Math.max(1, t - 1);
        if (r === 1 && (x === x0 + 1 || x === x0 + 2 || x === x1 - 4)) t = 4; // the knuckles catch the light
        put(x, yt + r, t);
      }
      put(x, yt + rows + 1, 0);
    }
    for (let r = 1; r <= rows; r++) put(x1, yt + r, 0); // the rounded end
    del(x1 - 1, yt); if (f === 3) del(x1 - 1, yt + rows + 1);
    put(x1 - 1, yt + 1, 0);
  });
  // the thumb, from the heel of the hand over the top of the index finger, its nail lit
  for (let x = 87; x <= 99; x++) {
    const cy = Math.round(77 - (x - 87) / 3.2);
    put(x, cy - 2, 0);
    put(x, cy - 1, x >= 95 && x <= 97 ? 4 : 3); put(x, cy, 3); put(x, cy + 1, 2);
    put(x, cy + 2, 0);
  }
  for (const [x, y] of [[100, 73], [100, 74], [99, 72]]) put(x, y, 0);
  // the pinky's gold signet
  for (const [x, y, t] of [[100, 87, 0], [101, 87, 0], [99, 88, 0], [100, 88, 4], [101, 88, 3], [102, 88, 0], [99, 89, 0], [100, 89, 3], [101, 89, 2], [102, 89, 1], [99, 90, 0], [100, 90, 2], [101, 90, 1], [102, 90, 0], [100, 91, 0], [101, 91, 0]]) put(x, y, t, 'gold');
  return [...px.values()];
}

// Hand shading along a forearm (centre line from (ax, ay) to (bx, by), radius ra to rb): a broken highlight along
// the lit top of the muscle, and the groove between the two muscle groups running from the elbow to mid-forearm.
function forearmPlanes(ax, ay, bx, by, ra, rb, spans) {
  const px = [];
  for (let x = Math.ceil(ax); x <= bx; x++) {
    const t = (x - ax) / (bx - ax), cy = ay + (by - ay) * t, r = ra + (rb - ra) * t;
    if (spans.some(([a, b]) => x >= a && x <= b)) px.push([x, Math.round(cy - r * 0.5), '>']);
    if (t > 0.08 && t < 0.3) px.push([x, Math.round(cy + r * (0.05 + t * 0.3)), '<']);
  }
  return px;
}

// ---- the masses ---------------------------------------------------------------------------------------
const parts = [
  // the gut, under the crossed arms (it does not breathe; the chest above it does)
  { name: 'gut', layer: 'gut', z: 10, mat: 'tank', prims: [['e', 62, 122, 47, 26]], round: 10, bulge: 0.5, open: 'b', soft: true, group: 'tank', rim: true },
  // the traps and the thick neck
  { name: 'traps', layer: 'body', z: 11, mat: 'skin', prims: [['p', 46, 44, 90, 44, 110, 66, 16, 66]], round: 8, bulge: 0.3, cast: 3 },
  { name: 'chest', layer: 'body', z: 12, mat: 'skin', prims: [['e', 63, 62, 20, 16]], round: 6, bulge: 0.4, group: 'skinT' },
  // the tank top over the chest: straps, armholes, a deep scoop at the neck
  { name: 'tank', layer: 'body', z: 14, mat: 'tank', group: 'tank', soft: true, rim: true, round: 9, bulge: 0.45, cast: 2,
    prims: [['p', 34, 58, 44, 50, 48, 50, 46, 62, 80, 62, 78, 50, 82, 50, 92, 58, 98, 76, 96, 112, 28, 112, 26, 76], ['-e', 63, 56, 15, 13]] },
  // forearms crossed in a shallow X in front of the gut (B behind A), each thick at the elbow (the forearm's top
  // muscle) and tapering to the wrist; A's fist grips the far biceps
  { name: 'foreB', layer: 'body', z: 30, mat: 'skin', prims: [['c', 104, 104, 34, 87, 11, 7.5], ['e', 88, 100, 13, 9]], round: 6, bulge: 0.25, rim: true, cast: 3, bias: 0.06 },
  { name: 'foreA', layer: 'body', z: 31, mat: 'skin', prims: [['c', 22, 104, 93, 86, 11, 7.5], ['e', 38, 99, 14, 9.5]], round: 6, bulge: 0.25, rim: true, cast: 4 },
  // the upper arms hang outside everything: the triceps behind, the biceps in front, a bony elbow, the deltoid
  // capping the shoulder and running down to a point between them
  { name: 'armL', layer: 'body', z: 35, mat: 'skin', prims: [['c', 18, 80, 20, 100, 13, 10.5]], round: 8, bulge: 0.2, rim: true, cast: 2, group: 'armL' },
  { name: 'triL', layer: 'body', z: 35.2, mat: 'skin', prims: [['e', 10, 92, 6.5, 14]], round: 6, bulge: 0.5, rim: true, cast: 2, inner: 1 },
  { name: 'biL', layer: 'body', z: 35.5, mat: 'skin', prims: [['e', 23, 92, 10, 12.5]], round: 7, bulge: 0.6, rim: true, cast: 3, inner: 1, bias: 0.12 },
  { name: 'armR', layer: 'body', z: 35, mat: 'skin', prims: [['c', 106, 80, 104, 100, 12, 10]], round: 8, bulge: 0.2, rim: true, cast: 2, bias: -0.04 },
  { name: 'triR', layer: 'body', z: 35.2, mat: 'skin', prims: [['e', 114, 93, 6, 13]], round: 6, bulge: 0.5, rim: true, cast: 2, inner: 1, bias: -0.06 },
  { name: 'biR', layer: 'body', z: 35.5, mat: 'skin', prims: [['e', 101, 90, 9.5, 13]], round: 7, bulge: 0.55, rim: true, cast: 3, inner: 1, bias: -0.04 },
  { name: 'deltL', layer: 'body', z: 36, mat: 'skin', prims: [['e', 21, 69, 14.5, 11.5], ['p', 8, 72, 32, 74, 15, 89]], round: 8, bulge: 0.5, soft: true, rim: true, cast: 1, inner: 1, dome: [20, 71, 15, 15] },
  { name: 'deltR', layer: 'body', z: 36, mat: 'skin', prims: [['e', 104, 70, 14, 11], ['p', 93, 74, 116, 72, 110, 89]], round: 8, bulge: 0.5, soft: true, rim: true, cast: 1, inner: 1, bias: -0.04, dome: [105, 72, 14, 15] },
  // the head: a jowly bulldog jaw under a smaller cranium; five o'clock shadow over the jaw
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 68, 28, 16, 19], ['e', 70, 43, 20, 14], ['e', 71, 53, 14, 7]], round: 12, bulge: 0.3, soften: 0.5, rim: true, cast: 4 },
  { name: 'stubble', layer: 'head', z: 41, mat: 'stub', prims: [['e', 72, 55, 15, 7], ['-e', 64, 46, 9, 5]], round: 8, bulge: 0.3, soften: 0.5, fuzz: 1, noOutline: true, noShadow: true, group: 'head' },
  { name: 'hair', layer: 'head', z: 42, mat: 'hair', prims: [['e', 64, 25, 18, 16.5], ['e', 71, 13, 11, 5.5], ['-e', 79, 37, 18, 19], ['-e', 59, 45, 8, 10], ['-e', 66, 51, 30, 10]], round: 5, bulge: 0.5, cast: 2, group: 'hairG' },
  // the slicked-back hair breaks its own outline: locks flicking out at the back, a tuft at the nape
  ...[['c', 53, 27, 43.5, 32.5, 3, 0.6], ['c', 51, 19, 42.5, 21.5, 2.6, 0.5], ['c', 58, 11, 50, 11.5, 2.4, 0.5], ['c', 51, 34, 47.5, 40.5, 2.4, 0.5]].map((pr, k) => (
    { name: `lock${k}`, layer: 'head', z: 41.9, mat: 'hair', prims: [pr], round: 2, bulge: 0.3, group: 'hairG', cast: 1 })),
];

// Slicked-back hair: comb lines following the hairline, catching the light on the upper left.
function sheen() {
  const px = [];
  // comb lines following the hairline, broken into strands (a gap every few pixels, never in the same place twice)
  for (const [r, a0, a1, hot] of [[22, 3.55, 4.5, 0], [26, 3.3, 4.6, 1], [30, 3.2, 4.4, 0], [34, 3.4, 4.2, 0]]) {
    let k = 0;
    for (let a = a0; a <= a1; a += 0.5 / r, k++) {
      if ((k * 7 + r) % 9 < 2) continue;
      const x = Math.round(80 + Math.cos(a) * r * 1.0), y = Math.round(38 + Math.sin(a) * r * 1.05), mid = Math.abs(a - (a0 + a1) / 2) < (a1 - a0) * 0.22;
      px.push([x, y, 'hair', hot && mid ? 4 : 3]);
    }
  }
  return px;
}

// One loose lock fallen forward over the forehead, from the hairline down to a hook.
const FORELOCK = [[75, 16, 1], [76, 16, 1], [76, 17, 1], [77, 17, 2], [77, 18, 1], [78, 18, 2], [78, 19, 1], [79, 19, 3], [79, 20, 1], [79, 21, 1], [80, 21, 2], [80, 22, 1], [80, 23, 1], [80, 24, 1], [79, 25, 1], [74, 17, 1], [74, 18, 1], [75, 19, 1]]
  .map(([x, y, t]) => [x, y, 'hair', t]);

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  ov('ear', 'head', 45, 48, 34, [
    '..###..',
    '.#SSs#.',
    '#SHSsk#',
    '#SkkSk.',
    '#Sk#Sk.',
    '#Sk#sk.',
    '#Skksk.',
    '#SSssk.',
    '.#SSk#.',
    '.#Ssk#.',
    '..#k#..',
  ]),
  ov('sideburn', 'head', 45, 55, 33, ['bB', 'bB', 'hb', 'hb', 'h.', 'h.']),
  ov('brow', 'head', 46, 61, 30, [
    '...............BBBB.......',
    '.BBBBBBB......BbbbbB......',
    'BbbbbbbbBB..BBbbbbbbbB....',
    'hbbbbbbbbbbbbbbbbbbbbbh...',
    '.hhhhhhhhhhhkkhhhhhhh.....',
    '..kkkkkkkk.....kkkkk......',
  ]),
  ov('eyeN-half', 'head', 46, 62, 36, ['..SSSSS..', '.k#####k.', '#WWWhhW#.', '.kkkkkk..'], { variant: ['eyes', 'half'] }),
  ov('eyeN-squint', 'head', 46, 62, 36, ['..SSSSS..', '.SSSSSSk.', '.k####hk.', '..kkkkk..'], { variant: ['eyes', 'squint'] }),
  ov('eyeN-shut', 'head', 46, 62, 36, ['..SSSSS..', '.SSSSSSS.', '.k#####k.', '..kkkk...'], { variant: ['eyes', 'shut'] }),
  ov('eyeF-half', 'head', 46, 79, 36, ['.SSSS.', 'k####k', '#Whh#.', '.kkk..'], { variant: ['eyes', 'half'] }),
  ov('eyeF-squint', 'head', 46, 79, 36, ['.SSSS.', '.SSSSk', '#####.', '.kkk..'], { variant: ['eyes', 'squint'] }),
  ov('eyeF-shut', 'head', 46, 79, 36, ['.SSSS.', 'SSSSSk', 'k####.', '.kk...'], { variant: ['eyes', 'shut'] }),
  ov('nose', 'head', 46, 71, 34, [
    '...Sk........',
    '...Ssk.......',
    '...SSsk......',
    '..SSSssk.....',
    '..SSSsssk....',
    '.SSHSssssk...',
    '.SHHHSsssk#..',
    'SHHHSssssskk#',
    'SHHSSsssskkk#',
    'SSSSsssskkkk#',
    '.kSSssskkkk#.',
    '..k##kkkk##..',
    '...kkkkkkk...',
  ]),
  ov('forehead', 'head', 46, 75, 25, [
    '...<<<<..',
    '.<<....<.',
    '<........',
  ]),
  { name: 'sheen', layer: 'head', z: 43, px: sheen(), on: ['hair'] },
  { name: 'forelock', layer: 'head', z: 43, px: FORELOCK },
  // the far cheek: a bag under the eye, the cheekbone catching the light, the side of the face turning away into
  // shadow, and the jowl under the cigar
  ov('cheekF', 'head', 46, 79, 39, [
    '.......<<.',
    '.<<<<<<.<<',
    '.>>>>...<<',
    '.>>>>>..<<',
    '..>>>..<<.',
    '.......<..',
    '..........',
    '..........',
    '..........',
    '.....>>>..',
    '....>>>>>.',
    '...<<<<<..',
  ], { on: ['head'] }),
  { name: 'fist', layer: 'body', z: 38, px: fist() },
  { name: 'foreA-planes', layer: 'body', z: 38, px: forearmPlanes(22, 104, 93, 86, 11, 7.5, [[30, 44], [50, 66], [72, 82]]), on: ['foreA'] },
  { name: 'foreB-planes', layer: 'body', z: 38, px: forearmPlanes(34, 87, 104, 104, 7.5, 11, [[38, 52]]).filter(p => p[2] === '>'), on: ['foreB'] },
  { name: 'ember-glow', layer: 'head', z: 47, px: [[101, 41, 'ember', 1], [101, 43, 'ember', 1], [102, 42, 'ember', 1], [100, 40, 'ember', 1], [100, 44, 'ember', 1], [101, 42, 'ember', 2]], variant: ['glow', 'on'] },
  // the tank pulled tight: stretch creases across the gut and under the pecs; chest hair over the neckline
  ov('gut-creases', 'gut', 11, 40, 110, [
    '..<<<<<<.......<<<<<<<....',
    '<<......<<...<<.......<<..',
    '..........................',
    '......<<<<<<<<<<<<<.......',
    '....<<.............<<<....',
  ], { on: ['gut'] }),
  ov('chest-hair', 'body', 15, 56, 58, [
    '..b...b.b..',
    '.bBb.bBbBb.',
    'b.bBbBb.bB.',
    '..b.bb..b..',
  ], { on: ['chest'] }),
  ov('stain', 'body', 17, 40, 70, ['..k.k..', '.kkkk.k', 'kkskkk.', '.kkkk..', '..k.k..', '....k..'], { on: ['tank'] }),
  ov('mouth-smirk', 'head', 47, 66, 47, [
    '...............k#.',
    'k.............#k..',
    '#kk##########k#...',
    '.kSSSSSSSSkkk.....',
    '..kkkkkkkkk.......',
  ], { variant: ['mouth', 'smirk'] }),
  ov('mouth-drag', 'head', 47, 66, 47, [
    '...............k#.',
    '.........k####k...',
    '....k#####kk......',
    '.....kSSSkk.......',
    '......kkkk........',
  ], { variant: ['mouth', 'drag'] }),
  ov('mouth-puff', 'head', 47, 66, 47, [
    '..............kk#.',
    'k...........#####.',
    '#kk########k#kk#..',
    '.kSSSSSSSSkk##k...',
    '..kkkkkkkkk.......',
  ], { variant: ['mouth', 'puff'] }),
  { name: 'cigar-rest', layer: 'head', z: 46, px: cigar(81, 45, 18, 0.2), variant: ['cigar', 'rest'] },
  { name: 'cigar-up', layer: 'head', z: 46, px: cigar(81, 45, 18, 0.26), variant: ['cigar', 'up'] },
  { name: 'chain', layer: 'body', z: 16, px: chain([[47, 54], [52, 62], [58, 67], [65, 69], [72, 67], [79, 62], [84, 55]]), variant: ['glint', 'off'] },
  { name: 'chain-glint', layer: 'body', z: 16, px: chain([[47, 54], [52, 62], [58, 67], [65, 69], [72, 67], [79, 62], [84, 55]], 4), variant: ['glint', 'on'] },
  { name: 'wisp-a', layer: 'head', z: 50, px: wisp(101, 41, 0), variant: ['wisp', 'a'] },
  { name: 'wisp-b', layer: 'head', z: 50, px: wisp(101, 41, 1), variant: ['wisp', 'b'] },
  { name: 'exhale-1', layer: 'head', z: 48, px: puff(86, 51, 2.6), variant: ['exhale', '1'] },
  { name: 'exhale-2', layer: 'fx', z: 48, px: puff(91, 50, 3.4, 1), variant: ['exhale', '2'] },
  ...[1, 2, 3, 4].map(s => ({ name: `curl-${s}`, layer: 'fx', z: 50, px: curl(101, 38, s), variant: ['curl', String(s)] })),
];

export const VINNIE = {
  key: 'vinnie', w: W, h: H,
  matOrder: ['skin', 'tank', 'hair', 'gold', 'cigar', 'ember', 'smoke', 'stub'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    a: 'tank:1', w: 'tank:2', W: 'tank:3', O: 'tank:4',
    h: 'hair:0', b: 'hair:1', B: 'hair:2', n: 'hair:3', j: 'hair:4',
    q: 'gold:0', g: 'gold:1', G: 'gold:2', y: 'gold:3', Y: 'gold:4',
    c: 'cigar:0', v: 'cigar:1', V: 'cigar:2', x: 'cigar:3',
    e: 'ember:1', E: 'ember:2', f: 'ember:3', F: 'ember:4',
    m: 'smoke:1', M: 'smoke:2', N: 'smoke:3',
  },
  defaults: { exhale: 'none', glow: 'off', eyes: 'half', mouth: 'smirk', cigar: 'rest', wisp: 'a', curl: 'none', glint: 'off' },
  frames: [
    { ms: 900, show: {} },
    { ms: 450, layers: { body: [0, -1] }, show: { wisp: 'b' } },
    { ms: 400, layers: { body: [0, -1], head: [0, -1] }, show: { cigar: 'up', mouth: 'drag', eyes: 'squint', glow: 'on' }, swap: { ember: 'warm' } },
    { ms: 400, layers: { body: [0, -1], head: [0, -1] }, show: { cigar: 'up', mouth: 'drag', eyes: 'squint', glint: 'on', wisp: 'b', glow: 'on' }, swap: { ember: 'hot' } },
    { ms: 350, layers: { head: [0, -1] }, show: { mouth: 'puff', curl: '1', exhale: '1' }, swap: { ember: 'warm' } },
    { ms: 350, show: { curl: '2', wisp: 'b', exhale: '2' } },
    { ms: 130, show: { curl: '3', eyes: 'shut' } },
    { ms: 600, show: { curl: '4', wisp: 'b' } },
  ],
  treatments: {
    // A: bold. three flat tones and a dark outline per material, plus a keyline round the whole figure
    a: {
      keyline: 0x14060e, thick: true, innerTone: 0, thresholds: { default: [0.3, 0.62, 0.9] },
      ramps: {
        skin: { tones: [0x2c0c1c, 0x923a3c, 0xe08a58, 0xffd28c], map: [0, 1, 2, 2, 3] },
        tank: { tones: [0x1e1432, 0x6c68a2, 0xeceaf4, 0xffffff], map: [0, 1, 2, 2, 3] },
        hair: { tones: [0x0c0812, 0x1c1628, 0x342c48, 0x6a6690], map: [0, 1, 2, 2, 3] },
        gold: { tones: [0x4a1e0e, 0xb06a14, 0xf2c23a, 0xfff6c8], map: [0, 1, 2, 2, 3] },
        cigar: { tones: [0x3a1222, 0x5e2e1c, 0x8a5428, 0xb07a44], map: [0, 1, 2, 2, 3] },
        ember: { tones: [0x5a1408, 0xc02c10, 0xc02c10, 0xff7a1e], map: [0, 1, 2, 2, 3] },
        'ember:warm': { tones: [0x5a1408, 0xc02c10, 0xff7a1e, 0xf2c23a], map: [0, 1, 2, 2, 3] },
        'ember:hot': { tones: [0xc02c10, 0xff7a1e, 0xf2c23a, 0xfff6c8], map: [0, 1, 2, 2, 3] },
        smoke: { tones: [0x524c70, 0x8280ac, 0xc4c2d8, 0xe2e0ec], map: [0, 1, 2, 2, 3] },
        stub: { tones: [0x2c0c1c, 0x923a3c, 0xcc7e5a, 0xffd28c], map: [0, 1, 2, 2, 3] },
      },
    },
    // B: rendered. four tones and an outline, the light checker on soft turns, a selective outline on lit edges,
    // and the lava's orange rim on the shadow side
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x3a1626, 0x7e3a40, 0xb8694c, 0xd99462, 0xf2c07e], rim: 0xff8a3a },
        tank: { tones: [0x2a2240, 0x6e6a92, 0xa8a6c4, 0xdcdae6, 0xfbf8f0], rim: 0xffb070 },
        hair: { tones: [0x0c0812, 0x1c1626, 0x2c263c, 0x4a4466, 0x7c7aa4] },
        gold: { tones: [0x4a1e0e, 0x985214, 0xd6961e, 0xf6d24a, 0xfff6c8] },
        cigar: { tones: [0x3a1626, 0x5a2c1c, 0x7e4a26, 0xa2703c, 0xa2703c] },
        ember: { tones: [0x5a1408, 0x5a1408, 0xa8200c, 0xa8200c, 0xe8481a] },
        'ember:warm': { tones: [0x5a1408, 0xa8200c, 0xe8481a, 0xffa232, 0xf6d24a] },
        'ember:hot': { tones: [0xa8200c, 0xe8481a, 0xffa232, 0xf6d24a, 0xfff6c8] },
        smoke: { tones: [0x463f5e, 0x6e6a92, 0xa8a6c4, 0xdcdae6, 0xdcdae6] },
        stub: { tones: [0x3a1626, 0x74404a, 0x9c6252, 0xbc8260, 0xd49c70] },
      },
    },
  },
};
