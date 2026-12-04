import { gridToScreen } from '../core/iso.js';

export const VIEW_W = 640;
export const VIEW_H = 360;
export const LOOK_AHEAD_SECS = 0.45;
export const LOOK_AHEAD_MAX = 120; // px
const FOLLOW_RATE = 6;

// Biggest whole number of *device* pixels per game pixel that fits the window (never below 1),
// so pixels stay crisp under Windows display scaling. CSS size = VIEW_W * scale / dpr.
export function scaleForWindow(w, h, dpr = 1) {
  return Math.max(1, Math.floor(Math.min((w * dpr) / VIEW_W, (h * dpr) / VIEW_H)));
}

// Follows a car in world-screen space, leading toward where it's heading.
export function createCamera() {
  const cam = {
    x: 0, y: 0, ready: false,
    update(car, dt) {
      const p = gridToScreen(car.x, car.y, car.z);
      const v = gridToScreen(car.vx, car.vy, 0);
      let lx = v.x * LOOK_AHEAD_SECS, ly = v.y * LOOK_AHEAD_SECS;
      const len = Math.hypot(lx, ly);
      if (len > LOOK_AHEAD_MAX) { lx *= LOOK_AHEAD_MAX / len; ly *= LOOK_AHEAD_MAX / len; }
      if (!cam.ready) { cam.x = p.x; cam.y = p.y; cam.ready = true; return; }
      const k = 1 - Math.exp(-FOLLOW_RATE * dt);
      cam.x += (p.x + lx - cam.x) * k;
      cam.y += (p.y + ly - cam.y) * k;
    },
    // Straight onto a point, no easing: the intro tour cuts between landmarks instead of whipping across the map.
    snap(at) {
      const p = gridToScreen(at.x, at.y, at.z);
      cam.x = p.x; cam.y = p.y; cam.ready = true;
    },
  };
  return cam;
}

// The race-start flyover: through the countdown the camera sweeps back down the track from INTRO_FLY tiles ahead,
// easing in, and settles on your car with a fifth of the countdown to spare. Returns something camera.update follows.
export const INTRO_FLY = 36; // tiles
export function introFocus(track, car, countdown, total) {
  const u = Math.min(1, Math.max(0, (total - countdown) / (total * 0.8)));
  const e = 1 - (1 - u) ** 3;
  if (e >= 1) return { x: car.x, y: car.y, z: car.z, vx: 0, vy: 0 };
  const p = track.pointAt(track.project(car.x, car.y).s + INTRO_FLY * (1 - e));
  const k = Math.max(0, (e - 0.85) / 0.15); // the last stretch slides off the centre line onto the car itself
  return { x: p.x + (car.x - p.x) * k, y: p.y + (car.y - p.y) * k, z: p.h + (car.z - p.h) * k, vx: 0, vy: 0 };
}

// The course preview while Mel reads the intro (before the countdown): a lap is far too long to glide round in the
// time he talks, so the camera shows a few landmarks, each one slow glide along the centre line, cutting from one to
// the next in track order and starting over if he is still going. Then a short glide down the start straight lands
// exactly where the countdown's sweep begins. Everything comes from the track definition: no per-course data.
export const TOUR_SPEED = 6;        // tiles/s: the menu flyover's 7, a touch slower, so the course reads
export const TOUR_STOP_SECS = 3.5;  // one landmark's glide
export const TOUR_HOME_SECS = 1.5;  // the closing glide onto the start of the countdown sweep
const STOP_LEN = TOUR_SPEED * TOUR_STOP_SECS; // tiles each glide covers, centred on its landmark
const HOME_LEN = TOUR_SPEED * TOUR_HOME_SECS;
const BEND_SPAN = 9; // tiles: corners this close count as one bend (a hairpin is two right angles back to back)

const wrapS = (s, L) => ((s % L) + L) % L;
const gap = (a, b, L) => { const d = wrapS(b - a, L); return d > L / 2 ? d - L : d; }; // signed, the short way round

