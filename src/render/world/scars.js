import { KIND, WALL, kindAt, rockBase, setBase, setHot, readRow, writeRow } from './bakeWorld.js';
import { hash } from '../../core/iso.js';
import { abgr } from '../voxel/color.js';

// Track damage you can see, written into the world's pixels once, when it happens (pure: no DOM). The per-frame
// composite copies those pixels like any others, so a scarred track costs nothing more to draw.
//   craters   from the race's crater list (src/combat/scars.js), so host, guest and replay draw the same holes
//   stamps    from the effects (fx.stamps): skids and brake marks, scorches, burns, oil, saw gouges and paint
//             scrapes on the walls, cracks where a car landed hard
// The world's layers are packed (bakeWorld.js), so they are read and written only through its functions.
// Every touched pixel lives in a 16x16 chunk made on first touch, holding the bake's colours (so resetStamps puts
// the track back for the next race) and what has happened there: dirt (rubber, soot, oil, which builds up and
// never reaches black), height (crater floors and rims, shaded by their slope), and a mark (a crack, rubble, a
// chip, a gouge, a sheen, paint). A pixel's colour is always worked out again from the bake's colour and those,
// so marks build on each other in any order (two craters merge into one rough patch rather than two circles).
export const SCAR = {
  darkMax: 0.7,       // dirt never takes a pixel below 30% of its brightness
  dirtK: 40,          // dirt for 63% of darkMax: one slide marks the road lightly, a braking zone darkens over the laps
  skid: 7,            // dirt per skid stamp at strength 1 (a pass lays one or two on a pixel)
  scorch: 90, burn: 60, oil: 85, crater: 58, // dirt at the heart of each
  bowl: 30, rim: 10,  // height of a depth-1 crater's floor (down) and lip (up), in shading units
  rise: 0.006,        // one shading unit in tiles (so slopes are real slopes, lit by the world's own sun below)
  lit: 5, shade: 0.6,   // the sun's light on a slope against flat road, made stronger than the world's own (which
                      // lifts a slope facing it only a little) so a hole reads at game size
  light: 80,          // and what a fully lit slope adds on top (so a scorched wall facing the light still shows)
  sink: 0.014,        // darkening per unit of depth below the road (the floor of a hole gets less sky)
  sinkMax: 0.4,
  shadowed: 0.76,     // the least light a slope facing away from the sun keeps (the sky still lights it)
  craterPerFrame: 1,  // craters written in one frame at most (a guest who joins late gets a backlog)
  walls: 96, cracks: 48, // gouges and paint scrapes, and landing cracks, a race keeps (the oldest stay; new ones stop)
};

// How a crater is shaped and dressed. Each crater takes one, chosen from its seed (its place on the list and its
// position), so host, guest and replay draw the same hole. A crater carries only its place, radius and depth (the
// snapshot's five numbers), so what made it shows through those: a deeper crater (hit again) is wider, darker and
// throws more. Sizes are shares of the crater's radius; the play radius never changes.
//   bowl    a round scorched bowl, its lip lifted in broken slabs
//   splash  a shallower pan, soot thrown out in long rays
//   punch   a smaller, deeper hole with a heavy torn lip and cracks running off it
//   gash    a long hole, the road thrown out of both ends
export const CRATER_LOOKS = [
  { key: 'bowl', size: 1, stretch: 1, core: 2, floor: 1, lobes: 9, jag: 0.24, lip: 1, slabs: 5, rays: 4, rayLen: 1.6, debris: 9, cracks: 2 },
  { key: 'splash', size: 1.06, stretch: 1, core: 2.6, floor: 0.8, lobes: 12, jag: 0.32, lip: 0.55, slabs: 2, rays: 10, rayLen: 2.2, debris: 11, cracks: 1 },
  { key: 'punch', size: 0.86, stretch: 1, core: 1.25, floor: 1.35, lobes: 7, jag: 0.3, lip: 1.5, slabs: 8, rays: 3, rayLen: 1.4, debris: 7, cracks: 4 },
  { key: 'gash', size: 1, stretch: 1.5, core: 2, floor: 1.05, lobes: 10, jag: 0.28, lip: 1.1, slabs: 5, rays: 5, rayLen: 1.8, debris: 10, cracks: 2 },
];
export const craterLook = (c, id) => CRATER_LOOKS[Math.floor(hash(craterSeed(c, id), 3, 3) * CRATER_LOOKS.length)];
const craterSeed = (c, id) => (id * 7919 + Math.round(c.x * 100) * 31 + Math.round(c.y * 100) * 17) | 0;

