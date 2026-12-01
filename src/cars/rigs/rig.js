import { bakeModel } from '../../render/voxel/bake.js';
import { damageRanks, markDamage, rawField } from '../../render/voxel/damageMask.js';
import { charOptions, DAMAGE } from '../damage/index.js';

// A vehicle rig is { key, sets: { name: partSet }, pose(anim, car, t) -> items, extras?(anim, car, t) }.
// A part set is a model baked at every heading for each of its variants (spin phases, gait phases,
// lean steps...). pose() says which parts to draw where; composeParts() z-buffers them together.
const TAU = 2 * Math.PI;
export const SPIN_PHASES = 12;
export const BLUR_RATE = 20; // rad/s: above this a spinner shows its motion-blur frames

export function headingIndex(h, n = 32) {
  const k = Math.round((h / TAU) * n) % n;
  return k < 0 ? k + n : k + 0; // + 0 turns -0 into 0
}

// make(variantIndex) -> model
export const partSet = (make, variants = 1) => ({ make, variants });

// A part that spins (wheels, saws, fans): make(phase, blur) -> model. Its pattern repeats every `period`
// radians, so 12 phases cover a full turn; variants 12 and 13 are motion-blur frames. id: what makes it (parts.js
// tyre(4.5, 3)): two rigs with the same id get the same sprites, so they are baked once and shared (bakeRig).
export const spinner = (make, period, id = null) => ({
  variants: SPIN_PHASES + 2, period, id,
  make: v => (v < SPIN_PHASES ? make((v * period) / SPIN_PHASES, false) : make(((v - SPIN_PHASES) * period) / 2, true)),
});

export function spinVariant(angle, rate, period, t) {
  if (Math.abs(rate) > BLUR_RATE) return SPIN_PHASES + (Math.floor(t * 30) & 1);
  const k = Math.floor((angle / period) * SPIN_PHASES) % SPIN_PHASES;
  return k < 0 ? k + SPIN_PHASES : k;
}

// One variant of a part set, as the baker gets it: a set that chars (cars/damage/<key>.js `char`) carries the char
// mask, a damage value on every voxel (damageMask.js), ranked against its variant 0 so every lean or swing sprite
// shares one scorch. Used by the race bake, the tilt bake and the built-damage bake alike.
const charred = new Map(); // `${rig.key}/${set}` -> { opts, ranks } | null
export function charOf(rig, name, model0 = null) {
  const k = `${rig.key}/${name}`;
  if (!charred.has(k)) {
    const m0 = model0 ?? rig.sets[name].make(0), opts = charOptions(rig, name, m0);
    const raw = opts && rawField(m0.voxels, opts);
    charred.set(k, opts ? { opts, ranks: damageRanks(m0, opts, raw), raw0: model0 ? raw : null } : null);
  }
  return charred.get(k);
}
export function makePart(rig, name, v = 0) {
  const m = rig.sets[name].make(v), ch = charOf(rig, name, v === 0 ? m : null);
  if (!ch) return m;
  const raw = v === 0 ? ch.raw0 : null; // variant 0's field was just worked out for the ranking: use it once
  ch.raw0 = null;
  return markDamage(m, ch.opts, ch.ranks, raw);
}

// The race's and the menus' rig bakes, one per rig and heading count: `${key}@${headings}` -> { sets, headings }.
// bakeRig bakes on this thread (the tools, the tests, and the game where there is no worker); the game itself bakes
// through the one background baker (baker.js), which puts its frames here (installRig) and lets go of the bakes
// nobody shows any more (dropRig). A spinner set with an id (spinner(), parts.js tyre) that never chars is shared:
// every rig with the same tyre at the same heading count draws the same frames, baked once.
const cache = new Map(), rigOf = new Map();
export const bakeStats = { rigs: 0 }; // rigs baked on this thread by bakeRig (the one-baker guard counts them)
const cacheKey = (rig, headings) => `${rig.key}@${headings}`;
export const shareId = (rig, name) => (rig.sets[name]?.id && !DAMAGE[rig.key]?.char?.[name] ? rig.sets[name].id : null);

// The frames of a shared spinner already baked at this heading count by any rig in the cache, or null.
export function sharedSet(id, headings, own = null) {
  if (!id) return null;
  if (own) for (const [name, frames] of Object.entries(own.sets)) if (own.rig && shareId(own.rig, name) === id) return frames;
  for (const [k, baked] of cache) {
    if (baked.headings !== headings) continue;
    const rig = rigOf.get(k);
    for (const name of Object.keys(rig.sets)) if (shareId(rig, name) === id && baked.sets[name]) return baked.sets[name];
  }
  return null;
}

// One part set baked: its frames for every variant, at every heading.
export function bakeSet(rig, name, headings = 32) {
  const out = [];
  for (let v = 0; v < rig.sets[name].variants; v++) out.push(bakeModel(makePart(rig, name, v), headings));
  return out;
}

export function bakeRig(rig, headings = 32) {
  const key = cacheKey(rig, headings);
  if (!cache.has(key)) {
    const sets = {}, own = { rig, sets };
    for (const name of Object.keys(rig.sets)) sets[name] = sharedSet(shareId(rig, name), headings, own) ?? bakeSet(rig, name, headings);
    cache.set(key, { sets, headings }); rigOf.set(key, rig);
    bakeStats.rigs++;
  }
  return cache.get(key);
}

// The bake if it is in, else null (never bakes).
export const bakedRig = (rig, headings = 32) => cache.get(cacheKey(rig, headings)) ?? null;

// A bake made elsewhere (the background baker): sets = { name: [frames per variant] }, in rig.sets order.
export function installRig(rig, headings, sets) {
  const key = cacheKey(rig, headings);
  if (!cache.has(key)) {
    const ordered = {};
    for (const name of Object.keys(rig.sets)) ordered[name] = sets[name];
    cache.set(key, { sets: ordered, headings }); rigOf.set(key, rig);
  }
  return cache.get(key);
}

// Lets a bake go (its frames, its tilt and damage sets with it). A later bakeRig bakes it again.
export function dropRig(rig, headings = 32) {
  const key = cacheKey(rig, headings), baked = cache.get(key);
  cache.delete(key); rigOf.delete(key);
  if (baked && rig.baked === baked) rig.baked = null;
}

// items: { set, variant = 0, ox, oy, oz = 0, dh = 0, dz = 0 } in voxels, vehicle space (+x = nose, +z = up).
export function composeParts(comp, baked, items, heading, headings = baked.headings ?? 32) {
  // Part offsets turn by the heading the body sprite was snapped to, not the true one. Otherwise a wheel
  // or saw slides 2 to 3 px against the body between snaps and jumps back when the sprite changes.
  const snapped = (headingIndex(heading, headings) * TAU) / headings, c = Math.cos(snapped), s = Math.sin(snapped);
  for (const it of items) {
    const frames = baked.sets[it.set][it.variant ?? 0];
    const ox = it.ox ?? 0, oy = it.oy ?? 0, oz = it.oz ?? 0;
    const rx = ox * c - oy * s, ry = ox * s + oy * c;
    comp.put(frames[headingIndex(heading + (it.dh ?? 0), headings)], rx - ry, (rx + ry) / 2 - oz, rx + ry + oz + (it.dz ?? 0));
  }
}
