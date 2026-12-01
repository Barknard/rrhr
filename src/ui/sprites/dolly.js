// DOLLY DETONATOR, waist up: a rockabilly demolition girl. A pink beehive with a fuse burning out of the top, a
// rolled bang, cat-eye liner and red lips, gold hoops, an off-the-shoulder red polka-dot top. One hand on her hip,
// the other holding a stick of dynamite up by her cheek like a lipstick. 128x128, light from the upper left, the face
// turned a little to screen right (towards the driver card), the same build as vinnie.js.
// The loop: the fuse fizzes, flares and drops a notch, sputters out a curl of smoke and catches again; she breathes,
// blinks, and gives the player a wink.
import { fist } from './kit-c.js';

const W = 128, H = 128;

// ---- generated pieces ---------------------------------------------------------------------------------
// The fuse: a twisted cord out of the top of the hive, as [x, y] from the hive up to the tip.
const FUSE = [[60, 11], [60, 10], [61, 9], [62, 8], [63, 8], [64, 7], [65, 7], [66, 6], [67, 6]];
// burnt: how many notches have burnt off the tip (0 or 1). Twisted: alternate light and dark along the cord.
function fuse(burnt) {
  const px = [], n = FUSE.length - burnt;
  FUSE.slice(0, n).forEach(([x, y], i) => {
    px.push([x, y, 'fuse', i % 2 ? 3 : 2], [x + 1, y, 'fuse', i % 2 ? 1 : 0], [x - 1, y, 'fuse', 0]);
  });
  if (burnt) { const [x, y] = FUSE[n]; px.push([x, y, 'smoke', 1]); } // the ash where the notch was
  return px;
}

// The spark at the fuse's tip. size: 'a' / 'b' (the fizz, two shapes), 'flare' (the big star with sparks flying),
// 'sputter' (almost out), 'catch' (relighting). burnt shifts it down the cord.
function spark(size, burnt = 0) {
  const [tx, ty] = FUSE[FUSE.length - 1 - burnt], px = [], put = (dx, dy, t) => px.push([tx + dx, ty + dy, 'spark', t]);
  if (size === 'sputter') { put(0, 0, 2); put(1, -1, 1); return px; }
  put(0, 0, 4); put(1, 0, 3); put(0, -1, 3); put(-1, 0, 2); put(0, 1, 2);
  if (size === 'catch') { put(1, -1, 2); return px; }
  if (size === 'a') { put(2, -2, 3); put(-2, -1, 2); put(3, 1, 1); }
  if (size === 'b') { put(1, -2, 2); put(-1, -2, 3); put(2, 1, 2); put(-3, -3, 1); }
  if (size === 'flare') {
    for (const [dx, dy, t] of [[1, -1, 4], [-1, -1, 3], [1, 1, 3], [-1, 1, 2], [2, 0, 3], [-2, 0, 3], [0, -2, 3], [0, 2, 2], [3, 0, 2], [-3, 0, 1], [0, -3, 2],
      [3, -3, 3], [-3, -3, 2], [5, -2, 2], [-4, -4, 3], [5, -4, 1], [6, 2, 2], [-5, 1, 1], [2, -4, 2]]) put(dx, dy, t);
  }
  return px;
}

// A small curl of smoke off the fuse after the sputter, at stage 1..4: rising, drifting right, thinning out.
function curl(stage) {
  const [tx, ty] = FUSE[FUSE.length - 2], px = [];
  const path = s => [tx + 2 + 16 * s + 1.5 * Math.sin(s * 9), ty + 1 - 1.2 * s + Math.sin(s * 6)];
  const head = 0.15 + 0.25 * (stage - 1);
  for (let k = 0; k <= 6; k++) {
    const s = Math.max(0, head - k * 0.05), [x, y] = path(s), r = 1.1 + s * 2.6 - k * 0.1;
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
      if (Math.hypot(xx + 0.5 - x, yy + 0.5 - y) > r || yy < 0) continue;
      if (stage >= 3 && (xx + yy) % 2) continue;
      px.push([xx, yy, 'smoke', stage === 4 ? 1 : xx + yy < x + y ? 3 : 2]);
    }
  }
  return px;
}

