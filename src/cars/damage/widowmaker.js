import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Widowmaker damage. Chars: the hull. Not the eight legs (thin, animated through 12 gait sprites: noise on them would
// shimmer as they walk). Smoke rises from the abdomen.
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md): the stinger broken at its root and knocked over
// to the left, hanging there and swinging (the stump stays, torn bare); the abdomen's back torn open (a dark wound with
// the green glow of its innards, seen from every heading); a gash along the right flank; the cockpit bubble cracked
// open; bare metal on the jaws and flanks where hits land. The legs are untouched.
//
// Hull coordinates (src/cars/rigs/widowmaker.js): box 36 x 16 x 26, x = 0 tail .. 35 nose, y = 0 left .. 15 right, z up.
// Abdomen x 2..33, half-width up to 7 (y 1..14), top hz(x) up to z 8, belly z 0..1; side vents at y 2 and 13, z 3;
// cockpit bubble x 20..27, y 5..10, z 8..10; eyes x 33; mandibles x 34..35, z 3..4. The stinger: a 1-voxel-wide arc at
// y 7..8 from the tail (x 3, z 7) up to z 24 at x ~16 and forward to a ball and a chrome cannon at x ~24..31, z 16..21.
const GRN = 0x2fbf73, GRN_L = 0x6cf0a4, GRN_D = 0x166b3e, BLK = 0x16141c, VENT = 0x7dffb8, CHROME = 0xc9cfd9;
const PAINT = new Set([GRN, GRN_L, GRN_D]);
const isPaint = v => PAINT.has(v.c);
const hz = x => { const k = (x - 2) / 31; return Math.round(3 + 5 * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.1))); }; // widowmaker.js hull()
// the stinger: everything above the abdomen's top on the spine, not the cockpit glass
const isStinger = v => v.y >= 5 && v.y <= 10 && v.z > hz(v.x) && v.m !== 'glass' && v.z >= 9;
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 81, scale: 4, grain: 0.2, hot: [{ at: [34, 8, 4], r: 7, k: 0.45 }, { at: [18, 14, 4], r: 7, k: 0.3 }, { at: [12, 1, 4], r: 7, k: 0.3 }] });
const wound = v => Math.hypot((v.x - 11) / 5.2, (v.y - 7.5) / 3.8) + h3(v.x, v.y, 0, 82) * 0.35 < 1.05;

// bare metal in one flat grey (little rust: the shared strip's rust speckle reads as dirt at game size)
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [-8, 0],
  char: { hull: {} },
  built: {
    set: 'hull',
    tilt: false,
    stages: {
      2: [
        // the abdomen's back torn open: dark, the innards glowing, a bare torn rim
        { remove: v => v.z >= hz(v.x) - 1 && v.z <= hz(v.x) && wound(v) && !isStinger(v), inside: v => (v.z >= hz(v.x) - 1 ? bareColour(v, 83, 0.06) : (v.x + v.y) % 3 === 0 ? VENT : CAVITY) },
        { colour: v => wound(v) && v.z === hz(v.x) - 2 && (v.x + v.y) % 2 === 0, to: VENT, m: 'emit' },
        // a gash along the right flank
        { remove: v => v.y >= 12 && v.x >= 14 && v.x <= 23 && v.z >= 3 && v.z <= 5 && Math.abs(v.z - (3.5 + (v.x - 14) * 0.18)) < 1 + h3(v.x, 0, v.z, 84) * 0.6,
          inside: v => (v.y >= 13 ? bareColour(v, 85, 0.06) : (v.x & 1 ? VENT : CAVITY)) },
        // the cockpit bubble cracked open on its left
        { remove: v => v.m === 'glass' && v.y <= 7 && h3(v.x, v.y, v.z, 86) < 0.6, inside: () => CAVITY },
        bare(v => impact(v) < 0.26, isPaint, 87),
      ],
    },
    // the stinger, broken at its root, knocked over to the left and hanging there
    hang: {
      from: 2, part: isStinger,
      pivot: [4, 7, 9], angles: [18, 32], // two sprites: the stinger is big (0.31 MB a sprite)
      tear: v => (v.z <= 10 && v.x <= 6 ? BARE.lit : null),
    },
  },
};
