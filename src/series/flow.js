import { createSeries, entrantsFor, recordRace, startNextRace, retryFinale, saveUnlock, PLAYER_ID, BOSS_ID } from './series.js';
import { driverDef, vehicleStats } from './bosses.js';
import { TRACKS } from '../track/tracks.js';
import { openVisit, closeVisit } from './store.js';
import { WEAPONS } from '../combat/weapons/index.js';

// The series as the game plays it: which transmission, race or screen comes next. Pure (no DOM, no clock); the
// game asks and does what it's told.
//   begin()        -> { transmission: 'seriesIntro' }
//   next()         -> { screen: 'store', view } once after each of races 1-3, then { transmission: 'finaleTaunt' }
//                     once before race 4, else { race: { track, nextTrack, entrants, index } }
//   finish(order, kills) -> { screen: 'standings' | 'champion' | 'beaten', view }  (order: entrant ids, first place
//                     first; kills: { id: wrecks caused }, the player's is paid as a bonus)
//   retry()        -> race 4 again, same grid, same money and upgrades as at its first start, no taunt or store
//   view()         -> the standings view as it stands
// weapons: the weapons registry (default the game's own), handed to the store for its shelf.
export function createSeriesFlow({ def, player, rng = Math.random, storage = null, weapons = WEAPONS }) {
  const series = createSeries({ def, player, rng });
  let taunted = false, shopped = 0; // shopped: the store has been visited after this many races
  const nameOf = e => driverDef(e.driver).short.toUpperCase();
  const all = () => [{ id: PLAYER_ID, driver: player.driver, vehicle: player.vehicle, isPlayer: true }, ...series.rivals,
    ...(series.race === 3 || series.results.length > 3 ? [{ id: BOSS_ID, driver: 'kingCinder', vehicle: 'slaghog', isBoss: true }] : [])];
  const byId = id => all().find(e => e.id === id);

  function raceOrder() {
    const index = series.race;
    return { race: { index, track: def.tracks[index], nextTrack: def.tracks[index + 1] ?? null, entrants: entrantsFor(series) } };
  }

  function view() {
    const last = series.results[series.results.length - 1] ?? [];
    const table = all()
      .map(e => ({ id: e.id, driver: e.driver, name: nameOf(e), car: vehicleStats(e.vehicle).name, points: series.points.get(e.id) ?? 0, isPlayer: !!e.isPlayer, isBoss: !!e.isBoss, out: e.id === series.bossOut }))
      .sort((a, b) => b.points - a.points || (a.out - b.out));
    const done = series.results.length, next = def.tracks[done];
    const place = last.indexOf(PLAYER_ID) + 1;
    const caption = series.state === 'finale' && series.bossOut
      ? `KING CINDER TAKES ${nameOf(byId(series.bossOut))}'S SEAT FOR THE FINALE`
      : next ? `NEXT: ${TRACKS[next].name.toUpperCase()}` : '';
    return {
      race: done, total: def.tracks.length, place,
      result: last.map(id => ({ name: nameOf(byId(id)), isPlayer: id === PLAYER_ID, isBoss: id === BOSS_ID })),
      table, caption, unlocked: [...series.unlocked],
      earned: series.earned ? { ...series.earned } : null, purse: series.garage.purse,
    };
  }

  // The store between races: it buys straight into the series' garage (the visit stays open until next()).
  function storeView() {
    const done = series.results.length, next = def.tracks[done];
    return {
      garage: series.garage, weapons, vehicle: player.vehicle, driver: player.driver, race: done, total: def.tracks.length,
      nextTrack: next ? TRACKS[next].name.toUpperCase() : '', rivalsUpgrading: true,
    };
  }

  return {
    series,
    begin() { return { transmission: 'seriesIntro' }; },
    next() {
      const done = series.results.length, between = series.state === 'standings' || series.state === 'finale';
      if (between && shopped < done) { shopped = done; openVisit(series.garage); return { screen: 'store', view: storeView() }; }
      closeVisit(series.garage); // leaving the store: what was bought is final
      if (series.state === 'finale' && !taunted) { taunted = true; return { transmission: 'finaleTaunt' }; }
      startNextRace(series);
      return raceOrder();
    },
    finish(order, kills = {}) {
      recordRace(series, order, kills);
      if (series.state === 'champion' && storage) for (const k of series.unlocked) saveUnlock(storage, k);
      const screen = series.state === 'champion' || series.state === 'beaten' ? series.state : 'standings';
      return { screen, view: view() };
    },
    retry() { retryFinale(series); startNextRace(series); return raceOrder(); },
    view,
  };
}
