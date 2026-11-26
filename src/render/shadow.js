import { abgr } from './voxel/color.js';

// Vehicle ground shadows as a small set of pre-made dithered shapes. A shadow is the car's footprint
// (carStats `size`, in tiles) laid on the ground and turned with the heading, so a long car casts a long
// shadow along its length. It answers height: as the car rises the shadow stays on the ground, shrinks to
// about 0.6 and thins out. Pure (no canvas): the scene turns a shape into a canvas once, on first use.
const HEADINGS = 32, HALF = HEADINGS / 2, LEVELS = 4, INK = abgr(0x05030a);
export const LEVEL_SCALE = [1, 0.87, 0.73, 0.6];
// Height (sim px above the ground under the car) -> level 0..3. A pad jump peaks near 10.
export const shadowLevel = h => (h < 1.8 ? 0 : h < 5.1 ? 1 : h < 8.4 ? 2 : 3);

function make(size, k, level) {
  const scale = LEVEL_SCALE[level], a = (size[0] / 2) * 1.12 * scale, b = (size[1] / 2) * 1.2 * scale;
  const ang = (k * 2 * Math.PI) / HEADINGS, c = Math.cos(ang), s = Math.sin(ang);
  const R = Math.max(a, b), hw = Math.ceil(R * 40) + 1, hh = Math.ceil(R * 20) + 1, w = 2 * hw + 1, h = 2 * hh + 1;
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // a screen pixel back to the ground plane: x = (gx - gy) * 28, y = (gx + gy) * 14 (a pixel centre)
    const sx = (x - hw) / 28, sy = (y - hh) / 14, gx = (sx + sy) / 2, gy = (sy - sx) / 2;
    const u = gx * c + gy * s, v = -gx * s + gy * c;
    if ((u * u) / (a * a) + (v * v) / (b * b) >= 1) continue;
    // half the pixels on the ground (a checkerboard); one in four once the car is well off it
    if (level < 2 ? (x + y) & 1 : (x & 1) | (y & 1)) continue;
    px[y * w + x] = INK;
  }
  return { w, h, px, ox: hw, oy: hh, canvas: null };
}

const bySize = new WeakMap();
// size: a carStats [length, width] array (the same array every time for one vehicle); heading in radians;
// height above the ground in sim px. Returns a shared shape { w, h, px, ox, oy, canvas }: never modify it.
export function shadowShape(size, heading, height = 0) {
  let table = bySize.get(size);
  if (!table) bySize.set(size, (table = new Array(HALF * LEVELS)));
  // a shadow looks the same turned half a circle, so 16 shapes cover 32 headings
  const k = ((Math.round((heading / (2 * Math.PI)) * HEADINGS) % HALF) + HALF) % HALF, level = shadowLevel(height), i = k * LEVELS + level;
  return table[i] ?? (table[i] = make(size, k, level));
}
