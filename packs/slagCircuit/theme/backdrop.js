import { hash, abgr, shade } from '../../../src/kit/api.js';

// Series 1's menu backdrop (the theme's `backdrop`, src/kit/api.js), and every series' until it has its own:
// a full-screen field of slowly flowing lava for the menus: two scrolling tileable noise layers through a
// threshold palette with ordered dithering, the same recipe as the in-game lava. dim darkens it behind panels.
// It is computed at half resolution and scaled up 2x (a quarter of the per-pixel work), which suits the chunky look.
const N = 128;
function makeNoise(seed) {
  const T = new Float32Array(N * N);
  let amp = 0.5, total = 0;
  for (const cells of [4, 8, 16, 32]) {
    const step = N / cells;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / step, fy = y / step, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a, b) => hash(a % cells, b % cells, seed + cells);
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx, bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      T[y * N + x] += amp * (top + (bot - top) * sy);
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < T.length; i++) T[i] /= total;
  return T;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LAVA_T = [0.34, 0.40, 0.445, 0.47, 0.52, 0.58, 0.65, 0.72];
const LAVA_RGB = [0x1c0808, 0x32100b, 0x55190d, 0xffa437, 0xa81e0c, 0xd83c16, 0xf86a1e, 0xffa232, 0xffe07a];

// The per-pixel ripple is 0.035 * sin(wave + x * 0.04). Each pixel takes it as sin(wave) cos(x * 0.04) +
// cos(wave) sin(x * 0.04) from a per-column table and one sin and cos per row, which can differ from the direct
// Math.sin in the last bits only (well under RIPPLE_EPS while |wave| < MAX_WAVE). A pixel whose level that tiny
// error could flip (its value within RIPPLE_EPS of a palette threshold) is redone with the direct formula, so every
// pixel is exactly the one the direct formula gives. Past MAX_WAVE (days on one menu) the whole frame is direct.
const RIPPLE_EPS = 1e-9, MAX_WAVE = 1e6;
const DITHER = BAYER.map(b => (b / 16 - 0.47) * 0.045);
const [T0, T1, T2, T3, T4, T5, T6, T7] = LAVA_T;
// the palette level: how many thresholds v is above (the same count as stepping up LAVA_T one by one)
const level = v => (v > T3 ? (v > T5 ? (v > T6 ? (v > T7 ? 8 : 7) : 6) : (v > T4 ? 5 : 4)) : (v > T1 ? (v > T2 ? 3 : 2) : (v > T0 ? 1 : 0)));

export function createLavaBackdrop(W = 640, H = 360, makeCanvas = () => document.createElement('canvas')) {
  const A = makeNoise(3), B = makeNoise(11);
  const palettes = [1, 0.55, 0.3].map(f => LAVA_RGB.map(c => abgr(shade(c, f))));
  const w = W >> 1, h = H >> 1;
  const colSin = new Float64Array(w), colCos = new Float64Array(w), u1s = new Int32Array(w), u2s = new Int32Array(w);
  for (let x = 0; x < w; x++) { colSin[x] = Math.sin(x * 0.04); colCos[x] = Math.cos(x * 0.04); }
  let small = null, g = null, img = null, buf = null;
  return {
    // dim: 0 bright (title), 1 darker (select), 2 darkest (behind text-heavy screens)
    draw(ctx, t, dim = 0) {
      if (!img) {
        small = makeCanvas(); small.width = w; small.height = h;
        g = small.getContext('2d'); img = g.createImageData(w, h); buf = new Uint32Array(img.data.buffer);
      }
      const pal = palettes[dim];
      const split = Math.abs(t * 1.7) + h * 0.026 < MAX_WAVE; // false for a non-finite t too
      for (let x = 0; x < w; x++) { u1s[x] = ((x * 0.7 + t * 14) | 0) & (N - 1); u2s[x] = ((x * 0.44 - t * 7) | 0) & (N - 1); }
      let o = 0;
      for (let y = 0; y < h; y++) {
        const by = (y & 3) << 2, v1 = ((y * 0.7 - t * 6) | 0) & (N - 1), v2 = ((y * 0.44 + t * 9) | 0) & (N - 1);
        const wave = t * 1.7 + y * 0.026, sw = Math.sin(wave), cw = Math.cos(wave);
        const ra = v1 << 7, rb = v2 << 7;
        for (let x = 0; x < w; x++) {
          const base = A[ra | u1s[x]] * 0.55 + B[rb | u2s[x]] * 0.45;
          let v = base + (0.035 * (sw * colCos[x] + cw * colSin[x]) + DITHER[by | (x & 3)]);
          let k = level(v);
          if (!split || (k < 8 && LAVA_T[k] - v <= RIPPLE_EPS) || (k > 0 && v - LAVA_T[k - 1] <= RIPPLE_EPS)) {
            v = base;
            v += 0.035 * Math.sin(wave + x * 0.04) + (BAYER[by | (x & 3)] / 16 - 0.47) * 0.045;
            k = 0;
            while (k < 8 && v > LAVA_T[k]) k++;
          }
          buf[o++] = pal[k];
        }
      }
      g.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, W, H);
    },
  };
}
