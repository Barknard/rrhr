// A game controller, as pure maths: no DOM here. The page (main.js) polls navigator.getGamepads() once a frame
// (pads send no events for presses) and hands the snapshots to createPads().poll(); this turns them into
//  - drive: the same shape the keyboard and phone give input.js (stick for stick.js, trigger gas, d-pad steer, buttons)
//  - presses: edge-triggered button names ('a', 'start', 'left'...) for the menus, the pause overlay and the skips.
// Layout (standard mapping: Xbox, PlayStation and Switch Pro pads in a browser): left stick = point where the car
// should go (the phone's thumb-stick feel), d-pad = steer, RT gas, LT brake/reverse, X or RB fire, B or LB drop,
// A nitro, Y free, Start pause. In menus: d-pad or stick moves, A confirms, B backs out, Start confirms.

export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const NAMES = { [PAD.A]: 'a', [PAD.B]: 'b', [PAD.X]: 'x', [PAD.Y]: 'y', [PAD.LB]: 'lb', [PAD.RB]: 'rb', [PAD.START]: 'start',
  [PAD.UP]: 'up', [PAD.DOWN]: 'down', [PAD.LEFT]: 'left', [PAD.RIGHT]: 'right' };
const DIR_NAMES = ['up', 'down', 'left', 'right'];
const ACTION_NAMES = ['a', 'b', 'x', 'lb', 'rb']; // the buttons that act in a race

const STICK_DEAD = 0.25;    // a worn physical stick rests off-centre; 25% of the throw does nothing
const TRIGGER_DEAD = 0.1;   // triggers can read a little at rest
const PRESSED = 0.5;        // an analog button counts as pressed from halfway
const MENU_PUSH = 0.6;      // the stick moves a menu from 60% over (clear of drift, easy to reach)
const FIRST_REPEAT = 0.4;   // seconds a held menu direction waits before it starts repeating
const REPEAT_RATE = 0.12;   // then it steps this often

const num = v => (Number.isFinite(v) ? v : 0);
// A button in any shape a browser or a test gives: { pressed, value }, a bare number, or missing.
const level = b => (b == null ? 0 : typeof b === 'number' ? num(b) : num(b.value ?? (b.pressed ? 1 : 0)));
const down = b => (b == null ? false : typeof b === 'number' ? b >= PRESSED : !!b.pressed || level(b) >= PRESSED);
const trigger = b => { const v = level(b); return v <= TRIGGER_DEAD ? 0 : Math.min(1, (v - TRIGGER_DEAD) / (1 - TRIGGER_DEAD)); };

// One snapshot ({ buttons, axes }) -> what it says right now. Missing buttons or axes (a non-standard pad) read as released.
export function readPad(snap) {
  const b = i => snap?.buttons?.[i], held = new Set();
  for (const [i, name] of Object.entries(NAMES)) if (down(b(+i))) held.add(name);
  const rawX = Math.max(-1, Math.min(1, num(snap?.axes?.[0]))), rawY = Math.max(-1, Math.min(1, num(snap?.axes?.[1])));
  const d = Math.hypot(rawX, rawY);
  const stick = d < STICK_DEAD ? null : (() => { // the dead zone is cut out and the rest stretched back to 0..1
    const mag = Math.min(1, (d - STICK_DEAD) / (1 - STICK_DEAD));
    return { x: (rawX / d) * mag, y: (rawY / d) * mag, mag };
  })();
  const gas = trigger(b(PAD.RT)), brake = trigger(b(PAD.LT));
  const throttle = gas || brake ? gas - brake : null; // null: no trigger, so the stick's tilt sets the gas
  const steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  return {
    held, stick, throttle, steer, raw: { x: rawX, y: rawY },
    fire: held.has('x') || held.has('rb'), drop: held.has('b') || held.has('lb'), nitro: held.has('a'),
    active: held.size > 0 || !!stick || throttle !== null,
  };
}

const OFF = { throttle: null, steer: 0, stick: null, fire: false, drop: false, nitro: false };

