import { applyDamage } from '../combat/damage.js';

// Track hazards: the things a course does to you on its own (Series 2's circuit board is the first world with any).
// Every hazard works two ways, so a course never waits on the live version:
//   painted (HAZARDS_LIVE false, today): always on, and it only ever changes grip or speed
//   live    (HAZARDS_LIVE true): timed, off race.time, so the host and every guest see the same beat; some chip armor
// A track def lists its hazards (src/track/tracks.js):
//   strip { kind, s0, s1, off0, off1 }  along the road from s0 to s1 (s wraps past the line), between two sideways
//                                       offsets in tiles from the centreline (+ is the driver's left)
//   blob  { kind, s, off, r }           a round patch r tiles across the middle, centred off tiles from the line at s
// Pure simulation like everything in combat/: nothing here draws (render/hazards.js does) or touches the DOM.
//
// Online: the host decides every effect like any other. A guest's own car is predicted without hazards (src/net/
// predict.js), so on a painted strip it is corrected at the next snapshot; small, since painted effects only nudge
// speed and grip. If that shows, run hazardEffect from predict.js too: it reads only the car and race.time.
export const HAZARDS_LIVE = false;

// What each kind does. Multipliers stack onto this step's car.speedMul / car.gripMul (1 = no change).
export const HAZARD = {
  // DATA BUS (Silicon Speedway): light pulses race down the straight beside you.
  // painted: a fixed speed strip. live: ride a pulse for a big boost; a car outrunning the pulses drives into the
  // next one and is dragged back.
  dataBus: { painted: { speed: 1.12 }, pulse: { gap: 12, len: 4, speed: 11, boost: 1.3, drag: 0.88 } },
  // SOLDER POOLS (Solder Swamp): sticky silver puddles.
  // painted: always sticky (low grip and a drag). live: they turn molten on a beat and grab your tyres, then harden.
  solder: { painted: { grip: 0.45, speed: 0.9 }, live: { period: 4, molten: 1.6, grip: 0.3, speed: 0.75 } },
  // OVERHEATING CPU (Overclock Alley): the infield S runs hot.
  // painted: heat shimmer and a little grip loss. live: green, amber, red on a loop; amber loses grip, red loses more
  // and chips your armor.
  heat: { painted: { grip: 0.8 }, live: { period: 9, amber: 4, red: 7, gripAmber: 0.8, gripRed: 0.7, dps: 4 } },
  // CAPACITOR ARCS (Charlie's Mainframe): the Capacitor Bank fires across the straight.
  // painted: a sparking strip that jolts your grip. live: the capacitors glow, then an arc fires across on a beat
  // and hits every car in it once.
  arc: { painted: { grip: 0.7 }, live: { period: 3, fire: 0.4, dmg: 12, shove: 2 } },
};
export const HAZARD_KINDS = Object.keys(HAZARD);

const alive = c => !c.wrecked && !c.fallen && !c.flying;

// Where a hazard sits relative to a projected point: true when the car is inside it.
// p: track.project(x, y) of the car; side: its signed sideways offset (+ left).
function inside(track, h, p, side) {
  const L = track.length;
  if (h.r != null) { // a round blob
    let ds = p.s - h.s;
    if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L;
    const dx = ds, dy = side - h.off;
    return dx * dx + dy * dy < h.r * h.r;
  }
  const s = h.s1 >= h.s0 ? p.s >= h.s0 && p.s <= h.s1 : p.s >= h.s0 || p.s <= h.s1; // a strip may run over the line
  return s && side >= Math.min(h.off0, h.off1) && side <= Math.max(h.off0, h.off1);
}

// The signed sideways offset of (x, y) from the projected centreline point (+ is the driver's left).
export function sideOf(track, p, x, y) {
  const g = track.segs[p.seg];
  return g.ux * (y - p.py) - g.uy * (x - p.px);
}

