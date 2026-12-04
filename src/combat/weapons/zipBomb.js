import { applyDamage } from '../damage.js';
import { alive, fwd, knockOf, HIT_HEIGHT } from './common.js';
import { bodyGap } from './area.js';

// ZIP BOMB (Series 2, THE MOTHERBOARD; crate only): one compressed packet flung ahead. A few tiles out, or the moment
// it touches a car, it unzips into three small packets that fan out and each home on the nearest rival ahead of it.
// They turn slower than a Heat Seeker and hit far softer: three packets on one car is still less than one rocket.
// Each packet bursts on the first car it touches (never its own sender), on the edge of the road, or when its short
// fuel runs out. A wrecked target drops the lock, and with no lock a packet flies straight on.
const N = { speed: 13, split: 3.5, r: 0.2, packets: 3, spreadDeg: 22, pSpeed: 11, turn: 1.8, fuel: 1.6, lockRange: 12, coneDeg: 80, dmg: 5, knock: 0.4 };
const KEY = 'zipBomb';

const NEAR2 = 1.5 * 1.5; // tiles squared: no car's body reaches further than this from its centre, plus a packet's r
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// Off the road (past its edge), by the track's own segments, without track.project's objects. A packet flies, so a
// pit is no stop to it.
function offRoad(track, x, y) {
  const segs = track.segs, hw2 = track.halfWidth * track.halfWidth;
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    let t = (x - g.ax) * g.ux + (y - g.ay) * g.uy;
    t = t < 0 ? 0 : t > g.len ? g.len : t;
    const dx = x - (g.ax + g.ux * t), dy = y - (g.ay + g.uy * t);
    if (dx * dx + dy * dy <= hw2) return false;
  }
  return true;
}

// The car a packet at (x, y) heading `h` locks: the nearest rival within lockRange tiles and coneDeg of its nose.
function lockFor(race, owner, x, y, h) {
  const cone = Math.cos((N.coneDeg * Math.PI) / 180), dx = Math.cos(h), dy = Math.sin(h);
  let best = null, gap = N.lockRange;
  for (const c of race.cars) {
    if (c === owner || !alive(c) || race.time < (c.safeUntil ?? -1)) continue;
    const rx = c.x - x, ry = c.y - y, d = Math.sqrt(rx * rx + ry * ry);
    if (d < 1e-6 || d > gap || (rx * dx + ry * dy) / d < cone) continue;
    gap = d; best = c;
  }
  return best;
}

// The first car a thing at (x, y, z) touches (never its owner), or null.
function touching(race, e) {
  for (const c of race.cars) {
    if (c === e.owner || !alive(c)) continue;
    const dx = c.x - e.x, dy = c.y - e.y;
    if (dx * dx + dy * dy > NEAR2) continue;
    if (bodyGap(c, e.x, e.y) < N.r && Math.abs(c.z + 5 - e.z) < HIT_HEIGHT) return c;
  }
  return null;
}

function split(race, e, struck) {
  const h = Math.atan2(e.vy, e.vx), spread = (N.spreadDeg * Math.PI) / 180;
  race.events.push({ type: 'zipSplit', car: e.owner, target: struck, x: e.x, y: e.y, z: e.z, heading: h });
  for (let i = 0; i < N.packets; i++) {
    const a = h + (i - (N.packets - 1) / 2) * spread;
    race.entities.push({ type: 'zipPacket', owner: e.owner, target: lockFor(race, e.owner, e.x, e.y, a), x: e.x, y: e.y, z: e.z,
      vx: Math.cos(a) * N.pSpeed, vy: Math.sin(a) * N.pSpeed, heading: a, age: 0, fuel: N.fuel });
  }
  e.dead = true;
}

function fizzle(race, e) {
  race.events.push({ type: 'zipFizzle', car: e.owner, x: e.x, y: e.y, z: e.z });
  e.dead = true;
}

// The packed bomb: straight ahead until it has flown `split` tiles or touches a car, then it unzips.
function stepBomb(race, e, dt) {
  if (e.dead) return;
  e.age += dt;
  const n = Math.max(1, Math.ceil((N.speed * dt) / 0.25));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    e.traveled += (N.speed * dt) / n;
    if (offRoad(race.track, e.x, e.y)) { fizzle(race, e); return; }
    const c = touching(race, e);
    if (c || e.traveled >= N.split) { split(race, e, c); return; }
  }
}

// One small packet: turns toward its lock at a limited rate, bursts on the first car it touches.
function stepPacket(race, e, dt) {
  if (e.dead) return;
  e.age += dt; e.fuel -= dt;
  const t = e.target;
  if (t && (!alive(t) || race.time < (t.safeUntil ?? -1))) e.target = null; // wrecked, in the pit, or just respawned
  if (e.target) {
    const turn = wrapAngle(Math.atan2(t.y - e.y, t.x - e.x) - e.heading), most = N.turn * dt;
    e.heading += turn > most ? most : turn < -most ? -most : turn;
    e.z += (t.z + 5 - e.z) * Math.min(1, dt * 4); // it follows the target up and down hills
  }
  e.vx = Math.cos(e.heading) * N.pSpeed; e.vy = Math.sin(e.heading) * N.pSpeed;
  const n = Math.max(1, Math.ceil((N.pSpeed * dt) / 0.25));
  for (let k = 0; k < n; k++) {
    e.x += (e.vx * dt) / n; e.y += (e.vy * dt) / n;
    if (offRoad(race.track, e.x, e.y)) { fizzle(race, e); return; }
    const c = touching(race, e);
    if (c) {
      const kn = N.knock * knockOf(c);
      c.vx += Math.cos(e.heading) * kn; c.vy += Math.sin(e.heading) * kn;
      race.events.push({ type: 'zipHit', car: e.owner, target: c, x: e.x, y: e.y, z: e.z });
      applyDamage(race, c, N.dmg, e.owner, KEY);
      e.dead = true;
      return;
    }
  }
  if (e.fuel <= 0) fizzle(race, e);
}

export default {
  key: KEY, name: 'ZIP BOMB', slot: 'forward', from: 'crate', crate: 1, bonusShots: 2, series: 'motherboard',
  numbers: N,
  ai: { use: 'ahead', range: 9, cone: 0.45 },
  events: ['zipLaunch', 'zipSplit', 'zipHit', 'zipFizzle'],
  launch(race, car) {
    const [dx, dy] = fwd(car);
    race.entities.push({ type: 'zipBomb', owner: car, x: car.x + dx * 0.6, y: car.y + dy * 0.6, z: car.z + 5,
      vx: dx * N.speed, vy: dy * N.speed, age: 0, traveled: 0 });
    race.events.push({ type: 'zipLaunch', car, x: car.x + dx * 0.6, y: car.y + dy * 0.6, z: car.z + 5, heading: car.heading });
  },
  entities: {
    zipBomb: stepBomb,
    zipPacket: { step: stepPacket, sync: ['target', 'heading', 'fuel'] },
  },
};
