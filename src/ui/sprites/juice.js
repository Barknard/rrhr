// JUICE JACKSON, waist up: a flashy ex-drag racer in a red track jacket with white stripes, zipped low over a
// gold chain and medallion, a tall flat-top, gold-rimmed shades and a mouthful of gold teeth. One elbow is up:
// he pinches the shades at the far temple; the other hand fires a finger gun across his chest. 128x128, light
// from the upper left, the same build and treatment B as vinnie.js. The loop: a breath, he tips the shades down
// and gives you a wink over them, slides them back, then the grin flashes the gold teeth with a sparkle as the
// finger gun kicks; the medallion swings a pixel behind the breath.
import { sparkle, bead } from './kit-b.js';

const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const JACKET = ['p', 18, 128, 18, 96, 22, 80, 34, 70, 50, 64, 64, 70, 80, 64, 96, 70, 106, 80, 108, 96, 108, 128];
const parts = [
  // the thick neck, the bare chest in the open jacket
  { name: 'neck', layer: 'body', z: 10, mat: 'skin', prims: [['c', 65, 54, 64, 68, 8.5]], round: 6, bulge: 0.2 },
  { name: 'chest', layer: 'body', z: 11, mat: 'skin', prims: [['p', 50, 64, 80, 64, 70, 100, 60, 100]], round: 7, bulge: 0.3, soft: true },
  // the track jacket: the body (and its static hem copy), the open front, the stand-up collar
  { name: 'jacket', layer: 'body', z: 16, mat: 'track', soft: true, rim: true, round: 10, bulge: 0.35, cast: 2, open: 'b', group: 'jacketG',
    prims: [JACKET, ['-p', 52, 64, 78, 64, 66, 100]] },
  { name: 'hem', layer: 'base', z: 15, mat: 'track', soft: true, rim: true, round: 10, bulge: 0.35, open: 'b', group: 'jacketG', prims: [JACKET, ['-p', 52, 64, 78, 64, 66, 100]] },
  { name: 'zipBelow', layer: 'base', z: 14, mat: 'track', prims: [['p', 60, 98, 72, 98, 72, 128, 60, 128]], round: 4, bulge: 0.2, open: 'b' },
  { name: 'collarL', layer: 'body', z: 18, mat: 'track', prims: [['p', 46, 62, 54, 60, 62, 84, 58, 86, 48, 70]], round: 3, bulge: 0.3, cast: 2, tilt: [-0.2, -0.1], rim: true },
  { name: 'collarR', layer: 'body', z: 18, mat: 'track', prims: [['p', 84, 62, 76, 60, 69, 84, 72, 86, 82, 70]], round: 3, bulge: 0.3, cast: 2, tilt: [0.25, 0], rim: true },
  // the finger-gun arm (screen left): shoulder, upper arm, the forearm across the chest
  { name: 'shL', layer: 'body', z: 20, mat: 'track', prims: [['e', 29, 80, 11, 10]], round: 10, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'armL', layer: 'body', z: 21, mat: 'track', prims: [['c', 27, 82, 21, 105, 9.5, 8]], round: 9, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'foreL', layer: 'gun', z: 30, mat: 'track', prims: [['c', 21, 107, 40, 99, 7.5, 6.5]], round: 7, bulge: 0.3, soft: true, rim: true, cast: 3 },
  { name: 'cuffL', layer: 'gun', z: 31, mat: 'stripe', prims: [['c', 39, 100.5, 43, 98.5, 5.6]], round: 3, bulge: 0.3, cast: 1, rim: true },
  // the finger gun: the fist, the thumb cocked up, the index finger pointing at screen right
  { name: 'gunFist', layer: 'gun', z: 32, mat: 'skin', prims: [['e', 48, 97, 6, 5.5]], round: 4, bulge: 0.4, cast: 2, rim: true },
  { name: 'gunCurl', layer: 'gun', z: 33, mat: 'skin', prims: [['c', 49, 100.5, 53, 100, 1.9], ['c', 49.5, 97.5, 53.5, 97, 1.7]], round: 1.6, bulge: 0.3, rim: true },
  { name: 'gunIndex', layer: 'gun', z: 34, mat: 'skin', prims: [['c', 50, 93.5, 61, 92.5, 2, 1.7]], round: 1.8, bulge: 0.3, cast: 1, rim: true },
  { name: 'gunThumb', layer: 'gun', z: 35, mat: 'skin', prims: [['c', 46, 93, 47.5, 85.5, 2.1, 1.8]], round: 2, bulge: 0.3, cast: 1, rim: true },
  // the shades arm (screen right): shoulder, the upper arm out to a raised elbow, the forearm up to the face
  { name: 'shR', layer: 'body', z: 20, mat: 'track', prims: [['e', 99, 78, 11, 10]], round: 10, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'armR', layer: 'body', z: 21, mat: 'track', prims: [['c', 101, 77, 113, 60, 9, 7.5]], round: 9, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'foreR', layer: 'body', z: 44, mat: 'track', prims: [['c', 113, 58, 96, 44, 7, 5.5]], round: 6, bulge: 0.3, soft: true, rim: true, cast: 3 },
  { name: 'cuffR', layer: 'body', z: 45, mat: 'stripe', prims: [['c', 97, 45.5, 94.5, 43, 5]], round: 3, bulge: 0.3, cast: 1, rim: true },
  // the head: a strong square jaw, turned a little to screen right
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 65, 33, 15, 17], ['e', 67, 45, 14, 11.5], ['e', 70, 53, 8.5, 5.5]], round: 12, bulge: 0.3, soften: 0.45, bias: 0.06, tilt: [-0.06, -0.1], rim: true, cast: 4 },
  // the flat-top: a tall block of hair, square on top, faded short down the sides
  { name: 'hair', layer: 'head', z: 42, mat: 'hair', prims: [['p', 49, 30, 49.5, 9, 80, 8, 81, 22, 77, 21, 64, 22, 55, 27, 54, 38, 50, 40]], round: 4, bulge: 0.5, cast: 2, rim: true },
  // the nose, broad
  { name: 'nose', layer: 'head', z: 46, mat: 'skin', prims: [['c', 72, 37, 76, 44, 2.4, 3], ['e', 75.5, 45.5, 4.4, 3]], round: 3, bulge: 0.4, inner: 1, cast: 2 },
];
// the shades and the hand on them move together (the 'shades' layer): lenses, gold brow bar, the arm to the ear
// (on the head layer), the far temple pinched between thumb and finger
parts.push(
  { name: 'lensN', layer: 'shades', z: 48, mat: 'shades', prims: [['p', 54, 34, 69, 34, 69, 37, 67, 40.5, 57, 40.5, 54, 37.5]], round: 2, bulge: 0.3, cast: 2 },
  { name: 'lensF', layer: 'shades', z: 48, mat: 'shades', prims: [['p', 73, 34, 83, 33.5, 83, 36.5, 81.5, 39.5, 75, 40, 73, 37]], round: 2, bulge: 0.3, cast: 1 },
  { name: 'barGold', layer: 'shades', z: 49, mat: 'gold', prims: [['r', 53.5, 33, 30, 1.6]], round: 1, bulge: 0.2, inner: false, noShadow: true },
  { name: 'templeF', layer: 'shades', z: 47, mat: 'gold', prims: [['c', 83, 34.5, 88, 35.5, 0.9]], round: 1, bulge: 0.2 },
  { name: 'templeN', layer: 'head', z: 43, mat: 'gold', prims: [['c', 49, 36, 54.5, 35, 0.9]], round: 1, bulge: 0.2 },
  // the pinching hand: the knuckles curled under, the index finger along the temple, the thumb under it
  { name: 'pinch', layer: 'shades', z: 50, mat: 'skin', prims: [['e', 93, 41, 4.5, 5]], round: 3.5, bulge: 0.4, cast: 2, rim: true, bias: 0.12 },
  { name: 'pinchMid', layer: 'shades', z: 50.5, mat: 'skin', prims: [['c', 92, 39, 87, 38.5, 1.7, 1.5]], round: 1.6, bulge: 0.3, rim: true, bias: 0.1 },
  { name: 'pinchIdx', layer: 'shades', z: 51, mat: 'skin', prims: [['c', 93, 36.5, 84.5, 33.5, 1.9, 1.6]], round: 1.6, bulge: 0.3, cast: 1, rim: true, bias: 0.15 },
  { name: 'pinchThumb', layer: 'shades', z: 52, mat: 'skin', prims: [['c', 94, 44.5, 86, 37.5, 2, 1.6]], round: 1.6, bulge: 0.3, cast: 1, rim: true, bias: 0.12 },
);

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  ov('ear', 'head', 45, 48, 35, [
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
  ov('stud', 'head', 46, 50, 44, ['y', 'g']),
  // the fade: the hair thins to stubble over the ear
  { name: 'fade', layer: 'head', z: 43, px: [[51, 41, 'hair', 2], [53, 40, 'hair', 2], [52, 42, 'hair', 1], [54, 42, 'hair', 1], [55, 39, 'hair', 2], [53, 44, 'hair', 1]] },
  // the sheen on his skin: forehead, cheekbone, the bridge of the nose
  ov('skinHi', 'head', 44, 58, 19, [
    '...HHHH.....',
    '..HHH.......',
    '............',
  ], { on: ['head'] }),
  ov('cheekHi', 'head', 47, 58, 43, ['.HH', 'HH.']),
  ov('noseHi', 'head', 47, 73, 41, ['H', 'H', '.', 'HH']),
  ov('nostril', 'head', 47, 72, 46, ['..#..##', '.k#kk#.']),
  // a pencil moustache and a soul patch under the lip
  ov('tache', 'head', 47, 62, 47, ['..bbbbbbbbbb..', '.b..........bb']),
  ov('patch', 'head', 47, 66, 53, ['bbb', '.b.']),

  // the shine on the flat-top, and the comb line

  ov('hairHi', 'head', 44, 52, 10, ['.jjjjjjjjjjjj..', 'jnnnnnnnnnnnnn.', 'n..............'], { on: ['hair'] }),
  // the eyes over the lowered shades: brows up, a sly look; the wink
  // the brows, always above the shades; they go up when he tips them
  ov('brows', 'head', 46, 56, 30, ['..bbbbbb.........bbbb.', '.b......k.......b....k'], { variant: ['brow', 'norm'] }),
  ov('brows-up', 'head', 46, 56, 28, ['...bbbbb.........bbbb.', '.bb.....k.......b....k', 'b.....................'], { variant: ['brow', 'up'] }),
  ov('eyes-open', 'head', 46, 56, 32, [
    '.........................',
    '.........................',
    '.........................',
    '..#####...........####.',
    '.#WWhhW#.........#Whh#.',
    '..kkkkk...........kkk..',
  ], { variant: ['eyes', 'open'] }),
  ov('eyes-wink', 'head', 46, 56, 32, [
    '.........................',
    '.........................',
    '.........................',
    '..#####..................',
    '.#WWhhW#........##kk###',
    '..kkkkk.........kkk.....',
  ], { variant: ['eyes', 'wink'] }),
  // the shades' shine, a bright bar across each lens
  ov('lensHiN', 'shades', 53, 56, 35, ['nnn..', '...n.']),
  ov('lensHiF', 'shades', 53, 75, 35, ['nn.']),
  // the mouth: a closed smirk (one gold tooth at the corner) or the full gold grin
  ov('mouth-smirk', 'head', 47, 61, 48, [
    '.................#',
    'k...............#k',
    '#kk###########yg#.',
    '.kSSSSSSSSSSkkk...',
    '..kkkkkkkkkk......',
  ], { variant: ['mouth', 'smirk'] }),
  ov('mouth-grin', 'head', 47, 60, 47, [
    '..................k#',
    'k................#k.',
    '#k..............#k..',
    '.#k#############k#..',
    '..#YyYyYyYyYyYyy#...',
    '..#gyGyGyGyGyGg#....',
    '...#qqqqqqqqqqq#....',
    '....##kkkkkkk##.....',
    '......kkkkkk........',
  ], { variant: ['mouth', 'grin'] }),
  // the white stripes: down each sleeve and over the shoulders
  ov('chest-line', 'body', 12, 63, 74, ['k', 'k', '.k', '.k', '.k', '..k'], { on: ['chest'] }),
];
// the stripes: two white lines along each arm, generated along the sleeve's axis
function stripes(x0, y0, x1, y1, off, on) {
  const px = [], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)), nx = -(y1 - y0) / n, ny = (x1 - x0) / n;
  for (let i = 0; i <= n; i++) for (const o of [off, off + 3]) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n + nx * o), y = Math.round(y0 + ((y1 - y0) * i) / n + ny * o);
    px.push([x, y, 'stripe', 3], [x + Math.sign(nx || 1) * 0, y, 'stripe', 3]);
  }
  return { px, on };
}
overlays.push(
  { name: 'stripesL', layer: 'body', z: 23, ...stripes(34, 72, 18, 106, -3, ['shL', 'armL']) },
  { name: 'stripesForeL', layer: 'gun', z: 31, ...stripes(24, 101, 37, 95, -1, ['foreL']) },
  { name: 'stripesR', layer: 'body', z: 23, ...stripes(92, 72, 116, 58, 2, ['shR', 'armR']) },
  { name: 'stripesForeR', layer: 'body', z: 45, ...stripes(113, 60, 99, 49, -1, ['foreR']) },
);
// the zip pull and teeth up the open front
overlays.push({ name: 'zip', layer: 'base', z: 19, px: [...Array.from({ length: 28 }, (_, i) => [66, 100 + i, 'gold', i % 2 ? 1 : 3]), [65, 101, 'gold', 3], [67, 101, 'gold', 2], [66, 102, 'gold', 4]] });
// the gold chain and the medallion (the medallion swings a pixel late behind the breath: its own layer)
{
  const chain = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16, x = 54 + 22 * t, y = 66 + Math.sin(t * Math.PI) * 16;
    chain.push([Math.round(x), Math.round(y), 'gold', k % 2 ? 4 : 2], [Math.round(x), Math.round(y) + 1, 'gold', 1]);
  }
  overlays.push({ name: 'chain', layer: 'body', z: 19, px: chain });
  overlays.push({ name: 'medal', layer: 'medal', z: 20, px: [...bead(65, 86, 4.6, 'gold', [1, 2, 3, 4]), ...[[64, 84], [64, 85], [64, 86], [64, 87], [63, 88], [62, 87]].map(([x, y]) => [x, y, 'gold', 1])] });
}
// the sparkle off the gold teeth, and the finger gun's little kick of light
overlays.push(
  { name: 'tooth-spark', layer: 'head', z: 60, px: sparkle(72, 51, 3, 'gold', 4, 4), variant: ['spark', 'big'] },
  { name: 'tooth-spark-s', layer: 'head', z: 60, px: sparkle(72, 51, 1, 'gold', 4, 3), variant: ['spark', 'small'] },
  { name: 'gun-flash', layer: 'gun', z: 60, px: [[64, 91, 'stripe', 4], [65, 90, 'stripe', 3], [65, 92, 'stripe', 3], [66, 92, 'stripe', 4]], variant: ['flash', 'on'] },
);

