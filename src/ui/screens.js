import { createIntroState, skipIntro, stepIntro } from './introVideo.js';
import { DRIVER_KEYS } from '../drivers/drivers.js';
import { BOSSES, driverDef, vehicleStats } from '../series/bosses.js';
import { SERIES } from '../kit/packs.js';
import { seriesCarsFor } from '../series/seriesCars.js';
import { normalizeCode, CODE_LENGTH } from '../net/protocol.js';
import { softKeys, startKey, moveKey } from './softKeyboard.js';
import { WEAPONS, loadoutChoices } from '../combat/weapons.js';
import { storeItemIds, buy, sellBack } from '../series/store.js';
import { noUnlocks, readUnlocks } from '../series/series.js';
import { seriesOpen, seriesOfBoss } from '../series/release.js';
import { money } from '../series/economy.js';

// The front-end flow as a pure state machine: content gate -> title -> (options) -> CHOOSE YOUR DRIVER ->
// CHOOSE YOUR RIDE (vehicle, weapons, GO TO RACE / BACK) -> VS -> race. RACE and SERIES both pick this way; a
// series starts straight from GO (it picks its own rivals). input() and tick() mutate the state and return what the
// host should do about it:
// { sfx, say: [{trigger, vars}], speak, leave, setSetting: [key, value], start: {mode, player, rivals?},
//   online: 'host', join: code, saveName, pick, ready, startOnline, leaveOnline, cancelJoin,
//   seriesNext, seriesRetry, seriesQuit }.
// Between series races: the standings, then the series' store (enterStore), where the weapons are picked too.
// Online: HOST ONLINE / JOIN ONLINE (after a one-time name) -> lobby. Picking in the lobby runs the same two
// phases, and GO returns to the lobby READY. The host starts the race. The boss is never offered online.
// The front end plays the sfx (ids from docs/audio/sfx-list.md) and the music, and the announcer (say / speak) is
// shown as captions and, where Mel's clips exist, voiced. OPTIONS switches each of those on or off.
// Drawing lives in drawScreens.js; nothing here touches the DOM.

// The 14 roster keys. TODO(integration): switch to CAR_KEYS once the HD roster has landed everywhere.
export const VEHICLE_KEYS = ['grinder', 'widowmaker', 'boneshaker', 'hellwheel', 'skimmer', 'nullHalo', 'hogHitch',
  'stomper', 'gravedigger', 'rattler', 'lastRide', 'afterburner', 'demoDerrick', 'whirlybird'];

// WHICH WEAPONS CAN I PICK: the one question every picker (the ride step, the store) and the in-race Tab/Q cycling
// (main.js) asks. The rule is the registry's loadoutChoices: start weapons always, store weapons when owned, crate
// weapons never. Quick race and online own every store weapon (owned = true); a series owns only what its store
// sold you (s.owned: the series garage's own list of bought keys, handed over by enterStore; empty at its start).
export const weaponChoices = (s, slot) => (s.mode === 'series' && !s.online ? loadoutChoices(slot, s.owned ?? [], s.series?.seriesKey ?? pickedSeries(s).key) : loadoutChoices(slot, true));
export const FORWARD_WEAPONS = loadoutChoices('forward'); // everything a quick race offers
export const DROP_WEAPONS = loadoutChoices('drop');
export const RIDE_ROWS = ['vehicle', 'forward', 'drop', 'go', 'back'];
export const SERIES_ITEMS = { standings: ['next', 'quit'], champion: ['done'], beaten: ['retry', 'quit'] };

// The store's rows, top to bottom: the four upgrade lines, the ammo, the weapon shelf, the two weapon pickers,
// START NEXT RACE and QUIT SERIES.
export const storeRows = s => [...storeItemIds(s.store.registry), 'forward', 'drop', 'start', 'quit'];

export const MENU = [
  { id: 'race', label: 'RACE' },
  { id: 'series', label: 'SERIES' },
  { id: 'host', label: 'HOST ONLINE' },
  { id: 'join', label: 'JOIN ONLINE' },
  { id: 'options', label: 'OPTIONS' },
];

