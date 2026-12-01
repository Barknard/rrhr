import { rawDamage } from '../../render/voxel/damageMask.js';
import { h3, rotate, BARE, CAVITY } from './edits.js';

// Hellwheel damage. Chars: the pod (all 7 lean sprites, one ranking, so the scorch only slides a voxel as it leans).
// Not the ring (a spinner: tread and spokes in motion blur).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md), on the pod: it is nearly all wheel, and the pod
// is the only part that can carry damage. What shows of it at 1x is the two yellow pontoon discs either side of the
// tyre (side on) and their two yellow edges (head and tail on), so the damage goes there, big and dark:
//   - the left pontoon's whole upper half ripped away: a ragged half-disc left, the dark inside of the pod and the
//     bearing showing (side on, the yellow disc is half gone; head on, the left yellow edge is half as tall);
//   - the right pontoon gashed across, a long black tear through its roundel, the lips torn to dark steel, and its
//     front and tail corners crushed in (head and tail on, the right yellow edge shows black ends);
//   - the canopy smashed in (a dark hole in the top, seen from every heading);
//   - the nose cannon bent down (its lamp still lit, lower), the tail fin snapped;
//   - dark bare steel gouged into the yellow where hits land (dark on yellow: light grey on yellow read as paint).
// The pod leans through 7 sprites, so the damaged pod is built once on the level sprite and leaned the same way
// (built.variants), at 3 of the 7 leans (all 7 would be 2 MB): a damaged pod swings in coarser steps. No hanging part
// (variants do not take one).
//
// Pod coordinates: the level sprite (variant 3) of src/cars/rigs/hellwheel.js, box 41 x 15 x 19 (the rig's own
// coordinates + 9 in x, + 1 in y), x = 0 tail .. 40 nose, y = 0 left .. 14 right, z up. Pod x 12..27, side walls (the
// pontoons, with number roundels at x ~20) at y 1 and 13, z 6..16 around the bearing at (19.5, 7, 11); canopy glass
// x 18..24, y 4..10, z 16; nose cannon x 26..36 along y 7, z 10, its red band x 33..34 and lamp x 37..39; tail fin
// from (12, 7, 13) up to (10, 7, 17).
const YEL = 0xf4c21b, YEL_L = 0xffe27a, YEL_D = 0x9a7408, BLK = 0x18161e, ROUNDEL = 0xf2eee4;
const PAINT = new Set([YEL, YEL_L, YEL_D, ROUNDEL]);
const isPaint = v => PAINT.has(v.c);
const PIVOT = [19.5, 7, 11], LEAN = 0.14; // hellwheel.js podModel: pitch (v - 3) * 0.14 about the bearing
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 111, scale: 3.5, grain: 0.2, hot: [{ at: [26, 12, 9], r: 4, k: 0.4 }, { at: [14, 1, 8], r: 4, k: 0.35 }] });
const steel = (v, seed) => (h3(v.x, v.y, v.z, seed) < 0.6 ? BARE.dark : BARE.mid);
const bare = (test, seed) => ({ edit: e => { for (const v of e.list()) if (isPaint(v) && e.exposed(v) && test(v)) { v.c = steel(v, seed); delete v.m; } } });
// the left pontoon's upper half, above a ragged line falling from the nose to the tail
const leftTorn = v => v.y <= 2 && v.x >= 11 && v.x <= 28 && v.z >= 10.5 + (v.x - 20) * 0.15 + h3(v.x, 0, v.z, 114) * 1.6;
// the right pontoon's gash: a band two voxels wide falling from the front top to the tail bottom, through the roundel
const gash = v => v.y >= 12 && Math.abs(v.z - (11 + (v.x - 20) * 0.55)) + h3(v.x, v.y, v.z, 117) * 0.7 < 1.3 && v.x >= 13 && v.x <= 27;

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
          inside: v => (v.z >= 15 ? steel(v, 113) : CAVITY) },
        // the left pontoon's upper half ripped away: the pod's dark inside, its torn edge dark steel
        { remove: leftTorn, inside: v => (v.y <= 2 ? steel(v, 115) : CAVITY) },
        // the right pontoon gashed across
        { remove: gash, inside: v => (v.y >= 12 ? steel(v, 118) : CAVITY) },
        // the right pontoon's front and tail corners crushed in: head and tail on, its yellow edge shows black ends
        { remove: v => v.y >= 11 && (v.x >= 25 || v.x <= 13) && Math.abs(v.z - 11) + h3(v.x, v.y, v.z, 119) * 2 < 4.5, inside: v => (v.y >= 11 ? steel(v, 120) : CAVITY) },
        // the nose cannon bent down past the red band, the bend bare; the lamp stays lit
        { move: v => v.x >= 30 && v.y >= 5 && v.y <= 9 && v.z >= 8 && v.z <= 12, to: v => [v.x, v.y, v.z - Math.floor((v.x - 29) * 0.4)] },
        { colour: v => (v.x === 29 || v.x === 30) && v.m === 'chrome' && v.z >= 10, to: BARE.lit },
        // the tail fin snapped
        { remove: v => v.c === BLK && v.x <= 11 && v.z >= 15, inside: () => null },
        bare(v => impact(v) < 0.2, 116),
      ],
    },
  },
};
