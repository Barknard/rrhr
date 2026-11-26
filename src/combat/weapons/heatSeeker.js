import { applyDamage } from '../damage.js';
import { alive, fwd, knockOf, gapTo, HIT_HEIGHT } from './common.js';

// HEAT SEEKER (crate only): a rocket that locks the nearest rival ahead along the road and chases it. It follows
// the road, not the crow's line: it steers for a point a little way down the road, and for the car itself once it
// is close. Its turn rate is limited, so a hairpin throws it into the wall, and it hugs the road, so a jump over a
// pit leaves it falling in. It bursts on the first car it touches, or on the wall; the fuel runs out after a while.
// A wrecked or respawning target drops the lock, and with no lock it flies straight on.
const N = { speed: 14, turn: 2.6, fuel: 3, lockRange: 22, look: 2.5, direct: 3.5, r: 0.2, dmg: 18, blast: 1.2, splash: 8, knock: 1.6, safe: 0.35 };

const NEAR2 = 1.5 * 1.5; // tiles squared: no car's body reaches further than this from its centre, plus the rocket's r
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// The rocket's place on the road, searched among the segments around the one it was last on: it moves a fraction
// of a tile a step, so it can only have moved onto a neighbour. Five segments instead of the whole track, and no
// allocation (track.project makes objects). Writes e.seg, e.segT, e.off (from the centreline), e.s and e.ground.
function locate(track, e) {
  const segs = track.segs, n = segs.length;
  let best = Infinity, bi = e.seg, bt = 0;
  for (let k = -2; k <= 2; k++) {
    const i = (((e.seg + k) % n) + n) % n, g = segs[i];
    let t = ((e.x - g.ax) * g.ux + (e.y - g.ay) * g.uy) / g.len;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = e.x - (g.ax + g.ux * g.len * t), dy = e.y - (g.ay + g.uy * g.len * t), d = Math.sqrt(dx * dx + dy * dy);
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const g = segs[bi];
  e.seg = bi; e.segT = bt; e.off = best; e.s = g.s0 + bt * g.len; e.ground = g.ah + (g.bh - g.ah) * bt;
}

// The centreline point `look` tiles down the road from the rocket, written to e.ax / e.ay (no allocation).
function aimDownRoad(track, e, look) {
  const segs = track.segs, n = segs.length;
  let i = e.seg, g = segs[i], room = (1 - e.segT) * g.len, t;
  if (look <= room) t = e.segT + look / g.len;
  else {
    look -= room; i = (i + 1) % n; g = segs[i];
    for (let k = 0; k < n && look > g.len; k++) { look -= g.len; i = (i + 1) % n; g = segs[i]; }
    t = look / g.len;
  }
  e.ax = g.ax + g.ux * g.len * t; e.ay = g.ay + g.uy * g.len * t;
}

// The lock is over without the target being hit: it shook the rocket (a wall, the pit, the fuel), or it was
// wrecked or respawned first. The target's banner and the effects read why.
function lose(race, e, why) {
  if (!e.target) return;
  race.events.push({ type: 'seekerLost', x: e.x, y: e.y, z: e.z, car: e.owner, target: e.target, why });
  e.target = null;
}

function burst(race, e, direct) {
  if (direct !== e.target) lose(race, e, direct ? 'car' : 'wall');
  for (const c of race.cars) {
    if (!alive(c) || (c === e.owner && e.age < N.safe)) continue;
    const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy);
    if (c !== direct && (gapTo(c, e.x, e.y) > N.blast || Math.abs(c.z + 4 - e.z) > HIT_HEIGHT)) continue;
    const k = N.knock * knockOf(c) * (c === direct ? 1 : 0.5);
    if (d > 1e-6) { c.vx += (dx / d) * k; c.vy += (dy / d) * k; }
    applyDamage(race, c, c === direct ? N.dmg : N.splash, e.owner, 'heatSeeker');
  }
  // the shared explosion: its fireball and bang, and the crater the track lane stamps for every blast
  race.events.push({ type: 'explosion', x: e.x, y: e.y, z: e.z, cause: 'heatSeeker', car: e.owner, target: direct ?? null });
  e.dead = true;
}

