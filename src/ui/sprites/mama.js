// MAMA MAYHEM, waist up: a stocky biker grandma in a black leather jacket over a red tee, pink curlers in her
// silver hair, a string of pearls, dark glasses slid down her nose so she stares over them, red lipstick and a
// toothpick. She thumps a fingerless-gloved fist into her open palm. 128x128, light from the upper left, the
// same build and treatment B as vinnie.js. The loop: a breath, the fist draws back and thumps the palm twice
// (the head nods with it), the toothpick flicks to the other corner, a pencilled brow goes up, a blink, a curler
// catches the light.
import { sparkle, bead } from './kit-b.js';

const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const JACKET = ['p', 14, 128, 15, 96, 19, 80, 30, 69, 48, 62, 64, 100, 80, 62, 98, 69, 109, 80, 113, 96, 114, 128];
const parts = [
  // silver hair: a set poof round the back and top of the head
  { name: 'hairBack', layer: 'head', z: 30, mat: 'hair', group: 'hair', prims: [['e', 59, 29, 21, 18], ['e', 48, 40, 11, 12]], round: 8, bulge: 0.5, soft: true, cast: 2, rim: true },
  // the neck, the red tee in the open jacket
  { name: 'neck', layer: 'body', z: 10, mat: 'skin', prims: [['c', 64, 54, 63, 68, 8]], round: 6, bulge: 0.2 },
  { name: 'tee', layer: 'body', z: 11, mat: 'tee', prims: [['p', 46, 64, 82, 64, 66, 112], ['-e', 64, 63, 10, 7]], round: 6, bulge: 0.35, soft: true },
  // the jacket body and a static copy for the hem (the breath never lifts it off the frame's foot)
  { name: 'jacket', layer: 'body', z: 16, mat: 'leather', soft: true, rim: true, round: 10, bulge: 0.35, cast: 2, open: 'b', group: 'jacketG', prims: [JACKET] },
  { name: 'hem', layer: 'base', z: 15, mat: 'leather', soft: true, rim: true, round: 10, bulge: 0.35, open: 'b', group: 'jacketG', prims: [JACKET] },
  // the jacket's belt round the waist (a band shaded like the rest of the leather)
  { name: 'belt', layer: 'body', z: 17, mat: 'leather', prims: [['r', 16, 117.5, 97, 4.5]], round: 2, bulge: 0.1, rim: true, cast: 1, open: 'lr' },
  // the wide biker lapels
  { name: 'lapelL', layer: 'body', z: 18, mat: 'leather', prims: [['p', 48, 62, 56, 65, 64, 100, 54, 86, 38, 74, 37, 68]], round: 3, bulge: 0.2, cast: 2, tilt: [-0.2, -0.15], rim: true },
  { name: 'lapelR', layer: 'body', z: 18, mat: 'leather', prims: [['p', 80, 62, 72, 65, 64, 100, 75, 85, 90, 73, 91, 67]], round: 3, bulge: 0.2, cast: 2, tilt: [0.25, -0.05], rim: true },
  // the near arm (screen left): shoulder, upper arm, the forearm across to the fist
  { name: 'shL', layer: 'body', z: 20, mat: 'leather', prims: [['e', 27, 80, 12, 11]], round: 10, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'armL', layer: 'body', z: 21, mat: 'leather', prims: [['c', 25, 82, 22, 105, 10, 9]], round: 9, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'foreL', layer: 'fist', z: 36, mat: 'leather', prims: [['c', 24, 108, 52, 93, 8.5, 7]], round: 7, bulge: 0.3, soft: true, rim: true, cast: 3 },
  // the far arm (screen right): shoulder, upper arm, the forearm across to the open palm
  { name: 'shR', layer: 'body', z: 20, mat: 'leather', prims: [['e', 101, 80, 12, 11]], round: 10, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'armR', layer: 'body', z: 21, mat: 'leather', prims: [['c', 103, 82, 107, 105, 10, 9]], round: 9, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'foreR', layer: 'body', z: 28, mat: 'leather', prims: [['c', 106, 110, 84, 106, 8.5, 7]], round: 7, bulge: 0.3, soft: true, rim: true, cast: 3, bias: -0.03 },
  // the open hand (far hand), palm up and flat across her middle, fingers to screen left, the thumb up behind
  { name: 'thumbR', layer: 'palm', z: 30, mat: 'skin', prims: [['c', 80, 104, 76, 97, 2.2, 1.9]], round: 2, bulge: 0.3, cast: 1, rim: true },
  { name: 'gloveR', layer: 'palm', z: 31, mat: 'leather', prims: [['e', 79, 106, 6, 4.5]], round: 3, bulge: 0.4, cast: 1, rim: true },
  { name: 'palm', layer: 'palm', z: 32, mat: 'skin', prims: [['e', 72, 104.5, 5, 3.2]], round: 3, bulge: 0.4, cast: 1, rim: true, tilt: [0, -0.5] },
  { name: 'fR1', layer: 'palm', z: 33, mat: 'skin', prims: [['c', 68, 103, 58.5, 102.5, 1.7, 1.5]], round: 1.6, bulge: 0.3, rim: true, tilt: [0, -0.4] },
  { name: 'fR2', layer: 'palm', z: 34, mat: 'skin', prims: [['c', 68, 105.5, 58, 105.5, 1.8, 1.6]], round: 1.7, bulge: 0.3, rim: true },
  { name: 'fR3', layer: 'palm', z: 35, mat: 'skin', prims: [['c', 69, 108, 60, 108.5, 1.7, 1.5]], round: 1.6, bulge: 0.3, rim: true },
  // the fist (near hand), knuckles out, coming down on the palm: the gloved back of the hand, the four
  // fingers curled under in a row (the glove is fingerless), the thumb folded across the front
  { name: 'fist', layer: 'fist', z: 40, mat: 'leather', prims: [['e', 62, 89, 9, 6.5], ['r', 53.5, 89, 17, 5]], round: 5, bulge: 0.4, cast: 2, rim: true },
  { name: 'k1', layer: 'fist', z: 41, mat: 'skin', prims: [['c', 56, 93, 56, 97.5, 2.1]], round: 2, bulge: 0.3, rim: true },
  { name: 'k2', layer: 'fist', z: 42, mat: 'skin', prims: [['c', 60.3, 93, 60.3, 98, 2.2]], round: 2, bulge: 0.3, rim: true },
  { name: 'k3', layer: 'fist', z: 43, mat: 'skin', prims: [['c', 64.6, 93, 64.6, 98, 2.2]], round: 2, bulge: 0.3, rim: true },
  { name: 'k4', layer: 'fist', z: 44, mat: 'skin', prims: [['c', 68.6, 92.5, 68.4, 97, 2]], round: 2, bulge: 0.3, rim: true },
  { name: 'thumbL', layer: 'fist', z: 45, mat: 'skin', prims: [['c', 52.5, 94, 60.5, 96.5, 2.2, 2]], round: 2, bulge: 0.3, cast: 1, rim: true },
  // the head: a round face with soft jowls, turned a little to screen right
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 63, 35, 16, 17], ['e', 66, 47, 14.5, 11], ['e', 69, 55, 9, 5]], round: 12, bulge: 0.3, soften: 0.4, bias: 0.09, tilt: [-0.08, -0.12], rim: true, cast: 4 },
  // the hair over the forehead, swept back, and the curlers rolled into it
  { name: 'hairFront', layer: 'head', z: 42, mat: 'hair', group: 'hair', prims: [['e', 60, 24, 17, 9], ['-e', 72, 33, 13, 6], ['e', 49, 33, 5, 10]], round: 5, bulge: 0.5, soft: true, cast: 2, rim: true },
];
// the curlers: short pink rollers set across the crown, the front ones in front of the hair
// [x, y, angle, half length, z]: a row across the crown, two down the back, two behind the front row
const CURLERS = [[45, 20, 0.7, 4, 44], [54, 13.5, 0.25, 4.5, 44.1], [65, 12, -0.05, 4.5, 44.2], [75, 15, -0.45, 4, 44.3],
  [41, 30, 1.45, 4, 44.4], [43, 41, 1.6, 3.5, 44.5], [56, 22, 0.1, 4, 43], [67, 21, -0.1, 3.5, 43.1]];
