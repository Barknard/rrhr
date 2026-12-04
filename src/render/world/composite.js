import { KIND } from './kinds.js';
import { themeOf } from '../../kit/packs.js';

// Per-frame world compositing, for every world theme (its series pack's theme/theme.js, found by the world's theme key,
// src/kit/packs.js themeOf): copies the visible part of the baked layer into `out` (ABGR), computing the sea per pixel
// (the theme's sea()) and flickering the hot ground (the theme's glow()), then the theme's own pixels (its overlay()).
// Outside the baked layer is open sea. Pure: the browser blits `out`.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const B16 = Float64Array.from(BAYER, v => v / 16); // the dither thresholds (k/16 is exact, so the same values)
const LAVA = KIND.LAVA, HOT = KIND.HOT;
const HX = 28, HY = 14;

// Where each layer row has lava or hot rock: its runs as [start, end, h] triples, a run all lava (h = -1) or all hot
// rock (h = where its first pixel sits in the world's packed hot colours and heat), made the first time the row is
// drawn and kept per world (keyed by the kinds, which never change after the bake; track damage repaints colours
// only, never a kind or a heat). Off the row's stored span is all lava. Lava and hot rock are exactly the kinds with
// bit 1 set; the kinds are two bits a pixel, so the scan reads sixteen at a time where it can.
if (KIND.BG !== 0 || KIND.SOLID !== 1 || LAVA !== 2 || HOT !== 3) throw new Error('composite.js row runs expect KIND BG 0, SOLID 1, LAVA 2, HOT 3');
const RUNS = new WeakMap();
const NONE = new Int32Array(0);
function rowRuns(world, py) {
  const K = world.spanKind, W = world.W;
  let c = RUNS.get(K);
  if (!c) RUNS.set(K, c = { rows: new Array(world.H).fill(null), words: new Uint32Array(K.buffer, K.byteOffset, K.byteLength >> 2) });
  const r = c.rows[py];
  if (r) return r;
  const L = world.spanL[py], R = world.spanR[py], at = world.spanAt[py], words = c.words, found = [];
  let s = L > 0 ? 0 : -1, sk = LAVA, sh = -1, h = world.hotRow[py]; // the open run's start, kind and heat index; h: the next hot pixel's
  for (let x = L; x < R;) {
    const p = at + x;
    let k, n = 1;
    if ((p & 15) === 0 && x + 16 <= R) {
      const w = words[p >> 4];
      if ((w & 0xaaaaaaaa) === 0) k = 0, n = 16;
      else if (w === 0xaaaaaaaa || w === 0xffffffff) k = w & 3, n = 16;
      else k = (K[p >> 2] >> ((p & 3) << 1)) & 3;
    } else k = (K[p >> 2] >> ((p & 3) << 1)) & 3;
    if (s >= 0 && k !== sk) { found.push(s, x, sh); s = -1; }
    if (k & 2) {
      if (s < 0) { s = x; sk = k; sh = k === HOT ? h : -1; }
      if (k === HOT) h += n;
    }
    x += n;
  }
  if (R < W && !(s >= 0 && sk === LAVA)) { if (s >= 0) found.push(s, R, sh); s = R; sk = LAVA; sh = -1; } // the sea right of the span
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
  const { W: WW, H: WH, spanL, spanR, spanAt, spanBase: base, hotColor: hot, heat, origin } = world;
  const theme = themeOf(world.theme), sea = theme.sea, glow = theme.glow, pal = world.seaPal, f = theme.frame ? theme.frame(t) : 0;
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
    const runs = x1 > x0 ? rowRuns(world, py) : NONE, at = x1 > x0 ? spanAt[py] : 0;
    if (x1 > x0) { // the stored span's part of it (the lava either side of the span is in the runs)
      const a = Math.max(camX + x0, spanL[py]), b = Math.min(camX + x1, spanR[py]);
      if (b > a) out.set(base.subarray(at + a, at + b), o + a - camX);
    }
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
      out[o + sx] = sea(gx, gy, t, B16[by | (sx & 3)], sa, pal);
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
          out[o + sx] = sea(gx, gy, t, B16[by | (sx & 3)], sa, pal);
          const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
          const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
        }
      } else {
        for (let h = runs[j + 2] + camX + sx - runs[j]; sx < to; sx++, h++, gx += step, gy -= step) {
          out[o + sx] = (heat[h] / 255) * glow(gx, gy, t, sb, f) > B16[by | (sx & 3)] ? hot[h] : base[at + camX + sx];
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
      out[o + sx] = sea(gx, gy, t, B16[by | (sx & 3)], sa, pal);
      const na = sa * cA + ca * sA; ca = ca * cA - sa * sA; sa = na;
      const nb = sb * cB + cb * sB; cb = cb * cB - sb * sB; sb = nb;
    }
  }
  compositeStats.lit = lit; compositeStats.stepped = stepped;
  theme.overlay?.(world, camX, camY, t, out, W, H);
  return out;
}

// Road marks (skids, scorches, craters...) are written into the layer by scars.js; stamp and resetStamps live there.
export { stamp, resetStamps } from './scars.js';