export const OPTIONS = [
  { key: 'music', label: 'MUSIC', toggle: true }, { key: 'sfx', label: 'SOUND EFFECTS', toggle: true },
  { key: 'voice', label: 'ANNOUNCER VOICE', toggle: true }, { key: 'captions', label: 'ANNOUNCER CAPTIONS', toggle: true },
  { key: 'back', label: 'BACK' },
];
export const DEFAULT_SETTINGS = { music: true, sfx: true, voice: true, captions: true };

const VS_TIME = 2.5, NAME_MAX = 10;
const wrap = (i, n) => ((i % n) + n) % n;
// A hover that lands on a different item ticks (mousemove fires constantly, so the same item stays quiet).
const hovered = (out, from, to) => { if (to !== from) out.sfx = 'ui_move'; return to; };

// The strips: the roster, plus each series boss and his ride once his series is beaten (b.unlock: beaten:<its key>),
// in series order; offline quick races only: a series finale already has its boss, so a series never offers one. A
// series run also offers that series' own cars (src/series/seriesCars.js, scoped by its toys switch).
// A LOCKED series' boss never shows, whatever the saved unlocks say (series/release.js; s.preview: the owner's machine).
const bossesOn = s => (!s.online && s.mode !== 'series' ? Object.values(BOSSES).filter(b => !!s.unlocks?.[b.unlock] && seriesOpen(seriesOfBoss(b), s.preview)) : []);
const seriesCarsHere = s => seriesCarsFor(s.mode === 'series' && !s.online ? pickedSeries(s).key : null);
export const driverList = s => [...DRIVER_KEYS, ...bossesOn(s).map(b => b.driver)];
export const vehicleList = s => [...VEHICLE_KEYS, ...seriesCarsHere(s), ...bossesOn(s).map(b => b.vehicle)];

// The series a SERIES run can start: every released one, picked on the title menu (Eddie 2026-12-03: "allow me to
// choose the series in main menu"); winning a series still unlocks its boss and his ride for quick races. A
// LOCKED series (not released: series/release.js) is never offered, whatever the saved unlocks say; its unlock stays
// saved, so the player who won it has it the day it is released. s.preview: the owner's own machine (?packs=all).
export const seriesChoices = s => SERIES.filter(d => seriesOpen(d, s.preview));
export const pickedSeries = s => seriesChoices(s).find(d => d.key === s.seriesKey) ?? seriesChoices(s)[0] ?? SERIES[0];
// The series a champion's win opened, for his screen's NEXT line: none when it is locked (NEXT SERIES - COMING SOON).
export const nextSeries = s => SERIES.find(d => seriesOpen(d, s.preview) && !!s.series?.unlocked?.includes(d.needs)) ?? null;
// The title menu's label: SERIES names the series picked once there is more than one to choose (left / right).
export const menuLabel = (s, item) => (item.id === 'series' && seriesChoices(s).length > 1 ? `SERIES: ${pickedSeries(s).name.replace(/^THE /, '')}` : item.label);
export const pickedDriver = s => driverList(s)[s.select.driverIdx] ?? DRIVER_KEYS[0];
export const pickedVehicle = s => vehicleList(s)[s.select.vehicleIdx] ?? VEHICLE_KEYS[0];

// preview: this page may show the LOCKED series (series/release.js previewUnreleased: localhost and ?packs=all only).
// It is fixed for the page's life: a read-only field, so nothing that holds the state (the debug handle) can set it.
// unlocks: saved unlocks, either kind (series/series.js readUnlocks reads a save from before the series kit too).
export function createScreens({ rng = Math.random, settings = DEFAULT_SETTINGS, playerName = '', unlocks = noUnlocks(), preview = false } = {}) {
  return Object.defineProperty({
    screen: 'gate', t: 0, rng, settings: { ...DEFAULT_SETTINGS, ...settings }, unlocks: readUnlocks(unlocks), mode: 'race', series: null, seriesIdx: 0, touch: false, pad: false, kb: null,
    playerName, nameInput: '', nameFor: null, joinCode: '', joinStatus: null, joinError: null, online: null, lobby: null,
    menuIdx: 0, optIdx: 0, flash: null,
    select: { step: 'driver', driverIdx: 0, vehicleIdx: 0, row: 'vehicle' },
    loadout: { forward: 'arc', drop: 'mine' },
    player: null, vs: { rivals: [], timer: 0 },
  }, 'preview', { value: preview === true, enumerable: true, writable: false, configurable: false });
}

