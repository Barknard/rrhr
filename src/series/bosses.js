import { CAR_STATS } from '../cars/carStats.js';
import { DRIVERS } from '../drivers/drivers.js';
import { SERIES_CARS } from './seriesCars.js';
import { PACKS, beatenKey } from '../kit/packs.js';

// Series bosses. Each series' boss is data in its pack (packs/<key>/boss/boss.js), read through the registry
// (src/kit/packs.js); this file holds no boss, only the lookups the game reads them by. They live outside
// CAR_STATS/DRIVERS (and so outside CAR_KEYS/DRIVER_KEYS): the select screens and online validation never offer
// them. Anything that runs during a race looks keys up through vehicleStats()/driverDef(), which check the roster
// first and then the bosses.

// Every boss's car and driver, by key, in series order.
export const BOSS_CARS = Object.fromEntries(PACKS.map(({ boss: { car: { key, ...stats } } }) => [key, stats]));
export const BOSS_DRIVERS = Object.fromEntries(PACKS.map(p => [p.boss.driver.key, p.boss.driver]));

// A boss's trail numbers, found by the car stat that runs them (combat/abilities.js and combat/motherboard.js read
// these two names until lane K4 moves each trick into its pack).
const trailOf = stat => PACKS.find(p => stat in p.boss.car)?.boss.trail;
export const MOLTEN_TRAIL = trailOf('moltenTrail');
export const GLITCH_TRAIL = trailOf('glitchTrail');

// Each series' boss as one row, by his driver key (a SERIES entry's `boss`): what the screens, the flow and the
// announcer read.
//   driver, vehicle   the boss's keys
//   name              as the screens and captions print it
//   wins              the beaten screen's title
//   threat, signal    the transmission's stamp; what the boot screen says once the picture locks
//   unlock            the unlock his defeat saves (beatenKey of his series), so he races in quick races after
//   champion, beaten  the champion screen's unlock line; the beaten screen's line and its retry hint
//   takesSeat         the standings caption when he takes a benched rival's seat ({boss} his name, {name} the rival)
//   upgrades          his store levels in the finale
//   lines             the line groups his transmissions speak in his own voice (audio/lines.js), when the pack names them
//   mel               Mel's reactions to him, by moment (enter, leads, wrecked, beaten, wins), when he has his own:
//                     any he lacks is Mel's generic set (MEL_ON_ANY_BOSS below, his name in the {boss} slot)
//   series            his series' key
const MOMENTS = ['enter', 'leads', 'wrecked', 'beaten', 'wins'];
function rowOf(p) {
  const b = p.boss, mel = MOMENTS.filter(m => b.mel?.[`boss_${m}`]).map(m => [m, b.mel[`boss_${m}`]]);
  return {
    driver: b.driver.key, vehicle: b.car.key, name: b.driver.name, wins: b.screen.wins,
    ...(mel.length ? { mel: Object.fromEntries(mel) } : {}), ...(b.lines ? { lines: b.lines } : {}),
    threat: b.transmission.threat, signal: b.transmission.signal, unlock: beatenKey(p.key),
    champion: b.screen.champion, beaten: b.screen.beaten, takesSeat: b.screen.takesSeat, upgrades: b.upgrades, series: p.key,
  };
}
export const BOSSES = Object.fromEntries(PACKS.map(p => [p.boss.driver.key, rowOf(p)]));

export const BOSS = BOSSES[PACKS[0].boss.driver.key]; // the first series' boss: the default wherever no series is in play
// The boss of a series def (SERIES entry), the first series' when it names none.
export const bossOf = def => BOSSES[def?.boss] ?? BOSS;
// Is this driver key any series' boss?
export const isBossDriver = key => Object.values(BOSSES).some(b => b.driver === key);
// The boss whose driver this is, or undefined.
export const bossByDriver = key => Object.values(BOSSES).find(b => b.driver === key);
// Eddie's pick 4a (2026-12-01): Mel's one generic set for a boss with no reactions of his own, the boss's name a
// recorded slot ({boss}: his name). The moments: on the grid, takes the lead, wrecked, beaten by a human, wins.
export const MEL_ON_ANY_BOSS = { enter: 'boss_any_enter', leads: 'boss_any_leads', wrecked: 'boss_any_wrecked', beaten: 'boss_any_beaten', wins: 'boss_any_wins' };
export const melLinesOf = boss => ({ ...MEL_ON_ANY_BOSS, ...boss?.mel });
// A boss's line with its slots filled: fill("{boss} TAKES {name}'S SEAT", { boss: 'X', name: 'Y' }).
export const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

const own = (table, key) => (typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined);
export const vehicleStats = key => own(CAR_STATS, key) ?? own(SERIES_CARS, key) ?? own(BOSS_CARS, key);
export const driverDef = key => own(DRIVERS, key) ?? own(BOSS_DRIVERS, key);
export const vehicleKeyOf = stats => [...Object.entries(CAR_STATS), ...Object.entries(SERIES_CARS), ...Object.entries(BOSS_CARS)].find(([, s]) => s.name === stats.name)?.[0];
