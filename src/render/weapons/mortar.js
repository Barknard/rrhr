import { add, sparks, smoke, zs, R } from '../fx/kit.js';
import { drawDisc, pixelLine } from '../fx/drawFx.js';
import { shellAt } from '../../combat/weapons/mortar.js';
import { BALANCE } from '../../combat/balance.js';
import { TILE_W, TILE_H } from '../../core/iso.js';

// MORTAR's look: a fat black shell with a red band, seen rising and falling on its arc with a smoke trail, its
// shadow on the road shrinking as it climbs and growing as it comes down. Where it will land, the road shows a red
// target for the whole flight: a ring as wide as the blast, crosshairs, and an inner ring closing in as the shell
// drops, blinking faster at the end. The landing is the shared explosion plus a wide shock ring and a ring of fire
// thrown out to the blast's edge.
const TILE_X = TILE_W / 2, TILE_Y = TILE_H / 2; // screen px per tile along the grid axes (a ground circle is this ellipse)

// A dashed ellipse on the ground around (x, y): r in tiles, spin turns the dashes, w the dash's thickness.
function groundRing(ctx, x, y, r, color, spin, dash = 4, w = 1) {
  const rx = r * TILE_X * Math.SQRT2, ry = r * TILE_Y * Math.SQRT2, n = Math.max(24, Math.round(rx * 1.2));
  ctx.fillStyle = color;
  for (let q = 0; q < n; q++) {
    if (dash && Math.floor(q / dash) % 2) continue;
    const a = (q / n) * 2 * Math.PI + spin;
    ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 2, w);
  }
}

