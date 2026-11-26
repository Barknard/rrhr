// Track damage, the part that matters to play: every explosion on the road leaves a crater there for the rest of
// the race. A car driving into one is jolted (it loses a little speed: more the deeper the crater and the faster
// the car) and its body rattles while it is in it. It is never turned, spun or damaged, so its line is its own.
// The crater list only ever grows; it is race state, so the host sends it to guests (src/net/snapshot.js) and the
// renderer draws it into the road (src/render/world/scars.js). Pure simulation: no DOM, no drawing.
//
// Any explosion counts, whatever made it: the generic 'explosion' event and its position. An event may carry
// `radius` (its blast radius in tiles; a bigger blast leaves a bigger, deeper crater) or `crater: false`.
export const CRATER = {
  blast: 1.6,       // tiles: the blast radius of a standard explosion (a mine, the bomb)
  r: 0.55,          // tiles: the crater a standard blast leaves
  rMin: 0.35, rMax: 0.9,
  depth: 1,         // a standard crater's depth
  maxDepth: 2,      // a blast inside a live crater deepens it by half its own depth, up to this
  airburst: 20,     // px above the road: a blast higher than this leaves no crater
  slow: 0.08,       // share of its speed a car loses driving into a depth-1 crater at refSpeed or faster
  refSpeed: 7.5,    // tiles/s
  rattle: 3,        // body rattle (the kerb-rattle path in src/cars/anim.js) in a depth-1 crater at refSpeed
  cap: 32,          // craters that matter to play at once: a newer one settles the oldest (it stays drawn)
  max: 96,          // craters a race keeps; after that a blast only scorches
  reach: 10,        // px: a car this far above or below a crater's floor is not in it
};

// How a vehicle takes a crater, from its traits: [share of the slow, share of the rattle].
//   hover, antigrav: float over it. crusher (monster tyres): rolls straight through, still bounces.
//   pivot (tank treads): the treads bridge most of the hole. spinResist (sure-footed): as it shrugs off harpoons.
export function craterFeel(stats = {}) {
  if (stats.hover || stats.antigrav) return [0, 0];
  if (stats.crusher) return [0, 0.5];
  if (stats.pivot) return [0.5, 0.6];
  return [1 - (stats.spinResist ?? 0), 1];
}

const round = (v, k) => Math.round(v * k) / k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The race's craters: the list (what is drawn and sent) and, for the per-step lookup, the live ones packed into
// one flat array (x, y, z, r², depth, id per crater) so finding a car's crater allocates nothing.
export function createScars(race) {
  const n = race.cars.length;
  const sc = {
    craters: [], live: new Float64Array(CRATER.cap * 6), liveN: 0,
    slow: new Float64Array(n), shake: new Float64Array(n), inside: new Int32Array(n).fill(-1),
  };
  race.cars.forEach((c, i) => { [sc.slow[i], sc.shake[i]] = craterFeel(c.stats); c.rattle = 0; });
  return sc;
}

// The live crater (deepest, if they overlap) under a point at height z, or -1. Every car, every step.
export function craterUnder(sc, x, y, z) {
  const L = sc.live;
  let best = -1, deepest = 0;
  for (let k = 0, o = 0; k < sc.liveN; k++, o += 6) {
    const dx = x - L[o], dy = y - L[o + 1];
    if (dx * dx + dy * dy > L[o + 3] || Math.abs(z - L[o + 2]) > CRATER.reach || L[o + 4] <= deepest) continue;
    best = L[o + 5]; deepest = L[o + 4];
  }
  return best;
}

// Whether crater `id` still matters to play (the newest CRATER.cap do).
export const isLive = (sc, id) => id >= sc.craters.length - CRATER.cap;

