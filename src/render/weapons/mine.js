import { drawDisc } from '../fx/drawFx.js';
import { builder } from '../voxel/builder.js';
import { bakeModel } from '../voxel/bake.js';
import { framesToCanvases } from '../vehicleDraw.js';
import { rod, ball } from '../../cars/rigs/parts.js';

const STEEL = 0x7d8494, RED = 0xff3030, PURP = 0x6b2bb8, PURP_L = 0xb14dff;

export function mineModel() {
  const m = builder(9, 9, 5);
  ball(m, 4, 4, 1.5, 3.4, 0x2a2830);
  for (let a = 0; a < 6; a++) rod(m, [4, 4, 2], [4 + Math.cos(a) * 4.2, 4 + Math.sin(a) * 4.2, 2], 0.3, STEEL); // spikes
  m.set(4, 4, 4, RED, 'emit');
  m.set(3, 4, 3, PURP_L, 'emit'); m.set(5, 4, 3, PURP, 'emit');
  return m.done();
}

// GRAVITY MINE's look: the spiked voxel mine, purple rings swirling in once it is armed, a blinking red light.
// (Its blast is the shared explosion that fx.js draws.)
export default {
  key: 'mine', short: 'MINE', info: 'DROPPED: PULLS CARS IN, THEN BLOWS',
  icon: { pal: { a: '#ff3b5c', b: '#1d1d22', c: '#b14dff', d: '#5a5f6a' }, rows: [
    '....a....', '...dad...', '.cbbbbbc.', 'cbbdbdbbc', 'cbdbbbdbc', 'cbbdbdbbc', '.cbbbbbc.', '..ccccc..', '.........'] },
  sounds: { fire: 'mine_drop', hit: null },
  bake: () => framesToCanvases(bakeModel(mineModel(), 1))[0],
  draw: {
    mine(ctx, e, k, sprite) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), t = k.t;
      if (e.age >= 0.5) {
        const cols = ['#6b2bb8', '#b14dff', '#e2b3ff'];
        for (let n = 0; n < 3; n++) {
          const rx = 24 - n * 7;
          ctx.fillStyle = cols[n];
          for (let q = 0; q < 36; q++) {
            if (q % 4 === 0) continue;
            const a = (q / 36) * 6.283 + t * (2 + n * 1.5);
            ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * rx * 0.5), 2, 1);
          }
        }
      }
      k.blit(ctx, sprite, x, y);
      if (Math.floor(t * 5) % 2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y - 5, 4, 10, 0xff2440); ctx.restore(); }
    },
  },
};
