import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, rotate, BARE, CAVITY } from './edits.js';

// Hellwheel damage. Chars: the pod (all 7 lean sprites, one ranking, so the scorch only slides a voxel as it leans).
// Not the ring (a spinner: tread and spokes in motion blur).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md), on the pod: it is nearly all wheel, and the pod
// is the only part that can carry damage, so the damage is small: the canopy smashed in (a dark hole in the top, seen
// from every heading), the left pontoon's front torn open and the right one's tail punched in, the nose cannon bent down (its lamp still lit, lower), the
// tail fin snapped, bare metal where it hits. The pod leans through 7 sprites, so the damaged pod is built once on the
// level sprite and leaned the same way (built.variants), at 3 of the 7 leans (all 7 would be 2 MB): a damaged pod
// swings in coarser steps. No hanging part (nothing on the pod to hang).
//
// Pod coordinates: the level sprite (variant 3) of src/cars/rigs/hellwheel.js, box 41 x 15 x 19 (the rig's own
// coordinates + 9 in x, + 1 in y), x = 0 tail .. 40 nose, y = 0 left .. 14 right, z up. Pod x 12..27, side walls (the
// pontoons, with number roundels at x ~20) at y 1 and 13, z 6..16 around the bearing at (19.5, 7, 11); canopy glass
// x 18..24, y 4..10, z 16; nose cannon x 26..36 along y 7, z 10, its red band x 33..34 and lamp x 37..39; tail fin
// from (12, 7, 13) up to (10, 7, 17).
const YEL = 0xf4c21b, YEL_L = 0xffe27a, YEL_D = 0x9a7408, BLK = 0x18161e;
const PAINT = new Set([YEL, YEL_L, YEL_D]);
const isPaint = v => PAINT.has(v.c);
const PIVOT = [19.5, 7, 11], LEAN = 0.14; // hellwheel.js podModel: pitch (v - 3) * 0.14 about the bearing
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 111, scale: 3.5, grain: 0.2, hot: [{ at: [27, 3, 9], r: 5, k: 0.4 }, { at: [20, 7, 6], r: 5, k: 0.35 }] });
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [-3, 0],
  char: { pod: {} },
  built: {
    set: 'pod',
    tilt: false,
    variants: { from: 3, bake: [1, 3, 5], make: (m, v) => rotate(m, { pitch: (v - 3) * LEAN, pivot: PIVOT }) }, // 3 of the 7 leans (budget)
    stages: {
      2: [
        // the canopy smashed in: a dark hole, its frame bare
        { remove: v => v.z >= 15 && v.x >= 17 && v.x <= 25 && v.y >= 3 && v.y <= 11 && (v.m === 'glass' || v.z === 15 || v.c === BLK) && h3(v.x, v.y, v.z, 112) < 0.9,
          inside: v => (v.z >= 15 ? bareColour(v, 113, 0.04) : CAVITY) },
        // the left pontoon's front torn open
        { remove: v => v.y <= 2 && v.x >= 22 && v.x <= 27 && v.z >= 8 && v.z <= 14 && (v.x - 22) * 0.4 + Math.abs(v.z - 11) * 0.3 + h3(v.x, v.y, v.z, 114) < 2.2,
          inside: v => (v.y <= 2 ? bareColour(v, 115, 0.04) : CAVITY) },
        // the right pontoon's tail end punched in (a smaller hole, so the right side is not clean either)
        { remove: v => v.y >= 12 && v.x >= 12 && v.x <= 16 && v.z >= 8 && v.z <= 13 && Math.hypot(v.x - 14, v.z - 10.5) + h3(v.x, v.y, v.z, 117) * 0.8 < 2.6,
          inside: v => (v.y >= 12 ? bareColour(v, 118, 0.04) : CAVITY) },
        // the nose cannon bent down past the red band, the bend bare; the lamp stays lit
        { move: v => v.x >= 30 && v.y >= 5 && v.y <= 9 && v.z >= 8 && v.z <= 12, to: v => [v.x, v.y, v.z - Math.floor((v.x - 29) * 0.4)] },
        { colour: v => (v.x === 29 || v.x === 30) && v.m === 'chrome' && v.z >= 10, to: BARE.lit },
        // the tail fin snapped
        { remove: v => v.c === BLK && v.x <= 11 && v.z >= 15, inside: () => null },
        bare(v => impact(v) < 0.22, isPaint, 116),
      ],
    },
  },
};