const TITLE_SPEAK = 'Roll! And! Rock! Hard! Racing!';
const sayVars = s => ({ name: driverDef(pickedDriver(s)).short });

function pickRivals(s) {
  const take = (pool, n) => { const p = [...pool], out = []; while (out.length < n) out.push(p.splice(Math.floor(s.rng() * p.length), 1)[0]); return out; };
  const vehicles = take(VEHICLE_KEYS.filter(k => k !== s.player.vehicle), 3);
  const drivers = take(DRIVER_KEYS.filter(k => k !== s.player.driver), 3);
  return vehicles.map((vehicle, i) => ({ vehicle, driver: drivers[i] }));
}

// action: 'up' | 'down' | 'left' | 'right' | 'ok' | 'back', or 'select' (hover/click: arg is the item's index on
// this screen) and 'vehicle' (a click on the ride strip: arg is the vehicle's index).
export function input(s, action, arg = 0) {
  const out = {};
  switch (s.screen) {
    case 'gate':
      if (action === 'ok' && s.introReady) { s.screen = 'intro'; s.intro = createIntroState(); s.introEnded = false; Object.assign(out, { sfx: 'ui_select', introStart: true, gateAccept: true }); } // the front end starts the video inside this key or click
      else if (action === 'ok') { s.screen = 'title'; s.titleAt = s.t; Object.assign(out, { sfx: 'ui_select', speak: TITLE_SPEAK, gateAccept: true }); }
      else if (action === 'back') out.leave = true;
      break;
    case 'intro': // any confirm or back skips
      if (action === 'ok' || action === 'back') skipIntro(s.intro);
      break;
    case 'title':
      if (action === 'select') s.menuIdx = hovered(out, s.menuIdx, wrap(arg, MENU.length));
      else if (action === 'up' || action === 'down') { s.menuIdx = wrap(s.menuIdx + (action === 'up' ? -1 : 1), MENU.length); out.sfx = 'ui_move'; }
      else if ((action === 'left' || action === 'right') && MENU[s.menuIdx].id === 'series' && seriesChoices(s).length > 1) { // pick the series
        const list = seriesChoices(s), i = list.indexOf(pickedSeries(s));
        s.seriesKey = list[wrap(i + (action === 'left' ? -1 : 1), list.length)].key; out.sfx = 'ui_move';
      }
      else if (action === 'ok') {
        const item = MENU[s.menuIdx];
        if (item.disabled) { out.sfx = 'ui_back'; s.flash = { text: `${item.label}: COMING SOON`, t: 1.5 }; }
        else if (item.id === 'race' || item.id === 'series') {
          s.mode = item.id; s.screen = 'select'; s.select.step = 'driver'; out.sfx = 'ui_select';
          s.owned = item.id === 'series' ? [] : null; s.store = null; fitLoadout(s); // a new series has bought nothing yet
          s.select.driverIdx = Math.min(s.select.driverIdx, driverList(s).length - 1); s.select.vehicleIdx = Math.min(s.select.vehicleIdx, vehicleList(s).length - 1); // the boss strips may have shrunk
        }
        else if (item.id === 'options') { s.screen = 'options'; s.optIdx = 0; out.sfx = 'ui_select'; }
        else if (!s.playerName) { s.screen = 'name'; s.nameFor = item.id; s.nameInput = ''; out.sfx = 'ui_select'; }
        else Object.assign(out, goOnline(s, item.id));
      }
      break;
    case 'name':
      if (action === 'back') { s.screen = 'title'; out.sfx = 'ui_back'; }
      else if (action === 'ok' && s.nameInput.trim()) {
        s.playerName = s.nameInput.trim();
        Object.assign(out, { saveName: s.playerName }, goOnline(s, s.nameFor));
      }
      break;
    case 'join':
      if (action === 'back') { out.cancelJoin = s.joinStatus === 'connecting'; s.joinStatus = null; s.screen = 'title'; out.sfx = 'ui_back'; }
      else if (action === 'ok' && s.joinStatus !== 'connecting') {
        const code = normalizeCode(s.joinCode);
        if (!code) { s.joinError = `ROOM CODES ARE ${CODE_LENGTH} LETTERS`; out.sfx = 'ui_back'; }
        else { s.joinStatus = 'connecting'; s.joinError = null; out.join = code; out.sfx = 'ui_select'; }
      }
      break;
    case 'lobby': {
      const lb = s.lobby, item = lb.items[lb.idx];
      if (action === 'select') lb.idx = hovered(out, lb.idx, wrap(arg, lb.items.length));
      else if (['up', 'down', 'left', 'right'].includes(action)) { lb.idx = wrap(lb.idx + (action === 'up' || action === 'left' ? -1 : 1), lb.items.length); out.sfx = 'ui_move'; }
      else if (action === 'back' || (action === 'ok' && item === 'leave')) { s.screen = 'title'; s.online = null; s.lobby = null; out.leaveOnline = true; out.sfx = 'ui_back'; }
      else if (action === 'ok' && item === 'pick') { s.screen = 'select'; s.select.step = 'driver'; out.sfx = 'ui_select'; }
      else if (action === 'ok' && item === 'start') {
        if (!lb.picked) { s.flash = { text: 'PICK YOUR COMBO FIRST', t: 1.5 }; out.sfx = 'ui_back'; }
        else { out.startOnline = true; out.sfx = 'ui_select'; }
      }
      break;
    }
    case 'options': {
      const opt = OPTIONS[s.optIdx];
      if (action === 'select') s.optIdx = hovered(out, s.optIdx, wrap(arg, OPTIONS.length));
      else if (action === 'up' || action === 'down') { s.optIdx = wrap(s.optIdx + (action === 'up' ? -1 : 1), OPTIONS.length); out.sfx = 'ui_move'; }
      else if (action === 'back' || (action === 'ok' && opt.key === 'back')) { s.screen = 'title'; out.sfx = 'ui_back'; }
      else if (opt.toggle && (action === 'ok' || action === 'left' || action === 'right')) {
        s.settings[opt.key] = !s.settings[opt.key]; out.setSetting = [opt.key, s.settings[opt.key]]; out.sfx = 'ui_select';
      }
      break;
    }
    case 'select': {
      const sel = s.select;
      if (action === 'select') { // hover or click on a strip portrait or a ride row
        if (sel.step === 'driver') sel.driverIdx = hovered(out, sel.driverIdx, wrap(arg, driverList(s).length)); else sel.row = hovered(out, sel.row, RIDE_ROWS[wrap(arg, RIDE_ROWS.length)]);
        break;
      }
      if (sel.step === 'driver') {
        const n = driverList(s).length;
        if (['left', 'right', 'up', 'down'].includes(action)) { sel.driverIdx = wrap(sel.driverIdx + (action === 'left' || action === 'up' ? -1 : 1), n); out.sfx = 'ui_move'; }
        else if (action === 'ok') { sel.step = 'ride'; sel.row = 'vehicle'; out.sfx = 'ui_select'; out.say = [{ trigger: `driver_${pickedDriver(s)}`, vars: sayVars(s) }]; }
        else if (action === 'back') { s.screen = s.online ? 'lobby' : 'title'; out.sfx = 'ui_back'; }
        break;
      }
      // ride: the vehicle, the weapons, then GO TO RACE (or BACK to the driver)
      const r = RIDE_ROWS.indexOf(sel.row);
      if (action === 'vehicle') { sel.vehicleIdx = wrap(arg, vehicleList(s).length); sel.row = 'vehicle'; out.sfx = 'ui_move'; }
      else if (action === 'up' || action === 'down') { sel.row = RIDE_ROWS[Math.max(0, Math.min(RIDE_ROWS.length - 1, r + (action === 'up' ? -1 : 1)))]; out.sfx = 'ui_move'; }
      else if (action === 'left' || action === 'right') {
        const d = action === 'left' ? -1 : 1;
        if (sel.row === 'vehicle') sel.vehicleIdx = wrap(sel.vehicleIdx + d, vehicleList(s).length);
        else if (sel.row === 'forward' || sel.row === 'drop') {
          const list = weaponChoices(s, sel.row);
          s.loadout[sel.row] = list[wrap(list.indexOf(s.loadout[sel.row]) + d, list.length)];
        } else sel.row = sel.row === 'go' ? 'back' : 'go';
        out.sfx = 'ui_move';
      } else if (action === 'back' || (action === 'ok' && sel.row === 'back')) { sel.step = 'driver'; out.sfx = 'ui_back'; }
      else if (action === 'ok' && sel.row === 'vehicle') { sel.row = 'go'; out.sfx = 'ui_select'; }
      else if (action === 'ok' && sel.row !== 'go') { sel.row = RIDE_ROWS[r + 1]; out.sfx = 'ui_move'; }
      else if (action === 'ok') {
        const driver = pickedDriver(s), vehicle = pickedVehicle(s), pick = { driver, vehicle, loadout: { ...s.loadout } };
        out.sfx = 'ui_select';
        out.say = [{ trigger: `pick_${vehicle}`, vars: sayVars(s) }];
        if (driverDef(driver).fav === vehicle) out.say.push({ trigger: `fav_${driver}`, vars: sayVars(s) });
        if (s.online) { s.screen = 'lobby'; s.lobby.picked = true; Object.assign(out, { pick, ready: true }); } // back to the lobby, READY
        else if (s.mode === 'series') { s.player = pick; out.start = { mode: 'series', player: pick, series: pickedSeries(s).key }; } // the game takes over the screen
        else { s.player = pick; s.vs = { rivals: pickRivals(s), timer: 0 }; s.screen = 'vs'; }
      }
      break;
    }
    case 'standings': case 'champion': case 'beaten': {
      const items = SERIES_ITEMS[s.screen], item = items[s.seriesIdx];
      if (s.quitAsk) { quitPrompt(s, action, arg, out); break; }
      if (action === 'back' && s.screen !== 'champion') { s.seriesIdx = items.indexOf('quit'); out.sfx = 'ui_move'; } // Esc or right-click only moves to QUIT
      else if (action === 'select') s.seriesIdx = hovered(out, s.seriesIdx, wrap(arg, items.length));
      else if (['up', 'down', 'left', 'right'].includes(action)) { s.seriesIdx = wrap(s.seriesIdx + (action === 'up' || action === 'left' ? -1 : 1), items.length); out.sfx = 'ui_move'; }
      else if (action === 'ok' && item === 'quit') { s.quitAsk = { idx: 1 }; out.sfx = 'ui_select'; } // NO is the safe default
      else if (action === 'back' || (action === 'ok' && item === 'done')) { s.screen = 'title'; s.series = null; out.seriesQuit = true; out.sfx = 'ui_back'; }
      else if (action === 'ok' && item === 'next') { out.seriesNext = true; out.sfx = 'ui_select'; } // the game takes over the screen
      else if (action === 'ok' && item === 'retry') { out.seriesRetry = true; out.sfx = 'ui_select'; }
      break;
    }
    case 'store': storeInput(s, action, arg, out); break;
    case 'vs':
      if (action === 'ok') return tick(s, VS_TIME);
      break;
    default: break;
  }
  return out;
}

