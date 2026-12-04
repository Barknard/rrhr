import { CAR_KEYS } from '../cars/carStats.js';
import { DRIVER_KEYS } from '../drivers/drivers.js';
import { bossOf, vehicleStats } from './bosses.js';
import { PACKS, beatenKey } from '../kit/packs.js';
import { seriesCarsFor } from './seriesCars.js';
import { ECONOMY, prizeFor, stockBuild } from './economy.js';
import { createGarage, cloneGarage, restoreGarage, buildOf, shopBy } from './store.js';

// Series state machine. Pure: no DOM, no clock. All randomness comes from the injected rng (0..1).
export const POINTS = [10, 6, 4, 2];
export const BOSS_ID = 'boss';
export const PLAYER_ID = 'player';
const KEY = 'rrhr.unlocks';
// Every unlock a series can save: one per series, 'beaten:<pack key>' (src/kit/packs.js beatenKey), saved when it is
// won. It opens the series whose pack needs it, and puts its boss on the quick race's select strips. A new series
// brings its own by being a pack; nothing here changes.
export const UNLOCK_KEYS = PACKS.map(p => beatenKey(p.key));
export const noUnlocks = () => Object.fromEntries(UNLOCK_KEYS.map(k => [k, false]));
// A save from before the series kit holds the old keys; a pack's unlock.legacyKey is the one that said it was won
// (its boss's: each win saved it beside the next series' key, so the pair was always both or neither).
const LEGACY = PACKS.filter(p => p.unlock.legacyKey).map(p => [p.unlock.legacyKey, beatenKey(p.key)]);
// Saved unlocks (either kind, or anything else) -> { 'beaten:<key>': true | false } for every series. Only true counts.
export function readUnlocks(o) {
  const none = noUnlocks();
  if (!o || typeof o !== 'object') return none;
  for (const k of UNLOCK_KEYS) if (o[k] === true) none[k] = true;
  for (const [old, k] of LEGACY) if (o[old] === true) none[k] = true;
  return none;
}

const pick = (arr, rng) => arr.splice(Math.min(arr.length - 1, Math.floor(rng() * arr.length)), 1)[0];

export function createSeries({ def, player, rng = Math.random }) {
  const drivers = DRIVER_KEYS.filter(k => k !== player.driver);
  const cars = [...CAR_KEYS, ...seriesCarsFor(def?.key ?? null)].filter(k => k !== player.vehicle); // a series' own cars join its rival pool
  const rivals = [1, 2, 3].map(n => ({ id: 'rival' + n, driver: pick(drivers, rng), vehicle: pick(cars, rng) }));
  const points = new Map([[PLAYER_ID, 0], ...rivals.map(r => [r.id, 0])]);
  // Money and upgrades last for this series only: the player's garage, and one per rival (they upgrade too).
  const rivalGarages = new Map(rivals.map(r => [r.id, createGarage()]));
  return { def, race: 0, player, rivals, points, results: [], state: 'racing', bossOut: null, finaleBase: null, unlocked: [],
    garage: createGarage(), rivalGarages, earned: null, finaleShop: null };
}

const playerEntrant = s => ({ id: PLAYER_ID, driver: s.player.driver, vehicle: s.player.vehicle, loadout: s.player.loadout, isPlayer: true, upgrades: buildOf(s.garage) });
const rivalEntrant = (s, r) => ({ ...r, upgrades: buildOf(s.rivalGarages.get(r.id)) });

// Lowest rival on points (first on ties). Fixed when race 4 is first set up so a retry keeps the same grid.
function lowestRival(s) {
  return s.rivals.reduce((lo, r) => (s.points.get(r.id) < s.points.get(lo.id) ? r : lo), s.rivals[0]);
}