// The hive's backcombed swirl: highlight strands wrapping round it, broken into lengths, hottest on the upper left.
function swirl() {
  const px = [];
  for (const [cx, cy, rx, ry, a0, a1, hot] of [[61, 34, 13, 12, 3.4, 4.9, 1], [61, 34, 9, 8, 3.5, 4.6, 0], [60, 23, 7.5, 7, 3.3, 4.8, 1], [61, 34, 15.5, 15, 3.6, 4.3, 0], [60, 23, 4, 3.5, 3.6, 4.4, 0]]) {
    let k = 0;
    for (let a = a0; a <= a1; a += 0.45 / Math.max(rx, ry), k++) {
      if ((k * 5 + rx) % 8 < 2) continue;
      const mid = Math.abs(a - (a0 + a1) / 2) < (a1 - a0) * 0.25;
      px.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 'hair', hot && mid ? 4 : 3]);
    }
  }
  return px;
}

// Polka dots on the top: rows of 2x2 dots wrapped round the body (a cylinder), so they bunch up and thin to one
// pixel as the top turns away at the sides; staggered row to row. They follow the shading under them.
function dots() {
  const px = [];
  for (let row = 0, y = 93; y < 128; y += 6, row++) {
    for (let th = -1.3 + (row % 2) * 0.12; th <= 1.3; th += 0.24) {
      const x = Math.round(67 + 35 * Math.sin(th)), wide = Math.cos(th) > 0.55;
      px.push([x, y, 'dot', 3], [x, y + 1, 'dot', wide ? 3 : 2]);
      if (wide) px.push([x + 1, y, 'dot', 3], [x + 1, y + 1, 'dot', 2]);
    }
  }
  return px;
}

// Hand shading on the face (the head part is softened to keep it lit): the far side plane turning away, the
// underside of the jaw, the cheekbones and the chin catching the light, and the jaw's shadow on the neck.
const HEAD = [[65, 55, 16, 17.5], [68, 65, 13.5, 11]];
const inHead = (x, y) => HEAD.some(([cx, cy, rx, ry]) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1);
function faceShade() {
  const px = [];
  for (let y = 44; y < 80; y++) for (let x = 46; x < 86; x++) {
    if (!inHead(x, y)) continue;
    let right = 0, down = 0;
    while (right < 6 && inHead(x + right + 1, y)) right++;
    while (down < 6 && inHead(x, y + down + 1)) down++;
    if (y > 60 && x > 55 && (down === 2 || down === 3)) px.push([x, y, '<']);
    else if (x > 68 && y > 46 && right >= 2 && right <= 3) px.push([x, y, '<']);
  }
  // the lights: the near temple and cheekbone, the far cheekbone, the point of the chin
  for (const [x, y] of [[54, 47], [55, 47], [53, 48], [54, 48], [56, 57], [57, 57], [58, 57], [55, 58], [56, 58], [73, 57], [74, 57], [67, 73], [68, 73], [69, 73]]) px.push([x, y, '>']);
  return px;
}
function neckShadow() {
  const px = [];
  for (let x = 64; x <= 74; x++) {
    let y = 70; while (inHead(x, y)) y++;
    for (let k = 0; k < (x > 67 ? 3 : 2); k++) px.push([x, y + k, 'skin', 1]);
  }
  return px;
}

// Planes along a limb (centre line (ax, ay) to (bx, by), radius ra to rb), as Vinnie's forearms have: a broken
// highlight along the lit side (the side facing the upper-left light) over the spans of t given, and a soft core
// shadow on the far side over the core spans. Pixels are '>' / '<' tone shifts on the shaded part under them.
function limbPlanes(ax, ay, bx, by, ra, rb, lit, core = []) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), seen = new Set(), px = [];
  let nx = -dy / len, ny = dx / len;
  if (nx * -0.55 + ny * -0.72 < 0) { nx = -nx; ny = -ny; } // the normal facing the light
  const put = (x, y, c) => { const k = `${x},${y}`; if (!seen.has(k)) { seen.add(k); px.push([x, y, c]); } };
  for (let i = 0; i <= Math.ceil(len); i++) {
    const t = i / Math.ceil(len), cx = ax + dx * t, cy = ay + dy * t, r = ra + (rb - ra) * t;
    if (lit.some(([a, b]) => t >= a && t <= b)) put(Math.round(cx + nx * r * 0.55), Math.round(cy + ny * r * 0.55), '>');
    if (core.some(([a, b]) => t >= a && t <= b)) put(Math.round(cx - nx * r * 0.4), Math.round(cy - ny * r * 0.4), '<');
  }
  return px;
}

