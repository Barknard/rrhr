import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Hog & Hitch damage. Chars: the bike (all 7 lean sprites) and the sidecar tub. Not the frame (thin tubes), the gunner
// (a person: a blackened rider reads as a silhouette, not a burn) or the wheels. Smoke rises from the bike's engine.
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md), on the sidecar (a single sprite: a damaged copy
// of the bike would be 7 leaning bodies): its nose smashed open (the chrome cone gone, a dark torn hole), the outer side
// panel ripped loose and hanging open from its top edge, swinging, and bare metal where hits land. The bike, the
// gunner and the wheels are untouched.
//
// Sidecar coordinates (src/cars/rigs/hogHitch.js): box 24 x 11 x 12, x = 0 tail .. 23 nose, y = 0 the bike's side ..
// 10 the outer side, z up. A torpedo tub x 1..22, half-width up to 5 (y 0..10), z 3..9; the open cockpit (leather) x 7..15
// at z 8, the gunner stands in it; a chrome bumper rail along y 0 at z 6, x 4..16; chrome nose cone x 20..22, y 4..6, z 9;
// the wheel strut at x 12, y 10.
const ORG = 0xff8a1e, ORG_L = 0xffc070, ORG_D = 0xa04a08, CHROME = 0xd2d8e2;
const PAINT = new Set([ORG, ORG_L, ORG_D]);
const isPaint = v => PAINT.has(v.c);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 101, scale: 3.5, grain: 0.2, hot: [{ at: [19, 5, 6], r: 5, k: 0.45 }, { at: [3, 1, 6], r: 4, k: 0.3 }] });
const panel = v => v.y >= 9 && v.x >= 6 && v.x <= 15 && v.z >= 3 && v.z <= 7;

// bare metal in one flat grey (little rust: the shared strip's rust speckle reads as dirt at game size)
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [0, -5],
  char: { bike: {}, sidecar: {} },
  built: {
    set: 'sidecar',
    tilt: false,
    stages: {
      2: [
        // behind the outer side panel (it tears off below): the dark inside, the frame edges bare
        { colour: v => v.y === 8 && v.x >= 6 && v.x <= 15 && v.z >= 3 && v.z <= 7, to: CAVITY },
        { colour: v => v.y >= 8 && (v.x === 5 || v.x === 16) && v.z >= 3 && v.z <= 7, to: BARE.mid },
        // the nose smashed open
        { remove: v => v.x >= 17 && (v.x - 17) + h3(v.x, v.y, v.z, 102) * 2.5 >= 1.5,
          inside: v => (v.z >= 9 || v.z <= 3 || Math.abs(v.y - 5) >= 4 ? bareColour(v, 103, 0.05) : CAVITY) },
        bare(v => impact(v) < 0.24, isPaint, 104),
      ],
    },
    // the outer side panel, ripped loose at the bottom, hanging open from its top edge
    hang: {
      from: 2, part: panel,
      pivot: [10, 10, 8], angles: [20, 38, 56],
      tear: v => (v.z === 7 && h3(v.x, v.y, v.z, 105) < 0.6 ? BARE.lit : null), // bare where it tore along the top
    },
  },
};
