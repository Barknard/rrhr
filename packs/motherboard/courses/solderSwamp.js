// A course of THE MOTHERBOARD (packs/motherboard/pack.js). What each field means: src/kit/packs.js.
// The technical one: slow corners, tight lines, braking wins. The Breadboard is a raised deck folded into four
// hairpins; the low road runs past the solder pools.
export default {
  key: 'solderSwamp',
  name: 'SOLDER SWAMP',
  size: 90,
  width: 4.4,
  theme: 'circuit', look: 'swamp',
  points: [
    [48, 81, 0], [59, 80, 0], [66, 76, 0],                                      // start/finish, the short straight, the tight left
    [68, 68, 8], [68, 62, 16],                                                    // up onto the Breadboard
    [68, 34, 16], [60, 34, 16], [60, 70, 16], [52, 70, 16], [52, 34, 16],        // Breadboard: hairpins 1 and 2
    [44, 34, 16], [44, 70, 16], [36, 70, 16], [36, 34, 16],                      // Breadboard: hairpins 3 and 4
    [36, 28, 8], [35, 22, 0],                                                     // down off the deck
    [30, 16, 0], [20, 16, 0], [14, 22, 0],                                        // round the top corner
    [20, 30, 0], [14, 38, 0], [20, 46, 0], [14, 54, 0], [18, 60, 0],             // the Pin Forest slalom
    [18, 64, 24], [18, 74, 6],                                                    // kicker, the jump over the Burnt Sector
    [21, 80, 0], [30, 82, 0], [40, 82, 0],                                        // the low road past the solder pools
  ],
  pits: [{ seg: 24, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 240, 295, 350],
  pads: [6],
  lava: [[74, 22, 88, 76], [42, 4, 72, 30], [25, 30, 32, 74]],
  hazards: [{ kind: 'solder', s: 346, off: -1.0, r: 0.9 }, { kind: 'solder', s: 351, off: 1.1, r: 0.9 }, { kind: 'solder', s: 356, off: -0.4, r: 1.0 }], // on the low road, clear of the grid
  landmarks: [
    { type: 'breadboard', x: 52, y: 52 },                              // the raised deck is the Breadboard
    { type: 'iron', x: 80, y: 50 },                                    // hanging over the swamp
    { type: 'pinForest', x: 17, y: 40, x0: 8, y0: 20, x1: 26, y1: 62 }, // through-hole pins round the slalom
  ],
  seed: 57,
};
