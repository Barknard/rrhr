import { add, sparks, smoke, carZ, zs, R } from '../fx/kit.js';
import { pixelLine } from '../fx/drawFx.js';
import { BALANCE } from '../../combat/balance.js';

// SPIKE STRIP's look: a dark steel bar lying across the road with hazard-striped ends and a row of bright steel
// spikes standing up off it, their tips glinting in turn; every car it catches knocks a few spikes flat. A car on
// shredded tyres sheds black rubber and throws sparks off its bare rims; the blowout is a bang of smoke and rubber.
const S = () => BALANCE.spikeStrip;
const WHEELS = [[-0.42, -0.3], [-0.42, 0.3], [0.42, -0.3], [0.42, 0.3]]; // tiles along and across the car

export default {
  key: 'spikeStrip', short: 'SPIKES', info: 'DROPPED: STEEL SPIKES THAT SHRED TYRES',
  icon: { pal: { a: '#ffffff', b: '#b8bfcc', c: '#3a3a44', d: '#ffe14a' }, rows: [
    '.........', '.........', '..a...a..', '.aba.aba.', 'abbbabbba', 'ccccccccc', 'dcdcdcdcd', 'ccccccccc', '.........'] },
  // no spike files yet: steel clattering down for the drop, the double bang of tyres bursting for a victim
  sounds: { fire: 'saw_break', hit: null, events: { spikeHit: 'exhaust_pop' } },
  fx: {
    spikesDrop(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 6, rng, { speed: 2.5, up: 30 }); },
    spikeHit(fx, e, rng) {
      const t = e.target, z = carZ(t);
      smoke(fx, t.x, t.y, z, 5, rng, { r0: 3, r1: 9, life: 1, color: 0x5a5060, lit: 0x8a8090, spread: 0.3, rise: 8 });
      for (let k = 0; k < 10; k++) add(fx, { kind: 'debris', x: t.x, y: t.y, z: z + 3, floor: z, vx: R(rng, -2.5, 2.5), vy: R(rng, -2.5, 2.5), vz: R(rng, 40, 80), life: R(rng, 0.7, 1.2), max: 1.2, size: rng() < 0.5 ? 2 : 3, color: 0x1a181e });
      sparks(fx, t.x, t.y, z, 10, rng, { speed: 4, up: 45 });
      fx.shake = Math.max(fx.shake, 2);
    },
    spikesSpent(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 6, rng, { speed: 2, up: 20 }); },
  },
  draw: {
    spikeStrip(ctx, e, k) {
      const n = S(), h = n.len / 2, ux = Math.cos(e.a ?? 0) * h, uy = Math.sin(e.a ?? 0) * h, z = e.z * k.Z_SCALE;
      const [ax, ay] = k.view(e.x - ux, e.y - uy, z), [bx, by] = k.view(e.x + ux, e.y + uy, z);
      pixelLine(ctx, ax + 1, ay + 3, bx + 1, by + 3, '#05030a', 2); // its shadow on the road
      pixelLine(ctx, ax, ay, bx, by, '#1e1c24', 3);
      pixelLine(ctx, ax, ay - 1, bx, by - 1, '#7a7e8a');
      const len = Math.hypot(bx - ax, by - ay), count = Math.max(4, Math.round(len / 5)), lost = (n.uses - (e.left ?? n.uses)) * 3;
      for (let i = 0; i <= count; i++) {
        const f = i / count, px = Math.round(ax + (bx - ax) * f), py = Math.round(ay + (by - ay) * f);
        if (i === 0 || i === count) { // hazard-striped end caps
          ctx.fillStyle = '#ffe14a'; ctx.fillRect(px - 2, py - 2, 4, 3);
          ctx.fillStyle = '#16141c'; ctx.fillRect(px - 1, py - 2, 1, 3); ctx.fillRect(px + 1, py - 2, 1, 3);
          continue;
        }
        if ((i * 7) % count < lost) { ctx.fillStyle = '#8a8f9a'; ctx.fillRect(px - 1, py - 1, 3, 1); continue; } // knocked flat
        ctx.fillStyle = '#5a5e6a'; ctx.fillRect(px - 2, py - 2, 5, 1); // a spike: a broad steel base narrowing to a point
        ctx.fillStyle = '#9aa0ad'; ctx.fillRect(px - 1, py - 4, 3, 2);
        ctx.fillStyle = '#d8dde6'; ctx.fillRect(px, py - 6, 1, 2);
        const glint = Math.floor(k.t * 8 + i) % count === 0;
        ctx.fillStyle = glint ? '#ffffff' : '#eef2f8'; ctx.fillRect(px, py - 7, 1, 1);
        if (glint) { ctx.fillRect(px - 1, py - 7, 3, 1); ctx.fillRect(px, py - 8, 1, 3); }
      }
    },
  },
  car(ctx, car, k) {
    const s = car.status?.spikeStrip;
    if (!s || !(s.t > 0) || car.wrecked) return;
    const c = Math.cos(car.heading), sn = Math.sin(car.heading), z = car.z * k.Z_SCALE, t = k.t;
    for (const [ox, oy] of WHEELS) { // at each wheel
      const [x, y] = k.view(car.x + ox * c - oy * sn, car.y + ox * sn + oy * c, z);
      const ph = (t * 11 + ox * 5 + oy * 7) % 1;
      ctx.fillStyle = '#16141c'; // a flapping strip of rubber
      ctx.fillRect(Math.round(x - 2 + Math.sin(t * 30 + oy) * 2), Math.round(y - 1 - ph * 3), 2, 1);
      if (ph < 0.45) { ctx.fillStyle = ph < 0.2 ? '#fff8d0' : '#ffa030'; ctx.fillRect(Math.round(x - ph * 8 * Math.sign(c || 1)), Math.round(y + 1 - ph * 4), 1, 1); } // the rim on the road
    }
  },
  banners: { spikeHit: (e, player) => (e.target === player ? 'TYRES SHREDDED!' : e.car === player ? `${e.target.name} HIT YOUR SPIKES!` : null) },
};
