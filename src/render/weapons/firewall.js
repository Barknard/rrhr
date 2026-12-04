import { sparks, carZ, zs } from '../fx/kit.js';
import { pixelLine } from '../fx/drawFx.js';
import { BALANCE } from '../../combat/balance.js';
import { hash } from '../../core/iso.js';

// FIREWALL's look: a see-through curtain of green light standing across half the road, filled with columns of tiny 0
// and 1 glyphs scrolling up it as on a terminal, a hard cyan line along its top and a glow where it meets the road.
// It rises out of the asphalt when thrown and flickers out at the end. A car it stops throws green sparks and the
// firewall flashes where it was hit.
const F = () => BALANCE.firewall;
const H = 24; // px: how tall it stands

// One 3x4 glyph at (x, y): a 1 (a bar) or a 0 (a box).
function glyph(ctx, x, y, one) {
  if (one) { ctx.fillRect(x + 1, y, 1, 4); return; }
  ctx.fillRect(x, y, 3, 1); ctx.fillRect(x, y + 3, 3, 1); ctx.fillRect(x, y + 1, 1, 2); ctx.fillRect(x + 2, y + 1, 1, 2);
}

export default {
  key: 'firewall', short: 'FIREWALL', info: 'DROPPED: A WALL OF CODE ACROSS HALF THE ROAD',
  icon: { pal: { a: '#e8fff4', b: '#3aff9a', c: '#0f6a4a', d: '#29e3ff' }, rows: [
    'ddddddddd', 'cbcacbcbc', 'cacbcacbc', 'cbcbcacac', 'cacbcbcbc', 'cbcacbcac', 'cacbcacbc', 'ccccccccc', 'bbbbbbbbb'] },
  // no firewall files yet: an electric fizz as it goes up, a hard crunch for a car that runs into it
  sounds: { fire: 'arc_fizzle', hit: null, events: { firewallHit: 'ram_hit' } },
  fx: {
    firewallUp(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 8, rng, { speed: 2.5, up: 40, color: 0x3aff9a }); },
    firewallHit(fx, e, rng) {
      const t = e.target, z = carZ(t);
      sparks(fx, t.x, t.y, z, 16, rng, { speed: 4, up: 50, color: 0x3aff9a });
      sparks(fx, t.x, t.y, z, 6, rng, { speed: 3, up: 40, color: 0xe8fff4 });
      fx.shake = Math.max(fx.shake, 2);
    },
    firewallDown(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 6, rng, { speed: 1.5, up: 20, color: 0x29e3ff }); },
  },
  draw: {
    firewall(ctx, e, k) {
      const n = F(), age = e.age ?? 0, left = n.life - age;
      if (left < 0.6 && Math.floor(k.t * 20) % 3 === 0) return; // flickering out
      const rise = Math.min(1, 0.2 + age / Math.max(0.05, n.arm)), h = Math.round(H * rise), z = e.z * k.Z_SCALE;
      const [ax, ay] = k.view(e.x0 ?? e.x, e.y0 ?? e.y, z), [bx, by] = k.view(e.x1 ?? e.x, e.y1 ?? e.y, z);
      const len = Math.hypot(bx - ax, by - ay), count = Math.max(3, Math.round(len / 4)), scroll = Math.floor(k.t * 10);
      pixelLine(ctx, ax, ay + 1, bx, by + 1, '#0f6a4a', 3); // the glow where it meets the road
      for (let i = 0; i <= count; i++) {
        const f = i / count, X = Math.round(ax + (bx - ax) * f) - 2, Y = Math.round(ay + (by - ay) * f);
        ctx.fillStyle = 'rgba(40,255,160,0.22)'; ctx.fillRect(X, Y - h, 4, h); // the curtain, see-through
        for (let row = 0; row + 5 <= h; row += 5) { // the glyphs, scrolling up the column
          const v = hash(i, row / 5 + scroll, 17);
          if (v < 0.25) continue;
          ctx.fillStyle = v > 0.9 ? '#e8fff4' : '#3aff9a';
          glyph(ctx, X, Y - row - 5, v > 0.6);
        }
        ctx.fillStyle = '#29e3ff'; ctx.fillRect(X, Y - h - 1, 4, 1); // the top edge
      }
    },
  },
  banners: {
    firewallHit: (e, player) => (e.target === player ? 'FIREWALL! ACCESS DENIED!' : e.car === player ? `${e.target.name} BLOCKED!` : null),
  },
};
