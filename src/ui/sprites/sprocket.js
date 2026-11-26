// LIL' SPROCKET, the whole of him (he is that small), standing on a tyre so his head comes up to the others':
// a goblin mechanic in orange overalls, goggles pushed up on his brow, ears out like wings, a giant chrome
// wrench over his shoulder and a nut spinning on one raised finger. 128x128, light from the upper left, the lava's
// orange rim on the shadow side, the face turned a little to screen right. The loop: a breath (the wrench bobs on
// his shoulder), the nut spinning round on his finger, the far ear twitching, the grin widening, a blink.
const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const parts = [
  // the tyre he stands on, lying flat: the tread band in front, the hole in the middle
  { name: 'tread', layer: 'base', z: 1, mat: 'tyre', round: 5, bulge: 0.3, rim: true, open: 'b', prims: [['e', 64, 121, 48, 9], ['r', 16, 121, 96, 10]], tilt: [0, 0.35] },
  { name: 'tyre', layer: 'base', z: 2, mat: 'tyre', round: 7, bulge: 0.4, rim: true, prims: [['e', 64, 117, 48, 9], ['-e', 64, 116, 22, 4]], tilt: [0, -0.2] },
  // short legs in the overalls, and boots planted on the tyre
  { name: 'legL', layer: 'base', z: 4, mat: 'overall', round: 4, bulge: 0.3, rim: true, cast: 1, prims: [['c', 57, 100, 55, 113, 6, 5]] },
  { name: 'legR', layer: 'base', z: 4, mat: 'overall', round: 4, bulge: 0.3, rim: true, cast: 1, prims: [['c', 74, 100, 76, 113, 6, 5]], bias: -0.03 },
  { name: 'bootL', layer: 'base', z: 5, mat: 'leather', round: 3, bulge: 0.5, rim: true, prims: [['e', 53, 116, 8, 4.5]] },
  { name: 'bootR', layer: 'base', z: 5, mat: 'leather', round: 3, bulge: 0.5, rim: true, prims: [['e', 79, 116, 8, 4.5]] },
  // the giant wrench, over his near shoulder: the box end at his hip, the open jaw up behind his ear
  { name: 'wrench', layer: 'wrench', z: 8, mat: 'steel', round: 3, bulge: 0.4, cast: 2, rim: true,
    prims: [['c', 46, 98, 21, 28, 3.6, 4.4], ['e', 17, 18, 11, 10], ['-p', 6, 6, 15, 15, 20, 14, 23, 5], ['e', 47, 101, 6, 6], ['-e', 47, 101, 2.4, 2.4]] },
  // the body: a small barrel in the overalls; thin green arms
  { name: 'torso', layer: 'body', z: 10, mat: 'overall', soft: true, rim: true, round: 11, bulge: 0.5, cast: 2, prims: [['p', 50, 62, 82, 62, 88, 74, 91, 90, 87, 104, 45, 104, 41, 90, 44, 74]] },
  { name: 'shoulders', layer: 'body', z: 9, mat: 'skin', rim: true, round: 5, bulge: 0.3, prims: [['e', 66, 64, 22, 7]] },
  { name: 'armL', layer: 'body', z: 30, mat: 'skin', group: 'armL', rim: true, round: 4, bulge: 0.3, cast: 2, prims: [['e', 46, 67, 6, 5], ['c', 45, 68, 36, 84, 4.4, 3.6], ['c', 36, 84, 37, 75, 3.6, 3.2]] },
  { name: 'armR', layer: 'body', z: 30, mat: 'skin', group: 'armR', rim: true, round: 4, bulge: 0.3, cast: 2, prims: [['e', 86, 67, 6, 5], ['c', 87, 68, 98, 84, 4.2, 3.4], ['c', 98, 84, 99, 70, 3.4, 3]], bias: -0.02 },
  // the big head: a wide cranium, cheeks, ears out like wings, a hooked nose
  { name: 'earL', layer: 'head', z: 38, mat: 'skin', round: 4, bulge: 0.35, rim: true, cast: 2, prims: [['p', 48, 30, 50, 46, 22, 36, 4, 24, 26, 30]] },
  { name: 'earR', layer: 'ears', z: 38, mat: 'skin', round: 4, bulge: 0.35, rim: true, cast: 2, prims: [['p', 82, 28, 84, 42, 104, 32, 123, 18, 100, 26]], variant: ['ear', 'down'] },
  { name: 'earR-up', layer: 'ears', z: 38, mat: 'skin', round: 4, bulge: 0.35, rim: true, cast: 2, prims: [['p', 82, 28, 84, 42, 104, 29, 122, 12, 100, 23]], variant: ['ear', 'up'] },
  { name: 'head', layer: 'head', z: 40, mat: 'skin', prims: [['e', 65, 33, 19, 18], ['e', 67, 45, 18, 11]], round: 14, bulge: 0.3, soften: 0.5, rim: true, cast: 3, bias: 0.04 },
  { name: 'nose', layer: 'head', z: 43, mat: 'skin', prims: [['c', 70, 35, 84, 45, 3.6, 3], ['e', 86, 47, 4, 3.6]], round: 3, bulge: 0.6, rim: true, cast: 3, bias: 0.08 },
  { name: 'neck', layer: 'head', z: 9.5, mat: 'skin', prims: [['c', 66, 50, 66, 64, 7, 8]], round: 5, bulge: 0.2, toneShift: 0.08 },
  // goggles pushed up on the brow: the strap round the head, two brass-rimmed amber lenses
  { name: 'strap', layer: 'head', z: 41, mat: 'leather', round: 2, bulge: 0.3, prims: [['p', 46, 24, 56, 21, 66, 20, 76, 21, 84, 23, 84, 27, 76, 25, 66, 24, 56, 25, 46, 29]] },
  { name: 'lensL', layer: 'head', z: 42, mat: 'steel', round: 2, bulge: 0.5, cast: 2, prims: [['e', 57, 24, 6.5, 6]] },
  { name: 'lensR', layer: 'head', z: 42, mat: 'steel', round: 2, bulge: 0.5, cast: 2, prims: [['e', 75, 23, 5.5, 5.5]] },
];