CURLERS.forEach(([x, y, a, l, z], i) => {
  const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
  parts.push({ name: `curler${i}`, layer: 'head', z, mat: 'curler', prims: [['c', x - dx, y - dy, x + dx, y + dy, 3.3]], round: 3, bulge: 0.4, cast: 2, rim: true });
});
// the glasses: two dark lenses slid down the nose, a bridge
parts.push(
  { name: 'nose', layer: 'head', z: 46, mat: 'skin', prims: [['c', 71, 40, 76, 48, 2.4, 3], ['e', 76, 49.5, 3.6, 2.6]], round: 3, bulge: 0.4, inner: 1, cast: 2 },
  { name: 'lensN', layer: 'head', z: 47, mat: 'shades', prims: [['p', 55, 42, 68, 42, 68, 46, 66, 48, 57, 48, 55, 46]], round: 2, bulge: 0.3, cast: 1 },

  { name: 'lensF', layer: 'head', z: 47, mat: 'shades', prims: [['p', 74, 42, 81, 41.5, 81, 45, 80, 47, 75, 47.5, 74, 46]], round: 2, bulge: 0.3, cast: 1 },
  { name: 'bridgeG', layer: 'head', z: 47, mat: 'shades', prims: [['c', 67.5, 43, 74.5, 43, 0.9]], round: 1, bulge: 0.2 },
  { name: 'armG', layer: 'head', z: 43, mat: 'shades', prims: [['c', 48, 40, 55.5, 43, 0.9]], round: 1, bulge: 0.2 },
);

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  ov('ear', 'head', 45, 47, 39, [
    '..###..',
    '.#SSs#.',
    '#SHSsk#',
    '#SkkSk.',
    '#Sk#Sk.',
    '#Skksk.',
    '#SSssk.',
    '.#SSk#.',
    '..#k#..',
  ]),
  ov('earring', 'head', 46, 49, 48, ['.c.', 'cCc', 'CPC', '.C.']),
  // pencilled brows, high and thin; the near one goes up when she's asking you twice
  ov('browN', 'head', 46, 55, 31, ['....####..', '..##kkkk##', '.#k.......'], { variant: ['brow', 'norm'] }),
  ov('browN-up', 'head', 46, 55, 29, ['.....##...', '...##kk##.', '.##k....k#', '#k........'], { variant: ['brow', 'up'] }),
  ov('browF', 'head', 46, 72, 31, ['.####', '#kkk.']),
  // the stare over the glasses: heavy lids, the irises looking straight out of the screen
  ov('eyeN-open', 'head', 46, 57, 35, [
    '..#####..',
    '.#WWhhW#.',
    '#WWhhhhW.',
    '.kkkkkkk.',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 46, 57, 35, [
    '..SSSSS..',
    '.SSSSSSS.',
    '#########',
    '.kkkkkkk.',
  ], { variant: ['eyes', 'shut'] }),
  ov('eyeF-open', 'head', 46, 74, 35, ['.####', '#Whh#', 'Whhh.', '.kkk.'], { variant: ['eyes', 'open'] }),
  ov('eyeF-shut', 'head', 46, 74, 35, ['.SSSS', 'SSSSS', '####.', '.kkk.'], { variant: ['eyes', 'shut'] }),
  // crow's feet and the bags under the eyes, smile lines, the rouge
  ov('lines', 'head', 45, 53, 34, [
    '<.......................',
    '.<......................',
    '<.......................',
  ]),
  ov('cheeks', 'head', 45, 56, 48, ['.rrr..............', 'rrrrr.............', '.rrr..............']),
  // red lips, pursed in a sly half smile
  ov('lips', 'head', 47, 61, 51, [
    '..........k#',
    '....###LL##.',
    '..##LLLLL#..',
    '.#LLllllL#..',
    '..#LLLLL#...',
    '...#####....',
    '....kkk.....',
  ]),
  // the smile line by the mouth, the soft fold under the chin
  ov('folds', 'head', 45, 58, 47, ['<...', '<...', '.<..', '.<..', '..<.'], { on: ['head'] }),
  ov('foldR', 'head', 45, 73, 50, ['.<', '.<', '<.', '<.'], { on: ['head'] }),
  // the years: two lines across the forehead, crow's feet at the outer eyes
  ov('forehead', 'head', 45, 59, 27, ['..<<<<<...<<<<..', '<<.....<<<....<<'], { on: ['head'] }),
  ov('crowsF', 'head', 47, 79, 36, ['<<', '...', '<<'], { on: ['head'] }),

  // the lens shine
  ov('lensHiN', 'head', 48, 57, 43, ['nn..', 'n...']),
  ov('lensHiF', 'head', 48, 75, 43, ['n']),
  // the jacket: the zip down the near edge of the opening, studs on the lapel points, a seam on each sleeve
  ov('cuffL', 'body', 31, 44, 96, ['<', '<', '<', '<', '<', '<', '<', '<', '<'], { on: ['foreL'] }),
  ov('cuffR', 'body', 31, 86, 98, ['<', '<', '<', '<', '<', '<', '<', '<', '<'], { on: ['foreR'] }),
  ov('seamL', 'body', 22, 16, 86, ['.<', '.<', '<.', '<.', '<.', '<.', '.<'], { on: ['armL'] }),
  ov('seamR', 'body', 22, 112, 86, ['<.', '<.', '.<', '.<', '.<', '.<', '<.'], { on: ['armR'] }),
  ov('tee-print', 'body', 13, 60, 74, ['..www..', '.w.w.w.', '.wwwww.', '..w.w..'], { on: ['tee'] }),
  // the chrome buckle on the jacket's belt
  ov('buckle', 'body', 23, 86, 116, ['CCCCCC', 'Cc..cC', 'Cc.ccC', 'Cc..cC', 'CCcccc', '.cccc.'], { on: ['jacket', 'belt'] }),

];
// the leather's hard shine: short bright streaks on the lit curves
const shine = [
  [20, 74, 3, 0], [17, 79, 2, 0], [95, 74, 3, 0], [28, 103, 4, 1], [86, 106, 4, 1], [38, 70, 3, 0], [86, 70, 2, 0], [55, 92, 2, 0],
];
overlays.push({
  name: 'shine', layer: 'body', z: 46, on: ['shL', 'shR', 'foreL', 'foreR', 'lapelL', 'lapelR', 'fist', 'jacket'],
  px: shine.flatMap(([x, y, n, flat]) => Array.from({ length: n }, (_, i) => [x + i, y - (flat ? 0 : i), 'leather', i === 1 ? 4 : 3])),
});
// the studs along the lapel points and the zip, and a row of studs across the glove's knuckles
overlays.push({ name: 'studs', layer: 'body', z: 47, px: [[40, 70], [45, 74], [88, 70], [84, 73]].flatMap(([x, y]) => bead(x, y, 1.3, 'chrome', [1, 2, 3, 4])) });
overlays.push({ name: 'glove-studs', layer: 'fist', z: 46, px: [[56, 87], [60, 86], [64, 86], [68, 87]].flatMap(([x, y]) => [[x, y, 'chrome', 4], [x + 1, y, 'chrome', 2], [x, y + 1, 'chrome', 1]]) });

