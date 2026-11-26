// LADY VOLTAGE, waist up: a punk electrician with a crest of electric-blue spikes, one hand on her hip, the other
// raised with a pair of insulated pliers. 128x128, light from the upper left, the lava's orange rim on the shadow
// side, the face turned a little to screen right. The loop: a breath, a chew of gum, the pliers snap shut and an
// arc crawls up through her hair and cracks off the spike tips (a cold blue rim on her for those frames), a blink.
import { bolt, star, fist, merge } from './kit-c.js';

const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
// the spikes of the crest: [base-left x, y, base-right x, y, tip x, y]
const SPIKES = [
  [46, 36, 50, 24, 28, 14],
  [49, 26, 57, 17, 38, 3],
  [55, 19, 65, 14, 54, 0],
  [63, 14, 73, 15, 72, 0],
  [71, 15, 79, 21, 89, 4],
  [77, 20, 83, 29, 100, 17],
];
const parts = [
  // the torso: square shoulders, a lean chest, the waist pulled in; the top covers most of it
  { name: 'torso', layer: 'body', z: 10, mat: 'skin', prims: [['p', 54, 60, 76, 60, 96, 68, 100, 78, 90, 94, 86, 110, 90, 128, 38, 128, 42, 110, 38, 94, 28, 78, 32, 68]], round: 8, bulge: 0.3, rim: true, cast: 2 },
  // the hips and the hem of the top below the ribs: they stay put while the chest above breathes
  { name: 'hips', layer: 'hips', z: 9, mat: 'top', group: 'top', soft: true, rim: true, round: 9, bulge: 0.35, open: 'b', prims: [['p', 42, 104, 86, 104, 90, 128, 38, 128]] },
  { name: 'neck', layer: 'head', z: 11, mat: 'skin', prims: [['c', 65, 52, 64, 67, 7, 8]], round: 6, bulge: 0.2, rim: true, toneShift: 0.08 },
  // the black sleeveless top: a scooped neck, deep armholes, the hem below the frame
  { name: 'top', layer: 'body', z: 14, mat: 'top', soft: true, rim: true, round: 9, bulge: 0.35, cast: 2, group: 'top',
    prims: [['p', 38, 72, 50, 67, 78, 67, 92, 72, 94, 82, 88, 96, 85, 110, 89, 128, 39, 128, 43, 110, 40, 96, 34, 82], ['-e', 64, 65, 11, 7]] },
  // the hip arm (screen left): the shoulder flowing into the upper arm, out to the elbow, the forearm back to the hip
  { name: 'upperL', layer: 'body', z: 30, mat: 'skin', group: 'armL', prims: [['e', 33, 75, 8.5, 7.5], ['c', 31, 78, 15, 100, 7.5, 5.5]], round: 7, bulge: 0.35, soft: true, rim: true, cast: 2 },
  { name: 'foreL', layer: 'body', z: 31, mat: 'skin', group: 'armL', prims: [['c', 15, 100, 35, 114, 5.5, 4.8]], round: 5, bulge: 0.3, rim: true, cast: 2 },
  // the raised arm (screen right): the shoulder into the upper arm out to the elbow, the forearm standing up
  { name: 'upperR', layer: 'body', z: 30, mat: 'skin', group: 'armR', prims: [['e', 95, 74, 8.5, 7.5], ['c', 97, 77, 116, 95, 7, 5.5]], round: 7, bulge: 0.35, soft: true, rim: true, cast: 2, bias: -0.03 },
  { name: 'foreR', layer: 'body', z: 31, mat: 'skin', prims: [['c', 117, 94, 112, 66, 5.5, 4.5]], round: 5, bulge: 0.3, rim: true, cast: 2, bias: -0.02 },
  // the head: a cranium over a narrower jaw and a pointed chin
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 65, 34, 17.5, 20], ['e', 69, 50, 10, 8.5]], round: 15, bias: 0.05, bulge: 0.3, soften: 0.5, rim: true, cast: 3 },
  // the hair: a cap over the crown, a sharp fringe sweeping to screen right, and the crest of spikes
  { name: 'hair', layer: 'head', z: 42, mat: 'hair', round: 5, bulge: 0.5, cast: 2,
    prims: [['e', 63, 21, 19.5, 10], ['p', 50, 21, 83, 17, 86, 28, 82, 24, 79, 28, 74, 22, 69, 26, 64, 21, 58, 25, 54, 22, 51, 27],
      ['p', 79, 19, 88, 21, 90, 33, 87, 41, 84, 33, 81, 27]] },
  ...SPIKES.map(([ax, ay, bx, by, tx, ty], i) => ({ name: `spike${i}`, layer: 'head', z: 41 - i * 0.01, mat: 'hair', group: 'crest', round: 3, bulge: 0.6, cast: 2, prims: [['p', ax, ay, bx, by, tx, ty]] })),
];

