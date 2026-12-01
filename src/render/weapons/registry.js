import { WEAPONS, ENTITY, EVENT_OWNER } from '../../combat/weapons/index.js';

// How each weapon looks and sounds, kept apart from the simulation (src/combat/weapons/ imports nothing from
// here). One module per weapon (src/render/weapons/<key>.js) exports its look; index.js lists them. The effects,
// the scene, the HUD, the icons, the pickers' blurbs, the banners and the sound map all read these tables.
//
// One look:
//   key      the weapon's key
//   short    the HUD's name for it ('SCATTER'); info: one line for the combo screen (wraps to 2 lines at most)
//   icon     { pal: { a: '#rrggbb', ... }, rows: [9 strings of 9: '.' empty, a letter a palette colour] }
//   banner   optional: what flashes when you take it out of a crate (default 'BONUS: <NAME> x<shots>')
//   sounds   { fire: sfx id | null, hit: sfx id (a hit by it) | null (its own event already sounds) | undefined
//            (the generic thud), events: { type: sfx id | (e) => sfx id }, extra: [ids a function above can return] }
//   fx       { type: (fx, e, rng) => void }: effects for its own event types (build from src/render/fx/kit.js)
//   bake     optional () => anything: its sprites, made once in the browser (scene.js keeps them per key)
//   draw     { type: (ctx, e, k, own) => void }: draws one of its entities; k = { view, t, sprites, blit, Z_SCALE },
//            own = what bake() made. Called depth-sorted with the cars.
//   car      optional (ctx, car, k, own) => void: drawn over every car each frame (a shield bubble, a stun)
//   tint     optional (car, t) => a TINT mode from vehicleDraw.js, or 0: tints the car's own body this frame (a stun)
//   emit     optional { type: (fx, e, dt, rng) => void }: effects one of its entities gives off every frame (a trail)
//   banners  optional { type: (e, player) => text | null }: a HUD banner for one of its own events (SHIELD UP!)
export const LOOKS = Object.create(null);
export const LOOK_LIST = [];
export const FX_BY_EVENT = Object.create(null);
export const SOUND_BY_EVENT = Object.create(null);
export const DRAW_BY_ENTITY = Object.create(null); // entity type -> { key, draw }
export const CAR_DRAWS = [];                        // [{ key, draw }]
export const CAR_TINTS = [];                        // [(car, t) => TINT mode | 0]
export const EMIT_BY_ENTITY = Object.create(null);  // entity type -> (fx, e, dt, rng)
export const BANNER_BY_EVENT = Object.create(null); // event type -> (e, player) => text | null

export function present(look) {
  const fail = why => { throw new Error(`look '${look?.key}': ${why}`); };
  const w = WEAPONS[look?.key];
  if (!w) fail('no weapon has this key (register it in src/combat/weapons/index.js first)');
  if (LOOKS[look.key]) fail('is presented twice');
  if (typeof look.short !== 'string' || !look.short || typeof look.info !== 'string') fail('needs short and info text');
  const rows = look.icon?.rows;
  if (!Array.isArray(rows) || rows.length !== 9 || !rows.every(r => r.length === 9 && [...r].every(ch => ch === '.' || look.icon.pal[ch]))) fail('needs a 9x9 icon whose letters are all in its palette');
  if (!look.sounds || !('fire' in look.sounds)) fail('needs sounds.fire (an sfx id, or null for silence)');
  const owns = type => EVENT_OWNER[type] === look.key;
  for (const type of Object.keys(look.fx ?? {})) if (!owns(type)) fail(`fx for '${type}', which is not one of its own events`);
  for (const type of Object.keys(look.sounds.events ?? {})) if (!owns(type)) fail(`a sound for '${type}', which is not one of its own events`);
  for (const type of Object.keys(look.draw ?? {})) if (ENTITY[type]?.key !== look.key) fail(`draws '${type}', which is not one of its entities`);
  for (const type of Object.keys(w.entities)) if (!look.draw?.[type]) fail(`its '${type}' entity has nothing to draw it`);
  for (const type of Object.keys(look.emit ?? {})) if (ENTITY[type]?.key !== look.key) fail(`emits for '${type}', which is not one of its entities`);
  for (const type of Object.keys(look.banners ?? {})) if (!owns(type)) fail(`a banner for '${type}', which is not one of its own events`);
  Object.assign(FX_BY_EVENT, look.fx ?? {});
  Object.assign(SOUND_BY_EVENT, look.sounds.events ?? {});
  for (const [type, draw] of Object.entries(look.draw ?? {})) DRAW_BY_ENTITY[type] = { key: look.key, draw };
  if (look.car) CAR_DRAWS.push({ key: look.key, draw: look.car });
  if (look.tint) CAR_TINTS.push(look.tint);
  Object.assign(EMIT_BY_ENTITY, look.emit ?? {});
  Object.assign(BANNER_BY_EVENT, look.banners ?? {});
  LOOKS[look.key] = look;
  LOOK_LIST.push(look);
  return look;
}

// The tint a weapon puts on this car's body this frame (vehicleDraw.js), or 0.
export function carTint(car, t) { for (const f of CAR_TINTS) { const m = f(car, t); if (m) return m; } return 0; }

// The HUD's short name (the full name when a weapon has no look).
export const shortName = key => LOOKS[key]?.short ?? WEAPONS[key]?.name ?? String(key).toUpperCase();

// What flashes when you take a weapon out of a crate.
export const bonusBanner = key => LOOKS[key]?.banner ?? `BONUS: ${WEAPONS[key]?.name ?? shortName(key)} x${WEAPONS[key]?.bonusShots ?? 2}`;

// The banner a weapon's own event puts up for this player, or null.
export const eventBanner = (e, player) => BANNER_BY_EVENT[e.type]?.(e, player) ?? null;

// Every sfx id the looks can ask for (preloaded with the race).
export const lookSounds = () => [...new Set(LOOK_LIST.flatMap(l => [l.sounds.fire, l.sounds.hit, ...Object.values(l.sounds.events ?? {}), ...(l.sounds.extra ?? [])]).filter(id => typeof id === 'string'))];
