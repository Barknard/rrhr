import { toyOpen } from '../../series/toys.js';
// The weapon registry. Each weapon is one module (src/combat/weapons/<key>.js) whose default export is its whole
// definition; index.js lists them, in the order crates roll and pickers cycle. Everything that used to switch on
// weapon keys (firing, entity stepping, crates, the CPU, the snapshot, the pickers) reads these tables instead.
// Pure simulation: nothing here or in a weapon module touches the DOM or draws (that is src/render/weapons/).
//
// One weapon entry:
//   key            'scattergun': also the hit cause, the announcer's kill_<key> pool and the presentation's key
//   name           'SCATTERGUN': shown on the pickers, banners and the HUD
//   slot           'forward' | 'drop' | 'self'
//   from           'start' (free in every loadout) | 'store' (bought in the series store; free in quick race and
//                  online) | 'crate' (never in a loadout, only out of crates)
//   crate          its weight among the crate's bonus weapons (0: never in a crate)
//   bonusShots     shots a crate gives (default 2)
//   trigger        self weapons only: 'fire' (held, used on the fire button) | 'pickup' (works the moment it is taken)
//   numbers        every number it runs on; balance.js gathers them into the one BALANCE table
//   ai             how a CPU uses it: { use: 'ahead', range, cone } fire at a rival within range tiles and cone
//                  radians of dead ahead | { use: 'behind', range, cone? } drop on a rival behind | { use: 'now' } |
//                  { use: 'leading' } use while in first place | { use: 'chasing' } use while someone is ahead
//   events         the event types it emits besides fire/hit/wreck (each type belongs to one weapon)
//   launch(race, car)             what a shot does the moment it is fired (for a 'pickup' self weapon: taken)
//   entities       { type: step(race, e, dt) | { step, sync: ['field', ...] } }: the things it leaves on the track,
//                  stepped every frame; sync lists the extra fields a guest needs beyond x, y, z, age, vx, vy, owner
//   hooks (all optional, run in registry order):
//     install(race)                 once when the race is made (push onto race.onLap / onWreck / onBump / onDamage)
//     controls(race, car, input, dt) -> input   before anything else each step: return a new input object to
//                                   change what a car's driver can do (never edit the one passed in)
//     carTick(race, car, dt)        each step for each car still racing, right after its own button presses
//     before(race, inputs, dt)      each step after the cars' presses (car.speedMul is set by then)
//     after(race, inputs, dt)       each step after the entities moved
// Car-held state (a shield, a timed status) goes in car.status[<key>] as plain JSON: snapshots send it to guests.
export const WEAPONS = Object.create(null);    // key -> entry
export const WEAPON_LIST = [];                  // registry order
export const START_WEAPONS = Object.create(null); // the ones free in every loadout, as WEAPONS is for all
export const ENTITY = Object.create(null);      // entity type -> { key, step, sync }
export const EVENT_OWNER = Object.create(null); // event type -> weapon key
export const HOOKS = { install: [], controls: [], carTick: [], before: [], after: [] };

const SLOTS = ['forward', 'drop', 'self'], FROM = ['start', 'store', 'crate'], USES = ['ahead', 'behind', 'now', 'leading', 'chasing'];
const SHARED_EVENTS = ['fire', 'hit', 'wreck', 'empty', 'pickup', 'explosion']; // anyone may emit these
export const BEHIND_COS = 0.5; // the default 'behind' cone: within 60 degrees of straight back
export const BONUS_SHOTS = 2;
export const DEFAULT_LOADOUT = Object.freeze({ forward: 'arc', drop: 'mine' }); // what a car carries unless it picks

export function register(w) {
  const fail = why => { throw new Error(`weapon '${w?.key}': ${why}`); };
  if (!w || typeof w.key !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(w.key)) fail('needs a camelCase key');
  if (WEAPONS[w.key]) fail('is registered twice');
  if (typeof w.name !== 'string' || !w.name) fail('needs a name');
  if (!SLOTS.includes(w.slot)) fail(`slot must be one of ${SLOTS}`);
  if (!FROM.includes(w.from)) fail(`from must be one of ${FROM}`);
  if (w.slot === 'self' && w.from !== 'crate') fail('a self weapon only comes out of crates');
  if (w.slot === 'self' && !['fire', 'pickup'].includes(w.trigger ?? 'fire')) fail("trigger must be 'fire' or 'pickup'");
  if (!(Number.isFinite(w.crate) && w.crate >= 0)) fail('needs a crate weight (0 or more)');
  if (w.from === 'crate' && !(w.crate > 0)) fail('a crate-only weapon needs a crate weight above 0');
  if (typeof w.launch !== 'function') fail('needs launch(race, car)');
  if (!w.numbers || typeof w.numbers !== 'object') fail('needs its numbers');
  if (!w.ai || !USES.includes(w.ai.use)) fail(`ai.use must be one of ${USES}`);
  if ((w.ai.use === 'ahead' || w.ai.use === 'behind') && !(w.ai.range > 0)) fail('ai needs a range');
  const ai = { ...w.ai, cos: w.ai.cone != null ? Math.cos(w.ai.cone) : w.ai.use === 'behind' ? BEHIND_COS : Math.cos(0.3) };
  const entities = {};
  for (const [type, spec] of Object.entries(w.entities ?? {})) {
    if (ENTITY[type]) fail(`entity type '${type}' already belongs to '${ENTITY[type].key}'`);
    const step = typeof spec === 'function' ? spec : spec?.step;
    if (typeof step !== 'function') fail(`entity '${type}' needs a step function`);
    entities[type] = { key: w.key, step, sync: typeof spec === 'function' ? [] : [...(spec.sync ?? [])] };
  }
  for (const type of w.events ?? []) {
    if (SHARED_EVENTS.includes(type)) continue;
    if (EVENT_OWNER[type]) fail(`event type '${type}' already belongs to '${EVENT_OWNER[type]}'`);
  }
  const entry = Object.freeze({ bonusShots: BONUS_SHOTS, ...w, ai: Object.freeze(ai), events: Object.freeze([...(w.events ?? [])]), entities: Object.freeze(entities) });
  Object.assign(ENTITY, entities);
  for (const type of entry.events) if (!SHARED_EVENTS.includes(type)) EVENT_OWNER[type] = w.key;
  for (const k of Object.keys(HOOKS)) if (typeof w[k] === 'function') HOOKS[k].push(w[k]);
  WEAPONS[w.key] = entry;
  if (entry.from === 'start') START_WEAPONS[w.key] = entry;
  WEAPON_LIST.push(entry);
  return entry;
}

// The button a weapon answers to: drop weapons on DROP, everything else (forward, held self weapons) on FIRE.
export const buttonOf = key => (WEAPONS[key]?.slot === 'drop' ? 'drop' : 'forward');

// The weapons a loadout slot can hold. owned: true (quick race and online: every store weapon is free) or the
// keys bought in the series store. seriesKey: the series in play (null: quick race, online); a weapon marked with
// another series (series/toys.js) is left out.
export function loadoutChoices(slot, owned = true, seriesKey = null) {
  return WEAPON_LIST.filter(w => w.slot === slot && toyOpen(w.series, seriesKey) && (w.from === 'start' || (w.from === 'store' && (owned === true || owned.includes(w.key))))).map(w => w.key);
}

// Every number the race runs on that a weapon owns: the online version fingerprints this.
export const weaponFingerprint = () => WEAPON_LIST.map(w => ({ key: w.key, slot: w.slot, from: w.from, crate: w.crate, bonusShots: w.bonusShots, trigger: w.trigger, numbers: w.numbers, ai: w.ai }));