const CH = 16, CS = CH * CH, CB = CS * 12 + 2 * CH * 4; // a chunk's bytes
const TONE = [0x15131a, 0x1e130d, 0x0b0d1a, 0x121016].map(abgr); // rubber, soot, oil, char (burnt road, in its own hue)
export const TONE_KEY = { skid: 0, brake: 0, scorch: 1, burn: 1, oil: 2, crater: 3 };
// marks: CRACK, DARK and GOUGE darken the pixel; SLAB lifts the road's own colour (a broken edge or a chunk of the
// road thrown up, catching the light); CHIP, SHEEN and PAINT lay a colour on it
const M = { CRACK: 1, LIT: 2, DARK: 3, CHIP: 4, GOUGE: 5, SHEEN: 6, PAINT: 7, SLAB: 8 };
const DARK = Float32Array.from({ length: 256 }, (_, k) => SCAR.darkMax * (1 - Math.exp(-k / SCAR.dirtK)));
const LIT_C = abgr(0x8e8996), CHIP_C = abgr(0xb4aeb6), SHEEN_C = abgr(0x6a6290);
const WALLS = new Set(WALL);
// The world's sun, as its own faces are shaded (voxel bake and raised-road walls): tops 1.14, faces looking
// toward +y 0.84, faces looking toward +x 0.62. That is 0.84 + 0.375 * (the face's normal . SUN) for a sun up and
// toward -x: up and to the left on the screen, the usual light for this view. So in a hole the wall nearest the
// sun (upper left) is in shadow and throws its shadow on the floor, the wall across from it (lower right) is lit,
// and the lip catches the light on its sunward side.
const SUN = [-0.6, 0, 0.8];
// The rim's shadow is found by walking from a pixel toward the sun one screen row at a time: each row is
// SHADOW_DX pixels across and lifts the sunbeam SHADOW_RISE units.
const SUN_PX = (SUN[0] - SUN[1]) * 28, SUN_PY = (SUN[0] + SUN[1]) * 14, SHADOW_DY = Math.sign(SUN_PY);
const SHADOW_DX = SUN_PX / Math.abs(SUN_PY), SHADOW_RISE = SUN[2] / Math.abs(SUN_PY) / SCAR.rise;
const SHADOW_ROWS = 6, SUN_H = Math.hypot(SUN[0], SUN[1]);

function layerOf(world) {
  if (world.scar) return world.scar;
  const cw = Math.ceil(world.W / CH), chh = Math.ceil(world.H / CH);
  return (world.scar = { cw, chunks: new Array(cw * chh).fill(null), live: [], drawn: 0, owner: null, walls: 0, cracks: 0, work: 0 });
}

// The chunk holding layer pixel (x, y), made (with the bake's colours) the first time anything touches it.
function chunk(L, world, x, y) {
  const ci = (y >> 4) * L.cw + (x >> 4);
  let c = L.chunks[ci];
  if (c) return c;
  const buf = new ArrayBuffer(CB);
  c = { base: new Uint32Array(buf, 0, CS), hot: new Uint32Array(buf, CS * 4, CS), dirt: new Uint8Array(buf, CS * 8, CS),
    tone: new Uint8Array(buf, CS * 9, CS), h: new Int8Array(buf, CS * 10, CS), mark: new Uint8Array(buf, CS * 11, CS),
    hi: new Int32Array(buf, CS * 12, 2 * CH), paint: null }; // hi: per row, where its hot rock sits in the world and which pixels are
  const x0 = (x >> 4) << 4, y0 = (y >> 4) << 4, n = Math.min(CH, world.W - x0);
  for (let r = 0; r < CH && y0 + r < world.H; r++) readRow(world, x0, y0 + r, n, c.base, c.hot, r * CH, c.hi, 2 * r);
  L.chunks[ci] = c; L.live.push(ci);
  return c;
}
const at = (x, y) => ((y & 15) << 4) | (x & 15);
const bits = v => { v -= (v >> 1) & 0x5555; v = (v & 0x3333) + ((v >> 2) & 0x3333); v = (v + (v >> 4)) & 0x0f0f; return (v + (v >> 8)) & 31; }; // set bits of 16
const inside = (world, x, y) => x >= 0 && y >= 0 && x < world.W && y < world.H;
// a pixel that may be marked: ground or road (never lava), and not the concrete face of a raised road
function markable(world, x, y) {
  const b = rockBase(world, x, y); // (0: lava)
  if (!b) return false;
  const c = world.scar?.chunks[(y >> 4) * world.scar.cw + (x >> 4)];
  return !WALLS.has(c ? c.base[at(x, y)] : b);
}

function hAt(L, x, y) {
  const c = L.chunks[(y >> 4) * L.cw + (x >> 4)];
  return c ? c.h[at(x, y)] : 0;
}