overlays.push({ name: 'zip', layer: 'body', z: 19, on: ['jacket', 'lapelL'], px: Array.from({ length: 30 }, (_, i) => [55 + Math.round(i * 0.3), 86 + i, 'chrome', i % 2 ? 3 : 1]) });
// the pearls round the neck: a strand of lit beads
{
  const px = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, x = 53 + 22 * t, y = 64 + Math.sin(t * Math.PI) * 6;
    px.push(...bead(x, y, 1.4, 'pearl', [1, 2, 3, 4]));
  }
  overlays.push({ name: 'pearls', layer: 'body', z: 19, px });
}
// the toothpick, in one corner of the mouth or the other
const pick = (x, y, dir) => Array.from({ length: 9 }, (_, i) => [x + i * dir, y + Math.round(i * 0.3), 'pick', i < 2 ? 2 : i === 8 ? 3 : 4]);
overlays.push(
  { name: 'pick-r', layer: 'head', z: 48, px: pick(71, 53, 1), variant: ['pick', 'r'] },
  { name: 'pick-l', layer: 'head', z: 48, px: pick(62, 55, -1), variant: ['pick', 'l'] },
  { name: 'pick-mid', layer: 'head', z: 48, px: Array.from({ length: 5 }, (_, i) => [67 + Math.round(i * 0.25), 55 + i, 'pick', i < 2 ? 2 : 4]), variant: ['pick', 'mid'] },
);
// the thump: little impact strokes off the knuckles where the fist meets the palm
overlays.push({
  name: 'impact', layer: 'fx', z: 60, variant: ['impact', 'on'],
  px: [[50, 100, 'chrome', 4], [49, 101, 'chrome', 4], [48, 102, 'chrome', 3], [51, 104, 'chrome', 4], [49, 105, 'chrome', 3], [73, 97, 'chrome', 4], [74, 96, 'chrome', 4], [75, 95, 'chrome', 3], [74, 100, 'chrome', 4], [76, 99, 'chrome', 3]],

});
// a curler catching the light
overlays.push({ name: 'glint', layer: 'head', z: 50, px: sparkle(63, 10, 2, 'pearl'), variant: ['glint', 'on'] });

