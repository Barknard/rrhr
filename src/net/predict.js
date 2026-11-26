import { stepCar } from '../physics/carPhysics.js';
import { NITRO_SPEED, NITRO_ACCEL } from '../combat/damage.js';
import { HOOKS } from '../combat/weapons/index.js';

// Guest-side smoothing. The guest's own car is predicted: driven locally through the real car physics with the
// guest's own inputs, so it answers the keys on the very next frame. When the host's version arrives, the car is
// reset to it and the inputs the host hasn't used yet are replayed on top. A big disagreement (a wreck, a
// harpoon) is shown at once; a small one is blended away over BLEND_TIME so it never jerks.
// Everyone else is drawn INTERP_DELAY in the past, between the two snapshots around that moment.
// Weapons that take control away (a stun, a spin, a slow) are honoured here without this file knowing any of them:
// the host's car.status comes with each snapshot, and every predicted step runs the weapons' own controls and
// before hooks on a one-car race holding the predicted car, so the steering, nitro and speed the guest sees its car
// answer to are the host's, and the status runs down locally the way it does on the host.
export const SNAP_DISTANCE = 1.5; // tiles
export const BLEND_TIME = 0.1;    // s
export const INTERP_DELAY = 0.1;  // s

const STATE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'heading', 'grounded'];

// car.status as plain JSON, copied so the predictor can run it down without touching the race view's copy (which
// the drawing reads). Cars inside it stay the view's cars.
const isCar = v => v && typeof v === 'object' && Number.isInteger(v.id) && v.stats;
function copyStatus(v) {
  if (Array.isArray(v)) return v.map(copyStatus);
  if (!v || typeof v !== 'object' || isCar(v)) return v;
  const out = {};
  for (const k of Object.keys(v)) out[k] = copyStatus(v[k]);
  return out;
}

export function createPredictor(track, stats) {
  // armor: Infinity, so a weapon's before hook that ticks damage (a burn) can never wreck the predicted car: the
  // host decides wrecks
  const sim = { id: -1, stats, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, fallen: false, respawnTimer: 0, flying: null,
    wrecked: false, finished: false, speedMul: 1, accelMul: 1, boostTimer: 0, armor: Infinity, maxArmor: Infinity, status: {}, prevInput: {} };
  const pending = [], offset = { x: 0, y: 0, z: 0, heading: 0 };
  let blendLeft = 0; // s left to fade the current correction out (linearly, so it is gone after BLEND_TIME)
  let following = true; // no prediction until the first host state, or while wrecked / in the pit / flying off
  // the hooks' view of the world: only this car (what they push or emit here is thrown away each step)
  const solo = { track, cars: [sim], entities: [], events: [], crates: [], time: 0, phase: 'racing', laps: 0, onDamage: [], weaponTick: 0, predicting: true, rng: () => 0.5 };
  const soloInputs = [null];

  // One predicted step, in the host's order: the weapons' controls change the input, the speed is set (nitro), the
  // weapons' before hooks adjust it and run their statuses down, then the car moves.
  function step(p, dt) {
    solo.time += dt; solo.weaponTick++; solo.events.length = 0; solo.entities.length = 0;
    let input = p;
    for (const fn of HOOKS.controls) { const next = fn(solo, sim, input, dt); if (next) input = next; }
    const boosting = sim.boostTimer > 0;
    sim.speedMul = boosting ? NITRO_SPEED : 1; sim.accelMul = boosting ? NITRO_ACCEL : 1;
    soloInputs[0] = input;
    for (const fn of HOOKS.before) fn(solo, soloInputs, dt);
    stepCar(sim, { throttle: input.throttle, steer: input.steer }, dt, track);
    sim.prevInput = input;
  }
  const shown = () => ({ x: sim.x + offset.x, y: sim.y + offset.y, z: sim.z + offset.z, heading: sim.heading + offset.heading });

  return {
    sim, pending,
    get active() { return !following; },
    // One local frame with this packet (also kept for replay until the host acknowledges it).
    input(packet, dt) {
      if (following) return;
      step(packet, dt);
      pending.push({ seq: packet.seq, throttle: packet.throttle, steer: packet.steer, dt });
      const k = blendLeft > dt ? (blendLeft - dt) / blendLeft : 0;
      for (const f of Object.keys(offset)) offset[f] *= k;
      blendLeft = Math.max(0, blendLeft - dt);
    },
    // state: the host's version of this car (its status too, and the host's time); ack: the last input sequence
    // the host has used.
    reconcile(state, ack) {
      while (pending.length && pending[0].seq <= ack) pending.shift();
      const before = shown();
      for (const f of STATE) sim[f] = state[f];
      Object.assign(sim, { flying: null, flyoffS: null, fallen: false }); // the host decides falls and fly-offs; a predicted one is replayed from here
      sim.boostTimer = state.boostTimer ?? 0;
      sim.status = copyStatus(state.status ?? {}); // the weapons' marks on the car as the host had them
      solo.time = state.time ?? solo.time;
      if (state.wrecked || state.fallen || state.flying) { following = true; pending.length = 0; Object.assign(offset, { x: 0, y: 0, z: 0, heading: 0 }); return; }
      const wasFollowing = following;
      following = false;
      for (const p of pending) step(p, p.dt);
      const err = { x: before.x - sim.x, y: before.y - sim.y, z: before.z - sim.z, heading: Math.atan2(Math.sin(before.heading - sim.heading), Math.cos(before.heading - sim.heading)) };
      if (wasFollowing || Math.hypot(err.x, err.y) > SNAP_DISTANCE) Object.assign(offset, { x: 0, y: 0, z: 0, heading: 0 });
      else { Object.assign(offset, err); blendLeft = BLEND_TIME; } // keep showing where it was, then blend toward the corrected car
    },
    displayed: shown,
  };
}

const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// history: [{ time, cars: [{x, y, z, h}] }] in time order (host race time). Returns one {x, y, z, heading} per car.
export function interpolate(history, renderTime) {
  if (!history.length) return null;
  let a = history[0], b = history[0];
  if (renderTime >= history[history.length - 1].time) a = b = history[history.length - 1];
  else for (let i = 0; i < history.length - 1; i++) {
    if (history[i + 1].time > renderTime) { a = history[i]; b = history[i + 1]; break; }
  }
  const t = b.time > a.time ? Math.max(0, Math.min(1, (renderTime - a.time) / (b.time - a.time))) : 0;
  return a.cars.map((p, i) => {
    const q = b.cars[i];
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t, heading: lerpAngle(p.h, q.h, t) };
  });
}
