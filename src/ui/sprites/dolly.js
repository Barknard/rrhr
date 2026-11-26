// DOLLY DETONATOR, waist up: a rockabilly demolition girl. A pink beehive with a fuse burning out of the top, a
// rolled bang, cat-eye liner and red lips, gold hoops, an off-the-shoulder red polka-dot top. One hand on her hip,
// the other holding a stick of dynamite up by her cheek like a lipstick. 128x128, light from the upper left, the face
// turned a little to screen right (towards the driver card), the same build as vinnie.js.
// The loop: the fuse fizzes, flares and drops a notch, sputters out a curl of smoke and catches again; she breathes,
// blinks, and gives the player a wink.
const W = 128, H = 128;

// ---- generated pieces ---------------------------------------------------------------------------------
// The fuse: a twisted cord out of the top of the hive, as [x, y] from the hive up to the tip.
const FUSE = [[60, 11], [60, 10], [61, 9], [61, 8], [62, 7], [63, 6], [64, 5], [65, 4], [66, 4]];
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
      [3, -3, 3], [-3, -3, 2], [5, -2, 2], [-4, -5, 3], [4, -6, 1], [6, 2, 2], [-5, 1, 1], [2, -6, 2]]) put(dx, dy, t);
  }
  return px;
}

// A small curl of smoke off the fuse after the sputter, at stage 1..4: rising, drifting right, thinning out.
function curl(stage) {
  const [tx, ty] = FUSE[FUSE.length - 2], px = [];
  const path = s => [tx + 2 + 16 * s + 1.5 * Math.sin(s * 9), ty - 1 - 1.2 * s + Math.sin(s * 6)];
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

// ---- the masses ---------------------------------------------------------------------------------------
const parts = [
  // the torso in the off-the-shoulder top: a nipped waist, the bust a soft swell under the polka dots
  { name: 'shoulders', layer: 'body', z: 8, mat: 'skin', prims: [['e', 67, 95, 33, 9], ['p', 60, 80, 78, 80, 98, 90, 36, 90], ['c', 69, 74, 69, 86, 6.5, 7.5]], round: 6, bulge: 0.3, cast: 2, rim: true },
  { name: 'top', layer: 'body', z: 10, mat: 'top', prims: [['p', 32, 96, 50, 90, 66, 93, 84, 89, 101, 94, 99, 106, 91, 117, 94, 128, 41, 128, 43, 117, 35, 106], ['e', 55, 103, 14, 10], ['e', 80, 102, 13, 10]], round: 7, bulge: 0.4, soft: true, rim: true, open: 'b', cast: 2 },
  { name: 'ruffle', layer: 'body', z: 11, mat: 'dot', prims: [['c', 31, 96, 50, 90, 2.3], ['c', 50, 90, 66, 93, 2.3], ['c', 66, 93, 84, 89, 2.3], ['c', 84, 89, 102, 94, 2.3]], round: 2, bulge: 0.2, inner: 1, toneShift: -0.08 },
  // her right arm (screen left): elbow out, hand on the hip
  { name: 'armL', layer: 'body', z: 20, mat: 'skin', prims: [['c', 33, 95, 17, 111, 7.5, 5.5], ['e', 34, 95, 7.5, 7]], round: 7, bulge: 0.35, rim: true, cast: 2 },
  { name: 'foreL', layer: 'body', z: 21, mat: 'skin', prims: [['c', 17, 111, 40, 119, 5.5, 4.2]], round: 5, bulge: 0.3, rim: true, cast: 2 },
  { name: 'handL', layer: 'body', z: 22, mat: 'skin', prims: [['e', 44, 119, 6, 5.5], ['c', 45, 115, 51, 120, 2.6]], round: 3, bulge: 0.4, rim: true, cast: 2 },
  // her left arm (screen right): folded up in front, the hand by her cheek with the dynamite
  { name: 'armR', layer: 'body', z: 6, mat: 'skin', prims: [['c', 100, 96, 109, 116, 7, 5.5], ['e', 99, 95, 7.5, 7]], round: 7, bulge: 0.35, rim: true, bias: -0.04 },
  { name: 'foreR', layer: 'body', z: 24, mat: 'skin', prims: [['c', 109, 116, 97, 89, 5.5, 4.2]], round: 5, bulge: 0.35, rim: true, cast: 3, bias: -0.02 },
  { name: 'stick', layer: 'body', z: 25, mat: 'dyn', prims: [['p', 84, 58, 90, 56, 96, 80, 90, 82]], round: 3, bulge: 0.2, rim: true, cast: 2 },
  { name: 'handR', layer: 'body', z: 26, mat: 'skin', prims: [['e', 96, 86, 5.5, 5.5], ['c', 91, 80, 99, 79, 2.3], ['c', 91, 84, 100, 84, 2.3]], round: 3, bulge: 0.4, rim: true, cast: 2 },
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
  { name: 'bustFold', layer: 'body', z: 11, on: ['top'], px: [[55, 103, 14, 10], [80, 102, 13, 10]].flatMap(([cx, cy, rx, ry]) => {
    const seen = new Set(), px = [];
    for (let a = 0.12 * Math.PI; a <= 0.8 * Math.PI; a += 0.03) {
      const x = Math.round(cx + rx * Math.cos(a)), y = Math.round(cy + ry * Math.sin(a) - 0.5);
      if (!seen.has(`${x},${y}`)) { seen.add(`${x},${y}`); px.push([x, y, '<']); }
    }
    return px;
  }) },
  { name: 'dots', layer: 'body', z: 12, px: dots(), on: ['top'], follow: true },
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
  // a spit curl on the forehead, under the swept-up front of the hive
  ov('curlH', 'head', 45, 63, 43, ['..mmm.', '.mhnhm', 'mh..mm', 'mh....', '.mh...', '..m...']),
  // the gold hoop under the near ear
  ov('hoop', 'head', 47, 48, 64, ['.qyq.', 'q...q', 'y...q', 'g...q', 'q...q', '.qgq.']),
  // the dynamite's paper band and its short unlit fuse
  ov('stick-band', 'body', 27, 86, 64, ['.WWWWW.', 'WWWWWWW', 'wwwwwww', 'wwwww..'], { on: ['stick'], follow: false }),
  ov('stick-fuse', 'body', 27, 86, 52, ['f.', '.f', '.f', 'f.']),
  // the hand on her hip: knuckles catching the light, the fingers spread down over the hip, red nails at the tips
  { name: 'hipFingers', layer: 'body', z: 27, px: [
    ...[[43, 115], [44, 115], [45, 115], [46, 116], [47, 116]].map(([x, y]) => [x, y, '>']),
    ...[[45, 118], [46, 119], [47, 120], [43, 119], [44, 120], [45, 121], [48, 117], [49, 118], [50, 119]].map(([x, y]) => [x, y, '<']),
    [48, 121, 'lip', 2], [46, 122, 'lip', 2], [51, 120, 'lip', 2]], on: ['handL'] },
  // the fingers round the dynamite: creases between them, lit knuckles
  { name: 'stickFingers', layer: 'body', z: 27, px: [
    ...[[92, 82], [93, 82], [94, 82], [95, 82], [96, 82], [97, 82], [92, 86], [93, 86], [94, 86], [95, 86], [96, 86]].map(([x, y]) => [x, y, '<']),
    ...[[92, 79], [93, 79], [92, 83], [93, 83]].map(([x, y]) => [x, y, '>'])], on: ['handR'] },
  // red nails on the hand by her cheek
  ov('nails', 'body', 27, 99, 78, ['R', '.', '.', '.', '.', 'R']),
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
        dot: { tones: [0x3a2a40, 0x9a8aa8, 0xcfc6da, 0xf2ecf2, 0xffffff], rim: 0xffb070 },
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
