import { builder, rod, ball } from '../../../src/kit/api.js';

// Series 2's course landmarks as voxel models (THE MOTHERBOARD): the set pieces each circuit-board course is built
// round, in the same HD voxel style as the scenery in props.js. One voxel is 1/28 of a tile across
// and 1 px tall, so a model 84 voxels long covers three tiles. Each model's box is centred on the spot it stands on
// (the baker's anchor), z up. Pure: no DOM. draw.js draws them (the scene bakes them); landmarks.js
// says where each one stands. The flat ones (the Northbridge marking, the Breadboard, the LED strip, the thermal
// paste, the Big Screen) are painted into the board by the theme's painter (theme.js) instead.
const CHROME = 0xd2d8e2, SILVER = 0xb8bec8, SILVER_D = 0x8a9098, STEEL = 0x7d8494, BLK = 0x121418, BLK_L = 0x26282e,
  GOLD = 0xd8b040, COPPER = 0xb87333, TIN = 0xd8dce2, GREEN = 0x2e6a3a, CREAM = 0xe6dec6, CREAM_D = 0xc8bea4;

// 3x5 marking glyphs, for the part numbers printed on the parts (rows top to bottom). N is 4 wide: in 3 columns it
// was an 'n' shape, which read as a mirrored N on the Northbridge deck; 4 columns give it its diagonal.
const MARK = {
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001',
  5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  '.': '000000000000010', '-': '000000111000000', ' ': '000000000000000', B: '110101110101110', C: '011100100100011',
  H: '101101111101101', M: '101111111101101', N: '10011101111110111001', O: '010101101101010', R: '110101110101101',
  Z: '111001010100111',
};
export const markGlyph = ch => MARK[ch] ?? MARK[' '];
export const markWidth = ch => markGlyph(ch).length / 5; // columns: 3, or 4 for N
// Where each letter of a marking starts, in cells (each letter its width plus one between), and the whole width.
export function markLayout(text) {
  const at = [];
  let x = 0;
  for (const ch of text) { at.push(x); x += markWidth(ch) + 1; }
  return { at, w: Math.max(0, x - 1) };
}
// Prints text on a model's top face at height z, reading along -y (up and to the right on screen) with the letters'
// tops toward -x, k voxels per cell, centred on (cx, cy).
function printTop(m, text, cx, cy, z, k, c) {
  const { at, w } = markLayout(text);
  [...text].forEach((ch, i) => {
    const g = markGlyph(ch), gw = markWidth(ch);
    for (let b = 0; b < g.length; b++) {
      if (g[b] !== '1') continue;
      const col = b % gw, row = Math.floor(b / gw), y0 = cy - (at[i] + col - w / 2) * k - k, x0 = cx + (row - 2) * k; // rows run toward +x
      for (let dx = 0; dx < k; dx++) for (let dy = 0; dy < k; dy++) m.set(x0 + dx, y0 + dy, z, c);
    }
  });
}

// The Clock Crystal (Silicon Speedway): an HC-49 oscillator can the size of a house, a silver stadium standing on a
// darker flange, the frequency stamped on its lid. Long axis along y.
export function crystalModel() {
  const X = 46, Y = 120, Z = 66, cx = (X - 1) / 2, cy = (Y - 1) / 2, half = 38; // the stadium: a segment along y, radius r
  const m = builder(X, Y, Z);
  const dist = (x, y) => Math.hypot(x - cx, Math.max(0, Math.abs(y - cy) - half));
  for (let z = 0; z < 64; z++) {
    const r = z < 5 ? 22 : 19, lid = z >= 61;
    for (let x = 0; x < X; x++) for (let y = 0; y < Y; y++) {
      const d = dist(x, y);
      if (d > r) continue;
      if (z < 5) { if (d > r - 1.5 || z === 4) m.set(x, y, z, z === 4 ? SILVER_D : STEEL); continue; } // the flange
      if (!lid && d < r - 1) continue;                                                                   // hollow sides
      if (lid) { if (z === 63 || d > r - 1) m.set(x, y, z, d > r - 1.2 ? SILVER : 0xc4cad2, d > r - 1.2 ? 'chrome' : undefined); continue; }
      m.set(x, y, z, z === 8 || z === 9 ? SILVER_D : CHROME, 'chrome'); // a pressed seam low on the can
    }
  }
  printTop(m, '16.000MHZ', cx, cy - 4, 63, 2, 0x5a6068);
  for (let y = cy + 40; y <= cy + 45; y++) for (let x = cx - 3; x <= cx + 3; x++) m.set(x, y, 63, 0x5a6068); // the maker's dot
  return m.done();
}

