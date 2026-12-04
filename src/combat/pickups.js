import { applyDamage, nitroMax, NITRO_TIME } from './damage.js';
import { touching } from '../physics/collide.js';
import { WEAPONS, WEAPON_LIST } from './weapons/index.js';
import { reachesCrate } from './weapons/common.js';
import { BALANCE } from './balance.js';
import { TRACKS, SERIES } from '../track/tracks.js';
import { toyOpen } from '../series/toys.js';

export const CRATE_RESPAWN = 8;     // s
export const BOMB_FUSE = 4;         // s
const CRATE_SIDE = 1.3;             // crates sit in pairs this far either side of the centerline
const BOMB = BALANCE.bomb;
const PAD = { reach: 0.6, vz: 38, speedMul: 1.25, cooldown: 1.5 };
const TUMBLE = { angle: Math.cos((50 * Math.PI) / 180), keep: 0.35, dmg: 10 };

const alive = c => !c.wrecked && !c.fallen && !c.flying; // a car flying off the track can't be hit

// The bonus half of the crate odds: each weapon's crate weight (from its module), in registry order. keys: the
// weapons this race's crates may hold (default every weapon with a weight; a test can hold it to a few).
export function crateTable(keys = WEAPON_LIST.filter(w => w.crate > 0).map(w => w.key)) {
  const cum = [];
  let total = 0;
  for (const k of keys) {
    if (!WEAPONS[k]) throw new Error(`no weapon '${k}' to put in a crate`);
    total += WEAPONS[k].crate;
    cum.push(total);
  }
  return { keys: [...keys], cum, total };
}
const DEFAULT_TABLE = crateTable();

// Series toys (series/toys.js): a weapon marked with a series is in the crates only on that series' courses.
const seriesOfTrack = def => SERIES.find(d => d.tracks.some(k => TRACKS[k] === def))?.key ?? null;
export const crateKeysFor = def => WEAPON_LIST.filter(w => w.crate > 0 && toyOpen(w.series, seriesOfTrack(def))).map(w => w.key);

// u in [0, 1) -> a weapon, by weight (equal weights pick exactly as floor(u * n) would).
function pickWeapon(u, table) {
  const x = u * table.total;
  for (let i = 0; i < table.cum.length; i++) if (x < table.cum[i]) return table.keys[i];
  return table.keys[table.keys.length - 1];
}

// One table of crate odds: what kind of thing is inside (BALANCE.crate), then which weapon for a bonus.
export function rollCrate(rng, table = DEFAULT_TABLE) {
  const r = rng(), odds = BALANCE.crate;
  if (r < odds.bonus) return { kind: 'bonus', weapon: pickWeapon(rng(), table) };
  if (r < odds.bonus + odds.turbo) return { kind: 'turbo' };
  return { kind: 'bomb' };
}

// Every possible crate content with its overall chance, for the balance table and tests.
export function crateOdds(table = DEFAULT_TABLE) {
  const odds = BALANCE.crate, out = table.keys.map((k, i) => ({ kind: 'bonus', weapon: k, p: (odds.bonus * WEAPONS[k].crate) / table.total }));
  return [...out, { kind: 'turbo', p: odds.turbo }, { kind: 'bomb', p: odds.bomb }];
}

// A bonus is held for its shots (used before the loadout), except a self weapon that works the moment it is taken.
export function grantCrate(race, car, content) {
  if (content.kind === 'bomb' && car.bomb) content = { kind: 'bonus', weapon: pickWeapon(race.rng(), race.crateTable ?? DEFAULT_TABLE) };
  if (content.kind === 'bonus') {
    const w = WEAPONS[content.weapon];
    if (w.slot === 'self' && w.trigger === 'pickup') w.launch(race, car);
    else car.bonus = { weapon: content.weapon, shots: w.bonusShots };
  } else if (content.kind === 'turbo') { car.nitro = Math.max(car.nitro, nitroMax(car)); car.boostTimer = NITRO_TIME; } // full to the car's own maximum (bought extras too), never lower
  else car.bomb = { fuse: BOMB_FUSE, cooldown: 0, from: null };
  race.events.push({ type: 'pickup', car, content });
}