function fizzle(race, e, why) {
  lose(race, e, why);
  race.events.push({ type: 'seekerFizzle', x: e.x, y: e.y, z: e.z, car: e.owner, why });
  e.dead = true;
}

function stepSeeker(race, e, dt) {
  const track = race.track, t = e.target;
  e.age += dt; e.fuel -= dt;
  if (t && (!alive(t) || race.time < (t.safeUntil ?? -1))) lose(race, e, 'gone'); // wrecked, in the pit, or just respawned
  if (e.target) {
    const L = track.length;
    let gap = (e.target.prevS ?? e.s) - e.s; // along the road (prevS: where the race last placed the car)
    if (gap > L / 2) gap -= L; else if (gap < -L / 2) gap += L;
    const dx = e.target.x - e.x, dy = e.target.y - e.y;
    if (gap < N.direct || dx * dx + dy * dy < N.direct * N.direct) { e.ax = e.target.x; e.ay = e.target.y; }
    else aimDownRoad(track, e, Math.min(gap, N.look));
    const turn = wrapAngle(Math.atan2(e.ay - e.y, e.ax - e.x) - e.heading), most = N.turn * dt;
    e.heading += turn > most ? most : turn < -most ? -most : turn;
  }
  e.vx = Math.cos(e.heading) * N.speed; e.vy = Math.sin(e.heading) * N.speed;
  const n = Math.max(1, Math.ceil((N.speed * dt) / 0.3)); // one substep a frame at 60 fps
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    locate(track, e);
    if (e.off > track.halfWidth - 0.1) { burst(race, e, null); return; } // into the wall
    if (track.inPit(e.seg, e.segT)) { fizzle(race, e, 'pit'); return; }   // it hugs the road: no road, no rocket
    e.z = e.ground + 5;
    for (const c of race.cars) {
      if (!alive(c) || (c === e.owner && e.age < N.safe)) continue;
      const dx = c.x - e.x, dy = c.y - e.y;
      if (dx * dx + dy * dy > NEAR2) continue; // nowhere near: skip the body test (it builds the car's box)
      if (gapTo(c, e.x, e.y) < N.r && Math.abs(c.z + 4 - e.z) < HIT_HEIGHT) { burst(race, e, c); return; }
    }
  }
  if (e.fuel <= 0) fizzle(race, e, 'fuel');
}

// The nearest rival ahead along the road, within lockRange tiles of road (a car a lap down counts by where it is).
export function seekerTarget(race, car) {
  const track = race.track, L = track.length, s0 = track.project(car.x, car.y).s;
  let best = null, gap = N.lockRange;
  for (const c of race.cars) {
    if (c === car || !alive(c) || race.time < (c.safeUntil ?? -1)) continue;
    const g = (((track.project(c.x, c.y).s - s0) % L) + L) % L;
    if (g > 0.2 && g <= gap) { gap = g; best = c; }
  }
  return best;
}

export default {
  key: 'heatSeeker', name: 'HEAT SEEKER', slot: 'forward', from: 'crate', crate: 0.5, bonusShots: 2,
  numbers: N,
  ai: { use: 'ahead', range: 16, cone: 0.7 },
  events: ['explosion', 'seekerLaunch', 'seekerLost', 'seekerFizzle'],
  launch(race, car) {
    const [dx, dy] = fwd(car), target = seekerTarget(race, car), p = race.track.project(car.x, car.y);
    const e = { type: 'heatSeeker', owner: car, target, x: car.x + dx * 0.6, y: car.y + dy * 0.6, z: car.z + 5,
      vx: dx * N.speed, vy: dy * N.speed, heading: car.heading, age: 0, fuel: N.fuel,
      seg: p.seg, segT: p.t, off: 0, s: p.s, ground: p.h, ax: 0, ay: 0 };
    locate(race.track, e);
    race.entities.push(e);
    race.events.push({ type: 'seekerLaunch', car, target, x: e.x, y: e.y, z: e.z, heading: car.heading });
  },
  entities: { heatSeeker: { step: stepSeeker, sync: ['target', 'heading', 'fuel'] } },
};
