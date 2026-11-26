import { applyDamage } from '../damage.js';
import { alive, knockOf } from './common.js';

// MORTAR (crate only): the pack's answer to whoever is out front. It lobs a shell high over everything onto the
// race leader: it aims where the leader will be when it comes down (along the road at the leader's speed, in its
// lane), and that spot is fixed the moment it is fired, so a marker on the road shows it for the whole flight and
// the leader can dodge by braking, swerving or boosting. Nothing in flight can be hit by it or stop it. It lands
// as a big blast with a wide radius, hardest at the centre.
// Fired by the leader it cannot reach anyone behind (it only ever lands ahead): it comes down a set distance up
// the road from the shooter, a trap for whoever is there. So a mortar never helps the leader defend the lead.
const N = { flight: 1.5, apex: 55, blast: 2.2, dmg: 30, edgeDmg: 12, knock: 2.2, leadAhead: 9, height: 24 };

// The car out front: the furthest along of everyone still racing and on the road, other than the shooter (a
// wrecked leader is skipped until it is back). No import of the race's standings: that would be a cycle.
export function mortarLeader(race, car) {
  let best = null;
  for (const c of race.cars) if (c !== car && !c.finished && alive(c) && (!best || c.dist > best.dist)) best = c;
  return best && best.dist > car.dist ? best : null;
}

// Where the shell comes down: `ahead` tiles of road beyond the car, at its distance from the centreline.
function landing(track, car, ahead) {
  const p = track.project(car.x, car.y), g = track.segs[p.seg];
  const lat = (car.y - p.py) * g.ux - (car.x - p.px) * g.uy, room = track.halfWidth - 0.4;
  const q = track.pointAt(p.s + ahead), side = Math.max(-room, Math.min(room, lat));
  return { x: q.x - Math.sin(q.dir) * side, y: q.y + Math.cos(q.dir) * side, z: q.h };
}

// Where the shell is at u (0 at the barrel, 1 on the ground): straight over the ground, high on an arc. The
// entity sits at its landing point (x, y, z), so the marker is drawn where it will land; the shell is worked out.
export function shellAt(e, u) {
  return [e.x0 + (e.x - e.x0) * u, e.y0 + (e.y - e.y0) * u, e.z0 + (e.z - e.z0) * u + N.apex * 4 * u * (1 - u)];
}

// How far along the road a car will have gone in `time` if it keeps doing what it is doing: its speed along the
// road, gaining toward its top speed while its driver holds the throttle.
function travel(track, car, time) {
  const g = track.segs[track.project(car.x, car.y).seg], v = Math.max(0, car.vx * g.ux + car.vy * g.uy);
  const throttle = Math.max(0, car.prevInput?.throttle ?? 0), top = car.stats.maxSpeed * (car.speedMul ?? 1);
  const accel = car.stats.accel * (car.accelMul ?? 1) * throttle;
  if (!(accel > 0) || v >= top) return v * time;
  const ramp = Math.min(time, (top - v) / accel);
  return v * ramp + 0.5 * accel * ramp * ramp + top * (time - ramp);
}

function stepShell(race, e, dt) {
  e.t += dt; e.age = e.t;
  if (e.t < e.T) return;
  const hit = [];
  for (const c of race.cars) {
    if (!alive(c) || Math.abs(c.z - e.z) > N.height) continue; // a car high over the blast (a jump) is clear of it
    const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy);
    if (d > N.blast) continue;
    if (d > 1e-6) { c.vx += (dx / d) * N.knock * knockOf(c); c.vy += (dy / d) * N.knock * knockOf(c); }
    applyDamage(race, c, N.dmg + (N.edgeDmg - N.dmg) * (d / N.blast), e.owner, 'mortar');
    hit.push(c);
  }
  race.events.push({ type: 'explosion', x: e.x, y: e.y, z: e.z, cause: 'mortar', car: e.owner, r: N.blast });
  race.events.push({ type: 'mortarBlast', x: e.x, y: e.y, z: e.z, car: e.owner, target: e.target, targets: hit });
  e.dead = true;
}

export default {
  key: 'mortar', name: 'MORTAR', slot: 'forward', from: 'crate', crate: 0.5, bonusShots: 1,
  numbers: N,
  ai: { use: 'chasing' },
  events: ['explosion', 'mortarLaunch', 'mortarBlast'],
  launch(race, car) {
    const track = race.track, target = mortarLeader(race, car);
    let at;
    at = target ? landing(track, target, travel(track, target, N.flight)) : landing(track, car, N.leadAhead);
    const e = { type: 'mortar', owner: car, target, x: at.x, y: at.y, z: at.z, x0: car.x, y0: car.y, z0: car.z + 8, t: 0, T: N.flight, age: 0 };
    race.entities.push(e);
    race.events.push({ type: 'mortarLaunch', car, target, x: at.x, y: at.y, z: at.z, from: [car.x, car.y, car.z] });
  },
  entities: { mortar: { step: stepShell, sync: ['target', 'x0', 'y0', 'z0', 't', 'T'] } },
};
