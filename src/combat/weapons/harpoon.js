import { applyDamage } from '../damage.js';
import { alive, fwd, gapTo, HIT_HEIGHT } from './common.js';

// HARPOON: hooks the first car ahead, reels the shooter up to it and spins the victim sideways.
// Stomper's stance shrugs off part of the spin and slowdown (spinResist).
const N = { speed: 18, range: 9, dmg: 9, reel: 3.5, r: 0.2, spin: Math.PI / 2, slow: 0.55 };

function stepHarpoon(race, e, dt) {
  const n = Math.max(1, Math.ceil((N.speed * dt) / 0.2));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    e.traveled += (N.speed * dt) / n;
    if (!race.track.isDrivable(e.x, e.y) || e.traveled > N.range) { e.dead = true; return; }
    for (const c of race.cars) {
      if (c === e.owner || !alive(c)) continue;
      if (gapTo(c, e.x, e.y) < N.r && Math.abs(c.z + 5 - e.z) < HIT_HEIGHT) {
        const o = e.owner, dx = c.x - o.x, dy = c.y - o.y, d = Math.hypot(dx, dy) || 1;
        if (alive(o)) { o.vx += (dx / d) * N.reel; o.vy += (dy / d) * N.reel; }
        const resist = c.stats.spinResist ?? 0, slow = N.slow + (1 - N.slow) * resist;
        c.heading += N.spin * (1 - resist);
        c.vx *= slow; c.vy *= slow;
        applyDamage(race, c, N.dmg, o, 'harpoon');
        race.events.push({ type: 'harpoon', car: o, target: c });
        e.dead = true;
        return;
      }
    }
  }
}

export default {
  key: 'harpoon', name: 'HARPOON', slot: 'forward', from: 'start', crate: 1,
  numbers: N,
  ai: { use: 'ahead', range: 8.5, cone: 0.2 },
  events: ['harpoon'],
  launch(race, car) {
    const [dx, dy] = fwd(car);
    race.entities.push({ type: 'harpoon', owner: car, x: car.x + dx * 0.5, y: car.y + dy * 0.5, z: car.z + 5,
      vx: dx * N.speed, vy: dy * N.speed, traveled: 0 });
  },
  entities: { harpoon: stepHarpoon },
};