// The mouse (and taps): region is what the screen registered under the pointer, { a, i?, then? } with a = 'select',
// 'vehicle', 'ok', 'back', 'left' or 'right'. kind: 'move' (hover selects), 'click' (activates: the selection, then
// region.then ?? 'ok'; then: null only selects), or 'back' (right-click). locked: a transition is holding input.
export function pointer(s, region, kind, locked = false) {
  if (locked) return [];
  if (kind === 'back') return [input(s, 'back')];
  if (!region) return [];
  if (kind === 'move') return region.a === 'select' ? [input(s, 'select', region.i)] : [];
  if (region.a === 'key') return [pressKey(s, region.k)];
  if (region.a !== 'select' && region.a !== 'vehicle') return [input(s, region.a)];
  const outs = [input(s, region.a, region.i)];
  if (region.then !== null) outs.push(input(s, region.then ?? 'ok'));
  return outs;
}

// QUIT THE SERIES? YES / NO: only YES leaves (NO is the default; Esc answers NO).
function quitPrompt(s, action, arg, out) {
  const q = s.quitAsk;
  if (action === 'select') q.idx = hovered(out, q.idx, wrap(arg, 2));
  else if (['up', 'down', 'left', 'right'].includes(action)) { q.idx = 1 - q.idx; out.sfx = 'ui_move'; }
  else if (action === 'back' || (action === 'ok' && q.idx === 1)) { s.quitAsk = null; out.sfx = 'ui_back'; }
  else if (action === 'ok') { s.quitAsk = null; s.screen = 'title'; s.series = null; s.store = null; out.seriesQuit = true; out.sfx = 'ui_back'; }
}

