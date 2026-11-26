import { applyDamage } from '../damage.js';
import { alive, knockOf, behindOnRoad } from './common.js';

// GRAVITY MINE: dropped behind, arms after a moment, pulls nearby cars in and blows up the first that touches it.
// Hover cars float over it.
const N = { arm: 0.5, life: 20, pull: 2.0, pullAccel: 5, trigger: 0.9, blast: 1.6, dmg: 18, knock: 2 };

function explode(race, e, cause) {
  for (const c of race.cars) {
    if (!alive(c)) continue;
    const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy);
    if (d > N.blast) continue;
    if (d > 1e-6) { c.vx += (dx / d) * N.knock * knockOf(c); c.vy += (dy / d) * N.knock * knockOf(c); }
    applyDamage(race, c, N.dmg, e.owner, cause);
  }
  race.events.push({ type: 'explosion', x: e.x, y: e.y, z: e.z, cause, car: e.owner });
}

function stepMine(race, e, dt) {
  e.age += dt;
  if (e.age > N.life) { e.dead = true; return; }
  if (e.age < N.arm) return;
  for (const c of race.cars) {
    if (!alive(c) || c.stats.hover) continue;
    const dx = e.x - c.x, dy = e.y - c.y, d = Math.hypot(dx, dy);
    if (d < N.trigger) { explode(race, e, 'mine'); e.dead = true; return; }
    if (d < N.pull) { c.vx += (dx / d) * N.pullAccel * dt; c.vy += (dy / d) * N.pullAccel * dt; }
  }
}

export default {
  key: 'mine', name: 'GRAVITY MINE', slot: 'drop', from: 'start', crate: 1,
  numbers: N,
  ai: { use: 'behind', range: 3.2 },
  events: ['explosion'],
  launch(race, car) {
    const [x, y] = behindOnRoad(race, car, 1.0);
    const g = race.track.groundAt(x, y);
    race.entities.push({ type: 'mine', owner: car, x, y, z: Number.isFinite(g) ? g : car.z, age: 0 });
  },
  entities: { mine: stepMine },
};