// ---- generated pieces ---------------------------------------------------------------------------------
// a hex nut spinning on a fingertip, seen from a little above: `turn` 0..2 moves the lit face round
function nut(turn) {
  const px = [], cx = 99, cy = 63;
  for (let y = -3; y <= 3; y++) for (let x = -5; x <= 5; x++) {
    const ex = x / 5.2, ey = y / 3.2, d = Math.hypot(ex, ey);
    if (d > 1 || Math.abs(x) + Math.abs(y) * 1.4 > 6.5) continue;
    const hole = Math.hypot(x / 2, (y + 0.5) / 1.2) < 1;
    if (hole) { px.push([cx + x, cy + y, 'steel', 0]); continue; }
    const edge = d > 0.78 || Math.abs(x) + Math.abs(y) * 1.4 > 5.6, top = y < 0;
    const facet = Math.floor(((Math.atan2(y, x * 0.6) / Math.PI + 1) * 3 + turn) % 6);
    px.push([cx + x, cy + y, 'steel', edge ? 0 : top ? 3 + (facet === 4 ? 1 : 0) : facet % 2 ? 1 : 2]);
  }
  return px;
}
// a spin line or two either side of the nut
const whirl = turn => (turn === 1 ? [[92, 62, 'steel', 2], [93, 61, 'steel', 3], [106, 65, 'steel', 2], [105, 66, 'steel', 3]] : [[93, 65, 'steel', 2], [105, 61, 'steel', 2], [106, 60, 'steel', 3]]);

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  // the inner ear: a darker hollow along each ear
  ov('earL-in', 'head', 39, 14, 29, ['kk.........', '.kkkk......', '..kkkkkk...', '....kkkkkk.', '.......kkk.'], { on: ['earL'] }),
  ov('earR-in', 'ears', 39, 98, 25, ['.........kk', '......kkkk.', '...kkkkkk..', '.kkkkkk....'], { on: ['earR'], variant: ['ear', 'down'] }),
  ov('earR-in-up', 'ears', 39, 99, 21, ['.........kk', '........kk.', '.....kkkk..', '..kkkkkk...', '.kkkkk.....'], { on: ['earR-up'], variant: ['ear', 'up'] }),
  // the lenses' amber glass, a glint in each
  ov('glassL', 'head', 43, 53, 20, ['.aAAa.', 'aAYAaa', 'aAAaab', 'aaaabb', '.abbb.'], { on: ['lensL'] }),
  ov('glassR', 'head', 43, 72, 20, ['aAAa', 'aYaa', 'aaab', '.bb.'], { on: ['lensR'] }),
  // brows: a heavy ridge, wrinkled
  ov('brow', 'head', 44, 50, 31, [
    '..#kkkk#.......#kk#..',
    '.#sSSSSs#....#sSSSs#.',
    '#kkkkkkkk#..#kkkkkk#.',
  ]),
  // big yellow eyes, black pupils looking to the right
  ov('eyeN', 'head', 45, 51, 34, [
    '.#######.',
    '#yYYYYhh#',
    '#yYYYhhh#',
    '.#yyyyy#.',
    '..#####..',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeF', 'head', 45, 70, 34, [
    '.#####.',
    '#yYYhh#',
    '#yyYhh#',
    '.#####.',
  ], { variant: ['eyes', 'open'] }),
  ov('eyeN-shut', 'head', 45, 51, 34, ['.#######.', '#sSSSSss#', '#########', '.kkkkkkk.'], { variant: ['eyes', 'shut'] }),
  ov('eyeF-shut', 'head', 45, 70, 34, ['.#####.', '#sSSss#', '#######', '.kkkkk.'], { variant: ['eyes', 'shut'] }),
  // the grin: wide, a row of crooked teeth, one snaggle tooth standing up over the lip
  ov('grin', 'head', 46, 53, 47, [
    '#........................',
    '.##..............tT......#',
    '..k#############tTT####k#.',
    '...#TtT#TTtTT#TtTTtTtT#k..',
    '....#dddddddddddddddd#k...',
    '.....#tTt#tTt#TtT#tt#k....',
    '......##############k.....',
    '.......kkkkkkkkkkkkk......',
  ], { variant: ['grin', 'a'] }),
  ov('grin-wide', 'head', 46, 52, 46, [
    '#..........................#',
    '.##...............tT......#.',
    '..k##############tTT#####k..',
    '...#TtT#TTtTT#TtTTtTTtT#tk..',
    '...#ddddddddddddddddddddd#..',
    '...#ddddddddddddddddddddd#..',
    '....#tTt#tTt#TtT#tt#TtT##...',
    '.....###################k...',
    '......kkkkkkkkkkkkkkkkkk....',
  ], { variant: ['grin', 'wide'] }),
  // overalls: the bib, its straps and chrome buttons, a pocket with a screwdriver, a grease smear
  ov('bib', 'body', 12, 52, 66, [
    'oO....................Oo',
    'oO....................Oo',
    '.oO..................Oo.',
    '.oO..................Oo.',
    '..oIi..............iIo..',
    '..ooiooooooooooooooioo..',
  ]),
  ov('pocket', 'body', 13, 58, 80, [
    '.....u....',
    '.....U....',
    '....uUu...',
    'oooooooooo',
    'oOOOOOOOoo',
    'oOOOOOOOoo',
    'oOOOOOOOoo',
    'oooooooooo',
  ]),
  // the tread: blocks across the tyre's front wall
  { name: 'treads', layer: 'base', z: 3, on: ['tread'], px: Array.from({ length: 24 }, (_, i) => 20 + i * 4).flatMap(x => {
    const y0 = 121 + Math.round(4 * (1 - ((x - 64) / 48) ** 2)), d = x < 64 ? 0 : 1;
    return [[x, y0, '<'], [x + 1 - d, y0 + 1, '<'], [x, y0 + 2, '<'], [x + 1 - d, y0 + 3, '<'], [x + 2, y0 + 1, '>']];
  }) },
  ov('grease', 'body', 13, 77, 92, ['.<<.', '<<<<', '.<..'], { on: ['torso'] }),
  // the near hand gripping the wrench handle, the far hand with one finger up
  ov('handL', 'body', 34, 30, 67, [
    '..####...',
    '.#HSSs#..',
    '#HSSSsk#.',
    '#SSSsskk#',
    '#kk#kk#k#',
    '#SSsSSsk#',
    '#kk#kk#k#',
    '#SSsSSsk#',
    '.#k#kk#k#',
    '.#SsSsk#.',
    '..######.',
  ]),
  ov('handR', 'body', 34, 95, 64, [
    '....#....',
    '...#S#...',
    '...#Sk#..',
    '...#Sk#..',
    '..##Sk##.',
    '.#SSHSsk#',
    '#SHSSssk#',
    '#kk#kk#k#',
    '#SSsSsk#.',
    '.#kk#k#..',
    '..####...',
  ]),
  ov('wrench-sheen', 'wrench', 9, 22, 32, [
    'H.......',
    '.H......',
    '..H.....',
    '...H....',
    '....H...',
  ].concat([]), { on: ['wrench'], legend: { H: 'steel:4' } }),
  { name: 'nut-0', layer: 'body', z: 36, px: nut(0), variant: ['nut', '0'] },
  { name: 'nut-1', layer: 'body', z: 36, px: [...nut(2), ...whirl(1)], variant: ['nut', '1'] },
  { name: 'nut-2', layer: 'body', z: 36, px: [...nut(4), ...whirl(2)], variant: ['nut', '2'] },
];

