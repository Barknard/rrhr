// KING CINDER, the series boss, chest up and too big for the frame: a hulking brute of cracked obsidian over
// molten rock, his head sunk between boulder shoulders, an obsidian crown of spikes, coal eyes in deep sockets,
// one huge fist in the foreground. 128x128, cropped at both shoulders so he looms. Lit from inside: the molten
// seams are the strongest light on him (the rock beside each crack is warmed by it); the main light from the upper
// left is only a cold sheen on the obsidian, and the lava's rim sits on the shadow side as on everyone. The loop:
// the seams pulse dim, warm, hot and back (a palette swap along the cracks), the eyes flare on the breath, embers
// lift off his shoulders, the fist clenches slowly, and a low rumble shakes his head 1 px.
import { boulder, crackPaths, embers, merge } from './kit-c.js';

const W = 128, H = 128;

// ---- the masses ---------------------------------------------------------------------------------------
const FINGERS = [83, 92, 101, 110];
// the crown's spikes: [x, base y, tip y, index], the tallest over the middle
const CROWN_SPIKES = [[45, 26, 14, 0], [52, 21, 7, 1], [58, 19, 3, 2], [64, 19, 0, 3], [70, 19, 4, 4], [77, 21, 8, 5], [83, 26, 15, 6]];
// the rock: faceted boulders, each split into plates, some of the joints molten
const SHOULDER_L = boulder('shL', [13, 128, 8, 114, 4, 98, 3, 80, 6, 66, 13, 55, 26, 49, 40, 58, 47, 78, 45, 128], { cells: 6, seed: 3, z: 12, glow: 0.6 });
const SHOULDER_R = boulder('shR', [115, 128, 120, 114, 124, 98, 125, 80, 122, 66, 115, 55, 102, 49, 88, 58, 81, 78, 83, 128], { cells: 6, seed: 8, z: 12, glow: 0.6 });
const CHEST = boulder('chest', [30, 60, 98, 60, 110, 128, 18, 128], { cells: 7, seed: 5, z: 9, glow: 0.5, form: 0.6 });
const SKULL = boulder('skull', [42, 30, 50, 20, 64, 17, 78, 20, 86, 30, 90, 46, 90, 62, 80, 75, 48, 75, 38, 62, 38, 46], { cells: 7, seed: 13, z: 40, layer: 'head', glow: 0.35, form: 1 });
const FACE = boulder('face', [47, 31, 83, 31, 86, 56, 78, 70, 52, 70, 44, 56], { cells: 3, seed: 21, z: 41, layer: 'head', mat: 'face', glow: 0.5, form: 0.7, wobble: 0.25, extra: { cast: 0 } });
const ROCK = { SHOULDER_L, SHOULDER_R, CHEST, SKULL, FACE };
const fistParts = (t, v) => [ // t 0 open .. 1 clenched
  ...FINGERS.map((x, i) => ({ name: `finger${i}${v}`, layer: 'fist', z: 60 + i * 0.01, mat: 'rock', round: 4, bulge: 0.5, rim: true, cast: 2, variant: ['fist', v],
    prims: [['c', x + [2, 1, -1, -2][i] * t, 102 + 3 * t + (i === 0 ? 2 : i === 3 ? 1 : 0), x + [1, 0, 0, -1][i] * t, 113, 4.6 - 0.2 * t, 4.4]] })),
  { name: `palm${v}`, layer: 'fist', z: 59, mat: 'rock', round: 8, bulge: 0.4, rim: true, cast: 2, open: 'b', variant: ['fist', v], prims: [['r', 78, 108, 40, 22]] },
  { name: `thumb${v}`, layer: 'fist', z: 61, mat: 'rock', round: 4, bulge: 0.5, rim: true, cast: 2, variant: ['fist', v],
    prims: [['c', 77, 117 - 3 * t, 95 + 3 * t, 119 - 4 * t, 4.6, 4]] },
];
const parts = [
  ...CHEST.parts, ...SHOULDER_L.parts, ...SHOULDER_R.parts,
  // spikes jutting from the shoulders, ember-tipped
  { name: 'spikeL', layer: 'body', z: 11, mat: 'crown', round: 2.5, bulge: 0.5, cast: 2, prims: [['p', 8, 62, 22, 56, 9, 28]] },
  { name: 'spikeL2', layer: 'body', z: 11, mat: 'crown', round: 2.5, bulge: 0.5, cast: 2, prims: [['p', 22, 58, 34, 58, 25, 38]] },
  { name: 'spikeR', layer: 'body', z: 11, mat: 'crown', round: 2.5, bulge: 0.5, cast: 2, prims: [['p', 106, 56, 120, 62, 119, 28]] },
  { name: 'spikeR2', layer: 'body', z: 11, mat: 'crown', round: 2.5, bulge: 0.5, cast: 2, prims: [['p', 94, 58, 106, 58, 103, 38]] },
  // the head: a small cranium over a jaw like an anvil, sunk between the shoulders, the face a lighter rock
  ...SKULL.parts, ...FACE.parts,
  // the brow: a heavy ledge, dipping in the middle to a scowl, throwing the eyes into shadow
  { name: 'brow', layer: 'head', z: 46, mat: 'face', round: 2, bulge: 0.3, cast: 4, tilt: [0, -0.5],
    prims: [['p', 43, 34, 56, 37, 64, 41, 72, 37, 86, 33, 87, 37, 72, 42, 64, 46, 56, 42, 43, 38]] },
  { name: 'nose', layer: 'head', z: 46, mat: 'face', round: 2, bulge: 0.4, cast: 2, prims: [['p', 62, 44, 68, 44, 72, 53, 69, 55, 60, 55, 58, 53]] },
  // the crown: a band hugging the skull, seven spikes, the tallest over the middle
  { name: 'band', layer: 'head', z: 44, mat: 'crown', round: 3, bulge: 0.4, cast: 3, prims: [['p', 43, 30, 50, 22, 64, 20, 78, 22, 85, 30, 78, 27, 64, 26, 50, 27]] },
  ...CROWN_SPIKES.map(([x, by, ty, i]) => ({
    name: `cspike${i}`, layer: 'head', z: 43 + (i % 2) * 0.1, mat: 'crown', round: 2, bulge: 0.5, cast: 2,
    prims: [['p', x - 3.5, by + 3, x + 3.5, by + 3, x + (i - 3) * 1.4, ty]] })),
  ...fistParts(0, 'open'),
  ...fistParts(0.5, 'half'),
  ...fistParts(1, 'shut'),
];

