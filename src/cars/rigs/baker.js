import { bakeRig, bakedRig, bakeSet, installRig, dropRig, sharedSet, shareId } from './rig.js';

// The one background baker for the vehicles: ONE worker (bakeWorker.js) and one queue for every rig's base sprites,
// its tilt sprites (tilt.js) and its built-damage sprites (damage/bake.js). The frames come back with their buffers
// transferred and land where the race and the menus look for them. Nothing waits on the main thread:
//   rigsReady(rigs)   the race start: a promise for the base sprites (startScene waits on its LOADING card)
//   warmRace(rigs)    the grid is known (the VS screen): base sprites first, then tilt and damage, in the background
//   warm(rigs, prio)  the ride screen: the shown vehicle and its neighbours, ahead of the cursor
//   later(kind, ...)  every drawn frame of a car (ensureTilts, ensureDamage): queued once, or bumped up the queue
//   hold(group, rigs) what is kept: a bake no group holds any more is let go (rig.js dropRig)
// Where there is no Worker (the node tests, an old browser) or it fails, there is one on-thread fallback: tilt and
// damage step a little per drawn frame inside a budget (each kind's step), and base sprites bake when they are
// needed (bakeRig), as before. Identical spinner sets (the same tyre on several rigs) are baked once: a base job
// skips the sets the cache already holds (rig.js sharedSet) and they are filled in from there when it lands.
//
// A kind: { bake(rig, headings, msg) -> { out, transfer } (in the worker), install(rig, baked, out) (here), and for
//           tilt and damage: step(rig, baked, budgetMs) -> done (here, no worker), done(baked), needed(rig) }.
export const KINDS = {};
export const defineKind = (name, kind) => { KINDS[name] = kind; };
export const PRIO = { now: 5, shown: 4, soon: 3, near: 2, later: 1, idle: 0 };
export const bakerStats = { workers: 0, sent: 0, landed: 0, mode: null }; // the guard tests and the measure read this

export const transferOf = frames => frames.flatMap(f => [f.px.buffer, f.zb.buffer, ...(f.dm ? [f.dm.buffer] : [])]);

defineKind('base', {
  // Every set but the ones the main thread already has (skip); a set with the same id as one baked a moment ago in
  // this rig goes once (alias), as a buffer may be transferred only once.
  bake(rig, headings, { skip = [] }) {
    const sets = {}, alias = {}, transfer = [], byId = {};
    for (const name of Object.keys(rig.sets)) {
      if (skip.includes(name)) continue;
      const id = shareId(rig, name);
      if (id && byId[id]) { alias[name] = byId[id]; continue; }
      sets[name] = bakeSet(rig, name, headings);
      if (id) byId[id] = name;
      for (const frames of sets[name]) transfer.push(...transferOf(frames));
    }
    return { out: { sets, alias }, transfer };
  },
  install(rig, headings, { sets, alias }, shared) {
    const all = { ...shared, ...sets };
    for (const [name, from] of Object.entries(alias ?? {})) all[name] = all[from];
    return installRig(rig, headings, all);
  },
});

let worker = null, mode = null; // mode: null until first needed, then 'worker' or 'steps'
let queue = [], busy = null, seq = 0;
const jobs = new Map(); // `${kind}:${key}@${headings}` -> job
const groups = new Map(); // hold(): group -> Set of rigs
const jobId = (kind, rig, headings) => `${kind}:${rig.key}@${headings}`;

function workerMode() {
  if (mode) return mode === 'worker';
  mode = bakerStats.mode = 'steps';
  if (typeof Worker === 'undefined') return false;
  try {
    worker = new Worker(new URL('./bakeWorker.js', import.meta.url), { type: 'module' });
    bakerStats.workers++;
  } catch { worker = null; return false; }
  worker.onmessage = e => landed(e.data);
  worker.onerror = e => { e?.preventDefault?.(); fail(); };
  mode = bakerStats.mode = 'worker';
  return true;
}

// The worker is gone (a load error, a crash): everything left goes back to this thread. A race start that is waiting
// gets its base sprites baked here at once (the freeze it had before); tilt and damage step per frame again.
function fail() {
  try { worker?.terminate(); } catch { /* gone */ }
  worker = null; mode = bakerStats.mode = 'steps';
  const left = [...(busy ? [busy] : []), ...queue];
  busy = null; queue = [];
  for (const job of left) {
    jobs.delete(job.id);
    if (job.kind === 'base' && job.waiters.length) finish(job, bakeRig(job.rig, job.headings));
  }
}

function finish(job, value) {
  job.state = 'done';
  for (const w of job.waiters.splice(0)) w(value);
  for (const then of job.then.splice(0)) then(value);
}

