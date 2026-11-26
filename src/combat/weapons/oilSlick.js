import { alive, behindOnRoad, HIT_HEIGHT } from './common.js';
import { makeRoom, spareInput } from './area.js';

// OIL SLICK: a black puddle poured on the road behind. A car whose wheels run into it loses its grip: it spins one
// full turn with the wheel and the throttle taken away, and comes out of it slower. No damage. Hover cars float over
// it; the car that poured it is caught too once a short grace is over. After a spin a car is clear of oil for a moment,
// so one puddle spins a car once, not over and over.
// A spinning car's state is car.status.oilSlick: spin (s of spin left), rate (rad/s, its sign the way it turns) and
// clear (s until oil can catch it again). Stomper's sure footing (spinResist) gets it through the turn quicker and
// keeps more of its speed.
const N = { back: 1.0, r: 0.85, life: 12, arm: 0.25, grace: 1.0, spin: 0.8, turns: 1, keep: 0.75, clear: 1.2, cap: 8 };
const KEY = 'oilSlick';

function spinOut(race, c, e) {
  const resist = c.stats.spinResist ?? 0, time = N.spin * (1 - resist);
  const keep = N.keep + (1 - N.keep) * resist;
  c.vx *= keep; c.vy *= keep;
  // it turns away from the middle of the puddle (whichever side the car came in on), the same way every replay
  const side = (e.x - c.x) * Math.sin(c.heading) - (e.y - c.y) * Math.cos(c.heading);
  const turn = N.turns * 2 * Math.PI * (side >= 0 ? 1 : -1);
  c.status.oilSlick = { spin: time, rate: time > 0 ? turn / time : 0, clear: time + N.clear };
  race.events.push({ type: 'slickSpin', car: e.owner, target: c, x: c.x, y: c.y, z: c.z });
}

function stepSlick(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > N.life) { e.dead = true; return; }
  if (e.age < N.arm) return; // still spreading out
  for (const c of race.cars) {
    if (!alive(c) || c.stats.hover || c.status.oilSlick || (c === e.owner && e.age < N.grace)) continue;
    const dx = c.x - e.x, dy = c.y - e.y;
    if (Math.abs(dx) < N.r && Math.abs(dy) < N.r && dx * dx + dy * dy < N.r * N.r && Math.abs(c.z - e.z) < HIT_HEIGHT) spinOut(race, c, e);
  }
}

// One step of a spin for a car: how far its nose turns. Pure, so guest prediction can run the same spin.
export function spinStep(car, dt) {
  const s = car.status?.oilSlick;
  if (!s || !(s.spin > 0)) return 0;
  return s.rate * Math.min(dt, s.spin);
}

function clearOnWreck(race, car) { delete car.status.oilSlick; }

export default {
  key: KEY, name: 'OIL SLICK', slot: 'drop', from: 'store', crate: 1,
  numbers: N,
  ai: { use: 'behind', range: 4 },
  events: ['oilDrop', 'slickSpin'],
  launch(race, car) {
    const [x, y] = behindOnRoad(race, car, N.back), g = race.track.groundAt(x, y);
    makeRoom(race, 'oilSlick', N.cap);
    race.entities.push({ type: 'oilSlick', owner: car, x, y, z: Number.isFinite(g) ? g : car.z, age: 0 });
    race.events.push({ type: 'oilDrop', car, x, y, z: car.z });
  },
  // a wreck clears it at once (a respawned car starts clean), not a step later
  install(race) { (race.onWreck ??= []).push(clearOnWreck); },
  // no steering and no throttle while it spins (a spare input object, so nothing is made per frame)
  controls(race, car, input) {
    if (!(car.status.oilSlick?.spin > 0)) return input;
    const out = spareInput(car, input);
    out.steer = 0; out.throttle = 0;
    return out;
  },
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status.oilSlick;
      if (!s) continue;
      if (!alive(car)) { delete car.status.oilSlick; continue; }
      car.heading += spinStep(car, dt);
      s.spin = Math.max(0, s.spin - dt);
      if ((s.clear -= dt) <= 0) delete car.status.oilSlick;
    }
  },
  entities: { oilSlick: stepSlick },
};
