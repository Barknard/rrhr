import { respawn, FLYOFF_TIME } from '../physics/carPhysics.js';

export const WRECK_TIME = 1.5;       // s out of the race after being blown up
export const NITRO_TIME = 1.2;       // s per nitro charge
export const NITRO_SPEED = 1.5, NITRO_ACCEL = 1.6;
export const CHARGES = { forward: 3, drop: 2 };
export const NITRO_MAX = 3;
const CATCHUP_GAP = 8;               // tiles behind the leader before catch-up kicks in
const CATCHUP_SPEED = 1.06;
const CATCHUP_NITRO_EVERY = 12;      // s: trailing cars regain a nitro charge this often
const KILL_CREDIT_WINDOW = 3;        // s: knocking someone into the pit still counts as yours

// A car's own full load: the stock charges plus any it bought in the series store (car.stats.extraForward,
// extraDrop, extraNitro: economy.js upgradedStats). Everything that fills or tops up charges or nitro (the start,
// the lap refill, a turbo crate, catch-up, Mama's skill) fills to these, so a bought extra is never taken away.
// With nothing bought they are exactly CHARGES and NITRO_MAX.
export const fullCharges = car => ({ forward: CHARGES.forward + (car.stats.extraForward ?? 0), drop: CHARGES.drop + (car.stats.extraDrop ?? 0) });
export const nitroMax = car => NITRO_MAX + (car.stats.extraNitro ?? 0);
// One more nitro, up to the car's own maximum; never takes any away.
export const addNitro = car => { car.nitro = Math.max(car.nitro, Math.min(nitroMax(car), car.nitro + 1)); };

export function initCombatCar(car) {
  Object.assign(car, {
    maxArmor: car.stats.armor, armor: car.stats.armor, wrecked: false, wreckTimer: 0,
    charges: fullCharges(car), nitro: nitroMax(car), boostTimer: 0, catchupTimer: 0,
    lastHitBy: null, lastHitTime: -99, wasFallen: false, wasFlying: false,
  });
}

function wreck(race, car, attacker, cause) {
  car.armor = 0;
  car.wrecked = true;
  car.wreckTimer = WRECK_TIME;
  car.boostTimer = 0;
  car.lastHitBy = null; // this kill is settled; a later pit fall can't credit it again
  if (attacker && attacker !== car) attacker.kills++;
  race.events.push({ type: 'wreck', car, attacker, cause, x: car.x, y: car.y, z: car.z });
  for (const fn of race.onWreck ?? []) fn(race, car, attacker, cause);
}

// After a respawn (from a wreck or out of a pit) a car can't be hurt for a moment: no landing on a mine.
export const SPAWN_SAFE = 1.5; // s

// race.onDamage: functions (race, victim, amount, attacker, cause) -> amount, run in order on every hit before it
// lands (a shield returns 0 to stop it). Weapons add theirs in their install hook.
export function applyDamage(race, victim, amount, attacker, cause) {
  if (victim.wrecked || victim.fallen || victim.flying || amount <= 0 || race.time < (victim.safeUntil ?? -1)) return;
  const guards = race.onDamage;
  if (guards) for (let i = 0; i < guards.length && amount > 0; i++) amount = guards[i](race, victim, amount, attacker, cause);
  if (!(amount > 0)) return;
  victim.armor -= amount;
  if (attacker && attacker !== victim) { victim.lastHitBy = attacker; victim.lastHitTime = race.time; }
  if (amount >= 1) race.events.push({ type: 'hit', car: victim, attacker, amount, cause });
  if (victim.armor <= 0) wreck(race, victim, attacker, cause);
}

export function refillOnLap(race, car) {
  car.charges = fullCharges(car);
  car.nitro = nitroMax(car);
}

// Race system: wreck timers, nitro, catch-up, pit-fall kill credit, fly-offs.
export const combatSystem = {
  before(race, inputs, dt) {
    const leader = Math.max(...race.cars.map(c => c.dist));
    race.cars.forEach((car, i) => {
      if (car.wrecked) {
        car.wreckTimer -= dt;
        if (car.wreckTimer <= 1e-9) {
          respawn(car, race.track);
          car.wrecked = false;
          car.armor = car.maxArmor;
          car.safeUntil = race.time + SPAWN_SAFE;
          race.events.push({ type: 'respawn', car });
        }
        return;
      }
      const input = inputs[i] ?? {};
      if (input.nitro && !car.prevInput.nitro && car.nitro >= 1 && car.boostTimer <= 0 && !car.fallen && !car.flying) {
        car.nitro--;
        car.boostTimer = NITRO_TIME * (1 + (car.stats.nitroBoost ?? 0));
        race.events.push({ type: 'nitro', car });
      }
      if (car.grounded) car.boostTimer = Math.max(0, car.boostTimer - dt); // nitro only pushes on the ground, so it keeps in the air
      const behind = leader - car.dist > CATCHUP_GAP;
      const boosting = car.boostTimer > 0;
      car.speedMul = (boosting ? NITRO_SPEED : 1) * (behind ? CATCHUP_SPEED : 1);
      car.accelMul = boosting ? NITRO_ACCEL : 1;
      if (behind) {
        car.catchupTimer += dt;
        if (car.catchupTimer >= CATCHUP_NITRO_EVERY) { car.catchupTimer = 0; addNitro(car); }
      } else {
        car.catchupTimer = 0;
      }
    });
  },
  after(race) {
    for (const car of race.cars) {
      if (car.flying && !car.wasFlying) {
        // the arc is scripted, so where it comes down (and when) is known now: the effects splash it there
        const left = FLYOFF_TIME - car.flying.t;
        race.events.push({ type: 'flyoff', car, x: car.x, y: car.y, z: car.z, landX: car.x + car.flying.vx * left, landY: car.y + car.flying.vy * left, delay: left });
      }
      car.wasFlying = !!car.flying;
      if (car.fallen && !car.wasFallen) {
        const by = race.time - car.lastHitTime < KILL_CREDIT_WINDOW ? car.lastHitBy : null;
        if (by) by.kills++;
        race.events.push(car.flyoffS == null ? { type: 'fell', car, attacker: by } : { type: 'fell', car, attacker: by, flyoff: true });
      }
      if (car.wasFallen && !car.fallen) car.safeUntil = race.time + SPAWN_SAFE; // climbed out of the pit
      car.wasFallen = car.fallen;
    }
  },
};
