import { WEAPONS, ENTITY, HOOKS, buttonOf } from './weapons/index.js';
import { alive } from './weapons/common.js';

// The weapon engine: button presses fire weapons, and every weapon's entities move. What each weapon does lives
// in its own module (src/combat/weapons/<key>.js, listed in index.js). Every car carries one forward and one
// dropped weapon (its loadout); crates add bonus shots of any weapon on top, used first.
export { WEAPONS, WEAPON_LIST, DEFAULT_LOADOUT, buttonOf, loadoutChoices } from './weapons/index.js';
export { behindOnRoad } from './weapons/common.js';

const BUTTONS = [['fire', 'forward'], ['drop', 'drop']];

// The weapon a press of this button would use right now (a crate bonus first), or null when it is empty.
export function armed(car, slot) {
  if (car.bonus && buttonOf(car.bonus.weapon) === slot) return car.bonus.weapon;
  return car.charges[slot] > 0 ? car.loadout[slot] : null;
}

export function fire(race, car, slot) {
  if (!alive(car)) return false;
  let weapon;
  if (car.bonus && buttonOf(car.bonus.weapon) === slot) {
    weapon = car.bonus.weapon;
    if (--car.bonus.shots <= 0) car.bonus = null;
  } else if (car.charges[slot] > 0) {
    car.charges[slot]--;
    weapon = car.loadout[slot];
  } else {
    return false;
  }
  WEAPONS[weapon].launch(race, car);
  race.events.push({ type: 'fire', car, weapon });
  return true;
}

// Race system, first of all: weapons that take control away from a driver (a stun, a spin) change the inputs
// before the nitro, the weapons and the physics read them.
export const weaponControls = {
  before(race, inputs, dt) {
    if (!HOOKS.controls.length) return;
    race.cars.forEach((car, i) => {
      for (const fn of HOOKS.controls) {
        const input = inputs[i] ?? {}, next = fn(race, car, input, dt);
        if (next && next !== input) inputs[i] = next;
      }
    });
  },
};

// Race system: fire on button presses (one shot per press), then move and resolve every entity on the track.
export const weaponSystem = {
  install(race) {
    for (const car of race.cars) car.status ??= {};
    race.onDamage ??= [];
    for (const fn of HOOKS.install) fn(race);
  },
  before(race, inputs, dt) {
    race.cars.forEach((car, i) => {
      if (!alive(car) || car.finished) return; // finished cars cruise home, they don't shoot
      const input = inputs[i] ?? {}, prev = car.prevInput ?? {};
      for (const [key, slot] of BUTTONS) { // a press on empty is reported, so the HUD can say so
        if (input[key] && !prev[key] && !fire(race, car, slot)) race.events.push({ type: 'empty', car, slot });
      }
      for (const fn of HOOKS.carTick) fn(race, car, dt);
    });
    for (const fn of HOOKS.before) fn(race, inputs, dt);
  },
  after(race, inputs, dt) {
    race.weaponTick = (race.weaponTick ?? 0) + 1; // lets a weapon do something once per car per step
    const list = race.entities;
    for (const e of list) ENTITY[e.type]?.step(race, e, dt);
    let n = 0; // drop the dead ones in place, keeping the order
    for (let i = 0; i < list.length; i++) if (!list[i].dead) list[n++] = list[i];
    list.length = n;
    for (const fn of HOOKS.after) fn(race, inputs, dt);
  },
};
