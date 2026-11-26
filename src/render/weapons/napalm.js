import { drawDisc } from '../fx/drawFx.js';

// NAPALM SLICK's look: each burning patch is a glow on the road with flame licks rising off it, fading out.
export default {
  key: 'napalm', short: 'NAPALM', info: 'DROPPED: A TRAIL OF FIRE BEHIND YOU',
  icon: { pal: { a: '#fff3a0', b: '#ffb21e', c: '#ff3d00', d: '#8a1e0c' }, rows: [
    '....c....', '...cc....', '...cbc.c.', '..cbbcc..', '.cbbabcc.', '.cbaaabc.', 'ccbaaabcc', 'dcbbbbbcd', '.ddddddd.'] },
  sounds: { fire: 'napalm_drop', hit: 'napalm_burn' },
  draw: {
    fire(ctx, e, k) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), fade = Math.max(0.3, 1 - e.age / 5), t = k.t;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y, 14 * fade, 6, 0x802a08); ctx.restore();
      for (let i = 0; i < 8 * fade; i++) {
        const a = i * 2.4 + t * 3, r = (i % 4) * 3, fy = y - ((t * 30 + i * 9) % 14);
        drawDisc(ctx, x + Math.cos(a) * r * 1.6, fy + Math.sin(a) * r * 0.5, 2.5 - ((t * 30 + i * 9) % 14) / 8, 16, [0xff3d00, 0xffb21e, 0xfff3a0][i % 3]);
      }
    },
  },
};
