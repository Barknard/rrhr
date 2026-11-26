import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Rattler damage. Pass 1 chars the cab (engine under the bonnet, at the front) and both trailers, not the wheels.
// Pass 2, built damage on the cab only: the format edits one single-variant set, and the trailers are one set of two
// variants drawn through their own pose, so they keep their pass 1 char. A road train rams nose first and gets
// side-swiped. From stage 2: the bonnet's left half torn away (the engine shows: a dark block, a chrome rocker cover
// and red-hot exhaust headers), the nose and the bonnet's front edge ground to bare metal, a bare gouge down the
// right flank, and the right smokestack snapped at roof height and bent out over the side, swinging on anim.swing.
//
// Cab coordinates (src/cars/rigs/rattler.js): box 28 x 20 x 24, x = 0 tail .. 27 grille, y = 2 left .. 17 right.
// Bonnet x 14..26, top z 9 (down to 6 at the nose from x 24); cab + sleeper x 3..13, roof z 18 (sleeper 15);
// windscreen x 13, z 12..16; chrome stacks x 10..11 at y 0..1 and 17..18, z 4..23; chrome fuel tanks y 1 / 18, z 3..6.
const RED = 0xd6352f, RED_L = 0xff6a5a, RED_D = 0x7a1612, CHROME = 0xd2d8e2;
const STEEL = 0x7d8494, DSTEEL = 0x454a57, HOT = 0xff6a1a, GLOW = 0xffb040;
const PAINT = new Set([RED, RED_L, RED_D]);
const isPaint = v => PAINT.has(v.c);
const top = x => 9 - (x > 23 ? x - 23 : 0);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 51, scale: 3.5, grain: 0.25, hot: [{ at: [27, 10, 6], r: 8, k: 0.6 }, { at: [9, 18, 7], r: 7, k: 0.35 }] });

// the torn bonnet: the left half, its top two layers and the left side wall down to z 5, ragged at the edges
const rag = (x, y, z) => h3(x, y, z, 52) < 0.55;
const inBonnet = v => v.x >= 15 && v.x <= 25 && v.y >= 2 && v.y <= 9;
const torn = v => inBonnet(v) && ((v.z >= top(v.x) - 1 && (v.y < 9 && v.x > 15 && v.x < 25 || rag(v.x, v.y, v.z))) || (v.y <= 3 && v.z >= 5 && v.x > 15 && v.x < 25));
// what shows under it, one layer down: the engine block, a chrome rocker cover, the headers glowing along the left
const engine = [];
for (let x = 16; x <= 24; x++) {
  const z = top(x) - 2;
  for (let y = 4; y <= 9; y++) engine.push([x, y, z, y === 6 || y === 7 ? ((x & 1) ? CHROME : STEEL) : DSTEEL, y === 6 || y === 7 ? 'chrome' : undefined]);
  if (x % 2 === 0 && x < 24) for (let zz = 5; zz <= z; zz++) engine.push([x, 4, zz, zz === z ? GLOW : HOT, 'emit']);
}
// the right stack above the break (z 14 up, its black cap too); the rod is x 10..11, y 17..18 (over the cab wall)
const isStack = v => v.y >= 17 && v.x >= 10 && v.x <= 11 && v.z >= 14 && (v.m === 'chrome' || v.z === 23);

export default {
  engine: [9, 0],
  char: { cab: {}, trailer: {} },
  built: {
    set: 'cab',
    tilt: false,
    stages: {
      2: [
        { remove: torn, inside: v => (v.y <= 3 || v.x === 15 || v.x === 25 ? bareColour(v, 53, 0.2) : CAVITY) },
        { add: engine },
        { bare: v => v.x >= 23 && impact(v) < 0.34, paint: isPaint, seed: 54 },
        { bare: v => v.y >= 16 && v.z <= 11 && impact(v) < 0.3, paint: isPaint, seed: 55 },
        { colour: v => v.y >= 17 && v.x >= 10 && v.x <= 11 && v.z === 13 && v.m === 'chrome', to: BARE.scratch }, // the stub, torn bright
      ],
    },
    // the right smokestack, snapped at roof height and bent out over the side
    hang: {
      from: 2, part: isStack, pivot: [11, 18, 13], angles: [-62, -82, -102],
      tear: v => (v.z <= 15 ? BARE.dark : null),
    },
  },
};
