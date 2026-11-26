import { KIND, WALL } from './bakeWorld.js';
import { hash } from '../../core/iso.js';
import { abgr } from '../voxel/color.js';

// Track damage you can see, written into the world's pixels once, when it happens (pure: no DOM). The per-frame
// composite copies those pixels like any others, so a scarred track costs nothing more to draw.
//   craters   from the race's crater list (src/combat/scars.js), so host, guest and replay draw the same holes
//   stamps    from the effects (fx.stamps): skids and brake marks, scorches, burns, oil, saw gouges and paint
//             scrapes on the walls, cracks where a car landed hard
// Every touched pixel lives in a 16x16 chunk made on first touch, holding the bake's colours (so resetStamps puts
// the track back for the next race) and what has happened there: dirt (rubber, soot, oil, which builds up and
// never reaches black), height (crater floors and rims, shaded by their slope), and a mark (a crack, rubble, a
// chip, a gouge, a sheen, paint). A pixel's colour is always worked out again from the bake's colour and those,
// so marks build on each other in any order (two craters merge into one rough patch rather than two circles).
export const SCAR = {
  darkMax: 0.7,       // dirt never takes a pixel below 30% of its brightness
  dirtK: 40,          // dirt for 63% of darkMax: one slide marks the road lightly, a braking zone darkens over the laps
  skid: 7,            // dirt per skid stamp at strength 1 (a pass lays one or two on a pixel)
  scorch: 90, burn: 60, oil: 85, crater: 46, // dirt at the heart of each
  bowl: 30, rim: 10,  // height of a depth-1 crater's floor (down) and rim (up), in shading units
  shade: 0.04,        // brightness per unit of slope: lit where the ground faces the upper left, as the walls are
  sink: 0.005,        // darkening per unit of depth below the road
  bare: 0.03,         // how much of the grit under the asphalt shows per unit of depth (up to 55%)
  craterPerFrame: 1,  // craters written in one frame at most (a guest who joins late gets a backlog)
  walls: 96, cracks: 48, // gouges and paint scrapes, and landing cracks, a race keeps (the oldest stay; new ones stop)
};

const CH = 16, CS = CH * CH;
const TONE = [0x15131a, 0x1e130d, 0x0b0d1a].map(abgr); // rubber, soot, oil
export const TONE_KEY = { skid: 0, brake: 0, scorch: 1, burn: 1, crater: 1, oil: 2 };
const M = { CRACK: 1, LIT: 2, DARK: 3, CHIP: 4, GOUGE: 5, SHEEN: 6, PAINT: 7 };
const DARK = Float32Array.from({ length: 256 }, (_, k) => SCAR.darkMax * (1 - Math.exp(-k / SCAR.dirtK)));
const LIT_C = abgr(0x8e8996), CHIP_C = abgr(0xb4aeb6), SHEEN_C = abgr(0x6a6290);
const FLOOR_C = abgr(0x5c5057); // what a blast lays bare under the asphalt: lighter, warmer grit
const WALLS = new Set(WALL);

function layerOf(world) {
  if (world.scar) return world.scar;
  const cw = Math.ceil(world.W / CH), chh = Math.ceil(world.H / CH);
  return (world.scar = { cw, chunks: new Array(cw * chh).fill(null), live: [], drawn: 0, owner: null, walls: 0, cracks: 0 });
}

// The chunk holding layer pixel (x, y), made (with the bake's colours) the first time anything touches it.
function chunk(L, world, x, y) {
  const ci = (y >> 4) * L.cw + (x >> 4);
  let c = L.chunks[ci];
  if (c) return c;
  const buf = new ArrayBuffer(CS * 12);
  c = { base: new Uint32Array(buf, 0, CS), hot: new Uint32Array(buf, CS * 4, CS), dirt: new Uint8Array(buf, CS * 8, CS),
    tone: new Uint8Array(buf, CS * 9, CS), h: new Int8Array(buf, CS * 10, CS), mark: new Uint8Array(buf, CS * 11, CS), paint: null };
  const x0 = (x >> 4) << 4, y0 = (y >> 4) << 4, W = world.W;
  for (let r = 0; r < CH && y0 + r < world.H; r++) {
    const n = Math.min(CH, W - x0), i = (y0 + r) * W + x0;
    c.base.set(world.base.subarray(i, i + n), r * CH);
    c.hot.set(world.hot.subarray(i, i + n), r * CH);
  }
  L.chunks[ci] = c; L.live.push(ci);
  return c;
}
const at = (x, y) => ((y & 15) << 4) | (x & 15);
const inside = (world, x, y) => x >= 0 && y >= 0 && x < world.W && y < world.H;
// a pixel that may be marked: ground or road (never lava), and not the concrete face of a raised road
function markable(world, x, y) {
  const i = y * world.W + x, k = world.kind[i];
  if (k !== KIND.SOLID && k !== KIND.HOT) return false;
  const c = world.scar?.chunks[(y >> 4) * world.scar.cw + (x >> 4)];
  return !WALLS.has(c ? c.base[at(x, y)] : world.base[i]);
}

