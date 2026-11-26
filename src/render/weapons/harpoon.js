import { sparks, carZ } from '../fx/kit.js';
import { pixelLine } from '../fx/drawFx.js';

// HARPOON's look: the steel head on its rope back to the shooter, and the rope snapping taut on a hit.
export default {
  key: 'harpoon', short: 'HARPOON', info: 'HOOKS THE CAR AHEAD, REELS YOU IN, SPINS THEM',
  icon: { pal: { a: '#e8e8e8', b: '#9aa0ad', c: '#c9b48a' }, rows: [
    '......aa.', '.....aaa.', '....baaa.', '...bbaa..', '..cbb.a..', '.cc......', 'cc.......', 'c........', '.........'] },
  sounds: { fire: 'harpoon_fire', hit: null, events: { harpoon: 'harpoon_hit' } },
  fx: {
    harpoon(fx, e, rng) {
      fx.bolts.push({ rope: true, a: e.car, b: e.target, age: 0, life: 0.3 });
      sparks(fx, e.target.x, e.target.y, carZ(e.target), 10, rng);
    },
  },
  draw: {
    harpoon(ctx, e, k) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), [ox, oy] = k.view(e.owner.x, e.owner.y, (e.owner.z + 5) * k.Z_SCALE);
      pixelLine(ctx, ox, oy + 1, x, y + 1, '#5a4a30'); pixelLine(ctx, ox, oy, x, y, '#d8c49a');
      ctx.fillStyle = '#e8e8f0'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      ctx.fillStyle = '#6a7080'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    },
  },
};