// ---- generated pieces ---------------------------------------------------------------------------------
// the insulated pliers in the raised fist: the steel jaws standing above it (open or shut), the yellow grips
// coming out below and splaying in front of the forearm
function pliers(open) {
  const px = [], put = (x, y, m, t) => px.push([x, y, m, t]);
  for (let k = 0; k < 14; k++) { // the grips
    const y = 66 + k, a = Math.round(k * 0.35), b = Math.round(k * 0.2);
    put(108 - a, y, 'brass', 0); put(109 - a, y, 'brass', 3); put(110 - a, y, 'brass', 2); put(111 - a, y, 'brass', 0);
    put(113 + b, y, 'brass', 0); put(114 + b, y, 'brass', 2); put(115 + b, y, 'brass', 1); put(116 + b, y, 'brass', 0);
  }
  for (const x of [108, 109, 110, 111]) put(x - 5, 80, 'brass', 0);
  for (const x of [113, 114, 115, 116]) put(x + 3, 80, 'brass', 0);
  // the head: shut, a tapering nose with the seam between the jaws; open, two prongs parting towards the tips
  const c = 112, WS = [7, 7, 6, 5, 5, 4, 4, 3, 3, 2];
  for (let k = 0; k < WS.length; k++) {
    const y = 53 - k;
    if (!open) {
      const w = WS[k], x0 = c - (w >> 1);
      for (let i = 0; i < w; i++) {
        const x = x0 + i, seam = x === c && k > 1 && k < WS.length - 1;
        put(x, y, 'steel', i === 0 || i === w - 1 ? 0 : seam ? 1 : x < c ? (k > 2 ? 4 : 3) : 2);
      }
    } else {
      const sp = Math.min(3, (k + 1) >> 1) - 1, w = k < 2 ? 4 : 3;
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? c - sp - w : c + 1 + sp;
        for (let i = 0; i < w; i++) put(x0 + i, y, 'steel', i === 0 || i === w - 1 ? 0 : side < 0 ? 4 : 2);
      }
    }
  }
  put(c - 1, 51, 'steel', 1); put(c, 51, 'steel', 0); // the pivot rivet
  return px;
}

// the arc: crawling up through the crest from the nape, in three stages, forking to the tips on the last
function arc(stage) {
  if (stage === 1) return bolt([[52, 30], [50, 24], [47, 17]], { seed: 3 });
  if (stage === 2) return bolt([[52, 30], [48, 21], [44, 12], [41, 6]], { seed: 5 });
  return merge(
    bolt([[52, 30], [48, 21], [43, 11], [39, 4]], { seed: 5 }),
    bolt([[48, 21], [38, 18], [30, 15]], { seed: 9, glow: 0 }),
    bolt([[44, 12], [50, 7], [54, 2]], { seed: 11, glow: 0 }),
    star(38, 3, 2), star(28, 14, 2), star(54, 1, 1),
  );
}
// the spike tips, white-hot little sparks that idle in turn
const tips = on => SPIKES.flatMap(([, , , , tx, ty], i) => ((i + on) % 2 ? [[tx, ty, 'spark', 3]] : [[tx, ty, 'spark', 4], [tx + (tx < 64 ? 1 : -1), ty + 1, 'spark', 2]]));