// The series' store between races. view comes from the series flow (flow.js storeView) and holds the series'
// own garage, so what is bought here is what the next race gets. Mel says hello; tick() counts the purse on screen.
export function enterStore(s, view) {
  s.screen = 'store'; s.quitAsk = null;
  s.store = { ...view, registry: view.weapons ?? WEAPONS, idx: 0, shown: view.garage.purse };
  s.owned = view.garage.weapons; // the pickers (and Tab/Q in the next race) read the garage's own list, live
  fitLoadout(s);
  return { say: [{ trigger: 'shop_browse', vars: storeVars(s) }] };
}
// What Mel's shop lines fill in: {name} the driver, {car} the ride, {item} what was just bought.
const ITEM_SAID = { engine: 'AN ENGINE UPGRADE', armor: 'MORE ARMOR', tires: 'NEW TIRES', nitro: 'MORE NITRO', 'ammo.forward': 'AN EXTRA GUN SHOT', 'ammo.drop': 'AN EXTRA DROP' };
const storeVars = (s, id) => ({
  name: driverDef(s.store.driver)?.short ?? '', car: vehicleStats(s.store.vehicle)?.name ?? '',
  item: ITEM_SAID[id] ?? (id?.startsWith('weapon.') ? `THE ${s.store.registry[id.slice(7)]?.name ?? ''}` : ''),
});
// The loadout can only hold weapons the pickers offer (a weapon sold back leaves it, too).
function fitLoadout(s) {
  for (const slot of ['forward', 'drop']) {
    const list = weaponChoices(s, slot);
    if (!list.includes(s.loadout[slot])) s.loadout[slot] = list[0];
  }
}

