import { applyDamage } from '../damage.js';
import { alive, fwd } from './common.js';

// EMP PULSE (crate only): a pulse at the nearest car ahead that fries its steering and its nitro for a couple of
// seconds. The car keeps rolling straight on whatever throttle its driver gives it, so on a straight it costs
// little and into a corner it means the wall. Its weapons still fire: the pulse kills the electrics that steer and
// boost, not the triggers, and a driver who cannot steer can at least shoot back.
// Electrical cars feel it more: the Widowmaker's legs conduct (arcWeak stretches the stun), and a hover car's
// fans die, so it sags onto its skirt and drags (hoverDrag of its top speed) while stunned. Anti-gravity is not
// electric fans: Null Halo keeps floating (an EMP that dropped a car into a pit would decide a race by itself).
// After a stun wears off the car is immune for a moment, so two pulses cannot chain into one long lock.
const N = { range: 8, coneDeg: 35, stun: 2, dmg: 5, hoverDrag: 0.65, immune: 1.5 };

// The car's stun, as plain JSON on car.status.empPulse: { left } seconds without steering or nitro, then { immune }.
const stunned = car => car.status?.empPulse?.left > 0;

export default {
  key: 'empPulse', name: 'EMP PULSE', slot: 'forward', from: 'crate', crate: 0.5, bonusShots: 2,
  numbers: N,
  ai: { use: 'ahead', range: 7, cone: 0.5 },
  events: ['empPulse', 'empHit'],
  launch(race, car) {
    const cone = Math.cos((N.coneDeg * Math.PI) / 180), [dx, dy] = fwd(car);
    let target = null, best = N.range;
    for (const c of race.cars) {
      if (c === car || !alive(c) || Math.abs(c.z - car.z) >= 20) continue;
      const rx = c.x - car.x, ry = c.y - car.y, d = Math.hypot(rx, ry);
      if (d < 1e-6 || d > best || (rx * dx + ry * dy) / d < cone) continue;
      best = d; target = c;
    }
    const to = target ? [target.x, target.y, target.z] : [car.x + dx * 3, car.y + dy * 3, car.z];
    race.events.push({ type: 'empPulse', car, target, x: car.x, y: car.y, z: car.z, to });
    if (!target) return;
    const s = target.status.empPulse;
    const shrugged = !!s && !(s.left > 0) && s.immune > 0;
    const time = N.stun * (target.stats.arcWeak ?? 1);
    if (!shrugged) target.status.empPulse = { left: Math.max(time, s?.left ?? 0), immune: 0 };
    race.events.push({ type: 'empHit', car, target, x: target.x, y: target.y, z: target.z, time: shrugged ? 0 : time, shrugged });
    if (!shrugged) applyDamage(race, target, N.dmg * (target.stats.arcWeak ?? 1), car, 'empPulse');
  },
  // the stunned driver's wheel and nitro button do nothing; a boost already burning dies with the electrics
  // (here, before the nitro and speed are worked out, so not even one step of it gets through)
  controls(race, car, input) {
    if (!stunned(car)) return input;
    car.boostTimer = 0;
    return { ...input, steer: 0, nitro: false };
  },
  // the stun runs down (and is gone the moment the car is wrecked or falls); a hover car drags while it lasts
  before(race, inputs, dt) {
    for (const car of race.cars) {
      const s = car.status?.empPulse;
      if (!s) continue;
      if (car.wrecked || car.fallen || car.flying) { delete car.status.empPulse; continue; }
      if (s.left > 0) {
        if (car.stats.hover) car.speedMul *= N.hoverDrag;
        if ((s.left -= dt) <= 0) { s.left = 0; s.immune = N.immune; }
      } else if ((s.immune -= dt) <= 0) delete car.status.empPulse;
    }
  },
};