export const JUICE = {
  key: 'juice', w: W, h: H,
  matOrder: ['skin', 'track', 'stripe', 'hair', 'shades', 'gold'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    W: 'stripe:4', h: 'hair:0', n: 'shades:4', j: 'hair:4', b: 'hair:1',
    q: 'gold:0', g: 'gold:1', G: 'gold:2', y: 'gold:3', Y: 'gold:4',
  },
  defaults: { eyes: 'hidden', brow: 'norm', mouth: 'smirk', spark: 'none', flash: 'off' },
  frames: [
    { ms: 650, show: {} },
    { ms: 420, layers: { body: [0, -1], gun: [0, -1], medal: [0, 0] } },
    { ms: 380, layers: { body: [0, -1], head: [0, -1], shades: [0, 4], gun: [0, -1], medal: [0, -1] }, show: { eyes: 'open', brow: 'up' } },
    { ms: 300, layers: { body: [0, -1], head: [0, -1], shades: [0, 5], gun: [0, -1], medal: [0, -1] }, show: { eyes: 'wink', brow: 'up' } },

    { ms: 300, layers: { head: [0, 0], shades: [0, 2], medal: [0, -1] }, show: { eyes: 'open', brow: 'up' } },

    { ms: 450, layers: { gun: [1, -2], medal: [0, 1] }, show: { mouth: 'grin', spark: 'big', flash: 'on' } },
    { ms: 350, layers: { medal: [0, 0] }, show: { mouth: 'grin', spark: 'small' } },
    { ms: 750, layers: { medal: [0, 1] }, show: {} },
  ],
  treatments: {
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x1e0c14, 0x4a2224, 0x7a4430, 0xa0623e, 0xc88a58], rim: 0xff8a3a },
        track: { tones: [0x2e0a16, 0x7a1424, 0xb8282e, 0xe85040, 0xff8a6a], rim: 0xffb070 },
        stripe: { tones: [0x2a2240, 0x6e6a92, 0xa8a6c4, 0xdcdae6, 0xfbf8f0], rim: 0xffb070 },
        hair: { tones: [0x08060c, 0x161220, 0x241e30, 0x3a3250, 0x5a5478] },
        shades: { tones: [0x08060c, 0x161220, 0x241e30, 0x3a3250, 0x8a86b0] },
        gold: { tones: [0x4a1e0e, 0x985214, 0xd6961e, 0xf6d24a, 0xfff6c8] },
      },
    },
  },
};
