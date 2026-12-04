import { builder } from './voxel/builder.js';

// The mystery crate's voxel model, baked with the same HD baker as the vehicles. (The scenery is each series' own:
// its theme's props, packs/<key>/theme/; a weapon's own models live with its look in src/render/weapons/.)
const BLK = 0x16141c, WOOD = 0xa7790e, WOOD_D = 0x6a4a08, GOLD = 0xffd84a;

export function crateModel() {
  const m = builder(12, 12, 12);
  for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) for (let z = 0; z < 12; z++) {
    const edges = [x === 0 || x === 11, y === 0 || y === 11, z === 0 || z === 11].filter(Boolean).length;
    if (!edges) continue;
    m.set(x, y, z, edges >= 2 ? GOLD : (x + y + z) % 4 === 0 ? WOOD_D : WOOD);
  }
  // a question mark on every side face
  const Q = ['0110', '1001', '0010', '0100', '0000', '0100'];
  Q.forEach((row, r) => [...row].forEach((b, c) => {
    if (b !== '1') return;
    const z = 9 - r, u = 4 + c;
    m.set(u, 0, z, BLK); m.set(u, 11, z, BLK); m.set(0, u, z, BLK); m.set(11, u, z, BLK);
  }));
  return m.done();
}
