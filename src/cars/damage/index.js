import { createAnim } from '../anim.js';
import { charTone } from '../../render/voxel/damageMask.js';
import grinder from './grinder.js';
import widowmaker from './widowmaker.js';
import boneshaker from './boneshaker.js';
import hellwheel from './hellwheel.js';
import skimmer from './skimmer.js';
import nullHalo from './nullHalo.js';
import hogHitch from './hogHitch.js';
import stomper from './stomper.js';
import gravedigger from './gravedigger.js';
import rattler from './rattler.js';
import lastRide from './lastRide.js';
import afterburner from './afterburner.js';
import demoDerrick from './demoDerrick.js';
import whirlybird from './whirlybird.js';
import slaghog from './slaghog.js';

// Every vehicle's damage, one small module each (src/cars/damage/<key>.js, the format in docs/cars/ADDING-CAR-DAMAGE.md):
//   engine  [ox, oy] vehicle voxels (+x nose, +y right): where the damage smoke rises (from the top of the body there)
//           and where the char starts (a hot spot on the first charred set)
//   char    { setName: { seed?, scale?, grain?, hot?: [{ at: [x, y, z] model voxels, r, k }] } }: the part sets that
//           char. Sets not named never char (wheels, spinners, legs, riders).
//   tone    'soot' (default) or 'ash' (near-black paint: burns lighter than the paint, so it still shows)
//   built   pass 2, optional: { set, tilt, stages: { 1..3: [rules] }, hang } (cars/damage/built.js)
export const DAMAGE = {
  grinder, widowmaker, boneshaker, hellwheel, skimmer, nullHalo, hogHitch,
  stomper, gravedigger, rattler, lastRide, afterburner, demoDerrick, whirlybird,
  slaghog,
};

const tones = new Map();
export function toneOf(key) {
  if (!tones.has(key)) tones.set(key, charTone(DAMAGE[key]?.tone ?? 'soot', DAMAGE[key]?.toneOver));
  return tones.get(key);
}

const mainSet = def => Object.keys(def?.char ?? {})[0] ?? null;

// The rig's rest pose (a parked stand-in car), for where each part sits. Cached per rig.
const rests = new WeakMap();
export function restPose(rig) {
  if (!rests.has(rig)) {
    const car = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, prevInput: { throttle: 0, steer: 0 }, stats: {} };
    const anim = createAnim();
    anim.prevH = 0;
    rests.set(rig, rig.pose(anim, car, 0));
  }
  return rests.get(rig);
}

// The engine's top surface on the first charred set, in that model's voxels: [x, y, zTop], and its height above the
// vehicle's ground point. model0: that set's variant 0 (already built by whoever asks).
export function engineSpot(rig, model0) {
  const def = DAMAGE[rig.key], set = mainSet(def);
  if (!def?.engine || !set) return null;
  const it = restPose(rig).find(i => i.set === set) ?? {}, [sx, sy] = model0.size;
  const mx = Math.round(def.engine[0] - (it.ox ?? 0) + (sx - 1) / 2), my = Math.round(def.engine[1] - (it.oy ?? 0) + (sy - 1) / 2);
  let zt = -1;
  for (const v of model0.voxels) if (Math.abs(v.x - mx) <= 1 && Math.abs(v.y - my) <= 1 && v.z > zt) zt = v.z;
  if (zt < 0) zt = Math.round(model0.size[2] / 2);
  return { at: [mx, my, zt], above: zt + Math.round(it.oz ?? 0) + 1 };
}

// The noise options for one part set, or null when it does not char. The first charred set gets the engine hot spot.
export function charOptions(rig, name, model0) {
  const def = DAMAGE[rig.key], o = def?.char?.[name];
  if (!o) return null;
  const opts = { seed: o.seed ?? 7, scale: o.scale ?? 4.5, grain: o.grain ?? 0.15, hot: [...(o.hot ?? [])] };
  if (name === mainSet(def)) {
    const e = engineSpot(rig, model0);
    if (e) { opts.hot.push({ at: e.at, r: def.engineR ?? 6, k: 0.4 }); rig.damageVent ??= { ox: def.engine[0], oy: def.engine[1], oz: e.above }; }
  }
  return opts;
}

export const builtOf = key => DAMAGE[key]?.built ?? null;
