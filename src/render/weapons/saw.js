import { sparks, zs } from '../fx/kit.js';
import { drawDisc } from '../fx/drawFx.js';
import { builder } from '../voxel/builder.js';
import { bakeModel } from '../voxel/bake.js';
import { framesToCanvases } from '../vehicleDraw.js';

const CHROME = 0xd2d8e2, BLK = 0x16141c;

// A buzzsaw lying flat as it flies; spinning is done by stepping through the heading frames.
export function flatSawModel() {
  const m = builder(13, 13, 2);
  for (let x = 0; x < 13; x++) for (let y = 0; y < 13; y++) {
    const d = Math.hypot(x - 6, y - 6), a = (Math.atan2(y - 6, x - 6) / (2 * Math.PI)) * 10;
    if (d < 1.2) m.box(x, y, 0, x, y, 1, BLK);
    else if (d < 4.6) m.box(x, y, 0, x, y, 1, d > 3.4 ? CHROME : 0xa8aeb8, 'chrome');
    else if (d < 6.3 && ((a % 1) + 1) % 1 < 0.55 - (d - 4.6) * 0.25) m.box(x, y, 0, x, y, 1, 0xeef2f8, 'chrome');
  }
  return m.done();
}

// BUZZSAW's look: the spinning voxel blade and its shadow, sparks off the walls, a red spray on a hit.
export default {
  key: 'saw', short: 'SAW', info: 'A BLADE THAT RICOCHETS OFF WALLS',
  icon: { pal: { a: '#ffffff', b: '#c9cfd9', c: '#5b5f69' }, rows: [
    '..a.b.a..', '.abbbbba.', '.bbcccbb.', 'abccccbba', '.bcc.ccb.', 'abccccbba', '.bbcccbb.', '.abbbbba.', '..a.b.a..'] },
  sounds: { fire: 'saw_fire', hit: 'saw_hit', events: { sawHit: 'saw_hit', sawBounce: 'saw_bounce', sawBreak: 'saw_break' } },
  fx: {
    sawBounce(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 8, rng, { speed: 4, up: 40 }); },
    sawHit(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 18, rng, { speed: 6, color: 0xff3b5c }); sparks(fx, e.x, e.y, zs(e.z), 10, rng); fx.shake = Math.max(fx.shake, 3); },
    sawBreak(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 10, rng, { speed: 3 }); },
  },
  bake: () => framesToCanvases(bakeModel(flatSawModel(), 32)),
  draw: {
    saw(ctx, e, k, frames) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), [gx, gy] = k.view(e.x, e.y, (e.z - 4) * k.Z_SCALE);
      drawDisc(ctx, gx, gy + 1, 6, 7, 0x05030a);
      k.blit(ctx, frames[Math.floor(k.t * 40) % 32], x, y);
    },
  },
};
