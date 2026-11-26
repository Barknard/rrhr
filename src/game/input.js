import { idsToInput } from './touch.js';

// WASD and arrow keys both drive the same car. Opposite keys cancel; doubled keys don't stack.
const UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'], LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];
const any = (keys, codes) => codes.some(c => keys.has(c));

export function combineKeys(keys) {
  return {
    throttle: (any(keys, UP) ? 1 : 0) - (any(keys, DOWN) ? 1 : 0),
    steer: (any(keys, RIGHT) ? 1 : 0) - (any(keys, LEFT) ? 1 : 0),
  };
}

// Nitro is deliberately not on Ctrl: Ctrl+W closes the browser tab mid-race.
const FIRE = ['Space'], DROP = ['ShiftLeft', 'ShiftRight'], NITRO = ['KeyE', 'Enter'];

export function actionKeys(keys) {
  return { fire: any(keys, FIRE), drop: any(keys, DROP), nitro: any(keys, NITRO) };
}

const CAPTURED = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...FIRE, ...DROP, ...NITRO, 'Tab']);

// Tracks held keys. onPress(code) fires once per key press (not on repeat). A key pressed and released between two
// reads still shows as down on the next read, so a quick tap is never lost at a low frame rate.
export function createInput(target = window, onPress = () => {}) {
  const keys = new Set(), tapped = new Set(), touchHeld = new Set(), touchTapped = new Set();
  let stick = null; // the phone's thumb stick, { x, y, mag } while a thumb is on it (stick.js turns it into driving)
  let pad = null, padTapped = { fire: false, drop: false, nitro: false }; // the controller (gamepad.js), set once a frame
  target.addEventListener('keydown', e => {
    if (CAPTURED.has(e.code)) e.preventDefault?.();
    if (!e.repeat) onPress(e.code);
    keys.add(e.code); tapped.add(e.code);
  });
  target.addEventListener('keyup', e => keys.delete(e.code));
  target.addEventListener('blur', () => { keys.clear(); tapped.clear(); touchHeld.clear(); touchTapped.clear(); stick = null; pad = null; padTapped = { fire: false, drop: false, nitro: false }; });
  return {
    keys,
    touchDown(id) { touchHeld.add(id); touchTapped.add(id); },
    touchUp(id) { touchHeld.delete(id); },
    press(code) { onPress(code); }, // a press that did not come from the keyboard (a pad button), through the same handler
    setStick(v) { stick = v ? { x: v.x, y: v.y, mag: v.mag } : null; },
    // The controller's drive for this frame (or null: no pad / not racing). A button down for part of a frame still
    // counts at the next read, like a quick key tap, so a short press between two steps is not lost.
    setPad(d) {
      pad = d ? { throttle: d.throttle, steer: d.steer, stick: d.stick } : null;
      for (const k of ['fire', 'drop', 'nitro']) if (d?.[k]) padTapped[k] = true;
    },
    read() {
      const seen = new Set([...keys, ...tapped]);
      const k = { ...combineKeys(seen), ...actionKeys(seen) };
      const t = idsToInput(new Set([...touchHeld, ...touchTapped]));
      const p = padTapped; padTapped = { fire: false, drop: false, nitro: false };
      tapped.clear(); touchTapped.clear();
      const clamp = v => Math.max(-1, Math.min(1, v));
      return {
        throttle: clamp(k.throttle + t.throttle), steer: clamp(k.steer + t.steer),
        fire: k.fire || t.fire || p.fire, drop: k.drop || t.drop || p.drop, nitro: k.nitro || t.nitro || p.nitro, stick: stick ?? pad?.stick ?? null, pad,
      };
    },
  };
}