// One pixel's colour from the bake's colour and everything that has happened there. The slope shading (f) goes on
// after the dirt, so a scorched hole still reads as a hole.
function paint(v, f, dark, tone, mark, pc) {
  let r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
  if (mark === M.SLAB) dark *= 0.15; // a chunk turned up: its face was under the soot
  if (dark > 0) { const t = TONE[tone]; r += ((t & 255) - r) * dark; g += (((t >> 8) & 255) - g) * dark; b += (((t >> 16) & 255) - b) * dark; }
  if (f > 1) { const lift = (f - 1) * SCAR.light; r = r * f + lift; g = g * f + lift; b = b * f + lift; } // a lit slope catches the light even under soot
  else { r *= f; g *= f; b *= f; }
  let mc = 0, mk = 0;
  switch (mark) {
    case M.CRACK: r *= 0.26; g *= 0.26; b *= 0.28; break;
    case M.DARK: r *= 0.56; g *= 0.56; b *= 0.58; break;
    case M.GOUGE: r *= 0.22; g *= 0.22; b *= 0.24; break;
    case M.SLAB: r = r * 1.5 + 14; g = g * 1.5 + 14; b = b * 1.5 + 14; break;
    case M.LIT: mc = LIT_C; mk = 0.6; break;
    case M.CHIP: mc = CHIP_C; mk = 0.65; break;
    case M.SHEEN: mc = SHEEN_C; mk = 0.4; break;
    case M.PAINT: mc = pc; mk = 0.86; break;
    default: break;
  }
  if (mk) { r += ((mc & 255) - r) * mk; g += (((mc >> 8) & 255) - g) * mk; b += (((mc >> 16) & 255) - b) * mk; }
  r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
  return (0xff000000 | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}

// How lit a pixel of cratered ground at height h is, against flat road (1): its slope (from its neighbours, in
// tiles) turned to the world's sun, less where the floor is deep, and in the rim's shadow where the ground between
// it and the sun stands above the sunbeam.
function sunlight(L, x, y, h) {
  // (two pixels across and one down are the same distance on the ground, so the slope is read over those)
  const hx = (hAt(L, x + 2, y) - hAt(L, x - 2, y)) * 0.25 * SCAR.rise, hy = (hAt(L, x, y + 1) - hAt(L, x, y - 1)) * 0.5 * SCAR.rise;
  const nx = -(28 * hx + 14 * hy), ny = -(14 * hy - 28 * hx); // the surface's normal (nx, ny, 1), from its slope in tiles
  const dot = (nx * SUN[0] + ny * SUN[1] + SUN[2]) / Math.sqrt(nx * nx + ny * ny + 1) - SUN[2]; // against flat road
  // (a lit slope deep down gets less of the sky as well: brightest up by the rim, and a field of merged craters,
  // all deep floors, stays dark; the lip's sunward face is a thin catch of light, a little quieter than the wall)
  let f = 1 + dot * (dot > 0 ? SCAR.lit * (h < 0 ? Math.max(0.2, 1 + h / 55) : 0.6) : SCAR.shade);
  if (f < SCAR.shadowed) f = SCAR.shadowed;
  if (h < 0) {
    // in the rim's shadow the ground keeps only the sky's light (a wall already facing away loses nothing more);
    // the shadow is softer the further the rim that throws it
    if (f > SCAR.shadowed) for (let k = 1; k <= SHADOW_ROWS; k++) { // toward the sun: is a rim there above the beam?
      walked++;
      const hb = hAt(L, Math.round(x + k * SHADOW_DX), y + k * SHADOW_DY); // only a rim (ground near the road's level) casts one
      if (hb > -6 && hb > h + k * SHADOW_RISE) { const sh = SCAR.shadowed + 0.04 * (k - 1); if (f > sh) f = sh; break; }
    }
    f *= 1 - Math.min(SCAR.sinkMax, -h * SCAR.sink) / (1 + 2 * (nx * nx + ny * ny)); // and the deeper, the less sky (most on the floor)
  }
  return f > 2.1 ? 2.1 : f;
}

// Works the pixels in a box out again (after marks were written there). L.work counts what writing marks costs, in
// pixels visited (the boxes worked out, the crater's box, the steps of the shadow walks), the same on any machine.
let walked = 0;
function recompose(world, L, x0, y0, x1, y1) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(world.W - 1, Math.ceil(x1)); y1 = Math.min(world.H - 1, Math.ceil(y1));
  if (x1 >= x0 && y1 >= y0) L.work += (x1 - x0 + 1) * (y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = L.chunks[(y >> 4) * L.cw + (x >> 4)];
    if (!c) { x |= 15; continue; } // nothing here: on to the next chunk
    const j = at(x, y), h = c.h[j];
    let f = 1;
    if (h) f = sunlight(L, x, y, h); // only cratered ground is shaded by its slope (never the kerb's rail or a wall face beside it)
    const dark = DARK[c.dirt[j]], m = c.mark[j], pc = m === M.PAINT ? c.paint[j] : 0;
    setBase(world, x, y, paint(c.base[j], f, dark, c.tone[j], m, pc));
    if (c.hot[j]) { // (only hot rock has a hot colour) its place among the world's hot-rock pixels: the row's first, and those left of it
      const r = (y & 15) << 1, left = c.hi[r + 1] & ((1 << (x & 15)) - 1);
      if ((c.hi[r + 1] >> (x & 15)) & 1) setHot(world, c.hi[r] + bits(left), paint(c.hot[j], f, dark, c.tone[j], m, pc));
    }
  }
  L.work += walked; walked = 0;
}

// The box a stamp or a crater's floor touched (layer px), so only that is worked out again afterwards.
const box = { x0: 0, y0: 0, x1: -1, y1: -1 };
const openBox = () => { box.x0 = box.y0 = Infinity; box.x1 = box.y1 = -Infinity; };
const touch = (x, y) => { if (x < box.x0) box.x0 = x; if (x > box.x1) box.x1 = x; if (y < box.y0) box.y0 = y; if (y > box.y1) box.y1 = y; };
const closeBox = (world, L, grow) => { if (box.x1 >= box.x0) recompose(world, L, box.x0 - grow, box.y0 - grow, box.x1 + grow, box.y1 + grow); };

function deposit(c, j, amount, tone) {
  if (amount <= 0) return;
  c.dirt[j] = Math.min(255, c.dirt[j] + Math.round(amount));
  if (amount >= 6 || c.dirt[j] === Math.round(amount)) c.tone[j] = tone; // the strongest recent kind of dirt shows
}
function setMark(L, world, x, y, m, color = 0) {
  if (!inside(world, x, y) || !markable(world, x, y)) return false;
  const c = chunk(L, world, x, y), j = at(x, y);
  c.mark[j] = m;
  if (m === M.PAINT) (c.paint ??= new Uint32Array(CS))[j] = color;
  recompose(world, L, x, y, x, y); // a mark changes only its own pixel
  return true;
}

