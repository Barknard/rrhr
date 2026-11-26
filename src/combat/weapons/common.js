// Small helpers every weapon module shares. Pure simulation: no DOM, no drawing.
export { gapTo } from '../../physics/collide.js';

export const HIT_HEIGHT = 14; // px: projectiles pass over/under cars further apart than this
export const CRATE_RADIUS = 0.75; // tiles: how close a car's centre must come to take a crate (or something posing as one)

export const alive = c => !c.wrecked && !c.fallen && !c.flying; // a car flying off the track can't be hit
export const fwd = car => [Math.cos(car.heading), Math.sin(car.heading)];
export const knockOf = c => c.stats.knockMul ?? 1;

// A point `back` tiles behind the car, or the car's own spot when that would be off the road.
export function behindOnRoad(race, car, back) {
  const [dx, dy] = fwd(car);
  const x = car.x - dx * back, y = car.y - dy * back;
  return race.track.isDrivable(x, y) ? [x, y] : [car.x, car.y];
}

// The crate rule: a car takes a crate at (x, y, z) when it drives through it.
export const reachesCrate = (c, x, y, z) => Math.hypot(c.x - x, c.y - y) < CRATE_RADIUS && Math.abs(c.z - z) < 12;