// A live hazard's state at time t: what the drawing shows and what the step applies. Pure.
//   dataBus: { pulse: offset of the first pulse's head along the strip }   solder: { molten }
//   heat: { level: 'green' | 'amber' | 'red' }   arc: { glow: 0..1, firing }
export function hazardPhase(h, t, live = HAZARDS_LIVE) {
  if (!live) return { painted: true };
  const n = HAZARD[h.kind];
  if (h.kind === 'dataBus') return { pulse: (t * n.pulse.speed) % n.pulse.gap };
  if (h.kind === 'solder') return { molten: t % n.live.period < n.live.molten };
  if (h.kind === 'heat') { const u = t % n.live.period; return { level: u < n.live.amber ? 'green' : u < n.live.red ? 'amber' : 'red' }; }
  if (h.kind === 'arc') { const u = t % n.live.period, at = n.live.period - n.live.fire; return { glow: Math.min(1, u / at), firing: u >= at, beat: Math.floor(t / n.live.period) }; }
  return {};
}

// How far along a strip a point is (0 at s0), for the data bus pulses.
function along(track, h, s) {
  const d = s - h.s0;
  return d < 0 ? d + track.length : d;
}

// What one hazard does to one car inside it this step. Edits car.speedMul / car.gripMul; a live red CPU or a
// capacitor arc also hurts (race.onDamage guards apply, like any hit).
export function hazardEffect(race, car, h, p, dt, live = HAZARDS_LIVE) {
  const n = HAZARD[h.kind];
  if (!n) return;
  if (!live) {
    car.speedMul *= n.painted.speed ?? 1;
    car.gripMul *= n.painted.grip ?? 1;
    return;
  }
  const ph = hazardPhase(h, race.time, true);
  if (h.kind === 'dataBus') {
    const q = n.pulse, x = (along(race.track, h, p.s) - ph.pulse + q.gap) % q.gap; // distance behind the nearest pulse head
    if (x < q.len) car.speedMul *= Math.hypot(car.vx, car.vy) <= q.speed ? q.boost : q.drag;
  } else if (h.kind === 'solder') {
    if (ph.molten) { car.gripMul *= n.live.grip; car.speedMul *= n.live.speed; }
  } else if (h.kind === 'heat') {
    if (ph.level === 'amber') car.gripMul *= n.live.gripAmber;
    if (ph.level === 'red') { car.gripMul *= n.live.gripRed; applyDamage(race, car, n.live.dps * dt, null, 'hazard'); }
  } else if (h.kind === 'arc') {
    if (!ph.firing) return;
    const key = `${h.s0}:${ph.beat}`; // each arc hits a car once
    car.status ??= {};
    if (car.status.arcBeat === key) return;
    car.status.arcBeat = key;
    const g = race.track.segs[p.seg];
    car.vx += -g.uy * n.live.shove; car.vy += g.ux * n.live.shove; // knocked sideways across the straight
    applyDamage(race, car, n.live.dmg, null, 'hazard');
    race.events.push({ type: 'hazardArc', car, x: car.x, y: car.y, z: car.z });
  }
}

// The race system (appended to race.systems in createRace). Runs its `before` last, after nitro and catch-up have set
// this step's speedMul, so a hazard stacks on top. car.gripMul is reset every step here; only hazards use it today.
export const hazardSystem = {
  before(race, inputs, dt) {
    const list = race.track.def.hazards;
    for (const car of race.cars) {
      car.gripMul = 1;
      if (!list?.length || !alive(car) || !car.grounded) continue;
      const p = race.track.project(car.x, car.y);
      if (p.dist > race.track.halfWidth) continue;
      const side = sideOf(race.track, p, car.x, car.y);
      for (const h of list) if (inside(race.track, h, p, side)) hazardEffect(race, car, h, p, dt, race.hazardsLive ?? HAZARDS_LIVE);
    }
  },
};

// For tests and the renderer: is (x, y) inside hazard h on this track?
export function hazardAt(track, h, x, y) {
  const p = track.project(x, y);
  return p.dist <= track.halfWidth && inside(track, h, p, sideOf(track, p, x, y));
}
