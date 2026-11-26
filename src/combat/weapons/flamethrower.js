import { applyDamage } from '../damage.js';
import { alive, fwd, HIT_HEIGHT } from './common.js';
import { bodyGap, countOf, bit, has } from './area.js';

// FLAMETHROWER: a shot is a second of fire poured out of the nose, puff after puff. A puff that licks a car sears it
// (hotter close to the nozzle, where the puffs are young) and sets it alight; a burning car keeps cooking for a
// moment after it leaves the stream. Short reach, strong up close. It is in the air, so hover cars burn too.
// The car's state is car.status.flamethrower: stream (s of fire left to pour), next (s to the next puff), burn (s
// left on fire), tick (s to the next burn tick), heat (damage waiting for that tick) and by (who lit it).
// Burns land in ticks, so a burning car takes a few real hits (Mel's lines, Thick Hide) rather than crumbs.
// Tuned with tools/balance-sim.mjs --weapons (see docs/weapons/ADDING-A-WEAPON.md).
const N = { burst: 1.0, every: 0.07, speed: 5.5, life: 0.32, nozzle: 0.7, r0: 0.15, r1: 0.45, dmg: 1.2, falloff: 0.75, linger: 1.0, dps: 4, tick: 0.25, cap: 48 };
const KEY = 'flamethrower';

const stateOf = car => (car.status.flamethrower ??= { stream: 0, next: 0, burn: 0, tick: 0, heat: 0, by: null });

function puff(race, car) {
  if (countOf(race, 'flame') >= N.cap) return; // the cap: a crowded track pours thinner, it never grows without end
  const [dx, dy] = fwd(car);
  race.entities.push({ type: 'flame', owner: car, x: car.x + dx * N.nozzle, y: car.y + dy * N.nozzle, z: car.z + 5,
    vx: car.vx + dx * N.speed, vy: car.vy + dy * N.speed, age: 0, hit: 0 });
}

// A puff touched this car: sear it and keep it burning.
function ignite(race, c, by, dose) {
  const s = stateOf(c), fresh = s.burn <= 0;
  s.burn = N.linger; s.by = by; s.heat += dose;
  if (fresh) { s.tick = 0; race.events.push({ type: 'flameIgnite', car: by, target: c, x: c.x, y: c.y, z: c.z }); }
}

function stepFlame(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > N.life) { e.dead = true; return; }
  const n = Math.max(1, Math.ceil((Math.hypot(e.vx, e.vy) * dt) / 0.2));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    if (!race.track.isDrivable(e.x, e.y)) { e.dead = true; return; } // fire splashes out on the wall
  }
  const u = e.age / N.life, r = N.r0 + (N.r1 - N.r0) * u; // a puff spreads as it flies
  for (const c of race.cars) {
    if (c === e.owner || !alive(c) || has(e.hit, c)) continue;
    if (Math.abs(c.x - e.x) > r + 1 || Math.abs(c.y - e.y) > r + 1 || Math.abs(c.z + 5 - e.z) > HIT_HEIGHT) continue;
    if (bodyGap(c, e.x, e.y) < r) { e.hit |= bit(c); ignite(race, c, e.owner, N.dmg * (1 - N.falloff * u)); }
  }
}

function clearOnWreck(race, car) { delete car.status.flamethrower; }

export default {
  key: KEY, name: 'FLAMETHROWER', slot: 'forward', from: 'store', crate: 1,
  numbers: N,
  ai: { use: 'ahead', range: 2.8, cone: 0.35 },
  events: ['flameOn', 'flameIgnite'],
  launch(race, car) {
    const s = stateOf(car);
    s.stream = N.burst; s.next = 0;
    race.events.push({ type: 'flameOn', car, x: car.x, y: car.y, z: car.z });
  },
  // a wreck clears it at once (a respawned car starts clean), not a step later
  install(race) { (race.onWreck ??= []).push(clearOnWreck); },
  // the stream pours and the burns tick for every car, so a wrecked or finished car never keeps a stuck status
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status.flamethrower;
      if (!s) continue;
      if (!alive(car)) { delete car.status.flamethrower; continue; } // wrecked or in the pit: the fire is out
      if (s.stream > 0) {
        if (car.finished) s.stream = 0; // finished cars cruise home, they don't shoot
        else {
          if ((s.next -= dt) <= 0) { puff(race, car); s.next = Math.max(0, s.next + N.every); }
          s.stream = Math.max(0, s.stream - dt);
        }
      }
      if (s.burn > 0) {
        s.heat += N.dps * Math.min(dt, s.burn);
        s.burn = Math.max(0, s.burn - dt);
        if ((s.tick -= dt) <= 0 || s.burn <= 0) {
          const heat = s.heat;
          s.heat = 0; s.tick = N.tick;
          applyDamage(race, car, heat, s.by, KEY);
          if (!alive(car)) { delete car.status.flamethrower; continue; } // that tick wrecked it
        }
      }
      if (s.stream <= 0 && s.burn <= 0) delete car.status.flamethrower;
    }
  },
  entities: { flame: stepFlame },
};
