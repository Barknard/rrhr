import { add, smoke, carZ, zs, R } from '../fx/kit.js';
import { BALANCE } from '../../combat/balance.js';
import { hash } from '../../core/iso.js';

// OIL SLICK's look: a puddle of black oil lying flat on the asphalt, a few overlapping lobes with ragged edges so no
// two look alike (the shape comes from where it lies, so the host and every guest see the same one). It is darker
// than the road, with a wet rim, a slow rainbow sheen sliding over it and a white glint. It spreads out as it is
// poured and shrinks away at the end. A car spinning on it throws black drops; the spin smokes its tyres.
const O = () => BALANCE.oilSlick;
const SHEEN = ['#5a3a8a', '#2a7a8a', '#8a7a2a', '#7a3a6a'];

// The puddle's lobes: [dx, dy (screen px from the centre), rx, ry], fixed by the spot it lies on.
function lobes(e, rx, ry) {
  const s = Math.floor(e.x * 97) ^ Math.floor(e.y * 61);
  const out = [[0, 0, rx, ry]];
  for (let i = 0; i < 4; i++) {
    const a = hash(s, i, 3) * 6.283, d = 0.35 + hash(s, i, 5) * 0.3, k = 0.4 + hash(s, i, 7) * 0.3;
    out.push([Math.cos(a) * rx * d, Math.sin(a) * ry * d, rx * k, ry * k]);
  }
  return out;
}

// One flat ellipse as pixel rows, its edge roughened per row (so it reads as a splash, not a disc).
function blob(ctx, cx, cy, rx, ry, seed, grow = 0) {
  const R = Math.ceil(ry + grow);
  for (let dy = -R; dy <= R; dy++) {
    const q = 1 - (dy / (ry + grow)) ** 2;
    if (q <= 0) continue;
    const w = (rx + grow) * Math.sqrt(q) + (hash(dy, seed, 9) - 0.5) * 2.2;
    if (w < 0.5) continue;
    ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), Math.round(2 * w), 1);
  }
}

export default {
  key: 'oilSlick', short: 'OIL', info: 'DROPPED: A SLICK THAT SPINS CARS OUT',
  icon: { pal: { a: '#e8e8f0', b: '#3a3450', c: '#16141c', d: '#7a4ab0', e: '#2a9a8a' }, rows: [
    '....c....', '...cc....', '...cac...', '..ccacc..', '..ccccc..', '...ccc...', '.........', '.cbdcceb.', 'ccccccccc'] },
  // no oil files yet: a dull thud as the can goes down, a long tyre squeal for the spin
  sounds: { fire: 'bump', hit: null, events: { slickSpin: 'skid' } },
  fx: {
    oilDrop(fx, e, rng) {
      const z = zs(e.z);
      for (let k = 0; k < 10; k++) add(fx, { kind: 'debris', x: e.x + R(rng, -0.2, 0.2), y: e.y + R(rng, -0.2, 0.2), z: z + R(rng, 2, 6), floor: z, vx: R(rng, -1.6, 1.6), vy: R(rng, -1.6, 1.6), vz: R(rng, 20, 50), life: R(rng, 0.3, 0.6), max: 0.6, size: 2, color: 0x16141c });
    },
    slickSpin(fx, e, rng) {
      const t = e.target, z = carZ(t);
      smoke(fx, t.x, t.y, z, 6, rng, { r0: 3, r1: 10, life: 1.1, color: 0x8a8490, lit: 0xb4aeb8, spread: 0.35, rise: 7 });
      for (let k = 0; k < 12; k++) { const a = R(rng, 0, 6.283), sp = R(rng, 1.5, 3.5); add(fx, { kind: 'debris', x: t.x, y: t.y, z: z + 3, floor: z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 25, 55), life: R(rng, 0.4, 0.8), max: 0.8, size: 2, color: 0x16141c }); }
    },
  },
  draw: {
    oilSlick(ctx, e, k) {
      const age = e.age ?? 0, n = O();
      const grow = Math.min(1, 0.35 + age / 0.5), end = Math.min(1, Math.max(0, (n.life - age) / 1.5)); // spreads, then dries up
      const sc = grow * (0.4 + 0.6 * end), rx = n.r * 39.6 * sc, ry = n.r * 19.8 * sc; // a circle of r tiles, seen isometric
      if (rx < 1) return;
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), seed = Math.floor(e.x * 31 + e.y * 17), L = lobes(e, rx, ry);
      ctx.fillStyle = '#2a2632'; // the wet rim, a shade above the oil
      for (const [dx, dy, a, b] of L) blob(ctx, x + dx, y + dy, a, b, seed, 1);
      ctx.fillStyle = '#0b0a10';
      for (const [dx, dy, a, b] of L) blob(ctx, x + dx, y + dy, a, b, seed);
      // the sheen: thin coloured bands that drift across the top of the puddle
      for (let i = 0; i < 4; i++) {
        const ph = (k.t * 0.15 + i * 0.25) % 1, by = y - ry * 0.6 + ph * ry * 1.2, half = rx * 0.55 * Math.sqrt(Math.max(0, 1 - ((by - y) / ry) ** 2));
        if (half < 2) continue;
        ctx.fillStyle = SHEEN[i];
        ctx.fillRect(Math.round(x - half + Math.sin(ph * 6 + i) * 3), Math.round(by), Math.round(half * 0.7), 1);
      }
      ctx.fillStyle = '#d8d8e8'; // a glint where the sky catches it
      ctx.fillRect(Math.round(x - rx * 0.3), Math.round(y - ry * 0.35), 3, 1);
      ctx.fillRect(Math.round(x - rx * 0.3) + 4, Math.round(y - ry * 0.35), 1, 1);
    },
  },
  car(ctx, car, k) {
    const s = car.status?.oilSlick;
    if (!s || !(s.spin > 0) || car.wrecked) return;
    const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), dir = Math.sign(s.rate) || 1;
    ctx.fillStyle = '#16141c'; // oil flung off the wheels as it spins
    for (let i = 0; i < 8; i++) {
      const a = dir * k.t * 9 + i * 0.785, r = 15 + (i % 3) * 3;
      ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 4 + Math.sin(a) * r * 0.5), 2, 2);
    }
    ctx.fillStyle = '#e8e8f0'; // and a whoosh arc for the spin
    for (let q = 0; q < 10; q++) {
      const a = dir * (k.t * 9 + q * 0.12) + 3.1;
      ctx.fillRect(Math.round(x + Math.cos(a) * 21), Math.round(y - 6 + Math.sin(a) * 10), 2, 1);
    }
  },
  banners: {
    slickSpin: (e, player) => (e.target === player ? 'OIL! SPUN OUT!' : e.car === player ? `${e.target.name} SPUN OUT!` : null),
  },
};
