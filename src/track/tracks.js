// The courses and the series. They live in the series packs now, one folder each (packs/<key>/pack.js and
// packs/<key>/courses/<course>.js); the registry (src/kit/packs.js) builds TRACKS and SERIES from them in the shapes
// this file always exported, so everything that imports them here reads the same data.
// released: true lets players reach a series; false (or left out) LOCKS it (series/release.js). Releasing a series
// is that one flag in its pack.js.
export { TRACKS, SERIES } from '../kit/packs.js';
