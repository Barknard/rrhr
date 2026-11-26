import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Demo Derrick damage. Pass 1 chars the body (cab, bonnet, deck and the crane boom on it), not the wrecking ball (cast
// iron), the chain links or the wheels.
// Pass 2, built damage on the body: a crane truck gets side-swiped and takes its own ball's swing on the deck. From
// stage 2: the left cab door torn off (the dark cab inside, a seat and the wheel, on the yellow: the strongest
// contrast on the car), the left leg of the crane's A-frame torn from its deck mount and kicked out sideways, swinging
// on anim.swing (the boom tip stays up on the right leg and the centre strut, so the chain and ball are unchanged),
// the rear deck corners and the bonnet's front ground to bare metal, and a bare gouge along the right flank.
//
// Body coordinates (src/cars/rigs/demoDerrick.js): box 40 x 20 x 30, x = 2 tail .. 37 nose, y = 2 left .. 17 right.
// Deck x 2..21, top z 6 (hazard checks); cab x 22..31, roof z 15, side windows x 24..29 at z 11..14, windscreen x 31;
// bonnet x 32..37, top z 9; the A-frame legs from the deck at (16, 5 | 14, 6) up to the boom tip (0, 9.5, 26), the
// centre strut from (8, 9.5, 6); the tip ball at (0, 9.5, 26).
const YEL = 0xffd23a, YEL_L = 0xffe98a, YEL_D = 0xa08010, BLK = 0x16141c;
const SEAT = 0x4a2a22, SEAT_L = 0x6a3e30, STEEL = 0x7d8494, DSTEEL = 0x454a57;
const isPaint = v => v.c === YEL || v.c === YEL_L || v.c === YEL_D || (v.c === BLK && v.z === 6 && v.x <= 21); // + the deck's hazard checks
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 81, scale: 3.5, grain: 0.25, hot: [{ at: [2, 2, 5], r: 6, k: 0.5 }, { at: [2, 17, 5], r: 6, k: 0.5 }, { at: [37, 10, 6], r: 6, k: 0.4 }, { at: [20, 17, 6], r: 8, k: 0.35 }] });

// the left A-frame leg, (16, 5, 6) to (0, 9.5, 26): voxels within 1.5 of that line
const A = [16, 5, 6], B = [0, 9.5, 26];
const legT = v => { const d = B.map((b, i) => b - A[i]); const t = ((v.x - A[0]) * d[0] + (v.y - A[1]) * d[1] + (v.z - A[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2); return Math.max(0, Math.min(1, t)); };
const legD = v => { const t = legT(v); return Math.hypot(v.x - (A[0] + (B[0] - A[0]) * t), v.y - (A[1] + (B[1] - A[1]) * t), v.z - (A[2] + (B[2] - A[2]) * t)); };
// the leg from just above the deck up to just under the tip ball (which stays, with the right leg and the strut)
const isLeg = v => v.c === YEL_D && v.z >= 8 && v.z <= 23 && legD(v) <= 1.5;

// the left door: x 23..30, the cab's outer two layers (y 2..3), z 4..14 (the side window with it), ragged at the edges
const door = v => v.y <= 3 && v.x >= 23 && v.x <= 30 && v.z >= 4 && v.z <= 14 && ((v.x > 23 && v.x < 30 && v.z > 4) || h3(v.x, 0, v.z, 82) < 0.5);
const cabInside = v => {
  if (v.y <= 3) return bareColour(v, 83, 0.2);                                     // the torn edge of the door frame
  if (v.x >= 25 && v.x <= 27 && v.z >= 5 && v.z <= 11) return v.z === 11 ? SEAT_L : SEAT; // the seat back
  if (v.x === 29 && v.z >= 9 && v.z <= 11) return DSTEEL;                             // the steering column
  return CAVITY;
};

export default {
  engine: [13, 0],
  char: { body: {} },
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        { remove: door, inside: cabInside },
        { add: [[29, 4, 12, BLK], [29, 5, 12, BLK], [29, 6, 12, BLK], [29, 4, 13, STEEL]] }, // the wheel's rim, inside
        { colour: v => v.c === YEL_D && v.z >= 6 && v.z <= 7 && legD(v) <= 1.5, to: BARE.lit },  // the mount's torn stub
        { bare: v => v.x <= 7 && v.z <= 6 && impact(v) < 0.26, paint: isPaint, seed: 84 },
        { bare: v => v.x >= 32 && impact(v) < 0.3, paint: isPaint, seed: 85 },
        { bare: v => v.y >= 16 && v.z <= 14 && v.x >= 8 && impact(v) < 0.22, paint: isPaint, seed: 86 },
      ],
    },
    // the leg, torn from its deck mount and hanging from the boom tip, swung out to the left; torn bright at its foot
    hang: {
      from: 2, part: isLeg, pivot: [9, 9, 24], angles: [-16, -30], // two swing sprites: a third would take the car over its memory budget; // the roll is about the x axis: pivot x only centres the sprite on the leg
      tear: v => (v.z <= 9 ? (h3(v.x, v.y, v.z, 87) < 0.5 ? BARE.scratch : BARE.lit) : null),
    },
  },
};