// [{ s, kind }]: the landmarks the tour glides over, in track order from the car on the grid. Ranked jump (each
// pit), the highest deck, the tightest bend, the biggest sea field, launch pads; one that would share a glide with
// a better one is dropped, and so is anything on the start straight, which the countdown sweep shows anyway.
export function tourStops(track, car) {
  const { segs, length: L, def } = track, n = segs.length;
  const found = [];
  for (const p of def.pits ?? []) { const g = segs[p.seg]; found.push({ s: g.s0 + g.len * (p.t0 + p.t1) / 2, kind: 'jump' }); }
  // the deck: the longest run of level segments at the greatest height
  let deck = null;
  for (let i = 0; i < n; i++) {
    const g = segs[i], before = segs[(i + n - 1) % n];
    if (g.ah !== g.bh || g.ah <= 0 || (before.ah === before.bh && before.ah === g.ah)) continue; // a run starts here
    let len = 0;
    for (let j = i; j < i + n && segs[j % n].ah === g.ah && segs[j % n].bh === g.ah; j++) len += segs[j % n].len;
    if (!deck || g.ah > deck.h || (g.ah === deck.h && len > deck.len)) deck = { h: g.ah, len, s: g.s0 + len / 2 };
  }
  if (deck) found.push({ s: wrapS(deck.s, L), kind: 'deck' });
  // the bend: the most turning within BEND_SPAN of a corner, centred on where that turning happens
  const turn = segs.map((g, i) => { const b = segs[(i + n - 1) % n]; return Math.abs(Math.atan2(b.ux * g.uy - b.uy * g.ux, b.ux * g.ux + b.uy * g.uy)); });
  let bend = null;
  for (let i = 0; i < n; i++) {
    let sum = 0, at = 0;
    for (let j = 0; j < n; j++) {
      const d = gap(segs[i].s0, segs[j].s0, L);
      if (Math.abs(d) <= BEND_SPAN) { sum += turn[j]; at += turn[j] * d; }
    }
    if (sum > 0 && (!bend || sum > bend.sum)) bend = { sum, s: wrapS(segs[i].s0 + at / sum, L) };
  }
  if (bend) found.push({ s: bend.s, kind: 'bend' });
  // the sea: the stretch of road nearest the middle of the biggest open field (track.sea, buildTrack.js)
  const sea = [...(track.sea ?? [])].sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
  if (sea) found.push({ s: track.project((sea[0] + sea[2]) / 2, (sea[1] + sea[3]) / 2).s, kind: 'sea' });
  for (const s of def.pads ?? []) found.push({ s: wrapS(s, L), kind: 'pad' });

  const from = track.project(car.x, car.y).s, ahead = s => wrapS(s - from, L);
  const onStraight = s => ahead(s) < INTRO_FLY + HOME_LEN + STOP_LEN / 2 || ahead(s) > L - STOP_LEN / 2;
  const kept = [];
  for (const f of found) if (!onStraight(f.s) && kept.every(k => Math.abs(gap(k.s, f.s, L)) >= STOP_LEN)) kept.push(f);
  if (!kept.length) kept.push({ s: wrapS(from + L / 2, L), kind: 'road' }); // a plain loop: at least show its far side
  return kept.sort((a, b) => ahead(a.s) - ahead(b.s));
}

// Where the tour looks secs into Mel's line (stops from tourStops, worked out once per race).
export function tourFocus(track, car, secs, stops = tourStops(track, car)) {
  const k = Math.floor(secs / TOUR_STOP_SECS), local = secs - k * TOUR_STOP_SECS;
  const p = track.pointAt(stops[k % stops.length].s - STOP_LEN / 2 + TOUR_SPEED * local);
  return { x: p.x, y: p.y, z: p.h, vx: 0, vy: 0 };
}

// Mel has finished: secs into the closing glide back down the road to INTRO_FLY ahead of the car, where it stops,
// on the very point introFocus starts the countdown sweep from.
export function homeFocus(track, car, secs) {
  const p = track.pointAt(track.project(car.x, car.y).s + INTRO_FLY + TOUR_SPEED * Math.max(0, TOUR_HOME_SECS - secs));
  return { x: p.x, y: p.y, z: p.h, vx: 0, vy: 0 };
}
