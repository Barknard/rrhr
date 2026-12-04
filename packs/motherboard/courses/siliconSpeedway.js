// A course of THE MOTHERBOARD (packs/motherboard/pack.js). What each field means: src/kit/packs.js.
// The welcome track: wide and readable, and it teaches that light on the board means speed.
export default {
  key: 'siliconSpeedway',
  name: 'SILICON SPEEDWAY',
  size: 90,
  width: 5.0,
  theme: 'circuit', look: 'speedway',
  points: [
    [80, 86, 0], [60, 86, 0], [40, 86, 0], [21, 85, 0],                        // start/finish on the Data Bus, west along the south edge
    [10, 79, 0], [4, 66, 0], [4, 48, 0], [7, 33, 0], [15, 19, 0], [26, 9, 0], // the big right sweeper round the Clock Crystal
    [36, 8, 0], [42, 15, 8], [44, 23, 16],                                     // the climb onto the Northbridge
    [48, 36, 16], [56, 40, 16], [63, 40, 16],                                  // across the chip, flat and wide
    [67, 40, 24], [76, 40, 6],                                                 // the kicker off its far edge, over the Broken Trace
    [79, 32, 0], [79, 17, 0], [83, 9, 0], [87, 14, 0], [87, 38, 0],            // round the top corner and down the east side
    [78, 52, 0], [87, 62, 0], [75, 71, 0], [87, 79, 0], [86, 83, 0],           // Resistor Row: the esses back onto the bus
  ],
  pits: [{ seg: 16, t0: 0.08, t1: 0.42 }],
  crates: [20, 74, 128, 180, 240, 290, 326],
  pads: [6],
  lava: [[16, 30, 32, 72], [46, 60, 72, 76]],
  hazards: [{ kind: 'dataBus', s0: 2, s1: 56, off0: 0.5, off1: 2.1 }], // a lit lane down one side of the bus
  landmarks: [
    { type: 'crystal', x: 24, y: 52 },                                                // the Clock Crystal in the sweeper
    { type: 'northbridge', x: 59.5, y: 40, text: 'NB6600', pin1: [43.5, 26.6] },      // its part number on the deck, pin 1 at the top
    { type: 'ledStrip', x: 51, y: 81.4, len: 42 },                                      // beside the Data Bus, lit in race order
  ],
  seed: 51,
};
