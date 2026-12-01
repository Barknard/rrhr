import { editable, carve, strip, bend, cut, rotate, CAVITY } from './edits.js';
import { markDamageFrom, withD, fromD } from '../../render/voxel/damageMask.js';
import { pitchModel, TILT_STEPS, tiltName } from '../rigs/tilt.js';
import { PITCH_STEP } from '../anim.js';
import { charOf } from '../rigs/rig.js';

// Built damage (pass 2): a vehicle module's `built` turned into voxel models. Pure, no DOM; runs in the damage worker
// (rigs/bakeWorker.js, the one background baker) or, where workers fail, a step at a time on the main thread (bake.js).
//
// built: {
//   set:    the body set it edits (default: the rig's tilt body, else 'body'); it must have one variant
//   tilt:   true: each damaged body also gets the two pitched sprites (3x its memory); false (default): a car showing a
//           damaged body is drawn level (no dive, squat or ramp pitch) while it does
//   stages: { 1|2|3: [rule, ...] }: each stage is the stage before plus its rules; a stage with no rules shows the body
//           of the stage before (no memory). Rules run in order on the model's own voxels:
//             { remove: v => bool, inside?: v => colour|null }   cut voxels away; recolour what that lays open
//                                                                (default a dark cavity; null keeps its colour)
//             { bare: v => bool, paint?: v => bool, seed? }      paint stripped to bare metal on exposed paint voxels
//             { move: v => bool, to: v => [x, y, z] }            displace voxels (bend, crumple, sag)
//             { colour: v => bool, to: 0xRRGGBB, m? }            recolour (dead lamps, scorched glass)
//             { add: [[x, y, z, 0xRRGGBB, material?], ...] }     new voxels (what shows under a torn panel)
//             { edit: e => {} }                                  anything else, with edits.js (dent, scrape...)
//   variants: optional, for a body set with several variants (a lean): { from, make: (model, v) => model, bake? }. The
//           rules are written on variant `from` and run once; each variant is then made from that damaged body by make
//           (the rig's own lean, e.g. edits.js rotate about its pivot; voxel fields must ride along, so use rotate, not
//           builder.js transform). bake: the variants to bake (default all); the others show the nearest baked one
//           (variantMap). One damaged body per baked variant: the memory is that many bodies. No tilt, no hang with it.
//   hang:   optional, ONE part torn loose and swinging on anim.swing:
//           { from: stage, part: v => bool, pivot: [x, y, z], angles: [degrees...], tear?: v => colour|null }
//           cut from the body at `from` (and every later stage), rolled about the x axis through the pivot (where it
//           still hangs on) by each angle, one sprite per angle; tear recolours the part where it broke
// }
// Every voxel still as it was on the fresh body keeps its char value; what the damage laid bare never soots.

export function bodySetOf(rig, built) { return built.set ?? rig.tilt?.body ?? 'body'; }

export function applyRules(e, rules = []) {
  for (const r of rules) {
    if (r.remove) carve(e, r.remove, r.inside === undefined ? () => CAVITY : r.inside);
    else if (r.bare) strip(e, r.bare, r.paint ?? (() => true), r.seed ?? 4);
    else if (r.move) bend(e, r.move, r.to);
    else if (r.colour) for (const v of e.list()) { if (r.colour(v)) { v.c = r.to; if (r.m) v.m = r.m; else delete v.m; } }
    else if (r.add) for (const [x, y, z, c, m] of r.add) e.set(x, y, z, c, m);
    else if (r.edit) r.edit(e);
  }
  return e;
}

// The stages that get a body of their own (the ones with rules), in order.
export const builtStages = built => Object.keys(built.stages ?? {}).map(Number).filter(s => s >= 1 && s <= 3 && built.stages[s]?.length).sort((a, b) => a - b);

