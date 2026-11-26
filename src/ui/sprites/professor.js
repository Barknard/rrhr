// PROFESSOR PISTONS, waist up: a skinny mad scientist in a singed lab coat and a red tie, a cloud of wild white
// hair round a bald dome, brass goggles over magnified eyes, a long nose and a manic grin. He holds a bubbling
// flask up to the light on the right (towards the driver card); the other hand is raised, fingers spread, and
// an arc of electricity snaps between finger and thumb. 128x128, light from the upper left, the same build and
// treatment B as vinnie.js. The loop: a breath, the flask bubbles and puffs a curl of green vapour, the spark
// jumps, the goggles catch the light, an eyebrow twitches, a singed tuft smoulders, a blink.
import { spiky, arc, sparkle, cloud, wisp, bead } from './kit-b.js';

const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const FLASK = [106, 57]; // the bulb's centre
const COAT = ['p', 26, 128, 24, 92, 27, 78, 36, 69, 52, 63, 64, 102, 78, 63, 93, 69, 101, 78, 104, 92, 104, 128];
const parts = [
  // the cloud of hair behind the head: a big spray off the back, tufts over the crown, a tuft off the far temple
  { name: 'hairBack', layer: 'head', z: 30, mat: 'hair', group: 'hair', round: 6, bulge: 0.5, soft: true, cast: 2,
    prims: [spiky(46, 32, 21, 19, 9, 0.38, 3, 0, Math.PI * 2, -0.12), spiky(60, 17, 15, 9, 5, 0.55, 7, Math.PI * 1.02, Math.PI * 1.98, -0.1), spiky(82, 25, 9, 9, 4, 0.5, 5, -Math.PI * 0.75, Math.PI * 0.2, -0.15)] },
  // the thin neck and the shirt's V under the coat
  { name: 'neck', layer: 'body', z: 10, mat: 'skin', prims: [['c', 63, 54, 62, 70, 6]], round: 5, bulge: 0.2 },
  { name: 'shirt', layer: 'body', z: 11, mat: 'coat', prims: [['p', 48, 62, 80, 62, 66, 108]], round: 6, bulge: 0.2, toneShift: -0.04 },
  { name: 'collarL', layer: 'body', z: 13, mat: 'coat', prims: [['p', 52, 61, 62, 66, 58, 74, 50, 66]], round: 2, bulge: 0.2, cast: 2, tilt: [-0.3, -0.2] },
  { name: 'collarR', layer: 'body', z: 13, mat: 'coat', prims: [['p', 76, 61, 68, 66, 71, 73, 78, 66]], round: 2, bulge: 0.2, cast: 2, tilt: [0.2, -0.1] },
  { name: 'tie', layer: 'body', z: 12, mat: 'tie', prims: [['e', 65, 70, 3.2, 2.6], ['p', 63, 71, 67.5, 71, 70, 96, 65.5, 101, 61.5, 96]], round: 3, bulge: 0.3, cast: 1 },
  // the lab coat: narrow sloping shoulders, a deep V, the lapels folded over it
  { name: 'coat', layer: 'body', z: 16, mat: 'coat', soft: true, rim: true, round: 10, bulge: 0.35, cast: 2, open: 'b', group: 'coatG', prims: [COAT] },
  // the same coat again on a layer that never moves, so the breath never lifts the hem off the frame's foot
  { name: 'hem', layer: 'base', z: 15, mat: 'coat', soft: true, rim: true, round: 10, bulge: 0.35, open: 'b', group: 'coatG', prims: [COAT] },
  { name: 'lapelL', layer: 'body', z: 18, mat: 'coat', prims: [['p', 52, 63, 60, 66, 64, 102, 55, 86, 45, 73, 44, 68]], round: 3, bulge: 0.2, cast: 2, tilt: [-0.15, -0.1], rim: true },
  { name: 'lapelR', layer: 'body', z: 18, mat: 'coat', prims: [['p', 78, 63, 70, 66, 64, 102, 74, 85, 84, 72, 86, 67]], round: 3, bulge: 0.2, cast: 2, tilt: [0.25, 0], rim: true },
  // the left arm (screen left): shoulder, upper arm down to the elbow, the forearm up across the chest
  { name: 'shL', layer: 'body', z: 20, mat: 'coat', prims: [['e', 33, 78, 10, 9]], round: 9, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'armL', layer: 'body', z: 21, mat: 'coat', prims: [['c', 31, 80, 22, 104, 8.5, 7]], round: 8, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armL' },
  { name: 'foreL', layer: 'body', z: 30, mat: 'coat', prims: [['c', 21, 105, 39, 95, 6.5, 5.5]], round: 6, bulge: 0.3, soft: true, rim: true, cast: 3 },
  // the spark hand: a palm, four spread fingers and the thumb out to the right
  { name: 'palmL', layer: 'body', z: 32, mat: 'skin', prims: [['e', 44, 91, 4.6, 5.2]], round: 4, bulge: 0.4, cast: 2, rim: true },
  { name: 'pinkyL', layer: 'body', z: 33, mat: 'skin', prims: [['c', 40.5, 88, 36.5, 81.5, 1.5, 1.3]], round: 1.5, bulge: 0.3, cast: 1, rim: true },
  { name: 'ringL', layer: 'body', z: 34, mat: 'skin', prims: [['c', 42.5, 87, 40, 78.5, 1.7, 1.5]], round: 1.7, bulge: 0.3, cast: 1, rim: true },
  { name: 'midL', layer: 'body', z: 35, mat: 'skin', prims: [['c', 44.5, 86.5, 44, 76.5, 1.8, 1.6]], round: 1.8, bulge: 0.3, cast: 1, rim: true },
  { name: 'indexL', layer: 'body', z: 36, mat: 'skin', prims: [['c', 46.5, 87, 48.5, 78, 1.7, 1.5]], round: 1.7, bulge: 0.3, cast: 1, rim: true },
  { name: 'thumbL', layer: 'body', z: 37, mat: 'skin', prims: [['c', 48, 93, 54, 88, 2, 1.6]], round: 2, bulge: 0.3, cast: 1, rim: true },
  // the flask arm (screen right): shoulder, the upper arm out to the elbow, the forearm back up to the flask
  { name: 'shR', layer: 'body', z: 20, mat: 'coat', prims: [['e', 95, 78, 10, 9]], round: 9, bulge: 0.4, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'armR', layer: 'body', z: 21, mat: 'coat', prims: [['c', 97, 80, 113, 101, 8.5, 7]], round: 8, bulge: 0.3, soft: true, rim: true, cast: 2, group: 'armR', bias: -0.03 },
  { name: 'foreR', layer: 'body', z: 30, mat: 'coat', prims: [['c', 113, 102, 105, 78, 6.5, 5.5]], round: 6, bulge: 0.3, soft: true, rim: true, cast: 3 },
  // the hand under the flask: the palm cupped under the bulb, finger tips round its far side, the thumb in front
  { name: 'palmR', layer: 'body', z: 32, mat: 'skin', prims: [['e', 105, 71, 6, 4.2]], round: 4, bulge: 0.4, cast: 2, rim: true },
  { name: 'fingR', layer: 'body', z: 33, mat: 'skin', prims: [['c', 110, 70, 114.5, 63, 1.9, 1.6], ['c', 111.5, 66, 114.5, 58.5, 1.7, 1.5]], round: 1.8, bulge: 0.3, rim: true },
  { name: 'bulb', layer: 'body', z: 40, mat: 'glass', prims: [['e', FLASK[0], FLASK[1], 8, 8]], round: 6, bulge: 0.6, cast: 2 },
  { name: 'liquid', layer: 'body', z: 41, mat: 'liquid', prims: [['e', FLASK[0], FLASK[1], 6.6, 6.6], ['-r', 90, 40, 40, 15]], round: 5, bulge: 0.5, inner: false, noShadow: true },
  { name: 'fneck', layer: 'body', z: 40, mat: 'glass', prims: [['c', 106, 49, 106, 37, 2.6]], round: 2, bulge: 0.3 },
  { name: 'flip', layer: 'body', z: 42, mat: 'glass', prims: [['e', 106, 36.5, 3.8, 1.7]], round: 1.5, bulge: 0.3 },
  { name: 'thumbR', layer: 'body', z: 44, mat: 'skin', prims: [['c', 100, 70, 99.5, 61, 2.1, 1.8]], round: 2, bulge: 0.3, cast: 1, rim: true },
  // the head: a high bald dome, a long jaw and a pointed chin, turned a little to screen right
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 63, 31, 15, 18], ['e', 67, 46, 12.5, 11], ['e', 71, 55, 7, 5]], round: 12, bulge: 0.3, soften: 0.5, rim: true, cast: 4 },
  // the hair over the back of the skull, in front of the cloud
  { name: 'hairSide', layer: 'head', z: 42, mat: 'hair', group: 'hair', prims: [spiky(50, 33, 7, 12, 5, 0.35, 11, Math.PI * 0.4, Math.PI * 1.6, 0.1)], round: 4, bulge: 0.4, cast: 2 },
  // the goggles: a strap round to the back of the head, the near lens, a bridge, the far lens foreshortened
  { name: 'strap', layer: 'head', z: 41, mat: 'strap', prims: [['c', 49, 36, 57, 37.5, 1.8]], round: 1.5, bulge: 0.3, cast: 1 },
  { name: 'glassN', layer: 'head', z: 44, mat: 'glass', prims: [['e', 63, 38, 5.2, 5.2]], round: 4, bulge: 0.5, inner: false },
  { name: 'rimN', layer: 'head', z: 46, mat: 'brass', prims: [['e', 63, 38, 6.6, 6.6], ['-e', 63, 38, 4.6, 4.6]], round: 1.5, bulge: 0.2, cast: 2 },
  { name: 'glassF', layer: 'head', z: 44, mat: 'glass', prims: [['e', 78, 37.5, 3.3, 4.8]], round: 3, bulge: 0.5, inner: false },
  { name: 'rimF', layer: 'head', z: 46, mat: 'brass', prims: [['e', 78, 37.5, 4.6, 6.1], ['-e', 78, 37.5, 2.8, 4.3]], round: 1.2, bulge: 0.2, cast: 1, bias: -0.05 },
  { name: 'bridge', layer: 'head', z: 46, mat: 'brass', prims: [['c', 69.5, 37.5, 73.5, 37, 1.1]], round: 1, bulge: 0.2 },
  // a long pointed nose
  { name: 'nose', layer: 'head', z: 47, mat: 'skin', prims: [['c', 72, 41, 81, 49, 2.3, 2.8], ['e', 80.5, 49.5, 3.4, 2.6]], round: 3, bulge: 0.4, inner: 1, cast: 2 },
];

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  ov('ear', 'head', 45, 49, 38, [
    '..###..',
    '.#SSs#.',
    '#SHSsk#',
    '#SkkSk.',
    '#Sk#Sk.',
    '#Sk#sk.',
    '#Skksk.',
    '#SSssk.',
    '.#SSk#.',
    '..#k#..',
  ]),
  // the shine on the bald dome
  ov('dome', 'head', 45, 58, 16, ['..HHH.', '.HHH..', 'HH....']),
  // bushy white brows, arched high
  ov('browN', 'head', 48, 55, 27, [
    '.....nnnn...',
    '..nnNNNNNn..',
    '.nNNjjNNNNn.',
    'nNjj.....Nn.',
    'n..........n',
  ], { variant: ['brow', 'norm'] }),
  ov('browN-up', 'head', 48, 55, 25, [
    '.....nnnn...',
    '..nnNNNNNn..',
    '.nNNjjNNNNn.',
    'nNjj.....Nn.',
    'n..........n',
  ], { variant: ['brow', 'up'] }),
  ov('browF', 'head', 48, 74, 27, ['..nnnn.', '.nNNNNn', 'nNj...n']),
  // the eyes, magnified through the lenses: looking right at the flask
  ov('eyeN-open', 'head', 45, 59, 35, [
    '.#######.',
    '#WWWWbbW#',
    'WWWWbhhbW',
    'wWWWbhhbw',
    '.wwWWbbw.',
    '..wwwww..',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 45, 59, 35, [
    '.kkkkkkk.',
    'kSSSSSSSk',
    'SSSSSSSSS',
    '#########',
    '.kkkkkkk.',
    '.........',
  ], { variant: ['eyes', 'shut'] }),
  ov('eyeF-open', 'head', 45, 76, 35, ['.###.', 'WWbb#', 'wWhb.', '.www.'], { variant: ['eyes', 'open'] }),
  ov('eyeF-shut', 'head', 45, 76, 35, ['.kkk.', 'SSSSk', '####.', '.kk..'], { variant: ['eyes', 'shut'] }),
  // the lenses' own highlight, upper left
  ov('lensHiN', 'head', 49, 59, 34, ['.G', 'G.']),
  ov('lensHiF', 'head', 49, 76, 34, ['G']),
  // the manic grin: a wide open smile, the upper teeth showing, one corner hooked up
  ov('grin', 'head', 47, 59, 48, [
    '...................k#',
    'k.................#k.',
    '#k...............#k..',
    '.#k#############k#...',
    '..#WWWWWWWWWWWWW#....',
    '..#WwWWwWWwWWwW#.....',
    '...#hhhhhhhhhhh#.....',
    '....#wWwWwWwWw#......',
    '.....##kkkkk##.......',
    '.......kkkkk.........',
  ]),
  // the coat: two buttons below the V, a breast pocket with pens, creases from the armpits
  ov('button-1', 'body', 19, 65, 108, ['.cc.', 'cWwc', 'cwcc', '.cc.'], { on: ['coat'] }),
  ov('button-2', 'body', 19, 65, 119, ['.cc.', 'cWwc', 'cwcc', '.cc.'], { on: ['coat'] }),
  ov('pocket', 'body', 19, 75, 87, [
    '..y.y.......',
    '..P.B.......',
    '..P.B.......',
    '..PpBb......',
    '<<<<<<<<<<<<',
    '>..........<',
    '>..........<',
    '>..........<',
    '>..........<',
    '>..........<',
    '.<<<<<<<<<<.',
  ], { on: ['coat'] }),
  ov('creaseL', 'body', 19, 34, 96, ['<...', '<...', '.<..', '.<..', '..<.', '..<.', '..<.', '...<', '...<'], { on: ['coat'] }),
  ov('creaseR', 'body', 19, 90, 100, ['...<', '...<', '..<.', '..<.', '.<..', '.<..', '<...', '<...'], { on: ['coat'] }),
  // the hip pockets: a dark seam with the flap's lit edge under it
  ov('hipL', 'body', 19, 30, 113, ['ccccccccccccc', '.WwwwwwwwwwWc'], { on: ['coat'] }),
  ov('hipR', 'body', 19, 82, 113, ['cccccccccccc', '.Wwwwwwwwwwc'], { on: ['coat'] }),

  // the burn marks on the coat
  ov('scorch-a', 'body', 19, 28, 108, ['..ee..', '.eEEe.', 'eEqqEe', '.eqqE.', '..ee..'], { on: ['coat', 'armL'] }),
  ov('scorch-b', 'body', 19, 86, 104, ['.e.e.', 'eEEEe', '.eqE.', '..e..'], { on: ['coat'] }),
  ov('scorch-c', 'body', 31, 108, 88, ['.ee', 'eEe', '.e.'], { on: ['foreR'] }),
  // knuckle creases on the spark hand, the cuffs
  ov('cuffL', 'body', 31, 36, 92, ['....<', '...<.', '..<..', '.<...', '<....'], { on: ['foreL'] }),
  ov('cuffR', 'body', 31, 101, 74, ['<<<<<<<<<'], { on: ['foreR'] }),
  // the glass: a curved highlight on the bulb, a line down the neck, the liquid's bright surface
  ov('bulbHi', 'body', 45, 100, 51, ['..GG', '.G..', 'G...', 'G...']),
  ov('neckHi', 'body', 45, 105, 38, ['G', 'G', 'G', '.', 'G', 'G']),
  ov('surface', 'body', 45, 100, 54, ['.lLLLLLLLLLl.']),
];