export const MAMA = {
  key: 'mama', w: W, h: H,
  matOrder: ['skin', 'leather', 'hair', 'curler', 'shades', 'tee', 'chrome', 'pearl', 'pick'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    W: 'pearl:4', h: 'shades:1', n: 'shades:3', r: 'tee:4',
    L: 'tee:2', l: 'tee:3', o: 'leather:0', O: 'leather:3', b: 'leather:1', c: 'chrome:1', C: 'chrome:3', P: 'curler:3', w: 'pearl:3',
  },
  defaults: { eyes: 'open', brow: 'norm', pick: 'r', impact: 'off', glint: 'off' },
  frames: [
    { ms: 700, show: {} },
    { ms: 380, layers: { body: [0, -1], palm: [0, -1], fist: [-1, -4] } },
    { ms: 260, layers: { body: [0, -1], palm: [0, 0], fist: [0, 0], head: [0, 1] }, show: { impact: 'on' } },
    { ms: 380, layers: { body: [0, -1], palm: [0, -1], fist: [-1, -4] } },
    { ms: 300,
 layers: { palm: [0, 1], fist: [0, 1], head: [0, 1] }, show: { impact: 'on' } },
    { ms: 520, show: { pick: 'mid', brow: 'up' } },
    { ms: 130, show: { pick: 'l', brow: 'up', eyes: 'shut' } },
    { ms: 900, show: { pick: 'l', glint: 'on' } },
  ],
  treatments: {
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x3a1626, 0x8e4a4a, 0xc87e66, 0xe8a888, 0xfad2b0], rim: 0xff8a3a },
        leather: { tones: [0x0c0a12, 0x1c1828, 0x2e2840, 0x4c4666, 0x9a96c4], rim: 0xff8a3a },
        hair: { tones: [0x2a2240, 0x6e6a8a, 0x9e9ab4, 0xc8c6d8, 0xeeeef6], rim: 0xffb070 },
        curler: { tones: [0x3a1430, 0x9a3a6e, 0xe06aa0, 0xff9ac8, 0xffd4e8], rim: 0xffb070 },
        shades: { tones: [0x0c0a12, 0x1c1828, 0x2e2840, 0x4c4666, 0x9a96c4] },
        tee: { tones: [0x3a1626, 0x8a1a2a, 0xc8323a, 0xf0604a, 0xe88a7a] },
        chrome: { tones: [0x1c1828, 0x5a5a72, 0x9a9cb0, 0xd8dae6, 0xffffff] },
        pearl: { tones: [0x2a2240, 0x9e9ab4, 0xc8c6d8, 0xeeeef6, 0xffffff] },
        pick: { tones: [0x3a1626, 0x8e4a4a, 0xc8a070, 0xeed2a0, 0xeed2a0] },
      },
    },
  },
};
