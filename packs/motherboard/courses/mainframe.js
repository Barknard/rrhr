// A course of THE MOTHERBOARD (packs/motherboard/pack.js). What each field means: src/kit/packs.js.
// The boss course: a ring road round Charlie's Big Screen, a deck and a jump over a broken trace on the east, the
// straight past the Capacitor Bank, the Ribbon Causeway out over the screen and back, a jump over the west trace.
export default {
  key: 'mainframe',
  name: "CHARLIE'S MAINFRAME",
  size: 112,
  width: 5,
  theme: 'circuit', look: 'mainframe',
  points: [
    [46, 92, 0], [64, 92, 0], [84, 92, 0], [98, 90, 0], [106, 82, 0],   // start/finish and the bottom of the ring
    [106, 68, 0], [106, 58, 12], [106, 50, 16],                          // up the east side onto a deck
    [106, 42, 24], [106, 32, 6], [104, 22, 0], [96, 13, 0],              // kicker, the jump over the east broken trace, the corner
    [84, 10, 0], [68, 10, 0],                                            // the north straight past the Capacitor Bank
    [62, 17, 8], [60, 26, 16], [60, 54, 16], [54, 62, 16], [40, 62, 16], [34, 54, 16], [34, 26, 16], // the Ribbon Causeway over the Big Screen and back
    [34, 20, 8], [29, 12, 0], [19, 9, 0], [11, 14, 0],                   // off the causeway, the top corner
    [8, 26, 0], [8, 44, 0], [8, 52, 24], [8, 62, 6],                     // down the west side: the kicker over the west broken trace
    [8, 72, 0], [11, 83, 0], [24, 92, 0],                                // down to the line
  ],
  pits: [{ seg: 8, t0: 0.08, t1: 0.42 }, { seg: 27, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 240, 300, 385],
  pads: [6],
  lava: [[38, 28, 56, 58], [14, 27, 30, 80], [66, 22, 100, 84]],
  hazards: [{ kind: 'arc', s0: 152, s1: 158, off0: -2.5, off1: 2.5 }], // across the north straight
  landmarks: [
    { type: 'bigScreen', x: 47, y: 44 },               // the giant CRT inside the ring, in place of the open ground there
    { type: 'capacitors', x: 77, y: 4.5, len: 14 },    // the Capacitor Bank behind the north straight
    { type: 'antenna', x: 8, y: 8 }, { type: 'antenna', x: 110, y: 8 }, // on the top corners
  ],
  seed: 69,
};
