import { KIND } from './bakeWorld.js';
import { NOISE, NOISE2 } from './noise.js';
import { abgr } from '../voxel/color.js';

// Per-frame world compositing: copies the visible part of the baked layer into `out` (ABGR), computing
// flowing lava per pixel (two scrolling noise layers through a threshold palette with 4×4 Bayer dither)
// and flickering the hot rock. Outside the baked layer is open lava sea. Pure: the browser blits `out`.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const B16 = Float64Array.from(BAYER, v => v / 16); // the dither thresholds (k/16 is exact, so the same values)
const LAVA_T = [0.34, 0.40, 0.445, 0.47, 0.52, 0.58, 0.65, 0.72];
const LAVA_C = [0x1c0808, 0x32100b, 0x55190d, 0xffa437, 0xa81e0c, 0xd83c16, 0xf86a1e, 0xffa232, 0xffe07a].map(abgr);
export const LAVA_PALETTE = LAVA_C;
const LAVA = KIND.LAVA, HOT = KIND.HOT;

// palette index by brightness, at 1/1024 steps (replaces a threshold search per pixel)
const LUT = new Uint8Array(1024).map((_, k) => { let i = 0; while (i < 8 && k / 1024 > LAVA_T[i]) i++; return i; });
const lutIndex = v => LUT[Math.max(0, Math.min(1023, (v * 1024) | 0))];

// one lava pixel; `wave` is the slow swell sin(t*1.7 + gx*0.8 + gy*0.3), stepped along the row by the caller
function lava(gx, gy, t, b, wave) {
  const u1 = (gx * 14 + t * 1.3 + 4096) | 0, v1 = (gy * 14 - t * 0.5 + 4096) | 0;
  const u2 = (gx * 9 - t * 0.8 + 4196) | 0, v2 = (gy * 9 + t * 1.0 + 4096) | 0;
  const v = NOISE[((v1 & 255) << 8) | (u1 & 255)] * 0.55 + NOISE2[((v2 & 255) << 8) | (u2 & 255)] * 0.45 + 0.035 * wave + (b - 0.47) * 0.045;
  return LAVA_C[lutIndex(v)];
}
const HX = 28, HY = 14;

// Where each layer row has lava or hot rock: its runs as [start, end, h] triples, a run all lava (h = -1) or all hot
// rock (h = where its first pixel's heat sits in the world's packed heat), made the first time the row is drawn and
// kept per world (keyed by the kind array, which never changes after the bake; track damage repaints base and hot
// only, never kind or heat). Lava and hot rock are exactly the kinds with bit 1 set, so the scan reads four kinds at
// a time where it can.
if (KIND.BG !== 0 || KIND.SOLID !== 1 || LAVA !== 2 || HOT !== 3) throw new Error('composite.js row runs expect KIND BG 0, SOLID 1, LAVA 2, HOT 3');
const RUNS = new WeakMap();
const NONE = new Int32Array(0);
function rowRuns(world, py) {
  const { kind, W } = world;
  let c = RUNS.get(kind);
  if (!c) RUNS.set(kind, c = { rows: new Array(world.H).fill(null), words: new Uint32Array(kind.buffer, 0, kind.buffer.byteLength >> 2) });
  const r = c.rows[py];
  if (r) return r;
  const row = py * W, words = c.words, off = kind.byteOffset + row, found = [];
  let s = -1, sk = 0, sh = -1, h = world.hotRow[py]; // the open run's start, kind and heat index; h: the next hot pixel's
  for (let x = 0; x < W;) {
    const a = off + x;
    let k, n = 1;
    if ((a & 3) === 0 && x + 4 <= W) {
      const w4 = words[a >> 2];
      if ((w4 & 0x02020202) === 0) k = 0, n = 4;
      else if (w4 === 0x02020202 || w4 === 0x03030303) k = w4 & 3, n = 4;
      else k = kind[row + x];
    } else k = kind[row + x];
    if (s >= 0 && k !== sk) { found.push(s, x, sh); s = -1; }
    if (k & 2) {
      if (s < 0) { s = x; sk = k; sh = k === HOT ? h : -1; }
      if (k === HOT) h += n;
    }
    x += n;
  }
  if (s >= 0) found.push(s, W, sh);
  return (c.rows[py] = found.length ? Int32Array.from(found) : NONE);
}

// What the last composite did, for the tests that keep it cheap: `lit` pixels coloured by the lava or flicker maths
// (everything else is a straight copy of the layer), `stepped` pixels the waves were only stepped across.
export const compositeStats = { lit: 0, stepped: 0 };

