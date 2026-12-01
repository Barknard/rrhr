import { prepareModel, bakeFrame } from '../../render/voxel/bake.js';
import { PITCH_STEP } from '../anim.js';
import { makePart } from './rig.js';
import { defineKind, later, transferOf } from './baker.js';

// Body attitude for the rigs: the body set baked again nose-up and nose-down (PITCH_STEP each way) and rolled out of a
// corner to either side (ROLL_STEP), and a pass over a pose's items that swaps the body for its pitched or rolled sprite
// and turns every other part's offset about the same pivot. The wheels never move with the body's roll: they stay
// in their arches (Eddie 2026-12-01: "when i turn, the wheels look like they are out of place on the cars").
// A rig opts in with
//   tilt: { body: 'body', pz: 6, unsprung: ['rear', 'front'], fixed: [] }
// body: the set that pitches (one variant); pz: the pivot height in that model's own voxels (the axle line);
// unsprung: sets that stay with the ground (wheels, legs, tracks, skirts): they follow the slope and the flight path
// but not the body's dive and squat, and droop in the air; fixed: sets placed in the world, never turned (the ball).
// Everything else rides on the body. roll: the angle the body rolls out of a hard corner (default ROLL_STEP), or false
// for none (the Null Halo sways instead, parts.js bodyOffset). A part that hangs from the body by a chain (the Derrick's
// links) carries `tip` (where its chain meets the body, vehicle space, level) and `k` (0 at the free end, 1 at the
// tip): it follows the tip's pitch and roll by k, so the chain stays on its boom. A rig without `tilt` is drawn as before.
//
// Cost: four more variants of one set (32 headings each; two with roll: false). They never lengthen the race-start
// freeze: the one background baker (baker.js) bakes them in its worker, queued as soon as the grid is known, and,
// where workers fail, a heading or so per frame on this thread (stepTiltBake). A pitched body is used only once all
// its headings are in; until then the car is drawn level.
export const TILT_STEPS = [1, -1];
export const ROLL_STEP = 0.2;      // rad the body rolls out of a hard corner (anim.rollStep: +1 = its top toward -y)
const DROOP_VOX = 2;               // voxels wheels and legs hang below the body at full droop
export const tiltName = (set, step) => `${set}${step > 0 ? '^up' : '^dn'}`;
export const rollName = (set, step) => `${set}${step > 0 ? '^rp' : '^rn'}`;
export const rollAngle = T => (typeof T.roll === 'number' ? T.roll : ROLL_STEP);
const pad = model => Math.ceil(model.size[0] * 0.5 * Math.sin(PITCH_STEP)) + 1; // keeps a dipped nose above z = 0

// The model turned nose-up by `angle` (radians) about its x/y centre at height pz, lifted by `lift` voxels so nothing
// drops below z = 0. Like builder.transform (inverse lookup, so no holes; the x box rebuilt symmetric about the pivot so
// the baker's anchor stays put) but on a dense grid: a body is turned in a few ms.
export function pitchModel(model, angle, pz, lift = pad(model)) {
  const [sx, sy, sz] = model.size, cx = (sx - 1) / 2, grid = new Int32Array(sx * sy * sz).fill(-1);
  model.voxels.forEach((v, i) => { grid[(v.z * sy + v.y) * sx + v.x] = i; });
  const c = Math.cos(angle), s = Math.sin(angle);
  let hx = 0, zmax = 0;
  for (const v of model.voxels) {
    const u = v.x - cx, w = v.z - pz;
    hx = Math.max(hx, Math.abs(u * c - w * s));
    zmax = Math.max(zmax, u * s + w * c + pz + lift);
  }
  hx = Math.ceil(hx + 0.5);
  const nx = 2 * hx + 1, nz = Math.ceil(zmax + 0.5) + 1, voxels = [], dv = model.dv ? [] : null;
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const u = x - hx, w = z - lift - pz; // inverse: turn back by -angle
    const ox = Math.round(u * c + w * s + cx), oz = Math.round(-u * s + w * c + pz);
    if (ox < 0 || oz < 0 || ox >= sx || oz >= sz) continue;
    for (let y = 0; y < sy; y++) {
      const i = grid[(oz * sy + y) * sx + ox];
      if (i >= 0) { const v = model.voxels[i]; voxels.push({ x, y, z, c: v.c, m: v.m }); if (dv) dv.push(model.dv[i]); }
    }
  }
  const out = { size: [nx, sy, nz], voxels, lift };
  if (dv) out.dv = Uint8Array.from(dv); // the char mask turns with it
  return out;
}

