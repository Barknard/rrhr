import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE } from './edits.js';

// Slaghog damage (the boss). Pass 1 chars the body (the orange tub and the iron cage over it), not King Cinder himself
// (obsidian and lava: fire is his element, and the rider is a person) or the lava wheels. The tub is mottled orange and
// black already, so black soot hides in it: it burns to grey ash instead, with embers.
// Pass 2, built damage on the body, from stage 2. On paint this dark and busy only bold shapes and light show, so the
// damage changes the OUTLINE, which reads at 1x from every heading:
//   - the roll cage's roof is torn off: the top rails and the upper half of all four pillars are gone, ragged stubs
//     left standing, their torn ends bright bare steel. The cage was the boss's tallest shape; King Cinder now sits in
//     the open. (It is also what brings the body under the memory budget: the frames are cropped to the body's
//     outline, and the roof set its height at every heading.)
//   - the left rear fender torn loose at its outer edge, hanging down beside the lava wheel and swinging (the hang);
//   - the skull on the nose cracked open (a black hole in the bone, an ember glowing in it), seen head-on;
//   - the tops of the front fenders and the tub's flanks gouged to bright bare steel where hits land (light grey on
//     orange: the camera looks down on these from every heading).
//
// Body coordinates (src/cars/rigs/slaghog.js): box 40 x 26 x 43, x = 0 tail (the slag hopper) .. 39 nose (the skull),
// y = 0 left .. 25 right. The tub x 8..32, y 6..19, z 6..12; fenders over the wheels (x 0..15 and 24..39) at y 0..5 and
// 20..25, z 12..16; footboards x 15..23 at z 7 outside the tub; the skull x 33..39, y 6..19, z 4..12 (dome centre
// [34, 12.5, 8.5]); twin exhausts up to (2, 4|21, 22); the cage: a rear hoop at x 7 (y 3.5 and 21.5, up to the top
// rails at z 41, a cross rail at z 20), front pillars from (24, y, 12) raked back to (18, y, 41). King Cinder (the
// rider set, not edited) reaches about z 39 in body voxels.
const PAINT = 0xd8461a, PAINT_L = 0xff7a36, PAINT_D = 0x7e220c, CAGE = 0x5a5f6c, BONE = 0xe6dcc2, LAMP = 0xff3a1a;
const SOCKET = 0x16100e, HOT = 0xff8a1a, GLOW = 0xffc040;
const isPaint = v => v.c === PAINT || v.c === PAINT_L || v.c === PAINT_D;
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 101, scale: 3, grain: 0.25, hot: [{ at: [36, 2, 16], r: 5, k: 0.45 }, { at: [31, 23, 16], r: 5, k: 0.45 }, { at: [19, 6, 12], r: 5, k: 0.4 }, { at: [6, 22, 16], r: 4, k: 0.35 }] });

// the cage (iron rods and their warning lamps), above the exhausts' reach
const isCage = v => (v.c === CAGE || v.c === LAMP) && v.x >= 6 && v.x <= 25 && v.z >= 13;
// where each pillar snapped: the rear hoop at z 27 (left) and 31 (right), the front pillars at 24 and 28, ragged
const snapAt = v => (v.x <= 10 ? (v.y < 12 ? 27 : 31) : (v.y < 12 ? 24 : 28)) + Math.floor(h3(v.x, v.y, 0, 108) * 2);
const roof = v => isCage(v) && v.z > snapAt(v);
// the left rear fender (x 0..15, y 0..5, z 12..17): it tears loose and hangs (see the hang)
const fender = v => isPaint(v) && v.x <= 14 && v.y <= 5 && v.z >= 12 && v.z <= 17;
// a chunk of the skull's dome knocked out, upper left
const cracked = v => v.c === BONE && v.x >= 35 && v.y <= 12 && v.z >= 7 && h3(v.x, v.y, v.z, 103) < 0.85;
// bare steel, mostly the light tones so it reads against the orange
const steel = (v, seed) => { const r = h3(v.x, v.y, v.z, seed); return r < 0.45 ? BARE.scratch : r < 0.85 ? BARE.lit : BARE.mid; };

export default {
  engine: [-12, 0],
  char: { body: {} },
  tone: 'ash',
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        // the roof torn off, the stubs' torn ends bright
        { remove: roof, inside: v => (v.c === CAGE ? BARE.scratch : null) },
        { remove: cracked, inside: v => (v.c === BONE && h3(v.x, v.y, v.z, 104) < 0.3 ? null : SOCKET) },
        { add: [[35, 8, 8, GLOW, 'emit'], [35, 9, 8, HOT, 'emit'], [35, 8, 9, HOT, 'emit'], [35, 9, 9, GLOW, 'emit'], [35, 10, 9, HOT, 'emit'], [34, 9, 10, HOT, 'emit']] }, // an ember in it
        { edit: e => { for (const v of e.list()) if (isPaint(v) && e.exposed(v) && impact(v) < 0.2) { v.c = steel(v, 105); delete v.m; } } },
      ],
    },
    // the left rear fender, torn loose along its outer edge and hanging from the tub's side, swinging over the wheel;
    // where it tore it is bare. Low down, so its sprites are small (about 0.03 MB an angle).
    hang: {
      from: 2, part: fender,
      pivot: [8, 5, 16], angles: [34],
      tear: v => (v.y >= 4 || v.x === 14 || v.x === 0 ? steel(v, 107) : null),
    },
  },
};
