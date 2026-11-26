import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Null Halo damage. Chars: the hull. Not the two energy rings (light, not panels).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md): a flank panel on the left ripped loose, hanging
// open from its top edge and swinging, the glowing drive conduits bared behind it; a blast hole in the rear deck with
// the cyan core glowing in it (seen from every heading); the nose tip crumpled; the right tail fin snapped off; bare
// metal gouged into the white plating where hits land.
//
// Hull coordinates (src/cars/rigs/nullHalo.js): box 36 x 16 x 10, x = 0 tail .. 35 nose, y = 0 left .. 15 right, z up.
// A lens-shaped white hull: half-width ~7 amidships (y 1..14), top z 6 amidships falling to the tail and the nose, black
// belly z 0, cyan light strip along the flanks at z 2; black glass canopy x 17..27, y 5..10, z 6..8; violet nose
// stripe x 28.., y 7..8; swept chrome tail fins x 2..7 at y 1 and 14, z 3..8; drive glow x 0, y 6..9.
const WHT = 0xe8f4ff, WHT_D = 0xa9bccc, ICE = 0x7fd8ff, CYAN = 0x29e3ff, VIOLET = 0x9a7bff, BLK = 0x101018, CHROME = 0xd8e2ec, GLOW = 0xb496ff;
const PAINT = new Set([WHT, WHT_D, ICE, VIOLET]);
const isPaint = v => PAINT.has(v.c);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 71, scale: 4, grain: 0.2, hot: [{ at: [34, 8, 4], r: 7, k: 0.45 }, { at: [16, 15, 4], r: 7, k: 0.35 }, { at: [9, 1, 4], r: 6, k: 0.25 }] });
const blast = v => Math.hypot((v.x - 9) / 4.6, (v.y - 8.5) / 4) + h3(v.x, v.y, 0, 72) * 0.35 < 1.05;
const core = v => Math.hypot(v.x - 9, v.y - 8.5) < 1.6;
// the nose torn off: a ragged slant from the canopy's front out to the tip, deeper on the right
const noseGone = v => v.x >= 27 && (v.x - 27) + (v.y - 4) * 0.45 >= 3 + h3(v.x, v.y, v.z, 74) * 2;
const panel = v => v.x >= 12 && v.x <= 22 && v.y <= 2 && v.z >= 1 && v.z <= 5;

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
        // behind the left flank panel (it tears off below): the glowing drive conduits in the dark
        { colour: v => v.x >= 12 && v.x <= 22 && v.y === 3 && v.z >= 1 && v.z <= 5, to: CAVITY },
        { colour: v => v.x >= 12 && v.x <= 22 && v.y === 3 && v.z >= 1 && v.z <= 5 && (v.z === 3 || v.x % 4 === 1), to: CYAN, m: 'emit' },
        // a blast hole in the rear deck, the core glowing in it
        { remove: v => v.z >= 3 && blast(v), inside: v => (v.z >= 5 ? bareColour(v, 73, 0) : v.z >= 3 ? BARE.dark : CAVITY) },
        { colour: v => v.z === 2 && core(v), to: CYAN, m: 'emit' },
        // the nose tip crumpled: bare, torn
        { remove: v => v.z >= 1 && noseGone(v), inside: v => (v.z >= 5 || v.y <= 4 || v.y >= 11 ? bareColour(v, 75, 0.06) : (v.x + v.z) % 3 ? CAVITY : GLOW) },
        { colour: v => v.c === GLOW, to: GLOW, m: 'emit' },
        // the right tail fin snapped off at its root
        { remove: v => v.c === CHROME && v.y === 14 && v.z >= 5, inside: () => null },
        bare(v => impact(v) < 0.3, isPaint, 76),
      ],
    },
    // the left flank panel, ripped loose, hanging open from its top edge
    hang: {
      from: 2, part: panel,
      pivot: [17, 2, 5], angles: [-25, -45, -65],
      tear: v => (v.z === 1 || v.x === 12 || v.x === 22 ? bareColour(v, 77, 0.06) : null),
    },
  },
};
