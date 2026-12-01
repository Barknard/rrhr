import { VOX, Z_SCALE } from '../core/iso.js';
import { damageStage } from './damage/stages.js';

// Drawing-side animation state for one vehicle, derived each frame from the simulation car and the race's events.
// It never feeds back into gameplay. Units: roll in voxels of travel, pitch/bob in screen px,
// lean in tiles (vehicle +y), gait in strides, angles in radians, jolt in voxels (vehicle space).
//   pitch > 0 lifts the nose (throttle squat), < 0 dives it (braking)
//   lean  < 0 leans toward -y: the outside of a turn whose heading is increasing
// Everything here comes from fields a guest online also receives (snapshot.js: position, velocity, heading,
// grounded/fallen/wrecked, armour, the fly-off spin, the input) and from the events it is sent (hit, tumble...).
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fin = v => (Number.isFinite(v) ? v : 0);
const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
const SPRING_K = 140, SPRING_C = 14;

export const FLASH_FRAMES = 3;      // drawn frames of white after a hit (counted in frames, so it reads at any frame rate)
const JOLT_VOX = 3.2, JOLT_DECAY = 18, JOLT_HOP = 28; // voxels of push at a typical hit; 1/s; px/s of bob kick
export const EASE_RATE = 18;        // rad/s the display heading swings round after a harpoon spin or a bump
export const MAX_LAG = 1.7;         // rad: it never trails the simulation heading by more (a harpoon spin is PI/2)
const SNAP_LAG = 2.6;               // a jump bigger than this is a teleport (a guest joining late), not a spin
export const PITCH_STEP = 0.2;      // rad per baked body pitch step (tilt.js bakes -1, 0, +1)
const STEP_ON = 0.6, STEP_OFF = 0.35; // hysteresis, in steps, so the body does not flicker between two sprites
const ROLL_ON = 0.05, ROLL_OFF = 0.03; // tiles of lean: the body rolls out of the corner (tilt.js) past ROLL_ON, back under ROLL_OFF
const DIVE = 0.06;                  // rad of body pitch per px of anim.pitch (braking dive, throttle squat)
const LAND_KICK = 2.0;              // bob kick per px/s of landing speed (the springs compress)
export const FLOP_TIME = 0.55;      // s for a bad landing's roll over and back onto the wheels
const FLOP_HOP = 9;                 // px the flop lifts the car at its top
export const SPAWN_TIME = 1.5;      // s of respawn blink: damage.js SPAWN_SAFE
export const DROP_TIME = 0.3, DROP_PX = 20; // the respawn drop-in: from DROP_PX up, falling, in DROP_TIME
const BLINK_HZ = 12;                // ghost / solid alternations per second while spawn-protected
const GRAVITY_PX = 70;              // carPhysics GRAVITY, for a hulk that was wrecked in the air

export function createAnim() {
  return {
    t: 0, roll: 0, vF: 0, vL: 0, rate: 0, steer: 0, bob: 0, bobV: 0, pitch: 0, lean: 0, yawRate: 0,
    throttle: 0, lift: false, slip: 0, gait: 0, swing: 0, swingV: 0, airborne: false, scrape: 0,
    prevH: null, prevVz: 0,
    // reactions
    drawH: 0, flash: 0, hitPending: 0, jx: 0, jy: 0, droop: 0, landed: 0,
    attitude: 0, tiltStep: 0, groundStep: 0, rollStep: 0, flip: 0, flipping: false, flopT: 0, hop: 0,
    hulk: false, hulkT: 0, hulkDz: 0, hulkVz: 0, groundZ: 0, out: false,
    spawnT: 0, dropPx: 0, ghost: false, damage: 0, // damage: the armour stage 0..3
  };
}

// Where a hit came from, in world tiles: an event of the same batch that names the spot (a saw, the ball, a mine's
// blast), else the attacker. null when nothing says (a tumble, a bomb in your own hands).
function hitSource(e, events) {
  const car = e.car;
  for (const o of events) {
    if (o === e || !Number.isFinite(o.x) || !Number.isFinite(o.y)) continue;
    if (o.target === car && (o.type === 'sawHit' || o.type === 'ball')) return o;
    if (o.type === 'explosion' && Math.hypot(o.x - car.x, o.y - car.y) < 3) return o;
  }
  const at = e.attacker;
  return at && at !== car && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : null;
}

// The race's events this frame, for this car. Call before stepAnim.
export function feedAnim(a, car, events) {
  for (const e of events) {
    if (e.car !== car) continue;
    if (e.type === 'hit') {
      a.hitPending = 1;
      const src = hitSource(e, events), push = JOLT_VOX * clamp(0.6 + fin(e.amount) / 25, 0.6, 1.4);
      let dx = src ? fin(car.x) - src.x : 0, dy = src ? fin(car.y) - src.y : 0;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) {
        dx /= d; dy /= d;
        const h = fin(car.heading), c = Math.cos(h), s = Math.sin(h);
        a.jx = (dx * c + dy * s) * push; a.jy = (-dx * s + dy * c) * push;
      }
      a.bobV += JOLT_HOP;
    } else if (e.type === 'tumble') { a.flopT = FLOP_TIME; }
  }
}