export default {
  key: 'mortar', short: 'MORTAR', info: 'LOBS A SHELL ONTO THE LEADER: THEY SEE IT COMING',
  banner: 'BONUS: MORTAR x1 - HIT THE LEADER!',
  icon: { pal: { a: '#e8e8f0', b: '#ff3b5c', c: '#7a7e8a', d: '#9aa0ad', e: '#ffe14a', f: '#4a4e58' }, rows: [
    '.....aa..', '....abba.', '....cccc.', '.....cc..', '...e.....', '..dd.....', '.ddf.....', 'ffff.....', 'ffffff...'] },
  sounds: {
    fire: 'harpoon_fire', hit: null, // the landing is the shared explosion's bang, with the big one under it
    events: { mortarLaunch: 'mine_arm', mortarBlast: 'boom_big' },
  },
  fx: {
    mortarLaunch(fx, e, rng) {
      const [x, y, z] = e.from, zp = zs(z) + 10;
      for (let k = 0; k < 8; k++) add(fx, { kind: 'flame', x, y, z: zp, floor: 0, vx: R(rng, -0.6, 0.6), vy: R(rng, -0.6, 0.6), vz: R(rng, 30, 70), life: R(rng, 0.1, 0.22), r: R(rng, 2, 4) });
      smoke(fx, x, y, zp, 7, rng, { r0: 3, r1: 10, life: 1.4, color: 0x6a6070, lit: 0x8a8090, spread: 0.2, rise: 22 });
      fx.shake = Math.max(fx.shake, 3);
    },
    mortarBlast(fx, e, rng) {
      const z = zs(e.z), r = BALANCE.mortar.blast;
      fx.rings.push({ x: e.x, y: e.y, z, age: 0, life: 0.5, size: 1.5 });
      fx.rings.push({ x: e.x, y: e.y, z, age: 0, life: 0.7, size: 0.9, color: 0xff6a1a });
      for (let k = 0; k < 18; k++) { // fire thrown out to the edge of the blast
        const a = (k / 18) * 2 * Math.PI + R(rng, -0.15, 0.15), d = R(rng, 0.5, 1) * r, life = R(rng, 0.45, 0.8);
        add(fx, { kind: 'fire', x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, z: z + R(rng, 2, 8), floor: z, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, vz: R(rng, 6, 24), life, max: life, r0: R(rng, 3, 5), r1: R(rng, 7, 11) });
      }
      sparks(fx, e.x, e.y, z, 24, rng, { speed: 11, up: 80 });
      smoke(fx, e.x, e.y, z, 10, rng, { delay: 0.3, r0: 6, r1: 18, life: 3, spread: r * 0.6 });
      fx.shake = Math.max(fx.shake, 10);
      fx.flash = Math.max(fx.flash, 0.1);
    },
  },
  // its smoke trail, puffed where the shell was a moment ago, so the trail follows the arc and never hides the shell
  emit: {
    mortar(fx, e, dt, rng) {
      const u = Math.min(1, e.t / e.T);
      if (u < 0.04) return;
      const [x, y, z] = shellAt(e, u - 0.04);
      smoke(fx, x, y, zs(z), 1, rng, { r0: 2, r1: 5, life: 0.8, color: 0x8a8490, lit: 0xd0cad4, spread: 0.02, rise: 2 });
    },
  },
  draw: {
    mortar(ctx, e, k) {
      const u = Math.min(1, e.t / e.T), left = Math.max(0, e.T - e.t), r = BALANCE.mortar.blast;
      // the target on the road
      const [mx, my] = k.view(e.x, e.y, e.z * k.Z_SCALE), blink = Math.floor(k.t * (left < 0.6 ? 14 : 5)) % 2;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawDisc(ctx, mx, my, 10 + u * 8, 3 + Math.round(u * 5), 0x801010);
      ctx.restore();
      groundRing(ctx, mx, my + 1, r, '#5a0c18', k.t * 1.5, 5, 2); // the blast's edge: bold red dashes turning, with a dark under-edge
      groundRing(ctx, mx, my, r, blink ? '#ff3b5c' : '#ff8a9a', k.t * 1.5, 5, 2);
      groundRing(ctx, mx, my, Math.max(0.15, r * (1 - u)), '#ffe14a', 0, 0); // closing in as the shell comes down
      const cx = r * TILE_X * Math.SQRT2 * 0.35, cy = r * TILE_Y * Math.SQRT2 * 0.35;
      pixelLine(ctx, mx - cx, my, mx - 3, my, '#ff3b5c'); pixelLine(ctx, mx + 3, my, mx + cx, my, '#ff3b5c');
      pixelLine(ctx, mx, my - cy, mx, my - 2, '#ff3b5c'); pixelLine(ctx, mx, my + 2, mx, my + cy, '#ff3b5c');
      if (blink) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 2); }
      // the shell and its shadow (the ground under it taken as the straight line from the barrel to the target)
      const [sx, sy, sz] = shellAt(e, u), groundZ = e.z0 - 8 + (e.z - e.z0 + 8) * u, high = Math.min(1, (sz - groundZ) / BALANCE.mortar.apex);
      const [hx, hy] = k.view(sx, sy, groundZ * k.Z_SCALE), [x, y] = k.view(sx, sy, sz * k.Z_SCALE);
      drawDisc(ctx, hx, hy + 1, 6 - high * 3, Math.round(12 - high * 6), 0x05030a);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y, 9, 4, 0x803010); ctx.restore(); // a warm halo so it shows over lava and road
      drawDisc(ctx, x, y + 1, 6, 16, 0x0c0910); // the outline
      drawDisc(ctx, x, y, 5, 16, 0x3a3846, 0xa8a6b8);
      ctx.fillStyle = '#ff3b5c'; ctx.fillRect(Math.round(x) - 5, Math.round(y), 11, 2); // the red band
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 3, 2, 1);
      if (Math.floor(k.t * 10) % 2) { ctx.fillStyle = '#ffe14a'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 6, 2, 2); } // the fuse light
    },
  },
  banners: {
    mortarLaunch: (e, player) => (e.target && e.target === player ? 'INCOMING MORTAR! MOVE!' : null),
    mortarBlast: (e, player) => (e.target === player && !e.targets?.includes(player) ? 'DODGED THE MORTAR!' : null),
  },
};