// bubbles rising in the liquid (three sets, swapped in turn) and in the neck
const bubbles = [
  [[104, 61, 1], [108, 58, 0], [102, 57, 0], [107, 49, 0]],
  [[104, 58, 1], [109, 61, 0], [103, 60, 0], [106, 44, 0]],
  [[105, 56, 0], [108, 59, 1], [102, 61, 0], [106, 40, 0]],
];
bubbles.forEach((set, k) => overlays.push({
  name: `bubbles-${k}`, layer: 'body', z: 46, variant: ['bubble', String(k)],
  px: set.flatMap(([x, y, big]) => (big ? bead(x, y, 1.6, 'liquid', [3, 3, 4, 4]) : [[x, y, 'liquid', 4]])),
}));

// the arc between the index finger and the thumb (two shapes) and a flash at each end
overlays.push(
  { name: 'arc-a', layer: 'body', z: 50, px: [...arc(49, 77, 55, 87, 2, 'glass', 2.4), ...sparkle(49, 76, 1, 'glass'), ...sparkle(55, 87, 1, 'glass')], variant: ['spark', 'a'] },
  { name: 'arc-b', layer: 'body', z: 50, px: [...arc(49, 76, 56, 87, 9, 'glass', 3.4), ...arc(45, 75, 49, 76, 3, 'glass', 1.2), ...sparkle(49, 75, 2, 'glass'), ...sparkle(56, 88, 2, 'glass')], variant: ['spark', 'b'] },

  { name: 'arc-c', layer: 'body', z: 50, px: [...arc(44, 75, 49, 76, 4, 'glass', 1.2), ...arc(49, 77, 55, 87, 6, 'glass', 1.8)], variant: ['spark', 'c'] },
);
// the goggles catching the light: a bright bar sweeping across the near lens, a star on the rim
overlays.push(
  { name: 'glint-1', layer: 'head', z: 49, px: [[60, 41, 'glass', 4], [61, 40, 'glass', 4], [62, 39, 'glass', 4], [63, 38, 'glass', 4], [61, 41, 'glass', 3], [62, 40, 'glass', 3]], variant: ['glint', '1'] },
  { name: 'glint-2', layer: 'head', z: 49, px: [[63, 41, 'glass', 4], [64, 40, 'glass', 4], [65, 39, 'glass', 4], [66, 38, 'glass', 4], [64, 41, 'glass', 3], [65, 40, 'glass', 3], ...sparkle(68, 33, 2, 'brass')], variant: ['glint', '2'] },
);
// the flask's vapour: a curl rising off the lip
// (stages 1 and 2 still tied to the lip by a thin stream)
[1, 2, 3, 4].forEach(s => overlays.push({
  name: `vapour-${s}`, layer: 'fx', z: 52, variant: ['vapour', String(s)],
  px: [...cloud(106, 33, s, 'vapour', 7, 26), ...(s < 3 ? wisp(106, 35, s, s === 1 ? 3 : 7, 'vapour', 0.15) : [])],
}));
// the singed tuft: a scorched patch in the hair with an ember in it, a wisp off it
overlays.push(
  { name: 'singe', layer: 'head', z: 46, px: [[31, 18, 'strap', 2], [32, 17, 'strap', 1], [33, 17, 'strap', 2], [32, 19, 'strap', 1], [35, 19, 'strap', 2], [34, 20, 'strap', 1], [31, 19, 'strap', 2]], on: ['hairBack'] },
  { name: 'ember', layer: 'head', z: 47, px: [[33, 18, 'tie', 3], [34, 18, 'tie', 2], [33, 19, 'tie', 2], [32, 18, 'tie', 1], [34, 19, 'tie', 1]], variant: ['ember', 'on'] },
  { name: 'ember-hot', layer: 'head', z: 47, px: [[33, 18, 'brass', 4], [34, 18, 'tie', 3], [33, 19, 'tie', 3], [32, 18, 'tie', 2], [34, 19, 'tie', 2], [33, 17, 'tie', 2]], variant: ['ember', 'hot'] },
  { name: 'wisp-a', layer: 'head', z: 47, px: wisp(33, 16, 0, 10, 'hair', 0.25), variant: ['wisp', 'a'] },
  { name: 'wisp-b', layer: 'head', z: 47, px: wisp(33, 16, 1, 11, 'hair', 0.3), variant: ['wisp', 'b'] },
);
// strands in the hair cloud: short darker strokes radiating from the skull, so it reads as hair, not a cloud
{
  const px = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (0.45 + i * 0.07), r0 = 10 + (i % 3) * 2, r1 = r0 + 4 + (i % 4);
    for (let r = r0; r <= r1; r++) px.push([Math.round(46 + Math.cos(a) * r), Math.round(32 + Math.sin(a) * r * 0.95), '<']);
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (1.15 + i * 0.12);
    for (let r = 4; r <= 8; r++) px.push([Math.round(60 + Math.cos(a) * r * 1.4), Math.round(17 + Math.sin(a) * r * 0.9), '<']);
  }
  overlays.push({ name: 'strands', layer: 'head', z: 31, px, on: ['hairBack'] });
}

