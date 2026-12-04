import { toyOpen } from './toys.js';

// The series' own vehicles: they live outside CAR_STATS (and so outside CAR_KEYS), like the bosses do, so the
// roster, online validation and every roster-wide tool and test stay exactly as they were. Race code looks keys up
// through vehicleStats() (series/bosses.js), which checks the roster, then these, then the bosses.
// series: the series they belong to (see series/toys.js). Mechanics flags live in combat/motherboard.js:
//   writeProtect  the first hit each lap does nothing
//   connecting    { secs, start, top }: from a standstill (the grid, a respawn) top speed starts at start x and climbs
//                 to top x over secs of driving, the best top speed in its class once the signal is full
// Stats are first-pass numbers sat between the roster's own (see docs/series2/BUILD-NOTES.md); tune them with
// tools/tune-pace.mjs once the cars have a real look.
export const SERIES_CARS = {
  floppy: { name: 'FLOPPY', cls: 'speedster', size: [1.29, 0.82], color: '#2a4a8a', maxSpeed: 8.15, accel: 8.5, brake: 10, turnRate: 3.2, grip: 4.5, mass: 0.8, armor: 60,
    writeProtect: true, series: 'motherboard',
    trait: { name: 'WRITE PROTECT', text: 'The first hit each lap does nothing' } },
  dialUp: { name: 'DIAL-UP', cls: 'brawler', size: [1.29, 0.95], color: '#d8cfb4', maxSpeed: 7.55, accel: 6, brake: 13, turnRate: 2.7, grip: 10, mass: 1.7, armor: 130,
    connecting: { secs: 6, start: 0.9, top: 1.05 }, series: 'motherboard',
    trait: { name: 'CONNECTING', text: 'Slow off the line; the best top speed of any brawler at full signal' } },
};
export const SERIES_CAR_KEYS = Object.keys(SERIES_CARS);

// The series cars a series races with: its own (or every one, once the toys are open).
export const seriesCarsFor = (seriesKey = null) => SERIES_CAR_KEYS.filter(k => toyOpen(SERIES_CARS[k].series, seriesKey));
