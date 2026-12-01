import { rawDamage } from '../../render/voxel/damageMask.js';
import { shade } from '../../render/voxel/color.js';
import { h3, BARE, CAVITY } from './edits.js';

// Hog & Hitch damage. Chars: the bike (all 7 lean sprites) and the sidecar tub. Not the frame (thin tubes), the gunner
// (a person: a blackened rider reads as a silhouette, not a burn) or the wheels. Smoke rises from the bike's engine.
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md), on the sidecar (a single sprite: a damaged copy
// of the bike would be 7 leaning bodies). The sidecar is the vehicle's one big block of orange, so the damage takes
// whole shapes out of it rather than spotting it:
//   - its nose torn off: the front third of the torpedo gone (the outline loses its point from every heading), the
//     stump a black hole with torn bright steel round its lip;
//   - the whole tub sagging toward its outer side, as if the wheel strut gave way (a slant from every heading);
//   - the outer side panel ripped loose and hanging open from its top edge, swinging, the dark inside behind it;
//   - the top rim round the cockpit (the camera looks down on it from every heading) and the tail gouged to bright
//     bare steel where hits land (light grey on orange).
// The bike, the gunner and the wheels are untouched.
//
// Sidecar coordinates (src/cars/rigs/hogHitch.js): box 24 x 11 x 12, x = 0 tail .. 23 nose, y = 0 the bike's side ..
// 10 the outer side, z up. A torpedo tub x 1..22, half-width up to 5 (y 0..10), z 3..9; the open cockpit (leather) x 7..15
// at z 8, the gunner stands in it; a chrome bumper rail along y 0 at z 6, x 4..16; chrome nose cone x 20..22, y 4..6, z 9;
// the wheel strut at x 12, y 10.
const ORG = 0xff8a1e, ORG_L = 0xffc070, ORG_D = 0xa04a08;
const PAINT = new Set([ORG, ORG_L, ORG_D]);
const isPaint = v => PAINT.has(v.c);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 101, scale: 3, grain: 0.2, hot: [{ at: [15, 8, 9], r: 4, k: 0.45 }, { at: [3, 2, 8], r: 4, k: 0.4 }, { at: [8, 1, 9], r: 3, k: 0.3 }] });
const soot = v => rawDamage(v.x, v.y, v.z, { seed: 106, scale: 3, grain: 0.15 });
const steel = (v, seed) => { const r = h3(v.x, v.y, v.z, seed); return r < 0.45 ? BARE.scratch : r < 0.85 ? BARE.lit : BARE.mid; };
// the nose torn off: everything forward of a ragged line at about x 16, raked back toward the top
const noseGone = v => v.x >= 16 + (9 - v.z) * -0.25 + h3(v.x, v.y, v.z, 102) * 2.2;
// the tub sags toward its outer side (the wheel strut gave way): each voxel drops by drop(y), 0 at the bike's side to
// 3 at the outer side, so the sidecar lists from every heading (head and tail on most)
const drop = y => Math.round(y * 0.25);
export const sag = drop; // the tests undo it to compare with the fresh tub
// the panel, where it is after the sag (the hang is cut from the finished body)
const panel = v => v.y >= 9 && v.x >= 4 && v.x <= 14 && v.z >= 3 - drop(v.y) && v.z <= 7 - drop(v.y);

export default {
  engine: [0, -5],
  char: { bike: {}, sidecar: {} },
  built: {
    set: 'sidecar',
    tilt: false,
    stages: {
      2: [
        // behind the outer side panel (it tears off below): the dark inside, the frame edges bare
        { colour: v => v.y === 8 && v.x >= 4 && v.x <= 14 && v.z >= 3 && v.z <= 7, to: CAVITY },
        { colour: v => v.y >= 8 && (v.x === 3 || v.x === 15) && v.z >= 3 && v.z <= 7, to: BARE.lit },
        // the nose torn off: a black stump, bright torn steel round its lip
        { remove: noseGone, inside: v => (v.z >= 9 || v.z <= 3 || v.y <= 1 || v.y >= 9 ? steel(v, 103) : CAVITY) },
        { edit: e => { for (const v of e.list()) if (isPaint(v) && e.exposed(v) && impact(v) < 0.24) { v.c = steel(v, 104); delete v.m; } } },
        // the sag, last: everything above lands where it was, lower toward the outer side
        { move: () => true, to: v => [v.x, v.y, v.z - drop(v.y)] },
        // moved voxels never take the char pass (only voxels still where they were do), so the sagged tub carries
        // its own soot, baked in: dark blotches over about a third of the paint
        { edit: e => { for (const v of e.list()) if (isPaint(v) && e.exposed(v) && soot(v) < 0.46) v.c = shade(v.c, 0.3); } },
      ],
    },
    // the outer side panel, ripped loose at the bottom, hanging open from its top edge
    hang: {
      from: 2, part: panel,
      pivot: [9, 10, 5], angles: [25, 45, 65],
      tear: v => (v.z === 7 - drop(v.y) && h3(v.x, v.y, v.z, 105) < 0.6 ? BARE.lit : null), // bare where it tore along the top
    },
  },
};
