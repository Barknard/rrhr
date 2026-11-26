import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, scrape, h3, BARE, CAVITY } from './edits.js';

// Last Ride damage. Pass 1 chars the hearse body (engine under the long bonnet) and the coffin, not the wheels. The
// paint is near black, so it burns to ash (a char lighter than its paint) with embers, instead of to black.
// Pass 2, built damage on the body only (the coffin is its own set of two lid sprites: it keeps its pass 1 char). On
// black paint contrast is everything, so the wounds are bright: bare steel, glowing metal, the purple lining. From
// stage 2: the left side panel of the butterfly bonnet torn loose, hanging from the bonnet's top edge and flapping on
// anim.swing over an engine bay with red-hot headers and a chrome rocker cover; the roof of the coach torn open on the
// purple velvet lining; the tail (rear-ended) and the nose ground to bare metal; a bright gouge down the right flank.
//
// Body coordinates (src/cars/rigs/lastRide.js): box 44 x 20 x 18, x = 2 tail .. 42 grille, y = 2 left .. 17 right.
// Bonnet x 27..41, top z 8, the chrome blower on it x 30..36; the coach x 14..26, roof z 13, curtained windows
// x 15..26 at z 9..12 on both sides; the open bed x 2..13 (walls to z 6) where the coffin rides; chrome side pipes
// y 0..2 / 17..19 at z 2..4 under the doors; chrome beltline at z 5 on even x.
const BLK = 0x1c1824, BLK_L = 0x3a3346, PURP = 0x6a3a9a, CHROME = 0xd2d8e2;
const VELVET = 0xa45ad8, VELVET_D = 0x6e3496, STEEL = 0x7d8494, DSTEEL = 0x454a57, HOT = 0xff6a1a, GLOW = 0xffb040;
const isPaint = v => v.c === BLK || v.c === BLK_L;
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 61, scale: 3.5, grain: 0.25, hot: [{ at: [2, 10, 4], r: 8, k: 0.6 }, { at: [42, 10, 5], r: 6, k: 0.4 }, { at: [20, 17, 5], r: 8, k: 0.35 }] });

// the coach's left side panel (the curtained window and the door under it): x 15..25, two voxels deep (y 2..3),
// z 4..12 under the roof's edge (z 13); not the side pipe (z 3)
const isPanel = v => v.x >= 15 && v.x <= 25 && v.y >= 2 && v.y <= 3 && v.z >= 4 && v.z <= 12;
// behind it, the coach's insides: the purple velvet lining, pleated
const coach = v => v.x >= 15 && v.x <= 25 && v.y >= 4 && v.y <= 5 && v.z >= 4 && v.z <= 12;
const velvet = v => ((v.x + v.z) % 3 === 0 ? VELVET_D : VELVET);
// the roof torn open over the coach, ragged
const roofHole = v => v.z >= 12 && v.x >= 16 && v.x <= 24 && v.y >= 5 && v.y <= 14 &&
  ((v.x > 17 && v.x < 23 && v.y > 6 && v.y < 13) || h3(v.x, v.y, 0, 62) < 0.5);
// the bonnet's right side burst open beside the blower, the headers glowing red-hot in it
const bonnetHole = v => v.x >= 28 && v.x <= 39 && v.y >= 14 && v.y <= 17 && v.z >= 7 && (v.x > 29 && v.x < 38 || h3(v.x, v.y, v.z, 68) < 0.5);
const headers = [];
for (let x = 29; x <= 38; x++) for (const y of [14, 15, 16, 17]) headers.push([x, y, x % 3 === 1 && y > 14 ? 7 : 6, x % 3 === 0 ? DSTEEL : (x + y) & 1 ? GLOW : HOT, x % 3 === 0 ? undefined : 'emit']);

export default {
  engine: [14, 0],
  char: { body: {}, coffin: {} },
  tone: 'ash',
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        { remove: coach, inside: v => (v.y <= 3 ? VELVET_D : velvet(v)) },
        { remove: bonnetHole, inside: v => (v.z >= 7 ? bareColour(v, 69, 0.15) : CAVITY) },
        { add: headers },
        { remove: roofHole, inside: v => (v.z === 13 ? bareColour(v, 63, 0.1) : velvet(v)) },
        { bare: v => (v.x <= 6 || v.x >= 40) && impact(v) < 0.34, paint: isPaint, seed: 64 },
        { edit: e => scrape(e, { from: [4, 17, 6], to: [38, 17, 7], width: 1.6, n: [0, 1, 0], seed: 65, density: 0.85 }) }, // a bright gouge down the right flank
        { edit: e => scrape(e, { from: [2, 3, 6], to: [2, 16, 3], width: 1.6, n: [-1, 0, 0], seed: 67, density: 0.8 }) },   // and across the tail
      ],
    },
    // the panel hangs from the roof's edge and swings out; it is lined with velvet inside, torn bright at its edges
    hang: {
      from: 2, part: isPanel, pivot: [20, 2, 13], angles: [-18, -32, -46],
      tear: v => (v.x === 15 || v.x === 25 || v.z === 4 ? (h3(v.x, v.y, v.z, 66) < 0.5 ? BARE.scratch : BARE.lit) : v.y === 3 ? velvet(v) : null),
    },
  },
};
