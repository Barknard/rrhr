import { add, sparks, smoke, zs, R } from '../fx/kit.js';
import { pixelLine } from '../fx/drawFx.js';

// SCATTERGUN's look: a muzzle flash and a fan of hot sparks out of the barrel, a smoke puff, each pellet a bright
// slug with an orange streak behind it, and a spray of sparks where one lands.
export default {
  key: 'scattergun', short: 'SCATTER', info: 'THREE PELLETS IN A SPRAY: GET IN CLOSE',
  banner: 'BONUS: SCATTERGUN x2 - GET IN CLOSE!',
  icon: { pal: { a: '#ffe14a', b: '#c9cfd9', c: '#8a5a2a', d: '#5b5f69' }, rows: [
    '.......a.', '.....a...', '........a', 'bbbbbbb..', 'cdddbbb.a', 'cc.d.....', 'cc...a...', 'c......a.', '.........'] },
  // no scattergun files yet: a backfire bang for the shot (see docs/weapons/ADDING-A-WEAPON.md for the ones to make)
  sounds: { fire: 'exhaust_pop', hit: 'bump' },
  fx: {
    scatter(fx, e, rng) {
      const z = zs(e.z), c = Math.cos(e.heading), s = Math.sin(e.heading);
      for (let k = 0; k < 14; k++) { // the fan: sparks thrown forward in a cone
        const a = e.heading + R(rng, -0.35, 0.35), sp = R(rng, 6, 12);
        add(fx, { kind: 'spark', x: e.x, y: e.y, z: z + R(rng, -1, 2), floor: z - 5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 0, 25), life: R(rng, 0.12, 0.28), max: 0.28, color: k % 3 ? 0xffc040 : 0xfff8d0 });
      }
      add(fx, { kind: 'flame', x: e.x + c * 0.2, y: e.y + s * 0.2, z, floor: 0, vx: c * 2, vy: s * 2, vz: 0, life: 0.08, r: 4 });
      smoke(fx, e.x + c * 0.3, e.y + s * 0.3, z - 4, 3, rng, { r0: 2, r1: 7, life: 0.8, color: 0x6a6070, lit: 0x8a8090, spread: 0.15, rise: 6 });
      fx.shake = Math.max(fx.shake, 1.5);
    },
    pelletHit(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 8, rng, { speed: 4, up: 35 }); },
  },
  draw: {
    pellet(ctx, e, k) {
      const sp = Math.hypot(e.vx ?? 0, e.vy ?? 0) || 1;
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), [tx, ty] = k.view(e.x - (e.vx / sp) * 0.6, e.y - (e.vy / sp) * 0.6, e.z * k.Z_SCALE);
      pixelLine(ctx, tx, ty, x, y, '#ff8a24');
      ctx.fillStyle = '#fff6c0'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    },
  },
};
