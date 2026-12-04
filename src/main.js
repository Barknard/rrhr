import { TRACKS, SERIES } from './track/tracks.js';
import { QUICK_RACE, PACKS, packOf, themeOf } from './kit/packs.js';
import { buildTrack } from './track/buildTrack.js';
import { vehicleStats, driverDef } from './series/bosses.js';
import { createSeriesFlow } from './series/flow.js';
import { TRANSMISSIONS, drawTransmissionFrame, transmissionKey, hostOf } from './ui/transmission.js';
import { createTransmissionVoice, startTransmission } from './ui/transmissionVoice.js';
import { stickDrive } from './game/stick.js';
import { softLayout, createTouchControls, isPortrait, createFullscreenAsker, padClearX } from './game/touch.js';
import { RIGS } from './cars/rigs/index.js';
import { bakeRig, bakedRig } from './cars/rigs/rig.js';
import { rigsReady, warmRace, warm, hold } from './cars/rigs/baker.js';
import { createAnim, stepAnim, feedAnim } from './cars/anim.js';
import { bakeWorld, KIND, kindAt } from './render/world/bakeWorld.js';
import { createWorldCache, workerBake } from './game/worlds.js';
import { warmScars } from './render/world/scars.js';
import { drawScene, bakeSceneSprites } from './render/scene.js';
import { createVehicleDrawer } from './render/vehicleDraw.js';
import { createFx, absorbEvents, emitVehicle, emitEntities, emitCarFx, emitAmbient, stepFx } from './render/fx/fx.js';
import { drawHud, resultsHint as quickHint, afterRaceTap } from './render/hud.js';
import { COLOR, TIMING, LAYOUT, tint, drawStyled, styledWidth } from './ui/theme.js';
import { createCamera, scaleForWindow, introFocus, VIEW_W, VIEW_H } from './game/camera.js';
import { createIntroHold, hearIntro, stepIntroHold, skipIntro, holding } from './game/introHold.js';
import { createBossLines, kingCinderFirst, drawBossTalking, BOSS_DRIVER, KING_ON_GRID } from './game/bossIntro.js';
import { drawCaption } from './ui/drawScreens.js';
import { gridToScreen } from './core/iso.js';
import { createInput } from './game/input.js';
import { createPads, padState, padDrives, routePresses, padOverride } from './game/gamepad.js';
import { debugEnabled, fastFactor } from './game/debug.js';
import { previewUnreleased, openSeries, lockedContent } from './series/release.js';
import { createPauseMenu, pauseTitle, pauseInput, pauseRects, PAUSE_LABEL } from './game/pauseMenu.js';
import { createHitRegions, toCanvas } from './ui/hitRegions.js';
import { createRace, stepRace, COUNTDOWN, standings } from './game/race.js';
import { layoutTags, drawTags } from './render/nameTags.js';
import { cpuInput } from './ai/cpuDriver.js';
import { WEAPONS, loadoutChoices } from './combat/weapons.js';
import { bonusBanner, eventBanner } from './render/weapons/index.js';
import { createFrontEnd } from './ui/frontEnd.js';
import { createAudio } from './audio/audioPlayer.js';
import { createVoice } from './audio/voice.js';
import { soundsForEvents, engineFor, engineMix, createGrind, musicFor, RACE_SFX } from './audio/soundMap.js';
import { introTrigger, introVars } from './audio/announcer.js';
import { portraitCanvas, bakePortraits, createShowcase } from './ui/showcase.js';
import { createMinimap } from './render/minimap.js';
import { createOnline, playerIdFrom } from './net/online.js';
import { enterLobby, setLobbySeats, setJoinError, enterVs, weaponChoices } from './ui/screens.js';

const STEP = 1 / 60;
const LAPS = 4;
// The CPUs' loadouts: any start or store weapon, in a series too (rivals are not shopping for guns: they upgrade on
// their schedule, and a random gun each race is what they had before the store).
const FORWARD = loadoutChoices('forward'), DROP = loadoutChoices('drop');
const choices = slot => weaponChoices(fe.state, slot); // Tab/Q: the same list the pickers offer (a series: what you bought)

const screen = document.getElementById('screen');
screen.width = VIEW_W; screen.height = VIEW_H;
const ctx = screen.getContext('2d');
ctx.imageSmoothingEnabled = false;
// Touch mode (a phone or tablet): on with a coarse pointer or the first touch. The canvas then fills the height at a
// fractional scale (still pixelated), with the soft buttons in the side bars or floating over the edges.
let touchMode = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
const upright = () => touchMode && isPortrait(innerWidth, innerHeight);
function fit() {
  if (touchMode) {
    const g = softLayout(innerWidth, innerHeight).game;
    screen.style.width = `${g.w}px`; screen.style.height = `${g.h}px`;
    return;
  }
  const dpr = devicePixelRatio || 1;
  const s = scaleForWindow(innerWidth, innerHeight, dpr);
  screen.style.width = `${(VIEW_W * s) / dpr}px`;
  screen.style.height = `${(VIEW_H * s) / dpr}px`;
}
addEventListener('resize', fit);
fit();
// A tap asks for fullscreen and a landscape lock where the browser allows it. It must be touchend: touchstart is
// not a user activation, so Android Chrome refuses it. A refusal is asked again on the next tap.
const goFull = createFullscreenAsker(document, globalThis.screen);
addEventListener('touchstart', () => {
  if (!touchMode) { touchMode = true; fe.setTouch(true); fit(); }
}, { passive: true });
addEventListener('touchend', () => { if (touchMode) goFull(); }, { passive: true });

function loading(msg) {
  ctx.fillStyle = COLOR.loadBg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStyled(ctx, msg, VIEW_W / 2, (VIEW_H / 2 - 5) | 0, 'body', 'gold', { align: 'center' });
}
const nextFrame = () => new Promise(r => setTimeout(r, 30)); // let the loading text paint before heavy baking

