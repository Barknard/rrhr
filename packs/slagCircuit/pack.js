// Series 1, THE SLAG CIRCUIT (King Cinder): the manifest. The game finds this pack through packs/index.js and builds
// TRACKS, SERIES and the boss tables from it (src/kit/packs.js, which says what every field means). Its world is
// theme/ (the lava world, its props, ambience and menu backdrop). Its lines, transmissions and voice still live in the
// engine's tables until the kit lane K5 moves them here (docs/series-kit/KIT-DESIGN.md).
import slagPit from './courses/slagPit.js';
import cinderSwitchback from './courses/cinderSwitchback.js';
import magmaMile from './courses/magmaMile.js';
import crucible from './courses/crucible.js';
import boss from './boss/boss.js';
import theme from './theme/theme.js';

export default {
  key: 'slagCircuit',
  name: 'THE SLAG CIRCUIT',
  order: 1,
  released: true,
  // the first series: open from the start. legacyKey: a save from before the series kit says he was beaten by this
  // key ('boss'; it always saved 'series2' with it)
  unlock: { needs: null, legacyKey: 'boss' },
  boss,
  theme, // the lava world: the first series' theme is the default world and the default menu backdrop
  shop: { title: 'THE SLAG SHOP' },
  courses: [slagPit, cinderSwitchback, magmaMile, crucible], // race order; the last is the finale
};