// Dirt in an ellipse at layer pixel (x, y), r wide and r/2 tall: skids and brake marks (rubber), scorches and burns
// (soot, with a ragged edge) and oil (with a sheen). Lava is never marked.
export function stamp(world, x, y, r, type, strength = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(r > 0)) return;
  const L = layerOf(world), ry = Math.max(1, r / 2), tone = TONE_KEY[type] ?? 0;
  x = Math.round(x); y = Math.round(y);
  const seed = (x * 7 + y * 13) | 0;
  openBox();
  for (let dy = -Math.ceil(ry); dy <= ry; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= world.H) continue;
    for (let dx = -Math.ceil(r); dx <= r; dx++) {
      const xx = x + dx;
      if (xx < 0 || xx >= world.W) continue;
      const d = Math.hypot(dx / r, dy / ry);
      if (d > 1) continue;
      const k = kindAt(world, xx, yy);
      if (k !== KIND.SOLID && k !== KIND.HOT) continue;
      let amount;
      if (type === 'scorch' || type === 'burn' || type === 'oil') {
        if (d > 0.62 && hash(xx, yy, seed) < (d - 0.62) * 2.2) continue; // ragged edge
        amount = SCAR[type] * strength * (1 - d * 0.65);
      } else amount = SCAR.skid * strength;
      const c = chunk(L, world, xx, yy), j = at(xx, yy);
      deposit(c, j, amount, tone);
      if (type === 'oil' && d > 0.25 && d < 0.6 && hash(xx, yy, seed + 1) < 0.22) c.mark[j] = M.SHEEN;
      touch(xx, yy);
    }
  }
  closeBox(world, L, 0);
}

// Math.atan2 to within 1e-5 of a radian, at a fraction of its cost (asked for every pixel of a crater)
function angle(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y), a = (ax < ay ? ax : ay) / ((ax < ay ? ay : ax) + 1e-12), s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = 1.57079637 - r;
  if (x < 0) r = 3.14159274 - r;
  return y < 0 ? -r : r;
}

// Is grid point (gx, gy) the road's surface at height z (not a pit, not past the kerb, not a deck above or below)?
// Asked for every pixel of a mark, so answers are kept per eighth of a tile in a little grid `reach` tiles around
// (cx, cy) (outside it the answer is no), and only the segments that can hold road that close are searched: the
// nearest of those is the nearest of all for any point on the road, so the answer is track.project's.
const RT = 8, roadMemo = new Int8Array(64 * 64);
function roadTest(track, z, cx, cy, reach) {
  const n = Math.min(64, Math.ceil(reach * 2 * RT) + 1), ox = cx - reach, oy = cy - reach, hw = track.halfWidth;
  roadMemo.fill(-1, 0, n * n);
  const near = [];
  track.segs.forEach((g, i) => {
    const t = Math.max(0, Math.min(1, ((cx - g.ax) * g.ux + (cy - g.ay) * g.uy) / g.len));
    if (Math.hypot(cx - g.ax - g.ux * g.len * t, cy - g.ay - g.uy * g.len * t) <= reach * 1.5 + hw) near.push(i);
  });
  return (gx, gy) => {
    const i = Math.round((gx - ox) * RT), k = Math.round((gy - oy) * RT);
    if (i < 0 || k < 0 || i >= n || k >= n) return false;
    let v = roadMemo[k * n + i];
    if (v < 0) {
      const x = ox + i / RT, y = oy + k / RT;
      let best = Infinity, bs = -1, bt = 0;
      for (const si of near) {
        const g = track.segs[si], t = Math.max(0, Math.min(1, ((x - g.ax) * g.ux + (y - g.ay) * g.uy) / g.len));
        const dx = x - g.ax - g.ux * g.len * t, dy = y - g.ay - g.uy * g.len * t, d = dx * dx + dy * dy;
        if (d < best) { best = d; bs = si; bt = t; }
      }
      const g = track.segs[bs];
      v = roadMemo[k * n + i] = bs >= 0 && best <= hw * hw && !track.inPit(bs, bt) && Math.abs(g.ah + (g.bh - g.ah) * bt - z) < 5 ? 1 : 0;
    }
    return v === 1;
  };
}

// A jagged line of cracks in grid space from (gx, gy) heading `dir`, `len` tiles long: two pixels wide for its
// first `wide` share (where it opened most), with the broken edge lifted on its upper side here and there and,
// sometimes, a branch. It stops at the road's edge and where it meets a hole (a crack does not run across a crater).
function crackLine(L, world, ok, toPx, gx, gy, dir, len, seed, branch = true, wide = 0) {
  let x = gx, y = gy, a = dir;
  for (let s = 0, k = 0; s < len; s += 0.028, k++) {
    a += (hash(k, seed, 3) - 0.5) * 0.5;
    x += Math.cos(a) * 0.028; y += Math.sin(a) * 0.028;
    if (!ok(x, y)) return;
    const [px, py] = toPx(x, y);
    if (k > 1 && hAt(L, px, py) < 0) return;
    setMark(L, world, px, py, M.CRACK);
    if (s < len * wide) setMark(L, world, px + 1, py, M.CRACK);
    if (s < len * 0.7 && hash(k, seed, 4) < 0.55 && !markAt(L, px, py + 1)) setMark(L, world, px, py + 1, M.SLAB); // its far lip, catching the light
    if (branch && s > len * 0.35 && hash(k, seed, 5) < 0.02) { crackLine(L, world, ok, toPx, x, y, a + (hash(k, seed, 6) < 0.5 ? 0.7 : -0.7), (len - s) * 0.6, seed + 17, false); branch = false; }
  }
}

