// Small helpers for the weapons that leave things lying on the road (flames, slicks, strips, decoys). They run every
// frame for every thing and every car, so none of them makes an object. Pure simulation: no DOM, no drawing.
const LEN = 1.2, WID = 0.8; // a car with no size (never in a real race) is this big

// The gap from a car's body (its footprint box) to a point: what collide.js's gapTo measures, without building the
// footprint object each call.
export function bodyGap(c, x, y) {
  const size = c.stats?.size, hl = (size ? size[0] : LEN) / 2, hw = (size ? size[1] : WID) / 2;
  const ux = Math.cos(c.heading), uy = Math.sin(c.heading), dx = x - c.x, dy = y - c.y;
  const ex = Math.max(0, Math.abs(dx * ux + dy * uy) - hl), ey = Math.max(0, Math.abs(dy * ux - dx * uy) - hw);
  return Math.hypot(ex, ey);
}

// The gap from a car's body to a line segment (x0, y0)-(x1, y1): measured to the segment's point nearest the car.
export function bodyGapToSegment(c, x0, y0, x1, y1) {
  const sx = x1 - x0, sy = y1 - y0, L2 = sx * sx + sy * sy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((c.x - x0) * sx + (c.y - y0) * sy) / L2)) : 0;
  return bodyGap(c, x0 + sx * t, y0 + sy * t);
}

// How many live things of this type are on the track.
export function countOf(race, type) {
  let n = 0;
  for (const e of race.entities) if (e.type === type && !e.dead) n++;
  return n;
}

// Keeps at most `cap` live things of this type: called just before one more goes down, it retires the oldest
// (entities sit in the order they were made) until there is room.
export function makeRoom(race, type, cap) {
  let extra = countOf(race, type) - (cap - 1);
  for (const e of race.entities) {
    if (extra <= 0) return;
    if (e.type === type && !e.dead) { e.dead = true; extra--; }
  }
}

// The bit a car takes in a thing's "already got this one" mask (cars are numbered from 0 in a race, never past 30).
export const bit = c => 1 << c.id;
export const has = (mask, c) => (mask & (1 << c.id)) !== 0;

// A second input object per car, flipped every use: a weapon that takes the wheel hands back one of these instead of
// making a new object each frame. Two, because the one handed back last step is now the car's prevInput, which the
// button presses compare against. Never sent anywhere: the car's real state stays plain.
const spare = new WeakMap();
export function spareInput(car, input) {
  let s = spare.get(car);
  if (!s) spare.set(car, (s = { flip: 0, a: {}, b: {} }));
  s.flip ^= 1;
  const out = s.flip ? s.a : s.b;
  for (const k in out) if (!(k in input)) delete out[k];
  return Object.assign(out, input);
}
