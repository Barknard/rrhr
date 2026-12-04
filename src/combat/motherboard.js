import { behindOnRoad } from './weapons/common.js';
import { makeRoom } from './weapons/area.js';
import { virusPatch } from './weapons/virusMine.js';
import { GLITCH_TRAIL } from '../series/bosses.js';

// Series 2's car traits and Computer Chip Charlie's tricks (THE MOTHERBOARD). Simulation only, plain JSON state in
// car.status so snapshots carry it to guests, nothing allocated per frame unless something happens.
//   FLOPPY      writeProtect: the first hit each lap does nothing
//   DIAL-UP     connecting: slow off the line; full signal gives the best top speed of any brawler. A wreck or a fall
//               drops the line and it connects again
//   OVERCLOCK   (Charlie's car) glitchTrail: every few seconds a patch of static behind him that flips steering for
//               about a second (Virus Mine's effect; the patch is a weak Virus Mine, as the Slaghog's Molten Trail is a
//               weak Napalm patch). His four laps play differently:
//                 lap 1 Showtime        a clean race while he heckles
//                 lap 2 Commercial Break once, he cuts everyone's minimap for a moment ('commercialBreak' event; the
//                                        HUD shows WE'LL BE RIGHT BACK)
//                 lap 3 Channel Surf    the Glitch Trail drops twice as often
//                 lap 4 Rerun           once, when someone is ahead of him, he blinks a short way up the road
//               Weak spot: an Arc Coil or EMP Pulse hit shorts him out: no trail and no tricks for a few seconds.
// Every number is in one table so a tune is one edit (tests/charlie.test.js keeps his finale win rate near half).
export const CHARLIE = {
  commercial: 2,      // s the minimap is cut on lap 2
  rerun: 7,           // tiles he skips forward on lap 4
  rerunGap: 3,        // only when the car ahead is at least this far up the road
  shorted: 3,         // s without tricks after an Arc Coil or EMP Pulse hit
  shortedBy: ['arc', 'empPulse'],
};

const alive = c => !c.wrecked && !c.fallen && !c.flying;
const isCharlie = car => !!car.stats.glitchTrail;

// Glitch Trail: one patch every glitchTrail seconds (half that on lap 3). The first comes a full interval after GO.
function stepGlitchTrail(race, car, dt) {
  const st = car.status;
  if (!alive(car) || st.shorted > 0) return;
  const every = car.stats.glitchTrail / (car.lap === 2 ? 2 : 1);
  st.glitchT = (st.glitchT ?? every) - dt;
  if (st.glitchT > 0) return;
  st.glitchT += every;
  const [x, y] = behindOnRoad(race, car, GLITCH_TRAIL.back);
  makeRoom(race, 'virusMine', GLITCH_TRAIL.cap);
  race.entities.push(virusPatch(car, x, y, car.z, { glitch: true, flip: GLITCH_TRAIL.scramble, life: GLITCH_TRAIL.life, r: GLITCH_TRAIL.r }));
}

// Rerun: on his last lap, once, if someone is clear ahead of him, he skips forward in a burst of static.
function stepRerun(race, car) {
  const st = car.status;
  if (st.rerun || car.lap !== race.laps - 1 || !alive(car) || !car.grounded || st.shorted > 0) return;
  let ahead = false;
  for (const c of race.cars) if (c !== car && !c.finished && c.dist - car.dist >= CHARLIE.rerunGap) { ahead = true; break; }
  if (!ahead) return;
  const track = race.track, from = track.project(car.x, car.y), q = track.pointAt(from.s + CHARLIE.rerun);
  if (from.s + CHARLIE.rerun > track.length - 2) return; // never over the finish line (the lap counter must see him cross it)
  if (track.surfaceAt(q.x, q.y) !== 'road') return; // never into a pit: he waits for a clear stretch
  st.rerun = true;
  const sp = Math.hypot(car.vx, car.vy), x0 = car.x, y0 = car.y;
  Object.assign(car, { x: q.x, y: q.y, z: q.h, heading: q.dir, vx: Math.cos(q.dir) * sp, vy: Math.sin(q.dir) * sp });
  car.dist += CHARLIE.rerun; car.prevS = track.project(q.x, q.y).s; // progress follows him
  race.events.push({ type: 'charlieRerun', car, x0, y0, x: q.x, y: q.y, z: q.h });
}

// Dial-Up's signal: 0 at GO (and after a wreck or a fall), full after connecting.secs.
export function signalMul(car) {
  const c = car.stats.connecting;
  if (!c) return 1;
  const k = Math.min(1, (car.status?.signal ?? 0) / c.secs);
  return c.start + (c.top - c.start) * k;
}

// race.onDamage guards.
function writeProtect(race, victim, amount) {
  if (!victim.stats.writeProtect || victim.status.writeProtect === victim.lap) return amount;
  victim.status.writeProtect = victim.lap; // used for this lap
  race.events.push({ type: 'writeProtect', car: victim, x: victim.x, y: victim.y, z: victim.z });
  return 0;
}
function shortOut(race, victim, amount, attacker, cause) {
  if (isCharlie(victim) && CHARLIE.shortedBy.includes(cause)) {
    if (!(victim.status.shorted > 0)) race.events.push({ type: 'charlieShorted', car: victim, attacker, x: victim.x, y: victim.y, z: victim.z });
    victim.status.shorted = CHARLIE.shorted;
  }
  return amount;
}

function onLap(race, car) {
  if (isCharlie(car) && car.lap === 1 && !car.status.commercial) {
    car.status.commercial = true;
    race.commercialUntil = race.time + CHARLIE.commercial;
    race.events.push({ type: 'commercialBreak', car, secs: CHARLIE.commercial });
  }
}

function onWreck(race, car) {
  if (car.stats.connecting) car.status.signal = 0; // reconnecting
}

export const motherboardSystem = {
  install(race) {
    for (const car of race.cars) car.status ??= {};
    if (!race.cars.some(c => c.stats.writeProtect || c.stats.connecting || isCharlie(c))) return; // a Series 1 race: nothing to do
    (race.onDamage ??= []).push(writeProtect, shortOut);
    (race.onLap ??= []).push(onLap);
    (race.onWreck ??= []).push(onWreck);
  },
  // After the combat system set speedMul: Dial-Up's signal multiplies it.
  before(race, inputs, dt) {
    for (const car of race.cars) {
      if (!car.stats.connecting) continue;
      if (car.fallen) car.status.signal = 0;
      else if (alive(car)) car.status.signal = Math.min(car.stats.connecting.secs, (car.status.signal ?? 0) + dt);
      car.speedMul *= signalMul(car);
    }
  },
  after(race, inputs, dt) {
    for (const car of race.cars) {
      if (!isCharlie(car)) continue;
      if (car.status.shorted > 0) car.status.shorted = Math.max(0, car.status.shorted - dt);
      stepGlitchTrail(race, car, dt);
      stepRerun(race, car);
    }
  },
};