// A through-hole pin (Solder Swamp's Pin Forest): a copper pad, a silver solder fillet, a tinned pin with a point.
export function pinModel() {
  const m = builder(21, 21, 50), c = 10;
  m.cyl(c, c, 0, 0, 9.5, COPPER);
  for (let x = 0; x < 21; x++) for (let y = 0; y < 21; y++) if (Math.hypot(x - c, y - c) > 8.5) m.set(x, y, 1, 0x8a5626); // the pad's rim
  for (let z = 1; z <= 11; z++) m.cyl(c, c, z, z, 7.5 - z * 0.5, z > 9 ? CHROME : SILVER, 'chrome');      // the fillet
  for (let z = 12; z <= 44; z++) m.box(c - 2, c - 2, z, c + 2, c + 2, z, z % 9 === 0 ? SILVER_D : TIN, 'chrome');
  for (let z = 45; z <= 48; z++) m.box(c - 1, c - 1, z, c + 1 - (z > 46 ? 2 : 0), c + 1 - (z > 46 ? 2 : 0), z, TIN, 'chrome'); // the cut tip
  return m.done();
}

// The soldering iron (Solder Swamp): a giant tip hanging over the swamp, the barrel and the blue grip rising and
// leaning back (toward -x) to a handle out of shot. The tip is at the anchor, IRON_TIP px up.
export const IRON_TIP = 22;
export function ironModel() {
  const lean = 0.42, top = 176, L = Math.ceil(lean * (top - IRON_TIP)) + 14, S = 2 * L + 1, Y = 27, c = 13;
  const m = builder(S, Y, top + 2);
  const ring = (z, r, col, mat, solid = false) => {
    const o = L - lean * (z - IRON_TIP);
    for (let x = Math.floor(o - r - 1); x <= Math.ceil(o + r + 1); x++) for (let y = Math.floor(c - r - 1); y <= Math.ceil(c + r + 1); y++) {
      const d = Math.hypot(x - o, y - c);
      if (d <= r + 0.3 && (solid || d > r - 1.4)) m.set(x, y, z, col, mat);
    }
  };
  for (let z = IRON_TIP; z < 58; z++) { // the chisel tip: glowing at the point, copper, then plated steel
    const k = (z - IRON_TIP) / 36, r = 1 + k * 7;
    ring(z, r, z < IRON_TIP + 4 ? 0xffb43a : z < IRON_TIP + 12 ? COPPER : SILVER, z < IRON_TIP + 4 ? 'emit' : 'chrome', z < IRON_TIP + 3);
  }
  for (let z = 58; z < 118; z++) { // the heater barrel, heat-blued near the tip
    const c = z < 70 ? 0x5a4a7a : z < 80 ? 0x8a6a4a : z % 12 === 0 ? SILVER_D : STEEL;
    ring(z, 8, c, 'chrome');
  }
  for (let z = 118; z < 126; z++) ring(z, 10.5, z === 118 || z === 125 ? SILVER_D : SILVER, 'chrome'); // the nut
  for (let z = 126; z <= top; z++) { // the blue rubber grip with its rings
    const c = z % 8 < 2 ? 0x16307a : z > top - 3 ? 0x1a1a22 : 0x2050c0;
    ring(z, z > top - 3 ? 7 : 11, c, undefined, z === top);
  }
  return m.done();
}