const QUICK_TRACK = QUICK_RACE; // the quick race and online play: the one course whose pack file says quickRace
const quickTrack = buildTrack(TRACKS[QUICK_TRACK]);
let track = quickTrack, minimap = createMinimap(track, { w: 120, h: 76 }); // set per race by startScene
let world, sprites, vdraw, frame;
let loadout = { forward: 'arc', drop: 'mine' };
let race = null, player, camera, fx, vehicles = [], banner = null, bannerTimer = 0, t = 0;
let mode = 'menu', combos = null, raceKey = null; // menu: the front end owns the screen; race / transmission: the game does
const pick = arr => arr[(Math.random() * arr.length) | 0];
// Sound: one player and Mel's voice for the page. Browsers allow audio only after a tap or key, so the first one unlocks it.
const audio = createAudio(), voice = createVoice({ audio });
for (const k of ['pointerdown', 'keydown', 'touchend']) addEventListener(k, () => audio.unlock(), { passive: true });
let hushed = false; // the race is paused: everything waits
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else if (!hushed) audio.resume(); });
let throttleNow = 0; // the player's throttle this step, for the engine's note
let introHold = null; // offline, the race waits before its countdown while Mel reads the intro and the camera tours the course
const bossLines = createBossLines(); // King Cinder's say before the finale (game/bossIntro.js)
// THE LOCK (series/release.js): a series not released is reachable only on the owner's own machine (localhost or
// 127.0.0.1 with ?packs=all). Read once, here, from the address; a const nothing outside this module can change.
const PREVIEW = previewUnreleased(location.hostname, location.search);
const LOCKED = lockedContent(PREVIEW);
// A race on a locked series' course, or with its boss or its cars on the grid: refused, by whatever path it was asked.
const lockedRace = (key, cars) => LOCKED.tracks.has(key) || cars.some(c => LOCKED.vehicles.has(c.vehicle) || LOCKED.drivers.has(c.driver));
const fe = createFrontEnd(screen, { onLeave: () => { location.href = 'about:blank'; }, audio, voice, preview: PREVIEW });
fe.setTouch(touchMode);
const FAST = fastFactor(location.hostname, location.search); // debug only: run races 4x for play-testing a series
// The series in play (offline only): the flow says what comes next; seriesIds maps race car i to its series id.
let series = null, seriesIds = null, fromScreen = 'vs', finishedFor = 0;
// Online: net is null offline, else { role: 'host' | 'guest', session, code }. The race being drawn is the host's
// real race, or a guest's view of it (shaped the same, so everything below draws either).
const online = createOnline({ track: quickTrack, playerId: playerIdFrom(globalThis.localStorage) });
let net = null, joinToken = 0, hostLeftAt = null, opening = false;
let pendingJoin = (location.hash.match(/join=([A-Za-z]{4})/) ?? [])[1]?.toUpperCase() ?? null; // a shared #join=CODE link

// A track's world takes seconds to bake, in a worker. The quick race's starts now so it is usually ready long before the
// first race while the menus keep animating; other tracks bake when a race (or the series) asks for them.
// No workers: bake on this thread, once (the cache keeps the result).
const worlds = createWorldCache({
  bake: workerBake,
  fallback: async key => {
    const t = buildTrack(TRACKS[key]);
    loading(`BUILDING ${t.def.name.toUpperCase()}`);
    await nextFrame();
    return bakeWorld(t);
  },
});
worlds.prefetch(QUICK_TRACK);
// The flyover behind the series title card draws the series' first course: held from the series start until a race on another track
// starts. Only the world in play and, in a series, the next course's stay held (ensureWorld), so a series never keeps
// a third world (each is 125-190 MB).
let flyWorld = null, nextKey = null; // nextKey: the series' next course, baking while this one races
worlds.get(QUICK_TRACK).catch(() => {});

// While the world finishes baking: a "get ready" card that keeps moving (the bake no longer blocks the page).
let loadT = 0;
function drawLoadingCard(dt) {
  loadT += dt;
  ctx.fillStyle = COLOR.loadBg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = tint('glow', 0.22 + 0.08 * Math.sin(loadT * 3));
  ctx.beginPath(); ctx.ellipse(VIEW_W / 2, VIEW_H / 2, 250, 80, 0, 0, Math.PI * 2); ctx.fill();
  const big = 'GET READY', name = `${track.def.name.toUpperCase()}   ${LAPS} LAPS`, dots = '.'.repeat(1 + (Math.floor(loadT * 3) % 3));
  drawStyled(ctx, big, VIEW_W / 2, LAYOUT.loading.bigY, 'huge', 'gold', { align: 'center' });
  drawStyled(ctx, name, VIEW_W / 2, LAYOUT.loading.nameY, 'body', 'text', { align: 'center' });
  drawStyled(ctx, `WARMING UP THE LAVA${dots}`, (VIEW_W - styledWidth('WARMING UP THE LAVA...', 'small')) / 2 | 0, LAYOUT.loading.dotsY, 'small', 'muted'); // left-anchored so the dots don't shift it
}

async function ensureWorld(key) {
  world = await worlds.get(key);
  worlds.keepOnly(key, ...(series && nextKey ? [nextKey] : []));
  if (flyWorld !== world) flyWorld = null;
  prepSprites();
}
function prepSprites() {
  if (sprites) return;
  sprites = bakeSceneSprites();
  vdraw = createVehicleDrawer();
  const img = ctx.createImageData(VIEW_W, VIEW_H);
  frame = { img, u32: new Uint32Array(img.data.buffer) };
}

// combos: [{ driver, vehicle, loadout?, human? }] in grid order (yours is the human one, or the first). R reuses the
// same four on the same track. Boss keys resolve through vehicleStats / driverDef.
async function newRace(next = combos, key = raceKey ?? QUICK_TRACK) {
  if (lockedRace(key, next)) { console.warn(`not released: ${key}`); return; }
  pm = null;
  combos = next; raceKey = key;
  const me = Math.max(0, combos.findIndex(c => c.human));
  if (combos[me].loadout) loadout = { ...combos[me].loadout }; // the weapons picked on the ride screen
  const entrants = combos.map(({ driver, vehicle, upgrades }, i) => ({ // upgrades: a series car's store levels
    key: vehicle, driver, upgrades, name: driverDef(driver).short.toUpperCase(), human: i === me, color: vehicleStats(vehicle).color,
    loadout: i !== me ? { forward: pick(FORWARD), drop: pick(DROP) } : { ...loadout },
  }));
  const trk = key === QUICK_TRACK ? quickTrack : buildTrack(TRACKS[key]);
  await startScene(createRace({ track: trk, entrants, laps: LAPS, seed: (Math.random() * 1e9) | 0 }), me, key, trk);
}

