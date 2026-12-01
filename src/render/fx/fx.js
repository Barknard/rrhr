import { VOX, Z_SCALE } from '../../core/iso.js';
import { R, zs, add, cap, release, sparks, smoke, explosion, rejitter, carZ } from './kit.js';
import { FX_BY_EVENT, EMIT_BY_ENTITY } from '../weapons/index.js';
import { markEvent, markVehicle, markEntities } from '../world/marks.js';

// Visual effects state (pure: no DOM). Race events and vehicle states become particles, shock rings,
// lightning bolts, glows and road stamps (skids, scorches); drawFx.js draws them. A weapon's own events
// (a zap, a saw hit...) are turned into effects by its presentation module (src/render/weapons/<key>.js).
export { MAX_PARTS, boltPath, rejitter } from './kit.js';

export function createFx() {
  return { parts: [], rings: [], bolts: [], glows: [], stamps: [], flash: 0, shake: 0 };
}

// A car dunked in the lava: a crown of glowing blobs thrown up and falling back, a flare of fire, popping
// bubbles, then smoke. `delay` holds it all back until the scripted fly-off arc comes down.
function lavaSplash(fx, x, y, rng, delay = 0) {
  for (let k = 0; k < 22; k++) {
    const a = R(rng, 0, 2 * Math.PI), sp = R(rng, 0.6, 2.4);
    add(fx, { kind: 'debris', delay, glow: true, size: rng() < 0.5 ? 2 : 3, x: x + R(rng, -0.3, 0.3), y: y + R(rng, -0.3, 0.3), z: 2, floor: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 60, 120), life: R(rng, 0.6, 1.1), max: 1.1 });
  }
  for (let k = 0; k < 8; k++) {
    const life = R(rng, 0.35, 0.6);
    add(fx, { kind: 'fire', delay, x: x + R(rng, -0.4, 0.4), y: y + R(rng, -0.4, 0.4), z: R(rng, 2, 8), floor: 0, vx: R(rng, -0.6, 0.6), vy: R(rng, -0.6, 0.6), vz: R(rng, 15, 40), life, max: life, r0: R(rng, 3, 6), r1: R(rng, 8, 12) });
  }
  for (let k = 0; k < 6; k++) add(fx, { kind: 'bubble', delay: delay + R(rng, 0.1, 0.6), x: x + R(rng, -0.8, 0.8), y: y + R(rng, -0.8, 0.8), z: 0, vx: 0, vy: 0, vz: 0, life: 0.7 });
  smoke(fx, x, y, 0, 6, rng, { delay: delay + 0.3, r0: 4, r1: 13, life: 2, color: 0x3a2a2a, lit: 0x7a4a3a, spread: 0.4, rise: 10 });
}

const behind = (c, d) => [c.x - Math.cos(c.heading) * d, c.y - Math.sin(c.heading) * d];