export function entrantsFor(s) {
  const finale = s.race === 3;
  const out = finale ? (s.bossOut ?? lowestRival(s).id) : null;
  const list = [playerEntrant(s), ...s.rivals.filter(r => r.id !== out).map(r => rivalEntrant(s, r))];
  const boss = bossOf(s.def);
  if (finale) list.push({ id: BOSS_ID, driver: boss.driver, vehicle: boss.vehicle, isBoss: true, upgrades: { ...stockBuild(), ...boss.upgrades } });
  const pts = e => s.points.get(e.id) ?? 0;
  // stable sort ascending: points leader ends up last on the grid
  return list.map((e, i) => [e, i]).sort((a, b) => pts(a[0]) - pts(b[0]) || a[1] - b[1]).map(x => x[0]);
}

// order: entrant ids, first place first. kills: { id: wrecks caused } (only the player's is paid).
export function recordRace(s, order, kills = {}) {
  if (s.state !== 'racing') return s;
  order.forEach((id, i) => s.points.set(id, (s.points.get(id) ?? 0) + (POINTS[i] ?? 0)));
  s.results.push(order.slice());
  s.earned = null;
  if (s.race < 3) { // races 1-3 pay out; the store opens before the next one
    s.earned = prizeFor(order.indexOf(PLAYER_ID) + 1, kills[PLAYER_ID] ?? 0);
    s.garage.purse += s.earned.total;
    rivalsShop(s);
    s.race++;
    s.state = s.race === 3 ? 'finale' : 'standings';
    if (s.race === 3) { s.bossOut = lowestRival(s).id; s.finaleBase = new Map(s.points); }
    return s;
  }
  // Finale: champion only if strictly ahead of the boss in the running order.
  const p = order.indexOf(PLAYER_ID), b = order.indexOf(BOSS_ID);
  const won = p >= 0 && (b < 0 || p < b);
  s.state = won ? 'champion' : 'beaten';
  if (won) s.unlocked = [bossOf(s.def).unlock]; // beaten:<this series> (a def naming no boss: the first series')
  return s;
}

// After each of races 1-3 every rival spends a mid-table purse, in the order its class buys (ECONOMY.rivalOrder).
function rivalsShop(s) {
  for (const r of s.rivals) {
    const g = s.rivalGarages.get(r.id);
    g.purse += ECONOMY.rivalPurse;
    shopBy(g, ECONOMY.rivalOrder[vehicleStats(r.vehicle)?.cls] ?? ECONOMY.rivalOrder.allRounder);
  }
}

// Called by the screen flow when the player leaves standings/finale intro. The finale's first start keeps a copy
// of every garage, so a retry starts with the same money and upgrades.
export function startNextRace(s) {
  if (s.state === 'finale' && !s.finaleShop) s.finaleShop = { garage: cloneGarage(s.garage), rivals: new Map([...s.rivalGarages].map(([id, g]) => [id, cloneGarage(g)])) };
  if (s.state === 'standings' || s.state === 'finale') s.state = 'racing';
  return s;
}

// After a loss: forget race 4 only, same picks, points from races 1-3 kept.
export function retryFinale(s) {
  if (s.state !== 'beaten') return s;
  s.results.length = 3;
  s.points = new Map(s.finaleBase);
  if (s.finaleShop) { // in place: whoever holds the garage keeps seeing the live one
    restoreGarage(s.garage, s.finaleShop.garage);
    for (const [id, g] of s.finaleShop.rivals) restoreGarage(s.rivalGarages.get(id), g);
  }
  s.earned = null;
  s.race = 3;
  s.state = 'finale';
  return s;
}

export function loadUnlocks(storage) {
  try { return readUnlocks(JSON.parse(storage.getItem(KEY))); } catch { return noUnlocks(); }
}

export function saveUnlock(storage, key) {
  const cur = loadUnlocks(storage);
  if (!Object.hasOwn(cur, key)) return cur;
  cur[key] = true;
  try { storage.setItem(KEY, JSON.stringify(cur)); } catch { /* storage unavailable */ }
  return cur;
}
