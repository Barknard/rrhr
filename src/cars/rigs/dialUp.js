import { builder } from '../../render/voxel/builder.js';
import { partSet } from './rig.js';
import { tyre, bodyOffset, fourWheels } from './parts.js';

// PLACEHOLDER ART (Series 2): Dial-Up, a brawler. A first pass to race with; replace it when the real rig is made
// (docs/series2/BUILD-NOTES.md). A beige tower PC case on treads: drive bays and a floppy slot on the front, a power
// LED and a modem's row of lights, vents down the side, a fat cable trailing off the back. The "treads" are skirts
// over small road wheels.
const BEIGE = 0xd8cfb4, BEIGE_L = 0xe8e0c8, BEIGE_D = 0xa89c80, BLK = 0x16141c, TREAD = 0x2e2c34, GREEN = 0x5aff5a,
  AMBER = 0xffb43a, GREY = 0x6a6a72;

function body() {
  const m = builder(38, 28, 30);
  m.box(1, 1, 2, 36, 5, 7, TREAD); m.box(1, 22, 2, 36, 26, 7, TREAD); // the tread skirts
  for (let x = 2; x <= 35; x += 3) { m.set(x, 1, 7, GREY); m.set(x, 26, 7, GREY); }
  for (let x = 6; x <= 32; x++) for (let y = 6; y <= 21; y++) {
    const edge = y === 6 || y === 21 || x === 6 || x === 32;
    m.box(x, y, 6, x, y, 27, edge ? BEIGE_D : BEIGE);
    m.set(x, y, 28, BEIGE_L);
  }
  for (let y = 8; y <= 19; y++) for (const z of [24, 21]) m.set(33, y, z, y === 8 || y === 19 ? BEIGE_D : GREY); // drive bays
  for (let y = 10; y <= 17; y++) m.set(33, y, 17, BLK); // the floppy slot
  m.set(33, 9, 12, GREEN, 'emit'); m.set(33, 11, 12, AMBER, 'emit'); // power and disk LEDs
  for (let i = 0; i < 5; i++) m.set(33, 13 + i, 9, i % 2 ? GREEN : AMBER, 'emit'); // the modem's lights
  for (const y of [6, 21]) for (let x = 10; x <= 28; x += 2) for (let z = 10; z <= 22; z += 4) m.set(x, y, z, BLK); // side vents
  for (let i = 0; i < 6; i++) m.box(5 - i * 0.6, 13, 20 - i * 2, 5 - i * 0.6, 14, 20 - i * 2, BLK); // the cable out the back
  return m.done();
}

export const dialUp = {
  key: 'dialUp',
  tilt: { body: 'body', pz: 10, unsprung: ['rear', 'front'] },
  sets: { body: partSet(body), rear: tyre(3.5, 3), front: tyre(3.5, 3) },
  pose(anim, car, t) {
    const b = bodyOffset(anim, { travel: 0.4 });
    return [{ set: 'body', ...b }, ...fourWheels(anim, t, { rx: -10, ry: 10.5, rr: 3.5, fx: 10, fy: 10.5, fr: 3.5 })];
  },
};
