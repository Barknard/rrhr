import { applyDamage } from '../damage.js';
import { alive, behindOnRoad, HIT_HEIGHT } from './common.js';
import { bodyGapToSegment, makeRoom, bit, has } from './area.js';

// SPIKE STRIP: a bar of steel spikes thrown across part of the road behind. A car that rolls over it bursts its tyres:
// a bite of damage at once, then a few seconds slowed and losing a little armour while the rubber flaps, then it
// recovers. Each car is caught once per strip, and the strip is spent after a set number of victims.
// Who it catches, by the existing traits:
//   hover (Skimmer, and Widowmaker's spider legs float as well): passes over, and does not use the strip up
//   pivot (Gravedigger's tank treads): no tyres to burst, so no slow, but the spikes still chew the treads (damage)
//   spinResist (Stomper's feet): sure-footed, so half the slow, and the full damage
// The state is car.status.spikeStrip: t (s of shredded tyres left) and by (whose strip it was).
const N = { back: 1.0, len: 2.0, r: 0.2, life: 15, arm: 0.25, grace: 1.0, uses: 3, bite: 4, time: 3, slow: 0.6, chip: 1.5, recover: 0.6, cap: 6 };
const KEY = 'spikeStrip';

// Across the road at (x, y), slid toward the middle until both ends are on the road.
function across(track, x, y) {
  const p = track.project(x, y), dir = track.pointAt(p.s).dir, a = dir + Math.PI / 2;
  const ux = Math.cos(a), uy = Math.sin(a), h = N.len / 2;
  for (let i = 0; i < 12; i++) {
    const okA = track.isDrivable(x + ux * h, y + uy * h), okB = track.isDrivable(x - ux * h, y - uy * h);
    if (okA && okB) break;
    const k = okA ? 1 : okB ? -1 : 0; // slide toward the end that is still on the road
    if (!k) break;
    x += ux * 0.1 * k; y += uy * 0.1 * k;
  }
  return [x, y, a];
}

function shred(race, c, e) {
  const s = (c.status.spikeStrip ??= { t: 0, by: null });
  s.t = N.time; s.by = e.owner;
  race.events.push({ type: 'spikeHit', car: e.owner, target: c, x: c.x, y: c.y, z: c.z });
  applyDamage(race, c, N.bite, e.owner, KEY);
}

function stepStrip(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > N.life) { e.dead = true; return; }
  if (e.age < N.arm) return; // still skittering to a stop
  const h = N.len / 2, ux = Math.cos(e.a) * h, uy = Math.sin(e.a) * h;
  for (const c of race.cars) {
    if (!alive(c) || c.stats.hover || has(e.hit, c) || (c === e.owner && e.age < N.grace)) continue;
    if (Math.abs(c.x - e.x) > h + 1 || Math.abs(c.y - e.y) > h + 1 || Math.abs(c.z - e.z) > HIT_HEIGHT) continue;
    if (bodyGapToSegment(c, e.x - ux, e.y - uy, e.x + ux, e.y + uy) < N.r) {
      e.hit |= bit(c);
      shred(race, c, e);
      if (--e.left <= 0) { e.dead = true; race.events.push({ type: 'spikesSpent', x: e.x, y: e.y, z: e.z }); return; }
    }
  }
}

// How much of its top speed a car with shredded tyres keeps right now (1: none of it lost). Pure, so guest
// prediction can slow the guest's own car the same way.
export function spikeSlow(car) {
  const s = car.status?.spikeStrip;
  if (!s || !(s.t > 0) || car.stats.pivot) return 1;
  const resist = car.stats.spinResist ?? 0, slow = N.slow + (1 - N.slow) * resist;
  return 1 - (1 - slow) * Math.min(1, s.t / N.recover); // full slow, easing off over the last moment
}

function clearOnWreck(race, car) { delete car.status.spikeStrip; }

export default {
  key: KEY, name: 'SPIKE STRIP', slot: 'drop', from: 'store', crate: 1,
  numbers: N,
  ai: { use: 'behind', range: 4 },
  events: ['spikesDrop', 'spikeHit', 'spikesSpent'],
  launch(race, car) {
    const [bx, by] = behindOnRoad(race, car, N.back), [x, y, a] = across(race.track, bx, by), g = race.track.groundAt(x, y);
    makeRoom(race, 'spikeStrip', N.cap);
    race.entities.push({ type: 'spikeStrip', owner: car, x, y, z: Number.isFinite(g) ? g : car.z, age: 0, a, left: N.uses, hit: 0 });
    race.events.push({ type: 'spikesDrop', car, x, y, z: car.z });
  },
  // a wreck clears it at once (a respawned car starts clean), not a step later
  install(race) { (race.onWreck ??= []).push(clearOnWreck); },
  // car.speedMul is set by now: the slow multiplies it. The chip trickles off like a napalm burn.
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status.spikeStrip;
      if (!s) continue;
      if (!alive(car)) { delete car.status.spikeStrip; continue; } // a respawned car has new tyres
      car.speedMul *= spikeSlow(car);
      applyDamage(race, car, N.chip * Math.min(dt, s.t), s.by, KEY);
      if ((s.t -= dt) <= 0) delete car.status.spikeStrip;
    }
  },
  entities: { spikeStrip: { step: stepStrip, sync: ['a', 'left'] } },
};