// Each screen row copies its in-layer span of rock whole, then works out only the lava, hot-rock and off-layer sea
// pixels. Both waves are sines of an angle that grows by a fixed amount per pixel along a row, so each row steps them
// with a rotation instead of calling Math.sin per pixel. The rotation (and gx, gy) is stepped across every pixel up
// to the row's last lava or hot pixel, in the same order as one plain left-to-right walk, so every value (and so every
// output byte) is exactly what that walk gives; past the row's last such pixel nothing needs it and stepping stops.
export function composite(world, camX, camY, t, out, W = 640, H = 360) {
  const { W: WW, H: WH, base, hot, heat, origin } = world;
  camX = Math.round(camX); camY = Math.round(camY);
  const step = 1 / (2 * HX);
  const dA = (0.8 - 0.3) * step, cA = Math.cos(dA), sA = Math.sin(dA); // lava swell
  const dB = (1.9 - 1.3) * step, cB = Math.cos(dB), sB = Math.sin(dB); // hot-rock flicker
  let lit = 0, stepped = 0;
  for (let sy = 0; sy < H; sy++) {
    const py = sy + camY, by = (sy & 3) << 2, o = sy * W;
    // the row's in-layer span on screen, [x0, x1): rock copied whole; left and right of it is the sea
    let x0 = W, x1 = W;
    if (py >= 0 && py < WH) { x0 = Math.min(W, Math.max(0, -camX)); x1 = Math.max(x0, Math.min(W, WW - camX)); }
    const runs = x1 > x0 ? rowRuns(world, py) : NONE, row = py * WW;
    if (x1 > x0) out.set(base.subarray(row + camX + x0, row + camX + x1), o + x0);
    // a row of plain rock (no sea either side, no lava or hot rock in view) is done with the copy
    if (x0 === 0 && x1 === W) {
      let any = false;
      for (let j = 0; j < runs.length && runs[j] < camX + W; j += 3) if (runs[j + 1] > camX) { any = true; break; }
      if (!any) continue;
    }
    let gx = ((camX - origin.x) / HX + (py - origin.y) / HY) / 2, gy = ((py - origin.y) / HY - (camX - origin.x) / HX) / 2;
    let a = t * 1.7 + gx * 0.8 + gy * 0.3, sa = Math.sin(a), ca = Math.cos(a);
    let bb = t * 3.7 + gx * 1.9 + gy * 1.3, sb = Math.sin(bb), cb = Math.cos(bb);
    let sx = 0;
    // the sea left of the layer
    for (; sx < x0; sx++, gx += step, gy -= step) {
      out[o + sx] = lava(gx, gy, t, B16[by | (sx & 3)], sa);
      const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
      const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
    }
    lit += x0;
    // the lava and hot rock inside it
    const lo = camX + x0, hi = camX + x1;
    for (let j = 0; j < runs.length; j += 3) {
      if (runs[j + 1] <= lo) continue;
      if (runs[j] >= hi) break;
      const from = Math.max(runs[j], lo) - camX, to = Math.min(runs[j + 1], hi) - camX;
      stepped += from - sx;
      for (; sx < from; sx++, gx += step, gy -= step) {
        const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
        const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
      }
      lit += to - from;
      if (runs[j + 2] < 0) {
        for (; sx < to; sx++, gx += step, gy -= step) {
          out[o + sx] = lava(gx, gy, t, B16[by | (sx & 3)], sa);
          const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
          const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
        }
      } else {
        for (let h = runs[j + 2] + camX + sx - runs[j]; sx < to; sx++, h++, gx += step, gy -= step) {
          const i = row + camX + sx;
          out[o + sx] = (heat[h] / 255) * (0.6 + 0.4 * sb) > B16[by | (sx & 3)] ? hot[i] : base[i];
          const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
          const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
        }
      }
    }
    if (x1 >= W) continue;
    // the sea right of the layer
    stepped += x1 - sx;
    for (; sx < x1; sx++, gx += step, gy -= step) {
      const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
      const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
    }
    lit += W - x1;
    for (; sx < W; sx++, gx += step, gy -= step) {
      out[o + sx] = lava(gx, gy, t, B16[by | (sx & 3)], sa);
      const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
      const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
    }
  }
  compositeStats.lit = lit; compositeStats.stepped = stepped;
  return out;
}

// Road marks (skids, scorches, craters...) are written into the layer by scars.js; stamp and resetStamps live there.
export { stamp, resetStamps } from './scars.js';
