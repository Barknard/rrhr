import { add, sparks, smoke, zs, R } from '../fx/kit.js';
import { drawDisc, pixelLine } from '../fx/drawFx.js';

// HEAT SEEKER's look: a white rocket with a red nose and a flickering exhaust, its shadow on the road, a thick
// smoke trail that shows every turn it makes, and a blinking red lock mark over the car it is after. The launch
// kicks out smoke and flame; the burst is the shared explosion. Out of fuel or into the pit it sputters out.
export default {
  key: 'heatSeeker', short: 'SEEKER', info: 'A ROCKET THAT CHASES THE CAR AHEAD: CORNERS SHAKE IT',
  banner: 'BONUS: HEAT SEEKER x2 - LOCK AND LOAD!',
  icon: { pal: { a: '#ff3b5c', b: '#f2f2f6', c: '#8a90a0', d: '#ffb21e', e: '#fff3a0', f: '#5b5f69' }, rows: [
    '.......aa', '......aba', '.....bbc.', '..f.bbc..', '...bbc...', '..dccf...', '.edd.f...', 'ed.......', 'e........'] },
  sounds: {
    fire: 'pad_launch', hit: null, // the burst is the shared explosion's bang
    events: { seekerLaunch: e => (e.target ? 'mine_arm' : null), seekerFizzle: 'arc_fizzle' },
    extra: ['mine_arm'],
  },
  fx: {
    seekerLaunch(fx, e, rng) {
      const z = zs(e.z), c = Math.cos(e.heading), s = Math.sin(e.heading);
      for (let k = 0; k < 6; k++) add(fx, { kind: 'flame', x: e.x - c * 0.3, y: e.y - s * 0.3, z, floor: 0, vx: -c * R(rng, 2, 5) + R(rng, -1, 1), vy: -s * R(rng, 2, 5) + R(rng, -1, 1), vz: R(rng, 0, 12), life: R(rng, 0.12, 0.25), r: R(rng, 2, 3.5) });
      smoke(fx, e.x - c * 0.4, e.y - s * 0.4, z - 4, 6, rng, { r0: 3, r1: 9, life: 1.1, color: 0x8a8490, lit: 0xb4aeb8, spread: 0.25, rise: 6 });
      fx.shake = Math.max(fx.shake, 2);
    },
    seekerFizzle(fx, e, rng) {
      sparks(fx, e.x, e.y, zs(e.z), 8, rng, { speed: 3, up: 30 });
      smoke(fx, e.x, e.y, zs(e.z), 4, rng, { r0: 2, r1: 7, life: 1, color: 0x6a6070, lit: 0x8a8090, spread: 0.1, rise: 8 });
    },
    seekerLost(fx, e, rng) { if (e.why === 'gone') sparks(fx, e.x, e.y, zs(e.z), 4, rng, { speed: 2, up: 20 }); },
  },
  // the trail: a puff of smoke every frame and a lick of flame at the tail, so the rocket's path stays in the air
  // the trail: two puffs of smoke a frame along the path just flown and a lick of flame at the tail, so the
  // rocket's path (and every turn in it) hangs in the air behind it
  emit: {
    heatSeeker(fx, e, dt, rng) {
      const h = e.heading ?? Math.atan2(e.vy ?? 0, e.vx ?? 1), c = Math.cos(h), s = Math.sin(h), z = zs(e.z), step = 14 * dt;
      for (let j = 0; j < 2; j++) {
        const back = 0.45 + step * j * 0.5;
        smoke(fx, e.x - c * back, e.y - s * back, z - 7, 1, rng, { r0: 2.5, r1: 7, life: 1.2, color: 0xa8a2ae, lit: 0xeae6ee, spread: 0.03, rise: 3 });
      }
      add(fx, { kind: 'flame', x: e.x - c * 0.4, y: e.y - s * 0.4, z, floor: 0, vx: -c * 3, vy: -s * 3, vz: 0, life: 0.1, r: R(rng, 2, 3) });
    },
  },
  draw: {
    heatSeeker(ctx, e, k) {
      const h = e.heading ?? Math.atan2(e.vy ?? 0, e.vx ?? 1), c = Math.cos(h), s = Math.sin(h), zp = e.z * k.Z_SCALE;
      const [x, y] = k.view(e.x, e.y, zp), [tx, ty] = k.view(e.x - c * 0.6, e.y - s * 0.6, zp);
      const [gx, gy] = k.view(e.x - c * 0.3, e.y - s * 0.3, (e.z - 5) * k.Z_SCALE);
      drawDisc(ctx, gx, gy + 1, 4, 8, 0x05030a); // its shadow on the road
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; // the exhaust: a hot white core in an orange flare
      const flick = Math.floor(k.t * 30) % 2, fx0 = tx - (x - tx) * 0.3, fy0 = ty - (y - ty) * 0.3;
      drawDisc(ctx, fx0, fy0, 5 + flick, 9, 0xff6a1a);
      drawDisc(ctx, fx0, fy0, 3, 16, 0xffd84a, 0xffffff);
      ctx.restore();
      pixelLine(ctx, tx - 1, ty - 1, x - 1, y - 1, '#16141c', 4); // the outline, then the white body
      pixelLine(ctx, tx, ty, x, y, '#f2f2f6', 2);
      pixelLine(ctx, tx, ty + 1, x, y + 1, '#9aa0ad', 1);
      ctx.fillStyle = '#16141c'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      ctx.fillStyle = '#ff3b5c'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); // the red nose
      ctx.fillStyle = '#ffd0d8'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 1, 1);
      ctx.fillStyle = '#ff3b5c'; ctx.fillRect(Math.round(tx) - 2, Math.round(ty) - 2, 2, 2); ctx.fillRect(Math.round(tx) + 1, Math.round(ty) + 1, 2, 2); // fins
      if (e.target && !e.target.wrecked && Math.floor(k.t * 8) % 2) { // the lock: red corner brackets around the hunted car
        const [lx, ly] = k.view(e.target.x, e.target.y, e.target.z * k.Z_SCALE + 10), X = Math.round(lx), Y = Math.round(ly);
        ctx.fillStyle = '#ff3b5c';
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const cx = X + sx * 16, cy = Y + sy * 11;
          ctx.fillRect(sx < 0 ? cx : cx - 4, cy, 5, 1);
          ctx.fillRect(cx, sy < 0 ? cy : cy - 4, 1, 5);
        }
      }
    },
  },
  banners: {
    seekerLaunch: (e, player) => (e.target && e.target === player ? 'HEAT SEEKER ON YOUR TAIL!' : null),
    seekerLost: (e, player) => (e.target === player && e.why !== 'gone' ? 'SHOOK THE HEAT SEEKER!' : null),
  },
};
