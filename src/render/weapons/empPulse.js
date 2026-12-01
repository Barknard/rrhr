import { sparks, rejitter, carZ, zs, add, R } from '../fx/kit.js';
import { drawDisc, pixelLine } from '../fx/drawFx.js';
import { TINT } from '../vehicleDraw.js';
import { BALANCE } from '../../combat/balance.js';

// EMP PULSE's look: a cyan shock wave off the shooter and a forked bolt into the car it fries; on that car a
// blue-white flash and a burst of sparks. Then, for as long as the stun lasts, plain to everyone on the track:
//   - the car's own body goes electric blue (a tint, as the hit flash tints it white), flaring blue-white each time
//     an arc lands;
//   - thick forked arcs crawl over its body (new ones fifteen times a second), now and then one earths to the road
//     in a spark, with a cold glow under the car and bright pin-points where the arcs start;
//   - the lightning mark over it drains from the top as the seconds run out.
// As the stun runs out it fades: fewer arcs, and in its last half second the blue and the mark blink fast (as the
// bomb's fuse does), then the car is itself again. The stunned player gets a banner that says why nothing answers.
const ARC = new Float64Array(10); // one arc's points, reused every frame
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const STUN = () => BALANCE.empPulse.stun;
const ENDING = 0.5; // s: the last of the stun, when it blinks
// how much stun is left, 0..1 (a Widowmaker's longer stun starts over 1 and is held there)
const leftOf = car => Math.min(1, (car.status?.empPulse?.left ?? 0) / STUN());
// one frame of the crackle, 15 a second; in the last half second the blue is on only every other one
const crackle = t => Math.floor(t * 15);
const lit = (car, f) => { const g = f + (car.id | 0); return car.status.empPulse.left > ENDING ? g % 6 !== 5 : g % 2 === 0; }; // each car on its own beat
// an arc lands on the body this frame (the body flares blue-white)
const lands = (car, f) => hash(car.id * 7 + 3, f) > 0.72;
// the lightning mark: 12 rows of [x, w] lit pixels, top to bottom
const MARK = [[1, 2], [0, 2], [0, 2], [-1, 2], [-1, 2], [-2, 4], [0, 3], [0, 2], [-1, 2], [-1, 2], [-2, 2], [-2, 1]];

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
      sparks(fx, e.x, e.y, z + 4, 6, rng, { blue: true, speed: 2, up: 30 }); // a spit of sparks off the emitter
      if (!e.target) sparks(fx, e.to[0], e.to[1], zs(e.to[2]), 8, rng, { blue: true, speed: 3 });
    },
    empHit(fx, e, rng) {
      const t = e.target;
      if (e.shrugged) { sparks(fx, t.x, t.y, carZ(t), 6, rng, { speed: 3, color: 0xffffff }); return; }
      const z = carZ(t);
      sparks(fx, t.x, t.y, z, 30, rng, { blue: true, speed: 6, up: 80 });
      // a blue-white flash bursting off the body
      for (let k = 0; k < 7; k++) add(fx, { kind: 'flame', blue: true, x: t.x + R(rng, -0.3, 0.3), y: t.y + R(rng, -0.3, 0.3), z: z + R(rng, 4, 12), floor: z, vx: R(rng, -1.5, 1.5), vy: R(rng, -1.5, 1.5), vz: R(rng, 5, 25), life: R(rng, 0.15, 0.28), r: R(rng, 3, 5.5) });
      fx.rings.push({ x: t.x, y: t.y, z, age: 0, life: 0.4, size: 0.4, color: 0xbff6ff });
      fx.rings.push({ x: t.x, y: t.y, z, age: 0, life: 0.6, size: 0.6, color: 0x29e3ff });
      fx.shake = Math.max(fx.shake, 2);
    },
  },
  // the fried car's body: electric blue, flaring when an arc lands; blinking off and on in the last half second
  tint(car, t) {
    if (!(car.status?.empPulse?.left > 0) || car.wrecked) return 0;
    const f = crackle(t);
    return lit(car, f) ? (lands(car, f) ? TINT.COLD_HOT : TINT.COLD) : 0;
  },
  // the crackle over the fried car: a cold glow under it, two to five forked arcs (fewer as the stun runs out), now
  // and then one earthing to the road in a spark, bright pin-points where they start, the draining mark over it
  car(ctx, car, k) {
    if (!(car.status?.empPulse?.left > 0) || car.wrecked) return;
    const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), f = crackle(k.t), frac = leftOf(car), on = lit(car, f);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (on) drawDisc(ctx, x, y - 6, 20, 3 + (f % 2) * 2, 0x2050ff);
    drawDisc(ctx, x, y - 8, 9, on ? 5 : 3, 0x40a0ff);
    ctx.restore();
    const arcs = on ? 2 + Math.round(3 * frac) : 1;
    for (let b = 0; b < arcs; b++) {
      if (hash(car.id + b, f) < 0.12) continue; // a gap now and then, so it flickers
      const earth = b === 0 && hash(car.id * 5 + 1, f) > 0.6; // this one jumps down to the road
      const ang = earth ? Math.PI / 2 + (hash(b, f + 9) - 0.5) * 0.8 : hash(b * 5 + 1, f) * 2 * Math.PI, out = earth ? 6 : 8;
      ARC[0] = x + (hash(f, car.id * 3 + b) - 0.5) * 22; ARC[1] = y - 4 - hash(car.id, f + b * 7) * 16;
      for (let s = 0; s < 4; s++) {
        const wob = (hash(f + s, b) - 0.5) * 1.6;
        ARC[2 * s + 2] = ARC[2 * s] + Math.cos(ang + wob) * out; ARC[2 * s + 3] = ARC[2 * s + 1] + Math.sin(ang + wob) * out * (earth ? 1 : 0.7);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let s = 0; s < 4; s++) pixelLine(ctx, ARC[2 * s] - 1, ARC[2 * s + 1] - 1, ARC[2 * s + 2] - 1, ARC[2 * s + 3] - 1, '#2a68ff', 3);
      ctx.restore();
      for (let s = 0; s < 4; s++) pixelLine(ctx, ARC[2 * s], ARC[2 * s + 1], ARC[2 * s + 2], ARC[2 * s + 3], s < 3 ? '#ffffff' : '#9ae8ff', s < 2 ? 2 : 1);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(ARC[0]) - 1, Math.round(ARC[1]) - 1, 3, 3);
      if (earth) { // where it meets the road: a spark spitting off it
        const ex = Math.round(ARC[8]), ey = Math.round(ARC[9]);
        ctx.fillStyle = '#e8f4ff'; ctx.fillRect(ex - 1, ey - 1, 3, 3);
        pixelLine(ctx, ex, ey, ex + (hash(f, b + 3) - 0.5) * 10, ey - 3 - hash(f, b + 5) * 5, '#6aa0ff');
        pixelLine(ctx, ex, ey, ex + (hash(f, b + 4) - 0.5) * 10, ey - 2 - hash(f, b + 6) * 4, '#e8f4ff');
      }
    }
    // the lightning mark over the car, where the bomb's fuse shows: this one is fried. Its light drains from the top
    // as the stun runs out (the rows above the line go dark), and it blinks fast in the last half second.
    if (on || f % 4 === 0) {
      const [bx, by] = k.view(car.x, car.y, car.z * k.Z_SCALE + 44), X = Math.round(bx), Y = Math.round(by), full = Math.ceil(MARK.length * frac);
      ctx.fillStyle = '#16141c'; ctx.fillRect(X - 3, Y - 7, 7, 14);
      for (let r = 0; r < MARK.length; r++) {
        ctx.fillStyle = r < MARK.length - full ? '#2a4f8a' : f % 2 ? '#ffffff' : '#9ae8ff';
        ctx.fillRect(X + MARK[r][0], Y - 6 + r, MARK[r][1], 1);
      }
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