export function setupPickups(race) {
  const { track } = race, def = track.def;
  race.crates = (def.crates ?? []).flatMap(s => {
    const p = track.pointAt(s), nx = -Math.sin(p.dir), ny = Math.cos(p.dir);
    return [-1, 1].map(side => ({ s, x: p.x + nx * side * CRATE_SIDE, y: p.y + ny * side * CRATE_SIDE, z: p.h, active: true, timer: 0 }));
  });
  race.pads = (def.pads ?? []).map(s => { const p = track.pointAt(s); return { s, x: p.x, y: p.y, z: p.h, dir: p.dir }; });
  race.crateTable = crateTable(race.crateWeapons ?? crateKeysFor(def));
}

function explodeBomb(race, car) {
  const bomb = car.bomb;
  car.bomb = null;
  for (const c of race.cars) {
    if (c === car || !alive(c) || Math.hypot(c.x - car.x, c.y - car.y) > BOMB.splash) continue;
    applyDamage(race, c, BOMB.splashDmg, bomb.from ?? car, 'bomb');
  }
  race.events.push({ type: 'explosion', x: car.x, y: car.y, z: car.z, cause: 'bomb', car });
  applyDamage(race, car, BOMB.holderDmg, bomb.from, 'bomb');
}

// Race system: crates, the hot-potato bomb, launch pads and bad landings.
export const pickupSystem = {
  after(race, inputs, dt) {
    const { track } = race;
    for (const crate of race.crates) {
      if (!crate.active) { if ((crate.timer -= dt) <= 0) crate.active = true; continue; }
      const car = race.cars.find(c => alive(c) && reachesCrate(c, crate.x, crate.y, crate.z));
      if (car) { crate.active = false; crate.timer = CRATE_RESPAWN; grantCrate(race, car, rollCrate(race.rng, race.crateTable)); }
    }

    for (const car of race.cars) {
      if (!car.bomb) continue;
      if (!alive(car)) { car.bomb = null; continue; }
      car.bomb.fuse -= dt;
      car.bomb.cooldown -= dt;
      if (car.bomb.fuse <= 0) { explodeBomb(race, car); continue; }
      if (car.bomb.cooldown > 0) continue;
      const other = race.cars.find(c => c !== car && alive(c) && !c.bomb && touching(c, car, BOMB.passRange));
      if (other) {
        other.bomb = { fuse: car.bomb.fuse, cooldown: BOMB.passCooldown, from: car };
        car.bomb = null;
        race.events.push({ type: 'bombPass', car, target: other });
      }
    }

    for (const car of race.cars) {
      if (!alive(car)) continue;
      car.padCooldown = Math.max(0, (car.padCooldown ?? 0) - dt);
      if (car.launched && car.grounded) {
        car.launched = false;
        const sp = Math.hypot(car.vx, car.vy);
        if (sp > 1 && !car.stats.crusher && (car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading)) / sp < TUMBLE.angle) {
          car.vx *= TUMBLE.keep; car.vy *= TUMBLE.keep;
          applyDamage(race, car, TUMBLE.dmg, null, 'tumble');
          race.events.push({ type: 'tumble', car });
        } else race.events.push({ type: 'land', car }); // a clean landing
      }
      if (!car.grounded || car.padCooldown > 0) continue;
      for (const pad of race.pads) {
        const p = track.project(car.x, car.y);
        if (Math.abs(p.s - pad.s) > PAD.reach) continue;
        const sp = Math.hypot(car.vx, car.vy);
        const along = car.vx * Math.cos(pad.dir) + car.vy * Math.sin(pad.dir);
        if (sp < 0.5 || along < 0.5) continue; // only launches cars moving forward along the track
        const target = Math.max(sp, car.stats.maxSpeed) * PAD.speedMul;
        car.vx *= target / sp; car.vy *= target / sp;
        car.vz = PAD.vz; car.grounded = false; car.launched = true; car.padCooldown = PAD.cooldown;
        race.events.push({ type: 'launch', car });
        break;
      }
    }
  },
};
