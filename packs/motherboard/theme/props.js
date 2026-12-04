import { builder, rod, drawDisc } from '../../../src/kit/api.js';

// Series 2's scenery (THE MOTHERBOARD), the circuit-board twins of Series 1's props: the smokestacks become
// electrolytic capacitors, the beacon towers become LED towers. Same sizes and anchors as the originals, so
// they stand on the same spots bakeWorld's makeTerrain picks. PLACEHOLDER ART: a first pass, replace freely.
const SLEEVE = 0x1d3a8a, SLEEVE_D = 0x142a66, STRIPE = 0xc8d0e0, TOP = 0xc0c6cc, TOP_D = 0x8a9098, VENT = 0x4a4e56,
  BLK = 0x121418, PIN = 0xd8b040, STEEL = 0x7d8494;

export const CAPACITOR_TOP = 64;
export function capacitorModel() {
  const m = builder(17, 17, 66);
  for (let z = 0; z < 64; z++) {
    const r = z < 3 ? 7.5 : 7;
    for (let x = 0; x < 17; x++) for (let y = 0; y < 17; y++) {
      const dx = x - 8, dy = y - 8, d = Math.hypot(dx, dy);
      if (d > r) continue;
      if (z < 3) { m.set(x, y, z, BLK); continue; }                        // the rubber base
      if (z >= 61) {                                                       // the silver top with its cross vent
        const vent = (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6) && d < 5.5 && z === 63;
        m.set(x, y, z, vent ? VENT : d > r - 1 ? TOP_D : TOP, vent ? undefined : 'chrome');
        continue;
      }
      if (d < r - 1) continue;                                             // hollow: only the sleeve shows
      const a = Math.atan2(dy, dx);
      let c = (x + z) % 9 === 0 ? SLEEVE_D : SLEEVE;
      if (a > 0.2 && a < 0.9) c = STRIPE;                                  // the polarity stripe
      if (z === 58 || z === 59) c = SLEEVE_D;                              // the crimp ring
      m.set(x, y, z, c);
    }
  }
  return m.done();
}

export const LED_TOP = 58;
export function ledTowerModel() {
  const m = builder(13, 13, 62);
  for (const [x, y] of [[3, 3], [9, 3], [3, 9], [9, 9]]) rod(m, [x, y, 0], [6 + (x - 6) * 0.4, 6 + (y - 6) * 0.4, 50], 0.6, PIN); // gold legs
  for (let z = 8; z < 50; z += 12) m.box(4, 4, z, 8, 8, z + 1, BLK);     // the board spacers
  m.box(3, 3, 50, 9, 9, 52, BLK);                                         // the LED's black housing
  for (let x = 4; x <= 8; x++) for (let y = 4; y <= 8; y++) for (let z = 53; z <= 57; z++) {
    if (Math.hypot(x - 6, y - 6, (z - 53) * 0.9) <= 2.6) m.set(x, y, z, 0x6a1a20); // the dome, unlit (scene.js lights it)
  }
  rod(m, [6, 6, 0], [6, 6, 8], 0.6, STEEL);
  return m.done();
}
// the LED tower blinks red and green on its own beat
function ledGlow(ctx, x, y, t, p) {
  const red = (t * 0.9 + p.x * 0.37) % 2 < 1, c = red ? 0xff3040 : 0x30ff70;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y - LED_TOP + 2, 8, 5, red ? 0x801018 : 0x108038); drawDisc(ctx, x, y - LED_TOP + 2, 3, 12, c); ctx.restore();
}

// The theme's props (src/kit/api.js): the painter turns the baker's stacks into capacitors and its beacons into LED towers.
export const PROPS = {
  capacitor: { model: capacitorModel, top: CAPACITOR_TOP },
  ledTower: { model: ledTowerModel, top: LED_TOP, glow: ledGlow },
};
