// A course of THE SLAG CIRCUIT (packs/slagCircuit/pack.js). What each field means: src/kit/packs.js.
// Tight and technical: a long start straight, then a raised deck folded into four hairpins.
export default {
  key: 'cinderSwitchback',
  name: 'CINDER SWITCHBACK',
  size: 90,
  width: 4.4,
  points: [
    [22, 83, 0], [38, 83, 0], [58, 82, 0], [70, 82, 0], [80, 76, 0], // start/finish, the straight, a right-hander
    [80, 67, 8], [80, 58, 16],                                      // the ramp onto the switchback deck
    [44, 58, 16], [44, 50, 16], [70, 50, 16], [76, 50, 16], [76, 42, 16], // deck: hairpins 1 and 2
    [38, 42, 16], [38, 34, 16], [66, 34, 16], [72, 34, 16], [72, 26, 16], // deck: hairpins 3 and 4
    [72, 20, 8], [72, 14, 0],                                       // down off the deck
    [58, 12, 0], [44, 12, 0], [30, 14, 0], [22, 16, 0], [18, 24, 0], // fast stretch west, the corner
    [18, 32, 0], [18, 38, 24], [18, 48, 6],                          // kicker, then the jump over the cinder pit
    [18, 54, 0], [16, 60, 0], [14, 66, 0], [14, 74, 0], [17, 80, 0],            // esses back toward the line
  ],
  pits: [{ seg: 25, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 240, 295, 350],
  pads: [6],
  lava: [[24, 62, 34, 78], [48, 62, 66, 78], [48, 14, 64, 28], [76, 4, 88, 20]],
  seed: 21,
};
