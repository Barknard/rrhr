// A course of THE MOTHERBOARD (packs/motherboard/pack.js). What each field means: src/kit/packs.js.
// The fast one: the longest straight in the series and a board edge that punishes greed.
export default {
  key: 'overclockAlley',
  name: 'OVERCLOCK ALLEY',
  size: 100,
  width: 5.6,
  theme: 'circuit', look: 'alley',
  points: [
    [84, 95, 0], [60, 95, 0], [36, 95, 0], [18, 95, 0], [8, 90, 0],  // flat out past the heat sink fins, west along the bottom edge
    [5, 80, 0],                                                      // the hard right: the fly-off corner
    [10, 68, 0], [26, 60, 0], [32, 48, 0], [24, 36, 0], [12, 26, 0], // the fast S round the CPU socket
    [10, 14, 0], [20, 5, 0], [34, 5, 0], [50, 5, 0],                 // onto the Fan Straight
    [58, 5, 24], [68, 5, 6],                                         // the kicker and the jump over the RAM slot
    [80, 6, 0], [90, 12, 0], [94, 24, 0],                            // the top corner
    [84, 38, 0], [66, 48, 0], [70, 62, 0], [90, 70, 0], [95, 82, 0], [93, 92, 0], // the long left-right-left home
  ],
  pits: [{ seg: 15, t0: 0.08, t1: 0.42 }],
  crates: [20, 75, 130, 185, 250, 300, 350],
  pads: [6],
  lava: [[36, 14, 58, 60], [30, 68, 62, 88], [76, 48, 88, 60]],
  hazards: [{ kind: 'heat', s0: 101, s1: 174, off0: -2.8, off1: 2.8 }], // the whole S runs hot
  landmarks: [
    { type: 'cpu', x: 17, y: 48 },                    // the socket inside the S, lever up
    { type: 'paste', x: 13, y: 52.4, r: 1.5 },        // a spill of thermal paste beside it
    { type: 'fan', x: 34, y: 0.4 },                   // on the board's edge, facing the Fan Straight
    { type: 'heatSink', x: 52, y: 89.8, len: 60 },    // the fins along the long straight's inside
  ],
  seed: 63,
};