function hAt(L, x, y) {
  const c = L.chunks[(y >> 4) * L.cw + (x >> 4)];
  return c ? c.h[at(x, y)] : 0;
}

// One pixel's colour from the bake's colour and everything that has happened there.
function paint(v, f, dark, tone, mark, pc, bare) {
  let r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
  if (bare) { r += ((FLOOR_C & 255) - r) * bare; g += (((FLOOR_C >> 8) & 255) - g) * bare; b += (((FLOOR_C >> 16) & 255) - b) * bare; }
  r *= f; g *= f; b *= f;
  if (dark > 0) { const t = TONE[tone]; r += ((t & 255) - r) * dark; g += (((t >> 8) & 255) - g) * dark; b += (((t >> 16) & 255) - b) * dark; }
  let mc = 0, mk = 0;
  switch (mark) {
    case M.CRACK: r *= 0.36; g *= 0.36; b *= 0.38; break;
    case M.DARK: r *= 0.56; g *= 0.56; b *= 0.58; break;
    case M.GOUGE: r *= 0.3; g *= 0.3; b *= 0.32; break;
    case M.LIT: mc = LIT_C; mk = 0.6; break;
    case M.CHIP: mc = CHIP_C; mk = 0.65; break;
    case M.SHEEN: mc = SHEEN_C; mk = 0.4; break;
    case M.PAINT: mc = pc; mk = 0.78; break;
    default: break;
  }
  if (mk) { r += ((mc & 255) - r) * mk; g += (((mc >> 8) & 255) - g) * mk; b += (((mc >> 16) & 255) - b) * mk; }
  r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
  return (0xff000000 | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}

// Works the pixels in a box out again (after marks were written there).
function recompose(world, L, x0, y0, x1, y1) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(world.W - 1, Math.ceil(x1)); y1 = Math.min(world.H - 1, Math.ceil(y1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = L.chunks[(y >> 4) * L.cw + (x >> 4)];
    if (!c) { x |= 15; continue; } // nothing here: on to the next chunk
    const j = at(x, y), h = c.h[j];
    let f = 1;
    if (h) { // only cratered ground is shaded by its slope (never the kerb's rail or a wall face beside it)
      const s = hAt(L, x + 1, y) - hAt(L, x - 1, y) + 2 * (hAt(L, x, y + 1) - hAt(L, x, y - 1));
      f *= 1 + Math.max(-0.5, Math.min(0.42, s * SCAR.shade));
      if (h < 0) f *= 1 - Math.min(0.3, -h * SCAR.sink);
    }
    // in a hole the soot is mostly blown out and the grit under the asphalt shows, so the shading reads
    const bare = h < 0 ? Math.min(0.55, -h * SCAR.bare) : 0, dark = DARK[h < 0 ? c.dirt[j] >> 2 : c.dirt[j]];
    const m = c.mark[j], pc = m === M.PAINT ? c.paint[j] : 0, i = y * world.W + x;
    world.base[i] = paint(c.base[j], f, dark, c.tone[j], m, pc, bare);
    if (c.hot[j]) world.hot[i] = paint(c.hot[j], f, dark, c.tone[j], m, pc, bare);
  }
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
      const k = world.kind[yy * world.W + xx];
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

// A jagged line of cracks in grid space from (gx, gy) heading `dir`, `len` tiles long, with a lit chipped edge
// above it here and there and, sometimes, a branch.
function crackLine(L, world, ok, toPx, gx, gy, dir, len, seed, branch = true) {
  let x = gx, y = gy, a = dir;
  for (let s = 0, k = 0; s < len; s += 0.028, k++) {
    a += (hash(k, seed, 3) - 0.5) * 0.5;
    x += Math.cos(a) * 0.028; y += Math.sin(a) * 0.028;
    if (!ok(x, y)) return;
    const [px, py] = toPx(x, y);
    setMark(L, world, px, py, M.CRACK);
    if (s < len * 0.6 && hash(k, seed, 4) < 0.35) setMark(L, world, px, py - 1, M.LIT);
    if (branch && s > len * 0.35 && hash(k, seed, 5) < 0.02) { crackLine(L, world, ok, toPx, x, y, a + (hash(k, seed, 6) < 0.5 ? 0.7 : -0.7), (len - s) * 0.6, seed + 17, false); branch = false; }
  }
}

// A crater (c: { x, y, z, r, d } from the race) as it looks from above: a sunken, broken floor shaded darker on the
// upper-left wall and lit on the lower-right, a raised rim chipped light, cracks running out, rubble thrown about
// and soot. Only road at the crater's own height is touched. Everything comes from the crater and its id.
export function writeCrater(world, track, c, id) {
  const L = layerOf(world), d = c.d, R = c.r, seed = (id * 7919 + Math.round(c.x * 100) * 31 + Math.round(c.y * 100) * 17) | 0;
  const [cx, cy] = world.toLayer(c.x, c.y, c.z);
  const ok = roadTest(track, c.z, c.x, c.y, Math.min(3.9, R * 3.2)), toPx = (gx, gy) => [Math.round(cx + (gx - c.x - (gy - c.y)) * 28), Math.round(cy + (gx - c.x + gy - c.y) * 14)];
  const jag = Float64Array.from({ length: 9 }, (_, k) => 1 + (hash(k % 8, seed, 1) - 0.5) * 0.36);
  const chips = Float64Array.from({ length: 8 }, (_, k) => hash(k, seed, 12)); // which stretches of the rim broke up
  const reach = R * 1.5;
  openBox();
  const x0 = Math.floor(cx - reach * 40), x1 = Math.ceil(cx + reach * 40), y0 = Math.floor(cy - reach * 20), y1 = Math.ceil(cy + reach * 20);
  for (let py = Math.max(0, y0); py <= Math.min(world.H - 1, y1); py++) for (let px = Math.max(0, x0); px <= Math.min(world.W - 1, x1); px++) {
    const a = (px - cx) / 28, b = (py - cy) / 14, gx = (a + b) / 2, gy = (b - a) / 2, q0 = Math.hypot(gx, gy) / R;
    if (q0 > 1.5 || !markable(world, px, py) || !ok(c.x + gx, c.y + gy)) continue;
    const u = ((Math.atan2(gy, gx) / (2 * Math.PI) + 1) % 1) * 8, k = Math.floor(u), q = q0 / (jag[k] + (jag[k + 1] - jag[k]) * (u - k));
    const ch = chunk(L, world, px, py), j = at(px, py), r = hash(px, py, seed);
    let dh = 0;
    if (q < 0.9) dh -= SCAR.bowl * d * (1 - (q / 0.9) ** 2);
    if (q > 0.68 && q < 1.22) dh += SCAR.rim * d * (1 - ((q - 0.95) / 0.27) ** 2);
    // merging: a hole takes the deeper of the two floors (a little deeper where they overlap); a rim never rises
    // inside a hole that is already there, so two craters become one rough patch
    const cur = ch.h[j];
    if (dh < 0) ch.h[j] = Math.max(-127, Math.min(cur, Math.round(dh)) - (cur < 0 ? Math.round(3 * d) : 0));
    else if (dh > 0 && cur >= 0) ch.h[j] = Math.min(127, Math.max(cur, Math.round(dh)));
    if (q < 1.45) deposit(ch, j, SCAR.crater * Math.min(1, d) * (1 - q / 1.5) * (0.7 + 0.6 * r), TONE_KEY.crater);
    if (q < 0.62) { if (r < 0.14) ch.mark[j] = M.DARK; else if (r > 0.93) ch.mark[j] = M.LIT; }   // the broken floor
    else if (q > 0.86 && q < 1.1 && r > 0.4 && chips[k] > 0.45) ch.mark[j] = M.CHIP;              // the rim, broken in places
    touch(px, py);
  }
  const n = 3 + Math.floor(hash(seed, 2, 2) * 3);
  for (let k = 0; k < n; k++) {
    const dir = ((k + hash(k, seed, 7) * 0.6) / n) * 2 * Math.PI;
    crackLine(L, world, ok, toPx, c.x + Math.cos(dir) * R * 0.8, c.y + Math.sin(dir) * R * 0.8, dir, R * (0.4 + hash(k, seed, 8) * 0.6) * Math.sqrt(d), seed + k * 101);
  }
  const bits = Math.round(7 + 4 * d);
  for (let k = 0; k < bits; k++) { // rubble: a lit chunk with its shadow under it
    const dir = hash(k, seed, 9) * 2 * Math.PI, dist = R * (1.05 + hash(k, seed, 10) * 0.75);
    const gx = c.x + Math.cos(dir) * dist, gy = c.y + Math.sin(dir) * dist;
    if (!ok(gx, gy)) continue;
    const [px, py] = toPx(gx, gy), wide = hash(k, seed, 11) < 0.5 ? 2 : 1;
    for (let w = 0; w < wide; w++) { setMark(L, world, px + w, py, M.LIT); setMark(L, world, px + w, py + 1, M.DARK); }
  }
  closeBox(world, L, 1); // (one more pixel round: the slope shading looks at neighbours)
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
  if (st.type === 'gouge') {
    const len = 0.45 + hash(seed, 1, 1) * 0.4;
    let wob = 0;
    for (let s = -len / 2, n = 0; s < len / 2; s += 0.012, n++) {
      wob += (hash(n, seed, 2) - 0.5) * 0.012;
      put(s, hw - 0.17 + wob, M.GOUGE);                                 // across the kerb's face
      if (hash(n, seed, 3) < 0.5) put(s, hw - 0.15 + wob, M.GOUGE);
      if (hash(n, seed, 4) < 0.3) put(s, hw - 0.2 + wob, M.CHIP);       // the bright edge it tore up
      if (hash(n, seed, 5) < 0.25) put(s, hw + 0.06, M.GOUGE);          // nicks in the rail
      if (hash(n, seed, 8) < 0.12) put(s, hw - 0.26 + wob, M.DARK);     // a fainter second tooth
    }
  } else {
    const len = 0.4 + 0.8 * k, color = abgr(parseInt(String(st.color ?? '#c0c0c0').slice(1), 16) || 0xc0c0c0);
    for (let s = -len / 2, n = 0; s < len / 2; s += 0.012, n++) {
      const fade = 1 - Math.abs(s) / (len / 2);
      for (let dOff = hw - 0.22; dOff < hw - 0.02; dOff += 0.022) if (hash(n, Math.round(dOff * 90), seed) < 0.25 + 0.6 * fade) put(s, dOff, M.PAINT, color);
      if (hash(n, seed, 6) < 0.3 * k) put(s, hw + 0.06, M.GOUGE);       // dents in the rail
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
  for (let i = 0; i < n; i++) {
    const dir = ((i + hash(i, seed, 2) * 0.7) / n) * 2 * Math.PI;
    crackLine(L, world, ok, toPx, st.x, st.y, dir, (0.45 + hash(i, seed, 3) * 0.6) * k, seed + i * 31);
  }
  for (let i = 0; i < 10 * k; i++) { // the spall where it hit
    const a = hash(i, seed, 4) * 2 * Math.PI, r = hash(i, seed, 5) * 0.16;
    const [px, py] = toPx(st.x + Math.cos(a) * r, st.y + Math.sin(a) * r);
    setMark(L, world, px, py, hash(i, seed, 6) < 0.5 ? M.DARK : M.LIT);
  }
  closeBox(world, L, 0);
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
    for (let r = 0; r < CH && y0 + r < world.H; r++) {
      const n = Math.min(CH, world.W - x0), i = (y0 + r) * world.W + x0;
      world.base.set(c.base.subarray(r * CH, r * CH + n), i);
      world.hot.set(c.hot.subarray(r * CH, r * CH + n), i);
    }
    L.chunks[ci] = null;
  }
  Object.assign(L, { live: [], drawn: 0, owner: null, walls: 0, cracks: 0 });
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
  return L.live.length * CS * 12 + paints * CS * 4 + L.chunks.length * 8;
}
