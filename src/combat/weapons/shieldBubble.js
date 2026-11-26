// SHIELD BUBBLE: out of a crate it wraps the car at once. It stops the damage of the next hit and pops. It stops
// damage only: the shove, spin or slow of the hit that popped it still happen, as they do to a car fresh from a
// respawn (the weapons apply those before the damage; see docs/weapons/ADDING-A-WEAPON.md). Burns too small to count
// as a hit (napalm's, the spike chip: under 1 armour a step) do not pop it at once: the bubble soaks them up, and
// pops when they add up to `soak`. Unused, it fades after `life` seconds. Only ever out of a crate.
// The state is car.status.shieldBubble: left (s until it fades) and soak (small burns soaked so far).
const N = { life: 15, soak: 6 };
const KEY = 'shieldBubble';

// race.onDamage guard: runs before a hit lands, and returns what is left of it (0: stopped).
function guard(race, victim, amount, attacker, cause) {
  const s = victim.status?.shieldBubble;
  if (!s) return amount;
  if (amount < 1 && (s.soak += amount) < N.soak) return 0;
  delete victim.status.shieldBubble;
  race.events.push({ type: 'shieldPop', car: victim, attacker, cause, x: victim.x, y: victim.y, z: victim.z });
  return 0;
}

export default {
  key: KEY, name: 'SHIELD BUBBLE', slot: 'self', from: 'crate', crate: 0.5, trigger: 'pickup', bonusShots: 1,
  numbers: N,
  ai: { use: 'now' },
  events: ['shieldUp', 'shieldPop', 'shieldFade'],
  launch(race, car) {
    car.status.shieldBubble = { left: N.life, soak: 0 }; // a second bubble just starts the clock again
    race.events.push({ type: 'shieldUp', car });
  },
  install(race) { race.onDamage.push(guard); },
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status.shieldBubble;
      if (s && (s.left -= dt) <= 0) { delete car.status.shieldBubble; race.events.push({ type: 'shieldFade', car }); }
    }
  },
};