// comb lines in the fringe: dark partings from the crown down to each point of the fringe, a lit streak beside each
function strands() {
  const px = [];
  for (const [x1, y1] of [[50, 29], [58, 25], [69, 26], [79, 28], [86, 28]]) {
    const x0 = 62 + (x1 - 66) * 0.3, y0 = 13;
    for (let k = 4; k <= 15; k++) {
      const t = k / 15, x = Math.round(x0 + (x1 - x0) * t * t), y = Math.round(y0 + (y1 - y0) * t);
      px.push([x + 3, y - 2, '<']);
      if (k > 6 && k < 13) px.push([x + 1, y - 2, 'hair', 4]);
    }
  }
  return px;
}

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  ov('ear', 'head', 45, 46, 36, [
    '.###.',
    '#SSs#',
    '#Skss',
    '#Sks#',
    '#SSk#',
    '.#k#.',
  ]),
  ov('earring', 'head', 46, 47, 42, ['.y.', 'yY.', '.yY', 'Yy.', 'y..']),
  ov('browN', 'head', 46, 54, 31, ['....hhhhh..', '.hhh.....h.', 'h..........']),
  ov('browF', 'head', 46, 72, 29, ['..hhhh..', '.h....h.', 'h.......']),
  ov('eyeN', 'head', 46, 54, 35, [
    'e..........',
    '.eeeeeeeee.',
    '.eWWWppWWe.',
    '..eWWpPWWk.',
    '...kkkkkk..',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeF', 'head', 46, 72, 34, [
    '.........e',
    '.eeeeeeee.',
    '.eWWppWe..',
    '..kWpPk...',
    '...kkk....',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 46, 54, 35, ['e..........', '.SSSSSSSSS.', '.SSSSSSSSS.', '..eeeeeeek.', '...kkkkkk..'], { variant: ['eyes', 'shut'] }),
  ov('eyeF-shut', 'head', 46, 72, 34, ['.........e', '.SSSSSSSS.', '.SSSSSSS..', '..eeeeek..', '...kkk....'], { variant: ['eyes', 'shut'] }),
  ov('nose', 'head', 46, 67, 37, [
    '...S..',
    '...Sk.',
    '...Ssk',
    '..SSsk',
    '.SKSsk',
    '..k#k#',
  ]),
  ov('mouth-smirk', 'head', 47, 63, 47, [
    '.........p#',
    '.#pppppppp.',
    '..lLMLLl#..',
    '...kllk....',
  ], { variant: ['mouth', 'smirk'] }),
  ov('mouth-chew', 'head', 47, 63, 47, [
    '...........',
    '..#pppppp#.',
    '...lLMLl#..',
    '....kkk....',
  ], { variant: ['mouth', 'chew'] }),
  ov('choker', 'head', 13, 57, 61, ['ttttttttttttttt', 'TTTTTTTTTTTTTTT', '......iIi......', '.......i.......'], { on: ['neck'] }),
  // a stencilled lightning bolt on the chest
  ov('patch', 'body', 17, 70, 76, [
    '.......uYu',
    '.....uYyu.',
    '...uYyu...',
    '.uYYYYYYu.',
    '..uuuYyu..',
    '....uYu...',
    '...uyu....',
    '..uyu.....',
    '.uu.......',
  ]),
  { name: 'strands', layer: 'head', z: 43, px: strands(), on: ['hair'] },
  ov('creases', 'body', 16, 42, 92, ['..<<<<<.......<<<<<<..', '<<.....<<...<<......<<'], { on: ['top'] }),
  { name: 'fistR', layer: 'body', z: 38, px: fist(107, 54, { widths: [9, 9, 9, 8], fh: 3, side: 'l' }) },
  { name: 'fistL', layer: 'body', z: 38, px: fist(33, 109, { widths: [9, 9, 9, 8], fh: 3, thumb: false }) },
  { name: 'pliers-shut', layer: 'body', z: 39, px: pliers(false), variant: ['pliers', 'shut'] },
  { name: 'pliers-open', layer: 'body', z: 39, px: pliers(true), variant: ['pliers', 'open'] },
  { name: 'tips-a', layer: 'head', z: 49, px: tips(0), variant: ['tips', 'a'] },
  { name: 'tips-b', layer: 'head', z: 49, px: tips(1), variant: ['tips', 'b'] },
  ...[1, 2, 3].map(s => ({ name: `arc-${s}`, layer: 'head', z: 50, px: arc(s), variant: ['arc', String(s)] })),
  { name: 'jaw-spark', layer: 'body', z: 40, px: star(112, 39, 2), variant: ['jaw', 'big'] },
  { name: 'jaw-spark-s', layer: 'body', z: 40, px: star(112, 40, 1), variant: ['jaw', 'small'] },
];

