import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Whirlybird damage. Pass 1 chars the body (cabin, tail boom, mast), not the rotor blades, the pusher prop or the
// wheels.
// Pass 2, built damage on the body: a gyrocopter car lands hard off the pads and takes fire from behind. From stage 2:
// the engine cowling at the back of the pod torn away (the engine shows, its exhaust glowing, right where the smoke
// rises), the bubble canopy smashed in on the right (a dark hole rimmed with bare frame), the nose and the belly's
// leading edge ground to bare metal, and the tail (fin and tailplane) wrenched round on its cracked boom, swinging on
// anim.swing.
//
// Body coordinates (src/cars/rigs/whirlybird.js): box 36 x 14 x 30, x = 12 back .. 32 nose for the pod, y = 1 left ..
// 12 right; the pod's top rises from z 8 at x 13 to z 12 mid-pod; the canopy glass is the pod's front half (x 22..31)
// above z 6; the tail boom runs from (13, 6.5, 6) back to (2, 6.5, 8); the fin x 1..3, y 6..7, z 8..15 (red tip);
// the tailplane x 1..3, y 2..11 at z 8; the rotor mast x 20, z 12..27.
const TEAL = 0x4fe0c8, TEAL_L = 0xa0fff0, TEAL_D = 0x1a7a6a;
const STEEL = 0x7d8494, DSTEEL = 0x454a57, HOT = 0xff6a1a, GLOW = 0xffb040, CHROME = 0xd2d8e2;
const isPaint = v => (v.c === TEAL || v.c === TEAL_L || v.c === TEAL_D) && v.x >= 12;
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 91, scale: 3.5, grain: 0.25, hot: [{ at: [32, 6.5, 5], r: 7, k: 0.55 }, { at: [26, 6.5, 3], r: 8, k: 0.4 }] });

// the cowling: the pod's back, x 13..18, its top three layers, ragged at the front edge
const cowl = v => v.x >= 13 && v.x <= 18 && v.y >= 3 && v.y <= 10 && v.z >= 7 && (v.x < 17 || h3(v.x, v.y, v.z, 92) < 0.5);
// the engine sat in the pod: two cylinders, a crank between, the exhaust glowing red-hot at the back
const engine = [];
for (let x = 13; x <= 18; x++) for (let y = 4; y <= 9; y++) {
  const cyl = (y === 4 || y === 5 || y === 8 || y === 9) && x >= 15;
  engine.push([x, y, 7, x <= 14 ? (y & 1 ? GLOW : HOT) : cyl ? (x & 1 ? CHROME : STEEL) : DSTEEL, x <= 14 ? 'emit' : cyl ? 'chrome' : undefined]);
}
// the canopy smashed in on the right: glass on that side and the roof of it
const smashed = v => v.m === 'glass' && v.y >= 7 && v.x >= 23 && v.x <= 30 && v.z >= 8 && h3(v.x, v.y, v.z, 93) < 0.75;
// the tail: fin, tailplane and the boom's last voxels behind x 5
const isTail = v => v.x <= 4 && v.z >= 6;

export default {
  engine: [-6, 0],
  char: { body: {} },
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        { remove: cowl, inside: v => (v.x === 19 || v.y === 2 || v.y === 11 ? bareColour(v, 94, 0.15) : CAVITY) },
        { add: engine },
        { remove: smashed, inside: () => CAVITY },
        { colour: v => v.c === 0x1f5a7a && v.y >= 7 && v.x >= 22 && v.x <= 31 && v.z >= 7 && h3(v.x, v.y, v.z, 95) < 0.5, to: BARE.lit }, // the bent frame
        { bare: v => v.x >= 27 && impact(v) < 0.3, paint: isPaint, seed: 96 },
      ],
    },
    // the tail, wrenched round on its cracked boom; bare where the boom split
    hang: {
      from: 2, part: isTail, pivot: [3, 6, 8], angles: [40, 58, 76],
      tear: v => (v.x === 4 ? BARE.scratch : null),
    },
  },
};
