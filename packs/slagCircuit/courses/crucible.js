// A course of THE SLAG CIRCUIT (packs/slagCircuit/pack.js). What each field means: src/kit/packs.js.
// The boss course: a ring road around a big lava lake, a raised deck, a jump over a pit on
// the east and the west, and a deck that pokes out over the lake and folds back on itself.
export default {
  key: 'crucible',
  name: "KING CINDER'S CRUCIBLE",
  size: 112,
  width: 5,
  points: [
    [30, 98, 0], [48, 98, 0], [68, 98, 0], [86, 98, 0], [96, 94, 0], // start/finish and the bottom straight
    [101, 84, 0], [101, 70, 0], [101, 60, 12], [101, 52, 16],            // up the east side, climbing onto a deck
    [101, 44, 24], [101, 34, 6], [98, 26, 0],                          // kicker, the jump over the east pit, the drop
    [88, 22, 0], [74, 22, 0],                                        // the north-east corner
    [72, 30, 8], [72, 38, 16], [72, 62, 16], [70, 70, 16], [60, 70, 16], [58, 62, 16], [58, 38, 16], // the causeway out over the lake and back
    [58, 26, 4], [54, 22, 0], [42, 22, 0], [34, 26, 0], [30, 34, 0], // down off the causeway, west along the top
    [30, 44, 0], [30, 52, 24], [30, 62, 6],                          // kicker, the jump over the west pit
    [30, 70, 0], [24, 78, 0], [24, 86, 0], [26, 94, 0],              // the west side, back to the line
  ],
  pits: [{ seg: 9, t0: 0.08, t1: 0.42 }, { seg: 27, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 240, 295, 350],
  pads: [6],
  lava: [[34, 30, 96, 90], [38, 102, 60, 108]],
  seed: 45,
};