// Store rows: ENTER (or RIGHT, or a tap) buys the next level, LEFT sells back what this visit bought. The weapon
// pickers cycle with LEFT/RIGHT/ENTER; START and QUIT sit side by side. Esc only moves to QUIT, like the standings.
function storeInput(s, action, arg, out) {
  const st = s.store, rows = storeRows(s), item = rows[st.idx];
  if (s.quitAsk) { quitPrompt(s, action, arg, out); return; }
  if (action === 'select') { st.idx = hovered(out, st.idx, wrap(arg, rows.length)); return; }
  if (action === 'back') { st.idx = rows.indexOf('quit'); out.sfx = 'ui_move'; return; }
  if (action === 'up' || action === 'down') { st.idx = wrap(st.idx + (action === 'up' ? -1 : 1), rows.length); out.sfx = 'ui_move'; return; }
  if (item === 'forward' || item === 'drop') {
    const list = weaponChoices(s, item);
    s.loadout[item] = list[wrap(list.indexOf(s.loadout[item]) + (action === 'left' ? -1 : 1), list.length)];
    out.sfx = 'ui_move';
  } else if (item === 'start' || item === 'quit') {
    if (action === 'left' || action === 'right') { st.idx = rows.indexOf(item === 'start' ? 'quit' : 'start'); out.sfx = 'ui_move'; }
    else if (item === 'start') { out.seriesNext = true; out.sfx = 'ui_select'; } // the game takes over the screen
    else { s.quitAsk = { idx: 1 }; out.sfx = 'ui_select'; } // NO is the safe default
  } else if (action === 'left') sellItem(s, item, out);
  else buyItem(s, item, out);
}

