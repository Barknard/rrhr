import { add, sparks, smoke, zs, carZ, R } from '../fx/kit.js';
import { drawDisc, pixelLine } from '../fx/drawFx.js';

// RAILGUN's look: one dead-straight beam from the nose to where it stopped: a white-hot core in a cyan sheath with
// a wide blue glow, flaring at both ends, thinning out over a third of a second. Ionised specks hang along its
// line a moment longer. Each car it went through throws a burst of blue-white sparks; the wall it hit spits sparks
// and smoke.
const fade = e => Math.max(0, 1 - (e.age ?? 0) / 0.3);

export default {
  key: 'railgun', short: 'RAILGUN', info: 'AN INSTANT BEAM THROUGH EVERY CAR IN LINE',
  banner: 'BONUS: RAILGUN x2 - LINE THEM UP!',
  icon: { pal: { a: '#ffffff', b: '#29e3ff', c: '#1f6fb0', d: '#9aa0ad', e: '#5b5f69' }, rows: [
    '.........', '........b', '......bab', '.ddddbab.', 'eeeecab..', 'ee.dbb...', 'e........', '.........', '.........'] },
  sounds: {
    fire: 'arc_fire', hit: null, // the rail event says it, once for the shot
    events: { rail: e => (e.targets?.length ? 'ball_hit' : e.stop === 'wall' ? 'saw_bounce' : null) },
    extra: ['ball_hit', 'saw_bounce'],
  },
  fx: {
    rail(fx, e, rng) {
      const [x0, y0, z] = e.from, [x1, y1] = e.to, len = Math.hypot(x1 - x0, y1 - y0), zp = zs(z);
      for (let d = 0; d <= len; d += 0.35) { // the ionised line that hangs on after the beam
        const u = len ? d / len : 0;
        add(fx, { kind: 'flame', blue: true, x: x0 + (x1 - x0) * u + R(rng, -0.05, 0.05), y: y0 + (y1 - y0) * u + R(rng, -0.05, 0.05), z: zp, floor: 0, vx: 0, vy: 0, vz: R(rng, 2, 8), life: R(rng, 0.35, 0.6), r: R(rng, 1, 2) });
      }
      for (let k = 0; k < 8; k++) add(fx, { kind: 'flame', blue: true, x: x0, y: y0, z: zp, floor: 0, vx: R(rng, -2, 2), vy: R(rng, -2, 2), vz: R(rng, 0, 15), life: 0.15, r: R(rng, 2, 4) });
      for (const t of e.targets ?? []) {
        sparks(fx, t.x, t.y, carZ(t), 18, rng, { blue: true, speed: 7, up: 60 });
        sparks(fx, t.x, t.y, carZ(t), 8, rng, { speed: 4, color: 0xffffff });
      }
      if (e.stop === 'wall' || e.stop === 'rise') {
        sparks(fx, x1, y1, zp, 14, rng, { speed: 5, up: 50 });
        smoke(fx, x1, y1, zp - 4, 3, rng, { r0: 2, r1: 7, life: 0.9, color: 0x6a6070, lit: 0x8a8090, spread: 0.1, rise: 6 });
      }
      fx.flash = Math.max(fx.flash, 0.04);
      fx.shake = Math.max(fx.shake, 3);
    },
  },
  draw: {
    railBeam(ctx, e, k) {
      const a = fade(e);
      if (a <= 0) return;
      const z = e.z * k.Z_SCALE, [ax, ay] = k.view(e.x0, e.y0, z), [bx, by] = k.view(e.x1, e.y1, z);
      const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 6));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= n; i++) drawDisc(ctx, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, 6, Math.round(10 * a), 0x1a50d0);
      drawDisc(ctx, ax, ay, 7, Math.round(16 * a), 0x29a3ff, 0xe8fbff);
      drawDisc(ctx, bx, by, 8, Math.round(16 * a), 0x29a3ff, 0xe8fbff);
      ctx.restore();
      // the sheath, then the core: 2 px of white while it is fresh, thinning to 1 px of pale cyan as it fades
      if (a > 0.2) { pixelLine(ctx, ax, ay - 2, bx, by - 2, '#29e3ff'); pixelLine(ctx, ax, ay + 2, bx, by + 2, '#29e3ff'); }
      if (a > 0.85) { pixelLine(ctx, ax - 1, ay - 1, bx - 1, by - 1, '#bff6ff', 3); }
      pixelLine(ctx, ax, ay - (a > 0.5 ? 1 : 0), bx, by - (a > 0.5 ? 1 : 0), a > 0.5 ? '#ffffff' : '#bff6ff', a > 0.5 ? 2 : 1);
    },
  },
  banners: {
    rail: (e, player) => {
      if (e.targets?.includes(player)) return 'RAILED!';
      if (e.car === player && e.targets?.length > 1) return `SKEWERED ${e.targets.length}!`;
      return null;
    },
  },
};
