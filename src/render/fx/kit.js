import { Z_SCALE } from '../../core/iso.js';

// The building blocks of every effect (pure: no DOM): particles, sparks, smoke, the layered explosion and the
// lightning bolt's shape. fx.js and each weapon's presentation module (src/render/weapons/) build from these.
// Particles live on the grid (x, y in tiles) with z in screen pixels above the ground plane, and `floor`
// (screen px) where they land. Colours are 0xRRGGBB.
export const MAX_PARTS = 1500;

export const R = (rng, a, b) => a + rng() * (b - a);
export const zs = z => (Number.isFinite(z) ? z * Z_SCALE : 0);
export function add(fx, p) {
  p.max ??= p.life;
  p.floor ??= 0;
  fx.parts.push(p);
}
export function cap(fx) { if (fx.parts.length > MAX_PARTS) fx.parts.splice(0, fx.parts.length - MAX_PARTS); }

export function sparks(fx, x, y, z, n, rng, { speed = 5, up = 50, blue = false, color } = {}) {
  for (let k = 0; k < n; k++) {
    const a = R(rng, 0, 2 * Math.PI), sp = R(rng, speed * 0.4, speed);
    add(fx, { kind: 'spark', x, y, z: z + R(rng, 2, 10), floor: z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, up * 0.2, up), life: R(rng, 0.2, 0.55), max: 0.55, blue, color });
  }
}
export function smoke(fx, x, y, z, n, rng, { r0 = 4, r1 = 14, life = 2.6, color = 0x2a2328, lit = 0x4a3e44, delay = 0, spread = 0.5, rise = 12 } = {}) {
  for (let k = 0; k < n; k++) {
    const l = R(rng, life * 0.7, life);
    add(fx, { kind: 'smoke', delay: delay ? R(rng, delay * 0.3, delay) : 0, x: x + R(rng, -spread, spread), y: y + R(rng, -spread, spread), z: z + R(rng, 2, 14), vx: R(rng, -0.3, 0.3) + 0.2, vy: R(rng, -0.3, 0.3) - 0.1, vz: R(rng, rise * 0.5, rise), life: l, max: l, r0: R(rng, r0 * 0.7, r0), r1: R(rng, r1 * 0.75, r1), color, lit });
  }
}

// The full layered explosion: flash, fireball cooling white→yellow→red→smoke, shock ring, bouncing
// debris (some glowing), sparks, lingering smoke, embers left on the ground and a scorch mark.
// smokeLift: px the lingering smoke starts above the blast (a wreck's rises clear of the burnt hulk left under it).
export function explosion(fx, x, y, zSim, s, rng, debrisColor, smokeLift = 0) {
  const z = zs(zSim);
  fx.flash = Math.max(fx.flash, 0.07);
  fx.shake = Math.max(fx.shake, 7 * s);
  fx.rings.push({ x, y, z, age: 0, life: 0.38, size: s });
  for (let k = 0; k < 18 * s; k++) {
    const life = R(rng, 0.55, 0.95);
    add(fx, { kind: 'fire', x: x + R(rng, -0.4, 0.4) * s, y: y + R(rng, -0.4, 0.4) * s, z: z + R(rng, 3, 16), floor: z, vx: R(rng, -1.2, 1.2), vy: R(rng, -1.2, 1.2), vz: R(rng, 8, 38), life, max: life, r0: R(rng, 4, 8) * s, r1: R(rng, 10, 16) * s });
  }
  for (let k = 0; k < 16 * s; k++) {
    const a = R(rng, 0, 2 * Math.PI), sp = R(rng, 1.5, 5.5) * s, glow = rng() < 0.4;
    add(fx, { kind: 'debris', x, y, z: z + R(rng, 4, 10), floor: z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 50, 110), life: R(rng, 1.4, 2.2), max: 2.2, glow, size: rng() < 0.5 ? 2 : 3, color: debrisColor && rng() < 0.5 ? debrisColor : undefined });
  }
  sparks(fx, x, y, z, 30 * s, rng, { speed: 9 * s, up: 70 });
  smoke(fx, x, y, z + smokeLift, 12 * s, rng, { delay: 0.5, r0: 6 * s, r1: 18 * s, life: 3.4, rise: smokeLift ? 20 : 12 });
  for (let k = 0; k < 14 * s; k++) add(fx, { kind: 'glowdot', x: x + R(rng, -0.9, 0.9) * s, y: y + R(rng, -0.9, 0.9) * s, z, floor: z, vx: 0, vy: 0, vz: 0, life: R(rng, 1.5, 3.5), max: 3.5 });
  fx.stamps.push({ x, y, z: zSim ?? 0, r: 32 * s, type: 'scorch', strength: 1 });
}

// Perpendicular offsets (as a fraction of the length) along a jagged line, by midpoint displacement:
// 2^n + 1 points from [0, 0] to [1, 0].
export function boltPath(n, rng) {
  let pts = [[0, 0], [1, 0]];
  for (let d = 0; d < n; d++) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ta, oa] = pts[i], [tb, ob] = pts[i + 1];
      next.push(pts[i], [(ta + tb) / 2, (oa + ob) / 2 + (rng() - 0.5) * (tb - ta) * 0.7]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}
// (Re)builds a bolt's jagged shape: main path plus one to three branches. Called again every 1/20 s.
export function rejitter(bolt, rng) {
  bolt.path = boltPath(5, rng);
  bolt.branches = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => ({ path: boltPath(4, rng), at: R(rng, 0.25, 0.8), dir: R(rng, -0.9, 0.9) }));
}

export const carZ = c => zs(c.z);
