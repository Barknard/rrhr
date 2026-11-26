import { applyDamage } from '../damage.js';
import { alive, fwd, knockOf, gapTo, HIT_HEIGHT } from './common.js';

// BUZZSAW: a blade that flies straight, ricochets off the walls and breaks on the first car it cuts.
// (Grinder's nose saw is a vehicle trait that reports its hits as this weapon's: src/combat/abilities.js.)
const N = { speed: 13, life: 3, bounces: 5, dmg: 15, safe: 0.4, r: 0.2, knock: 1.4 };

function stepSaw(race, e, dt) {
  const track = race.track, lim = track.halfWidth - 0.15;
  e.age += dt;
  const n = Math.max(1, Math.ceil((N.speed * dt) / 0.2));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    const p = track.project(e.x, e.y);
    if (p.dist > lim) {
      const nx = (e.x - p.px) / p.dist, ny = (e.y - p.py) / p.dist;
      e.x = p.px + nx * lim; e.y = p.py + ny * lim;
      const vn = e.vx * nx + e.vy * ny;
      if (vn > 0) { e.vx -= 2 * vn * nx; e.vy -= 2 * vn * ny; e.bounces++; race.events.push({ type: 'sawBounce', x: e.x, y: e.y, z: e.z }); }
    }
    const g = track.groundAt(e.x, e.y);
    if (Number.isFinite(g)) e.z = g + 4;
    for (const c of race.cars) {
      if (!alive(c) || (c === e.owner && e.age < N.safe)) continue;
      if (gapTo(c, e.x, e.y) < N.r && Math.abs(c.z + 4 - e.z) < HIT_HEIGHT) {
        const sp = Math.hypot(e.vx, e.vy);
        c.vx += (e.vx / sp) * N.knock * knockOf(c); c.vy += (e.vy / sp) * N.knock * knockOf(c);
        applyDamage(race, c, N.dmg, e.owner, 'saw');
        race.events.push({ type: 'sawHit', x: e.x, y: e.y, z: e.z, car: e.owner, target: c });
        e.dead = true;
        return;
      }
    }
  }
  if (e.age > N.life || e.bounces > N.bounces) { e.dead = true; race.events.push({ type: 'sawBreak', x: e.x, y: e.y, z: e.z }); }
}

export default {
  key: 'saw', name: 'BUZZSAW', slot: 'forward', from: 'start', crate: 1,
  numbers: N,
  ai: { use: 'ahead', range: 10, cone: 0.22 },
  events: ['sawHit', 'sawBounce', 'sawBreak'],
  launch(race, car) {
    const [dx, dy] = fwd(car);
    race.entities.push({ type: 'saw', owner: car, x: car.x + dx * 0.6, y: car.y + dy * 0.6, z: car.z + 4,
      vx: dx * N.speed, vy: dy * N.speed, age: 0, bounces: 0 });
  },
  entities: { saw: stepSaw },
};