// One step of the quantized body pitch: steps of PITCH_STEP, with hysteresis.
function quantize(angle, step) {
  const q = angle / PITCH_STEP;
  if (step === 0) return q > STEP_ON ? 1 : q < -STEP_ON ? -1 : 0;
  return step > 0 ? (q < STEP_OFF ? (q < -STEP_ON ? -1 : 0) : 1) : (q > -STEP_OFF ? (q > STEP_ON ? 1 : 0) : -1);
}

// The baked body roll (tilt.js ROLL_STEP) for a lean, with hysteresis: +1 rolls the top toward -y (lean < 0).
export function rollOf(lean, step) {
  const want = lean < 0 ? 1 : -1, m = Math.abs(lean);
  if (step === want && m > ROLL_OFF) return step;
  return m > ROLL_ON ? want : 0;
}

// ground(x, y): the track height at a point (optional; only a hulk wrecked in mid-air uses it, to fall).
export function stepAnim(a, car, dt, stride = 1, ground = null) {
  const out = !!(car.wrecked || car.fallen || car.flying);
  const h = fin(car.heading);
  if (a.out && !out) respawned(a, h);
  a.out = out;
  a.landed = 0;
  a.flash = a.hitPending ? FLASH_FRAMES : Math.max(0, a.flash - 1);
  a.hitPending = 0;
  // the damage stage (cars/damage/stages.js): 0 fresh, 1 under 66%, 2 under 33%, 3 under 15% of armour. A respawn
  // restores the armour, so the char and the smoke clear by themselves. The hulk is drawn beyond stage 3.
  a.damage = damageStage(car.maxArmor > 0 && Number.isFinite(car.armor) ? car.armor / car.maxArmor : 1);

  if (car.wrecked) return hulkStep(a, car, dt, ground);
  a.hulk = false;

  const c = Math.cos(h), s = Math.sin(h);
  const vx = fin(car.vx), vy = fin(car.vy);
  const vF = vx * c + vy * s, vL = -vx * s + vy * c;
  let yaw = 0, aF = 0;
  if (a.prevH !== null && dt > 0) {
    yaw = Math.atan2(Math.sin(h - a.prevH), Math.cos(h - a.prevH)) / dt;
    aF = (vF - a.vF) / dt;
  }
  if (a.prevH === null) a.drawH = h;
  a.prevH = h;
  a.t += dt;
  a.yawRate = yaw;
  a.vF = vF; a.vL = vL;
  a.roll += vF * dt * VOX;
  a.rate = Math.abs(vF) * VOX;
  a.gait += (vF * dt) / stride;
  a.slip = Math.abs(vL);
  a.steer += (clamp(fin(car.prevInput?.steer), -1, 1) - a.steer) * Math.min(1, 8 * dt);

  // the display heading: chases the sim heading at EASE_RATE, never further behind than MAX_LAG
  let lag = wrap(h - a.drawH);
  if (Math.abs(lag) > SNAP_LAG) lag = 0, a.drawH = h;
  const stepH = Math.min(Math.abs(lag), EASE_RATE * dt) * Math.sign(lag);
  a.drawH = wrap(a.drawH + stepH);
  lag = wrap(h - a.drawH);
  if (Math.abs(lag) > MAX_LAG) a.drawH = wrap(h - Math.sign(lag) * MAX_LAG);
  if (Math.abs(wrap(h - a.drawH)) < 1e-9) a.drawH = h;

  const k = Math.min(1, 10 * dt);
  a.pitch += (clamp(aF * 0.25, -3, 3) - a.pitch) * k;
  a.lean += (clamp(-vF * yaw * 0.04, -0.09, 0.09) - a.lean) * k;

  const airborne = !car.grounded;
  if (a.airborne && !airborne) { // landing compresses the springs, harder the faster it came down
    const impact = Math.min(60, Math.abs(a.prevVz));
    a.bobV -= impact * LAND_KICK;
    a.landed = impact;
  }
  a.airborne = airborne;
  if (!airborne) a.groundZ = fin(car.z);
  a.prevVz = fin(car.vz);
  a.droop += ((airborne ? 1 : 0) - a.droop) * Math.min(1, (airborne ? 9 : 30) * dt);
  if (a.droop < 1e-3) a.droop = 0;
  a.scrape = fin(car.scrape);
  const shake = Math.max(a.scrape, fin(car.rattle)); // a wall, or a crater in the road (src/combat/scars.js)
  if (shake > 0.5) a.bobV += Math.min(6, shake) * ((Math.floor(a.t * 37) & 1) ? 1 : -1); // kerb rattle
  a.bobV += (-SPRING_K * a.bob - SPRING_C * a.bobV) * dt;
  a.bob = clamp(a.bob + a.bobV * dt, -4, 4);

  // the hit jolt springs back
  const jd = Math.exp(-JOLT_DECAY * dt);
  a.jx *= jd; a.jy *= jd;
  if (Math.abs(a.jx) < 0.01) a.jx = 0;
  if (Math.abs(a.jy) < 0.01) a.jy = 0;

  // attitude: the nose follows the path (on the ground carPhysics sets vz = slope x speed, so this is the slope;
  // in the air it is the flight path), plus the sprung body's dive and squat
  const vzs = fin(car.vz) * Z_SCALE, along = (vF >= 0 ? 1 : -1) * Math.max(Math.abs(vF), 2) * VOX;
  const path = clamp(Math.atan(vzs / along), -0.35, 0.35);
  a.attitude += (path - a.attitude) * Math.min(1, (airborne ? 7 : 14) * dt);
  const body = a.attitude + clamp(a.pitch * DIVE, -0.16, 0.16);

  // the flip: a fly-off rolls by the sim's spin; a bad landing flops over once
  if (car.flying) { a.flipping = true; a.flip = fin(car.flying.spin); a.flopT = 0; a.hop = 0; }
  else if (a.flopT > 0) {
    a.flopT = Math.max(0, a.flopT - dt);
    const u = 1 - a.flopT / FLOP_TIME, e = u * u * (3 - 2 * u);
    a.flipping = a.flopT > 0; a.flip = a.flipping ? 2 * Math.PI * e : 0; a.hop = a.flipping ? FLOP_HOP * Math.sin(Math.PI * u) : 0;
  } else { a.flipping = false; a.flip = 0; a.hop = 0; }
  a.groundStep = a.flipping ? 0 : quantize(a.attitude, a.groundStep);
  a.tiltStep = a.flipping ? 0 : quantize(body, a.tiltStep);
  a.rollStep = a.flipping ? 0 : rollOf(a.lean, a.rollStep);

  a.swingV += (-30 * a.swing - 4 * a.swingV - aF * 0.6) * dt; // cages, coffins, the bike's dangling bits
  a.swing = clamp(a.swing + a.swingV * dt, -1, 1);

  const th = clamp(fin(car.prevInput?.throttle), -1, 1);
  a.lift = a.throttle > 0.5 && th <= 0 && vF > 4;
  a.throttle = th;

  // respawn: the drop-in, then the blink for the rest of the spawn protection
  if (a.spawnT > 0) {
    const was = a.dropPx;
    a.spawnT = Math.max(0, a.spawnT - dt);
    const u = clamp((SPAWN_TIME - a.spawnT) / DROP_TIME, 0, 1);
    a.dropPx = u < 1 ? DROP_PX * (1 - u * u) : 0;
    if (was > 0 && a.dropPx === 0) { a.bobV -= 30 * LAND_KICK; a.landed = 30; }
    a.ghost = a.spawnT > 0 && a.dropPx === 0 && (Math.floor(a.spawnT * BLINK_HZ) & 1) === 0; // solid while it drops in
  } else { a.dropPx = 0; a.ghost = false; }
  return a;
}