// The CPU socket (Overclock Alley): a cream ZIF socket with a green CPU seated in it, a silver heat spreader stamped
// with its part number, a gold pin 1 triangle, and the steel lever raised up at the side.
export function cpuSocketModel() {
  const S = 96, m = builder(S, S, 70);
  for (let x = 0; x < S; x++) for (let y = 0; y < S; y++) {
    const edge = x === 0 || y === 0 || x === S - 1 || y === S - 1;
    for (let z = 0; z <= 6; z++) if (edge || z === 6) m.set(x, y, z, z === 6 && (x + y) % 4 === 0 && (x < 10 || y < 10 || x > S - 11 || y > S - 11) ? 0x6a6250 : edge && z < 2 ? CREAM_D : CREAM);
  }
  for (let x = 12; x < S - 12; x++) for (let y = 12; y < S - 12; y++) { // the CPU: substrate, gold contacts, heat spreader
    const inner = x >= 22 && x < S - 22 && y >= 22 && y < S - 22;
    m.set(x, y, 7, GREEN); m.set(x, y, 8, inner ? SILVER : (x + y) % 3 ? GREEN : GOLD);
    if (inner) for (let z = 9; z <= 12; z++) if (z === 12 || x === 22 || y === 22 || x === S - 23 || y === S - 23) m.set(x, y, z, z === 12 ? 0xc0c6cc : SILVER_D, 'chrome');
  }
  printTop(m, 'OC-9000', S / 2 - 6, S / 2, 12, 2, 0x4a4e56);
  printTop(m, 'X', S / 2 + 12, S / 2, 12, 2, 0x4a4e56);
  for (let i = 0; i < 7; i++) for (let j = 0; j <= 6 - i; j++) m.set(14 + i, 14 + j, 9, GOLD); // pin 1
  // the lever: a hinge block at the +y side, the arm raised almost upright, a bent handle at the top
  m.box(S - 10, S - 8, 0, S - 2, S - 2, 9, STEEL);
  rod(m, [S - 6, S - 5, 8], [S - 12, S - 7, 62], 1.3, CHROME, 'chrome');
  rod(m, [S - 12, S - 7, 62], [S - 24, S - 7, 64], 1.3, CHROME, 'chrome');
  return m.done();
}

// The giant cooling fan (Overclock Alley): standing on the board's edge facing the Fan Straight (+y), a square black
// frame, a round shroud, seven blades round a hub. frame 0..FAN_FRAMES-1 turns the blades a quarter of a blade step.
export const FAN_FRAMES = 4;
export function fanModel(frame = 0) {
  const W = 76, D = 12, Hh = 78, m = builder(W, D, Hh), cx = (W - 1) / 2, cz = 40, R = 33, y0 = 4;
  for (let x = 0; x < W; x++) for (let z = 4; z < Hh; z++) {
    const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz), sq = Math.max(Math.abs(dx), Math.abs(dz));
    if (sq > 37) continue;
    if (r > R + 2) { for (let y = y0; y < y0 + 6; y++) m.set(x, y, z, BLK_L); continue; }           // the square frame
    if (r > R) { for (let y = y0 - 2; y < y0 + 8; y++) m.set(x, y, z, y < y0 ? 0x34363e : BLK); continue; } // the shroud lip
    if (r < 9) { m.set(x, y0 + 3, z, r < 4 ? GOLD : 0x1c1e24); m.set(x, y0 + 4, z, r < 4 ? GOLD : 0x1c1e24); continue; } // the hub
    // seven swept blades
    const a = Math.atan2(dz, dx) - (r - 9) * 0.035 + (frame / FAN_FRAMES) * ((2 * Math.PI) / 7);
    const u = ((a / ((2 * Math.PI) / 7)) % 1 + 1) % 1;
    if (u < 0.58) { const c = u < 0.08 ? 0x5a5e68 : 0x3a3e48; m.set(x, y0 + 3, z, c); m.set(x, y0 + 4, z, c); }
  }
  for (const [sx, sz] of [[-33, cz - 33], [33, cz - 33], [-33, cz + 33], [33, cz + 33]]) m.box(cx + sx - 1, y0 + 6, sz - 1, cx + sx + 1, y0 + 6, sz + 1, SILVER, 'chrome'); // screws
  for (const sx of [-26, 26]) m.box(cx + sx - 5, 0, 0, cx + sx + 5, D - 1, 4, BLK_L);                // the feet
  return m.done();
}

