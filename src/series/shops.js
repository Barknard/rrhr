import { packOf, PACKS } from '../kit/packs.js';

// Each series' store: the same store (series/store.js, series/economy.js) under the series' own sign, with the upgrade
// lines renamed to fit, from its pack's `shop` (packs/<key>/pack.js): { title, lines?, words? }. Only names change;
// prices and effects stay ECONOMY's.
// The shop of the series with this key (the series view's seriesKey); the first series' when there is none.
export const shopFor = key => packOf(key)?.shop ?? PACKS[0].shop;
