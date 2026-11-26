import { applyDamage } from '../damage.js';
import { alive, fwd, knockOf, gapTo, HIT_HEIGHT } from './common.js';

// SCATTERGUN: three pellets in a spray ahead. Each pellet is a modest hit that weakens with distance; all three
// on one car at point-blank is a strong one, with a little shove. The spray is short: past its range it is nothing.
// Tuned with tools/balance-sim.mjs --weapons (see docs/weapons/ADDING-A-WEAPON.md).
const N = { pellets: 3, spreadDeg: 15, speed: 30, range: 4.5, r: 0.15, dmg: 6, falloff: 0.5, knock: 0.7 };

function stepPellet(race, e, dt) {
  const n = Math.max(1, Math.ceil((N.speed * dt) / 0.2));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    e.traveled += (N.speed * dt) / n;
    if (!race.track.isDrivable(e.x, e.y) || e.traveled > N.range) { e.dead = true; return; }
    for (const c of race.cars) {
      if (c === e.owner || !alive(c)) continue;
      if (gapTo(c, e.x, e.y) < N.r && Math.abs(c.z + 5 - e.z) < HIT_HEIGHT) {
        c.vx += (e.vx / N.speed) * N.knock * knockOf(c); c.vy += (e.vy / N.speed) * N.knock * knockOf(c);
        applyDamage(race, c, N.dmg * (1 - N.falloff * Math.min(1, e.traveled / N.range)), e.owner, 'scattergun');
        race.events.push({ type: 'pelletHit', x: e.x, y: e.y, z: e.z, car: e.owner, target: c });
        e.dead = true;
        return;
      }
    }
  }
}

export default {
  key: 'scattergun', name: 'SCATTERGUN', slot: 'forward', from: 'store', crate: 1,
  numbers: N,
  ai: { use: 'ahead', range: 3.8, cone: 0.3 },
  events: ['scatter', 'pelletHit'],
  launch(race, car) {
    const [dx, dy] = fwd(car), spread = (N.spreadDeg * Math.PI) / 180;
    for (let i = 0; i < N.pellets; i++) {
      const a = car.heading + (i - (N.pellets - 1) / 2) * spread;
      race.entities.push({ type: 'pellet', owner: car, x: car.x + dx * 0.5, y: car.y + dy * 0.5, z: car.z + 5,
        vx: Math.cos(a) * N.speed, vy: Math.sin(a) * N.speed, traveled: 0 });
    }
    race.events.push({ type: 'scatter', car, x: car.x + dx * 0.6, y: car.y + dy * 0.6, z: car.z + 5, heading: car.heading });
  },
  entities: { pellet: stepPellet },
};
