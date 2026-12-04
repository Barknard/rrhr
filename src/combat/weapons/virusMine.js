import { alive, behindOnRoad, HIT_HEIGHT } from './common.js';
import { makeRoom, spareInput } from './area.js';

// VIRUS MINE (Series 2, THE MOTHERBOARD): a little glitching data chip dropped on the road behind. Once it has armed,
// the first car whose wheels run onto it is infected: its steering is flipped (left is right, right is left) for a
// couple of seconds. No damage, no spin, no slow: the car drives on at full speed, it just answers the wheel the wrong
// way round. The chip is spent on its one victim. Hover cars float over it; the car that dropped it is caught too
// once a short grace is over. After a flip a car is clear of viruses for a moment, so two cannot chain into one.
// Computer Chip Charlie's Glitch Trail lays patches of TV static with virusPatch (below): a glitch patch catches
// every car that rolls onto it (each once per clear) for its whole life, never its own owner, and may carry its own
// flip time, life and radius.
// An infected car's state is car.status.virusMine: flip (s of flipped steering left) and clear (s until a virus can
// catch it again). The flip is a controls hook on a spare input, so guest prediction runs it from the status alone.
const N = { back: 1.0, r: 0.6, life: 12, arm: 0.3, grace: 1.0, flip: 2, clear: 1.0, cap: 6 };
const KEY = 'virusMine';

// One patch on the road. opts: { glitch: true, flip, life, r } for the boss's trail of static.
export const virusPatch = (owner, x, y, z, opts = {}) => ({ type: 'virusMine', owner, x, y, z, age: 0, ...opts });

// True while the car's steering is flipped. Pure, so the HUD, the CPU and guest prediction can all ask.
export function flipActive(car) { return car?.status?.virusMine?.flip > 0; }

function infect(race, c, e) {
  const flip = e.flip ?? N.flip;
  c.status.virusMine = { flip, clear: flip + N.clear };
  race.events.push({ type: 'virusHit', car: e.owner, target: c, x: c.x, y: c.y, z: c.z, time: flip, glitch: !!e.glitch });
}

function stepVirus(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > (e.life ?? N.life)) { e.dead = true; return; }
  if (e.age < N.arm) return; // still booting up
  const r = e.r ?? N.r;
  for (const c of race.cars) {
    if (!alive(c) || c.stats.hover || c.status.virusMine) continue;
    if (c === e.owner && (e.glitch || e.age < N.grace)) continue; // a glitch patch never catches its own owner
    const dx = c.x - e.x, dy = c.y - e.y;
    if (Math.abs(dx) < r && Math.abs(dy) < r && dx * dx + dy * dy < r * r && Math.abs(c.z - e.z) < HIT_HEIGHT) {
      infect(race, c, e);
      if (!e.glitch) { e.dead = true; return; } // a chip has one payload; static fizzes on
    }
  }
}

function clearOnWreck(race, car) { delete car.status.virusMine; }

export default {
  key: KEY, name: 'VIRUS MINE', slot: 'drop', from: 'store', crate: 1, series: 'motherboard',
  numbers: N,
  ai: { use: 'behind', range: 4 },
  events: ['virusDrop', 'virusHit'],
  launch(race, car) {
    const [x, y] = behindOnRoad(race, car, N.back), g = race.track.groundAt(x, y);
    makeRoom(race, 'virusMine', N.cap);
    race.entities.push(virusPatch(car, x, y, Number.isFinite(g) ? g : car.z));
    race.events.push({ type: 'virusDrop', car, x, y, z: car.z });
  },
  // a wreck clears it at once (a respawned car starts clean), not a step later
  install(race) { (race.onWreck ??= []).push(clearOnWreck); },
  // the wheel answers backwards while the flip lasts (a spare input object, so nothing is made per frame)
  controls(race, car, input) {
    if (!flipActive(car)) return input;
    const out = spareInput(car, input);
    out.steer = -(input.steer || 0);
    return out;
  },
  // the flip and the clear run down here, so a guest's prediction of its own car runs them down too
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status?.virusMine;
      if (!s) continue;
      if (!alive(car)) { delete car.status.virusMine; continue; }
      s.flip = Math.max(0, s.flip - dt);
      if ((s.clear -= dt) <= 0) delete car.status.virusMine;
    }
  },
  entities: { virusMine: { step: stepVirus, sync: ['glitch', 'flip', 'life', 'r'] } },
};
