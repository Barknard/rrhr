import { applyDamage } from '../damage.js';
import { alive, gapTo, HIT_HEIGHT, behindOnRoad } from './common.js';

// NAPALM SLICK: a trail of burning patches laid behind the car over a second. A car burns once a step however
// many patches it stands in; the patch's owner and hover cars don't burn.
const N = { patches: 6, every: 0.2, life: 5, r: 0.5, dps: 18 };

// One burning patch. King Cinder's Slaghog lays weaker ones from abilities.js (damageMul).
export const firePatch = (owner, x, y, z) => ({ type: 'fire', owner, x, y, z, age: 0 });

function stepFire(race, e, dt) {
  e.age += dt;
  if (e.age > N.life) { e.dead = true; return; }
  for (const c of race.cars) {
    if (c === e.owner || !alive(c) || c.stats.hover || c.burnTick === race.weaponTick) continue;
    if (gapTo(c, e.x, e.y) < N.r && Math.abs(c.z - e.z) < HIT_HEIGHT) {
      c.burnTick = race.weaponTick; // burned this step
      applyDamage(race, c, N.dps * (e.damageMul ?? 1) * dt, e.owner, 'napalm');
    }
  }
}

export default {
  key: 'napalm', name: 'NAPALM SLICK', slot: 'drop', from: 'start', crate: 1,
  numbers: N,
  ai: { use: 'behind', range: 3.2 },
  launch(race, car) {
    car.napalm = { left: N.patches, timer: 0 };
  },
  // the trail goes down patch by patch while the car drives on
  carTick(race, car, dt) {
    if (!car.napalm) return;
    car.napalm.timer -= dt;
    if (car.napalm.timer <= 0) {
      const [x, y] = behindOnRoad(race, car, 0.8);
      race.entities.push(firePatch(car, x, y, car.z));
      car.napalm.timer = N.every;
      if (--car.napalm.left <= 0) car.napalm = null;
    }
  },
  entities: { fire: stepFire },
};
