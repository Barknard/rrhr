import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Boneshaker damage. Chars: the body (the bone-pile engine on top chars first). Not the wheels.
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md): the blade's left end bent back and its corner
// torn off, its dark face ground bright where it rams; the left exhaust stack bent over; the rear deck blown open from
// below (a dark hole with a peeled bare rim, seen from every heading); the right front fender torn off over the wheel;
// the rear left corner crushed; the cab's left window wall stove in; the ribcage broken on the left (the two rear
// ribs snapped along the spine, their halves hanging out over the side as one piece, swinging); bare metal along the flanks where side swipes land.
//
// Body coordinates (src/cars/rigs/boneshaker.js): box 42 x 24 x 24, x = 0 tail .. 41 nose, y = 0 left .. 23 right,
// z up. Tub x 3..37, y 3..20, z 2..7 (fenders z 8..9 over the wheels: x 4..13 and 27..36, y < 6 or > 17), frame
// rails z 0..1; cab x 14..24, y 6..17, z 8..12, windscreen x 22..24; ribs (bone arches) at x 13, 16, 19, 22, 25 from
// y 4 to 19, top z 18, spine z 18..19; skull at (33, 11.5, 10); blade x 38..41 over the full width, z 0..10, its
// front face dark steel (the hazard stripes face the truck); stacks x 14, y 5 and 18, z 12..21.
const PUR = 0x8a5ad8, PUR_L = 0xb48bff, PUR_D = 0x4a2a80, DSTEEL = 0x3c4150, BLK = 0x18161e, CHROME = 0xc9cfd9;
const BONE = 0xeee6d0, BONE_D = 0xb8ad90;
const PAINT = new Set([PUR, PUR_L, PUR_D]);
const isPaint = v => PAINT.has(v.c);
const isBone = v => v.c === BONE || v.c === BONE_D;
const isBlade = v => v.x >= 37 && v.z <= 10 && v.c !== CHROME; // not the hydraulic arms
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 41, scale: 4, grain: 0.2, hot: [{ at: [41, 4, 6], r: 9, k: 0.5 }, { at: [12, 3, 6], r: 8, k: 0.3 }, { at: [26, 20, 6], r: 8, k: 0.3 }] });
const rag = (a, b, s, k = 0.55) => h3(a, 0, b, s) < k;
const deckHole = v => v.x >= 4 && v.x <= 11 && v.y >= 7 && v.y <= 15 && Math.hypot((v.x - 7.5) / 4, (v.y - 11) / 4.5) + h3(v.x, v.y, 0, 51) * 0.35 < 1.05;

// the left stack bent over outward and back from z 15: a chrome pipe with its black cap
const stack = [];
for (let i = 0; i <= 8; i++) {
  const t = i / 8, x = Math.round(14 - 3 * t), y = Math.round(5 - 4.5 * t), z = Math.round(15 + 4 * Math.sin(t * 1.6));
  stack.push([x, y, z, i === 8 ? BLK : CHROME, i === 8 ? undefined : 'chrome']);
}

// bare metal in one flat grey (little rust: the shared strip's rust speckle reads as dirt at game size)
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [2, 0],
  char: { body: {} },
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        // the blade's left end bent back by ramming (the further out, the further back) and its top corner torn off
        { remove: v => isBlade(v) && v.y <= 4 && v.z >= 6 + v.y * 0.5 + h3(v.y, 0, v.z, 52) * 1.5, inside: v => (isBlade(v) ? BARE.lit : null) },
        { move: v => isBlade(v) && v.y <= 9, to: v => [v.x - Math.round((10 - v.y) * 0.7), v.y, v.z] },
        // its dark face ground bright where it hits
        bare(v => v.x >= 36 && impact(v) < 0.36, v => v.x >= 36 && v.c === DSTEEL, 43),
        // the rear deck blown open: dark inside, the rim peeled to bare metal
        { remove: v => v.z >= 5 && deckHole(v), inside: v => (v.z >= 6 ? bareColour(v, 53, 0.06) : CAVITY) },
        // the cab's left window wall stove in
        { remove: v => v.y === 6 && v.x >= 15 && v.x <= 22 && v.z >= 8 && v.z <= 11, inside: v => (v.x === 14 || v.x === 23 ? bareColour(v, 44, 0.06) : CAVITY) },
        // the left stack bent over
        { remove: v => v.x === 14 && v.y === 5 && v.z >= 15, inside: () => null },
        { add: stack },
        // the right front fender torn off: a bite out of the tub's corner over the wheel
        { remove: v => v.x >= 27 && v.x <= 36 && v.y >= 16 && v.z >= 4 && (v.y >= 17 || v.z >= 8) && (v.z >= 6 || rag(v.x, v.y, 45, 0.7)),
          inside: v => (v.y <= 16 || v.z <= 4 ? CAVITY : bareColour(v, 46, 0.06)) },
        // the rear left corner crushed
        { remove: v => v.x <= 7 && v.y <= 8 && v.z >= 3 && v.x + (8 - v.y) * 0.6 <= 9 && rag(v.x + v.y, v.z, 47, 0.8), inside: v => bareColour(v, 48, 0.06) },
        // bare metal where side swipes land
        bare(v => impact(v) < 0.28, isPaint, 49),
      ],
    },
    // the two rear ribs (x 13 and 16) snapped along the spine, their left halves and the spine between them fallen out
    // over the side as one piece, hanging from their feet
    hang: {
      from: 2, part: v => isBone(v) && v.x >= 12 && v.x <= 17 && v.y <= 11 && v.z >= 12,
      pivot: [16, 5, 12], angles: [110, 135, 160],
      tear: v => (v.z >= 17 ? BARE.scratch : null),
    },
  },
};