// An arc of tone shifts on an ellipse (centre, radii, from angle a0 to a1 in radians): a fold, a sheen.
function arcPx(cx, cy, rx, ry, a0, a1, c) {
  const seen = new Set(), px = [];
  for (let a = a0; a <= a1; a += 0.5 / Math.max(rx, ry)) {
    const x = Math.round(cx + rx * Math.cos(a)), y = Math.round(cy + ry * Math.sin(a)), k = `${x},${y}`;
    if (!seen.has(k)) { seen.add(k); px.push([x, y, c]); }
  }
  return px;
}

// The neckline of the top: the ruffle's path, and its y at any x.
const NECK = [[31, 96], [50, 90], [66, 93], [84, 89], [102, 94]];
const neckY = x => {
  for (let k = 0; k < NECK.length - 1; k++) {
    const [ax, ay] = NECK[k], [bx, by] = NECK[k + 1];
    if (x >= ax && x <= bx) return ay + (by - ay) * (x - ax) / (bx - ax);
  }
  return x < NECK[0][0] ? NECK[0][1] : NECK[NECK.length - 1][1];
};
// The ruffle gathered on its elastic: a pleat every 3 px (a dark fold, a lit ridge beside it).
function pleats() {
  const px = [];
  for (let x = 33; x <= 100; x++) {
    const y = Math.round(neckY(x)), k = (x - 33) % 3;
    if (k === 0) px.push([x, y, '<'], [x, y + 1, '<'], [x, y + 2, '<']);
    if (k === 1 && x < 70) px.push([x, y - 1, '>']);
  }
  return px;
}
// The fabric gathered under the elastic: short folds hanging from the neckline, a dark crease with a lit ridge on its
// left, longer over the middle of each swell; then the folds a hand on the hip pinches into the waist, and the pull
// from the far bust down to the waist.
function gathers() {
  const px = [];
  for (let x = 37, i = 0; x <= 97; x += 5, i++) {
    const y0 = Math.round(neckY(x)) + 3, n = [3, 5, 4, 6, 3, 5][i % 6];
    for (let k = 0; k < n; k++) { const X = x + (k > 2 ? 1 : 0); px.push([X, y0 + k, '<']); if (k < n - 1) px.push([X - 1, y0 + k, '>']); }
  }
  for (const [y, x0, x1] of [[111, 44, 55], [115, 44, 53], [119, 46, 52]]) { // the pinch at the hip
    for (let x = x0; x <= x1; x++) { const dy = Math.round(((x - x0) / (x1 - x0)) * 2 - 0.4); px.push([x, y + dy, '<']); if (x < x1 - 1) px.push([x, y + dy - 1, '>']); }
  }
  for (let k = 0; k <= 12; k++) px.push([Math.round(93 - k * 0.55), 106 + k, '<']); // the pull fold on the far side
  for (let y = 100; y <= 110; y++) px.push([67 + (y > 105 ? 1 : 0), y, '<']); // the cleft between the swells
  return px;
}

