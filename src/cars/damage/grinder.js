import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Grinder damage: the worked example of both passes (see docs/cars/ADDING-CAR-DAMAGE.md).
// Pass 1, the scorch: chars the body (blower and exhaust stacks first). Not the wheels or the saw (spinners).
// Pass 2, built damage, trimmed to what reads at game size (docs/research/car-looks: the silhouette and the grey
// patches read at 1x; the 1-voxel dents, scrapes, cracked lamps and crazed glass did not, so they are left out) and to
// the budget (about 1 MB: one damaged body and a hanging part with 3 swing sprites; a second body would not fit). From
// stage 2 on: the left door torn off (light frame tubes over the dark cockpit side), the bumper bent, the bonnet gone
// (the saw motor, belt and radiator show), the right front fender gone, the canopy smashed, bare metal where hits land
// (the nose ground off by ramming), and the rear wing torn off its left strut, hanging from the right one and swinging
// with anim.swing. Stage 3 adds the heavy char and the fire on top of it. Stage 1 is the scorch and the wisp only.
//
// Body coordinates (src/cars/rigs/grinder.js): box 40 x 22 x 18, x = 0 tail .. 39 nose, y = 0 left .. 21 right
// (facing the nose), z up. Shell x 3..35, y 5..16; top z(x) = 11 down to 5 at the nose; hazard hood x 24..34;
// cockpit x 12..19; blower x 4..8 on the rear deck; wing x 0..2 at z 15.
const RED = 0xe0442a, RED_L = 0xff7a50, RED_D = 0x8e2214, YEL = 0xf0bd2a, BLK = 0x1e1b24, WHITE = 0xece8e2;
const STEEL = 0x8890a0, DSTEEL = 0x454a57, CHROME = 0xc9cfd9;
const top = x => Math.round(11 - Math.max(0, x - 8) * 0.24); // grinder.js top()
const PAINT = new Set([RED, RED_L, RED_D, YEL, WHITE]);
const isPaint = v => PAINT.has(v.c) || (v.c === BLK && v.x >= 24 && v.x <= 34 && v.z >= top(v.x)); // + the hood's stripes
// where this car takes hits: the saw nose (rams), the flanks (side swipes)
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 31, scale: 4, grain: 0.2, hot: [{ at: [37, 11, 4], r: 10, k: 0.55 }, { at: [21, 17, 7], r: 7, k: 0.3 }, { at: [21, 4, 7], r: 7, k: 0.3 }] });

// what the torn-off door leaves: a bare torn edge, two frame rails and a brace, the dark cockpit side
const doorHole = v => (v.y <= 6 ? bareColour(v, 21, 0.3) : v.z === 6 || v.z === 9 || v.x - 15 === v.z - 5 || v.x - 16 === v.z - 5 ? STEEL : CAVITY);
const rag = (x, z) => h3(x, 0, z, 22) < 0.6;
const ragHood = (x, y) => (x > 25 && x < 33 && y > 7 && y < 14) || h3(x, y, 0, 32) < 0.55;
const isWing = v => v.x <= 2 && (v.z === 15 || ((v.y === 3 || v.y === 18) && v.z >= 13));

const motor = [];
for (let x = 28; x <= 31; x++) for (let y = 9; y <= 12; y++) motor.push([x, y, top(x) - 1, (x + y) & 1 ? CHROME : STEEL, 'chrome']);
for (let x = 32; x <= 34; x++) for (const y of [10, 11]) motor.push([x, y, top(x) - 1, BLK]);  // the belt
for (let y = 8; y <= 13; y++) motor.push([26, y, top(26) - 1, y & 1 ? BLK : DSTEEL]);           // the radiator

export default {
  engine: [-13.5, 0], // the blower on the rear deck
  char: { body: { grain: 0.1, hot: [{ at: [3, 5, 15], r: 4, k: 0.3 }, { at: [3, 16, 15], r: 4, k: 0.3 }, { at: [20, 6, 8], r: 5, k: 0.25 }] } },
  built: {
    set: 'body',
    tilt: false, // the damaged bodies are drawn level (see the doc: memory)
    stages: {
      2: [
        { remove: v => v.y <= 6 && v.x >= 15 && v.x <= 25 && v.z >= 5 && v.z <= top(v.x) - 1 && ((v.x > 15 && v.x < 25 && v.z > 5 && v.z < top(v.x) - 1) || rag(v.x, v.z)), inside: doorHole },
        { move: v => v.x >= 36 && v.z <= 4 && !(v.y >= 10 && v.y <= 11 && v.z === 5),
          to: v => (v.y <= 8 ? [v.x - (9 - v.y), v.y + (v.y <= 6 ? 1 : 0), v.z + (v.y === 6 ? 1 : 0)] : v.y >= 13 ? [v.x, v.y, v.z - 1] : [v.x, v.y, v.z]) },
        { bare: v => v.x >= 31 && impact(v) < 0.3, paint: isPaint, seed: 27 },
        { remove: v => v.x >= 25 && v.x <= 33 && v.y >= 7 && v.y <= 14 && v.z >= top(v.x) - 1 && ragHood(v.x, v.y),
          inside: v => (v.y === 7 || v.y === 14 ? DSTEEL : v.z < top(v.x) - 1 ? CAVITY : bareColour(v, 33, 0.3)) },
        { add: motor },
        { remove: v => v.x >= 29 && v.x <= 33 && v.y >= 17 && v.z === 9, inside: () => null }, // right front fender plate
        { remove: v => v.m === 'glass' && h3(v.x, v.y, v.z, 34) < 0.45, inside: () => CAVITY },  // canopy smashed through
        { bare: v => impact(v) < 0.2, paint: isPaint, seed: 35 },
      ],
    },
    // the rear wing, torn off its left strut, hanging from the right one; bare where it broke
    hang: {
      from: 2, part: isWing, pivot: [1, 14, 15], angles: [20, 38, 56],
      tear: v => (v.y === 7 || v.y === 8 ? BARE.dark : v.y <= 4 && v.z === 15 && h3(v.x, v.y, v.z, 36) < 0.6 ? bareColour(v, 37, 0.2) : null),
    },
  },
};
