import { h3, BARE, CAVITY } from './edits.js';

// Null Halo damage. Chars: the hull. Not the two energy rings (light, not panels).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md). The hull is white and small, and the two rings
// cross it from every heading, so grey bare metal on white read as a grey paint job (the first pass). What reads on
// white is DARK and LIGHT: big black holes with the hull's own cyan light glowing in them, and dark gunmetal where the
// white is torn. So, all of it on the top deck (the camera looks down on it from every heading) and on the outline:
//   - the rear deck blown open: a big ragged black crater over the drive, its rim torn to dark gunmetal, the drive
//     glowing violet-white at the bottom;
//   - a long black gash torn along the right of the deck from the canopy to the crater (seen from every heading);
//   - the nose torn off short (the outline loses its point), the stump black with violet sparks of the drive in it;
//   - the right tail fin snapped off at its root;
//   - the left flank panel ripped loose, hanging open from its top edge and swinging, the glowing conduits behind it.
//
// Hull coordinates (src/cars/rigs/nullHalo.js): box 36 x 16 x 10, x = 0 tail .. 35 nose, y = 0 left .. 15 right, z up.
// A lens-shaped white hull: half-width ~7 amidships (y 1..14), top z 6 amidships falling to the tail and the nose, black
// belly z 0, cyan light strip along the flanks at z 2; black glass canopy x 17..27, y 5..10, z 6..8; violet nose
// stripe x 28.., y 7..8; swept chrome tail fins x 2..7 at y 1 and 14, z 3..8; drive glow x 0, y 6..9.
const CYAN = 0x29e3ff, CHROME = 0xd8e2ec, GLOW = 0xb496ff;
const HOTV = 0xc890ff, HOTV_D = 0x7c4ae0, CORE = 0xf4e8ff; // the drive's light, overloaded: deep on the walls, white at the heart
const GUN = 0x3a3f4a; // torn plating, dark: the contrast against white is the tell
const torn = (v, seed) => (h3(v.x, v.y, v.z, seed) < 0.7 ? GUN : BARE.dark);
// the crater over the drive: an ellipse 13 x 10 across the rear deck, ragged
const crater = v => Math.hypot((v.x - 10) / 6.5, (v.y - 10) / 6) + h3(v.x, v.y, 0, 72) * 0.4 < 1.15;
const core = v => Math.hypot((v.x - 10) / 3, (v.y - 9) / 2.4) < 1;
// the gash along the right of the deck, from the crater's front to the canopy's side
const gash = v => v.x >= 14 && v.x <= 24 && Math.abs(v.y - (10.5 + (v.x - 14) * 0.12)) + h3(v.x, 0, 0, 79) * 0.8 < 1.4;
// the nose torn off short: a ragged slant from the canopy's front out to the tip, deeper on the right
const noseGone = v => v.x >= 27 && (v.x - 27) + (v.y - 4) * 0.35 >= 2 + h3(v.x, v.y, v.z, 74) * 2;
const panel = v => v.x >= 11 && v.x <= 23 && v.y <= 2 && v.z >= 1 && v.z <= 5;

export default {
  engine: [-8, 0],
  // the scorch gathers round the crater (the drive, where the smoke rises) and the torn nose, so the white elsewhere stays
  // white: a black wound on a white hull reads as damage, an even grey as paint
  char: { hull: { hot: [{ at: [10, 7.5, 5], r: 6, k: 0.55 }, { at: [32, 8, 4], r: 4, k: 0.4 }] } },
  built: {
    set: 'hull',
    tilt: false,
    stages: {
      2: [
        // behind the left flank panel (it tears off below): the glowing drive conduits in the dark
        { colour: v => v.x >= 11 && v.x <= 23 && v.y === 3 && v.z >= 1 && v.z <= 5, to: CAVITY },
        { colour: v => v.x >= 11 && v.x <= 23 && v.y === 3 && v.z >= 1 && v.z <= 5 && (v.z === 3 || v.x % 4 === 1), to: CYAN, m: 'emit' },
        // the crater: black down to the belly, its rim torn dark, the core glowing
        // the crater: black, its rim torn dark, the overloaded drive glowing violet-hot in it (violet, not cyan: cyan
        // would melt into the rings crossing it)
        { remove: v => v.z >= 3 && crater(v), inside: v => (v.z >= 4 ? torn(v, 73) : h3(v.x, v.y, v.z, 78) < 0.55 ? HOTV_D : CAVITY) },
        { colour: v => v.z === 2 && crater(v), to: HOTV, m: 'emit' },
        { colour: v => v.z === 2 && core(v), to: CORE, m: 'emit' }, // white-hot at the heart
        { colour: v => v.c === HOTV_D, to: HOTV_D, m: 'emit' },
        // the light strip dead along the right flank, a few lights still sputtering
        { colour: v => v.c === CYAN && v.y >= 9 && v.z === 2 && h3(v.x, v.y, 2, 82) < 0.75, to: CAVITY },
        // the gash, black, its lips dark
        { remove: v => v.z >= 5 && gash(v), inside: v => (v.z >= 5 ? torn(v, 80) : CAVITY) },
        // the nose torn off short: the stump black, violet sparks of the drive in it, the skin around it torn dark
        { remove: v => v.z >= 1 && noseGone(v), inside: v => (v.z >= 5 || v.y <= 4 || v.y >= 11 ? torn(v, 75) : (v.x + v.z) % 3 ? CAVITY : GLOW) },
        { colour: v => v.c === GLOW, to: GLOW, m: 'emit' },
        // the right tail fin snapped off at its root
        { remove: v => v.c === CHROME && v.y === 14 && v.z >= 5, inside: () => null },
      ],
    },
    // the left flank panel, ripped loose, hanging open from its top edge
    hang: {
      from: 2, part: panel,
      pivot: [17, 2, 5], angles: [-30, -50, -70],
      tear: v => (v.z === 1 || v.x === 11 || v.x === 23 ? torn(v, 81) : null),
    },
  },
};