// A smooth 0..1 mottle over layer pixels (a value noise on 6-pixel cells): soot laid unevenly, without salt and pepper.
function mottle(px, py, seed) {
  const fx = px / 6, fy = py / 6, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * tx;
  return top + (c + (d - c) * tx - top) * ty;
}

// A chunk of road thrown up at layer pixel (px, py): `w` pixels wide, lit, with its shadow under it. Never into a
// hole (it would not show) and never over another mark (a bombed corner does not pile up into gravel).
function chunkAt(L, world, px, py, w, tall) {
  for (let i = -1; i <= w; i++) {
    const x = px + i;
    if (!inside(world, x, py + 1) || hAt(L, x, py) < 0 || hAt(L, x, py + 1) < 0 || markAt(L, x, py) || markAt(L, x, py + 1)) return;
  }
  for (let i = 0; i < w; i++) {
    if (tall && i < w - 1) setMark(L, world, px + i, py - 1, M.SLAB);
    setMark(L, world, px + i, py, M.SLAB);
    setMark(L, world, px + i + 1, py + 1, M.DARK); // its shadow, down and away from the light
  }
  setMark(L, world, px, py + 1, M.DARK);
}
function markAt(L, x, y) {
  const c = L.chunks[(y >> 4) * L.cw + (x >> 4)];
  return c ? c.mark[at(x, y)] : 0;
}