// Back on the road after a wreck or a fall: nothing eases in from where the car was, it drops in instead.
function respawned(a, h) {
  Object.assign(a, {
    hulk: false, hulkT: 0, hulkDz: 0, hulkVz: 0, drawH: h, prevH: h, jx: 0, jy: 0, bob: 0, bobV: 0, pitch: 0, lean: 0,
    flip: 0, flipping: false, flopT: 0, hop: 0, attitude: 0, tiltStep: 0, groundStep: 0, rollStep: 0, droop: 0, airborne: false,
    spawnT: SPAWN_TIME, dropPx: DROP_PX, ghost: false,
  });
}

// The wreck: the last pose, stopped (no time, no roll), falling to the ground if it was blown up in the air.
function hulkStep(a, car, dt, ground) {
  if (!a.hulk) { a.hulk = true; a.hulkT = 0; a.hulkDz = 0; a.hulkVz = car.grounded ? 0 : fin(car.vz); }
  a.hulkT += dt;
  a.rate = 0; a.vF = 0; a.vL = 0; a.slip = 0; a.lift = false; a.throttle = 0; a.scrape = 0;
  a.flipping = false; a.flip = 0; a.flopT = 0; a.hop = 0; a.spawnT = 0; a.dropPx = 0; a.ghost = false;
  a.jx *= Math.exp(-JOLT_DECAY * dt); a.jy *= Math.exp(-JOLT_DECAY * dt);
  const g = ground ? ground(car.x, car.y) : a.groundZ, floor = Number.isFinite(g) ? g : a.groundZ;
  const above = fin(car.z) - floor;
  if (above > 0 && a.hulkDz < above) {
    a.hulkVz -= GRAVITY_PX * dt;
    a.hulkDz = Math.min(above, a.hulkDz - a.hulkVz * dt);
  }
  return a;
}
