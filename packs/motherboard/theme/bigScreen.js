import { abgr, OWN_KIND } from '../../../src/kit/api.js';

// Charlie's Big Screen (Charlie's Mainframe): the giant CRT set into the board inside the ring road. The theme's painter
// (theme.js) paints its cabinet and bezel and marks the glass with SCREEN_KIND (the theme's own pixel), and
// its overlay lights the glass every frame through screenPixel. It shows Charlie's face in phosphor green with magenta static at the edges, the same face as
// his portrait's screen (ui/charliePortrait.js): grinning while he leads, glaring while he is behind, and fuzzed out
// to static for a moment whenever he is hit (draw.js screenMood decides; the theme's live hook sets world.screenMood each frame).
export const SCREEN_KIND = OWN_KIND; // a pixel kind of its own (kinds.js), next to KIND (BG 0, SOLID 1, LAVA 2, HOT 3)
export const SCREEN_MOODS = ['grin', 'glare', 'static'];
export const FACE_W = 32, FACE_H = 24;

// Face cells: 0 background, 1 dim phosphor, 2 lit, 3 white.
function face(mood) {
  const f = new Uint8Array(FACE_W * FACE_H), set = (c, r, v) => { if (c >= 0 && r >= 0 && c < FACE_W && r < FACE_H) f[r * FACE_W + c] = v; };
  if (mood === 'static') return f;
  const grin = mood === 'grin';
  for (const ex of [8, 19]) { // the big square eyes, a glint in each
    const r0 = grin ? 6 : 8;
    for (let r = r0; r <= 10; r++) for (let c = ex; c <= ex + 4; c++) set(c, r, 2);
    set(ex + 3, r0, 3); set(ex + 3, r0 + 1, 3);
  }
  if (grin) { // brows raised like a showman's
    for (let c = 7; c <= 13; c++) set(c, c === 7 || c === 13 ? 4 : 3, 2);
    for (let c = 18; c <= 24; c++) set(c, c === 18 || c === 24 ? 4 : 3, 2);
    // the grin: corners up, a row of teeth, the lower lip curving round
    for (let c = 6; c <= 25; c++) set(c, 15, 2);
    set(5, 14, 2); set(26, 14, 2);
    for (let c = 7; c <= 24; c++) set(c, 16, c % 2 ? 3 : 1);
    for (let c = 7; c <= 24; c++) set(c, 17, 1);
    set(6, 16, 2); set(25, 16, 2); set(7, 17, 2); set(24, 17, 2);
    for (let c = 8; c <= 9; c++) set(c, 18, 2); for (let c = 22; c <= 23; c++) set(c, 18, 2);
    for (let c = 10; c <= 21; c++) { set(c, 19, 2); set(c, 18, 1); }
  } else { // glaring: brows angled down to the middle, a flat smirk turned up at one end
    for (let i = 0; i <= 6; i++) { set(7 + i, 4 + (i >> 1), 2); set(24 - i, 4 + (i >> 1), 2); }
    for (let c = 10; c <= 21; c++) set(c, 17, 2);
    set(22, 16, 2); set(23, 15, 2);
  }
  return f;
}
export const FACES = Object.fromEntries(SCREEN_MOODS.map(m => [m, face(m)]));

const BG = abgr(0x03140a), BG2 = abgr(0x06200f), DIM = abgr(0x1e6a44), DIM2 = abgr(0x164f33), ON = abgr(0x5aff9a),
  ON2 = abgr(0x40c878), WHITE = abgr(0xe8fff0), MAG = abgr(0xff3ad8), MAG_D = abgr(0x6a1a5a), GREY = abgr(0x8a9a90);
const LIT = [[BG, BG2], [DIM, DIM2], [ON, ON2], [WHITE, ON]]; // [scanline lit, scanline dark] per cell value
const h3 = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// One glass pixel at layer (px, py). scr: world.screen ({ glass: [x0, y0, x1, y1] }); mood from SCREEN_MOODS.
export function screenPixel(px, py, t, scr, mood = 'grin') {
  const [x0, y0, x1, y1] = scr.glass, u = (px - x0) / (x1 - x0), v = (py - y0) / (y1 - y0);
  const frame = (t * 24) | 0, dark = py & 1;
  const edge = Math.min(u, 1 - u, v, 1 - v);
  if (mood === 'static') { // snow, with a torn band rolling up
    const tear = ((v + t * 0.7) % 1) < 0.08, n = h3((px >> 1) + (tear ? frame * 7 : 0), py >> 1, frame);
    return n > 0.82 ? WHITE : n > 0.6 ? GREY : n > 0.42 ? (dark ? DIM2 : DIM) : n > 0.3 && edge < 0.12 ? MAG_D : BG;
  }
  if (edge < 0.07) { // magenta static fringing the picture
    const n = h3(px >> 1, py >> 1, frame);
    if (n < ((0.07 - edge) / 0.07) * 0.75) return n < 0.12 ? MAG : MAG_D;
  }
  const bar = ((v - t * 0.18) % 1 + 1) % 1 < 0.05; // the slow rolling bar
  const wob = Math.sin(v * 40 + t * 3) * 0.004;     // a little horizontal wobble
  const c = Math.min(FACE_W - 1, Math.max(0, ((u + wob) * FACE_W) | 0)), r = Math.min(FACE_H - 1, (v * FACE_H) | 0);
  const cell = FACES[mood]?.[r * FACE_W + c] ?? 0;
  return LIT[cell === 0 && bar ? 1 : cell][dark];
}
