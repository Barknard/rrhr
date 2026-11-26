import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Gravedigger damage. Pass 1 chars the hull and the turret, not the tracks (4 animated tread sprites).
// Pass 2, built damage on the hull (the format edits one set: the turret keeps its pass 1 char only). A tank takes its
// worst hits on the engine deck (rockets and mines) and the glacis (rams). From stage 2: the engine hatch on the rear
// deck blown open, standing up on its right hinge and banging on anim.swing (its dark inner face shows), over a pit with
// the engine glowing red in it; the glacis ground to bare metal; bare scrapes along both fender tops.
//
// Hull coordinates (src/cars/rigs/gravedigger.js): box 36 x 22 x 12, x = 1 tail .. 34 nose, y = 2 left .. 19 right,
// z 3 up to the deck at z 9; the glacis slopes down from x 28 (z 8) to x 34 (z 4); tool boxes on the fender tops at
// z 10 (y 3 and 18); the exhaust grille x 2..5 on the rear deck at z 10. The turret (its own set) sits over x 10..24.
const OLV = 0x6f8a3a, OLV_L = 0x9ab35a, OLV_D = 0x3e4f1e, CAMO = 0x4a3a22;
const STEEL = 0x7d8494, DSTEEL = 0x454a57, HOT = 0xff6a1a, GLOW = 0xffb040;
const PAINT = new Set([OLV, OLV_L, OLV_D, CAMO]);
const isPaint = v => PAINT.has(v.c);
const glacis = x => (x > 27 ? Math.round((x - 27) * 0.7) : 0);
const top = x => 9 - glacis(x);
// where this tank takes hits: the glacis (rams) and the fender corners (side swipes)
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 41, scale: 3.5, grain: 0.25, hot: [{ at: [34, 10, 5], r: 9, k: 0.6 }, { at: [26, 2, 9], r: 6, k: 0.3 }, { at: [24, 19, 9], r: 6, k: 0.3 }] });

// the engine hatch: x 2..7, y 5..15, the deck's two top layers and the grille on it
const inHatch = v => v.x >= 2 && v.x <= 7 && v.y >= 5 && v.y <= 15;
const isHatch = v => inHatch(v) && v.z >= 8;
// the engine in the pit, at z 7 (the hatch's floor): a dark block, two red-hot manifolds, a fan housing
const engine = [];
for (let x = 2; x <= 7; x++) for (let y = 5; y <= 15; y++) {
  const manifold = (y === 7 || y === 13) && x >= 3 && x <= 6;
  const fan = Math.hypot(x - 4.5, y - 10) < 1.6;
  engine.push([x, y, 7, manifold ? (x & 1 ? HOT : GLOW) : fan ? STEEL : y === 5 || y === 15 || x === 2 || x === 7 ? CAVITY : DSTEEL, manifold ? 'emit' : undefined]);
}

export default {
  engine: [-11, 0],
  char: { hull: {}, turret: {} },
  built: {
    set: 'hull',
    tilt: false,
    stages: {
      2: [
        { add: engine },
        // the deck's torn rim around the hatch: bare steel where the blast took the paint
        { colour: v => v.z === 9 && !inHatch(v) && v.x <= 8 && v.y >= 4 && v.y <= 16 && h3(v.x, v.y, v.z, 42) < 0.8, to: BARE.mid },
        { bare: v => v.x >= 28 && impact(v) < 0.3, paint: isPaint, seed: 43 },
        // the fender tops, scraped along both sides
        { bare: v => (v.y <= 3 || v.y >= 18) && v.z >= 9 && v.x >= 18 && impact(v) < 0.3, paint: isPaint, seed: 44 },
      ],
    },
    // the hatch, blown open on its right hinge, standing up and banging; its underside is bare dark steel
    hang: {
      from: 2, part: isHatch, pivot: [4, 16, 9], angles: [-62, -78, -94],
      tear: v => (v.z === 8 ? (h3(v.x, v.y, v.z, 45) < 0.2 ? BARE.rust : DSTEEL) : v.y === 5 || v.x === 2 || v.x === 7 ? bareColour(v, 46, 0.1) : null),
    },
  },
};