// ---- the cracks ---------------------------------------------------------------------------------------
// the molten joints between plates glow ('seam'); the rock beside them warms ('heat'); a few walked cracks run
// on across the plates from them
const seamPx = (...rocks) => merge(...rocks.map(k => k.heat.map(([x, y, d]) => [x, y, 'heat', d === 1 ? 3 : 2])), ...rocks.map(k => k.seam.map(([x, y]) => [x, y, 'seam', (x * 5 + y * 3) % 11 === 0 ? 4 : 3])));
const walked = (starts, seed) => { const { seam, heat } = crackPaths(starts, { seed, branch: 0.05 }); return merge(heat.map(([x, y]) => [x, y, 'heat', (x + y) % 2 ? 2 : 3]), seam.map(([x, y, t]) => [x, y, 'seam', t])); };
const names = (...rocks) => rocks.flatMap(k => k.parts.map(p => p.name));
const bodyCracks = merge(seamPx(CHEST, SHOULDER_L, SHOULDER_R), walked([[30, 74, 0.9, 9], [100, 70, 2.2, 10], [58, 100, 1.2, 8]], 11));
const headCracks = merge(seamPx(SKULL, FACE), walked([[86, 44, 2.4, 6], [44, 50, 0.6, 5]], 29));
const fistCracks = walked([[86, 106, 1.4, 12], [106, 104, 1.8, 14], [80, 118, 0.1, 12]], 5);

