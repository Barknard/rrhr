import { ECONOMY, LINES, MAX_LEVEL, upgradedStats } from './economy.js';
import { combineStats } from '../drivers/drivers.js';
import { vehicleStats } from './bosses.js';
import { CHARGES, NITRO_MAX, NITRO_TIME } from '../combat/damage.js';
import { WEAPONS } from '../combat/weapons/index.js';

// The store's rules: a garage (purse, levels, ammo, bought weapons) and the items it can buy. Pure: no DOM.
// Item ids: a line ('engine' | 'armor' | 'tires' | 'nitro'), 'ammo.forward' | 'ammo.drop', or 'weapon.<key>'.
// A visit is open while the player is in the store: everything bought on it can be sold back at full price
// until they leave (closeVisit). Nothing from an earlier visit can.

export function createGarage(purse = 0) {
  return { purse, levels: { engine: 0, armor: 0, tires: 0, nitro: 0 }, ammo: { forward: false, drop: false }, weapons: [], visit: null };
}
export const cloneGarage = g => ({ purse: g.purse, levels: { ...g.levels }, ammo: { ...g.ammo }, weapons: [...g.weapons], visit: g.visit ? g.visit.map(v => ({ ...v })) : null });
// Put a saved copy back into a garage in place: whoever holds the garage, or its weapons list (the pickers hold
// that as what is owned), keeps seeing the live one.
export function restoreGarage(g, from) {
  const weapons = g.weapons;
  Object.assign(g, cloneGarage(from));
  weapons.splice(0, weapons.length, ...from.weapons);
  g.weapons = weapons;
  return g;
}

export const openVisit = g => { g.visit = []; return g; };
export const closeVisit = g => { g.visit = null; return g; };

// The shelf comes from the weapons registry (every weapon marked from: 'store'); tests may pass a registry shaped
// like it ({ key: { name, slot, from } }). Which weapons a loadout may hold is the registry's rule (loadoutChoices),
// asked through screens.js weaponChoices with this garage's weapons as the ones owned.
export const storeWeapons = (registry = WEAPONS) => Object.keys(registry).filter(k => registry[k].from === 'store');
// Every item on sale, in the order the store lists them.
export const storeItemIds = (registry = WEAPONS) => [...LINES, 'ammo.forward', 'ammo.drop', ...storeWeapons(registry).map(k => `weapon.${k}`)];

const kindOf = id => (LINES.includes(id) ? 'line' : id === 'ammo.forward' || id === 'ammo.drop' ? 'ammo' : id?.startsWith?.('weapon.') ? 'weapon' : null);
const weaponKey = id => id.slice('weapon.'.length);

// What the next one costs: null when maxed or already owned (or not something this store sells).
export function priceOf(g, id, registry = WEAPONS) {
  const kind = kindOf(id);
  if (kind === 'line') return g.levels[id] < MAX_LEVEL ? ECONOMY.lines[id].prices[g.levels[id]] : null;
  if (kind === 'ammo') { const slot = id.slice(5); return g.ammo[slot] ? null : ECONOMY.ammo[slot].price; }
  if (kind === 'weapon') { const k = weaponKey(id); return storeWeapons(registry).includes(k) && !g.weapons.includes(k) ? ECONOMY.weaponPrice : null; }
  return null;
}
export const shortfall = (g, id, registry) => Math.max(0, (priceOf(g, id, registry) ?? 0) - g.purse);

function why(g, id, registry) {
  const kind = kindOf(id);
  if (!kind || (kind === 'weapon' && !storeWeapons(registry).includes(weaponKey(id)))) return 'unknown';
  return kind === 'line' ? 'max' : 'owned';
}

