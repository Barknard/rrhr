// COUNT CRASHULA, waist up: a pale undertaker-vampire in a tall top hat and a black frock coat, the standing
// collar of his cape flaring behind his head, a red rose in his lapel. One gloveless hand dangles a gold pocket
// watch on its chain. 128x128, light from the upper left, the lava's warm rim on the shadow side (the only warmth on
// him), the face turned a little to screen right. The loop: a breath, the watch swinging, one eyebrow rising, a
// slow smile that opens to show the fangs (the eyes glow hotter), the rose wilting at the sight of it, a blink.
const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const parts = [
  // the standing collar of the cape, behind the head: black outside, red silk lining facing us
  { name: 'collarL', layer: 'body', z: 8, mat: 'coat', round: 4, bulge: 0.3, cast: 2, prims: [['p', 52, 70, 30, 74, 25, 50, 27, 32, 38, 40, 48, 52, 56, 60]] },
  { name: 'collarR', layer: 'body', z: 8, mat: 'coat', round: 4, bulge: 0.3, cast: 2, prims: [['p', 82, 70, 104, 74, 108, 50, 106, 33, 96, 41, 86, 52, 78, 60]] },
  { name: 'liningL', layer: 'body', z: 9, mat: 'red', round: 4, bulge: 0.4, prims: [['p', 52, 66, 32, 70, 28, 50, 30, 37, 39, 44, 48, 55, 54, 62]], toneShift: 0.05 },
  { name: 'liningR', layer: 'body', z: 9, mat: 'red', round: 4, bulge: 0.4, prims: [['p', 82, 66, 102, 70, 105, 50, 103, 38, 95, 45, 86, 55, 79, 62]], toneShift: 0.12 },
  // the frock coat over the shoulders, the cape falling from the left shoulder to the frame's foot
  { name: 'coat', layer: 'body', z: 12, mat: 'coat', soft: true, rim: true, round: 10, bulge: 0.4, cast: 2,
    prims: [['p', 50, 64, 82, 64, 104, 72, 114, 84, 112, 128, 8, 128, 12, 90, 20, 74]] },
  // the cape over the near shoulder, falling in folds past the frame's foot
  { name: 'cape', layer: 'body', z: 12.5, mat: 'coat', soft: true, rim: true, round: 8, bulge: 0.3, cast: 2, open: 'b',
    prims: [['p', 50, 65, 32, 71, 16, 84, 9, 128, 44, 128, 40, 104, 44, 84]] },
  { name: 'shirt', layer: 'body', z: 13, mat: 'shirt', round: 4, bulge: 0.3, prims: [['p', 56, 62, 76, 62, 74, 92, 66, 100, 58, 92]] },
  { name: 'neck', layer: 'head', z: 11, mat: 'skin', prims: [['c', 67, 54, 67, 64, 6, 6]], round: 5, bulge: 0.2, toneShift: 0.1 },
  // the arm raised to the chest: the sleeve from the shoulder down to the elbow and back up to the hand
  { name: 'upperR', layer: 'body', z: 30, mat: 'coat', group: 'armR', soft: true, rim: true, round: 7, bulge: 0.35, cast: 2, prims: [['e', 101, 80, 10, 9], ['c', 103, 82, 109, 106, 7.5, 6.5]], bias: -0.02 },
  { name: 'foreR', layer: 'body', z: 31, mat: 'coat', group: 'armR', soft: true, rim: true, round: 6, bulge: 0.3, cast: 2, prims: [['c', 108, 106, 97, 95, 6.5, 5]] },
  { name: 'cuffR', layer: 'body', z: 32, mat: 'shirt', round: 2, bulge: 0.3, prims: [['c', 97, 95, 95, 93, 4, 4]] },
  // the long pale hand: the back of it towards us, thumb and forefinger pinching the chain, the rest curled under
  { name: 'palm', layer: 'body', z: 33, mat: 'skin', group: 'hand', round: 3, bulge: 0.4, cast: 1, rim: true, prims: [['e', 90, 92, 4.5, 4]] },
  { name: 'fing3', layer: 'body', z: 33.1, mat: 'skin', round: 1.5, bulge: 0.3, rim: true, prims: [['c', 89, 95, 86, 100, 1.6, 1.3]] },
  { name: 'fing2', layer: 'body', z: 33.2, mat: 'skin', round: 1.5, bulge: 0.3, rim: true, prims: [['c', 88, 94, 83, 99, 1.7, 1.4]] },
  { name: 'fing1', layer: 'body', z: 33.3, mat: 'skin', round: 1.5, bulge: 0.3, rim: true, prims: [['c', 87, 92, 81, 96, 1.7, 1.4]] },
  { name: 'index', layer: 'body', z: 33.4, mat: 'skin', round: 1.5, bulge: 0.3, rim: true, prims: [['c', 87, 90, 79, 92, 1.8, 1.4]] },
  { name: 'thumb', layer: 'body', z: 33.5, mat: 'skin', round: 1.5, bulge: 0.3, prims: [['c', 89, 88, 80, 89, 1.8, 1.4]] },
  // the head: long and gaunt, a narrow pointed chin
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 66, 40, 17, 19.5], ['e', 69, 55, 9, 6.5]], round: 14, bulge: 0.3, soften: 0.5, rim: true, cast: 3, bias: 0.04 },
  // hair: slicked black, a sharp widow's peak, pointed sideburns
  { name: 'hair', layer: 'head', z: 42, mat: 'coat', round: 3, bulge: 0.4, cast: 1, toneShift: -0.05,
    prims: [['p', 49, 26, 84, 26, 84, 32, 77, 30, 70, 32, 66, 36, 62, 31, 56, 31, 54, 43, 50, 45, 48, 34]] },
  // the top hat: a tall crown, a red band, a curled brim
  { name: 'crown', layer: 'head', z: 44, mat: 'coat', round: 6, bulge: 0.5, cast: 3, prims: [['p', 51, 23, 49, 1, 84, 0, 82, 23]] },
  { name: 'brim', layer: 'head', z: 45, mat: 'coat', round: 3, bulge: 0.5, cast: 3, prims: [['e', 66, 24, 24, 3.8]] },
];

