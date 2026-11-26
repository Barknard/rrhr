import { applyDamage } from '../damage.js';
import { alive, fwd, knockOf, gapTo, HIT_HEIGHT } from './common.js';

// RAILGUN (crate only): an instant straight line from the nose that goes through every car on it, out to a long
// range: a hard hit on each and a small shove along the line. The beam is a line on the road: it stops at the
// wall, and where the road climbs above it (a ramp ahead rising over the barrel). It is fired level, so a car on a
// deck above or a road below is not on it. The bright line lingers a few frames (a railBeam the look draws).
const N = { range: 14, step: 0.2, r: 0.25, dmg: 20, knock: 1.2, rise: 8, linger: 0.3 };

function stepBeam(race, e, dt) {
  e.age += dt;
  if (e.age > N.linger) e.dead = true;
}

// Walk the line out from the nose until the wall, a rise in the road, or the range: where the beam ends and why.
function trace(track, x0, y0, z0, dx, dy) {
  let d = 0, stop = 'range';
  while (d + N.step <= N.range) {
    const x = x0 + dx * (d + N.step), y = y0 + dy * (d + N.step), p = track.project(x, y);
    if (p.dist > track.halfWidth) { stop = 'wall'; break; }
    if (!track.inPit(p.seg, p.t) && p.h > z0 + N.rise) { stop = 'rise'; break; }
    d += N.step;
  }
  return { d, stop };
}

export default {
  key: 'railgun', name: 'RAILGUN', slot: 'forward', from: 'crate', crate: 0.4, bonusShots: 2,
  numbers: N,
  ai: { use: 'ahead', range: 12, cone: 0.06 },
  events: ['rail'],
  launch(race, car) {
    const [dx, dy] = fwd(car), x0 = car.x + dx * 0.5, y0 = car.y + dy * 0.5, z = car.z + 5;
    const { d, stop } = trace(race.track, x0, y0, car.z, dx, dy);
    const x1 = x0 + dx * d, y1 = y0 + dy * d, targets = [];
    for (const c of race.cars) { // every car whose body the line crosses, nearest first
      if (c === car || !alive(c) || Math.abs(c.z - car.z) >= HIT_HEIGHT) continue;
      const along = (c.x - x0) * dx + (c.y - y0) * dy;
      if (along < 0 || along > d + 0.6) continue;
      const u = Math.min(along, d);
      if (gapTo(c, x0 + dx * u, y0 + dy * u) < N.r) targets.push({ c, along });
    }
    targets.sort((a, b) => a.along - b.along);
    const hit = targets.map(t => t.c);
    for (const c of hit) {
      c.vx += dx * N.knock * knockOf(c); c.vy += dy * N.knock * knockOf(c);
      applyDamage(race, c, N.dmg, car, 'railgun');
    }
    // the drawn beam: kept at its far end in the depth sort, so it lies over the cars it went through
    const far = dx + dy >= 0;
    race.entities.push({ type: 'railBeam', owner: car, x: far ? x1 : x0, y: far ? y1 : y0, z, age: 0, x0, y0, x1, y1 });
    race.events.push({ type: 'rail', car, from: [x0, y0, z], to: [x1, y1, z], targets: hit, stop });
  },
  entities: { railBeam: { step: stepBeam, sync: ['x0', 'y0', 'x1', 'y1'] } },
};
