import { sparks, rejitter, carZ, zs } from '../fx/kit.js';
import { drawDisc, pixelLine } from '../fx/drawFx.js';

// EMP PULSE's look: a cyan shock wave off the shooter and a forked bolt into the car it fries; on that car a
// burst of blue-white sparks, then, for as long as the stun lasts, blue crackles jumping over its body and a cold
// glow under it, plain to everyone on the track. The stunned player gets a banner that says why nothing answers.
const ARC = new Float64Array(10); // one arc's points, reused every frame
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export default {
  key: 'empPulse', short: 'EMP', info: 'FRIES THE STEERING AND NITRO OF THE CAR AHEAD',
  banner: 'BONUS: EMP PULSE x2 - FRY SOME WIRES!',
  icon: { pal: { a: '#ffffff', b: '#29e3ff', c: '#1f6fb0' }, rows: [
    '..ccccc..', '.c..b..c.', 'c..bb...c', 'c.bbbbb.c', 'c...bb..c', 'c...b...c', '.c.b...c.', '..ccccc..', '.........'] },
  sounds: {
    fire: 'arc_fizzle', hit: null, // the empHit crackle says it
    events: { empHit: e => (e.shrugged ? null : 'arc_zap') },
    extra: ['arc_zap'],
  },
  fx: {
    empPulse(fx, e, rng) {
      const z = zs(e.z);
      fx.rings.push({ x: e.x, y: e.y, z, age: 0, life: 0.35, size: 0.55, color: 0x29e3ff });
      fx.rings.push({ x: e.x, y: e.y, z, age: 0, life: 0.5, size: 0.3, color: 0xbff6ff });
      const bolt = { points: [[e.x, e.y, (e.z ?? 0) + 6], [e.to[0], e.to[1], e.to[2] + 6]], age: 0, life: e.target ? 0.3 : 0.15 };
      rejitter(bolt, rng);
      fx.bolts.push(bolt);
      if (!e.target) sparks(fx, e.to[0], e.to[1], zs(e.to[2]), 8, rng, { blue: true, speed: 3 });
    },
    empHit(fx, e, rng) {
      const t = e.target;
      if (e.shrugged) { sparks(fx, t.x, t.y, carZ(t), 6, rng, { speed: 3, color: 0xffffff }); return; }
      sparks(fx, t.x, t.y, carZ(t), 22, rng, { blue: true, speed: 6, up: 70 });
      fx.rings.push({ x: t.x, y: t.y, z: carZ(t), age: 0, life: 0.4, size: 0.4, color: 0xbff6ff });
      fx.shake = Math.max(fx.shake, 2);
    },
  },
  // the stunned car crackles: four forked arcs jumping off its body (new ones fifteen times a second), a cold blue
  // glow under it, and bright pin-points where the arcs start
  car(ctx, car, k) {
    if (!(car.status?.empPulse?.left > 0) || car.wrecked) return;
    const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), f = Math.floor(k.t * 15);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    drawDisc(ctx, x, y - 6, 18, 4 + (f % 2) * 3, 0x2050ff);
    drawDisc(ctx, x, y - 8, 9, 5, 0x40a0ff);
    ctx.restore();
    for (let b = 0; b < 4; b++) {
      if (hash(car.id + b, f) < 0.15) continue; // a gap now and then, so it flickers
      const ang = hash(b * 5 + 1, f) * 2 * Math.PI, out = 9;
      ARC[0] = x + (hash(f, car.id * 3 + b) - 0.5) * 24; ARC[1] = y - 2 - hash(car.id, f + b * 7) * 18;
      for (let s = 0; s < 4; s++) {
        const wob = (hash(f + s, b) - 0.5) * 1.6;
        ARC[2 * s + 2] = ARC[2 * s] + Math.cos(ang + wob) * out; ARC[2 * s + 3] = ARC[2 * s + 1] + Math.sin(ang + wob) * out * 0.7;
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let s = 0; s < 4; s++) pixelLine(ctx, ARC[2 * s] - 1, ARC[2 * s + 1] - 1, ARC[2 * s + 2] - 1, ARC[2 * s + 3] - 1, '#1a50d0', 3);
      ctx.restore();
      for (let s = 0; s < 4; s++) pixelLine(ctx, ARC[2 * s], ARC[2 * s + 1], ARC[2 * s + 2], ARC[2 * s + 3], s < 3 ? '#ffffff' : '#9ae8ff');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(ARC[0]) - 1, Math.round(ARC[1]) - 1, 3, 3);
    }
    if (f % 4 !== 3) { // a lightning-bolt mark over the car, where the bomb's fuse shows: this one is fried
      const [bx, by] = k.view(car.x, car.y, car.z * k.Z_SCALE + 44), X = Math.round(bx), Y = Math.round(by);
      ctx.fillStyle = '#16141c'; ctx.fillRect(X - 3, Y - 6, 7, 12);
      ctx.fillStyle = f % 2 ? '#ffffff' : '#9ae8ff';
      ctx.fillRect(X, Y - 5, 2, 1); ctx.fillRect(X - 1, Y - 4, 2, 2); ctx.fillRect(X - 2, Y - 2, 4, 1);
      ctx.fillRect(X, Y - 1, 2, 2); ctx.fillRect(X - 1, Y + 1, 2, 2); ctx.fillRect(X - 2, Y + 3, 2, 1);
    }
  },
  banners: {
    empHit: (e, player) => {
      if (e.target === player) return e.shrugged ? 'EMP SHRUGGED OFF!' : 'EMP! NO STEERING, NO NITRO!';
      if (e.car === player && !e.shrugged) return `${e.target.name} IS FRIED!`;
      return null;
    },
  },
};