export function absorbEvents(fx, events, rng = Math.random) {
  for (const e of events) {
    markEvent(fx, e); // what it leaves on the track (world/marks.js)
    const own = FX_BY_EVENT[e.type];
    if (own) { own(fx, e, rng); continue; }
    switch (e.type) {
      case 'explosion': explosion(fx, e.x, e.y, e.z, 1, rng); break;
      case 'wreck': explosion(fx, e.x, e.y, e.z, 1.4, rng, e.car?.color ? parseInt(e.car.color.slice(1), 16) : undefined, 22); break;
      case 'pickup': fx.rings.push({ x: e.car.x, y: e.car.y, z: carZ(e.car), age: 0, life: 0.4, size: 0.35, color: 0xffe14a }); break;
      case 'launch':
        sparks(fx, e.car.x, e.car.y, carZ(e.car), 16, rng, { blue: true, speed: 3, up: 40 });
        smoke(fx, e.car.x, e.car.y, carZ(e.car), 5, rng, { r0: 3, r1: 9, life: 1, color: 0x6a6070, lit: 0x8a8090, rise: 6 });
        break;
      case 'tumble':
        smoke(fx, e.car.x, e.car.y, carZ(e.car), 8, rng, { r0: 3, r1: 10, life: 1.2, color: 0x6a6070, lit: 0x8a8090, rise: 6 });
        sparks(fx, e.car.x, e.car.y, carZ(e.car), 12, rng, { speed: 3 });
        fx.shake = Math.max(fx.shake, 5);
        break;
      case 'flyoff': // through the barrier in a shower of sparks; the splash waits for the arc to come down
        sparks(fx, e.x, e.y, zs(e.z), 18, rng, { speed: 5, up: 60 });
        fx.shake = Math.max(fx.shake, 4);
        lavaSplash(fx, e.landX, e.landY, rng, Math.max(0, e.delay ?? 0));
        break;
      case 'bump':
        if (e.impact > 4) { sparks(fx, (e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, carZ(e.a), 10, rng, { speed: 3 }); fx.shake = Math.max(fx.shake, 3); }
        break;
      case 'nitro': {
        const [x, y] = behind(e.car, 0.7);
        for (let k = 0; k < 10; k++) add(fx, { kind: 'flame', x, y, z: carZ(e.car) + 8, floor: 0, vx: -Math.cos(e.car.heading) * 3 + R(rng, -0.5, 0.5), vy: -Math.sin(e.car.heading) * 3 + R(rng, -0.5, 0.5), vz: R(rng, 5, 20), life: 0.25, r: R(rng, 2, 3.5), blue: true });
        break;
      }
      case 'ball':
        sparks(fx, e.x, e.y, zs(e.z), 16, rng, { speed: 4 });
        smoke(fx, e.x, e.y, zs(e.z), 4, rng, { r0: 3, r1: 8, life: 0.9, color: 0x6a6070, lit: 0x8a8090, rise: 5 });
        fx.shake = Math.max(fx.shake, 4);
        break;
      case 'ram':
        sparks(fx, e.target.x, e.target.y, carZ(e.target), 20, rng, { speed: 5 });
        for (let k = 0; k < 6; k++) add(fx, { kind: 'debris', x: e.target.x, y: e.target.y, z: carZ(e.target) + 6, floor: carZ(e.target), vx: R(rng, -3, 3), vy: R(rng, -3, 3), vz: R(rng, 30, 60), life: 1.2, size: 2 });
        fx.shake = Math.max(fx.shake, 5);
        break;
      case 'bombPass': fx.rings.push({ x: e.target.x, y: e.target.y, z: carZ(e.target), age: 0, life: 0.3, size: 0.3, color: 0xff3b5c }); break;
      default: break;
    }
  }
  cap(fx);
}

// Per-frame effects from the weapons' things on the track (a rocket's smoke trail), as each look says.
export function emitEntities(fx, entities, dt, rng = Math.random) {
  for (const e of entities) EMIT_BY_ENTITY[e.type]?.(fx, e, dt, rng);
  markEntities(fx, entities);
  cap(fx);
}

// Per-frame effects from one vehicle: tyre smoke and skids when sliding, exhaust pops on a lift,
// sparks when scraping a wall, and the rig's own extras (jets, spray, dust, glows).
// The heading a car is drawn at (anim.js eases a harpoon spin round): exhausts and skids come from where it is drawn.
const shownHeading = (car, anim) => (Number.isFinite(anim?.drawH) && anim.prevH !== null ? anim.drawH : car.heading);

export function emitVehicle(fx, car, anim, rig, dt, rng = Math.random) {
  const h = shownHeading(car, anim), c = Math.cos(h), s = Math.sin(h), z = carZ(car);
  const at = (ox, oy) => [car.x + (ox * c - oy * s) / VOX, car.y + (ox * s + oy * c) / VOX];
  if (car.grounded && anim.slip > 2.2) {
    for (const side of [-1, 1]) {
      const [x, y] = at(-11, side * 9);
      fx.stamps.push({ x, y, z: car.z, r: 3, type: 'skid', strength: Math.min(1, anim.slip / 5) });
      if (rng() < 0.35) smoke(fx, x, y, z, 1, rng, { r0: 2, r1: 7, life: 1.4, color: 0x8a8490, lit: 0xb4aeb8, spread: 0.05, rise: 8 });
    }
  }
  if (anim.lift) anim.popT = 0.45;
  if (anim.popT > 0) {
    anim.popT -= dt;
    if (rng() < 0.3) for (const side of [-1, 1]) {
      const [x, y] = at(-17, side * 5.5);
      add(fx, { kind: 'flame', x, y, z: z + 14, floor: z, vx: -c * 2 + R(rng, -0.5, 0.5), vy: -s * 2 + R(rng, -0.5, 0.5), vz: R(rng, 10, 30), life: 0.14, r: R(rng, 1.5, 2.5) });
    }
  } else if (anim.throttle > 0.5 && rng() < 0.12) {
    const [x, y] = at(-17, rng() < 0.5 ? -5.5 : 5.5);
    smoke(fx, x, y, z + 6, 1, rng, { r0: 1.5, r1: 4, life: 0.9, color: 0x2a2630, lit: 0x4a4450, spread: 0.02, rise: 14 });
  }
  markVehicle(fx, car, anim, dt);
  if (anim.scrape > 1.5) {
    const side = anim.vL >= 0 ? 1 : -1, [x, y] = at(0, side * 10);
    sparks(fx, x, y, z, Math.min(5, Math.ceil(anim.scrape * 0.8)), rng, { speed: 3, up: 45 });
  }
  for (const e of rig?.extras?.(anim, car, anim.t) ?? []) {
    const [x, y] = at(e.ox ?? 0, e.oy ?? 0), ez = z + (e.oz ?? 0);
    if (e.kind === 'glow') fx.glows.push({ x, y, z: ez, r: e.r ?? 10, color: e.color ?? '#ffffff', a: e.a ?? 0.2 });
    else if (e.kind === 'jet') {
      const n = Math.ceil(2 * (e.power ?? 1));
      for (let k = 0; k < n; k++) add(fx, { kind: 'flame', x, y, z: ez, floor: 0, vx: -c * (4 + 4 * e.power) + R(rng, -0.4, 0.4), vy: -s * (4 + 4 * e.power) + R(rng, -0.4, 0.4), vz: R(rng, -4, 4), life: 0.12 + 0.1 * e.power, r: 2 + 2 * e.power, blue: k === 0 });
    } else if (e.kind === 'flame') {
      if (rng() < 0.5 * (e.power ?? 1)) add(fx, { kind: 'flame', x, y, z: ez, floor: 0, vx: -c * 2, vy: -s * 2, vz: R(rng, 5, 15), life: 0.12, r: R(rng, 1.2, 2.2) });
    } else if (e.kind === 'spray') {
      for (let k = 0; k < Math.round(3 * (e.amount ?? 1)); k++) add(fx, { kind: 'spark', x: x + R(rng, -0.3, 0.3), y: y + R(rng, -0.3, 0.3), z: ez, floor: z, vx: -c * 2 + R(rng, -1, 1), vy: -s * 2 + R(rng, -1, 1), vz: R(rng, 15, 40), life: 0.4, color: 0xbfe6ff });
    } else if (e.kind === 'dust') smoke(fx, x, y, ez, 2, rng, { r0: 2, r1: 6, life: 0.8, color: 0x5a5060, lit: 0x7a7080, spread: 0.1, rise: 5 });
    else if (e.kind === 'shimmer') { if (rng() < 0.4) add(fx, { kind: 'shimmer', x, y, z: ez, floor: 0, vx: -c, vy: -s, vz: 4, life: 0.3, r: R(rng, 3, 6) }); }
  }
  cap(fx);
}

// Per-frame effects from how a car is doing (anim.js), for every car including wrecks: a puff of dust where it
// touches down (and sparks when it lands hard), the damage smoke by armour stage (cars/damage/stages.js) and the burnt
// hulk's smoke and fire while it is wrecked. The smoke is what tells a racer the stage at game size (the char is small):
//   stage 1  a thin pale grey wisp rising straight up off the engine (not the dark, low tailpipe puffs of the exhaust)
//   stage 2  a dark smoke trail, thicker
//   stage 3  flames licking out of the engine, thick black smoke, sparks and embers
// It rises from rig.damageVent (cars/damage/<key>.js `engine`, at the top of the body there; set by the bake), else
// from a default engine end at the tail.
export const HARD_LANDING = 40; // px/s down
const ENGINE = { ox: -13, oy: 0, oz: 9 };
// per second: smoke, fire, sparks (bursts of 2), embers; the smoke's look
export const DAMAGE_FX = [
  null,
  { smoke: 12, fire: 0, sparks: 0, embers: 0, r0: 1.2, r1: 4.5, life: 1.0, rise: 22, color: 0x9a94a0, lit: 0xc8c2cc },
  { smoke: 18, fire: 0, sparks: 0, embers: 0, r0: 2.5, r1: 9, life: 1.5, rise: 16, color: 0x141014, lit: 0x5a4c52 },
  { smoke: 18, fire: 16, sparks: 4, embers: 5, r0: 3, r1: 11, life: 1.3, rise: 16, color: 0x0c080a, lit: 0x4a3a3e },
];
const count = (perSec, dt, rng) => { const k = perSec * dt; return Math.floor(k) + (rng() < k % 1 ? 1 : 0); };
export function emitCarFx(fx, car, anim, rig, dt, rng = Math.random) {
  if (car.fallen || car.flying) return;
  const h = shownHeading(car, anim), c = Math.cos(h), s = Math.sin(h), z = carZ(car);
  const at = (ox, oy) => [car.x + (ox * c - oy * s) / VOX, car.y + (ox * s + oy * c) / VOX];
  if (anim.landed > 12 && !anim.hulk) {
    const n = 3 + Math.round(anim.landed / 10);
    for (let k = 0; k < n; k++) {
      const [x, y] = at(R(rng, -14, 14), rng() < 0.5 ? -9 : 9);
      smoke(fx, x, y, z - 2, 1, rng, { r0: 2, r1: 6 + anim.landed / 10, life: 0.8, color: 0x5e5664, lit: 0x8a8090, spread: 0.08, rise: 4 });
    }
    if (anim.landed >= HARD_LANDING) sparks(fx, car.x, car.y, z, 10, rng, { speed: 4, up: 40 });
  }
  if (anim.hulk) {
    const zz = z - (anim.hulkDz ?? 0) * Z_SCALE;
    if (rng() < dt * 10) smoke(fx, car.x + R(rng, -0.15, 0.15), car.y + R(rng, -0.15, 0.15), zz + 12, 1, rng, { r0: 2, r1: 9, life: 1.6, color: 0x1c181c, lit: 0x3a2e30, spread: 0.05, rise: 20 });
    if (rng() < dt * 8) add(fx, { kind: 'flame', x: car.x + R(rng, -0.2, 0.2), y: car.y + R(rng, -0.2, 0.2), z: zz + 6, floor: zz, vx: 0, vy: 0, vz: R(rng, 8, 20), life: 0.2, r: R(rng, 1.5, 2.8) });
    if (rng() < dt * 3) add(fx, { kind: 'ember', x: car.x + R(rng, -0.3, 0.3), y: car.y + R(rng, -0.3, 0.3), z: zz + 4, floor: zz, vx: R(rng, -0.3, 0.3), vy: R(rng, -0.3, 0.3), vz: R(rng, 14, 30), life: R(rng, 0.6, 1.1), sway: R(rng, 0, 6) });
  } else if (anim.damage > 0) {
    const vent = rig?.damageVent ?? ENGINE, [x, y] = at(vent.ox, vent.oy), f = DAMAGE_FX[Math.min(3, anim.damage)], ez = z + vent.oz;
    for (let k = count(f.smoke, dt, rng); k-- > 0;) {
      const life = R(rng, f.life * 0.75, f.life);
      add(fx, { kind: 'smoke', x: x + R(rng, -0.04, 0.04), y: y + R(rng, -0.04, 0.04), z: ez + R(rng, 0, 2), vx: R(rng, -0.12, 0.12), vy: R(rng, -0.12, 0.12),
        vz: R(rng, f.rise * 0.7, f.rise), life, max: life, r0: R(rng, f.r0 * 0.8, f.r0), r1: R(rng, f.r1 * 0.8, f.r1), color: f.color, lit: f.lit });
    }
    for (let k = count(f.fire, dt, rng); k-- > 0;) {
      const life = R(rng, 0.22, 0.38);
      add(fx, { kind: 'fire', x: x + R(rng, -0.05, 0.05), y: y + R(rng, -0.05, 0.05), z: ez + R(rng, -2, 1), floor: z, vx: -c * 0.6 + R(rng, -0.3, 0.3), vy: -s * 0.6 + R(rng, -0.3, 0.3), vz: R(rng, 14, 28), life, max: life, r0: R(rng, 1.5, 2.5), r1: R(rng, 3.5, 5.5) });
    }
    if (count(f.sparks, dt, rng)) sparks(fx, x, y, ez - 4, 2, rng, { speed: 2.5, up: 35 });
    for (let k = count(f.embers, dt, rng); k-- > 0;) add(fx, { kind: 'ember', x, y, z: ez + 2, floor: 0, vx: R(rng, -0.4, 0.4), vy: R(rng, -0.4, 0.4), vz: R(rng, 20, 40), life: R(rng, 0.5, 1.0), sway: R(rng, 0, 6) });
  }
  cap(fx);
}

// The lists are walked by index and compacted in place (no new arrays a frame); a particle added during the walk (a
// glowing chunk's smoke, a bubble's drops) is stepped in the same walk, as before; the dead go back to the pool.
export function stepFx(fx, dt, rng = Math.random) {
  const parts = fx.parts;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.kind === 'debris' || p.kind === 'spark' || p.kind === 'drop') {
      p.vz -= 170 * dt;
      if (p.z < p.floor) { p.z = p.floor; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
      if (p.kind === 'debris' && p.glow && rng() < 0.3) add(fx, { kind: 'smoke', x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 8, life: 0.6, r0: 1, r1: 3, color: 0x3a3238 });
    } else if (p.kind === 'smoke') { p.vx *= 1 - dt * 0.3; p.vy *= 1 - dt * 0.3; }
    else if (p.kind === 'ember') { p.vx += Math.sin(p.sway + p.life * 5) * dt * 0.8; }
    else if (p.kind === 'fire') { p.vx *= 1 - dt * 2; p.vy *= 1 - dt * 2; p.vz *= 1 - dt * 1.5; }
    if (p.kind === 'bubble' && p.life <= 0) {
      for (let k = 0; k < 6; k++) { const a = R(rng, 0, 2 * Math.PI); add(fx, { kind: 'drop', x: p.x, y: p.y, z: p.floor + 1, floor: p.floor, vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.9, vz: R(rng, 25, 45), life: 0.35 }); }
    }
  }
  let w = 0;
  for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (p.life > 0) parts[w++] = p; else release(p); }
  parts.length = w;
  const rings = fx.rings;
  for (let i = 0; i < rings.length; i++) rings[i].age += dt;
  w = 0;
  for (let i = 0; i < rings.length; i++) { const r = rings[i]; if (r.age < r.life) rings[w++] = r; }
  rings.length = w;
  const bolts = fx.bolts;
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i];
    b.age += dt;
    if (b.path && Math.floor(b.age * 20) !== b.jit) { b.jit = Math.floor(b.age * 20); rejitter(b, rng); }
  }
  w = 0;
  for (let i = 0; i < bolts.length; i++) { const b = bolts[i]; if (b.age < b.life) bolts[w++] = b; }
  bolts.length = w;
  fx.glows.length = 0;
  fx.flash = Math.max(0, fx.flash - dt);
  fx.shake = Math.max(0, fx.shake - dt * 30);
  cap(fx);
}

// Embers and popping bubbles over the visible lava, and smoke from the smokestacks.
// lavaPoints: a few random grid points known to be lava this frame (sampled by the caller from the layer).
export function emitAmbient(fx, lavaPoints, stacks, dt, rng = Math.random) {
  for (const [x, y] of lavaPoints) {
    if (rng() < 0.12) add(fx, { kind: 'bubble', x, y, z: 0, vx: 0, vy: 0, vz: 0, life: 0.7 });
    else { const life = R(rng, 1.2, 2.6); add(fx, { kind: 'ember', x, y, z: 0, vx: R(rng, -0.2, 0.3), vy: R(rng, -0.3, 0.2), vz: R(rng, 14, 36), life, sway: R(rng, 0, 6) }); }
  }
  for (const p of stacks) if (rng() < dt * 9) smoke(fx, p.x, p.y, p.top + 2, 1, rng, { r0: 3, r1: 15, life: 4.2, color: 0x2e282e, lit: 0x7a4a3a, spread: 0.05, rise: 16 });
  cap(fx);
}
