import { createCompositor } from './voxel/compose.js';
import { composeParts } from '../cars/rigs/rig.js';
import { drawHeading } from '../cars/rigs/parts.js';
import { applyAttitude, ensureTilts } from '../cars/rigs/tilt.js';
import { Z_SCALE } from '../core/iso.js';
import { HULK, stageDef } from '../cars/damage/stages.js';
import { charPixel, DEFAULT_TONE } from './voxel/damageMask.js';
import { toneOf } from '../cars/damage/index.js';
import { ensureDamage, applyDamage } from '../cars/damage/bake.js';
import { carTint } from './weapons/registry.js';

// Draws posed vehicle parts on the canvas through one shared z-buffer: compose, copy into an ImageData,
// blit it with its anchor (the vehicle's ground point) at (x, y). Browser only, except the pure helpers below.
// Only the box the parts were put in is copied and drawn (most of the 224 px buffer is empty around a car).
//
// The reactions from anim.js are drawn here, never in the sim, in ONE pass over the pixels of the box the parts were put
// in (most of the 224 px buffer is empty around a car):
//   char   the damage (cars/damage/stages.js): pixels whose baked damage byte (frame.dm, damageMask.js) is under the
//          stage's level char, soot, stain or glow. The burnt hulk is the stage beyond 3: almost wholly charred, with
//          embers crawling over it. Only a damaged car composes with the damage byte and runs the char; a fresh car
//          composes and copies exactly as before.
//   tint   on top of the char: the hit flash (FLASH: white) and a rolled car's underside (BELLY)
//   ghost  the respawn blink: every other 1/12 s the car is drawn at GHOST_ALPHA (no per-pixel work)
//   roll   the barrel roll of a fly-off (the sim's spin) and of a bad landing (anim.flip): see fakeRoll()
//   lift   the respawn drop-in and the flop's hop raise the sprite; a hulk wrecked in the air falls
// A rig with built damage (pass 2) also swaps in its damaged body once it is baked (cars/damage/bake.js), lazily.
export const TINT = { NONE: 0, FLASH: 1, FLASH_SOFT: 2, BELLY: 4, COLD: 8, COLD_HOT: 16 };
export const GHOST_ALPHA = 0.4;
const BODY = 10; // px above the ground point: roughly the middle of a vehicle, the line a roll turns about

// One packed ABGR pixel through a tint (alpha kept). FLASH: 3/4 of the way to white; FLASH_SOFT: half way;
// BELLY: about 45%. COLD: half way to an electric blue; COLD_HOT: half way to a blue-white (both keep the shading) (a weapon's look
// asks for these through its `tint`, src/render/weapons/registry.js: the EMP's fried car).
export function tintPixel(c, mode) {
  const a = c & 0xff000000;
  switch (mode) {
    case TINT.FLASH: return (a | (((c >>> 2) & 0x3f3f3f) + 0xbfbfbf)) >>> 0;
    case TINT.FLASH_SOFT: return (a | (((c >>> 1) & 0x7f7f7f) + 0x7f7f7f)) >>> 0;
    case TINT.COLD: return (a | (((c >>> 1) & 0x7f7f7f) + 0x804000)) >>> 0;
    case TINT.COLD_HOT: return (a | (((c >>> 1) & 0x7f7f7f) + 0x806040)) >>> 0;
    case TINT.BELLY: return (a | (((c >>> 2) & 0x3f3f3f) + ((c >>> 3) & 0x1f1f1f) + ((c >>> 4) & 0x0f0f0f) + 0x0a0808)) >>> 0;
    default: return c;
  }
}

// How a vehicle looks this frame, from its animation state (anim.js). Written into `out` (no allocation).
// stage: the armour stage 0..3, or HULK; tick: the ember flicker (8 per second; a hulk's runs on its own clock).
export function lookOf(anim, out = {}) {
  out.tint = anim.flash >= 2 ? TINT.FLASH : anim.flash === 1 ? TINT.FLASH_SOFT : TINT.NONE;
  out.stage = anim.hulk ? HULK : anim.damage | 0;
  out.tick = Math.floor((anim.hulk ? anim.hulkT ?? 0 : anim.t ?? 0) * 8);
  out.ghost = !!anim.ghost;
  out.roll = anim.flipping ? anim.flip : null; // radians; null = upright
  out.lift = (anim.dropPx ?? 0) + (anim.hop ?? 0) - (anim.hulk ? (anim.hulkDz ?? 0) * Z_SCALE : 0);
  out.built = false; // set by drawVehicle when a built damaged body is shown
  return out;
}

// The char level of a look: the stage's level, lighter over a built damaged body. 0 = no char pass.
export const charLevel = look => (look.stage ? stageDef(look.stage)[look.built ? 'withBuilt' : 'level'] : 0);

// The fake barrel roll (audit Flip 1): the finished composite is squashed vertically about the body line by cos(roll),
// so it passes edge-on and comes back upside down (darkened as the underside), then upright. Pure geometry here:
// what to draw for a roll phase. Swapping in a baked true-3D roll means replacing this and the BELLY tint with
// frames composed at the roll's angle; anim.flip / the sim's spin stay the source of the phase.
export function fakeRoll(roll, scale = 1) {
  const k = Math.cos(roll);
  return { sx: scale, sy: scale * k, underside: k < 0, edge: Math.abs(k) < 0.2 };
}

