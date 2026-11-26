import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Skimmer damage. Chars: the hull. Not the rubber skirt (4 animated sprites) or the fan (a spinner).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md): the bow's left corner torn away (rammed), the
// cabin's left wall and a corner of its roof caved in (the dark cabin shows), the rear deck blown open over the lift
// engine (a dark hole with a glowing core, seen from every heading), a rudder snapped off, bare metal where hits land
// (the bow, the flanks), and the left fan-duct strut torn off its top mount, hanging out from its foot and swinging.
//
// Hull coordinates (src/cars/rigs/skimmer.js): box 38 x 22 x 16, x = 0 tail .. 37 nose, y = 0 left .. 21 right, z up.
// Deck x 2..35, y 2..19 (rounded corners, radius 5), z 3..6, white racing stripe y 9..12 on top; cabin x 18..30, y 6..15,
// z 7..11 (z 7..9 forward of x 26), glass on its front and roof; fan-duct struts x 2..7 at y 3 and 18, z 7..13 (black,
// a yellow top); rudders x 0..2 at y 8 and 13, z 7..12; the fan (its own set) sits between the struts.
const BLU = 0x3aa8ff, BLU_L = 0x8fd0ff, BLU_D = 0x1a5a9c, WHT = 0xeef2f6, BLK = 0x16141c, DSTEEL = 0x454a57, EMBER = 0xff7a1e, EMBER_D = 0xc8401a;
const PAINT = new Set([BLU, BLU_L, BLU_D, WHT]);
const isPaint = v => PAINT.has(v.c);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 61, scale: 4, grain: 0.2, hot: [{ at: [36, 4, 5], r: 9, k: 0.5 }, { at: [20, 2, 5], r: 7, k: 0.3 }, { at: [14, 19, 5], r: 7, k: 0.3 }] });
const deckHole = v => Math.hypot((v.x - 14) / 3.6, (v.y - 15.5) / 3.4) + h3(v.x, v.y, 0, 62) * 0.35 < 1.05;
// the bow's left quarter torn up: a ragged diagonal edge from the cabin's front corner out to the left flank
const bite = v => v.x >= 26 && v.y <= 9 && (v.x - 26) * 0.75 + (9 - v.y) >= 4.5 + h3(v.x, v.y, 0, 63) * 2.2;

// the lift engine under the blown deck: a dark block with a glowing core
const engine = [];
for (let x = 12; x <= 16; x++) for (let y = 13; y <= 18; y++) engine.push([x, y, 3, (x + y) & 1 ? DSTEEL : BLK]);
for (const [x, y] of [[14, 15], [13, 15], [14, 16], [15, 14], [14, 14]]) engine.push([x, y, 4, (x + y) & 1 ? EMBER : EMBER_D, 'emit']);

// bare metal in one flat grey (little rust: the shared strip's rust speckle reads as dirt at game size)
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [-9, 0],
  char: { hull: {} },
  built: {
    set: 'hull',
    tilt: false,
    stages: {
      2: [
        // the bow's left corner torn away: dark inside, a bare torn rim
        { remove: v => v.z >= 4 && bite(v), inside: v => (v.z >= 5 ? bareColour(v, 64, 0.06) : v.x % 3 === 0 || v.y === 5 ? BARE.dark : CAVITY) }, // the deck's frame under it
        // a gash torn along the right flank
        { remove: v => v.y >= 18 && v.x >= 17 && v.x <= 29 && v.z >= 4 && v.z <= 5 && h3(v.x, 0, v.z, 69) < 0.8, inside: v => (v.y >= 19 ? bareColour(v, 70, 0.06) : CAVITY) },
        // the cabin's left wall and the roof's left rear corner caved in
        { remove: v => v.x >= 18 && v.x <= 25 && v.y <= 7 && v.z >= 7 && (v.y === 6 || (v.z >= 10 && v.x <= 23)) && h3(v.x, v.y, v.z, 65) < 0.85,
          inside: v => (v.c === WHT && (v.x === 17 || v.x === 26 || v.z === 11) ? bareColour(v, 66, 0.06) : CAVITY) },
        // the rear deck blown open over the lift engine
        { remove: v => v.z >= 4 && deckHole(v), inside: v => (v.z >= 5 ? bareColour(v, 67, 0.06) : CAVITY) },
        { add: engine },
        // the left strut thickened on its inner face, so the hanging plate keeps its shape at every swing angle
        { add: [2, 3, 4, 5, 6, 7].flatMap(x => [8, 9, 10, 11, 12].map(z => [x, 4, z, 0x16141c])) },
        // the right rudder snapped off
        { remove: v => v.x <= 2 && v.y === 13 && v.z >= 9, inside: () => null },
        bare(v => impact(v) < 0.3, isPaint, 68),
      ],
    },
    // the left fan-duct strut, torn off its top mount, hanging out from its foot
    hang: {
      from: 2, part: v => (v.y === 3 || v.y === 4) && v.x >= 2 && v.x <= 7 && v.z >= 8,
      pivot: [4, 3, 8], angles: [25, 45, 65],
      tear: v => (v.z === 8 ? BARE.lit : null),
    },
  },
};
