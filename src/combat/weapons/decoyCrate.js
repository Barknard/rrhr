import { applyDamage } from '../damage.js';
import { alive, behindOnRoad, reachesCrate, knockOf } from './common.js';
import { makeRoom } from './area.js';

// DECOY CRATE: dropped behind, it is a mystery crate in every way a driver can see (the same box, spin and bob; the
// mini map shows real crates nowhere, so it shows this nowhere either). Whoever drives through it, by the real crate
// rule (reachesCrate, so hover cars take it as they take crates), gets a blast instead of a prize: damage and most of
// their speed gone, less for the heavy ones (knockMul). The car that dropped it is safe for a short grace, then fair
// game. It rots away after a while. Only ever out of a crate. CPUs do not hunt crates, so it catches them only by
// chance; it is made for fooling people.
const N = { back: 1.3, arm: 0.3, grace: 1.5, life: 25, dmg: 22, keep: 0.4, cap: 6 };
const KEY = 'decoyCrate';

function stepDecoy(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > N.life) { e.dead = true; race.events.push({ type: 'decoyFizzle', x: e.x, y: e.y, z: e.z }); return; }
  if (e.age < N.arm) return; // still landing
  for (const c of race.cars) {
    if (!alive(c) || (c === e.owner && e.age < N.grace) || !reachesCrate(c, e.x, e.y, e.z)) continue;
    const keep = Math.max(0, Math.min(1, 1 - (1 - N.keep) * knockOf(c)));
    c.vx *= keep; c.vy *= keep;
    race.events.push({ type: 'decoyBoom', car: e.owner, target: c, x: e.x, y: e.y, z: e.z });
    race.events.push({ type: 'explosion', x: e.x, y: e.y, z: e.z, cause: KEY, car: e.owner });
    applyDamage(race, c, N.dmg, e.owner, KEY);
    e.dead = true;
    return;
  }
}

export default {
  key: KEY, name: 'DECOY CRATE', slot: 'drop', from: 'crate', crate: 0.5,
  numbers: N,
  ai: { use: 'behind', range: 5 },
  events: ['explosion', 'decoyBoom', 'decoyFizzle'],
  launch(race, car) {
    const [x, y] = behindOnRoad(race, car, N.back), g = race.track.groundAt(x, y);
    makeRoom(race, 'decoyCrate', N.cap);
    // phase: where in its spin and bob it is, from where it lies along the track, as a real crate's is
    race.entities.push({ type: 'decoyCrate', owner: car, x, y, z: Number.isFinite(g) ? g : car.z, age: 0, phase: race.track.project(x, y).s });
  },
  entities: { decoyCrate: { step: stepDecoy, sync: ['phase'] } },
};
