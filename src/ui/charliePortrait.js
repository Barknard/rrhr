import { builder } from '../render/voxel/builder.js';
import { shade } from '../render/voxel/color.js';

// Computer Chip Charlie's bust (Series 2's boss): an old wood-and-beige TV set for a head, stapled onto the neck of a
// bodybuilder whose tuxedo is two sizes too small. The set: a curved glass screen with his face drawn in glowing
// pixels (big square eyes, raised showman's brows, a grin), a rolling scanline, rabbit ears. The body: traps up to
// where his ears would be, boulder shoulders and biceps straining the sleeves, pecs pulling the jacket open round
// one button, the sleeves burst down the biceps with veins standing out, a seam split on the left shoulder, an open
// collar over a neck as thick as the set is wide, a tie pulled loose. The join: a ring of surgical staples from the
// raw top of the neck up into the TV's cabinet, bleeding down the neck. Same frame rule as King Cinder's: frames 0/1
// flicker the screen (and on 1 the veins pulse up off the arms), 2/3 the same with the mouth open and the pecs
// flexed, bulging the jacket, for the talking head. +x is the face side, z up.
const X = 40, Y = 46, Z = 79, CY = 22.5;
const CASE = [0x5a3a22, 0x6a4628, 0x7a522e], BEZEL = 0xcfc4a8, BEZEL_LO = 0xa89c80, GLASS = 0x0c1a14;
const SUIT = 0x3a3748, SUIT_HI = 0x5e5876, SUIT_LO = 0x1c1a24, LAPEL = 0xd8b040, SHIRT = 0xf0ece0, SHIRT_LO = 0xc8c2b4;
const SKIN = 0xc98a5c, SKIN_LO = shade(SKIN, 0.78), RAW = 0xb4524a, RAW_D = 0x7a2426, STAPLE = 0xd0d6e0;
const VEIN = 0x6a4a86, VEIN_UP = 0xb04a7a, BLOOD = 0xa0141c, BLOOD_D = 0x620a10, TIE = 0xc8202a, TIE_D = 0x8a141c;
const NECK = { x: 22, r: 7, z0: 20, z1: 38 }; // the neck, a stump on a column of muscle
const TV_Z = 38;                                // the set's underside, where the staples go in

const e2 = (a, b, c) => a * a + b * b + c * c;
const sup = v => Math.abs(v) ** 2.5; // a squarish ellipsoid: a torso, not a ball
const TOP = 27;                      // the top of the shoulders
const BX = 5;                        // the body sits forward of the set, so the neck and its staples show
// The body: a slab of a chest, traps, deltoids, biceps and pecs, all one tuxedo.
function inBody(x, y, z, flex = false) {
  x -= BX;
  if (z > TOP) return false;
  const dy = y - CY, ay = Math.abs(dy);
  return sup((x - 16) / 9.5) + sup(dy / 13) + sup((z - 9) / 17) <= 1      // the chest
    || e2((x - 13) / 8, dy / 14, (z - 22) / 5.5) <= 1                    // traps, sloping from the neck to the shoulders
    || e2((x - 15) / 7, (ay - 15.5) / 6.5, (z - 19) / 6.5) <= 1          // the deltoids, boulders
    || e2((x - 17) / 6.5, (ay - 17) / 5.5, (z - 7) / 10) <= 1            // the biceps, swelling the sleeves
    || (z <= 21 && pecE(x, ay, z, flex) <= 1);                          // the pecs, pushing the jacket forward
}
// The pecs; flexed (while he talks) they swell two voxels further out of the jacket and up toward the collar.
function pecE(x, ay, z, flex) {
  return flex ? e2((x - 24) / 7, (ay - 7) / 8, (z - 16.5) / 7) : e2((x - 21) / 5, (ay - 6) / 6.5, (z - 16) / 5);
}

// A vein on a bared bicep, at a distance a from the middle and height z: one trunk winding up the arm, two branches.
const vein = (a, z) => Math.abs(a - (17.5 + Math.sin(z * 0.8) * 1.1)) < 0.7
  || (z >= 7 && z <= 10 && Math.abs(a - (17.5 + (z - 7) * 0.8)) < 0.5)
  || (z >= 3 && z <= 6 && Math.abs(a - (16.5 - (6 - z) * 0.7)) < 0.5);