export const SPROCKET = {
  key: 'sprocket', w: W, h: H,
  matOrder: ['skin', 'overall', 'steel', 'leather', 'glass', 'tyre'],
  parts, overlays,
  legend: {
    '#': 'skin:0', k: 'skin:1', s: 'skin:2', S: 'skin:3', H: 'skin:4',
    o: 'overall:1', O: 'overall:3',
    i: 'steel:2', I: 'steel:4', t: 'steel:3', T: 'steel:4', u: 'glass:1', U: 'glass:3',
    a: 'glass:2', A: 'glass:3', Y: 'glass:4', b: 'glass:1',
    y: 'glass:3', h: 'tyre:0', d: 'leather:0',
  },
  defaults: { eyes: 'open', grin: 'a', ear: 'down', nut: '0' },
  frames: [
    { ms: 520, show: {} },
    { ms: 380, layers: { body: [0, -1], head: [0, -1], ears: [0, -1], wrench: [0, -2] }, show: { nut: '1' } },
    { ms: 380, layers: { body: [0, -1], head: [0, -1], ears: [0, -1], wrench: [0, -2] }, show: { nut: '2' } },
    { ms: 160, layers: { body: [0, -1], head: [0, -1], ears: [0, -2], wrench: [0, -1] }, show: { nut: '0', ear: 'up' } },
    { ms: 200, show: { nut: '1', ear: 'up', grin: 'wide' } },
    { ms: 600, show: { nut: '2', grin: 'wide' } },
    { ms: 120, show: { nut: '0', eyes: 'shut' } },
    { ms: 1240, show: { nut: '1' } },
  ],
  treatments: {
    // B, rendered (the look Eddie picked). His green leans cool (towards teal in the shadows) so the lava's orange
    // rim sits on it as a complement instead of turning it to mud; the overalls are a deeper rust so the rim (a
    // paler gold on them) still reads at their edge
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        skin: { tones: [0x0e2420, 0x2a5a46, 0x4a8a44, 0x7cb44a, 0xc0e47a], rim: 0xff8a3a },
        overall: { tones: [0x3a1008, 0x86300e, 0xc85a1a, 0xf08a30, 0xffc070], rim: 0xffd27a },
        steel: { tones: [0x1c1c2e, 0x50566e, 0x8a92aa, 0xc4cadc, 0xf4f6ff], rim: 0xffa050 },
        leather: { tones: [0x1e0e0a, 0x4a2618, 0x6e3e22, 0x96603a, 0xb88458], rim: 0xe0703a },
        glass: { tones: [0x4a1a06, 0xa04a08, 0xe89a1a, 0xffd04a, 0xfff2b0] },
        tyre: { tones: [0x060608, 0x141418, 0x22222a, 0x34343e, 0x50505c], rim: 0xb0502a },
      },
    },
  },
};
