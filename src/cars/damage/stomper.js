import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Stomper damage. Chars: the torso. Not the legs (12 gait sprites; the noise would shimmer as it walks).
// Pass 2, built damage from stage 2 (docs/cars/ADDING-CAR-DAMAGE.md): the back armour torn off over the reactor (a dark
// bay with the core glowing red in it, seen from every heading); the right shoulder plate ripped loose, hanging out
// from its lower edge and swinging, the dark socket behind it bare; the front left corner caved in by ramming; half
// the visor dead; the antenna snapped; scuffed bare metal where hits land. Its paint is already grey, so the bare
// metal is the darker, rusted kind: the holes do the reading.
//
// Torso coordinates (src/cars/rigs/stomper.js): box 34 x 18 x 14, x = 0 tail .. 33 nose, y = 0 left .. 17 right, z up.
// Armoured box x 2..31, y 1..16, z 2..11 (the front slopes down from x 27 to 31); visor slit x 31, y 4..13, z 6..7;
// chin grille x 32..33; back vents x 6..14 on top (z 12); hazard shoulders x 18..24 at y 2 and 15, z 11; antenna from
// (8, 13, 12) to (6, 13, 13); hip housings (balls) at x 5, 17, 29 on both sides, z 4.
const GUN = 0x9aa4b4, GUN_L = 0xc8d0dc, GUN_D = 0x545c6c, BLK = 0x16141c, RED = 0xff2a3a, YEL = 0xf0bd2a, DSTEEL = 0x3a3f4a;
const CORE = 0xff5a2a, CORE_L = 0xffb040, DEAD = 0x4a1418;
const PAINT = new Set([GUN, GUN_L, GUN_D, YEL]);
const isPaint = v => PAINT.has(v.c);
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 91, scale: 4, grain: 0.2, hot: [{ at: [31, 2, 8], r: 7, k: 0.45 }, { at: [10, 16, 8], r: 7, k: 0.3 }, { at: [20, 1, 8], r: 7, k: 0.3 }] });
const bay = v => v.x >= 4 && v.x <= 14 && v.y >= 4 && v.y <= 13 && Math.hypot((v.x - 9) / 5, (v.y - 8.5) / 4.6) + h3(v.x, v.y, 0, 92) * 0.3 < 1.05;
const plate = v => v.y >= 15 && v.x >= 18 && v.x <= 25 && v.z >= 6 && v.z <= 11;

// the reactor in the torn-open back: a dark housing, its core glowing
const reactor = [];
for (let x = 7; x <= 11; x++) for (let y = 6; y <= 11; y++) {
  const d = Math.hypot(x - 9, y - 8.5);
  reactor.push([x, y, 9, d < 1.6 ? CORE_L : d < 2.6 ? CORE : (x + y) & 1 ? DSTEEL : BLK, d < 2.6 ? 'emit' : undefined]);
}

// bare metal in one flat grey (little rust: the shared strip's rust speckle reads as dirt at game size)
const bare = (test, paint, seed) => ({ edit: e => { for (const v of e.list()) if (paint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.05); delete v.m; } } });

export default {
  engine: [-6, 0],
  char: { torso: {} },
  built: {
    set: 'torso',
    tilt: false,
    stages: {
      2: [
        // the back armour torn off over the reactor
        { remove: v => v.z >= 10 && bay(v), inside: v => (v.z >= 10 ? bareColour(v, 93, 0.06) : CAVITY) },
        { add: reactor },
        // behind the right shoulder plate (it tears off below): a dark socket with a bare rim
        { colour: v => v.y === 14 && v.x >= 18 && v.x <= 25 && v.z >= 6 && v.z <= 10, to: CAVITY },
        { colour: v => v.y === 14 && (v.x === 18 || v.x === 25) && v.z >= 6 && v.z <= 10, to: BARE.mid },
        // the front left corner caved in
        { remove: v => v.x >= 23 && v.y <= 8 && v.z >= 4 && (v.x - 23) * 0.8 + (8 - v.y) >= 6 + h3(v.x, v.y, v.z, 94) * 2, inside: v => (v.z >= 9 || v.y <= 2 || v.x >= 30 ? bareColour(v, 95, 0.05) : CAVITY) },
        // half the visor dead
        { colour: v => v.x >= 31 && v.c === RED && v.y <= 8, to: DEAD },
        // the antenna snapped
        { remove: v => v.y === 13 && v.z >= 13, inside: () => null },
        bare(v => impact(v) < 0.28, isPaint, 96),
      ],
    },
    // the right shoulder plate, ripped loose at the top, hanging out from its lower edge
    hang: {
      from: 2, part: plate,
      pivot: [21, 16, 6], angles: [-70, -95, -120],
      tear: v => (v.z === 11 && h3(v.x, v.y, v.z, 97) < 0.5 ? BARE.lit : null),
    },
  },
};
