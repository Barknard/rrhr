import { add, sparks, carZ, R } from '../fx/kit.js';
import { drawDisc } from '../fx/drawFx.js';

// SHIELD BUBBLE's look: a glassy cyan bubble around the car, seen by everyone: a faint glowing fill, a dithered rim
// that is bright on top and fades round the back, a white highlight sliding over it, and a slow wobble. In its last
// seconds it flickers. It goes up with a ring; it pops into a burst of glassy shards, a ring and a flash; it fades
// with a fizzle.
const RIM = ['#ffffff', '#bff6ff', '#5fd8ff', '#29a3ff'];

export default {
  key: 'shieldBubble', short: 'SHIELD', info: 'A BUBBLE THAT BLOCKS THE NEXT HIT',
  banner: 'SHIELD UP! BLOCKS THE NEXT HIT',
  icon: { pal: { a: '#ffffff', b: '#9ff4ff', c: '#29c8ff', d: '#1f6fb0' }, rows: [
    '..ccccc..', '.cbaa..c.', 'cba.....c', 'cb......c', 'c.......c', 'c.......c', 'c......dc', '.c....dc.', '..ccccc..'] },
  // no shield files yet: the respawn shimmer as it goes up, an electric crackle as it pops, a fizzle as it fades
  sounds: { fire: null, hit: null, events: { shieldUp: 'respawn', shieldPop: 'arc_zap', shieldFade: 'arc_fizzle' } },
  fx: {
    shieldUp(fx, e, rng) {
      fx.rings.push({ x: e.car.x, y: e.car.y, z: carZ(e.car), age: 0, life: 0.45, size: 0.4, color: 0x9ff4ff });
      sparks(fx, e.car.x, e.car.y, carZ(e.car), 10, rng, { blue: true, speed: 2, up: 40 });
    },
    shieldPop(fx, e, rng) {
      const c = e.car, z = carZ(c) + 10;
      for (let k = 0; k < 36; k++) { // shards thrown off the rim
        const a = R(rng, 0, 6.283), sp = R(rng, 3, 8);
        add(fx, { kind: 'spark', x: c.x + Math.cos(a) * 0.5, y: c.y + Math.sin(a) * 0.5, z: z + R(rng, -6, 8), floor: carZ(c), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 10, 50), life: R(rng, 0.3, 0.6), max: 0.6, color: k % 3 ? 0x9ff4ff : 0xffffff });
      }
      for (let k = 0; k < 12; k++) { // the bubble's energy bursting outward where it was
        const a = (k / 12) * 6.283;
        add(fx, { kind: 'flame', blue: true, x: c.x + Math.cos(a) * 0.45, y: c.y + Math.sin(a) * 0.45, z, floor: 0, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, vz: R(rng, -5, 10), life: R(rng, 0.2, 0.3), r: R(rng, 3, 5) });
      }
      fx.rings.push({ x: c.x, y: c.y, z: carZ(c), age: 0, life: 0.45, size: 0.6, color: 0xbff6ff });
      fx.rings.push({ x: c.x, y: c.y, z: carZ(c) + 10, age: 0, life: 0.3, size: 0.35, color: 0xffffff });
      fx.flash = Math.max(fx.flash, 0.04);
      fx.shake = Math.max(fx.shake, 3);
    },
    shieldFade(fx, e, rng) { sparks(fx, e.car.x, e.car.y, carZ(e.car) + 6, 8, rng, { blue: true, speed: 1.5, up: 20 }); },
  },
  car(ctx, car, k) {
    const s = car.status?.shieldBubble;
    if (!s || car.wrecked || car.fallen) return;
    const t = k.t;
    if (s.left < 3 && Math.floor(t * (s.left < 1.2 ? 16 : 8)) % 2) return; // running out: it flickers
    const len = car.stats?.size?.[0] ?? 1.3, wob = Math.sin(t * 5) * 0.06;
    const rx = (14 + len * 10) * (1 + wob), ry = (12 + len * 6) * (1 - wob);
    const [x, y0] = k.view(car.x, car.y, car.z * k.Z_SCALE), y = y0 - 9;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    drawDisc(ctx, x, y, rx * 0.95, 3, 0x2080b0); // the glassy fill
    drawDisc(ctx, x - rx * 0.3, y - ry * 0.35, rx * 0.35, 3, 0x60c0e0); // brighter where the light comes through
    ctx.restore();
    for (let q = 0; q < 96; q++) {
      const a = (q / 96) * 6.283, top = -Math.sin(a); // 1 at the top, -1 at the bottom
      const band = top > 0.6 ? 0 : top > 0.1 ? 1 : top > -0.5 ? 2 : 3;
      const px = Math.round(x + Math.cos(a) * rx), py = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = RIM[band];
      ctx.fillRect(px, py, 2, band < 2 ? 2 : 1); // the rim, thicker on the lit top
      if (q % 3 === 0) { ctx.fillStyle = RIM[Math.min(3, band + 1)]; ctx.fillRect(Math.round(x + Math.cos(a) * rx * 0.9), Math.round(y + Math.sin(a) * ry * 0.9), 1, 1); } // the glass's inner edge
    }
    const ha = -2.2 + Math.sin(t * 1.7) * 0.5; // the highlight sliding over the top-left
    ctx.fillStyle = '#ffffff';
    for (let q = 0; q < 6; q++) { const a = ha + q * 0.09; ctx.fillRect(Math.round(x + Math.cos(a) * rx * 0.78), Math.round(y + Math.sin(a) * ry * 0.78), 1, 1); }
  },
  banners: {
    shieldPop: (e, player) => (e.car === player ? 'SHIELD POPPED!' : e.attacker === player ? 'BLOCKED BY A SHIELD!' : null),
    shieldFade: (e, player) => (e.car === player ? 'SHIELD GONE' : null),
  },
};