function landed(msg) {
  const job = busy;
  busy = null;
  if (!job) return;
  if (!msg?.ok) { // this rig could not be baked there: this thread does it (as before), the rest stays on the worker
    jobs.delete(job.id);
    if (job.kind === 'base' && job.waiters.length) finish(job, bakeRig(job.rig, job.headings)); // a race start waits on it
    pump();
    return;
  }
  bakerStats.landed++;
  if (jobs.get(job.id) === job && !job.cancelled) {
    jobs.delete(job.id);
    if (job.kind === 'base') finish(job, KINDS.base.install(job.rig, job.headings, msg.out, job.shared));
    else { KINDS[job.kind].install(job.rig, job.baked, msg.out); finish(job, job.baked); }
  }
  pump();
}

function pump() {
  if (busy || !queue.length || !workerMode()) return;
  let k = 0;
  for (let i = 1; i < queue.length; i++) if (queue[i].prio > queue[k].prio || (queue[i].prio === queue[k].prio && queue[i].seq < queue[k].seq)) k = i;
  const job = queue.splice(k, 1)[0], msg = { kind: job.kind, key: job.rig.key, headings: job.headings };
  if (job.kind === 'base') {
    const have = bakedRig(job.rig, job.headings);
    if (have) { jobs.delete(job.id); finish(job, have); pump(); return; } // baked here meanwhile (a fallback)
    job.shared = {};
    for (const name of Object.keys(job.rig.sets)) { const f = sharedSet(shareId(job.rig, name), job.headings); if (f) job.shared[name] = f; }
    msg.skip = Object.keys(job.shared);
  }
  busy = job; job.state = 'sent';
  bakerStats.sent++;
  worker.postMessage(msg);
}

function want(kind, rig, baked, headings, prio, then) {
  const id = jobId(kind, rig, headings);
  let job = jobs.get(id);
  if (job && kind !== 'base' && job.baked !== baked) { cancel(job); job = null; } // a bake let go and made again
  if (!job) {
    job = { id, kind, rig, baked, headings, prio, seq: seq++, state: 'queued', waiters: [], then: [] };
    jobs.set(id, job); queue.push(job);
  } else if (prio > job.prio) job.prio = prio;
  if (then) job.then.push(then);
  pump();
  return job;
}

function cancel(job) {
  job.cancelled = true;
  jobs.delete(job.id);
  queue = queue.filter(j => j !== job);
}

// The race start: resolves once every rig's base sprites are in (bakedRig). Without a worker it resolves at once and
// the caller's bakeRig bakes them here, as before.
export function rigsReady(rigs, headings = 32) {
  const todo = [...new Set(rigs)].filter(r => !bakedRig(r, headings));
  if (!todo.length || !workerMode()) return Promise.resolve();
  return Promise.all(todo.map(rig => new Promise(res => want('base', rig, null, headings, PRIO.now).waiters.push(res))));
}

// Base sprites in the background (never waited on), only where there is a worker.
export function warm(rigs, prio = PRIO.soon, headings = 32) {
  for (const rig of rigs) if (rig && !bakedRig(rig, headings) && workerMode()) want('base', rig, null, headings, prio);
}

// The grid is known: base sprites, then each rig's tilt and damage sprites, all in the background.
export function warmRace(rigs, headings = 32) {
  for (const rig of new Set(rigs)) {
    if (!workerMode()) return;
    const extras = baked => { for (const [kind, prio] of [['tilt', PRIO.near], ['damage', PRIO.later]]) if (KINDS[kind]?.needed(rig) && !KINDS[kind].done(baked)) want(kind, rig, baked, headings, prio); };
    const have = bakedRig(rig, headings);
    if (have) extras(have); else want('base', rig, null, headings, PRIO.soon, extras);
  }
}

// Every drawn frame that wants a kind's sprites (ensureTilts, ensureDamage): queued once (bumped to prio), or, with no
// worker, stepped here inside the budget. Returns true when they are in.
export function later(kind, rig, baked, budgetMs = 1.5, prio = PRIO.near) {
  if (KINDS[kind].done(baked)) return true;
  if (!workerMode()) return KINDS[kind].step(rig, baked, budgetMs);
  want(kind, rig, baked, baked.headings ?? 32, prio);
  return false;
}

// What is kept: hold(group, rigs) says which rigs a group (the race, the next race, the ride screen) still shows.
// A rig that was held and is held by no group now is let go: its bake (and tilt and damage) and its queued jobs.
export function hold(group, rigs, headings = 32) {
  const before = new Set([...groups.values()].flatMap(s => [...s]));
  groups.set(group, new Set(rigs.filter(Boolean)));
  const now = new Set([...groups.values()].flatMap(s => [...s]));
  for (const rig of before) {
    if (now.has(rig)) continue;
    for (const kind of Object.keys(KINDS)) { const job = jobs.get(jobId(kind, rig, headings)); if (job) cancel(job); }
    dropRig(rig, headings);
  }
}
export const held = () => new Set([...groups.values()].flatMap(s => [...s]));

// Tests only: forget the worker, the queue and the holds (a fresh page).
export function resetBaker() {
  try { worker?.terminate(); } catch { /* gone */ }
  worker = null; mode = null; queue = []; busy = null; jobs.clear(); groups.clear();
  Object.assign(bakerStats, { workers: 0, sent: 0, landed: 0, mode: null });
}