// Everything a race needs on screen, for a local race, the host's race or a guest's view of it.
// mySeat: which car is yours (a guest who is only watching follows car 0). key: which track's world to draw on.
async function startScene(raceObj, mySeat, key = QUICK_TRACK, trk = key === QUICK_TRACK ? quickTrack : buildTrack(TRACKS[key])) {
  if (lockedRace(key, raceObj.cars.map(c => ({ vehicle: c.key, driver: c.stats.driver })))) { console.warn(`not released: ${key}`); return; }
  mode = 'loading';
  fe.suspend();
  track = trk;
  minimap = createMinimap(track, { w: 120, h: 76 });
  // the cars bake in the background baker's worker (cars/rigs/baker.js) while the world loads; the race waits for
  // their base sprites on the loading card, then their tilt and damage sprites follow in the background
  const keys = raceObj.cars.map(c => c.key), rigs = keys.map(k => RIGS[k]);
  hold('race', rigs); hold('next', []); warmed = ''; // the last race's cars that are not in this one are let go
  const carsReady = rigsReady(rigs);
  // the portraits this race can show (the HUD's driver, open and blinking; King Cinder's four when he talks on the grid)
  // are built now, behind the loading card, instead of on the race's first frame and three seconds in
  const myFace = raceObj.cars[Math.max(0, mySeat)].stats.driver, kingOn = KING_ON_GRID && !net && raceObj.cars.some(c => c.stats.driver === BOSS_DRIVER);
  const facesReady = bakePortraits([[myFace, 0], [myFace, 1], ...(kingOn ? [0, 1, 2, 3].map(f => [BOSS_DRIVER, f]) : [])]);
  await ensureWorld(key);
  warmScars(world, track); // a clean track for this race, and the mark writers compiled before the first blast
  if (rigs.some(r => !bakedRig(r))) { loading(`LOADING ${keys.map(k => vehicleStats(k).name).join(' - ')}`); await nextFrame(); }
  await carsReady;
  await facesReady;
  for (const k of keys) RIGS[k].baked = bakeRig(RIGS[k]); // (in already; where there is no worker, baked here)
  warmRace(rigs);
  race = raceObj;
  player = race.cars[Math.max(0, mySeat)];
  loadout = { ...player.loadout };
  camera = createCamera();
  fx = createFx();
  vehicles = race.cars.map(car => ({ car, rig: RIGS[car.key], baked: RIGS[car.key].baked, anim: createAnim() }));
  flash(`${vehicleStats(player.key).name} - ${WEAPONS[loadout.forward].name} + ${WEAPONS[loadout.drop].name}`, 3);
  skipIntro(introHold); introHold = null; // (a restart mid-intro: the old one's late line changes nothing)
  if (net?.role !== 'guest') { // guests get the host's lines; with King Cinder on the grid, Mel announces him instead
    // (any boss: King Cinder's entrance names him; Charlie's, and any later boss's, is Mel's generic set with his name)
    const boss = race.cars.find(c => c.stats.driver === BOSS_DRIVER);
    if (boss && !net) { // offline, the King has his say first, then Mel and the tour (game/bossIntro.js)
      const hold = introHold = kingCinderFirst({ track, car: player, boss, lines: bossLines, audio, settings: () => fe.state.settings, hush: fe.hush, then: () => melIntro(true, hold) });
    } else melIntro(!!boss);
  }
  audio.preload([...RACE_SFX, engineFor(player.key)]);
  finishedFor = 0;
  fe.transition(fromScreen, 'race'); // shutter from the VS screen, static out of a transmission
  mode = 'race';
}

// Mel's race intro (the boss's entrance, a series opener, or the track's: audio/announcer.js introTrigger); hold: the
// finale's, King Cinder done with it.
function melIntro(boss, hold = null) {
  const intro = fe.announcer.say(introTrigger(race, series?.series.race ?? null), { track: track.def.name, last: race.cars[race.cars.length - 1].name, ...introVars(race) });
  let readSecs = 0;
  if (intro) { readSecs = fe.caption(intro.text); if (net) net.session.caption(intro.text); }
  // Offline, the countdown waits for Mel to finish the intro while the camera tours the course (game/introHold.js);
  // with no voice to wait for it starts at once, or once his caption has been read.
  if (intro && !net) hearIntro(introHold = Object.assign(hold ?? createIntroHold({ track, car: player }), { readSecs }), onStart => fe.talk(intro, onStart));
  else if (intro) fe.speak(intro);
  else skipIntro(hold);
}

// Enter, Space, a click or a tap during the intro tour: Mel stops and the countdown starts.
function skipTour() { if (skipIntro(introHold)) fe.hush(); }

function toMenu() {
  pm = null;
  if (skipIntro(introHold)) fe.hush(); // quit mid-intro: Mel (or the King) doesn't follow you to the menu
  fe.announcer.save();
  race = null;
  mode = 'menu';
  if (series) { series = null; fe.toTitle(); return; } // Esc quits the series
  if (net?.role === 'host') net.session.backToLobby(); // the race ends for everyone
  else if (net?.role === 'guest') net.session.leaveRace(); // a CPU drives your car home
  if (net) fe.toLobby(); else fe.toSelect(); // online: back to the lobby to race your friends again
}

// A guest's race ended by the host going back to the lobby.
function guestToLobby(message) {
  pm = null;
  race = null; mode = 'menu';
  fe.toLobby();
  fe.state.flash = { text: message, t: 3 };
}

const ONLINE_ERRORS = {
  version: 'YOU AND THE HOST HAVE DIFFERENT VERSIONS OF THE GAME',
  'bad-start': 'THE HOST SENT A RACE THIS GAME CANNOT READ',
};

function leaveOnline(message) {
  pm = null;
  net?.session.close();
  net = null; hostLeftAt = null;
  race = null; mode = 'menu';
  fe.toTitle(message);
}

function flash(text, secs = TIMING.bannerSecs) { banner = text; bannerTimer = secs; }
const cycle = (arr, cur) => arr[(arr.indexOf(cur) + 1) % arr.length];