// ---- hand-placed detail -------------------------------------------------------------------------------
const ov = (name, layer, z, x, y, rows, extra = {}) => ({ name, layer, z, x, y, rows, ...extra });
const overlays = [
  { name: 'body-cracks', layer: 'body', z: 13, px: bodyCracks, on: names(CHEST, SHOULDER_L, SHOULDER_R) },
  { name: 'head-cracks', layer: 'head', z: 42, px: headCracks, on: names(SKULL, FACE) },
  { name: 'fist-cracks', layer: 'fist', z: 62, px: fistCracks, on: ['open', 'half', 'shut'].flatMap(v => [...FINGERS.map((_, i) => `finger${i}${v}`), `palm${v}`, `thumb${v}`]) },
  // eyes: coals in deep sockets, slanting down to the nose in a glare (the 'eye' material flares on the breath)
  ov('eyeN', 'head', 47, 46, 40, [
    'cc..........',
    'ceEcc.......',
    '.ceFFEcc....',
    '..ceFFFEEcc.',
    '...ccEEEeec.',
    '.....ccccc..',
  ]),
  ov('eyeF', 'head', 47, 70, 39, [
    '.........cc',
    '.......ccEc',
    '....ccEFFc.',
    '.cceEFFFec.',
    '.ceeEEEcc..',
    '..ccccc....',
  ]),
  // the nostrils, glowing
  ov('nostrils', 'head', 47, 59, 54, ['.cSc...cSc.', '..c.....c..']),
  // the mouth: a downturned grimace, jagged obsidian teeth over a glowing slit that opens wider on the clench
  ov('mouth', 'head', 47, 47, 58, [
    '...ccccccccccccccccccccccccc...',
    '..cMmMcMmMcMmMcMMcMmMcMmMcMmc..',
    '.csSSsSSsSFSsSSsSSFsSSsSSsSSsc.',
    'ccMcmMcMmMcMmMcMMcMmMcMmMcMcmcc',
    'c..ccccccccccccccccccccccccc..c',
    'c.............................c',
  ], { variant: ['mouth', 'shut'] }),
  ov('mouth-snarl', 'head', 47, 47, 57, [
    '...ccccccccccccccccccccccccc...',
    '..cMmMcMmMcMmMcMMcMmMcMmMcMmc..',
    '.csSSSSSSFSSSSFFSSSSFSSSSSSSsc.',
    '.csSFFSSFFSFFSSFFSFFSSFFSSFSsc.',
    'ccMcmMcMmMcMmMcMMcMmMcMmMcMcmcc',
    'c..ccccccccccccccccccccccccc..c',
    'c.............................c',
  ], { variant: ['mouth', 'snarl'] }),
  // ember tips on the shoulder spikes; the crown's tips glow in turn
  { name: 'spike-tips', layer: 'body', z: 14, px: [[9, 29, 'seam', 4], [9, 30, 'seam', 3], [10, 31, 'seam', 2], [25, 39, 'seam', 4], [25, 40, 'seam', 3], [119, 29, 'seam', 4], [119, 30, 'seam', 3], [118, 31, 'seam', 2], [103, 39, 'seam', 4], [103, 40, 'seam', 3]] },
  ...[0, 1].map(k => ({ name: `crown-tips-${k}`, layer: 'head', z: 45, variant: ['tips', String(k)],
    px: CROWN_SPIKES.filter(([, , , i]) => i % 2 === k).flatMap(([x, , ty, i]) => {
      const tx = Math.round(x + (i - 3) * 1.4);
      return [[tx, ty + 1, 'seam', 4], [tx, ty + 2, 'seam', 3], [tx, ty + 3, 'seam', 2]];
    }) })),
  // a cold sheen down the lit (left) edge of each crown spike
  { name: 'crown-sheen', layer: 'head', z: 44.5, on: CROWN_SPIKES.map(([, , , i]) => `cspike${i}`), px: CROWN_SPIKES.flatMap(([x, by, ty, i]) => {
    const tx = x + (i - 3) * 1.4, x0 = x - 2.2, y0 = by + 2, n = Math.round(y0 - ty - 3);
    return Array.from({ length: Math.max(0, n) }, (_, k) => [Math.round(x0 + (tx - x0) * k / (y0 - ty)), y0 - k, 'crown', k > n * 0.4 && k < n * 0.8 ? 4 : 3]);
  }) },
  // embers lifting off the shoulders, eight stages so they climb through the loop
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(s => ({ name: `embers-${s}`, layer: 'fx', z: 70, variant: ['embers', String(s)],
    px: embers([[10, 58], [20, 62], [32, 60], [98, 60], [110, 58], [118, 62], [38, 64], [92, 62]], s, { mat: 'seam', rise: 4, seed: 17, life: 8 }) })),
];

