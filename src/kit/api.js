// The kit API: the ONE engine module a series pack may import from (docs/series-kit/KIT-DESIGN.md section 2;
// tests/packsIndex.test.js holds every file under packs/ to its own folder and this file). It is a small, stable
// surface: an engine refactor keeps these names working, so it never breaks a pack. Everything here is pure at load
// (no DOM, no clock), because the world bake worker loads every pack too.
//
// ================================== THE WORLD THEME (packs/<key>/theme/theme.js) ==================================
// What makes a series' world look like itself. The engine does everything else: the ONE baker
// (render/world/bakeWorld.js) lays the tiles, finds the sea's edge and packs the layers; the ONE composite
// (render/world/composite.js) draws a frame; the scene (render/scene.js) bakes and draws the props and landmarks; the
// race loop (main.js) runs the ambience; the front end (ui/frontEnd.js) shows the menu backdrop. So a new look is one
// folder, and it gets the packed world, the fast bake, the run-cached composite, the track damage and the memory
// budget for free. The registry (src/kit/packs.js THEMES, themeOf) finds a theme by its key. Series 1's
// (packs/slagCircuit/theme/) is the plainest example; Series 2's (packs/motherboard/theme/) has landmarks and a live
// Big Screen. The kit's check 'theme' (src/kit/check.js) holds a pack to this shape.
//
// The pack's manifest imports it (its theme/theme.js) as its field theme, and its default export is:
//   key        camelCase, unique in the game. Every course of the pack names it (`theme: '<key>'` in its course file)
//              and the baked world carries it (painter's extra.theme), so the composite finds it again. The first
//              series' theme is the default world: its courses and worlds may leave it out.
//   painter(ctx)   once per bake. ctx: { track, terrain (bakeWorld.js makeTerrain: props, seaAt), put(x, y, rgb,
//              kind, hotRgb, heat), origin, W, H }. Returns:
//     ground(gx, gy, px, py, h, pitTile)   paints layer pixel (px, py), the ground at grid point (gx, gy) on a surface
//                                          of height h, through put (KIND.SOLID ground, KIND.LAVA the sea, KIND.HOT
//                                          ground that flickers to its hot colour, OWN_KIND a pixel overlay() draws)
//     wall(left, i, k, wallH, cx)          the colour of a raised deck's side wall pixel, k rows down, i across
//     edge                                 the sea's edge: { cliffRows, cliff(k, x) -> rgb, cliffHot(rgb, k) -> rgb,
//                                          cliffHeat(k), glowRows, glowHot(rgb, j) -> rgb, glowHeat(j) }: the k-th row
//                                          of cliff under the ground, and ground j pixels from the sea
//     props                                the scattered props ({ type, x, y }, types from `props` below)
//     extra                                fields the world carries for the scene (null: none); theme: '<key>' for
//                                          any theme but the first series', so the composite finds it
//   sea(gx, gy, t, b, wave, pal)   one sea pixel (ABGR) at grid point (gx, gy), time t, dither threshold b; wave is
//              sin(t*1.7 + gx*0.8 + gy*0.3), pal the world's seaPal. Runs per pixel per frame: the kit's budget
//              (check 'budgets': the composite median against the reference course) holds it to 60 fps.
//   glow(gx, gy, t, flick, f)      a hot pixel shows its hot colour when heat / 255 * glow(...) beats the dither
//              threshold; flick is sin(t*3.7 + gx*1.9 + gy*1.3), f is frame(t)
//   frame(t)   optional: one number worked out once a frame for glow
//   overlay(world, camX, camY, t, out, W, H)   optional: draws the theme's own pixels (OWN_KIND) after the composite
//   wallColours   optional: the deck walls' colours (0xRRGGBB), which the road-mark writers never paint over
//              (render/world/scars.js reads the first series' only, as before the kit)
//   props      { <type>: { model(), top?, smoke?, glow?(ctx, x, y, t, p) } }: each scattered prop type the painter
//              places. model() is a voxel model (builder below), baked once into the scene's sprites; top is the px
//              above the ground its top stands at; smoke: true puffs smoke from the top (main.js); glow draws its
//              lights over the sprite each frame (ctx, the prop's screen point, the time, the prop)
//   landmarks  optional: the set pieces its courses place ({ type, x, y } in a course's `landmarks`), drawn by the
//              scene with the hooks below. k: { view(gx, gy, zPx) -> [x, y], t, sprite(modelKey), standings(race) }
//     types               the landmark types a course may name (the kit checks every course against it)
//     models              { <model key>: () => voxel model }: sprite(key) bakes one the first time it shows
//     warm(world)         -> the model keys a baked world shows (baked on its first frame, so none hitches mid-race)
//     live(world, race, k)        optional: once a frame before the composite (Series 2: the Big Screen's mood)
//     ground(ctx, world, race, k) optional: drawn on the ground under everything standing (Series 2: the LED strip)
//     draw(ctx, p, k)     one of world.landmarks at its turn in the depth sort
//   seaFx      'embers' (sparks and bubbles rise from the sea in view) or null
//   ambient    { sound, gain }: the loop that plays under a race on its courses (a sound id, audio/soundMap.js), or null
//   backdrop   optional: (W, H, makeCanvas) -> { draw(ctx, t, dim) }, the menus' animated backdrop while this series is
//              picked on the title menu (dim: 0 title, 1 select, 2 behind text). None: the first series' backdrop,
//              and the pack lists 'backdrop' in its placeholders.
export { hash, Z_SCALE } from '../core/iso.js';
export { NOISE, NOISE2, sample } from '../render/world/noise.js';
export { shade, mix, abgr, rgbOf } from '../render/voxel/color.js';
export { KIND, OWN_KIND } from '../render/world/kinds.js';
export { kindAt } from '../render/world/packed.js';
export { builder } from '../render/voxel/builder.js';
export { rod, ball } from '../cars/rigs/parts.js';
export { drawDisc } from '../render/fx/drawFx.js';