// Mid-race, restarting (R) or quitting to the menu (Esc) takes a second press of the same key within 1.5s.
const armed = {};
function confirmKey(code, message) {
  if (!race || race.phase !== 'racing' || t < (armed[code] ?? -1)) { armed[code] = -1; return true; }
  armed[code] = t + 1.5;
  flash(message, 1.5);
  return false;
}

// Offline races pause when the window loses focus (a click elsewhere shouldn't get you wrecked); online can't wait.
let paused = false;
addEventListener('blur', () => { if (mode === 'race' && !net && !pm && race?.phase !== 'finished') paused = true; });

// The pause overlay (Esc, or the PAUSE soft button): RESUME / QUIT TO MENU; online it can't stop the race, so it
// offers RESUME / LEAVE RACE. See game/pauseMenu.js.
let pm = null;
const pmHits = createHitRegions();
const PM_KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back' };
function openPauseMenu() {
  if (mode !== 'race' || pm || !race || race.phase === 'finished' || upright()) return;
  pm = createPauseMenu({ series: !!series, online: !!net });
}
function pauseAction(action, arg) {
  if (!pm) return;
  const done = pauseInput(pm, action, arg);
  if (!done) return;
  if (done === 'resume') { pm = null; input.read(); } // (flushes the keys tapped while it was up)
  else if (done === 'leave') leaveOnline(); else toMenu();
}

const SKIP_KEYS = new Set(['Enter', 'NumpadEnter', 'Escape', 'Space']);
const input = createInput(window, code => {
  if (mode === 'transmission') { if (SKIP_KEYS.has(code)) skipTransmission(); return; }
  if (mode !== 'race') return;
  if (paused) { if (!upright()) { paused = false; input.read(); } return; } // any key resumes, and doesn't also fire
  if (pm) { if (PM_KEYS[code]) pauseAction(PM_KEYS[code]); return; }
  if (introHold && SKIP_KEYS.has(code) && code !== 'Escape') { skipTour(); return; } // (Esc pauses, as in the countdown)
  if (series && race?.phase === 'finished') { if (SKIP_KEYS.has(code)) seriesAfterRace(); return; }
  if (code === 'Escape') { if (race?.phase === 'finished') toMenu(); else openPauseMenu(); return; }
  if (net) return; // online: the host starts races from the lobby, and loadouts are locked once you're in
  if (code === 'KeyR' && confirmKey(code, 'PRESS R AGAIN TO RESTART')) newRace();
  if (code === 'Tab') { loadout.forward = cycle(choices('forward'), loadout.forward); player.loadout.forward = loadout.forward; flash(`FORWARD: ${WEAPONS[loadout.forward].name}`, 1.2); }
  if (code === 'KeyQ') { loadout.drop = cycle(choices('drop'), loadout.drop); player.loadout.drop = loadout.drop; flash(`DROP: ${WEAPONS[loadout.drop].name}`, 1.2); }
});

// ---------- the controller ----------
// Polled once a frame (a pad sends no events for presses). Driving goes into the same input object the keys and the
// phone use; button presses become the key presses each screen already handles, so no screen needs pad code.
const pads = createPads();
let padMode = false; // the last thing used was a controller: hints say A / B / D-PAD (a key press switches back)
let padWasActive = false;
function setPadMode(on) { if (padMode !== on) { padMode = on; fe.setPad(on); } }
addEventListener('gamepaddisconnected', e => pads.disconnect(e.gamepad.index));
for (const k of ['keydown', 'pointerdown', 'touchstart']) addEventListener(k, () => setPadMode(false), { passive: true });
function padFrame(dt) {
  const state = padState({ mode, paused, pm: !!pm, finished: race?.phase === 'finished', series: !!series }), drive = padDrives(state);
  const out = pads.poll(navigator.getGamepads?.() ?? [], dt, drive ? 'drive' : 'menu');
  input.setPad(drive ? out.drive : null);
  if ((out.active && !padWasActive) || out.presses.length) { setPadMode(true); audio.unlock(); }
  padWasActive = out.active;
  routePresses(out.presses, state, { menu: b => { if (mode === 'menu') fe.padPress(b); }, key: code => input.press(code) }); // (a loading race ignores menu buttons)
  if (out.lost && mode === 'race' && !net && !pm && race?.phase !== 'finished') paused = true; // unplugged mid-race: it waits, like a lost window
}

// Short practical banners (pickups, laps); the announcer's commentary runs as captions alongside.
function narrate(events) {
  for (const e of events) {
    const own = eventBanner(e, player); // a weapon's own event (SHIELD UP!, YOU'RE STUNNED!)
    if (own) { flash(own, 1.2); continue; }
    if (e.type === 'go') { fx.shake = Math.max(fx.shake, 7); fx.flash = Math.max(fx.flash, 0.1); continue; } // GO lands like a punch
    if (e.type === 'count') { fx.shake = Math.max(fx.shake, 2); continue; }
    if (e.type === 'empty' && e.car === player) { flash(e.slot === 'forward' ? 'OUT OF AMMO - REFILLS NEXT LAP' : 'NO DROPS LEFT - REFILLS NEXT LAP', 1.2); continue; }
    if (e.type === 'wreck' && e.car === player) flash(e.attacker ? `WRECKED BY ${e.attacker.name}!` : 'YOU BLEW UP!');
    else if (e.type === 'wreck' && e.attacker === player) flash(`YOU WRECKED ${e.car.name}!`);
    else if (e.type === 'flyoff' && e.car === player) flash('OVER THE WALL!');
    else if (e.type === 'fell' && e.car === player) flash(e.flyoff ? 'INTO THE LAVA!' : 'INTO THE PIT!');
    else if (e.type === 'lap' && e.car === player && e.lap < race.laps) flash(e.lap === race.laps - 1 ? 'FINAL LAP!' : `LAP ${e.lap + 1}`);
    else if (e.type === 'pickup' && e.car === player) {
      const c = e.content;
      flash(c.kind === 'bonus' ? bonusBanner(c.weapon) : c.kind === 'turbo' ? 'TURBO JACKPOT!' : 'BOMB! PASS IT ON!');
    } else if (e.type === 'bombPass' && e.target === player) flash(`${e.car.name} GAVE YOU THE BOMB!`);
    else if (e.type === 'tumble' && e.car === player) flash('BAD LANDING!');
  }
}