// Buy the next level (or the item). { ok, price } or { ok: false, why: 'max' | 'owned' | 'broke' | 'unknown' | 'closed', short? }.
// Rivals buy with no visit open (nothing to sell back); a player's store has one open.
export function buy(g, id, registry = WEAPONS, { visit = true } = {}) {
  if (visit && !g.visit) return { ok: false, why: 'closed' };
  const price = priceOf(g, id, registry);
  if (price === null) return { ok: false, why: why(g, id, registry) };
  if (price > g.purse) return { ok: false, why: 'broke', short: price - g.purse };
  g.purse -= price;
  const kind = kindOf(id);
  if (kind === 'line') g.levels[id]++;
  else if (kind === 'ammo') g.ammo[id.slice(5)] = true;
  else g.weapons.push(weaponKey(id));
  g.visit?.push({ id, price });
  return { ok: true, price };
}

export const canSellBack = (g, id) => !!g.visit?.some(v => v.id === id);

// Undo this visit's newest buy of that item, for exactly what was paid.
export function sellBack(g, id) {
  const i = g.visit ? g.visit.map(v => v.id).lastIndexOf(id) : -1;
  if (i < 0) return { ok: false };
  const { price } = g.visit.splice(i, 1)[0];
  const kind = kindOf(id);
  if (kind === 'line') g.levels[id]--;
  else if (kind === 'ammo') g.ammo[id.slice(5)] = false;
  else g.weapons.splice(g.weapons.indexOf(weaponKey(id)), 1);
  g.purse += price;
  return { ok: true, refund: price };
}

// What the race applies (economy.js upgradedStats).
export const buildOf = g => ({ ...g.levels, fwdAmmo: g.ammo.forward ? 1 : 0, dropAmmo: g.ammo.drop ? 1 : 0 });

// A rival's (or a simulated player's) shopping: down the list in order, stopping at the first thing it cannot
// afford yet, so it saves up for it. A line's n-th mention in the list means its level n, so the same list is
// walked again after every race and only buys what it has not got.
export function shopBy(g, order, registry = WEAPONS) {
  const seen = {};
  for (const id of order) {
    seen[id] = (seen[id] ?? 0) + 1;
    if (LINES.includes(id) && g.levels[id] >= seen[id]) continue;
    const r = buy(g, id, registry, { visit: false });
    if (!r.ok && r.why === 'broke') break;
  }
  return g;
}

// The store's stat panel: the car as it stands (now) and, for the selected item, after buying it (next), in the
// select screen's terms: top speed, accel, handling and grip as a change on the car's own stock numbers, armor in
// points, nitro in seconds a burn and charges, shots and drops a lap. next is null where the item changes nothing.
export function statLines(vehicle, driver, g, itemId = null, registry = WEAPONS) {
  const stock = combineStats({ ...vehicleStats(vehicle) }, driver), now = upgradedStats(stock, buildOf(g));
  let after = null;
  if (itemId && (LINES.includes(itemId) || itemId.startsWith?.('ammo.')) && priceOf(g, itemId, registry) !== null) {
    const t = cloneGarage(g); t.visit = null;
    t.purse = Infinity; buy(t, itemId, registry, { visit: false });
    after = upgradedStats(stock, buildOf(t));
  }
  const pct = f => s => { const v = (s[f] / stock[f] - 1) * 100; return `+${v.toFixed(v > 0 && v < 9.95 ? 1 : 0)}%`; };
  const rows = [
    ['TOP SPEED', pct('maxSpeed')], ['ACCEL', pct('accel')], ['HANDLING', pct('turnRate')], ['GRIP', pct('grip')],
    ['ARMOR', s => String(Math.round(s.armor))],
    ['NITRO BURN', s => `${(NITRO_TIME * (1 + (s.nitroBoost ?? 0))).toFixed(2)}S`],
    ['NITROS', s => String(NITRO_MAX + (s.extraNitro ?? 0))],
    ['GUN SHOTS', s => String(CHARGES.forward + (s.gunner ?? 0) + (s.extraForward ?? 0))],
    ['DROPS', s => String(CHARGES.drop + (s.extraDrop ?? 0))],
  ];
  return rows.map(([label, f]) => {
    const a = f(now), b = after ? f(after) : null;
    return { label, now: a, next: b !== null && b !== a ? b : null };
  });
}
