import { hash, NOISE, NOISE2, sample, shade, mix, abgr, KIND } from '../../../src/kit/api.js';
import { PROPS } from './props.js';
import { createLavaBackdrop } from './backdrop.js';

// Series 1's world theme: the lava world. A theme is the part of a world that is its own look; the one baker
// (render/world/bakeWorld.js) and the one composite (composite.js) do everything else. src/kit/api.js says what a
// theme holds. Every line here is the lava world as it was baked and composited before themes existed: the golden
// world hash and tools/composite-proof.mjs hold it to the byte. It is the first series' theme, so it is also the
// default world (a course or world that names no theme) and the default menu backdrop.
const ROCK = [0x16121a, 0x201a24, 0x2a2330, 0x352c3b, 0x433847, 0x544756];
export const WALL_RGB = [0x6c6274, 0x564e60, 0x4a4252, 0x3a3442, 0x2c2832, 0xf0bd2a, 0x1e1b24]; // concrete, seams, hazard lip

// The rock's edge: cliffs drop into the lava below it (8 rows), and rock right next to lava glows (3 pixels).
const EDGE = {
  cliffRows: 8,
  cliff(k, x) {
    let c = mix(0x3e3140, 0x140d14, (k - 1) / 7);
    if (hash(x, 0, 5) < 0.3) c = shade(c, 0.78);
    if (k === 1) c = 0x5a4a5c;
    return c;
  },
  cliffHot: (c, k) => mix(c, 0xff5a1a, 0.25 + k * 0.07),
  cliffHeat: k => Math.min(255, k * 36),
  glowRows: 3,
  glowHot: rgb => mix(rgb, 0xff7a2a, 0.32),
  glowHeat: j => 60 * (4 - j),
};

// The bake's painters for one track. ctx: { track, terrain (bakeWorld.js makeTerrain), put }.
function painter({ track, terrain, put }) {
  const hw = track.halfWidth, L = track.length;
  // paints layer pixel (px, py) with the ground at grid point (gx, gy) on a surface of height h
  function ground(gx, gy, px, py, h, pitTile) {
    const p = track.project(gx, gy), d = p.dist, r = hash(px, py, 1);
    if (d <= hw) {
      if (pitTile && track.inPit(p.seg, p.t)) return put(px, py, 0, KIND.LAVA);
      const sOff = p.s < L / 2 ? p.s : p.s - L;
      if (Math.abs(sOff) < 0.5) { // start/finish checkers
        const g = track.segs[p.seg], side = (gx - p.px) * -g.uy + (gy - p.py) * g.ux;
        return put(px, py, (Math.floor((side + hw) / 0.5) + Math.floor((sOff + 0.5) / 0.5)) & 1 ? 0xe8e4e0 : 0x18161c, KIND.SOLID);
      }
      if (d > hw - 0.32) { // curbs
        let c = Math.floor(p.s / 0.75) & 1 ? 0xd8d2cc : 0xc22a20;
        if (d > hw - 0.07) c = shade(c, 0.62); else if (d < hw - 0.27) c = shade(c, 1.12);
        return put(px, py, c, KIND.SOLID);
      }
      let c = mix(0x29262f, 0x3d3945, sample(NOISE2, gx * 26, gy * 26));
      if (r < 0.045) c = 0x56505f; else if (r > 0.975) c = 0x1b1921;
      if (Math.abs(d - 1.15) < 0.34 || Math.abs(d - hw * 0.45) < 0.3) c = shade(c, 0.87); // worn racing grooves
      if (sample(NOISE, gx * 11 + 40, gy * 11) > 0.69) c = shade(c, 0.76);                 // oil stains
      if (d < 0.07 && (Math.floor(p.s / 1.1) & 1) && r > 0.18) c = 0xd2b856;                // centre dashes
      return put(px, py, c, KIND.SOLID);
    }
    if (d < hw + 0.13) return put(px, py, r < 0.5 ? 0xa9afbd : 0x9399a8, KIND.SOLID);                  // guard rail top
    if (d < hw + 0.3) return put(px, py, Math.floor(p.s * 1.4) % 3 === 0 ? 0x2a2c34 : 0x4c505c, KIND.SOLID); // rail face + posts
    if (d < hw + 0.85) return put(px, py, r < 0.3 ? 0x3e3438 : r < 0.85 ? 0x2c2428 : 0x564a50, KIND.SOLID);   // gravel
    if (h === 0 && terrain.seaAt(gx, gy, p)) return put(px, py, 0, KIND.LAVA);
    const n = sample(NOISE, gx * 16 + 9, gy * 16);
    const c = ROCK[Math.max(0, Math.min(5, Math.floor(n * 6 + (r - 0.5) * 0.9)))];
    if (Math.abs(sample(NOISE2, gx * 9, gy * 9) - 0.5) < 0.011) return put(px, py, 0x120e14, KIND.HOT, 0xff6a1a, 210); // glowing fissure
    return put(px, py, c, KIND.SOLID);
  }
  // a raised road's concrete side walls, seams and a hazard-striped lip (small steps on ramps get no stripe):
  // the colour of wall pixel k rows down, i across the tile (left: the face toward +y)
  function wall(left, i, k, wallH, cx) {
    let c = left ? WALL_RGB[0] : WALL_RGB[1];
    if (k < 3 && wallH > 8) c = ((i + k) >> 1) & 1 ? WALL_RGB[5] : WALL_RGB[6];
    else if (k % 9 === 0 || i % 14 === 0) c = left ? WALL_RGB[2] : WALL_RGB[3];
    else if (hash(cx + i, k, 7) < 0.04) c = WALL_RGB[4];
    return c;
  }
  return { ground, wall, edge: EDGE, props: terrain.props, extra: null };
}