// The pad(s) in play. poll(list, dt, mode): list is navigator.getGamepads() (nulls allowed); mode is 'drive'
// (a race is on: the pad is a steering wheel) or 'menu' (everything else: the pad is a menu cursor).
export function createPads() {
  let active = null, prev = new Set(), pendingLost = false, lastMode = 'menu';
  let masked = new Set(), dir = null, timer = 0;
  const reset = () => { prev = new Set(); masked = new Set(); dir = null; };
  const pads = {
    get activeIndex() { return active; },
    // The disconnect event: the next poll reports the loss even if the browser still lists the pad.
    disconnect(index) { if (index === active) pendingLost = true; },
    poll(list, dt, mode) {
      const found = [...(list ?? [])].filter(p => p && p.connected !== false).map(p => ({ p, r: readPad(p) }));
      let lost = false;
      if (pendingLost || (active !== null && !found.some(f => f.p.index === active))) { lost = active !== null; active = null; pendingLost = false; reset(); }
      let cur = found.find(f => f.p.index === active);
      const used = found.find(f => f.r.active); // a pad nobody touches never takes over
      if (used && (!cur || (!cur.r.active && used.p.index !== active))) { active = used.p.index; cur = used; }
      if (!cur) { lastMode = mode; return { drive: { ...OFF }, presses: [], present: false, lost, active: false }; }
      const r = cur.r;
      if (mode !== lastMode) {
        masked = mode === 'drive' ? new Set(ACTION_NAMES.filter(n => r.held.has(n))) : new Set(); // held over from a menu: wait for release
        timer = FIRST_REPEAT; dir = menuDir(r, mode); lastMode = mode; // a direction held across the change does not step a menu
      }
      for (const n of masked) if (!r.held.has(n)) masked.delete(n);
      const presses = ['a', 'b', 'x', 'y', 'lb', 'rb', 'start'].filter(n => r.held.has(n) && !prev.has(n));
      prev = new Set(r.held);
      if (mode === 'menu') {
        const now = menuDir(r, mode);
        if (now !== dir) { dir = now; timer = FIRST_REPEAT; if (now) presses.push(now); }
        else if (now && (timer -= dt) <= 0) { timer += REPEAT_RATE; presses.push(now); }
      }
      const ok = n => r.held.has(n) && !masked.has(n);
      const drive = mode !== 'drive' ? { ...OFF } : {
        throttle: r.throttle, steer: r.steer, stick: r.stick,
        fire: ok('x') || ok('rb'), drop: ok('b') || ok('lb'), nitro: ok('a'),
      };
      return { drive, presses, present: true, lost, active: r.active };
    },
  };
  return pads;
}

// The menu direction a pad is holding: the d-pad first, else the stick's stronger axis once pushed well over.
function menuDir(r, mode) {
  if (mode !== 'menu') return null;
  for (const n of DIR_NAMES) if (r.held.has(n)) return n;
  const { x, y } = r.raw;
  if (Math.max(Math.abs(x), Math.abs(y)) < MENU_PUSH) return null;
  return Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
}

// What a pad press means as a key, for the parts of the game that already take key presses (main.js's onPress).
// state: 'menu' | 'pause' | 'racing' | 'paused' (a focus pause: any key resumes) | 'transmission' | 'finished'
// (a quick race's results) | 'seriesDone' (a series race's results). null: not a key press in that state.
const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
export function padKey(button, state) {
  switch (state) {
    case 'menu': return ARROWS[button] ?? (button === 'a' || button === 'start' ? 'Enter' : button === 'b' ? 'Escape' : null);
    case 'pause': return ARROWS[button] ?? (button === 'a' ? 'Enter' : button === 'b' || button === 'start' ? 'Escape' : null);
    case 'racing': return button === 'start' ? 'Escape' : null; // everything else in a race is driving
    case 'paused': case 'transmission': return 'Enter';
    case 'finished': return button === 'y' ? 'KeyR' : button === 'a' || button === 'b' || button === 'start' ? 'Escape' : null;
    case 'seriesDone': return button === 'a' || button === 'start' ? 'Enter' : null;
    default: return null;
  }
}

// Which of those states the game is in, from main.js's flags (mode: 'menu' | 'loading' | 'race' | 'transmission').
export function padState({ mode, paused = false, pm = false, finished = false, series = false }) {
  if (mode === 'transmission') return 'transmission';
  if (mode !== 'race') return 'menu';
  if (paused) return 'paused';
  if (pm) return 'pause';
  return finished ? (series ? 'seriesDone' : 'finished') : 'racing';
}
// The pad is a steering wheel only while a race is showing (after the flag too: so the d-pad is no cursor yet).
export const padDrives = state => state === 'racing' || state === 'finished' || state === 'seriesDone';

// Each press goes where a key press would: a menu button to the front end, anything else as a key code to the
// game's own key handler. { menu(button), key(code) } are the two doors.
export function routePresses(presses, state, { menu, key }) {
  for (const b of presses) {
    if (state === 'menu') menu(b);
    else { const code = padKey(b, state); if (code) key(code); }
  }
}

// After the keyboard and the stick have had their say: a trigger sets the throttle and the d-pad the steer.
export function padOverride(mine) {
  if (!mine.pad) return mine;
  if (mine.pad.throttle != null) mine.throttle = mine.pad.throttle;
  if (mine.pad.steer) mine.steer = mine.pad.steer;
  return mine;
}

// The key hints, said for a pad (the last thing used was a controller).
const HINTS = [[/ARROWS OR WASD/g, 'D-PAD OR STICK'], [/ARROWS\/WASD/g, 'STICK OR D-PAD'], [/\bARROWS\b/g, 'D-PAD'], [/\bENTER\b/g, 'A'], [/\bESC\b/g, 'B'], [/\bBACKSPACE\b/g, 'Y']];
export const padText = text => HINTS.reduce((t, [re, to]) => t.replace(re, to), text);
