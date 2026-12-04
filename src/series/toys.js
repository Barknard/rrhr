import { SERIES } from '../kit/packs.js';

// Series toys: weapons and vehicles that belong to one series (a `series: '<key>'` field on the weapon's module or
// the vehicle's stats). By default a toy shows up only in its own series: on its store's shelf, in its crates, on its
// grid and in its pickers. Quick race, online and the other series never see it.
// OPEN_SERIES_TOYS opens every toy everywhere. It is the one switch for "are the new weapons and cars Series 2
// only?": leave it false for Series 2 only, set it true to put them in every mode.
export const OPEN_SERIES_TOYS = false;

// A toy whose series is `toySeries` is in play in `seriesKey` (null: quick race, online, the showroom). Opening the
// toys never opens a LOCKED series' toys (its SERIES entry not `released`, series/release.js): those stay in that
// series, which only the owner's own machine can start.
const released = key => SERIES.some(d => d.key === key && d.released === true);
export const toyOpen = (toySeries, seriesKey = null, open = OPEN_SERIES_TOYS) => !toySeries || toySeries === seriesKey || (open && released(toySeries));
