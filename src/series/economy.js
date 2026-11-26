// The series economy in one table: prize money, the store's prices and what each upgrade does. Pure data plus the
// one place it touches a race: upgradedStats, once at race creation (damage.js reads the extra charges it sets).
// Tuned with tools/store-sim.mjs (docs/balance/2026-11-26-store-report.md). Money is whole dollars.
export const ECONOMY = {
  prize: [10000, 7000, 5000, 3000], // by finishing place, 1st first
  wreckBonus: 1000, // per wreck you caused in that race
  // Four lines, four levels each, bought in order. Each effect lists the total at level 0..4: speeds, grip and
  // nitro time as a fraction of the car's own number, armor in points, nitro charges as extra charges.
  lines: {
    engine: { name: 'ENGINE', prices: [3000, 5000, 8000, 12000], maxSpeed: [0, 0.011, 0.022, 0.033, 0.044], accel: [0, 0.035, 0.07, 0.105, 0.14] },
    armor: { name: 'ARMOR', prices: [3000, 5000, 8000, 12000], armor: [0, 10, 20, 30, 40] },
    tires: { name: 'TIRES', prices: [3000, 5000, 8000, 12000], grip: [0, 0.1, 0.2, 0.3, 0.4], turnRate: [0, 0.04, 0.08, 0.12, 0.16] },
    nitro: { name: 'NITRO', prices: [3000, 5000, 8000, 12000], nitroTime: [0, 0.08, 0.16, 0.24, 0.32], nitroCharges: [0, 0, 1, 1, 2] },
  },
  // One more shot of the slot's weapon every lap, bought once each.
  ammo: { forward: { name: 'EXTRA GUN SHOT', price: 4000 }, drop: { name: 'EXTRA DROP', price: 4000 } },
  weaponPrice: 6000, // each store weapon, bought once
  // The rivals upgrade too: after each race every rival spends a mid-table purse (between 2nd and 3rd place money,
  // plus a wreck) through the same store rules, in the order its class would buy.
  rivalPurse: 7000,
  rivalOrder: {
    brawler: ['armor', 'engine', 'armor', 'tires', 'engine', 'armor', 'nitro', 'engine'],
    speedster: ['engine', 'tires', 'engine', 'nitro', 'tires', 'engine', 'armor', 'nitro'],
    handler: ['tires', 'engine', 'tires', 'nitro', 'engine', 'armor', 'tires', 'engine'],
    allRounder: ['engine', 'armor', 'tires', 'nitro', 'engine', 'tires', 'armor', 'nitro'],
  },
  // King Cinder's levels in the finale, so he stays about as beatable for an upgraded player as he was for a stock one.
  boss: { engine: 3, armor: 2, tires: 1, nitro: 1 },
};

export const LINES = Object.keys(ECONOMY.lines);
export const MAX_LEVEL = 4;

// A build: what a car has bought. { engine, armor, tires, nitro: 0..4, fwdAmmo, dropAmmo: 0 | 1 }.
export const stockBuild = () => ({ engine: 0, armor: 0, tires: 0, nitro: 0, fwdAmmo: 0, dropAmmo: 0 });

const lv = (b, line) => Math.max(0, Math.min(MAX_LEVEL, b?.[line] | 0));

// The car's stats with a build applied: after the driver's percentages (combineStats), before armor is set.
// Extra charges ride along as stats (extraForward, extraDrop, extraNitro): damage.js fills every car to its own
// full load (fullCharges, nitroMax), at the start, every lap and from a turbo crate.
export function upgradedStats(stats, build) {
  const L = ECONOMY.lines, e = lv(build, 'engine'), a = lv(build, 'armor'), t = lv(build, 'tires'), n = lv(build, 'nitro');
  return {
    ...stats,
    maxSpeed: stats.maxSpeed * (1 + L.engine.maxSpeed[e]),
    accel: stats.accel * (1 + L.engine.accel[e]),
    armor: stats.armor + L.armor.armor[a],
    grip: stats.grip * (1 + L.tires.grip[t]),
    turnRate: stats.turnRate * (1 + L.tires.turnRate[t]),
    // nitroBoost is the car's extra nitro time (Afterburner has 0.75): the upgrade stretches the whole burn
    nitroBoost: (1 + (stats.nitroBoost ?? 0)) * (1 + L.nitro.nitroTime[n]) - 1,
    extraForward: (stats.extraForward ?? 0) + (build?.fwdAmmo ? 1 : 0),
    extraDrop: (stats.extraDrop ?? 0) + (build?.dropAmmo ? 1 : 0),
    extraNitro: (stats.extraNitro ?? 0) + L.nitro.nitroCharges[n],
  };
}

// Prize money for one race: place money plus the wreck bonus. place is 1-based.
export function prizeFor(place, wrecks = 0) {
  const prize = ECONOMY.prize[place - 1] ?? 0, n = Math.max(0, wrecks | 0), bonus = n * ECONOMY.wreckBonus;
  return { place, prize, wrecks: n, bonus, total: prize + bonus };
}

// $12,000. The $ is in the menu font (scale 2 and up), so money is never drawn in the small font.
export const money = n => `${n < 0 ? '-' : ''}$${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