// The model rolled by `angle` (radians) about its long axis (x) through its y centre at height pz: a positive angle takes
// its top toward -y. Lifted by `lift` voxels so nothing drops below z = 0; the y box is rebuilt about the same centre,
// so the baker's anchor stays put and the wheels drawn round it stay in their arches. As pitchModel, on a dense grid.
export function rollModel(model, angle, pz, lift = Math.ceil(model.size[1] * 0.5 * Math.sin(Math.abs(angle))) + 1) {
  const [sx, sy, sz] = model.size, cy = (sy - 1) / 2, grid = new Int32Array(sx * sy * sz).fill(-1);
  model.voxels.forEach((v, i) => { grid[(v.z * sy + v.y) * sx + v.x] = i; });
  const c = Math.cos(angle), s = Math.sin(angle);
  let hy = 0, zmax = 0;
  for (const v of model.voxels) {
    const u = v.y - cy, w = v.z - pz;
    hy = Math.max(hy, Math.abs(u * c - w * s));
    zmax = Math.max(zmax, u * s + w * c + pz + lift);
  }
  const ny = 2 * Math.ceil(hy + 0.5) + (sy % 2), my = (ny - 1) / 2; // the same parity as sy: the same centre
  const nz = Math.ceil(zmax + 0.5) + 1, voxels = [], dv = model.dv ? [] : null;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) {
    const u = y - my, w = z - lift - pz; // inverse: turn back by -angle
    const oy = Math.round(u * c + w * s + cy), oz = Math.round(-u * s + w * c + pz);
    if (oy < 0 || oz < 0 || oy >= sy || oz >= sz) continue;
    for (let x = 0; x < sx; x++) {
      const i = grid[(oz * sy + oy) * sx + x];
      if (i >= 0) { const v = model.voxels[i]; voxels.push({ x, y, z, c: v.c, m: v.m }); if (dv) dv.push(model.dv[i]); }
    }
  }
  const out = { size: [sx, ny, nz], voxels, lift };
  if (dv) out.dv = Uint8Array.from(dv); // the char mask turns with it
  return out;
}

// The work list for a rig's tilt variants, kept on the baked rig: baked.tilt = { jobs, ready: { name: true } }.
export function startTiltBake(rig, baked, headings = baked.headings ?? 32) {
  if (!rig.tilt || baked.tilt) return baked.tilt ?? null;
  const set = rig.sets[rig.tilt.body], jobs = [];
  if (!set || set.variants !== 1) return (baked.tilt = { jobs, ready: {}, lift: 0 });
  baked.tilt = { jobs, ready: {}, lift: 0, rollLift: 0, ms: 0 };
  for (const step of TILT_STEPS) jobs.push({ name: tiltName(rig.tilt.body, step), step, k: 0, headings, prep: null, frames: [] });
  if (rig.tilt.roll !== false) for (const step of TILT_STEPS) jobs.push({ name: rollName(rig.tilt.body, step), step, roll: true, k: 0, headings, prep: null, frames: [] });
  return baked.tilt;
}

// Bakes tilt headings until `budgetMs` is spent (at least one heading). Returns true when nothing is left.
export function stepTiltBake(rig, baked, budgetMs = 2, now = () => performance.now()) {
  const T = startTiltBake(rig, baked);
  if (!T || !T.jobs.length) return true;
  const t0 = now();
  do {
    const job = T.jobs[0];
    if (!job.prep) { // building, turning and preparing the model are a step each; then the headings one by one
      if (!job.model) job.model = T.source ??= makePart(rig, rig.tilt.body, 0);
      else if (!job.turned && job.roll) { job.turned = rollModel(job.model, job.step * rollAngle(rig.tilt), rig.tilt.pz ?? 6); T.rollLift = job.turned.lift; }
      else if (!job.turned) { job.turned = pitchModel(job.model, job.step * PITCH_STEP, rig.tilt.pz ?? 6); T.lift = job.turned.lift; }
      else job.prep = prepareModel(job.turned);
    } else {
      job.frames.push(bakeFrame(job.prep, job.k++, job.headings));
      if (job.k === job.headings) { baked.sets[job.name] = [job.frames]; T.ready[job.name] = true; T.jobs.shift(); }
    }
  } while (T.jobs.length && now() - t0 < budgetMs);
  T.ms += now() - t0;
  if (!T.jobs.length) T.source = null;
  return !T.jobs.length;
}

// The frames the worker sent back (the 'tilt' kind below), put where applyAttitude looks for them.
export function installTilts(baked, { lift, rollLift = 0, sets }) {
  baked.tilt = { jobs: [], ready: {}, lift, rollLift, ms: 0 };
  for (const [name, frames] of Object.entries(sets)) { baked.sets[name] = [frames]; baked.tilt.ready[name] = true; }
}

// Called every drawn frame per vehicle: queues the bake once on the background baker, or steps it here where there
// is no worker. Returns true when ready.
export function ensureTilts(rig, baked, budgetMs = 1.5) {
  if (!rig.tilt) return true;
  return later('tilt', rig, baked, budgetMs);
}