// A crater (c: { x, y, z, r, d } from the race) as it looks from above, in the road's own material: a scorched
// bowl, darkest at the seat of the blast and shaded by its slope (the upper-left wall in shadow, the lower-right
// catching the light); a ragged edge whose lip is lifted in some stretches and crumbled into the hole in others,
// with slabs of the road turned up on it; soot thrown out in rays; chunks of road scattered round; a few cracks.
// Its recipe (CRATER_LOOKS) comes from its seed. Where it lands on older craters it merges into one broken patch:
// the deeper floor wins, the blast clears the old floor of its loose bits and soot rays, and nothing it throws
// lands in a hole or on another mark. Only road at the crater's own height is touched.
export function writeCrater(world, track, c, id) {
  const L = layerOf(world), d = c.d, seed = craterSeed(c, id), look = CRATER_LOOKS[Math.floor(hash(seed, 3, 3) * CRATER_LOOKS.length)];
  const R = c.r * look.size * (1 + 0.12 * Math.max(0, d - 1)), dk = Math.min(1.25, 0.7 + 0.3 * d); // a re-hit crater is blown wider and darker
  const [cx, cy] = world.toLayer(c.x, c.y, c.z);
  const ok = roadTest(track, c.z, c.x, c.y, Math.min(3.9, R * 3.4)), toPx = (gx, gy) => [Math.round(cx + (gx - c.x - (gy - c.y)) * 28), Math.round(cy + (gx - c.x + gy - c.y) * 14)];
  const nl = look.lobes, jag = new Float64Array(nl + 1), lip = new Float64Array(nl + 1);
  for (let k = 0; k <= nl; k++) {
    jag[k] = 1 + (hash(k % nl, seed, 1) - 0.5) * 2 * look.jag;
    const h = hash(k % nl, seed, 12); lip[k] = h < 0.25 ? 0 : 0.5 + h; // stretches of the lip broke away into the hole
  }
  const th = hash(seed, 4, 4) * Math.PI, ct = Math.cos(th), st = Math.sin(th), sq = Math.sqrt(look.stretch); // the gash's long axis
  const ox = (hash(seed, 5, 5) - 0.5) * 0.24 * R, oy = (hash(seed, 6, 6) - 0.5) * 0.24 * R; // the seat of the blast, a little off centre
  const reach = R * 1.45 * sq;
  openBox();
  const x0 = Math.floor(cx - reach * 40), x1 = Math.ceil(cx + reach * 40), y0 = Math.floor(cy - reach * 20), y1 = Math.ceil(cy + reach * 20);
  L.work += (x1 - x0 + 1) * (y1 - y0 + 1);
  for (let py = Math.max(0, y0); py <= Math.min(world.H - 1, y1); py++) for (let px = Math.max(0, x0); px <= Math.min(world.W - 1, x1); px++) {
    const a = (px - cx) / 28, b = (py - cy) / 14, gx = (a + b) / 2, gy = (b - a) / 2;
    const ua = (gx * ct + gy * st) / sq, va = (gy * ct - gx * st) * sq, q0 = Math.sqrt(ua * ua + va * va) / R;
    if (q0 > 1.45 || !markable(world, px, py) || !ok(c.x + gx, c.y + gy)) continue;
    const u = ((angle(va, ua) / (2 * Math.PI) + 1) % 1) * nl, k = Math.floor(u), t = u - k;
    const q = q0 / ((jag[k] + (jag[k + 1] - jag[k]) * t) * (q0 < 0.6 ? 1 : 0.89 + 0.22 * mottle(px * 2, py * 2, seed + 6))), lp = lip[k] + (lip[k + 1] - lip[k]) * t;
    const ch = chunk(L, world, px, py), j = at(px, py), mo = mottle(px, py, seed);
    const qs = Math.sqrt((gx - ox) * (gx - ox) + (gy - oy) * (gy - oy)) / R; // from the seat of the blast
    // a floor and its walls: the wall across from the sun long and open (a broad lit slope), the sunward wall short
    // and steep (a narrow one in shadow); a little lumpy on the floor
    const g = Math.sqrt(gx * gx + gy * gy) + 1e-6, back = -(gx + gy) / (1.4142 * g), sunward = (gx * SUN[0] + gy * SUN[1]) / (SUN_H * g);
    let dh = 0, wall = 1;
    if (q < 0.92) {
      const lo = Math.max(0, 0.1 * look.core + 0.25 * sunward);
      const t = Math.max(0, (q - lo) / (0.92 - lo));
      wall = t >= 1 ? 1 : t * (0.6 + 0.4 * t); // a little steeper at the rim, as a bowl is (a mound is steepest at its foot)
      if (wall < 1) dh -= (1 - wall) * (SCAR.bowl * d * look.floor + (mottle(px * 2, py * 2, seed + 5) - 0.5) * 3 * d);
    }
    // the lip stands highest on the sunward side, where its outer face catches the light
    const lps = Math.max(lp, 0.9 * sunward); // (it stands on the sunward side even where it broke elsewhere)
    if (q > 0.84 && q < 1.16 && lps > 0) dh += SCAR.rim * d * look.lip * lps * 0.8 * (1 - ((q - 1) / 0.16) ** 2);
    // merging: a hole takes the deeper of the two floors (a little deeper where they overlap); a lip never rises
    // inside a hole that is already there, so craters on craters become one broken patch, not stacked rings
    const cur = ch.h[j];
    if (dh < 0) ch.h[j] = Math.max(-127, Math.min(cur, Math.round(dh)) - (cur < 0 ? Math.round(2 * d) : 0));
    else if (dh > 0 && cur >= 0) ch.h[j] = Math.min(127, Math.max(cur, Math.round(dh)));
    if (q < 0.86) ch.mark[j] = 0; // the blast clears the floor of whatever lay there
    // where this blast broke the road open (its hole and its lip, on ground no older hole had dug), the soot on
    // that surface (the blast's own scorch, written a moment before) went with it. In an older hole the dirt
    // stays, so a bombed corner keeps building up.
    if (q < 1.1 && ch.dirt[j] && cur >= 0) ch.dirt[j] = q < 0.92 ? 0 : Math.round(ch.dirt[j] * 0.15);
    // its own soot: heaviest at the seat, none up the fresh walls or on the lip (so the rim is a crisp edge), and
    // thrown out past the lip
    const soot = q < 0.86 ? (1.05 - 0.45 * Math.min(1, qs)) * (1 - wall) : q < 1.14 ? 0.12 : 0.6 * (1.45 - q) / 0.31;
    deposit(ch, j, SCAR.crater * dk * soot * (0.6 + 0.8 * mo), TONE_KEY.crater);
    if (q < 0.7 && hash(px >> 1, py >> 1, seed + 2) < 0.045) ch.mark[j] = M.DARK;        // loose stones on the floor
    touch(px, py);
  }
  closeBox(world, L, 2); // (two more pixels round: the slope shading looks at neighbours)
  // soot thrown out in rays (dirt only: it builds into the scorch, never into speckle); sparse, so each pixel is
  // worked out on its own rather than the box round them all
  const nr = Math.round(look.rays * (0.7 + 0.3 * d));
  for (let k = 0; k < nr; k++) {
    const dir = ((k + hash(k, seed, 13) * 0.8) / nr) * 2 * Math.PI, len = R * (1.1 + (look.rayLen - 1.1) * (0.5 + 0.5 * hash(k, seed, 14)));
    for (let s = R * 0.9; s < len; s += 0.03) {
      const f = 1 - (s - R * 0.9) / (len - R * 0.9), gx = c.x + Math.cos(dir) * s, gy = c.y + Math.sin(dir) * s;
      if (!ok(gx, gy)) break;
      const [px, py] = toPx(gx, gy);
      for (let w = -1; w <= 1; w++) {
        const x = px + w;
        if (!inside(world, x, py) || !markable(world, x, py) || (w && hash(x, py, seed + 4) > f)) continue;
        deposit(chunk(L, world, x, py), at(x, py), 30 * dk * f, TONE_KEY.crater); recompose(world, L, x, py, x, py);
      }
    }
  }
  // slabs of road turned up on the standing stretches of the lip
  const ns = Math.round(look.slabs * (0.7 + 0.3 * d));
  for (let k = 0, tries = 0; k < ns && tries < ns * 3; tries++) {
    const s = hash(tries, seed, 15) * nl, kk = Math.floor(s);
    if (lip[kk] === 0) continue;
    k++;
    const ang = (s / nl) * 2 * Math.PI, rr = R * jag[kk] * (0.98 + hash(tries, seed, 16) * 0.12);
    const ua = Math.cos(ang) * rr * sq, va = Math.sin(ang) * rr / sq;
    const [px, py] = toPx(c.x + ua * ct - va * st, c.y + ua * st + va * ct);
    chunkAt(L, world, px, py, 2 + (hash(tries, seed, 17) < 0.5 ? 1 : 0), hash(tries, seed, 18) < (look.lip > 1.2 ? 0.7 : 0.35));
  }
  // chunks of road thrown about (a gash throws them out of its ends)
  const nd = Math.round(look.debris * (0.7 + 0.3 * d));
  for (let k = 0; k < nd; k++) {
    const dir = look.stretch > 1 ? th + (hash(k, seed, 9) < 0.5 ? 0 : Math.PI) + (hash(k, seed, 19) - 0.5) * 1.4 : hash(k, seed, 9) * 2 * Math.PI;
    const dist = R * (1.15 + hash(k, seed, 10) ** 1.5 * 1.15) * (look.stretch > 1 ? sq : 1);
    const gx = c.x + Math.cos(dir) * dist, gy = c.y + Math.sin(dir) * dist;
    if (!ok(gx, gy)) continue;
    const [px, py] = toPx(gx, gy);
    chunkAt(L, world, px, py, hash(k, seed, 11) < 0.6 ? 2 : 3, hash(k, seed, 20) < 0.45);
  }
  const n = look.cracks + (d > 1.4 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const dir = ((k + hash(k, seed, 7) * 0.6) / n) * 2 * Math.PI;
    crackLine(L, world, ok, toPx, c.x + Math.cos(dir) * R * 1.02, c.y + Math.sin(dir) * R * 1.02, dir, R * (0.45 + hash(k, seed, 8) * 0.6) * Math.sqrt(d), seed + k * 101, true, 0.3);
  }
}