// What a built damage bakes, as a list of jobs { name, model: () => model, variants? }: one body per stage with rules
// (named `${set}~${stage}`), their pitched copies when tilt is on, and the hanging part's swing sprites (`${set}~hang`).
export function builtJobs(rig, built) {
  const set = bodySetOf(rig, built), hang = built.hang, stages = builtStages(built);
  if (hang && !stages.includes(hang.from)) { stages.push(hang.from); stages.sort((a, b) => a - b); } // the part leaves the body there
  let fresh = null, ranks = null, cur = null, done = 0, loose = null;
  const freshModel = () => {
    if (!fresh) {
      fresh = rig.sets[set].make(built.variants?.from ?? 0);
      ranks = charOf(rig, set)?.ranks ?? null; // a body that does not char gets no mask on its damaged copies either
    }
    return fresh;
  };
  // the body at stage s (cumulative), with its char values; builds the stages before it once, in order
  const models = {};
  const stageModel = s => {
    if (models[s]) return models[s];
    if (!cur) cur = editable(freshModel());
    for (const k of stages) {
      if (k <= done || k > s) continue;
      applyRules(cur, built.stages?.[k]);
      done = k;
      const e = editable(cur.done());
      if (hang && k >= hang.from) {
        const part = cut(e, hang.part);
        if (!loose) loose = part;
      }
      const m = e.done();
      models[k] = ranks ? markDamageFrom(m, fresh, ranks) : m;
    }
    return models[s];
  };
  const jobs = [];
  for (const s of stages) {
    if (built.variants) { // one job per variant, each leaned from the damaged body (its char values ride along)
      bakedVariants(rig, built).forEach((v, i) => jobs.push({ name: `${set}~${s}`, variant: i, model: () => { const m = fromD(built.variants.make(withD(stageModel(s)), v)); if (!ranks) delete m.dv; return m; } }));
      continue;
    }
    jobs.push({ name: `${set}~${s}`, model: () => stageModel(s) });
    if (built.tilt && rig.tilt) for (const step of TILT_STEPS) jobs.push({ name: tiltName(`${set}~${s}`, step), model: () => pitchModel(stageModel(s), step * PITCH_STEP, rig.tilt.pz ?? 6) });
  }
  if (hang) {
    // the part as it was on the body at its stage (char values and all), torn where it broke
    const looseModel = () => {
      if (!loose.ready) {
        if (ranks) markDamageFrom(loose, fresh, ranks);
        if (hang.tear) loose.voxels.forEach((v, i) => { const c = hang.tear(v); if (c != null) { v.c = c; delete v.m; if (loose.dv) loose.dv[i] = 255; } });
        loose = withD(loose); loose.ready = true;
      }
      return loose;
    };
    hang.angles.forEach((deg, i) => jobs.push({ name: `${set}~hang`, variant: i, model: () => {
      stageModel(hang.from);
      const m = fromD(rotate(looseModel(), { roll: (deg * Math.PI) / 180, pivot: hang.pivot }));
      if (!ranks) delete m.dv;
      return m;
    } }));
  }
  return { set, jobs };
}

// built.variants: the variants baked, and for every variant of the set the index of the nearest baked one.
export const bakedVariants = (rig, built) => built.variants.bake ?? [...Array(rig.sets[bodySetOf(rig, built)].variants).keys()];
export function variantMap(rig, built) {
  const vb = bakedVariants(rig, built);
  const from = built.variants.from ?? 0, near = (s, t, v) => Math.abs(s - v) - Math.abs(t - v) || Math.abs(s - from) - Math.abs(t - from); // a tie goes to the level one
  return [...Array(rig.sets[bodySetOf(rig, built)].variants).keys()].map(v => vb.reduce((b, s, i) => (near(s, vb[b], v) < 0 ? i : b), 0));
}

// Which swing sprite a hanging part shows: anim.swing -1..1 (braking throws it forward, throttle back) over its angles.
export const hangVariant = (anim, n) => Math.max(0, Math.min(n - 1, Math.round(((1 + (anim.swing ?? 0)) / 2) * (n - 1))));
