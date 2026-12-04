// A course of THE SLAG CIRCUIT (packs/slagCircuit/pack.js). What each field means: src/kit/packs.js.
// Fast: long straights joined by wide sweepers. The sweeper walls are shallow-angled and the
// lava runs right up to them, so a fast hit on the outside is a fly-off.
export default {
  key: 'magmaMile',
  name: 'MAGMA MILE',
  size: 100,
  width: 5.6,
  points: [
    [12, 10, 0], [44, 10, 0], [78, 10, 0], [92, 11, 0], [94, 22, 0], // start/finish, the mile-long straight, then a hard right: the fly-off corner
    [94, 32, 0], [86, 46, 0], [70, 56, 0], [68, 66, 0], [80, 74, 0], // the S through the infield
    [92, 80, 0], [90, 87, 0], [80, 92, 0], [70, 92, 0],              // bottom-right sweeper onto the back straight
    [62, 92, 24], [52, 92, 6],                                       // the kicker and the jump over the magma channel
    [44, 92, 0], [30, 92, 0], [18, 88, 0], [10, 80, 0],              // west along the bottom, the sweeper up
    [8, 68, 0], [16, 56, 0], [34, 48, 0], [34, 38, 0], [16, 30, 0],  // the long left-right-left up the west side
    [8, 20, 0],
  ],
  pits: [{ seg: 14, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 240, 295, 350],
  pads: [6],
  lava: [[34, 22, 70, 44], [36, 60, 68, 82], [0, 0, 8, 10]],
  seed: 33,
};