// Turrets and gunners look at the nearest rival (drawing only).
function aimOf(car) {
  let best = null, bd = 6;
  for (const o of race.cars) {
    if (o === car || o.wrecked || o.fallen) continue;
    const d = Math.hypot(o.x - car.x, o.y - car.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best ? Math.atan2(best.y - car.y, best.x - car.x) : car.heading;
}

function viewTopLeft() {
  return { x: Math.round(world.origin.x + camera.x - VIEW_W / 2), y: Math.round(world.origin.y + camera.y - VIEW_H * 0.55) };
}

function update(dt) {
  const mine = input.read();
  if (mine.stick && player) Object.assign(mine, stickDrive(mine.stick, player)); // the phone's thumb stick (or the pad's left stick) drives
  padOverride(mine); // a pad's trigger sets the gas and its d-pad the steer
  throttleNow = mine.throttle ?? 0;
  if (introHold) { // Mel's intro: the world and the camera run, the race itself waits
    camera.snap(stepIntroHold(introHold, dt));
    if (holding(introHold)) fe.announcer.tick(dt); else introHold = null; // the countdown sweep starts where the camera is
    animateWorld(dt);
    return;
  }
  if (net?.role === 'guest') {
    if (!net.session.view) { guestToLobby('THE HOST WENT BACK TO THE LOBBY'); return; }
    net.session.frame(dt, mine);
    for (const c of net.session.captions.splice(0)) fe.caption(c);
    if (net.session.hostLeft && hostLeftAt === null) { hostLeftAt = t; flash('THE HOST LEFT THE RACE', 3); }
    if (hostLeftAt !== null && t - hostLeftAt > 3) { leaveOnline('THE HOST LEFT THE RACE'); return; }
  } else {
    if (net?.role === 'host') net.session.step(dt, mine);
    else stepRace(race, race.cars.map(c => (c.human ? mine : cpuInput(race, c, dt))), dt);
    const line = fe.announcer.hear(race, dt);
    if (line) { fe.caption(line.text); fe.speak(line); if (net) net.session.caption(line.text); }
  }
  absorbEvents(fx, race.events);
  for (const v of vehicles) feedAnim(v.anim, v.car, race.events); // hit flash and jolt, the bad-landing flop
  for (const snd of soundsForEvents(race.events, player, race)) audio.play(snd.id, { gain: snd.gain });
  narrate(race.events);
  race.events.length = 0;
  animateWorld(dt);
  if ((bannerTimer -= dt) <= 0) banner = null;
  camera.update(race.phase === 'countdown' ? introFocus(track, player, race.countdown, COUNTDOWN) : player, dt); // the countdown flyover
}

// What moves without the race being stepped: the cars' idle animation and exhaust, and the world's own ambience.
function animateWorld(dt) {
  for (const v of vehicles) {
    stepAnim(v.anim, v.car, dt, v.rig.stride ?? 1, race.track.groundAt);
    v.anim.aim = aimOf(v.car);
    if (!v.car.wrecked && !v.car.fallen && !v.car.flying) emitVehicle(fx, v.car, v.anim, v.rig, dt);
    emitCarFx(fx, v.car, v.anim, v.rig, dt); // landing dust, smoke by armour, the hulk's smoke
  }
  emitEntities(fx, race.entities, dt); // the weapons' trails
  // its theme's (src/kit/api.js): embers and bubbles over a few random sea pixels on screen (seaFx), smoke from its
  // smoking props
  const theme = themeOf(world.theme), props = theme.props ?? {}, tl = viewTopLeft(), sea = [];
  for (let k = 0; k < 4; k++) {
    const px = tl.x + ((Math.random() * VIEW_W) | 0), py = tl.y + ((Math.random() * VIEW_H) | 0);
    if (px < 0 || py < 0 || px >= world.W || py >= world.H || kindAt(world, px, py) !== KIND.LAVA) continue;
    const a = (px - world.origin.x) / 28, b = (py - world.origin.y) / 14;
    sea.push([(a + b) / 2, (b - a) / 2]);
  }
  const stacks = world.props.filter(p => props[p.type]?.smoke).map(p => ({ x: p.x, y: p.y, top: props[p.type].top }));
  emitAmbient(fx, theme.seaFx === 'embers' ? sea : [], stacks, dt);
  stepFx(fx, dt);
}

// A name-tag card above every live car for the whole race, YOU on the player's.
function drawNameTags(tl) {
  const project = c => { const p = gridToScreen(c.x, c.y, c.z); return { x: world.origin.x + p.x - tl.x, y: world.origin.y + p.y - tl.y }; };
  drawTags(ctx, layoutTags(race.cars, project, standings(race), player), player);
}

const SERIES_HINT = { keys: 'ENTER OR CLICK FOR THE STANDINGS', touch: 'TAP FOR THE STANDINGS', pad: 'A OR CLICK FOR THE STANDINGS' };
function render() {
  const tl = viewTopLeft();
  const sh = fx.shake ? Math.round((Math.random() - 0.5) * fx.shake) : 0, sv = fx.shake ? Math.round((Math.random() - 0.5) * fx.shake) : 0;
  drawScene(ctx, { race, world, frame, cam: { x: tl.x + sh, y: tl.y + sv }, t, fx, sprites, vehicles, vdraw, viewW: VIEW_W, viewH: VIEW_H });
  if (introHold) { // the course tour: no tags or HUD over a view far from the cars (Mel's caption still shows)
    drawBossTalking(ctx, introHold, t, { portrait: portraitCanvas, drawCaption, place: { x: 236, w: VIEW_W - 244 }, captions: fe.state.settings.captions });
    return;
  }
  drawNameTags(tl);
  const resultsHint = series ? (finishedFor >= TIMING.seriesResultsSecs ? SERIES_HINT[touchMode ? 'touch' : padMode ? 'pad' : 'keys'] : ' ') : net ? undefined : quickHint(touchMode, padMode);
  drawHud(ctx, { race, player, banner, t, portrait: portraitCanvas(player.stats.driver, t % 3.2 > 3 ? 1 : 0), minimap, resultsHint, pad: padMode && !touchMode,
    panelX: softShown ? padClearX(innerWidth, innerHeight) : null }); // clear of the phone d-pad
}

// ---------- the series ----------
// The pack of the series in play (packs/<key>/, through the registry): the flyover, the ride and the transmission
// read it; the first series' when none is in play.
const seriesPack = () => packOf(series?.series.def.key) ?? PACKS[0];
function startSeries(pick, key) {
  const def = openSeries(PREVIEW).find(d => d.key === key) ?? SERIES[0]; // the title menu's SERIES pick (a later one once unlocked); never a locked one
  series = createSeriesFlow({ def, player: pick, rng: Math.random, storage: globalThis.localStorage ?? null, weapons: WEAPONS });
  const pack = seriesPack();
  transAssets.pack = pack;
  flyKey = pack.courses[0].key; flyTrack = flyKey === QUICK_TRACK ? quickTrack : buildTrack(TRACKS[flyKey]); flyRace = null; // the title card flies the series' first course
  loadout = { ...pick.loadout };
  fe.suspend();
  fromScreen = 'ride';
  mode = 'loading'; // the flyover needs the first course's world and the scene sprites
  worlds.get(flyKey).then(w => { flyWorld = w; prepSprites(); if (series) seriesStep(series.begin()); })
    .catch(err => { console.error(err); series = null; mode = 'menu'; fe.toTitle('COULD NOT LOAD THE SERIES'); });
}

function seriesStep(r) {
  if (r.screen === 'store') { fe.showStore(r.view); return; } // between races: the store, then next() again
  if (r.transmission) { playTransmission(r.transmission, () => seriesStep(series.next())); return; }
  const { track: key, nextTrack, entrants } = r.race;
  nextKey = nextTrack;
  seriesIds = entrants.map(e => e.id);
  const grid = entrants.map(e => ({ driver: e.driver, vehicle: e.vehicle, upgrades: e.upgrades, human: !!e.isPlayer, loadout: e.isPlayer ? { ...loadout } : undefined }));
  newRace(grid, key).then(() => { if (nextTrack) worlds.prefetch(nextTrack); }); // the next course bakes while this one races
}

// The race is over: points, then the standings (or the champion / beaten screen) with a flame wipe.
function seriesAfterRace() {
  if (!series || finishedFor < TIMING.seriesResultsSecs) return;
  const res = series.finish(standings(race).map(c => seriesIds[c.id]), Object.fromEntries(race.cars.map(c => [seriesIds[c.id], c.kills]))); // kills: the wreck bonus
  fe.announcer.save();
  race = null; mode = 'menu';
  fe.state.loadout = { ...loadout }; // the store's weapon pickers start from what you raced with
  fe.showSeries(res.screen, res.view);
}

// ---------- the transmission ----------
let trans = null; // the transmission playing (ui/transmission.js createTransmissionRun) and then, what follows it
const transShow = createShowcase(), flyFx = createFx();
let flyRace = null, flyKey = QUICK_TRACK, flyTrack = quickTrack; // the course the title card flies over
// pack: the pack of the series whose transmission plays (set as it starts), for whatever reads the series from it.
const transAssets = {
  name: 'DRIVER',
  pack: PACKS[0],
  portrait: portraitCanvas,
  // The series' first course through the game's own renderer: the camera glides round the track.
  flyover(c, secs) {
    if (!flyWorld || !sprites) { c.fillStyle = COLOR.loadBg; c.fillRect(0, 0, VIEW_W, VIEW_H); return; }
    flyRace ??= createRace({ track: flyTrack, entrants: [], laps: 1, seed: 1 });
    const p = flyTrack.pointAt((secs * 7) % flyTrack.length), sp = gridToScreen(p.x, p.y, 0);
    const cam = { x: Math.round(flyWorld.origin.x + sp.x - VIEW_W / 2), y: Math.round(flyWorld.origin.y + sp.y - VIEW_H / 2) };
    drawScene(c, { race: flyRace, world: flyWorld, frame, cam, t: secs, fx: flyFx, sprites, vehicles: [], vdraw, viewW: VIEW_W, viewH: VIEW_H });
  },
  // The series boss's car on a turntable, big.
  ride(c, secs) {
    c.fillStyle = COLOR.loadBg; c.fillRect(0, 0, VIEW_W, VIEW_H);
    const v = transShow.vehicle(transAssets.pack.boss.car.key, secs * 0.8, STEP); // his pack's boss car
    if (!v) return;
    c.imageSmoothingEnabled = false;
    const k = 3, size = v.canvas.width * k;
    c.drawImage(v.canvas, Math.round(VIEW_W / 2 - v.anchor * k), Math.round(VIEW_H * 0.62 - v.anchor * k), size, size);
  },
};
// Each boss speaks his lines from assets/audio/boss/<his key>/ (ui/transmissionVoice.js); a boss with no recordings
// there plays his transmissions as text, and speaks once his takes are added, with no code change.
// (pack: the boss's pack, handed on for the voice to read his recordings from once they live there)
const bossVoices = new Map(), voiceOf = (boss, pack) => bossVoices.get(boss) ?? bossVoices.set(boss, createTransmissionVoice({ audio, hush: fe.hush, boss, pack })).get(boss);
const linesOf = (boss, pack) => (boss === BOSS_DRIVER ? bossLines : bossVoiceLines.get(boss) ?? bossVoiceLines.set(boss, createBossLines({ boss, pack })).get(boss));
const bossVoiceLines = new Map();
function playTransmission(name, then) {
  const pack = transAssets.pack = seriesPack(); // the series' pack: its boss, his car, his transmissions
  warm([RIGS[pack.boss.car.key]]); // its turntable comes seconds in: baked in the background by then
  fe.suspend();
  fe.transition(fromScreen, 'transmission');
  transAssets.name = driverDef(series?.series.player.driver)?.short.toUpperCase() ?? 'DRIVER';
  const boss = pack.boss.driver.key, key = transmissionKey(name, boss); // each series' boss plays his own
  bakePortraits([0, 1, 2, 3].map(f => [hostOf(TRANSMISSIONS[key]).portrait, f])); // his talking head, built before its shot
  trans = startTransmission(key, TRANSMISSIONS[key], { player: transAssets.name, driver: series?.series.player.driver, voice: voiceOf(boss, pack), voiceOn: fe.state.settings.voice, bossLines: linesOf(boss, pack), pack });
  trans.then = then;
  fromScreen = 'transmission';
  mode = 'transmission';
}
// Enter, Esc or a click: he falls silent, cut to the closing static, then on.
function skipTransmission() { if (trans && !fe.locked) trans.skip(); }

// Taps and clicks the game owns: the pause overlay resumes, a transmission skips, a finished series race moves on,
// and a finished quick race goes back to pick a new combo (like Esc: a phone has no keys).
screen.addEventListener('click', e => {
  if (mode === 'transmission') skipTransmission();
  else if (mode === 'race' && pm) {
    const p = toCanvas(e.clientX, e.clientY, screen.getBoundingClientRect(), screen.width, screen.height), r = pmHits.at(p.x, p.y);
    if (r) { pauseAction('select', r.i); pauseAction('ok'); }
  } else if (mode === 'race' && paused) { if (!upright()) { paused = false; input.read(); } }
  else if (mode === 'race' && introHold) skipTour();
  else if (mode === 'race') {
    const tap = afterRaceTap({ series: !!series, online: !!net, phase: race?.phase, finishedFor, minSecs: TIMING.seriesResultsSecs });
    if (tap === 'series') seriesAfterRace(); else if (tap === 'menu') toMenu();
  }
});

screen.addEventListener('pointermove', e => {
  if (mode !== 'race' || !pm) return;
  const p = toCanvas(e.clientX, e.clientY, screen.getBoundingClientRect(), screen.width, screen.height), r = pmHits.at(p.x, p.y);
  if (r) pauseAction('select', r.i);
});
screen.addEventListener('contextmenu', e => { if (mode === 'race' && pm) { e.preventDefault(); pauseAction('back'); } });

// Draws the pause overlay and registers its buttons as hit regions.
function drawPauseMenu() {
  pmHits.clear();
  ctx.fillStyle = COLOR.pauseVeil; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStyled(ctx, pauseTitle(pm), VIEW_W / 2, LAYOUT.pause.menuTitleY, 'title', 'gold', { align: 'center' });
  for (const b of pauseRects(pm)) {
    const on = b.i === pm.idx;
    ctx.fillStyle = on ? COLOR.ember : COLOR.panel; ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = on ? COLOR.gold : COLOR.panelEdge;
    ctx.fillRect(b.x, b.y, b.w, 1); ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1); ctx.fillRect(b.x, b.y, 1, b.h); ctx.fillRect(b.x + b.w - 1, b.y, 1, b.h);
    drawStyled(ctx, PAUSE_LABEL[b.id], b.x + b.w / 2, b.y + 6, 'body', on ? 'gold' : 'muted', { align: 'center' });
    pmHits.add(b.x, b.y, b.w, b.h, { i: b.i });
  }
}

let last = performance.now(), acc = 0;
function tick(now) {
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = now;
  requestAnimationFrame(tick); // first, so one bad frame can never stop the game for good
  try { padFrame(dt); frameStep(dt); } catch (err) {
    console.error(err);
    if (net) leaveOnline('SOMETHING WENT WRONG ONLINE'); // most likely something odd off the network
  }
}

let softShown = null;
function frameStep(dt) {
  const soft = touchMode && mode === 'race' && !upright();
  if (soft !== softShown) { softShown = soft; controls.show(soft); }
  if (upright() && mode === 'race' && !net && !pm && race?.phase !== 'finished') paused = true; // turned upright: offline play waits
  if (mode === 'menu') {
    menuOnline();
    if (fe.state.screen === 'vs') warmGrid([fe.state.player, ...fe.state.vs.rivals].map(c => c?.vehicle));
    const out = fe.frame(dt);
    for (const a of out.actions) { onlineAction(a); seriesAction(a); }
    if (out.start) fromScreen = 'vs'; // (a series sets its own: the transmission comes first)
    if (out.start && net?.role === 'host') startScene(net.session.race, 0);
    else if (out.start && net?.role === 'guest') {
      if (net.session.view) startScene(net.session.view, net.session.seat);
      else fe.toLobby(); // the host went back to the lobby during the VS screen
    }
    else if (out.start?.mode === 'series') startSeries(out.start.player, out.start.series);
    else if (out.start) newRace([{ ...out.start.player, human: true }, ...out.start.rivals], QUICK_TRACK);
  } else if (mode === 'loading') {
    drawLoadingCard(dt);
  } else if (mode === 'transmission') {
    trans.step(dt);
    drawTransmissionFrame(ctx, trans.frame(), trans.time, transAssets);
    fe.drawTransition(dt);
    if (trans.done) { const then = trans.then; trans = null; mode = 'loading'; then(); }
  } else if (mode === 'race' && (paused || (pm && !net))) {
    acc = 0;
    render();
    if (pm) drawPauseMenu();
    else if (!upright()) { // (upright, the turn-sideways overlay below says it all)
      ctx.fillStyle = COLOR.pauseVeil; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawStyled(ctx, 'PAUSED', VIEW_W / 2, LAYOUT.pause.titleY, 'huge', 'gold', { align: 'center' });
    }
    if (!pm && !upright() && Math.floor(performance.now() / (TIMING.pauseBlinkSecs * 1000)) % 2) drawStyled(ctx, touchMode ? 'TAP TO RESUME' : padMode ? 'PRESS ANY BUTTON' : 'PRESS ANY KEY OR CLICK', VIEW_W / 2, LAYOUT.pause.hintY, 'body', 'text', { align: 'center' });
  } else if (mode === 'race') {
    acc += dt * FAST; // (during Mel's intro update steps the world and the tour, not the race)
    while (acc >= STEP && mode === 'race') { update(STEP); acc -= STEP; t += STEP; }
    if (mode !== 'race') return;
    if (race.phase === 'finished') finishedFor += dt;
    render();
    fe.overlay(dt, { x: 236, w: VIEW_W - 244 }); // right of the inventory panel and portrait
    if (pm) drawPauseMenu(); // (online: the race goes on underneath)
    fe.drawTransition(dt);
  }
  if (upright()) { // a phone held upright: ask for landscape over whatever is showing
    ctx.fillStyle = COLOR.pauseVeil; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawStyled(ctx, 'TURN YOUR PHONE', VIEW_W / 2, LAYOUT.pause.titleY - 20, 'title', 'gold', { align: 'center' });
    drawStyled(ctx, 'SIDEWAYS', VIEW_W / 2, LAYOUT.pause.hintY - 10, 'title', 'gold', { align: 'center' });
  }
  soundFrame(dt);
}

// The VS screen shows the grid: its cars start baking in the background now, so the race start rarely waits.
let warmed = '';
function warmGrid(keys) {
  if (keys.join() === warmed) return;
  warmed = keys.join();
  const rigs = keys.map(k => RIGS[k]).filter(Boolean);
  hold('next', rigs);
  warmRace(rigs);
}

// Music for where we are, the player's engine, wall grind and the world's bed of sound in a race (its theme's
// ambient), and silence while a race is paused.
const grind = createGrind(); // the wall grind, held through the step-to-step flicker of contact
function soundFrame(dt) {
  const hush = mode === 'race' && (paused || (!!pm && !net));
  if (hush !== hushed) { hushed = hush; if (hush) audio.suspend(); else if (!document.hidden) audio.resume(); }
  const racing = mode === 'race' && race && player;
  audio.music(musicFor(racing ? 'race' : 'menu', track?.def?.name));
  if (racing && race.phase !== 'finished') audio.loop('engine', engineFor(player.key), engineMix(player, throttleNow));
  else audio.stopLoop('engine');
  const rub = grind(racing && race.phase !== 'finished' ? player : null, dt); // the player's car rubbing a wall
  if (rub) audio.loop('scrape', 'scrape', rub); else audio.stopLoop('scrape');
  const amb = racing && themeOf(world?.theme).ambient;
  if (amb) audio.loop('ambient', amb.sound, { gain: amb.gain }); else audio.stopLoop('ambient');
}
const controls = createTouchControls(document.body, input, window, openPauseMenu);
controls.show(false);

function seriesAction(a) {
  if (a.seriesNext && series) { fromScreen = fe.state.screen; loadout = { ...fe.state.loadout }; seriesStep(series.next()); } // from the standings or the store
  else if (a.seriesRetry && series) { fromScreen = 'beaten'; seriesStep(series.retry()); }
  else if (a.seriesQuit) series = null;
}
requestAnimationFrame(tick);

// ---------- online menus ----------
const combosOf = cars => cars.map(c => ({ driver: c.stats.driver, vehicle: c.key }));

// Every menu frame: keep the lobby seats fresh, notice the host starting a race, or the host leaving.
function menuOnline() {
  const st = fe.state;
  if (pendingJoin && st.screen === 'title') { fe.openJoin(pendingJoin); pendingJoin = null; }
  if (!net) return;
  const { session } = net;
  setLobbySeats(st, net.role === 'host' ? session.lobby() : session.seats);
  if (net.role === 'guest') {
    if (session.hostLeft) { leaveOnline('THE HOST LEFT'); return; }
    if (ONLINE_ERRORS[session.error]) { leaveOnline(ONLINE_ERRORS[session.error]); return; }
    if (session.started && session.starts !== net.seenStarts) { // the host pressed GO TO RACE: everyone sees the VS screen
      net.seenStarts = session.starts;
      const cars = combosOf(session.view.cars), me = Math.max(0, session.seat);
      enterVs(st, cars[me], cars.filter((_, i) => i !== me));
    }
  }
}

function onlineAction(a) {
  const st = fe.state;
  if (a.online === 'host') {
    if (opening || net) return; // one room at a time
    opening = true;
    st.flash = { text: 'OPENING A ROOM...', t: 10 };
    online.host(st.playerName).then(({ code, session }) => {
      opening = false;
      if (mode !== 'menu') { session.close(); return; } // they went off and started an offline race meanwhile
      net = { role: 'host', code, session };
      st.flash = null;
      enterLobby(st, { role: 'host', code });
      history.replaceState(null, '', `#join=${code}`); // copy the address bar to invite a friend
    }).catch(err => { opening = false; st.flash = { text: err.message === 'offline' ? 'COULD NOT REACH THE INTERNET' : 'COULD NOT OPEN A ROOM. TRY AGAIN', t: 3 }; });
  } else if (a.join) {
    const token = ++joinToken;
    online.join(a.join, st.playerName).then(session => {
      if (token !== joinToken) { session.close(); return; } // they gave up waiting
      net = { role: 'guest', code: a.join, session, seenStarts: session.starts };
      enterLobby(st, { role: 'guest', code: a.join });
    }).catch(err => { if (token === joinToken) setJoinError(st, err.message); });
  } else if (a.cancelJoin) joinToken++;
  else if (a.pick && net) net.session.pick(a.pick);
  else if (a.ready && net?.role === 'guest') net.session.ready(true);
  else if (a.startOnline && net?.role === 'host') {
    const r = net.session.start();
    const cars = combosOf(r.cars);
    enterVs(st, cars[0], cars.slice(1));
  } else if (a.leaveOnline) leaveOnline();
}

// Closing the tab says goodbye, so friends aren't left racing a ghost.
window.addEventListener('pagehide', () => net?.session.close());

// Debug handle for the browser console and automated play-tests: on localhost, or anywhere with ?debug.
if (debugEnabled(location.hostname, location.search)) window.rrhr = {
  get race() { return race; }, get player() { return player; }, get world() { return world; }, get track() { return track; }, input,
  get mode() { return mode; }, fe, audio, voice, get net() { return net; }, online, get series() { return series; }, get trans() { return trans; },
  get camera() { return camera; }, get fx() { return fx; }, // headless looks place the view and settle the effects
  get introHold() { return introHold; },

  render: () => render(), update: dt => update(dt ?? STEP), newRace, frameStep: dt => frameStep(dt ?? STEP),
  skipTransmission, seriesAfterRace: () => { finishedFor = Math.max(finishedFor, TIMING.seriesResultsSecs); seriesAfterRace(); },
};