// ---- generated pieces ---------------------------------------------------------------------------------
// the pocket watch: hanging from the fingers on a chain, swinging to `swing` px either side
function watch(swing) {
  const px = [], hx = 79, hy = 91, L = 15, wx = hx + swing, wy = hy + L - Math.abs(swing) * 0.2;
  for (let k = 1; k < L - 3; k++) { // the chain: alternate links light and dark
    const x = Math.round(hx + (wx - hx) * k / L), y = Math.round(hy + (wy - hy) * k / L);
    px.push([x, y, 'gold', k % 2 ? 3 : 1]);
  }
  const cx = Math.round(wx), cy = Math.round(wy);
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
    const d = Math.hypot(x, y);
    if (d > 4.3) continue;
    const lit = (-x * 0.55 - y * 0.75) / 4;
    px.push([cx + x, cy + y, 'gold', d > 3.4 ? 0 : d > 2.4 ? (lit > 0.2 ? 4 : lit > -0.3 ? 2 : 1) : 'face']);
  }
  return px.map(p => (p[3] === 'face' ? [p[0], p[1], 'shirt', (p[0] - cx === 0 && p[1] - cy <= 0) || (p[0] - cx === 1 && p[1] - cy === 0) ? 0 : 3] : p))
    .concat([[cx, cy - 5, 'gold', 3], [cx, cy - 6, 'gold', 0]]); // the bow and crown of the case
}

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  // a pointed ear
  ov('ear', 'head', 45, 45, 33, [
    '#.....',
    '#S#...',
    '.#Ss#.',
    '.#SSk#',
    '.#Skk#',
    '.#Sks#',
    '..#Sk#',
    '..#Sk#',
    '...##.',
  ]),
  ov('band', 'head', 44, 49, 17, ['r'.repeat(35), 'R'.repeat(35), 'q'.repeat(35)], { on: ['crown'] }),
  ov('hat-sheen', 'head', 44, 54, 4, ['.CC', '.CC', '.CC', 'CC.', 'CC.', 'CC.', 'CC.', 'CC.', 'CC.', 'CC.', 'C..'], { on: ['crown'] }),
  // brows: thin, arched, the far one able to rise
  ov('browN', 'head', 46, 55, 33, ['.....hhh..', '..hhh...h.', 'hh........']),
  ov('browF', 'head', 46, 72, 33, ['.hhhh..', 'h....h.'], { variant: ['brow', 'flat'] }),
  ov('browF-up', 'head', 46, 72, 31, ['..hh...', '.h..hh.', 'h.....h'], { variant: ['brow', 'up'] }),
  // hollow eye sockets, red irises
  ov('eyeN', 'head', 46, 55, 36, [
    '..kkkkkk..',
    '.########.',
    '.#wWeEWw#.',
    '..kkkkkk..',
    '...k..k...',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeF', 'head', 46, 72, 36, [
    '.kkkkk.',
    '######.',
    '#weEW#.',
    '.kkkk..',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 46, 55, 36, ['..kkkkkk..', '.kkkkkkkk.', '.########.', '..kkkkkk..', '...k..k...'], { variant: ['eyes', 'shut'] }),
  ov('eyeF-shut', 'head', 46, 72, 36, ['.kkkkk.', 'kkkkkk.', '######.', '.kkkk..'], { variant: ['eyes', 'shut'] }),
  // a long thin nose, and the hollows under the cheekbones
  ov('nose', 'head', 46, 67, 37, [
    '..S...',
    '..Sk..',
    '..Sk..',
    '..Ssk.',
    '..Ssk.',
    '.SSsk.',
    '.SSssk',
    '.HSssk',
    '..#kk#',
  ]),
  ov('cheeks', 'head', 41, 56, 45, ['<...............', '.<..............', '.<..............'], { on: ['head'] }),
  ov('mouth-flat', 'head', 47, 62, 50, [
    '.#############',
    '#.kkkkkkkkkk.#',
  ], { variant: ['mouth', 'flat'] }),
  ov('mouth-smile', 'head', 47, 62, 49, [
    '#............#',
    '.##.......###.',
    '..k#######kk..',
    '...kkkkkkk....',
  ], { variant: ['mouth', 'smile'] }),
  ov('mouth-fangs', 'head', 47, 61, 48, [
    '#..............#',
    '.##..........##.',
    '..#dFdddddFd##..',
    '...#F#####F#k...',
    '....kkkkkkkk....',
  ], { variant: ['mouth', 'fangs'] }),
  // the wing collar, the red cravat with a gold pin
  ov('collar', 'body', 14, 55, 61, [
    'WWw.........wWW',
    '.WWw.......wWw.',
    '..wWw.....wWw..',
    '...ww.....ww...',
  ]),
  ov('cravat', 'body', 15, 60, 64, [
    '..rRRRRRr..',
    '.rRRRrRRRr.',
    '..rrRqRrr..',
    '...rRyRr...',
    '...rRRRr...',
    '..rRRRRRr..',
    '..rRRRRrr..',
    '...rRRrr...',
    '....rrr....',
  ]),
  // lapels: a dark line down each side of the shirt, and a sheen on the near lapel
  ov('lapels', 'body', 16, 50, 64, [
    'C....q..............q..',
    '.C...q..............q..',
    '..C...q............q...',
    '..C...q............q...',
    '...C...q..........q....',
    '...C...q..........q....',
    '....C...q........q.....',
    '....C...q........q.....',
    '.....C...q......q......',
    '.....C...q......q......',
    '......C...q....q.......',
    '......C...q....q.......',
    '.......C...q..q........',
    '........CC.qqqq........',
    '...........q...........',
    '...........q...........',
    '...........C...........',
    '...........q...........',
    '...........q...........',
    '...........q...........',
    '...........q...........',
    '...........C...........',
    '...........q...........',
  ]),
  ov('coat-sheen', 'body', 16, 26, 76, ['...CC', '..CC.', '.CC..', 'CC...', 'C....'], { on: ['cape'] }),
  ov('cape-folds', 'body', 16, 14, 96, [
    '.....<.......<....',
    '.....<.......<....',
    '....<........<....',
    '....<.......<.....',
    '....<.......<...<.',
    '...<........<...<.',
    '...<.......<....<.',
    '...<.......<....<.',
    '..<........<...<..',
    '..<........<...<..',
    '..<.......<....<..',
    '.<........<....<..',
    '.<........<...<...',
    '.<.......<....<...',
    '<........<....<...',
    '<........<....<...',
  ], { on: ['cape'] }),
  // the rose in the near lapel: upright, then wilting at the sight of his smile (a petal drops)
  ov('rose', 'body', 17, 35, 71, [
    '...rRr...',
    '.rRPRRr..',
    'rRPrRRRr.',
    'rRrRRrRr.',
    '.rRRRRr..',
    '..rrrr...',
    '....g....',
    '...gg.g..',
    '....g....',
  ], { variant: ['rose', 'up'] }),
  ov('rose-wilt', 'body', 17, 33, 72, [
    '.........',
    '.....g...',
    '...rRrg..',
    '..rRPRr..',
    '.rRrRRr..',
    'rRRRrr...',
    'rrRr.g...',
    '.rr.gg.g.',
    '.....g...',
    '.........',
    '..r......',
    '..rr.....',
  ], { variant: ['rose', 'wilt'] }),
  ...[-4, 0, 4].map(s => ({ name: `watch${s}`, layer: 'body', z: 37, px: watch(s), variant: ['watch', String(s)] })),
];

