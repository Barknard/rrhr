import { prepareModel, bakeFrame } from '../../render/voxel/bake.js';
import { builtOf } from './index.js';
import { builtJobs, hangVariant, bakedVariants, variantMap } from './built.js';
import { defineKind, later, transferOf, PRIO } from '../rigs/baker.js';

// Built damage (pass 2) baked off the main thread, then swapped into the pose. Nothing here ever lengthens the
// race-start freeze: the one background baker (rigs/baker.js) queues it in its worker as soon as the grid is known,
// after the base and tilt sprites; ensureDamage(), called once a car drops below stage 1, moves that rig's bake to the
// front of the queue and returns at once; until the frames arrive the car shows the scorch only. Where workers fail
// it bakes a step at a time on this thread inside a small budget per drawn frame (stepDamageBake).
//
// On the baked rig: baked.damage = { set, stages, hangN, pivot, centre, lift, ready: { name: true }, jobs, ms }.
// Sets it adds: `${set}~${stage}` (a damaged body), `${set}~${stage}^up|^dn` (its pitched copies, if tilt is on),
// `${set}~hang` (the hanging part, one variant per swing angle).

export function startDamageBake(rig, baked) {
  if (baked.damage) return baked.damage;
  const built = builtOf(rig.key);
  if (!built) return null;
  const { set, jobs } = builtJobs(rig, built);
  const stages = [...new Set(jobs.filter(j => /~\d$/.test(j.name)).map(j => +j.name.slice(-1)))];
  baked.damage = { set, stages, hangN: built.hang?.angles.length ?? 0, hangFrom: built.hang?.from ?? 9, pivot: built.hang?.pivot ?? null,
    bodyN: built.variants ? bakedVariants(rig, built).length : 1, vmap: built.variants ? variantMap(rig, built) : null, // a leaning body (built.variants)
    centre: null, lift: 0, ready: {}, jobs: jobs.map(j => ({ ...j, k: 0, prep: null, frames: [] })), ms: 0 };
  return baked.damage;
}

function finish(D, baked, job) {
  if (job.variant === undefined) { baked.sets[job.name] = [job.frames]; D.ready[job.name] = true; return; }
  (baked.sets[job.name] ??= [])[job.variant] = job.frames;
  if (baked.sets[job.name].filter(Boolean).length === (/~hang$/.test(job.name) ? D.hangN : D.bodyN)) D.ready[job.name] = true;
}

// Bakes damage headings until budgetMs is spent (at least one step). Returns true when nothing is left.
export function stepDamageBake(rig, baked, budgetMs = 1.5, now = () => performance.now()) {
  const D = startDamageBake(rig, baked);
  if (!D || !D.jobs.length) return true;
  const t0 = now(), headings = baked.headings ?? 32;
  do {
    const job = D.jobs[0];
    if (!job.prep) {
      if (!job.built) {
        job.built = job.model();
        if (!D.centre && /~\d$/.test(job.name)) D.centre = [(job.built.size[0] - 1) / 2, (job.built.size[1] - 1) / 2];
        if (job.built.lift) D.lift = job.built.lift;
      } else job.prep = prepareModel(job.built);
    } else {
      job.frames.push(bakeFrame(job.prep, job.k++, headings));
      if (job.k === headings) { finish(D, baked, job); D.jobs.shift(); }
    }
  } while (D.jobs.length && now() - t0 < budgetMs);
  D.ms += now() - t0;
  return !D.jobs.length;
}

// What the worker sent back: { centre, lift, sets: { name: frames | [frames per variant] } }.
export function installDamage(rig, baked, { centre, lift, sets }) {
  const D = startDamageBake(rig, baked);
  D.jobs = []; D.centre = centre; D.lift = lift;
  for (const [name, frames] of Object.entries(sets)) {
    baked.sets[name] = Array.isArray(frames[0]) ? frames : [frames]; // per variant (a hanging part, a leaning body) or one body
    D.ready[name] = true;
  }
}

// Every drawn frame of a damaged car: its bake goes to the front of the background baker's queue (once), or steps
// here where there is no worker. Returns true once everything is in. Never waits.
export function ensureDamage(rig, baked, budgetMs = 1.5) {
  if (!builtOf(rig.key)) return true;
  return later('damage', rig, baked, budgetMs, PRIO.shown);
}

// The damage job of the one background baker (rigs/baker.js). In the worker: { centre, lift, sets }, every frame's
// buffers transferred.
defineKind('damage', {
  needed: rig => !!builtOf(rig.key),
  done: baked => !!baked?.damage && !baked.damage.jobs.length,
  step: (rig, baked, budgetMs) => stepDamageBake(rig, baked, budgetMs),
  install: installDamage,
  bake(rig, headings) {
    const baked = bakeDamageNow(rig, { headings, sets: {} }), D = baked.damage, sets = {}, transfer = [];
    if (!D) return { out: { centre: null, lift: 0, sets }, transfer };
    for (const name of Object.keys(D.ready)) {
      const v = baked.sets[name];
      if (/~hang$/.test(name) || v.length > 1) { sets[name] = v; for (const f of v) transfer.push(...transferOf(f)); } // several variants: all of them
      else { sets[name] = v[0]; transfer.push(...transferOf(v[0])); }
    }
    return { out: { centre: D.centre, lift: D.lift, sets }, transfer };
  },
});

// All at once (the worker, the sheet tool, tests).
export function bakeDamageNow(rig, baked) { while (!stepDamageBake(rig, baked, Infinity)); return baked; }

// Swaps the pose's body for the damaged body of the car's stage (the newest one baked at or under it) and adds the
// hanging part, in place. Returns true when a built body is shown (the char then runs lighter: stages.js withBuilt).
// stage: 0..3, or 4 for the hulk (it shows stage 3's body). The hanging part's item is reused (no allocation).
export function applyDamage(items, rig, baked, stage, anim) {
  const D = baked.damage;
  if (!D || stage < 1) return false;
  let s = 0;
  for (const k of D.stages) if (k <= stage && D.ready[`${D.set}~${k}`]) s = k;
  if (!s) return false;
  const body = items.find(it => it.set === D.set);
  if (!body) return false;
  body.base = D.set; body.set = `${D.set}~${s}`;
  if (D.vmap) body.variant = D.vmap[body.variant ?? 0]; // the nearest lean baked
  if (s >= D.hangFrom && D.ready[`${D.set}~hang`] && D.centre) {
    const h = (D.hangItem ??= { set: `${D.set}~hang`, variant: 0, ox: 0, oy: 0, oz: 0 });
    h.variant = hangVariant(anim, D.hangN);
    h.ox = (body.ox ?? 0) + D.pivot[0] - D.centre[0]; h.oy = (body.oy ?? 0) + D.pivot[1] - D.centre[1]; h.oz = body.oz ?? 0;
    items.push(h);
  }
  return true;
}
