import { builder } from '../../render/voxel/builder.js';
import { partSet } from './rig.js';
import { tyre, fan, bodyOffset, fourWheels } from './parts.js';

// PLACEHOLDER ART (Series 2): Overclock, Computer Chip Charlie's ride. A first pass to race with; replace it when the
// real rig is made (docs/series2/BUILD-NOTES.md). A low wedge built on a green circuit board chassis: gold traces and
// glowing LEDs along its flanks, a heat sink spine, a cooling fan spinning on the back, and Charlie's TV set for a
// head up in the cockpit, its screen glowing phosphor green.
const PCB = 0x1f6a3a, PCB_L = 0x2e8a4a, PCB_D = 0x12401f, GOLD = 0xd8b040, GOLD_D = 0x9a7a20, BLK = 0x16141c,
  SINK = 0xb8c0cc, CASE = 0x6a4628, BEZEL = 0xcfc4a8, SCREEN = 0x5aff9a, LED = 0x40e0ff, TAIL = 0xff2440;

function body() {
  const m = builder(40, 22, 20);
  for (let x = 2; x <= 37; x++) {
    const half = x > 30 ? Math.max(4, 9 - (x - 30)) : 9, top = Math.max(3, Math.round(8 - Math.max(0, x - 18) * 0.25));
    for (let y = 11 - half; y <= 10 + half; y++) {
      const edge = y === 11 - half || y === 10 + half;
      m.box(x, y, 2, x, y, top, edge ? PCB_D : PCB);
      m.set(x, y, top, (x * 3 + y) % 11 === 0 ? GOLD : (y === 7 || y === 14) && x % 2 ? GOLD_D : PCB_L); // traces on the deck
      if (edge && x % 5 === 0) m.set(x, y, 5, LED, 'emit'); // LEDs along the flanks
    }
  }
  for (let x = 6; x <= 16; x++) for (let z = 9; z <= 12; z++) if (x % 2 === 0) m.box(x, 9, z, x, 12, z, SINK, 'chrome'); // heat sink fins
  // the TV head in the cockpit: a small wooden set with a glowing screen facing forward
  m.box(19, 7, 9, 25, 14, 15, CASE);
  m.box(26, 8, 10, 26, 13, 14, BEZEL);
  for (let y = 9; y <= 12; y++) for (let z = 11; z <= 13; z++) m.set(27, y, z, (y === 9 || y === 12) && z === 13 ? 0xffffff : SCREEN, 'emit');
  m.set(22, 9, 16, SINK, 'chrome'); m.set(22, 12, 16, SINK, 'chrome'); // rabbit ears
  m.box(38, 4, 2, 39, 17, 3, BLK); // nose splitter
  for (const y of [5, 16]) m.box(2, y, 4, 2, y, 5, TAIL, 'emit');
  return m.done();
}

export const overclock = {
  key: 'overclock',
  tilt: { body: 'body', pz: 6, unsprung: ['rear', 'front'] },
  sets: { body: partSet(body), rear: tyre(5, 4), front: tyre(4, 3), fan: fan(4, 5) },
  pose(anim, car, t) {
    const b = bodyOffset(anim);
    return [
      { set: 'body', ...b },
      ...fourWheels(anim, t, { rx: -11, ry: 9.5, rr: 5, fx: 11.5, fy: 9, fr: 4 }),
      { set: 'fan', variant: 0, ox: -18 + b.ox, oy: b.oy, oz: 8 + b.oz },
    ];
  },
};
