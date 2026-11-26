import { WEAPON_LIST } from './weapons/index.js';

// Every weapon number in one table, so balance can be tuned without hunting through the code. Each weapon's
// numbers are written in its own module (src/combat/weapons/<key>.js) and gathered here under its key; tuning
// BALANCE.<key> at run time changes what the weapon does. Print it: node tools/balance-sim.mjs --table
// Damage in armor HP, distances in tiles, speeds in tiles/s, times in s. Hit radii (r, passRange) are gaps
// measured from a car's body (its footprint box), not from its centre.
export const BALANCE = {
  ...Object.fromEntries(WEAPON_LIST.map(w => [w.key, w.numbers])),
  bomb:    { holderDmg: 40, splashDmg: 12, splash: 1.6, passRange: 0.15, passCooldown: 0.6 },
  crate:   { bonus: 0.6, turbo: 0.25, bomb: 0.15 }, // what a crate holds; which bonus weapon goes by each weapon's crate weight
};
