import { prepareModel, bakeFrame } from '../../render/voxel/bake.js';
import { PITCH_STEP } from '../anim.js';
import { makePart } from './rig.js';

// Body attitude for the rigs: the body set baked again nose-up and nose-down (PITCH_STEP each way), and a pass over a
// pose's items that swaps the body for its pitched sprite and turns every other part's offset about the same pivot.
// A rig opts in with
//   tilt: { body: 'body', pz: 6, unsprung: ['rear', 'front'], fixed: [] }
// body: the set that pitches (one variant); pz: the pivot height in that model's own voxels (the axle line);
// unsprung: sets that stay with the ground (wheels, legs, tracks, skirts): they follow the slope and the flight path
// but not the body's dive and squat, and droop in the air; fixed: sets placed in the world, never turned (the ball).
// Everything else rides on the body. A rig without `tilt` is drawn as before.
//
// Cost: two more variants of one set (32 headings each). They never lengthen the race-start freeze: ensureTilts()
// bakes them in a worker (tiltWorker.js) and, where workers fail, a heading or so per frame on this thread
// (stepTiltBake). A pitched body is used only once all its headings are in; until then the car is drawn level.
export const TILT_STEPS = [1, -1];
const DROOP_VOX = 2;               // voxels wheels and legs hang below the body at full droop
export const tiltName = (set, step) => `${set}${step > 0 ? '^up' : '^dn'}`;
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

// The work list for a rig's tilt variants, kept on the baked rig: baked.tilt = { jobs, ready: { name: true } }.
export function startTiltBake(rig, baked, headings = baked.headings ?? 32) {
  if (!rig.tilt || baked.tilt) return baked.tilt ?? null;
  const set = rig.sets[rig.tilt.body], jobs = [];
  if (!set || set.variants !== 1) return (baked.tilt = { jobs, ready: {}, lift: 0 });
  baked.tilt = { jobs, ready: {}, lift: 0, ms: 0 };
  for (const step of TILT_STEPS) jobs.push({ name: tiltName(rig.tilt.body, step), step, k: 0, headings, prep: null, frames: [] });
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

// The frames a worker sent back (tiltWorker.js), put where applyAttitude looks for them.
export function installTilts(baked, { lift, sets }) {
  baked.tilt = { jobs: [], ready: {}, lift, ms: 0 };
  for (const [name, frames] of Object.entries(sets)) { baked.sets[name] = [frames]; baked.tilt.ready[name] = true; }
}

// Called every drawn frame per vehicle: starts the bake once, off the main thread when it can. Returns true when ready.
const pending = new WeakMap(); // baked -> 'worker' | 'steps'
export function ensureTilts(rig, baked, budgetMs = 1.5) {
  if (!rig.tilt || (baked.tilt && !baked.tilt.jobs.length)) return true;
  const mode = pending.get(baked);
  if (mode === 'worker') return false;
  if (mode === 'steps') return stepTiltBake(rig, baked, budgetMs);
  if (typeof Worker === 'undefined') { pending.set(baked, 'steps'); return false; }
  pending.set(baked, 'worker');
  const onThread = () => { pending.set(baked, 'steps'); };
  try {
    const worker = new Worker(new URL('./tiltWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { worker.terminate(); if (e.data?.sets) { installTilts(baked, e.data); pending.delete(baked); } else onThread(); };
    worker.onerror = () => { worker.terminate(); onThread(); };
    worker.postMessage({ key: rig.key, headings: baked.headings ?? 32 });
  } catch { onThread(); }
  return false;
}

// All at once (the sheet tool, tests, the showroom).
export function bakeTilts(rig, baked) { while (!stepTiltBake(rig, baked, Infinity)); return baked; }

// Turns a pose to the animation's attitude, in place (pose() returns fresh items each frame). The pitched body is used
// only once all its headings are baked, and the other parts turn only when it is, so they always agree.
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
  const sa = bodyStep * PITCH_STEP, ga = groundStep * PITCH_STEP;
  const px = body?.ox ?? 0, pz = (body?.oz ?? 0) + (T.pz ?? 6);
  const cs = Math.cos(sa), ss = Math.sin(sa), cg = Math.cos(ga), sg = Math.sin(ga);
  for (const it of items) {
    if (fixed.includes(it.set)) continue;
    if (it === body) {
      if (bodyStep) { it.set = tiltName(bset, bodyStep); it.oz = (it.oz ?? 0) - (bset === T.body ? baked.tilt.lift : baked.damage.lift); }
      continue;
    }
    const low = unsprung.includes(it.set), c = low ? cg : cs, s = low ? sg : ss;
    if (low ? groundStep : bodyStep) {
      const u = (it.ox ?? 0) - px, w = (it.oz ?? 0) - pz;
      it.ox = px + u * c - w * s; it.oz = pz + u * s + w * c;
    }
    if (low && droop) it.oz = (it.oz ?? 0) - droop;
  }
  return items;
}
