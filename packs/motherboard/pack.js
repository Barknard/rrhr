// Series 2, THE MOTHERBOARD (Computer Chip Charlie): the manifest. A living circuit board instead of the lava world.
// The game finds this pack through packs/index.js and builds TRACKS, SERIES and the boss tables from it
// (src/kit/packs.js, which says what every field means). Its world is theme/ (the circuit board, its props, landmarks
// and the Big Screen). Its cars, weapons, hazards, lines, transmissions and voice still live in the engine's tables
// until the kit lanes K4 and K5 move them here (docs/series-kit/KIT-DESIGN.md).
// The courses: theme 'circuit' draws the board (theme/theme.js, through the one baker); look picks its
// palette. The `lava` rects are the same decorative open ground as Series 1's, drawn as the data sea. The four layouts
// are the ones in the Series 2 plan (docs/series2/BUILD-NOTES.md), built the Series 1 way: a jump is a kicker point at
// height 24 and a drop point at 6 with the pit on the kicker's segment, decks sit at 16, and they escalate like
// Series 1 (90, 90, 100, 112).
// hazards (track/hazards.js): painted (always on, grip or speed only) until HAZARDS_LIVE turns them live.
//   strip { kind, s0, s1, off0, off1 }: along the road from s0 to s1, between two sideways offsets (+ is left)
//   blob  { kind, s, off, r }: a round patch r tiles across, centred off tiles from the centreline at s
// landmarks: the set pieces each course is built round, centred on x, y in grid tiles. theme/landmarks.js places
// them: voxel models standing beside the road (theme/models.js) or painted into the board.
import siliconSpeedway from './courses/siliconSpeedway.js';
import solderSwamp from './courses/solderSwamp.js';
import overclockAlley from './courses/overclockAlley.js';
import mainframe from './courses/mainframe.js';
import boss from './boss/boss.js';
import theme from './theme/theme.js';

export default {
  key: 'motherboard',
  name: 'THE MOTHERBOARD',
  order: 2,
  released: true, // released by the owner 2026-12-03 (series/release.js)
  // Opened by beating King Cinder. legacyKey: a save from before the series kit says Charlie was beaten by this key
  // ('charlie'; it always saved 'series3' with it)
  unlock: { needs: 'slagCircuit', legacyKey: 'charlie' },
  boss,
  theme, // the circuit board ('circuit': each course names it)
  // the store: salvaged parts in a bin of old electronics, the upgrade lines renamed to fit (words only: the prices
  // and what each line does are the one economy's, series/economy.js)
  shop: { title: 'THE SURPLUS BIN', lines: { engine: 'PROCESSOR', armor: 'SHIELDING', tires: 'TRACTION', nitro: 'OVERCLOCK' } },
  courses: [siliconSpeedway, solderSwamp, overclockAlley, mainframe], // race order; the last is the finale
  // stand-ins it ships with while the real ones are made (docs/series2/BUILD-NOTES.md; the series kit's checks read
  // this): no recordings of Charlie, borrowed music, the lava menus, first-pass rigs with no built damage
  // voice: Charlie's lines were rewritten 2026-12-03 (thick Glaswegian), his old takes are stale until recorded again
  placeholders: ['voice', 'music', 'backdrop', 'rig:overclock', 'rig:floppy', 'rig:dialUp', 'damage:overclock', 'damage:floppy', 'damage:dialUp'],
};
