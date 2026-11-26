import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Afterburner damage. Pass 1 chars the body (the big blown engine chars first), not the wheels.
// Pass 2, built damage: a jet dragster gets shot up the tail and rams nose first. From stage 2: the turbojet's casing
// torn open along its top (the compressor stages glow white-hot and orange inside, the highest point of the car, so
// it shows from every side), the rear wing torn off its left strut and hanging from the right one, swinging on
// anim.swing, and the needle nose and the flanks ahead of the rear wheels ground to bare metal.
//
// Body coordinates (src/cars/rigs/afterburner.js): box 48 x 14 x 18, x = 2 tail .. 46 nose, y = 2 left .. 11 right
// (narrowing to the nose from x 30), deck z 7 (down to 3 at the nose); cockpit glass x 20..26; the turbojet a chrome
// cylinder along x 3..18 on the back, axis y 6.5 z 11.5, radius 4.6 (z 7..16), the glowing nozzle at x 3, the intake
// at x 18; the rear wing x 0..4 at z 15 (y 0..13), its white lip z 16 at x 0..1, struts at y 1 and 12.
const PINK = 0xff3df0, PINK_L = 0xff9af6, PINK_D = 0x9a1690, WHT = 0xf2eef8;
const DSTEEL = 0x454a57, HOT = 0xff8a1e, WHITE_HOT = 0xffe6a0, EMBER = 0xff4a1a;
const PAINT = new Set([PINK, PINK_L, PINK_D, WHT]);
const isPaint = v => PAINT.has(v.c) && v.z < 15; // not the wing (it hangs)
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 71, scale: 3.5, grain: 0.25, hot: [{ at: [46, 6, 3], r: 9, k: 0.6 }, { at: [26, 2, 5], r: 6, k: 0.3 }, { at: [26, 11, 5], r: 6, k: 0.3 }] });

const jetR = v => Math.hypot(v.y - 6.5, v.z - 11.5);
// the casing torn open along the top: x 7..16, everything above z 12, ragged at the ends and the sides
const casing = v => v.x >= 7 && v.x <= 16 && v.z >= 13 && jetR(v) <= 4.7 &&
  ((v.x > 8 && v.x < 15 && Math.abs(v.y - 6.5) < 3) || h3(v.x, v.y, v.z, 72) < 0.5);
// inside: compressor discs (white-hot every third ring, orange between) and dark blades; the torn rim bare
const turbine = v => {
  if (jetR(v) > 3.6) return bareColour(v, 73, 0.1);
  const blade = (v.x + v.y) % 3 === 0;
  return blade ? DSTEEL : v.x % 3 === 0 ? WHITE_HOT : (v.x + v.y) & 1 ? HOT : EMBER;
};
const isWing = v => v.x <= 4 && v.z >= 15;

export default {
  engine: [-5, 0],
  char: { body: {} },
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        { remove: casing, inside: () => CAVITY },
        // the exposed insides glow: recoloured and made emissive (a glow is what reads on a pink car)
        { edit: e => { for (const v of e.list()) if (v.x >= 7 && v.x <= 16 && v.c === CAVITY && v.z >= 10) { v.c = turbine(v); if (jetR(v) <= 3.6 && v.c !== DSTEEL) v.m = 'emit'; } } },
        { bare: v => v.x >= 36 && impact(v) < 0.26, paint: isPaint, seed: 74 },
        { bare: v => v.x >= 20 && v.x < 36 && impact(v) < 0.17, paint: isPaint, seed: 75 },
      ],
    },
    // the wing, torn off its left strut, hanging from the right one; bare where it broke
    hang: {
      from: 2, part: isWing, pivot: [2, 12, 15], angles: [18, 32, 46],
      tear: v => (v.y <= 2 && h3(v.x, v.y, v.z, 76) < 0.7 ? bareColour(v, 77, 0.1) : null),
    },
  },
};