// ---- the composite's side: the lava sea, flowing per pixel (two scrolling noise layers through a threshold palette
// with 4x4 Bayer dither), and the hot rock's flicker ----
const LAVA_T = [0.34, 0.40, 0.445, 0.47, 0.52, 0.58, 0.65, 0.72];
export const LAVA_PALETTE = [0x1c0808, 0x32100b, 0x55190d, 0xffa437, 0xa81e0c, 0xd83c16, 0xf86a1e, 0xffa232, 0xffe07a].map(abgr);
const LAVA_C = LAVA_PALETTE;
// palette index by brightness, at 1/1024 steps (replaces a threshold search per pixel)
const LUT = new Uint8Array(1024).map((_, k) => { let i = 0; while (i < 8 && k / 1024 > LAVA_T[i]) i++; return i; });
const lutIndex = v => LUT[Math.max(0, Math.min(1023, (v * 1024) | 0))];

// one lava pixel; `wave` is the slow swell sin(t*1.7 + gx*0.8 + gy*0.3), stepped along the row by the composite
function lava(gx, gy, t, b, wave) {
  const u1 = (gx * 14 + t * 1.3 + 4096) | 0, v1 = (gy * 14 - t * 0.5 + 4096) | 0;
  const u2 = (gx * 9 - t * 0.8 + 4196) | 0, v2 = (gy * 9 + t * 1.0 + 4096) | 0;
  const v = NOISE[((v1 & 255) << 8) | (u1 & 255)] * 0.55 + NOISE2[((v2 & 255) << 8) | (u2 & 255)] * 0.45 + 0.035 * wave + (b - 0.47) * 0.045;
  return LAVA_C[lutIndex(v)];
}

export default {
  key: 'lava',
  painter,
  sea: lava,
  // the hot rock's flicker: a hot pixel shows its hot colour when heat / 255 times this beats its dither threshold;
  // flick is sin(t*3.7 + gx*1.9 + gy*1.3), stepped along the row by the composite
  glow: (gx, gy, t, flick) => 0.6 + 0.4 * flick,
  wallColours: WALL_RGB,   // the road-mark writers keep off the concrete deck walls (render/world/scars.js)
  props: PROPS,            // smokestacks (smoking) and beacon towers (blinking)
  seaFx: 'embers',         // embers and bubbles rise off the lava in view
  ambient: { sound: 'lava_amb', gain: 0.3 }, // the lava bed under every race
  backdrop: createLavaBackdrop, // the menus' flowing lava
};
