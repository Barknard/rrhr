import { builder } from '../../render/voxel/builder.js';
import { partSet } from './rig.js';
import { tyre, bodyOffset, fourWheels } from './parts.js';

// PLACEHOLDER ART (Series 2): Floppy, a speedster. A first pass to race with; replace it when the real rig is made
// (docs/series2/BUILD-NOTES.md). A flat, low wedge shaped like a 3.5 inch floppy disk: a dark blue shell, the silver
// metal shutter across the nose, a white paper label on the deck and the write-protect tab at the back corner.
const SHELL = 0x2a4a8a, SHELL_L = 0x3a5aa0, SHELL_D = 0x1a2e5a, METAL = 0xc9cfd9, LABEL = 0xf2eee2, INK = 0x2a2a3a,
  BLK = 0x16141c, HEAD = 0xfff2b8, TAIL = 0xff2440;

function body() {
  const m = builder(38, 24, 12);
  for (let x = 1; x <= 36; x++) for (let y = 1; y <= 22; y++) {
    const corner = x >= 34 && y <= 3; // the clipped corner every floppy has
    if (corner && x - 33 > y) continue;
    const edge = y === 1 || y === 22 || x === 1 || x === 36;
    m.box(x, y, 2, x, y, 5, edge ? SHELL_D : SHELL);
    m.set(x, y, 6, x >= 27 && y >= 6 && y <= 17 ? METAL : x <= 22 && x >= 5 && y >= 5 && y <= 18 ? LABEL : SHELL_L);
  }
  for (let x = 28; x <= 35; x++) m.set(x, 11, 6, x % 2 ? BLK : METAL); // the shutter's slot
  for (let x = 8; x <= 19; x++) for (const y of [8, 11, 14]) if ((x + y) % 3) m.set(x, y, 6, INK, undefined); // scrawled label
  m.box(2, 19, 6, 4, 21, 6, BLK); // the write-protect tab
  m.box(13, 9, 7, 18, 14, 9, 0x2a6f99, 'glass'); // a flat canopy
  for (const y of [4, 19]) { m.box(37, y, 3, 37, y + 1, 4, HEAD, 'emit'); m.box(0, y, 3, 0, y + 1, 4, TAIL, 'emit'); }
  return m.done();
}

export const floppy = {
  key: 'floppy',
  tilt: { body: 'body', pz: 4, unsprung: ['rear', 'front'] },
  sets: { body: partSet(body), rear: tyre(4, 3), front: tyre(3.5, 3) },
  pose(anim, car, t) {
    const b = bodyOffset(anim, { travel: 0.6 });
    return [{ set: 'body', ...b }, ...fourWheels(anim, t, { rx: -11, ry: 11.5, rr: 4, fx: 11, fy: 11.5, fr: 3.5 })];
  },
};