// The hand on her hip, drawn pixel by pixel like Vinnie's fist: the back of the hand cocked up off the wrist, the
// knuckles in a row catching the light, four slim fingers laid down over the hip (pinky nearest the elbow, the
// shortest), the joints a tone darker, a red nail on each. Placed at (38, 112); the wrist side stays open so it
// joins the forearm.
const HIP_HAND = [
  '...#####.......',
  '..#SSSSS##.....',
  '.#SHHSSSSs#....',
  'SSHHSSSSSss#...',
  'SSSSSSSSsssk#..',
  'sSSSSSSssssk#..',
  'ssSSSSssssskk#.',
  'k#HSkHSkHSkHs#.',
  'k#Ss#Ss#Ss#Ss#.',
  '.#ks#Ss#ks#Ss#.',
  '..#PR#Ss#Ss#Ss#',
  '...###ks#Ss#ks#',
  '.....#PR#ks#PR#',
  '......###PR###.',
  '.........##....',
];

const TOP = ['top', 'bustL', 'bustR']; // the top's masses (prints and folds paint over all three)

// ---- the masses ---------------------------------------------------------------------------------------
const parts = [
  // the torso in the off-the-shoulder top: a nipped waist, the bust a soft swell under the polka dots
  { name: 'shoulders', layer: 'body', z: 8, mat: 'skin', prims: [['e', 67, 95, 33, 9], ['p', 60, 80, 78, 80, 98, 90, 36, 90], ['c', 69, 74, 69, 86, 6.5, 7.5]], round: 6, bulge: 0.3, cast: 2, rim: true },
  { name: 'top', layer: 'body', z: 10, mat: 'top', group: 'topG', prims: [['p', 32, 96, 50, 90, 66, 93, 84, 89, 101, 94, 99, 106, 91, 117, 94, 128, 41, 128, 43, 117, 35, 106]], round: 7, bulge: 0.4, soft: true, rim: true, open: 'b', cast: 2 },
  // each swell of the bust its own rounded form under the fabric (lit on the upper left, turning into shadow below)
  { name: 'bustL', layer: 'body', z: 10.2, mat: 'top', group: 'topG', prims: [['e', 55, 103, 14, 10]], round: 8, bulge: 0.7, soft: true, rim: true, cast: 1 },
  { name: 'bustR', layer: 'body', z: 10.1, mat: 'top', group: 'topG', prims: [['e', 80, 102, 13, 10]], round: 8, bulge: 0.7, soft: true, rim: true, cast: 1, bias: -0.03 },
  { name: 'ruffle', layer: 'body', z: 11, mat: 'dot', prims: [['c', 31, 96, 50, 90, 2.3], ['c', 50, 90, 66, 93, 2.3], ['c', 66, 93, 84, 89, 2.3], ['c', 84, 89, 102, 94, 2.3],
    ...Array.from({ length: 18 }, (_, i) => { const x = 33 + i * 4; return ['e', x, neckY(x) + 2.2, 1.7, 1.5]; })], round: 2, bulge: 0.2, inner: 1, toneShift: -0.08 }, // scalloped along its lower edge
  // her right arm (screen left): elbow out, hand on the hip
  { name: 'armL', layer: 'body', z: 20, mat: 'skin', prims: [['c', 32, 97, 17, 111, 6.8, 5.3]], round: 6, bulge: 0.35, soft: true, rim: true, cast: 2, bias: -0.06 },
  // the shoulder's round cap over the top of the arm, a soft line where it meets the arm
  { name: 'deltL', layer: 'body', z: 20.5, mat: 'skin', prims: [['e', 34, 95, 8, 7.5], ['p', 27, 97, 39, 99, 30, 106]], round: 7, bulge: 0.55, soft: true, rim: true, cast: 1, inner: 1, dome: [33, 96, 8, 9] },
  // the forearm, thick with muscle below the elbow and slim at the wrist
  { name: 'foreL', layer: 'body', z: 21, mat: 'skin', prims: [['c', 17, 111, 40, 119, 5.5, 4], ['e', 23.5, 112, 7, 5.3]], round: 5, bulge: 0.35, soft: true, rim: true, cast: 2, bias: -0.05 },
  // her left arm (screen right): folded up in front, the hand by her cheek with the dynamite
  { name: 'armR', layer: 'body', z: 6, mat: 'skin', prims: [['c', 101, 98, 109, 116, 6.5, 5.5]], round: 7, bulge: 0.35, soft: true, rim: true, bias: -0.04 },
  { name: 'deltR', layer: 'body', z: 6.5, mat: 'skin', prims: [['e', 99, 95, 7.5, 7], ['p', 93, 98, 106, 97, 103, 106]], round: 7, bulge: 0.55, soft: true, rim: true, cast: 1, inner: 1, bias: -0.04, dome: [100, 96, 8, 9] },
  { name: 'foreR', layer: 'body', z: 24, mat: 'skin', prims: [['c', 109, 116, 97, 89, 5.5, 4], ['e', 106.5, 109, 5.6, 7]], round: 5, bulge: 0.35, soft: true, rim: true, cast: 3, bias: -0.02 },
  { name: 'stick', layer: 'body', z: 25, mat: 'dyn', prims: [['p', 84, 58, 90, 56, 96, 80, 90, 82]], round: 3, bulge: 0.2, rim: true, cast: 2 },
  // the heel of the hand round the dynamite, over the wrist (the fingers are drawn by hand, below)
  { name: 'handR', layer: 'body', z: 26, mat: 'skin', prims: [['e', 98, 87, 4.5, 4.5]], round: 3, bulge: 0.4, rim: true, cast: 2 },
  // a polka-dot scarf tied in a bow at the back of the hive
  { name: 'bowKnot', layer: 'head', z: 44, mat: 'top', prims: [['e', 45, 41, 3, 3]], round: 2, bulge: 0.4, cast: 1, rim: true },
  { name: 'bowLoops', layer: 'head', z: 43.5, mat: 'top', prims: [['p', 45, 41, 36, 33, 34, 38, 37, 44], ['p', 45, 41, 50, 32, 54, 35, 50, 43]], round: 2.5, bulge: 0.4, cast: 1, rim: true, inner: 1 },
  { name: 'bowTails', layer: 'head', z: 43.4, mat: 'top', prims: [['p', 44, 42, 40, 52, 43, 53, 46, 44], ['p', 46, 42, 49, 51, 52, 50, 47, 42]], round: 2, bulge: 0.3, rim: true, inner: 1 },
  // the head: a heart-shaped face, the chin turned a little right
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 65, 55, 16, 17.5], ['e', 68, 65, 13.5, 11], ['e', 51, 60, 4, 6]], round: 10, bulge: 0.3, soften: 0.5, rim: true, cast: 3 },
  // the beehive, swept up off the forehead, and the hair over the back of the head
  { name: 'hair', layer: 'head', z: 42, mat: 'hair', group: 'hairG', prims: [['e', 60, 32, 18.5, 18], ['e', 60, 21, 11.5, 11], ['e', 51, 53, 9.5, 14], ['-e', 74, 66, 16.5, 21], ['-e', 64, 62, 13, 15], ['-e', 51, 63, 3.5, 5]], round: 7, bulge: 0.45, soft: true, rim: true, cast: 3 },
];

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  // the fabric gathered under the bust: a soft crease along the underside of each swell (the dots follow it)
  { name: 'bustFold', layer: 'body', z: 11, on: TOP, px: [[55, 103, 14, 10], [80, 102, 13, 10]].flatMap(([cx, cy, rx, ry]) => {
    const seen = new Set(), px = [];
    for (let a = 0.12 * Math.PI; a <= 0.8 * Math.PI; a += 0.03) {
      const x = Math.round(cx + rx * Math.cos(a)), y = Math.round(cy + ry * Math.sin(a) - 0.5);
      if (!seen.has(`${x},${y}`)) { seen.add(`${x},${y}`); px.push([x, y, '<']); }
    }
    return px;
  }) },
  { name: 'dots', layer: 'body', z: 12, px: dots(), on: TOP, follow: true },
  { name: 'swirl', layer: 'head', z: 44, px: swirl(), on: ['hair'] },
  { name: 'bowDots', layer: 'head', z: 45, px: [[38, 36, 'dot', 3], [37, 39, 'dot', 3], [51, 35, 'dot', 3], [49, 39, 'dot', 2], [45, 40, 'dot', 3], [42, 47, 'dot', 2], [49, 46, 'dot', 2]], on: ['bowKnot', 'bowLoops', 'bowTails'], follow: true },
  // brows: thin, high arches; up for the flare and the wink
  ov('browN', 'head', 46, 55, 47, ['...lll..', '.ll...l.', 'l.......'], { variant: ['brow', 'down'] }),
  ov('browF', 'head', 46, 71, 47, ['.ll..', 'l..l.'], { variant: ['brow', 'down'] }),
  ov('browN-up', 'head', 46, 55, 46, ['...lll..', '.ll...l.', 'l.......'], { variant: ['brow', 'up'] }),
  ov('browF-up', 'head', 46, 71, 45, ['.ll..', 'l..l.', '.....'], { variant: ['brow', 'up'] }),
  // eyes: a big lidded eye with a cat-eye flick, lashes, a blue iris; the far eye narrower (turned away)
  ov('eyeN-open', 'head', 46, 55, 51, ['..LLLLL.L', '.LWiIiWLL', '.wWiiiw..', '..kkkk...'], { variant: ['eyes', 'open'] }),
  ov('eyeF-open', 'head', 46, 71, 51, ['LLLLL.', 'WiIiLL', 'wiiw..', '.kk...'], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 46, 55, 51, ['.........', '........L', '.LLLLLLL.', '..l.l.l..'], { variant: ['eyes', 'shut'] }),
  ov('eyeF-shut', 'head', 46, 71, 51, ['......', '.....L', 'LLLLL.', '.l.l..'], { variant: ['eyes', 'shut'] }),
  ov('eyeN-wink', 'head', 46, 55, 51, ['.........', '........L', '.LLLLLLL.', '..l.l.l..'], { variant: ['eyes', 'wink'] }),
  ov('eyeF-wink', 'head', 46, 71, 51, ['LLLLL.', 'WiIiLL', 'wiiw..', '.kk...'], { variant: ['eyes', 'wink'] }),
  // the nose: a small lit bridge and a shadowed tip
  ov('nose', 'head', 46, 67, 55, ['.S..', '.SS.', '.SSk', 'HSsk', '.kk.']),
  // lips: a red bow; the smile, and the wink's smirk
  ov('mouth-smile', 'head', 47, 63, 64, ['.kRRkRRk..', 'kRPPRPPRRk', '.krrrrrrk.', '..kkkkk...'], { variant: ['mouth', 'smile'] }),
  ov('mouth-smirk', 'head', 47, 63, 63, ['.........k', '.kRRkRRkRk', 'kRPPRPPRk.', '.krrrrrk..', '..kkkk....'], { variant: ['mouth', 'smirk'] }),
  ov('mole', 'head', 47, 76, 62, ['l']),
  { name: 'faceShade', layer: 'head', z: 45, px: faceShade(), on: ['head'] },
  { name: 'neckShadow', layer: 'body', z: 9, px: neckShadow(), on: ['shoulders'] },
  // the collarbones catching the light, the hollow of the throat between them
  ov('collar', 'body', 9, 54, 86, [
    '>>>.............>>>>.',
    '<<<>>>>.......>>>>..',
    '...<<<<<..<.<<<<....',
  ], { on: ['shoulders'] }),
  // the neck: the two long muscles from behind the ears down to the hollow of the throat, lit on the near side
  { name: 'neckLines', layer: 'body', z: 9, on: ['shoulders'], px: [
    ...[[61, 77], [62, 79], [62, 80], [63, 82], [64, 84], [64, 85]].flatMap(([x, y]) => [[x, y, '<'], [x - 1, y, '>']]),
    ...[[76, 78], [75, 80], [75, 81], [74, 83], [73, 85]].map(([x, y]) => [x, y, '<'])] },
  // a spit curl on the forehead, under the swept-up front of the hive
  ov('curlH', 'head', 45, 63, 43, ['..mmm.', '.mhnhm', 'mh..mm', 'mh....', '.mh...', '..m...']),
  // the gold hoop under the near ear
  ov('hoop', 'head', 47, 48, 64, ['.qyq.', 'q...q', 'y...q', 'g...q', 'q...q', '.qgq.']),
  // the dynamite's paper band and its short unlit fuse
  ov('stick-band', 'body', 27, 86, 64, ['.WWWWW.', 'WWWWWWW', 'wwwwwww', 'wwwww..'], { on: ['stick'], follow: false }),
  ov('stick-fuse', 'body', 27, 86, 52, ['f.', '.f', '.f', 'f.']),
  // the hand on her hip, and the fist round the dynamite (the fingers wrapped round it from the right, the thumb over
  // the top, a red nail at each fingertip where it curls round the stick's near side)
  ov('hipHand', 'body', 27, 38, 112, HIP_HAND),
  { name: 'stickFist', layer: 'body', z: 27, px: [...fist(89, 76, { widths: [8, 9, 9, 7], fh: 3, side: 'l' }),
    ...[79, 82, 85, 88].map((y, i) => [89 + (i === 3 ? 2 : 1), y, 'lip', i === 0 ? 3 : 2]), [90, 77, 'lip', 3]] },
  // the arms: a lit plane along the top of each limb, a core shadow under it; the elbow's point, the crease inside it
  { name: 'armL-planes', layer: 'body', z: 23, px: limbPlanes(33, 95, 17, 111, 7.5, 5.5, [[0.15, 0.4], [0.55, 0.8]], [[0.2, 0.75]]), on: ['armL'] },
  { name: 'foreL-planes', layer: 'body', z: 23, px: limbPlanes(17, 111, 40, 119, 5.5, 4.2, [[0.1, 0.3], [0.42, 0.75]], [[0.1, 0.45]]), on: ['foreL'] },
  { name: 'foreR-planes', layer: 'body', z: 27, px: limbPlanes(109, 116, 97, 89, 5.5, 4.2, [[0.15, 0.45], [0.6, 0.8]], [[0.1, 0.5]]), on: ['foreR'] },
  { name: 'elbowL', layer: 'body', z: 23, px: [[13, 110, '>'], [13, 111, '>'], [14, 109, '>'], [20, 113, '<'], [21, 113, '<'], [21, 112, '<']], on: ['armL', 'foreL'] },
  { name: 'elbowR', layer: 'body', z: 27, px: [[107, 119, '>'], [108, 120, '>'], [110, 120, '>']], on: ['foreR', 'armR'] },
  { name: 'shoulderCaps', layer: 'body', z: 23, px: [...arcPx(34, 95, 6, 5.5, 3.5, 4.6, '>'), ...arcPx(99, 95, 6, 5.5, 4.2, 5.0, '>')], on: ['deltL', 'deltR'] },
  // the top: the ruffle's pleats, the gathers under the elastic, a sheen on each swell, the pinch at the hip
  { name: 'pleats', layer: 'body', z: 11.5, px: pleats(), on: ['ruffle'] },
  { name: 'gathers', layer: 'body', z: 10.6, px: gathers(), on: TOP },
  { name: 'sheen', layer: 'body', z: 10.7, px: [...arcPx(55, 103, 10, 6.5, 3.6, 4.4, '>'), ...arcPx(80, 102, 9, 6.5, 3.7, 4.4, '>')], on: TOP },
  // the dynamite: a hard shine down the lit side of the paper tube, and the paper's spiral wrap seams
  { name: 'stick-wrap', layer: 'body', z: 26.5, on: ['stick'], px: [
    ...Array.from({ length: 17 }, (_, k) => [Math.round(85.6 + (k + 1) * 0.25), 58 + k, 'dyn', k > 4 && k < 7 ? 3 : 4]).filter(([, y]) => y < 63 || y > 68),
    ...[59, 69, 73].flatMap(y => Array.from({ length: 4 }, (_, k) => [Math.round(87 + (y - 58) * 0.25) + k, y + (k >> 1), 'dyn', 1]))] },
];