// Saw gouges and hard wall hits (st: { type: 'gouge' | 'chip', x, y, z, strength, color }) at the nearest wall:
// a gouge is a deep scratch along the kerb with bright nicks in the rail; a hit leaves dents and chips in the
// rail and a streak of the car's paint along the kerb.
export function writeWallMark(world, track, st) {
  const L = layerOf(world);
  if (L.walls >= SCAR.walls || !Number.isFinite(st.x) || !Number.isFinite(st.y)) return;
  const p = track.project(st.x, st.y);
  if (!(p.dist > 1e-6) || track.inPit(p.seg, p.t)) return;
  L.walls++;
  const g = track.segs[p.seg], hw = track.halfWidth, nx = (st.x - p.px) / p.dist, ny = (st.y - p.py) / p.dist;
  const seed = (Math.round(st.x * 50) * 131 + Math.round(st.y * 50) * 37) | 0, k = Math.max(0.3, Math.min(1, (st.strength ?? 1)));
  openBox();
  const put = (s, dOff, m, color) => {
    const gx = p.px + g.ux * s + nx * dOff, gy = p.py + g.uy * s + ny * dOff;
    const [lx, ly] = world.toLayer(gx, gy, p.h);
    setMark(L, world, Math.round(lx), Math.round(ly), m, color);
  };
  if (st.type === 'gouge') { // a trench two or three pixels deep with its torn bright edge, tapering at both ends
    const len = 0.75 + hash(seed, 1, 1) * 0.45;
    let wob = 0;
    for (let s = -len / 2, n = 0; s < len / 2; s += 0.012, n++) {
      wob += (hash(n, seed, 2) - 0.5) * 0.012;
      const fade = 1 - Math.abs(s) / (len / 2);
      put(s, hw - 0.17 + wob, M.GOUGE);                                 // across the kerb's face
      if (fade > 0.2) put(s, hw - 0.145 + wob, M.GOUGE);
      if (fade > 0.45 && hash(n, seed, 3) < 0.6) put(s, hw - 0.195 + wob, M.GOUGE);
      if (hash(n, seed, 4) < 0.45 * fade + 0.1) put(s, hw - 0.225 + wob, M.CHIP); // the bright edge it tore up
      if (hash(n, seed, 5) < 0.35) put(s, hw + 0.06, M.GOUGE);          // nicks in the rail
      if (hash(n, seed, 8) < 0.2) put(s, hw - 0.27 + wob, M.DARK);      // a fainter second tooth
    }
  } else { // the car's paint smeared along the kerb and onto the rail it hit, a dark scuff along its edge
    const len = 0.45 + 0.85 * k, color = abgr(parseInt(String(st.color ?? '#c0c0c0').slice(1), 16) || 0xc0c0c0);
    for (let s = -len / 2, n = 0; s < len / 2; s += 0.012, n++) {
      const fade = 1 - Math.abs(s) / (len / 2);
      for (let dOff = hw - 0.22; dOff < hw + 0.1; dOff += 0.022) if (hash(n, Math.round(dOff * 90), seed) < 0.3 + 0.65 * fade) put(s, dOff, M.PAINT, color);
      if (hash(n, seed, 9) < 0.25 + 0.6 * fade) put(s, hw - 0.245, M.GOUGE); // the scuff where the body ground along
      if (hash(n, seed, 6) < 0.3 * k) put(s, hw + 0.13, M.GOUGE);       // dents in the rail
      if (hash(n, seed, 7) < 0.12 * k) put(s, hw + 0.2, M.DARK);
    }
  }
  closeBox(world, L, 0);
}