export function charlie(frame) {
  const m = builder(X, Y, Z), flick = frame & 1, talk = frame >= 2;
  const ON = flick ? 0x8affc8 : 0x5aff9a, DIM = flick ? 0x2a7a54 : 0x1e6a44; // the screen's phosphor green

  // ---- the body ----
  for (let x0 = 0; x0 < X; x0++) for (let y = 0; y < Y; y++) for (let z = 0; z <= TOP; z++) {
    if (!inBody(x0, y, z, talk)) continue;
    const front = !inBody(x0 + 1, y, z, talk), dy = y - CY, ay = Math.abs(dy);
    const x = x0 - BX; // the body's own frame for the shapes below
    let c = SUIT;
    // the fabric shines where it is stretched thinnest: across the tops of the shoulders, biceps and pecs
    const delt = e2((x - 15) / 7, (ay - 15.5) / 6.5, (z - 19) / 6.5), bi = e2((x - 17) / 6.5, (ay - 17) / 5.5, (z - 7) / 10);
    const pec = z <= 21 ? pecE(x, ay, z, talk) : 9;
    const up = !inBody(x0, y, z + 1, talk);
    if ((delt <= 1.05 && (up || ay > 17)) || (bi <= 1.05 && ay > 19) || (pec <= 1.05 && front && z >= (talk ? 12 : 15))) c = SUIT_HI;
    if (front && x >= 18) {
      // the jacket can't close: a V of shirt between gold lapels, wider as it goes up, pinched at one button
      const vee = z < 12 ? 0 : 1.6 + (z - 12) * 0.3;
      if (ay < vee) c = z === 16 || z === 17 ? (ay < 0.6 ? SKIN : SHIRT_LO) : SHIRT; // a gap between the shirt's buttons
      else if (ay < vee + 2.6 && z >= 12) c = LAPEL;
      else if (z >= 6 && z <= 22 && ay < 14) {
        // pull lines: creases fanning out from the button toward the shoulders and down
        const ang = Math.atan2(z - 11, ay), r = Math.hypot(z - 11, ay);
        if (r > 3 && Math.abs(((((ang * 180) / Math.PI) % 24) + 24) % 24 - 12) < 2.2) c = SUIT_HI;
      }
    }
    if (front && x >= 18 && ay < 1 && z === 11) c = LAPEL; // the one button, holding on
    if (up && dy < -12.5 && dy > -18.5 && Math.abs(x - 15) < 5) {
      // the left shoulder seam has split: skin showing through, white threads across the gap
      c = Math.abs(x - 15) < 3 && Math.abs(dy + 15.5) < 1.6 ? (x % 3 ? SKIN : SHIRT) : SUIT_LO;
    }
    // the sleeves have burst down the fronts of the biceps: skin through the tear, veins standing out on it
    if (bi <= 1.05 && front && ay > 13.5 && z >= 1 && z <= 14) {
      const tear = Math.abs(ay - 17.5 - Math.sin(z * 0.9) * 0.6) - (z > 2 && z < 13 ? 2.6 : 1.4);
      if (tear < 0) c = vein(ay, z) ? VEIN : SKIN;
      else if (tear < 1) c = SUIT_LO; // the torn edge
    }
    if (!inBody(x0, y, z - 1, talk) && z > 0) c = SUIT_LO; // the undersides of the arms in shadow
    m.set(x0, y, z, c);
    if (c === VEIN && flick) m.set(x0 + 1, y, z, VEIN_UP); // a pulse: the vein swells up off the arm
  }
  // the thread hanging off the jacket where the second button popped
  for (let i = 0; i < 3; i++) m.set(BX + 25 + (i > 1 ? 1 : 0), CY + 0.5, 7 - i, SHIRT_LO);

  // ---- the neck ----
  for (let x = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = NECK.z0; z <= NECK.z1; z++) {
    const dx = x - NECK.x, dy = y - CY, r = NECK.r + (z < 28 ? 1.5 : z < 31 ? 0.6 : 0) + (z > NECK.z1 - 3 ? 0.5 : 0); // flared into the traps
    if (dx * dx + dy * dy > r * r) continue;
    const ring = Math.hypot(dx, dy) > r - 1.3;
    let c = SKIN;
    if (ring && dx > 2 && Math.abs(Math.abs(dy) - 3) < 0.8 && z < NECK.z1 - 4) c = SKIN_LO; // the cords of the neck
    if (ring && z >= NECK.z1 - 2) c = (x + y + z) % 3 ? RAW : RAW_D;                // the raw rim where the head was
    m.set(x, y, z, c);
  }
  // the shirt collar, too small and its top button undone, open at the front over the neck
  for (let a = 0; a < 48; a++) {
    const th = (a / 48) * Math.PI * 2, x = NECK.x + Math.cos(th) * (NECK.r + 1.4), y = CY + Math.sin(th) * (NECK.r + 1.4);
    if (Math.cos(th) < -0.3 || Math.cos(th) > 0.93) continue;
    m.set(x, y, 25, SHIRT); m.set(x, y, 26, SHIRT); m.set(x, y, 27, SHIRT_LO);
  }
  // a loose tie: the knot pulled down below the open collar, hanging a little off true down the shirt
  const frontX = (y, z) => { for (let x = X - 1; x >= 0; x--) if (inBody(x, y, z, talk)) return x; return -1; };
  for (let z = 10; z <= 24; z++) {
    const knot = z >= 21, yc = CY + 0.6 + (24 - z) * 0.06, w = knot ? 1.6 : z <= 11 ? 0.6 : 1.1;
    for (let y = Math.floor(yc - w); y <= Math.ceil(yc + w); y++) {
      if (Math.abs(y - yc) > w) continue;
      const fx = z >= 23 ? NECK.x + NECK.r + 1 : frontX(y, z);
      if (fx >= 0) m.set(fx + 1, y, z, knot && Math.abs(y - yc) > 1 ? TIE_D : (z + y) % 4 === 0 ? TIE_D : TIE);
    }
  }

  // ---- the staples: a ring of them round the front and sides, from the neck up into the cabinet ----
  for (let a = -3; a <= 3; a++) {
    const th = a * 0.5, ox = Math.cos(th), oy = Math.sin(th), px = -oy, py = ox; // out from the neck, and along it
    const cx = NECK.x + ox * (NECK.r + 1.2), cy = CY + oy * (NECK.r + 1.2);
    for (let z = NECK.z1 - 3; z <= TV_Z + 1; z++) for (const w of [0, 1]) m.set(cx + px * w, cy + py * w, z, STAPLE, 'chrome'); // the crown
    for (const w of [0, 1]) m.set(cx - ox + px * w, cy - oy + py * w, NECK.z1 - 3, STAPLE, 'chrome'); // the leg bent into the neck
    m.set(cx - ox, cy - oy, NECK.z1 - 4, RAW_D);                                                       // and its puncture
    // and it bleeds: a run down the neck from each puncture, some longer than others, pooling on the collar
    const len = 3 + Math.round(((a * 7 + 11) % 5) * 1.6), bx = NECK.x + ox * (NECK.r - 0.3), by = CY + oy * (NECK.r - 0.3);
    for (let i = 0; i <= len; i++) m.set(bx, by + (i > 4 ? Math.sign(oy) * 0.4 : 0), NECK.z1 - 4 - i, i === len ? BLOOD_D : BLOOD);
    if (len >= 9 && Math.cos(th) > 0) m.set(NECK.x + ox * (NECK.r + 1.6), CY + oy * (NECK.r + 1.6), 27, BLOOD); // a spot on the collar
  }
  // blood seeping out round the whole seam, and dripping off the bottom edge of the set
  for (let a = 0; a < 40; a++) {
    const th = (a / 40) * Math.PI * 2;
    if (Math.cos(th) < -0.2) continue;
    m.set(NECK.x + Math.cos(th) * (NECK.r + 0.2), CY + Math.sin(th) * (NECK.r + 0.2), NECK.z1 - 2, a % 3 ? BLOOD : BLOOD_D);
  }

  // ---- the TV head (drawn in the old bust's frame, moved back 3, across 4 and up 19 onto the neck) ----
  const DX = -3, DY = CY - 18.5, DZ = TV_Z - 19;
  const S = (x, y, z, c, mat) => m.set(x + DX, y + DY, z + DZ, c, mat);
  const B = (x0, y0, z0, x1, y1, z1, c, mat) => m.box(x0 + DX, y0 + DY, z0 + DZ, x1 + DX, y1 + DY, z1 + DZ, c, mat);
  const tcy = 18.5, x0 = 6, x1 = 30, y0 = 3, y1 = 34, z0 = 19, z1 = 46;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const edge = (y === y0 || y === y1) + (z === z0 || z === z1);
    if (edge >= 2) continue; // rounded corners
    if (x > x0 && x < x1 - 1 && y > y0 && y < y1 && z > z0 && z < z1) continue; // hollow: only the shell is ever seen
    S(x, y, z, x >= x1 - 1 ? BEZEL : CASE[(x + Math.floor(z / 3)) % 3]);
  }
  for (let y = y0 + 3; y <= y1 - 8; y++) for (let z = z0 + 3; z <= z1 - 3; z++) {
    const u = (y - (y0 + y1 - 5) / 2) / 12, v = (z - (z0 + z1) / 2) / 12;
    if (Math.abs(u) > 1 || Math.abs(v) > 1) continue;
    S(x1 + 1, y, z, GLASS); // the screen bulges out a voxel past the bezel
    if (u * u + v * v < 0.6) S(x1 + 2, y, z, GLASS);
  }
  // the control strip on the right of the screen: two knobs and a speaker grille
  for (const z of [38, 33]) B(x1 + 1, y1 - 5, z, x1 + 2, y1 - 3, z + 2, BEZEL_LO);
  for (let z = z0 + 3; z <= 29; z += 2) B(x1 + 1, y1 - 5, z, x1 + 1, y1 - 3, z, 0x3a342a);
  const scr = (y, z, c) => S(x1 + 2 + (Math.abs(y - 15.5) < 8 && Math.abs(z - 32.5) < 7 ? 1 : 0), y, z, c, 'emit');
  // the face on the screen: big square eyes with a glint, raised showman's brows, a grin (open when talking)
  for (const ey of [11, 20]) {
    for (let dy = 0; dy < 3; dy++) for (let dz = 0; dz < 3; dz++) scr(ey + dy, 34 + dz, ON);
    scr(ey + 1, 36, 0xffffff);
    for (let dy = -1; dy < 4; dy++) scr(ey + dy, 39 + (dy === -1 || dy === 3 ? 0 : 1), ON);
  }
  if (talk) {
    for (let y = 10; y <= 22; y++) for (let z = 25; z <= 29; z++) {
      const rim = z === 25 || z === 29 || y === 10 || y === 22;
      if (rim) scr(y, z, ON); else if (z === 28) scr(y, z, y % 2 ? 0xffffff : DIM); // teeth
    }
  } else {
    for (let y = 9; y <= 23; y++) scr(y, 28 - (y >= 11 && y <= 21 ? 1 : 0) - (y >= 13 && y <= 19 ? 1 : 0), ON); // the grin curves down in the middle
  }
  for (let y = y0 + 3; y <= y1 - 8; y++) scr(y, 24 + ((frame * 5) % 18), DIM); // the rolling scanline
  // rabbit ears: two chrome rods out of the top, a tip ball on each
  for (const [dy, lean] of [[-1, -0.45], [1, 0.45]]) for (let t = 0; t <= 11; t++) {
    const y = tcy + dy * 3 + lean * t, z = z1 + 1 + t;
    S(15, Math.round(y), z, 0xc9cfd9, 'chrome');
    if (t === 11) B(14, Math.round(y) - 1, z, 16, Math.round(y) + 1, z + 2, flick && dy > 0 ? 0xff4a4a : 0xc9cfd9, flick && dy > 0 ? 'emit' : 'chrome');
  }
  B(13, tcy - 2, z1 + 1, 17, tcy + 2, z1 + 2, BEZEL_LO); // the antenna's base
  return m.done();
}