export const COUNT = {
  key: 'count', w: W, h: H,
  matOrder: ['skin', 'coat', 'red', 'eye', 'shirt', 'gold'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    h: 'coat:0', q: 'coat:0', C: 'coat:3',
    r: 'red:1', R: 'red:2', P: 'red:3', d: 'red:0', g: 'coat:3',
    w: 'shirt:2', W: 'shirt:3', F: 'shirt:4',
    y: 'gold:3', e: 'eye:2', E: 'eye:3',
  },
  defaults: { eyes: 'open', mouth: 'flat', brow: 'flat', rose: 'up', watch: '0' },
  // the breath sinks 1 px on the exhale (never rises), so the frame's foot never opens a gap
  frames: [
    { ms: 700, layers: { body: [0, 1], head: [0, 1] }, show: {} },
    { ms: 420, layers: { body: [0, 1], head: [0, 1] }, show: { watch: '4' } },
    { ms: 380, show: { brow: 'up', mouth: 'smile' } },
    { ms: 520, show: { brow: 'up', mouth: 'fangs', watch: '-4' }, swap: { eye: 'hot' } },
    { ms: 420, show: { brow: 'up', mouth: 'fangs', rose: 'wilt' }, swap: { eye: 'hot' } },
    { ms: 340, show: { mouth: 'smile', rose: 'wilt', watch: '4' } },
    { ms: 120, layers: { body: [0, 1], head: [0, 1] }, show: { eyes: 'shut', rose: 'wilt' } },
    { ms: 700, layers: { body: [0, 1], head: [0, 1] }, show: { watch: '-4' } },
  ],
  treatments: {
    // B, rendered: five tones and a tinted outline, the checker on soft turns, a selective outline on lit edges, the
    // lava's warm rim on the shadow side. His skin is cold (grey-green, blue shadows), so the rim is the only warmth
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x1e1a2e, 0x5e6680, 0x98a4aa, 0xc8d2c2, 0xeef2e4], rim: 0xff8a3a },
        coat: { tones: [0x060509, 0x110f1e, 0x1c1a2e, 0x2e2c46, 0x4c4a6c], rim: 0xc8602a },
        red: { tones: [0x2a0610, 0x6a0e1e, 0xa81a2a, 0xe03a3a, 0xff8a6a] },
        eye: { tones: [0x2a0610, 0x6a0e1e, 0xa81a2a, 0xe03a3a, 0xff8a6a] },
        'eye:hot': { tones: [0x6a0e1e, 0xa81a2a, 0xe03a3a, 0xff8a6a, 0xffd0a0] },
        shirt: { tones: [0x2a2a40, 0x7a7e98, 0xb4b8cc, 0xe4e6ee, 0xffffff] },
        gold: { tones: [0x4a2008, 0xa05a10, 0xe8a818, 0xffe14a, 0xfff4b0] },
      },
    },
  },
};
