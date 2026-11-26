import { rawDamage } from '../../render/voxel/damageMask.js';
import { bareColour, h3, BARE, CAVITY } from './edits.js';

// Slaghog damage (the boss). Pass 1 chars the body (the orange tub and the iron cage over it), not King Cinder himself
// (obsidian and lava: fire is his element, and the rider is a person) or the lava wheels. The tub is mottled orange and
// black already, so black soot hides in it: it burns to grey ash instead, with embers.
// Pass 2, built damage on the body. On paint this dark and busy only bold shapes and light show, so: from stage 2 the
// skull on the nose cracked open (a black hole in the bone, an ember glowing in it: the brightest part of the car, seen
// head-on), the left rear fender torn away (the lava wheel shows; the outline loses its biggest orange shape there),
// the front fenders' leading edges ground to bare metal, and the roll cage's right front pillar snapped off its foot,
// hanging from the top rail swung out over the side (it changes the outline from every side; it does not swing:
// see the hang).
//
// Body coordinates (src/cars/rigs/slaghog.js): box 40 x 26 x 43, x = 0 tail (the slag hopper) .. 39 nose (the skull),
// y = 0 left .. 25 right. The tub x 8..32, y 6..19, z 6..12; fenders over the wheels (x 0..15 and 24..39) at y 0..5 and
// 20..25, z 12..16; footboards x 15..23 at z 7 outside the tub; the skull x 33..39, y 6..19, z 4..12 (dome centre
// [34, 12.5, 8.5]); the cage: a rear hoop at x 7 (y 3.5 and 21.5, up to the top rails at z 41), front pillars from
// (24, y, 12) raked back to (18, y, 41).
const PAINT = 0xd8461a, PAINT_L = 0xff7a36, PAINT_D = 0x7e220c, CAGE = 0x5a5f6c, BONE = 0xe6dcc2;
const SOCKET = 0x16100e, HOT = 0xff8a1a, GLOW = 0xffc040;
const isPaint = v => v.c === PAINT || v.c === PAINT_L || v.c === PAINT_D;
const impact = v => rawDamage(v.x, v.y, v.z, { seed: 101, scale: 3.5, grain: 0.25, hot: [{ at: [38, 2, 14], r: 7, k: 0.6 }, { at: [38, 23, 14], r: 7, k: 0.6 }, { at: [1, 2, 14], r: 5, k: 0.3 }] });

// the right front pillar, (24, 21.5, 12) to (18, 21.5, 41), above its foot and below the top rail
const pillarX = z => 24 - (6 * (z - 12)) / 29;
const isPillar = v => v.c === CAGE && v.y >= 20 && v.z >= 15 && v.z <= 39 && Math.abs(v.x - pillarX(v.z)) <= 1.2;
// the left rear fender torn away (x 0..15, y 0..5, z 12..17), a ragged stub left where it met the tub: the lava wheel
// shows under it, and the outline loses its biggest orange shape on that corner
const fender = v => isPaint(v) && v.x <= 15 && v.y <= 5 && v.z >= 12 && v.z <= 17 && !(v.y >= 4 && h3(v.x, v.y, v.z, 102) < 0.6) && !(v.x >= 14 && h3(v.x, v.y, 0, 106) < 0.5);
// a chunk of the skull's dome knocked out, upper left
const cracked = v => v.c === BONE && v.x >= 35 && v.y <= 12 && v.z >= 7 && h3(v.x, v.y, v.z, 103) < 0.85;

export default {
  engine: [-12, 0],
  char: { body: {} },
  tone: 'ash',
  built: {
    set: 'body',
    tilt: false,
    stages: {
      2: [
        { remove: fender, inside: v => (isPaint(v) ? bareColour(v, 107, 0.25) : null) },
        { remove: cracked, inside: v => (v.c === BONE && h3(v.x, v.y, v.z, 104) < 0.3 ? null : SOCKET) },
        { add: [[35, 8, 8, GLOW, 'emit'], [35, 9, 8, HOT, 'emit'], [35, 8, 9, HOT, 'emit'], [35, 9, 9, GLOW, 'emit'], [35, 10, 9, HOT, 'emit'], [34, 9, 10, HOT, 'emit']] }, // an ember in it
        { bare: v => v.x >= 31 && impact(v) < 0.22, paint: isPaint, seed: 105 },
        { colour: v => v.c === CAGE && v.y >= 20 && (v.z === 13 || v.z === 14) && Math.abs(v.x - pillarX(v.z)) <= 1.2, to: BARE.scratch }, // the snapped foot
      ],
    },
    // the pillar, snapped off its foot, hangs from the top rail swung out over the side; bright where it broke. One
    // angle, so it does not swing: the body alone is 1.03 MB baked (the biggest of the 15), and the pillar's sprite
    // stands from the ground up to the rail (0.18 MB an angle), so each swing angle would add as much again.
    hang: { from: 2, part: isPillar, pivot: [18, 22, 40], angles: [16], tear: v => (v.z <= 17 ? BARE.scratch : null) },
  },
};
