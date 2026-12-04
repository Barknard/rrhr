import { RIGS } from '../cars/rigs/index.js';
import { bakeRig, bakedRig, composeParts } from '../cars/rigs/rig.js';
import { warm, hold, PRIO } from '../cars/rigs/baker.js';
import { createCompositor } from '../render/voxel/compose.js';
import { createAnim, stepAnim } from '../cars/anim.js';
import { bakePortrait, halfPortrait } from './portraits.js';

// Browser-side art for the menus: vehicles on a turntable (from the HD rigs) and driver portraits, as canvases.
// A vehicle whose rig hasn't been built yet returns null and the screen shows a placeholder.
export const toCanvas = (px, w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  new Uint32Array(img.data.buffer).set(px);
  g.putImageData(img, 0, 0);
  return c;
};

const portraitCache = new Map();
export const portraitStats = { built: 0 }; // portraits built (baked and turned into a canvas): the guard tests count them
export function portraitCanvas(key, frame) {
  const id = `${key}:${frame}`;
  if (!portraitCache.has(id)) { const f = bakePortrait(key, frame); portraitCache.set(id, { canvas: toCanvas(f.px, f.w, f.h), ox: f.ox, oy: f.oy }); portraitStats.built++; }
  return portraitCache.get(id);
}
export const hasPortrait = (key, frame) => portraitCache.has(`${key}:${frame}`);
// The small cards (the driver strip, the VS cards) fit a portrait up to THUMB_MAX px tall, as every roster driver's and
// King Cinder's (60) are. A taller one (Charlie's bust, 98, baked big for his transmission's head shot) is shown at half
// size there, so it sits inside its card like the others. Same model, same angle: only the size differs.
export const THUMB_MAX = 64;
const thumbCache = new Map();
export function thumbCanvas(key, frame) {
  const p = portraitCanvas(key, frame);
  if (p.canvas.height <= THUMB_MAX) return p;
  const id = `${key}:${frame}`;
  if (!thumbCache.has(id)) { const f = bakePortrait(key, frame), h = halfPortrait(f.px, f.w, f.h); thumbCache.set(id, { canvas: toCanvas(h.px, h.w, h.h), ox: f.ox / 2, oy: f.oy / 2 }); }
  return thumbCache.get(id);
}

// The portraits a race can show, built while it loads (main.js startScene, behind the loading card) so no race frame
// builds one: list = [[key, frame], ...]. One per task, so the card keeps moving. One that cannot be built is left for
// its first draw, as before.
export async function bakePortraits(list, yieldTask = () => new Promise(r => setTimeout(r, 0))) {
  for (const [key, frame] of list) {
    if (hasPortrait(key, frame)) continue;
    await yieldTask();
    try { portraitCanvas(key, frame); } catch { /* drawn (and failing) where it is drawn, as before */ }
  }
}

export const SHOW_NEAR = 2; // the ride screen keeps the shown vehicle and this many either side of it

export function createShowcase(group = 'ride') {
  const comp = createCompositor(256), out = document.createElement('canvas');
  out.width = out.height = comp.size;
  const g = out.getContext('2d'), img = g.createImageData(comp.size, comp.size), buf = new Uint32Array(img.data.buffer);
  const state = new Map();
  let near = '';
  return {
    // The ride strip's cursor: the shown vehicle and its neighbours bake in the background (rigs/baker.js), the shown
    // one first, so stepping along the strip finds them ready. Only they are kept: the others are let go.
    ahead(list, idx) {
      const n = list.length, keys = [];
      for (let d = 0; d <= SHOW_NEAR && d <= n / 2; d++) for (const k of d ? [list[(idx + d) % n], list[(idx - d + n) % n]] : [list[idx]]) if (!keys.includes(k)) keys.push(k);
      if (keys.join() === near) return;
      near = keys.join();
      const rigs = keys.map(k => RIGS[k]).filter(Boolean);
      for (const k of state.keys()) if (!keys.includes(k)) state.delete(k);
      hold(group, rigs);
      warm(rigs.slice(0, 1), PRIO.shown); warm(rigs.slice(1, 3), PRIO.soon); warm(rigs.slice(3), PRIO.later);
    },
    // Draws the vehicle idling on a slow turntable. One not baked yet (stepped onto faster than the worker) is baked
    // here on first use, the short hitch it always had.
    vehicle(key, heading, dt) {
      const rig = RIGS[key];
      if (!rig) return null;
      try {
        let s = state.get(key);
        if (!s) { s = { baked: bakedRig(rig, 32) ?? bakeRig(rig, 32), anim: createAnim(), car: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading, grounded: true, prevInput: { steer: 0, throttle: 0.3 }, stats: { maxSpeed: 8 } } }; state.set(key, s); }
        const car = s.car;
        car.heading = heading;
        car.vx = Math.cos(heading) * 1.2; car.vy = Math.sin(heading) * 1.2; // rolling gently so wheels, legs and fans move
        car.prevInput.steer = Math.sin(s.anim.t * 0.9) * 0.6;
        stepAnim(s.anim, car, dt, rig.stride ?? 1);
        comp.begin();
        composeParts(comp, s.baked, rig.pose(s.anim, car, s.anim.t), heading);
        buf.set(comp.px);
        g.putImageData(img, 0, 0);
        return { canvas: out, anchor: comp.anchor };
      } catch {
        return null; // a rig that needs race-only state (trailers, the ball) shows the placeholder until integration
      }
    },
  };
}