// Puts a crater on the list and in the live set (over the oldest when the set is full).
function addCrater(sc, c) {
  const id = sc.craters.length;
  sc.craters.push(c);
  const o = (id % CRATER.cap) * 6, L = sc.live;
  L[o] = c.x; L[o + 1] = c.y; L[o + 2] = c.z; L[o + 3] = c.r * c.r; L[o + 4] = c.d; L[o + 5] = id;
  sc.liveN = Math.min(CRATER.cap, sc.liveN + 1);
  return c;
}

// The crater an explosion leaves, or null: only on the road (never a pit, a wall, the lava or thin air), and only
// while the race keeps fewer than CRATER.max. Numbers are rounded here so the host's craters and a guest's copy
// (sent as JSON) are the same numbers.
export function craterFromBlast(race, e) {
  const sc = race.scars, track = race.track;
  if (!sc || e.crater === false || sc.craters.length >= CRATER.max || !Number.isFinite(e.x) || !Number.isFinite(e.y)) return null;
  const p = track.project(e.x, e.y);
  if (p.dist > track.halfWidth || track.inPit(p.seg, p.t)) return null;
  if (Number.isFinite(e.z) && e.z - p.h > CRATER.airburst) return null;
  const scale = clamp((Number.isFinite(e.radius) ? e.radius : CRATER.blast) / CRATER.blast, 0.5, 2);
  const r = clamp(CRATER.r * scale, CRATER.rMin, CRATER.rMax);
  let d = Math.min(CRATER.maxDepth, CRATER.depth * scale);
  const under = craterUnder(sc, e.x, e.y, p.h);
  if (under >= 0) d = Math.min(CRATER.maxDepth, Math.max(d, sc.craters[under].d + d * 0.5)); // the same corner, hit again
  return addCrater(sc, { x: round(e.x, 100), y: round(e.y, 100), z: round(p.h, 10), r: round(r, 100), d: round(d, 100) });
}

// Race step, after everything else: craters for this step's explosions (race.events from index `from`), then
// every car on the ground in a crater is rattled, and jolted once as it drives in.
export function scarStep(race, from) {
  const sc = race.scars;
  if (!sc) return;
  for (let i = from; i < race.events.length; i++) if (race.events[i].type === 'explosion') craterFromBlast(race, race.events[i]);
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const id = sc.liveN && car.grounded && !car.wrecked && !car.fallen && !car.flying && sc.shake[i] > 0 ? craterUnder(sc, car.x, car.y, car.z) : -1;
    if (id < 0) { sc.inside[i] = -1; car.rattle = 0; continue; }
    const sp = Math.hypot(car.vx, car.vy), k = sc.craters[id].d * Math.min(1, sp / CRATER.refSpeed);
    if (id !== sc.inside[i]) { const keep = 1 - CRATER.slow * k * sc.slow[i]; car.vx *= keep; car.vy *= keep; }
    sc.inside[i] = id;
    car.rattle = CRATER.rattle * k * sc.shake[i];
  }
}

// On the wire: the craters from index `from` on, as plain number arrays. A guest's copy takes any delta that
// starts at or before its own count (anything it already has is skipped), so a resend never doubles a crater.
export function scarDelta(sc, from = 0) {
  if (!sc || from >= sc.craters.length) return undefined;
  return { from, add: sc.craters.slice(from).map(c => [c.x, c.y, c.z, c.r, c.d]) };
}
export function applyScarDelta(sc, delta) {
  if (!sc || !delta || !Number.isInteger(delta.from) || delta.from < 0 || delta.from > sc.craters.length || !Array.isArray(delta.add)) return;
  for (let k = sc.craters.length - delta.from; k < delta.add.length && sc.craters.length < CRATER.max; k++) {
    const a = delta.add[k];
    if (!Array.isArray(a) || a.length !== 5 || !a.every(Number.isFinite)) return;
    const [x, y, z, r, d] = a;
    addCrater(sc, { x, y, z, r: clamp(r, CRATER.rMin, CRATER.rMax), d: clamp(d, 0, CRATER.maxDepth) });
  }
}