const fuseOv = burnt => ({ name: `fuse-${burnt}`, layer: 'head', z: 45, px: fuse(burnt), variant: ['burnt', String(burnt)] });
const sparkOv = (size, burnt) => ({ name: `spark-${size}`, layer: 'head', z: 49, px: spark(size, burnt), variant: ['spark', size] });
overlays.push(fuseOv(0), fuseOv(1), sparkOv('a', 0), sparkOv('b', 0), sparkOv('flare', 1), sparkOv('sputter', 1), sparkOv('catch', 0));
for (const s of [1, 2, 3, 4]) overlays.push({ name: `curl-${s}`, layer: 'fx', z: 50, px: curl(s), variant: ['curl', String(s)] });

export const DOLLY = {
  key: 'dolly', w: W, h: H,
  matOrder: ['skin', 'hair', 'top', 'dot', 'lip', 'eye', 'ink', 'gold', 'dyn', 'fuse', 'spark', 'smoke'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    l: 'ink:1', L: 'ink:0',
    w: 'dot:3', W: 'dot:4',
    i: 'eye:1', I: 'eye:3',
    r: 'lip:1', R: 'lip:2', P: 'lip:3',
    q: 'gold:1', g: 'gold:2', y: 'gold:4',
    f: 'fuse:1', p: 'lip:4',
    m: 'hair:0', h: 'hair:2', n: 'hair:4',
  },
  defaults: { eyes: 'open', brow: 'down', mouth: 'smile', burnt: '0', spark: 'a', curl: 'none' },
  frames: [
    { ms: 800, show: {} },
    { ms: 130, show: { eyes: 'shut', spark: 'b' } },
    { ms: 450, layers: { body: [0, -1] }, show: { spark: 'b' } },
    { ms: 400, layers: { body: [0, -1], head: [0, -1] }, show: { spark: 'flare', burnt: '1', brow: 'up' } },
    { ms: 350, layers: { head: [0, -1] }, show: { spark: 'sputter', burnt: '1', curl: '1' } },
    { ms: 500, show: { eyes: 'wink', mouth: 'smirk', brow: 'up', spark: 'catch', curl: '2' } },
    { ms: 400, show: { mouth: 'smirk', spark: 'b', curl: '3' } },
    { ms: 650, show: { spark: 'a', curl: '4' } },
  ],
  treatments: {
    // Rendered: the same treatment as Vinnie's B (four tones and an outline, the light checker on soft turns, a
    // selective outline on lit edges, the lava's orange rim on the shadow side)
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x4a1a2e, 0x9a4a52, 0xd4886e, 0xf0b892, 0xffdcbc], rim: 0xff8a3a },
        hair: { tones: [0x3e0a2c, 0x8a2258, 0xc8407e, 0xf070a8, 0xffb4d6], rim: 0xff9a5a },
        top: { tones: [0x3a0a1c, 0x7a1428, 0xb4202e, 0xdc3a3a, 0xff7462], rim: 0xff9a3a },
        dot: { tones: [0x3a1a2a, 0x9a8aa8, 0xcfc6da, 0xf2ecf2, 0xffffff], rim: 0xffb070 },
        lip: { tones: [0x3a0a18, 0x8a1428, 0xc8203a, 0xf04a5a, 0xff9a9a] },
        eye: { tones: [0x10182a, 0x1e3e62, 0x2e6ea0, 0x62a8d8, 0xdff0ff] },
        ink: { tones: [0x140a14, 0x3a1a2a, 0x3a2232, 0x5a3a4a, 0x5a3a4a] },
        gold: { tones: [0x4a1e0e, 0x985214, 0xd6961e, 0xf6d24a, 0xfff6c8] },
        dyn: { tones: [0x3a0a10, 0x7a1418, 0xb02a1e, 0xd84a2a, 0xf47a4a], rim: 0xff9a4a },
        fuse: { tones: [0x140a08, 0x2a1a10, 0x4a3420, 0x6a4a2c, 0x8a6a40] },
        spark: { tones: [0x5a1408, 0xe8481a, 0xffa232, 0xf6d24a, 0xfff6c8] },
        smoke: { tones: [0x463f5e, 0x6e6a92, 0xa8a6c4, 0xdcdae6, 0xdcdae6] },
      },
    },
  },
};