export const KING_CINDER = {
  key: 'kingCinder', w: W, h: H,
  matOrder: ['rock', 'face', 'crown', 'seam', 'heat', 'eye'],
  parts, overlays,
  legend: {
    c: 'rock:0', m: 'face:2', M: 'face:3',
    s: 'seam:2', S: 'seam:3', F: 'seam:4',
    e: 'eye:2', E: 'eye:3',
  },
  defaults: { fist: 'open', mouth: 'shut', tips: '0', embers: '0' },
  // the breath sinks rather than rises (a 1 px drop on the exhale), so the frame's foot never opens a gap
  frames: [
    { ms: 520, show: { embers: '0' }, swap: { seam: 'dim', heat: 'dim', eye: 'dim' } },
    { ms: 440, show: { embers: '1' }, swap: { seam: 'warm', heat: 'warm', eye: 'warm' } },
    { ms: 420, show: { embers: '2', tips: '1', fist: 'half' }, swap: { eye: 'hot' } },
    { ms: 420, show: { embers: '3', tips: '1', fist: 'shut', mouth: 'snarl' }, swap: { eye: 'hot' } },
    { ms: 300, layers: { head: [1, 0] }, show: { embers: '4', fist: 'shut', mouth: 'snarl' }, swap: { eye: 'hot' } },
    { ms: 400, layers: { body: [0, 1], head: [0, 1], fist: [0, 1] }, show: { embers: '5', fist: 'shut' }, swap: { eye: 'warm' } },
    { ms: 520, layers: { body: [0, 1], head: [0, 1], fist: [0, 1] }, show: { embers: '6', tips: '1', fist: 'half' }, swap: { seam: 'warm', heat: 'warm', eye: 'warm' } },
    { ms: 580, layers: { body: [0, 1], head: [0, 1], fist: [0, 1] }, show: { embers: '7' }, swap: { seam: 'dim', heat: 'dim', eye: 'dim' } },
  ],
  treatments: {
    // B, rendered. Obsidian takes the main light only as a cold sheen; the seams carry the heat. Three palette
    // states for the seams and the warmed rock (dim, warm, hot = the default), and for the eyes.
    b: {
      dither: true, ditherBand: 0.03, rim: true, seloutAt: 0.7, innerTone: 0, rimBelow: 0.62, thresholds: { default: [0.3, 0.58, 0.84] },
      ramps: {
        rock: { tones: [0x07040a, 0x120c18, 0x1c1426, 0x2c2238, 0x4e4266], rim: 0xff6a1a },
        face: { tones: [0x07040a, 0x1c1426, 0x2a2036, 0x3e3250, 0x5e5078] },
        crown: { tones: [0x06040a, 0x120c1a, 0x1e1628, 0x30243e, 0x6a5488], rim: 0xd8501a },
        seam: { tones: [0x6a1a0c, 0xc0400e, 0xff7a1a, 0xffc040, 0xfff0a0] },
        'seam:warm': { tones: [0x5a1408, 0xa8280c, 0xe85a14, 0xffa030, 0xffd860] },
        'seam:dim': { tones: [0x3a0e0a, 0x6a1a0c, 0xb03a0e, 0xe85a14, 0xffa030] },
        heat: { tones: [0x2a0e14, 0x461614, 0x6a2414, 0x8a3412, 0xaa4a14] },
        'heat:warm': { tones: [0x2a0e14, 0x3e1416, 0x5a1e14, 0x7a2a12, 0x9a3a14] },
        'heat:dim': { tones: [0x200c14, 0x2a0e14, 0x3a1216, 0x4e1a14, 0x6a2414] },
        eye: { tones: [0x6a1a0c, 0xc0400e, 0xff7a1a, 0xffc040, 0xfff0a0] },
        'eye:warm': { tones: [0x5a1408, 0xa8280c, 0xe85a14, 0xffa030, 0xffd860] },
        'eye:dim': { tones: [0x3a0e0a, 0x6a1a0c, 0xb03a0e, 0xe85a14, 0xffa030] },
        'eye:hot': { tones: [0xc0400e, 0xff7a1a, 0xffc040, 0xfff0a0, 0xffffff] },
      },
    },
  },
};
