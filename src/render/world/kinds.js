// The kinds of world pixel (bakeWorld.js packs them two bits a pixel). The names are the lava world's, the meanings
// every theme's: SOLID is ground copied as it is; LAVA the sea the composite works out per frame (lava, or Series 2's
// data sea); HOT ground that flickers between its base and hot colours (glowing rock, copper traces). BG is the
// bake's "nothing painted here yet", stored as LAVA.
export const KIND = { BG: 0, SOLID: 1, LAVA: 2, HOT: 3 };
// A theme's own pixel (Series 2: the Big Screen's glass). The bake paints it with this kind, the packed world stores it
// as kind 0 (free once BG is stored as lava), the composite copies it as ground, and then the theme's overlay draws it.
export const OWN_KIND = 4;
