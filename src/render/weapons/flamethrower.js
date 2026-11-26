import { add, sparks, smoke, zs, carZ, R } from '../fx/kit.js';
import { drawDisc } from '../fx/drawFx.js';
import { BALANCE } from '../../combat/balance.js';

// FLAMETHROWER's look: each puff of the stream is a ball of fire that leaves the nozzle white-hot and cools through
// yellow and orange to dark red as it spreads, with a glow on the road under it; overlapping puffs read as one
// tongue of flame. Old puffs shed embers and smoke. A burning car has flames licking up off its body and a red glow;
// the shooter's nozzle flares while it pours.
const COOL = [[0.15, 0xfffbe0, 0xffffff], [0.35, 0xffd84a, 0xfff2a0], [0.6, 0xff8a24, 0xffc040], [0.82, 0xd8401a, 0xff7a2a], [1.01, 0x7a2412, 0xa83a1a]];
const LICK = [0xfff3a0, 0xffb21e, 0xff3d00, 0xffd84a];
const life = () => BALANCE.flamethrower.life;

export default {
  key: 'flamethrower', short: 'FLAMER', info: 'A SECOND OF FIRE AHEAD: CARS IN IT BURN',
  banner: 'BONUS: FLAMETHROWER x2 - GET CLOSE!',
  icon: { pal: { a: '#fff3a0', b: '#ffb21e', c: '#ff3d00', d: '#6a7080', e: '#3a3a44' }, rows: [
    '......c..', '....ccbc.', '...cbbabc', 'dddbaaab.', 'eddaaaabc', 'dddbaaab.', '...cbbabc', '....ccbc.', '......c..'] },
  // no flamethrower files yet: the napalm nozzle's spray-and-whoosh for the shot, its sizzle when a car catches
  sounds: { fire: 'napalm_drop', hit: null, events: { flameIgnite: 'napalm_burn' } },
  fx: {
    flameOn(fx, e, rng) {
      const c = e.car, h = c.heading, x = c.x + Math.cos(h) * 0.7, y = c.y + Math.sin(h) * 0.7, z = carZ(c) + 9;
      for (let k = 0; k < 6; k++) add(fx, { kind: 'flame', x, y, z, floor: 0, vx: Math.cos(h) * R(rng, 3, 6) + R(rng, -1, 1), vy: Math.sin(h) * R(rng, 3, 6) + R(rng, -1, 1), vz: R(rng, 0, 10), life: R(rng, 0.12, 0.22), r: R(rng, 2, 4) });
      sparks(fx, x, y, z - 4, 5, rng, { speed: 3, up: 25 });
      fx.shake = Math.max(fx.shake, 1);
    },
    flameIgnite(fx, e, rng) {
      const t = e.target, z = carZ(t);
      for (let k = 0; k < 10; k++) {
        const l = R(rng, 0.35, 0.6);
        add(fx, { kind: 'fire', x: t.x + R(rng, -0.3, 0.3), y: t.y + R(rng, -0.3, 0.3), z: z + R(rng, 4, 14), floor: z, vx: R(rng, -0.8, 0.8), vy: R(rng, -0.8, 0.8), vz: R(rng, 10, 30), life: l, max: l, r0: R(rng, 2, 4), r1: R(rng, 6, 9) });
      }
      sparks(fx, t.x, t.y, z, 8, rng, { speed: 3, up: 40 });
    },
  },
  draw: {
    flame(ctx, e, k) {
      const u = Math.min(1, (e.age ?? 0) / life()), [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE);
      const [, col, lit] = COOL.find(f => u < f[0]), wob = Math.sin(k.t * 31 + e.x * 7.3 + e.y * 5.1);
      const r = 4 + 10 * Math.sqrt(u), dens = u < 0.82 ? 16 : Math.round(16 * (1 - u) / 0.18) + 4;
      const [gx, gy] = k.view(e.x, e.y, (e.z - 5) * k.Z_SCALE);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawDisc(ctx, gx, gy, r * 1.3, 4, 0x802a08); // the road lit up under the stream
      drawDisc(ctx, x, y, r * 1.5, 5, u < 0.5 ? 0xa04010 : 0x601808);
      ctx.restore();
      drawDisc(ctx, x + wob, y, r, dens, col, lit);
      if (u < 0.7) drawDisc(ctx, x - r * 0.3 + wob * 0.5, y - r * 0.4, r * 0.55, 13, lit); // the hot core, rising
      if (u > 0.3) drawDisc(ctx, x + r * 0.5, y - r * 0.6 - wob, r * 0.4, 12, LICK[(e.x * 10 | 0) & 3]); // a lick off the top
    },
  },
  emit: {
    flame(fx, e, dt, rng) {
      const u = (e.age ?? 0) / life(), z = zs(e.z);
      if (u > 0.4 && rng() < 0.35) { const l = R(rng, 0.6, 1.2); add(fx, { kind: 'ember', x: e.x, y: e.y, z, vx: R(rng, -0.5, 0.5), vy: R(rng, -0.5, 0.5), vz: R(rng, 15, 35), life: l, sway: R(rng, 0, 6) }); }
      if (u > 0.7 && rng() < 0.25) smoke(fx, e.x, e.y, z - 6, 1, rng, { r0: 2, r1: 7, life: 0.9, color: 0x2e2628, lit: 0x5a4448, spread: 0.1, rise: 14 });
    },
  },
  car(ctx, car, k) {
    const s = car.status?.flamethrower;
    if (!s || car.wrecked) return;
    const t = k.t;
    if (s.stream > 0) { // the nozzle flares while it pours
      const h = car.heading, [nx, ny] = k.view(car.x + Math.cos(h) * 0.55, car.y + Math.sin(h) * 0.55, (car.z + 5) * k.Z_SCALE);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, nx, ny, 7, 8, 0xc05010); ctx.restore();
      drawDisc(ctx, nx, ny, 2.5 + Math.sin(t * 40), 16, 0xfff4b0, 0xffffff);
    }
    if (s.burn > 0) { // on fire: flames lick up off the body, flickering
      const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), fade = Math.min(1, s.burn / 0.5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y - 12, 24, Math.round(7 * fade), 0x902808); ctx.restore();
      for (let i = 0; i < 11; i++) {
        const ph = (t * 2.6 + i * 0.29) % 1, ox = Math.sin(i * 2.3 + t * 3) * 15, rise = ph * 26;
        const r = (5 - ph * 3.5) * (0.6 + 0.4 * fade);
        drawDisc(ctx, x + ox, y - 6 - rise, r, 16, LICK[(i + Math.floor(ph * 3)) % 4], ph < 0.3 ? 0xffffff : undefined);
      }
      const [sx, sy] = k.view(car.x, car.y, (car.z + 14) * k.Z_SCALE); // a wisp of black smoke off the top
      drawDisc(ctx, sx + Math.sin(t * 2) * 3, sy - ((t * 20) % 10), 5, 6, 0x2a2228);
    }
  },
  banners: { flameIgnite: (e, player) => (e.target === player ? "YOU'RE ON FIRE!" : null) },
};