function buyItem(s, id, out) {
  const st = s.store, r = buy(st.garage, id, st.registry);
  if (r.ok) { out.sfx = 'ui_buy'; out.say = [{ trigger: 'shop_buy', vars: storeVars(s, id) }]; return; }
  if (r.why === 'broke') {
    out.sfx = 'ui_broke'; out.say = [{ trigger: 'shop_broke', vars: storeVars(s, id) }];
    s.flash = { text: `NEED ${money(r.short)} MORE`, t: 1.5 };
    return;
  }
  out.sfx = 'ui_back';
  s.flash = { text: r.why === 'max' ? 'MAXED OUT' : 'ALREADY YOURS', t: 1.2 };
}

function sellItem(s, id, out) {
  const st = s.store;
  out.sfx = 'ui_back';
  if (!sellBack(st.garage, id).ok) { s.flash = { text: 'ONLY THIS VISIT\'S BUYS SELL BACK', t: 1.5 }; return; }
  fitLoadout(s);
}

// Between series races: the standings, then SERIES CHAMPION or the boss's win (<BOSS> WINS). view comes from the series flow.
// -> what the front end does: on the champion screen Mel crowns the player, once he has finished his race-end line,
// then roasts the last of the season's regular drivers on the final table (sayAfter: each line waits for the one before
// instead of cutting it off; onlyRecorded: the roast is left out, caption and all, if that name was never recorded).
export function enterSeriesScreen(s, screen, view) {
  s.screen = screen; s.series = view; s.quitAsk = null; s.seriesIdx = Math.max(0, SERIES_ITEMS[screen].indexOf('next')); // NEXT RACE first
  if (screen !== 'champion') return null;
  s.unlocks = { ...s.unlocks, ...Object.fromEntries((view.unlocked ?? []).map(k => [k, true])) };
  const say = [{ trigger: 'season_champ', vars: { name: driverDef(s.player?.driver ?? pickedDriver(s)).short } }];
  const last = seasonLast(view.table); // then she roasts the last regular on the final table (Eddie 2026-12-01, pick b)
  if (last) say.push({ trigger: 'season_loser', vars: { name: last }, onlyRecorded: true });
  return { say, sayAfter: true };
}

// The name of the last of the season's regular drivers on the final points table, as the screen draws it (ties: the
// table's own order), or null. The regulars are the player and the three rivals (the rival benched for the finale
// counts); the boss, who races only the finale, is never roasted (Eddie 2026-12-01, pick b).
export function seasonLast(table) {
  const row = table?.findLast(r => !r.isBoss);
  return (row?.driver && driverDef(row.driver)?.short) || null;
}

// HOST ONLINE asks the game for a room (the game calls enterLobby once it has a code); JOIN goes to code entry.
function goOnline(s, which) {
  if (which === 'host') return { online: 'host', sfx: 'ui_select' };
  s.screen = 'join'; s.joinCode = s.keepJoinCode ?? ''; s.keepJoinCode = null; s.joinError = null; s.joinStatus = null; // keeps a #join link's code
  return { sfx: 'ui_select' };
}

// Typing on the name and join screens (the game routes printable keys here instead of the menu actions).
export function typeChar(s, ch) {
  const c = String(ch).toUpperCase();
  if (s.screen === 'name' && /^[A-Z0-9 ]$/.test(c) && s.nameInput.length < NAME_MAX && !(c === ' ' && !s.nameInput)) s.nameInput += c;
  else if (s.screen === 'join' && /^[A-Z]$/.test(c) && s.joinCode.length < CODE_LENGTH && s.joinStatus !== 'connecting') { s.joinCode += c; s.joinError = null; }
}

