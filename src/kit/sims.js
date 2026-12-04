// The series kit's driving checks, run on the real game code (docs/series-kit/KIT-DESIGN.md section 3, checks 3, 4
// and 7). Each takes plain data (a course, a boss) and returns plain numbers, so a test can cache the result in the
// test bake cache (tests/lib/packSims.js) and a tool can print it. Pure: no clock, no DOM, no files; every random
// choice is a fixed seed. The rules they serve live in check.js; the numbers here are the ones the existing tests
// use (tests/courses.test.js, tests/boss.test.js), so a course or a boss passes the kit exactly when it would have
// passed those.
import { buildTrack } from '../track/buildTrack.js';
import { createLapTracker } from '../track/laps.js';
import { createCar, stepCar } from '../physics/carPhysics.js';
import { createRace, stepRace } from '../game/race.js';
import { cpuInput } from '../ai/cpuDriver.js';
import { BOSS_CARS, BOSS_DRIVERS, vehicleStats, driverDef } from '../series/bosses.js';

export const DT = 1 / 60;

// The fields of a course the track builder reads. A pack course may call its open fields `sea` (the old name
// `lava` is the same thing) and carries kit-only fields the builder never needs.
export function trackDef(course) {
  const { key, quickRace, playsLike, sea, ...def } = course;
  return { ...def, lava: course.lava ?? sea ?? [] };
}

// The test autopilot (tests/helpers.js): aim 3 tiles up the centreline, full throttle.
function autopilot(track, car) {
  const pr = track.project(car.x, car.y), tgt = track.pointAt(pr.s + 3);
  let d = Math.atan2(tgt.y - car.y, tgt.x - car.x) - car.heading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return { throttle: 1, steer: Math.max(-1, Math.min(1, d * 3)) };
}

// One lap with the autopilot in a roster car: { laps, falls, secs }. Passing is laps 1, falls 0.
export const LAP = { car: 'grinder', maxSecs: 90 };
export function lapSim(course) {
  const track = buildTrack(trackDef(course)), s0 = track.pointAt(1.5);
  const car = createCar(LAP.car, { x: s0.x, y: s0.y, h: s0.h, dir: s0.dir }), laps = createLapTracker(track);
  let secs = 0, falls = 0, wasFallen = false;
  while (laps.lap < 1 && secs < LAP.maxSecs) {
    stepCar(car, autopilot(track, car), DT, track);
    laps.update(car.x, car.y);
    if (!wasFallen && car.fallen) falls++;
    wasFallen = car.fallen;
    secs += DT;
  }
  return { laps: laps.lap, falls, secs: Math.round(secs * 100) / 100 };
}

// Four roster CPUs race the course (the default laps): { finished, of, secs }. Passing is finished >= PACK.need.
export const PACK = { cars: ['grinder', 'widowmaker', 'boneshaker', 'hellwheel'], seed: 3, maxSecs: 400, need: 3 };
export function packSim(course) {
  const track = buildTrack(trackDef(course));
  const race = createRace({ track, seed: PACK.seed, entrants: PACK.cars.map(k => ({ key: k, name: k.toUpperCase(), human: false, loadout: { forward: 'arc', drop: 'mine' } })) });
  while (race.phase !== 'finished' && race.time < PACK.maxSecs) stepRace(race, race.cars.map(c => cpuInput(race, c, DT)), DT);
  return { finished: race.cars.filter(c => c.finished).length, of: race.cars.length, secs: Math.round(race.time * 10) / 10 };
}

// The boss against roster CPUs on the series' last course (tests/boss.test.js): `of` races of `laps` laps, three
// roster drivers in roster cars each time, fixed seeds, track damage off. -> { wins, of, record: 'WLW...' }.
export const ROSTER_FIELD = [['dolly', 'hogHitch'], ['mama', 'stomper'], ['voltage', 'whirlybird'], ['count', 'lastRide'], ['juice', 'grinder'], ['sprocket', 'widowmaker'], ['professor', 'hellwheel'], ['vinnie', 'rattler']];
export const BOSS_RACE = { seed: 100, maxSecs: 240, loadout: { forward: 'saw', drop: 'mine' } };
export function bossSim(boss, course) {
  const { laps, of } = boss.tune, track = buildTrack(trackDef(course));
  return withBoss(boss, () => {
    let wins = 0, record = '';
    for (let n = 0; n < of; n++) {
      const field = [0, 1, 2].map(j => ROSTER_FIELD[(n + j * 3) % ROSTER_FIELD.length]);
      const race = createRace({
        track, laps, seed: BOSS_RACE.seed + n, trackDamage: false,
        entrants: [{ key: boss.car.key, driver: boss.driver.key, name: boss.driver.name, human: false, loadout: BOSS_RACE.loadout },
          ...field.map(([driver, key]) => ({ key, driver, name: key, human: false, loadout: BOSS_RACE.loadout }))],
      });
      while (race.phase !== 'finished' && race.time < BOSS_RACE.maxSecs) stepRace(race, race.cars.map(c => cpuInput(race, c, DT)), DT);
      const won = race.finishOrder[0] === race.cars[0];
      record += won ? 'W' : 'L'; if (won) wins++;
    }
    return { wins, of, record };
  });
}

// A boss the game's tables do not hold yet (a pack before the kit's registry, or a test's altered copy) races
// from the pack's own numbers: they are put in the boss tables for the run and taken out after. A boss the tables
// already hold with the same numbers is left alone.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function withBoss(boss, run) {
  const undo = [];
  const put = (table, key, value, current) => {
    if (current && same(current, value)) return;
    undo.push(Object.hasOwn(table, key) ? [table, key, table[key]] : [table, key]);
    table[key] = value;
  };
  const { key: carKey, ...car } = boss.car;
  put(BOSS_CARS, carKey, car, vehicleStats(carKey));
  put(BOSS_DRIVERS, boss.driver.key, boss.driver, driverDef(boss.driver.key));
  try { return run(); } finally {
    for (const [table, key, was] of undo.reverse()) { if (was === undefined) delete table[key]; else table[key] = was; }
  }
}
