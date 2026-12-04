import { applyDamage } from '../damage.js';
import { alive, behindOnRoad, knockOf, HIT_HEIGHT } from './common.js';
import { bodyGapToSegment, makeRoom, bit, has } from './area.js';

// FIREWALL (Series 2, THE MOTHERBOARD): a short wall of glowing code thrown up across the road behind, from the
// centreline out to the edge on the side the car is on, so it shuts half the road and leaves the other half open.
// A car that drives into it is stopped dead, as by a wall, and bounced a little way back, with a chip of damage. Each
// car is stopped once per wall: after that the firewall has logged it and lets it through. It stands for a few
// seconds, then drops. Only a car driving into it is stopped (one already leaving it is let go).
// Who it stops, by the existing traits:
//   hover: the wall is tall, so hover cars are stopped like everyone else
//   crusher (Boneshaker: no ram damage): stopped like anyone, but the impact does it no damage
//   knockMul: how far back it is bounced (Null Halo flies, Boneshaker barely moves)
// The car that threw it is safe for a short grace, then fair game.
const N = { back: 1.2, r: 0.15, life: 4, arm: 0.15, grace: 0.8, dmg: 4, bounce: 0.35, edge: 0.1, cap: 4 };
const KEY = 'firewall';

// The wall's two ends: on the centreline at the road point nearest (x, y), and out toward the edge on `car`'s side.
// Writes them to e.x0, e.y0, e.x1, e.y1 and its middle to e.x, e.y.
function layAcross(track, car, x, y, e) {
  const p = track.pointAt(track.project(x, y).s), nx = -Math.sin(p.dir), ny = Math.cos(p.dir);
  const side = (car.x - p.x) * nx + (car.y - p.y) * ny < 0 ? -1 : 1, out = (track.halfWidth - N.edge) * side;
  e.x0 = p.x; e.y0 = p.y; e.x1 = p.x + nx * out; e.y1 = p.y + ny * out;
  e.x = (e.x0 + e.x1) / 2; e.y = (e.y0 + e.y1) / 2; e.z = p.h;
}

// Stop the car's motion into the wall and bounce it back out the side it came from.
function block(race, c, e) {
  const wx = e.x1 - e.x0, wy = e.y1 - e.y0, L = Math.hypot(wx, wy) || 1, nx = -wy / L, ny = wx / L;
  const vn = c.vx * nx + c.vy * ny;
  const k = 1 + Math.min(1, N.bounce * knockOf(c));
  c.vx -= vn * nx * k; c.vy -= vn * ny * k;
  race.events.push({ type: 'firewallHit', car: e.owner, target: c, x: c.x, y: c.y, z: c.z });
  if (!c.stats.crusher) applyDamage(race, c, N.dmg, e.owner, KEY);
}

function stepWall(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  if (e.age > N.life) { e.dead = true; race.events.push({ type: 'firewallDown', x: e.x, y: e.y, z: e.z }); return; }
  if (e.age < N.arm) return; // still compiling
  const reach = Math.abs(e.x1 - e.x0) + Math.abs(e.y1 - e.y0) + 1;
  const wx = e.x1 - e.x0, wy = e.y1 - e.y0;
  for (const c of race.cars) {
    if (!alive(c) || has(e.hit, c) || (c === e.owner && e.age < N.grace)) continue;
    if (Math.abs(c.x - e.x) > reach || Math.abs(c.y - e.y) > reach || Math.abs(c.z - e.z) > HIT_HEIGHT) continue;
    if (bodyGapToSegment(c, e.x0, e.y0, e.x1, e.y1) >= N.r) continue;
    // which side of the wall the car is on, and is it driving into it (a car leaving it is let go)
    const side = (c.x - e.x0) * -wy + (c.y - e.y0) * wx, into = c.vx * -wy + c.vy * wx;
    if (side * into >= 0) continue;
    e.hit |= bit(c);
    block(race, c, e);
  }
}

export default {
  key: KEY, name: 'FIREWALL', slot: 'drop', from: 'store', crate: 1, series: 'motherboard',
  numbers: N,
  ai: { use: 'behind', range: 3.5 },
  events: ['firewallUp', 'firewallHit', 'firewallDown'],
  launch(race, car) {
    const [bx, by] = behindOnRoad(race, car, N.back);
    const e = { type: 'firewall', owner: car, x: bx, y: by, z: car.z, age: 0, x0: 0, y0: 0, x1: 0, y1: 0, hit: 0 };
    layAcross(race.track, car, bx, by, e);
    makeRoom(race, 'firewall', N.cap);
    race.entities.push(e);
    race.events.push({ type: 'firewallUp', car, x: e.x, y: e.y, z: e.z });
  },
  entities: { firewall: { step: stepWall, sync: ['x0', 'y0', 'x1', 'y1'] } },
};