export function createVehicleDrawer(size = 224) {
  const comp = createCompositor(size);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  // CPU-backed (census cost 1, MEASURED): on a GPU canvas each car's putImageData had to wait for the draw of the car
  // before it out of this same canvas; in memory the put is a copy and only the draw goes to the GPU. The same pixels.
  const g = cv.getContext('2d', { willReadFrequently: true }), img = g.createImageData(size, size), u32 = new Uint32Array(img.data.buffer);
  const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let masked = false; // compose with the damage byte this frame (a car that chars)
  // composeParts writes through this: the same put, plus the box it touched
  const tracked = {
    put(f, dx, dy, dz) {
      const x0 = comp.anchor + Math.round(dx) - f.ox, y0 = comp.anchor + Math.round(dy) - f.oy;
      if (x0 < box.x0) box.x0 = x0; if (y0 < box.y0) box.y0 = y0;
      if (x0 + f.w > box.x1) box.x1 = x0 + f.w; if (y0 + f.h > box.y1) box.y1 = y0 + f.h;
      if (masked) comp.putMasked(f, dx, dy, dz); else comp.put(f, dx, dy, dz);
    },
  };
  const look0 = { tint: TINT.NONE, stage: 0, tick: 0, ghost: false, roll: null, lift: 0, built: false }, mine = {}, towed = {};

  const drawer = {
    stats: { frames: 0, charred: 0 }, // blits, and how many of them composed with the damage byte and ran the char
    // look: { tint, stage, tick, built, tone, ghost, roll, lift } (lookOf); tumble: { spin, scale } for a fly-off
    // (scene.js), spin = the roll phase
    blit(ctx, baked, items, heading, x, y, tumble = null, look = look0) {
      const level = charLevel(look);
      masked = level > 0;
      drawer.stats.frames++; if (masked) drawer.stats.charred++;
      comp.begin();
      box.x0 = box.y0 = size; box.x1 = box.y1 = 0;
      composeParts(tracked, baked, items, heading);
      const bx = Math.max(0, box.x0), by = Math.max(0, box.y0), bw = Math.min(size, box.x1) - bx, bh = Math.min(size, box.y1) - by;
      if (bw <= 0 || bh <= 0) return;
      const roll = tumble ? tumble.spin : look.roll, r = roll === null || roll === undefined ? null : fakeRoll(roll, tumble ? tumble.scale : 1);
      const mode = look.tint || (r?.underside ? TINT.BELLY : TINT.NONE), px = comp.px;
      if (!level) {
        for (let yy = by; yy < by + bh; yy++) {
          for (let i = yy * size + bx, e = i + bw; i < e; i++) { const c = px[i]; u32[i] = mode && c ? tintPixel(c, mode) : c; }
        }
      } else { // the char, then the tint, in the same pass
        const dm = comp.dm, tone = look.tone ?? DEFAULT_TONE, embers = stageDef(look.stage).embers, tick = look.tick | 0, lim = embers === 2 ? 256 : Math.min(level + 14, 255); // 255 never chars (the hulk darkens it)
        for (let yy = by; yy < by + bh; yy++) {
          for (let i = yy * size + bx, e = i + bw; i < e; i++) {
            let c = px[i];
            if (c) {
              const d = dm[i];
              if (d < lim) c = charPixel(c, d, level, tone, embers, tick);
              if (mode) c = tintPixel(c, mode);
            }
            u32[i] = c;
          }
        }
      }
      g.putImageData(img, 0, 0, bx, by, bw, bh);
      const A = comp.anchor, X = Math.round(x), Y = Math.round(y - (look.lift || 0));
      if (look.ghost) ctx.globalAlpha = GHOST_ALPHA;
      if (!r) ctx.drawImage(cv, bx, by, bw, bh, X - A + bx, Y - A + by, bw, bh);
      else {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(X, Y - BODY);
        ctx.scale(r.sx, r.sy);
        ctx.drawImage(cv, bx, by, bw, bh, -A + bx, -A + BODY + by, bw, bh);
        ctx.restore();
        if (r.edge) { ctx.fillStyle = '#1a141c'; ctx.fillRect(Math.round(X + (bx - A) * r.sx), Y - BODY - 1, Math.round(bw * r.sx), 2); } // edge-on: a thin dark slab
      }
      if (look.ghost) ctx.globalAlpha = 1;
    },
    // One vehicle from the race: v = { car, rig, baked, anim }. Poses it, turns it to its attitude, draws it at its
    // display heading with this frame's look. A hulk keeps the pose of the moment it was wrecked (anim time frozen).
    // A damaged car starts its built damage baking (if its rig has any; off the main thread) and shows it once it is in.
    drawVehicle(ctx, v, x, y, t, tumble = null) {
      const { car, rig, baked, anim } = v, look = lookOf(anim, mine);
      if (!look.tint && car.status) look.tint = carTint(car, t); // a weapon's mark on the body itself (the EMP's blue)
      ensureTilts(rig, baked);
      const items = rig.pose(anim, car, anim.hulk ? anim.t : t);
      if (look.stage) { ensureDamage(rig, baked); look.built = applyDamage(items, rig, baked, look.stage, anim); }
      look.tone = toneOf(rig.key);
      applyAttitude(items, rig, anim, baked);
      drawer.blit(ctx, baked, items, drawHeading(anim, car), x, y, tumble, look);
    },
    // A trailer (or anything else drawn as its own composite) with its vehicle's look: flash, char, hulk, blink, drop-in.
    lookFor: (anim, rig = null) => { lookOf(anim, towed); towed.roll = null; towed.tone = rig ? toneOf(rig.key) : DEFAULT_TONE; return towed; },
  };
  return drawer;
}

// Baked frames (bake.js) as canvases, for sprites drawn whole: props, crates, mines, saws.
export function framesToCanvases(frames) {
  return frames.map(f => {
    const c = document.createElement('canvas');
    c.width = f.w; c.height = f.h;
    const g = c.getContext('2d'), id = g.createImageData(f.w, f.h);
    new Uint32Array(id.data.buffer).set(f.px);
    g.putImageData(id, 0, 0);
    return { canvas: c, ox: f.ox, oy: f.oy };
  });
}