// Where a car came down hard (st: { x, y, z, strength }): cracks running out from a small broken patch.
export function writeCracks(world, track, st) {
  const L = layerOf(world);
  if (L.cracks >= SCAR.cracks || !Number.isFinite(st.x) || !Number.isFinite(st.y)) return;
  const p = track.project(st.x, st.y);
  if (p.dist > track.halfWidth || track.inPit(p.seg, p.t)) return;
  L.cracks++;
  const z = p.h, ok = roadTest(track, z, st.x, st.y, 1.6), k = Math.max(0.4, Math.min(1.2, st.strength ?? 1));
  const seed = (Math.round(st.x * 50) * 211 + Math.round(st.y * 50) * 53) | 0;
  const [cx, cy] = world.toLayer(st.x, st.y, z);
  const toPx = (gx, gy) => [Math.round(cx + (gx - st.x - (gy - st.y)) * 28), Math.round(cy + (gx - st.x + gy - st.y) * 14)];
  const n = 3 + Math.floor(hash(seed, 1, 1) * 3);
  openBox();
  // a shallow dent where the wheels hit, scuffed dark with rubber and shaded a little by its slope
  const R = 0.26 * k, rx = Math.ceil(R * 40), ry = Math.ceil(R * 20);
  for (let py = Math.round(cy) - ry; py <= Math.round(cy) + ry; py++) for (let px = Math.round(cx) - rx; px <= Math.round(cx) + rx; px++) {
    const a = (px - cx) / 28, b = (py - cy) / 14, gx = (a + b) / 2, gy = (b - a) / 2, q = Math.hypot(gx, gy) / R;
    if (q >= 1 || !inside(world, px, py) || !markable(world, px, py) || !ok(st.x + gx, st.y + gy)) continue;
    const ch = chunk(L, world, px, py), j = at(px, py);
    if (ch.h[j] >= 0) ch.h[j] = Math.min(ch.h[j], Math.round(-6 * k * (1 - q * q)));
    deposit(ch, j, 90 * (1 - q * q), TONE_KEY.skid);
    touch(px, py);
  }
  closeBox(world, L, 2);
  for (let i = 0; i < n; i++) {
    const dir = ((i + hash(i, seed, 2) * 0.7) / n) * 2 * Math.PI;
    crackLine(L, world, ok, toPx, st.x + Math.cos(dir) * R * 1.05, st.y + Math.sin(dir) * R * 1.05, dir, (0.5 + hash(i, seed, 3) * 0.6) * k, seed + i * 31, true, 0.45);
  }
  for (let i = 0; i < 12 * k; i++) { // the spall where it hit
    const a = hash(i, seed, 4) * 2 * Math.PI, r = hash(i, seed, 5) * 0.18;
    const [px, py] = toPx(st.x + Math.cos(a) * r, st.y + Math.sin(a) * r);
    setMark(L, world, px, py, hash(i, seed, 6) < 0.6 ? M.CRACK : M.SLAB);
  }
}

// The effects' stamps for this frame (grid positions), into the world. Called once a frame before compositing.
export function drawStamps(world, track, stamps) {
  for (const st of stamps) {
    if (st.type === 'gouge' || st.type === 'chip') writeWallMark(world, track, st);
    else if (st.type === 'crack') writeCracks(world, track, st);
    else { const [x, y] = world.toLayer(st.x, st.y, st.z ?? 0); stamp(world, x, y, st.r, st.type, st.strength); }
  }
}

// The race's craters not yet in this world, a couple a frame. A world drawn for another race (the series
// flyover reuses the last track's world) is left as it is until resetStamps clears it for a new race.
export function drawCraters(world, race) {
  const list = race.scars?.craters;
  if (!list) return;
  const L = layerOf(world);
  if (L.owner !== list) { if (L.owner && L.drawn) return; L.owner = list; L.drawn = 0; }
  for (let n = 0; n < SCAR.craterPerFrame && L.drawn < list.length; n++, L.drawn++) writeCrater(world, race.track, list[L.drawn], L.drawn);
}

// Puts every touched pixel back the way the bake left it, for the next race.
export function resetStamps(world) {
  const L = world.scar;
  if (!L) return;
  for (const ci of L.live) {
    const c = L.chunks[ci], x0 = (ci % L.cw) * CH, y0 = Math.floor(ci / L.cw) * CH;
    const n = Math.min(CH, world.W - x0);
    for (let r = 0; r < CH && y0 + r < world.H; r++) writeRow(world, x0, y0 + r, n, c.base, c.hot, r * CH, c.hi[2 * r], c.hi[2 * r + 1]);
    L.chunks[ci] = null;
  }
  Object.assign(L, { live: [], drawn: 0, owner: null, walls: 0, cracks: 0, work: 0 });
}

// Writes one of every mark and wipes them again, while a race is loading: the first crater of a session would
// otherwise pay for the browser compiling these functions, in the middle of a race.
export function warmScars(world, track) {
  const p = track.pointAt(1), n = { x: -Math.sin(p.dir), y: Math.cos(p.dir) }, hw = track.halfWidth;
  resetStamps(world);
  for (let k = 0; k < 3; k++) writeCrater(world, track, { x: p.x, y: p.y, z: p.h, r: 0.55, d: 1 }, k);
  drawStamps(world, track, [
    { type: 'skid', ...p, z: p.h, r: 3, strength: 1 }, { type: 'scorch', ...p, z: p.h, r: 30, strength: 1 },
    { type: 'gouge', x: p.x + n.x * (hw - 0.15), y: p.y + n.y * (hw - 0.15), z: p.h }, { type: 'crack', ...p, z: p.h, strength: 1 },
  ]);
  resetStamps(world);
}

// What the scar layer holds now, in bytes (chunks, their paint where there is any, and the chunk table).
export function scarBytes(world) {
  const L = world.scar;
  if (!L) return 0;
  let paints = 0;
  for (const ci of L.live) if (L.chunks[ci].paint) paints++;
  return L.live.length * CB + paints * CS * 4 + L.chunks.length * 8;
}