// A run of the heat sink (Overclock Alley): an aluminium base plate with tall fins across it, two tiles long (x).
// The wall beside the long straight is a row of these.
export function heatSinkModel() {
  const X = 56, Y = 32, Z = 40, m = builder(X, Y, Z);
  m.box(0, 0, 0, X - 1, Y - 1, 4, 0x8a929e);
  for (let x = 2; x < X; x += 7) for (let z = 5; z < Z; z++) for (let y = 1; y < Y - 1; y++) {
    const c = z === Z - 1 ? 0xe0e6ee : z % 11 === 0 ? 0x9aa2ae : 0xb4bcc8;
    m.set(x, y, z, c, 'chrome'); m.set(x + 1, y, z, c, 'chrome');
  }
  return m.done();
}

// One of the Capacitor Bank's cans (Charlie's Mainframe): his studio's big black and gold electrolytic, beside the
// north straight. Twice the scenery capacitor's height.
export const BANK_CAP_TOP = 86;
export function bankCapModel() {
  const S = 25, c = 12, m = builder(S, S, 90);
  for (let z = 0; z < 88; z++) for (let x = 0; x < S; x++) for (let y = 0; y < S; y++) {
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), r = z < 4 ? 12 : 11;
    if (d > r) continue;
    if (z < 4) { m.set(x, y, z, BLK); continue; }
    if (z >= 84) {
      const vent = (Math.abs(dx - dy) < 0.8 || Math.abs(dx + dy) < 0.8) && d < 8 && z === 87;
      if (z === 87 || d > r - 1) m.set(x, y, z, vent ? 0x4a4e56 : d > r - 1 ? SILVER_D : SILVER, vent ? undefined : 'chrome');
      continue;
    }
    if (d < r - 1) continue;
    const a = Math.atan2(dy, dx);
    let col = (x + z) % 9 === 0 ? BLK_L : 0x16141c;
    if (a > 0.1 && a < 1.0) col = GOLD;                     // the polarity stripe, in gold
    if (z === 80 || z === 81) col = BLK_L;                  // the crimp ring
    if (z > 30 && z < 36 && !(a > 0.1 && a < 1.0)) col = GOLD; // a gold band
    m.set(x, y, z, col, col === GOLD ? 'chrome' : undefined);
  }
  return m.done();
}

// An antenna tower (Charlie's Mainframe, on the corners): a black lattice mast with gold bracing, topped by a TV set's
// rabbit ears. ANTENNA_TIPS are the two ear tips, [dx, dy, z] from the anchor in voxels, for the blinking lights.
export const ANTENNA_TIPS = [[-11, 0, 150], [11, 0, 150]];
export function antennaModel() {
  const S = 31, c = 15, m = builder(S, S, 156);
  for (const [x, y] of [[3, 3], [27, 3], [3, 27], [27, 27]]) rod(m, [x, y, 0], [c + (x - c) * 0.25, c + (y - c) * 0.25, 108], 0.8, BLK_L);
  for (let z = 8; z < 104; z += 12) for (let i = 0; i < 4; i++) { // cross-bracing, gold
    const k = 1 - (z / 108) * 0.75, a = c - 12 * k, b = c + 12 * k, q = [[a, a], [b, a], [b, b], [a, b]];
    rod(m, [...q[i], z], [...q[(i + 1) % 4], z + 10], 0.5, GOLD);
  }
  m.box(c - 6, c - 6, 108, c + 6, c + 6, 116, 0x6a4628);       // the set's wooden base box
  m.box(c - 6, c - 6, 116, c + 6, c + 6, 117, 0xcfc4a8);
  ball(m, c, c, 119, 3, SILVER);
  for (const [dx, , z] of ANTENNA_TIPS) rod(m, [c, c, 119], [c + dx, c, z], 0.7, CHROME, 'chrome');
  for (const [dx, , z] of ANTENNA_TIPS) ball(m, c + dx, c, z, 1.6, SILVER);
  return m.done();
}