export const PROFESSOR = {
  key: 'professor', w: W, h: H,
  matOrder: ['skin', 'coat', 'hair', 'brass', 'glass', 'tie', 'liquid', 'strap', 'vapour'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    w: 'coat:3', W: 'coat:4',
    n: 'hair:1', N: 'hair:3', j: 'hair:4',
    b: 'glass:1', h: 'strap:0', G: 'glass:4',
    l: 'liquid:3', L: 'liquid:4',
    e: 'strap:1', E: 'strap:2', q: 'strap:0', c: 'coat:1',
    P: 'tie:2', p: 'tie:1', B: 'glass:2', y: 'brass:3',
  },
  defaults: { eyes: 'open', brow: 'norm', spark: 'none', glint: 'none', vapour: 'none', ember: 'on', wisp: 'none', bubble: '0' },
  frames: [
    { ms: 700, show: {} },
    { ms: 450, layers: { body: [0, -1] }, show: { bubble: '1' } },
    { ms: 400, layers: { body: [0, -1], head: [0, -1] }, show: { bubble: '2', spark: 'a', glint: '1' } },
    { ms: 400, layers: { body: [0, -1], head: [0, -1] }, show: { bubble: '0', spark: 'b', glint: '2', brow: 'up' } },
    { ms: 350, layers: { head: [0, -1] }, show: { bubble: '1', spark: 'c', vapour: '1' } },
    { ms: 400, show: { bubble: '2', vapour: '2', wisp: 'a', brow: 'up', ember: 'hot' } },
    { ms: 130, show: { bubble: '0', vapour: '3', eyes: 'shut', wisp: 'b' } },
    { ms: 750, show: { bubble: '1', vapour: '4', wisp: 'a' } },
  ],
  treatments: {
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x3a1626, 0x8a4a52, 0xc8866e, 0xeab494, 0xfcdcbc], rim: 0xff8a3a },
        coat: { tones: [0x2a2240, 0x6e6a92, 0xa8a6c4, 0xdcdae6, 0xfbf8f0], rim: 0xffb070 },
        hair: { tones: [0x2a2240, 0x9a8c9a, 0xcfc6c6, 0xeee8e0, 0xffffff], rim: 0xffb070 },
        brass: { tones: [0x3a1626, 0x7a4a1c, 0xb8822c, 0xeac25a, 0xfcdcbc] },
        glass: { tones: [0x2a2240, 0x2e5a78, 0x5a9cb8, 0x9cdce8, 0xeaffff] },
        tie: { tones: [0x3a1626, 0x8a1a2a, 0xc8323a, 0xff8a3a, 0xff8a3a] },
        liquid: { tones: [0x0e2a1a, 0x2a7a2a, 0x5cc232, 0xb0ee52, 0xf0ffb0] },
        strap: { tones: [0x1e1018, 0x4a2a22, 0x6a4230, 0x7a4a1c, 0x7a4a1c] },
        vapour: { tones: [0x2a2240, 0x5cc232, 0xb0ee52, 0xf0ffb0, 0xf0ffb0] },
      },
    },
  },
};