// A controller button on any screen: a, b, start, y, or a direction. Most screens take it as the same action a key
// gives (A and Start confirm, B backs out). The typing screens (name, room code) put a cursor on the tap keyboard
// instead: the d-pad moves it, A types the key under it, Y deletes, Start is OK, B goes back.
export const kbIndex = s => (s.kb?.screen === s.screen ? s.kb.idx : startKey(s.screen));
export function padInput(s, button) {
  if (s.screen !== 'name' && s.screen !== 'join') {
    const action = { up: 'up', down: 'down', left: 'left', right: 'right', a: 'ok', start: 'ok', b: 'back' }[button];
    return action ? input(s, action) : {};
  }
  const idx = kbIndex(s), keys = softKeys(s.screen);
  if (['up', 'down', 'left', 'right'].includes(button)) { s.kb = { screen: s.screen, idx: moveKey(s.screen, idx, button) }; return { sfx: 'ui_move' }; }
  if (button === 'a') return pressKey(s, keys[idx].k);
  if (button === 'y') { backspace(s); return { sfx: 'ui_move' }; }
  if (button === 'start') return input(s, 'ok');
  if (button === 'b') return input(s, 'back');
  return {};
}

// A key on the tap keyboard (softKeyboard.js): a letter or digit, SPC, DEL, OK or BACK.
export function pressKey(s, k) {
  if (k === 'OK') return input(s, 'ok');
  if (k === 'BACK') return input(s, 'back');
  if (k === 'DEL') backspace(s); else typeChar(s, k === 'SPC' ? ' ' : k);
  return { sfx: 'ui_move' };
}

export function backspace(s) {
  if (s.screen === 'name') s.nameInput = s.nameInput.slice(0, -1);
  else if (s.screen === 'join' && s.joinStatus !== 'connecting') s.joinCode = s.joinCode.slice(0, -1);
}

const JOIN_ERRORS = {
  'no-host': 'NO RACE WITH THAT CODE. CHECK IT AND TRY AGAIN',
  offline: 'COULD NOT REACH THE INTERNET. CHECK YOUR INTERNET AND TRY AGAIN',
  timeout: 'COULD NOT CONNECT. CHECK THE CODE OR TRY AGAIN',
  full: 'THAT RACE IS FULL (4 PLAYERS)',
  busy: 'THEY ARE ALREADY RACING. JOIN WHEN THE RACE ENDS',
  unsupported: 'THIS BROWSER CANNOT PLAY ONLINE',
  version: 'YOU AND THE HOST HAVE DIFFERENT VERSIONS OF THE GAME. BOTH OF YOU RELOAD',
};
export function setJoinError(s, why) {
  s.joinStatus = null;
  s.joinError = JOIN_ERRORS[why] ?? JOIN_ERRORS.timeout;
}

export function enterLobby(s, { role, code }) {
  s.online = role; s.screen = 'lobby';
  s.lobby = { role, code, seats: [], items: role === 'host' ? ['pick', 'start', 'leave'] : ['pick', 'leave'], idx: 0, picked: false };
}

export function setLobbySeats(s, seats) { if (s.lobby) s.lobby.seats = seats; }

// The online race was started by the host: show the VS screen for these four, then race.
export function enterVs(s, player, rivals) {
  s.player = player; s.vs = { rivals, timer: 0 }; s.screen = 'vs';
}

export function tick(s, dt) {
  s.t += dt;
  if (s.screen === 'intro') {
    if (stepIntro(s.intro, dt, s.introEnded).phase === 'done') { s.screen = 'title'; s.titleAt = s.t; return { speak: TITLE_SPEAK, introStop: true }; }
    return {};
  }
  if (s.flash && (s.flash.t -= dt) <= 0) s.flash = null;
  if (s.screen === 'store' && s.store) { // the purse on screen counts down (or back up, on a sell back) to the real one
    const st = s.store, d = st.garage.purse - st.shown;
    st.shown = Math.abs(d) < 1 ? st.garage.purse : st.shown + Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * 12 * dt, 8000 * dt));
  }
  if (s.screen === 'vs' && (s.vs.timer += dt) >= VS_TIME) {
    s.screen = 'race';
    return { start: { mode: 'race', player: s.player, rivals: s.vs.rivals } };
  }
  return {};
}
