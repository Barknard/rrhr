import * as SPRITES from './index.js';
import { characterBuilder, frameIndexAt } from './sprite.js';

// The animated characters on the choosing screen. A driver's frames are built the first time he is shown (frame 0 at
// once, the rest one per screen frame through warm(), or on the spot if the loop reaches one first), each as a ready
// canvas, and never again. Every driver has his own loop clock: switching to a driver starts his loop from the top,
// but coming back to one within RETURN_GRACE seconds carries on where he was (a cursor sweeping over the strip and
// back must not make him twitch). Reduced motion holds the first frame. Pure apart from makeCanvas, so the tests run it.
export const TREATMENT = 'b'; // "Rendered", Eddie's pick
export const RETURN_GRACE = 0.75;
export const spriteKeys = (defs = SPRITES) => Object.keys(defs);

// palette 0xRRGGBB + indexed pixels -> RGBA words for ImageData (little-endian: 0xAABBGGRR); index 0 is clear
export function toRgba(px, palette) {
  const lut = new Uint32Array(palette.length);
  for (let i = 1; i < palette.length; i++) { const c = palette[i]; lut[i] = (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff)) >>> 0; }
  const out = new Uint32Array(px.length);
  for (let i = 0; i < px.length; i++) out[i] = lut[px[i]];
  return out;
}

export function createSpriteStage({ defs = SPRITES, makeCanvas, clock = () => performance.now(), reducedMotion = () => false } = {}) {
  const chars = new Map(), loops = new Map();
  function entry(key) {
    if (chars.has(key)) return chars.get(key);
    const def = defs[key];
    if (!def) return null;
    const tr = def.treatments[TREATMENT] ? TREATMENT : Object.keys(def.treatments)[0];
    const b = characterBuilder(def, tr);
    const c = { key, b, w: b.w, h: b.h, ms: b.ms, canvases: new Array(b.count).fill(null), buildMs: 0, frameBuilds: 0, bytes: 0 };
    chars.set(key, c);
    return c;
  }
  function canvasOf(c, i) {
    if (c.canvases[i]) return c.canvases[i];
    const t0 = clock();
    const f = c.b.frame(i);
    c.canvases[i] = makeCanvas(toRgba(f.px, c.b.palette), c.w, c.h);
    c.frameBuilds++;
    c.bytes += c.w * c.h * 4; // the canvas's backing store
    const ms = clock() - t0;
    c.buildMs += ms;
    c.firstMs ??= ms; // the first show's hitch: the masses prepared plus frame 0
    if (c.canvases.every(Boolean)) c.b = null; // all built: drop the builder, its masks and the indexed frames
    return c.canvases[i];
  }
  return {
    has: key => !!defs[key],
    // What to draw for driver key at screen time t (seconds): { canvas, index, w, h }, or null (no sprite: the bust).
    frame(key, t) {
      const c = entry(key);
      if (!c) return null;
      let lp = loops.get(key);
      if (!lp || t - lp.last > RETURN_GRACE || t < lp.last) lp = { start: t, last: t };
      lp.last = t;
      loops.set(key, lp);
      const index = reducedMotion() ? 0 : frameIndexAt(c.ms, t - lp.start);
      return { canvas: canvasOf(c, index), index, w: c.w, h: c.h };
    },
    // Spare time after a frame is drawn: build one more of this driver's frames, if any are left. -> built one
    warm(key) {
      const c = chars.get(key);
      const i = c ? c.canvases.indexOf(null) : -1;
      if (i < 0) return false;
      canvasOf(c, i);
      return true;
    },
    // Measured per character: { frames, built, frameBuilds, buildMs (all frames), firstMs (the first show), bytes }
    // (frameBuilds > built would be a rebuild).
    stats(key) {
      const c = chars.get(key);
      return c ? { frames: c.canvases.length, built: c.canvases.filter(Boolean).length, frameBuilds: c.frameBuilds, buildMs: c.buildMs, firstMs: c.firstMs, bytes: c.bytes } : null;
    },
    built: () => [...chars.keys()],
  };
}