export const VOLTAGE = {
  key: 'voltage', w: W, h: H,
  matOrder: ['skin', 'hair', 'top', 'spark', 'brass', 'steel', 'lip'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', K: 'skin:4', W: 'steel:4', w: 'steel:3', h: 'hair:0', e: 'top:0',
    t: 'top:0', T: 'top:2',
    i: 'steel:2', I: 'steel:4',
    y: 'brass:2', Y: 'brass:3', u: 'brass:1',
    p: 'lip:0', P: 'lip:2', l: 'lip:1', L: 'lip:2', M: 'lip:3',
  },
  defaults: { eyes: 'open', mouth: 'smirk', pliers: 'shut', tips: 'a', arc: 'none' },
  frames: [
    { ms: 700, show: {} },
    { ms: 420, layers: { body: [0, -1], head: [0, -1] }, show: { mouth: 'chew', tips: 'b' } },
    { ms: 380, layers: { body: [0, -1], head: [0, -1] }, show: { pliers: 'open' } },
    { ms: 160, layers: { body: [0, -1], head: [0, -1] }, show: { arc: '1', tips: 'b', jaw: 'big' }, swap: { skin: 'arc' } },
    { ms: 140, show: { arc: '2', jaw: 'small' }, swap: { skin: 'arc', hair: 'arc' } },
    { ms: 220, show: { arc: '3', tips: 'b' }, swap: { skin: 'arc', hair: 'arc' } },
    { ms: 130, show: { eyes: 'shut', mouth: 'chew' } },
    { ms: 1450, show: { mouth: 'chew' } },
  ],
  treatments: {
    // B, rendered (the look Eddie picked): five tones and a tinted outline, the checker on soft turns, a selective
    // outline on lit edges, the lava's orange rim on the shadow side; her own accent is cold electric blue
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x3a1a30, 0x9a6672, 0xd0a096, 0xf0c6ae, 0xfde6d4], rim: 0xff8a3a },
        'skin:arc': { tones: [0x3a1a30, 0x9a6672, 0xd0a096, 0xf0c6ae, 0xfde6d4], rim: 0x6ad8ff },
        hair: { tones: [0x0e1036, 0x1a2478, 0x2846c0, 0x3c6ae8, 0x7aa8ff] },
        'hair:arc': { tones: [0x1a2478, 0x2846c0, 0x3c6ae8, 0x7aa8ff, 0xc8f0ff] },
        top: { tones: [0x0a0810, 0x1c1828, 0x2e2840, 0x463e60, 0x6a6088], rim: 0xc8602a },
        spark: { tones: [0x1a2a8a, 0x3a6aff, 0x6ad8ff, 0xc8f0ff, 0xffffff] },
        brass: { tones: [0x4a2008, 0xa05a10, 0xe8a818, 0xffe14a, 0xfff4b0] },
        steel: { tones: [0x1a1a2a, 0x4a4e66, 0x7a80a0, 0xb4bad0, 0xeef0ff] },
        lip: { tones: [0x2a0e3a, 0x5a2a6a, 0x8a4aa8, 0xb07ad0, 0xd8a8f0] },
      },
    },
  },
};