// The tilt job of the one background baker (baker.js). In the worker: { lift, rollLift, sets: { name: frames } },
// pixel buffers transferred.
defineKind('tilt', {
  needed: rig => !!rig.tilt,
  done: baked => !!baked?.tilt && !baked.tilt.jobs.length,
  step: (rig, baked, budgetMs) => stepTiltBake(rig, baked, budgetMs),
  install: (rig, baked, out) => installTilts(baked, out),
  bake(rig, headings) {
    if (!rig.tilt) return { out: { lift: 0, rollLift: 0, sets: {} }, transfer: [] };
    const baked = bakeTilts(rig, { headings, sets: {} }), sets = {}, transfer = [];
    for (const [name, [frames]] of Object.entries(baked.sets)) { sets[name] = frames; transfer.push(...transferOf(frames)); }
    return { out: { lift: baked.tilt.lift, rollLift: baked.tilt.rollLift, sets }, transfer };
  },
});

// All at once (the sheet tool, tests, the showroom).
export function bakeTilts(rig, baked) { while (!stepTiltBake(rig, baked, Infinity)); return baked; }

// Turns a pose to the animation's attitude, in place (pose() returns fresh items each frame). The pitched body is used
// only once all its headings are baked, and the other parts turn only when it is, so they always agree. The body rolls
// out of a corner (anim.rollStep) only while it is not pitched, one baked attitude at a time; the parts riding on it
// turn about the same long axis; the unsprung parts (wheels, legs, tracks, skirts) and the fixed ones stay put.
export function applyAttitude(items, rig, anim, baked) {
  const T = rig.tilt;
  if (!T || !items.length) return items;
  const droop = anim.droop * DROOP_VOX, unsprung = T.unsprung ?? [], fixed = T.fixed ?? [];
  // the body item: the tilt set, or a built damaged body standing in for it (cars/damage/bake.js sets it.base); a
  // damaged body pitches only if its own pitched sprites were baked, else the whole car stays level, so parts agree
  const body = items.find(it => (it.base ?? it.set) === T.body), bset = body?.set ?? T.body;
  const ready = baked.tilt?.ready ?? {}, built = baked.damage?.ready ?? {};
  const has = n => ready[n] || built[n];
  const bodyStep = body && has(tiltName(bset, anim.tiltStep)) ? anim.tiltStep : 0;
  const groundStep = body && has(tiltName(bset, anim.groundStep)) ? anim.groundStep : 0;
  const rollStep = body && !bodyStep && anim.rollStep && ready[rollName(bset, anim.rollStep)] ? anim.rollStep : 0;
  const sa = bodyStep * PITCH_STEP, ga = groundStep * PITCH_STEP, ra = rollStep * rollAngle(T);
  const px = body?.ox ?? 0, py = body?.oy ?? 0, pz = (body?.oz ?? 0) + (T.pz ?? 6);
  const cs = Math.cos(sa), ss = Math.sin(sa), cg = Math.cos(ga), sg = Math.sin(ga), cr = Math.cos(ra), sr = Math.sin(ra);
  // where a point riding on the body goes: pitched about the pivot, or rolled about the long axis
  const ride = (x, y, z) => {
    if (bodyStep) { const u = x - px, w = z - pz; return [px + u * cs - w * ss, y, pz + u * ss + w * cs]; }
    if (rollStep) { const u = y - py, w = z - pz; return [x, py + u * cr - w * sr, pz + u * sr + w * cr]; }
    return [x, y, z];
  };
  for (const it of items) {
    if (fixed.includes(it.set)) continue;
    if (it === body) {
      if (bodyStep) { it.set = tiltName(bset, bodyStep); it.oz = (it.oz ?? 0) - (bset === T.body ? baked.tilt.lift : baked.damage.lift); }
      else if (rollStep) { it.set = rollName(bset, rollStep); it.oz = (it.oz ?? 0) - baked.tilt.rollLift; }
      continue;
    }
    const low = unsprung.includes(it.set);
    if (low) {
      if (groundStep) {
        const u = (it.ox ?? 0) - px, w = (it.oz ?? 0) - pz;
        it.ox = px + u * cg - w * sg; it.oz = pz + u * sg + w * cg;
      }
      if (it.tip && (bodyStep || rollStep)) { // a chain link: follows its boom tip by k
        const [tx, ty, tz] = it.tip, [ux, uy, uz] = ride(tx, ty, tz), k = it.k ?? 1;
        it.ox = (it.ox ?? 0) + k * (ux - tx); it.oy = (it.oy ?? 0) + k * (uy - ty); it.oz = (it.oz ?? 0) + k * (uz - tz);
      }
      if (droop) it.oz = (it.oz ?? 0) - droop;
    } else if (bodyStep || rollStep) [it.ox, it.oy, it.oz] = ride(it.ox ?? 0, it.oy ?? 0, it.oz ?? 0);
  }
  return items;
}
