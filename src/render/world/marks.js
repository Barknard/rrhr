import { VOX } from '../../core/iso.js';

// Which moments of a race leave a mark on the track (pure: no DOM). Each pushes a stamp onto fx.stamps; the scene
// writes it into the world once (scars.js). Craters are not here: they are race state (src/combat/scars.js).
//   a saw off a wall: a gouge          a hard wall hit: dents and the car's paint on the kerb
//   a bad or hard landing: cracks      a wreck: an oil stain (the explosion leaves its own scorch)
//   fire on the road: a burn           hard braking: rubber (sliding already leaves skids: fx.js)
export const MARK = {
  wallHit: 2.6,      // tiles/s into the wall that dents it (a hard hit, not a scrape along it)
  wallEvery: 0.35,   // s between two wall marks from one car
  hardLanding: 52,   // px/s coming down that cracks the road (a jump at racing speed does)
  brake: 0.3,        // the share of a full brake (throttle below minus this) that leaves rubber
  burnR: 20,         // px: a burning patch's mark (a napalm patch is half a tile)
  oilR: 16,
};

export function markEvent(fx, e) {
  switch (e.type) {
    case 'sawBounce': fx.stamps.push({ type: 'gouge', x: e.x, y: e.y, z: e.z }); break;
    case 'tumble': if (e.car) fx.stamps.push({ type: 'crack', x: e.car.x, y: e.car.y, z: e.car.z, strength: 1.2 }); break;
    case 'wreck': if (Number.isFinite(e.x)) fx.stamps.push({ type: 'oil', x: e.x + 0.12, y: e.y + 0.08, z: e.z ?? 0, r: MARK.oilR, strength: 1 }); break;
    default: break;
  }
}

// Every frame for every car on the track (from emitVehicle). Keeps a little state on the car's anim.
export function markVehicle(fx, car, anim, dt) {
  anim.markT = Math.max(0, (anim.markT ?? 0) - dt);
  if (anim.scrape > MARK.wallHit && anim.markT === 0) {
    anim.markT = MARK.wallEvery;
    fx.stamps.push({ type: 'chip', x: car.x, y: car.y, z: car.z, strength: anim.scrape / 6, color: car.color });
  }
  if (!car.grounded) { anim.markAir = true; anim.markVz = car.vz ?? 0; return; }
  if (anim.markAir) {
    anim.markAir = false;
    if (-anim.markVz > MARK.hardLanding) fx.stamps.push({ type: 'crack', x: car.x, y: car.y, z: car.z, strength: Math.min(1.2, (-anim.markVz - 30) / 40) });
  }
  const brake = -(car.prevInput?.throttle ?? 0);
  if (brake > MARK.brake && anim.vF > 2.5 && !(anim.slip > 2.2)) {
    const c = Math.cos(car.heading), s = Math.sin(car.heading);
    for (const side of [-1, 1]) {
      const ox = -11, oy = side * 9;
      fx.stamps.push({ type: 'brake', x: car.x + (ox * c - oy * s) / VOX, y: car.y + (ox * s + oy * c) / VOX, z: car.z, r: 3, strength: Math.min(1, brake) * 0.6 });
    }
  }
}

// Things burning on the road (any weapon's 'fire' patch) leave a burn the first time they are seen.
const BURNS = new Set(['fire']);
const seen = new WeakSet();
export function markEntities(fx, entities) {
  for (const e of entities) {
    if (!BURNS.has(e.type) || seen.has(e)) continue;
    seen.add(e);
    fx.stamps.push({ type: 'burn', x: e.x, y: e.y, z: e.z ?? 0, r: MARK.burnR, strength: 1 });
  }
}
