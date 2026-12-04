import { drawDisc } from '../../../src/kit/api.js';
import {
  crystalModel, pinModel, ironModel, IRON_TIP, cpuSocketModel, fanModel, FAN_FRAMES, heatSinkModel, bankCapModel, antennaModel, ANTENNA_TIPS,
} from './models.js';

// Draws Series 2's standing landmarks (world.landmarks from the theme's painter, theme.js, placed by landmarks.js) and their
// moving parts: the soldering iron's glowing tip and smoke, the fan's blades, the antennas' blinking ears, the LED
// strip's lights in race order. The scene (render/scene.js) bakes each model the first time it is drawn and keeps it
// (k.sprite), and hands these the race's standings (k.standings). Browser only, apart from the pure helpers at the
// bottom (ledColours, screenMood), which the tests run.
export const MODELS = {
  crystal: crystalModel, pin: pinModel, iron: ironModel, cpuSocket: cpuSocketModel, heatSink: heatSinkModel,
  bankCap: bankCapModel, antenna: antennaModel,
  ...Object.fromEntries(Array.from({ length: FAN_FRAMES }, (_, k) => [`fan${k}`, () => fanModel(k)])),
};
const SHADOW = { pin: 6, bankCap: 14, antenna: 14 }; // a ground shadow disc under the thin ones, radius in px

// The model keys a world shows, baked on its first frame (the intro tour), so no landmark costs a hitch mid-race.
export const warmKeys = world => world.landmarks.flatMap(p => (p.model === 'fan' ? Array.from({ length: FAN_FRAMES }, (_, k) => `fan${k}`) : [p.model]));
const blit = (ctx, s, x, y) => ctx.drawImage(s.canvas, Math.round(x) - s.ox, Math.round(y) - s.oy);
const lit = (ctx, fn) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; fn(); ctx.restore(); };

// One standing landmark, at its turn in the depth sort. k: { view, t, sprite }.
export function drawLandmark(ctx, p, k) {
  const { view, t, sprite } = k, [x, y] = view(p.x, p.y, 0);
  if (SHADOW[p.model]) drawDisc(ctx, x + 2, y + 1, SHADOW[p.model], 8, 0x05030a);
  if (p.model === 'fan') { blit(ctx, sprite(`fan${Math.floor(t * 18) % FAN_FRAMES}`), x, y); return; }
  if (p.model === 'iron') {
    drawDisc(ctx, x + 3, y + 1, 12, 5, 0x05030a); // its shadow on the swamp below
    blit(ctx, sprite('iron'), x, y);
    const ty = y - IRON_TIP;
    lit(ctx, () => { drawDisc(ctx, x, ty + 1, 9, 4 + Math.round(2 * Math.sin(t * 5)), 0x803010); drawDisc(ctx, x, ty + 1, 3, 12, 0xffb43a); });
    for (let i = 0; i < 5; i++) { // smoke curling up past the barrel
      const u = (t * 0.35 + i / 5) % 1, sx = x + Math.sin(u * 6 + i) * 6 - u * 30, sy = ty - 4 - u * 80;
      drawDisc(ctx, sx, sy, 3 + u * 9, Math.round(9 * (1 - u)), 0x6a6e74, 0x9aa0a8);
    }
    return;
  }
  blit(ctx, sprite(p.model), x, y);
  if (p.model === 'antenna') { // the rabbit ears' tips blink red, one after the other
    ANTENNA_TIPS.forEach(([dx, dy, z], i) => {
      if (Math.floor(t * 1.6 + i + p.x * 0.1) % 2) return;
      const tx = x + dx - dy, ty = y + (dx + dy) / 2 - z;
      lit(ctx, () => { drawDisc(ctx, tx, ty, 7, 5, 0x801018); drawDisc(ctx, tx, ty, 2, 12, 0xff3040); });
    });
  }
}

// The LED strip's lights (Silicon Speedway), on the ground under everything standing: split into one block per car,
// in race order from the leading end (the west end, where the Data Bus runs to), each block in that car's colour,
// with a chase running along it.
export function drawLedStrip(ctx, world, race, { view, t, standings }) {
  const s = world.ledStrip;
  if (!s) return;
  const cols = ledColours(race, Math.floor(s.x1 - s.x0) + 1, standings);
  lit(ctx, () => cols.forEach((c, i) => {
    const [x, y] = view(s.x0 + i, s.y, 0), on = (((i - t * 9) % 4) + 4) % 4 < 1.2;
    drawDisc(ctx, x, y, on ? 10 : 7, on ? 7 : 4, c); // the glow on the board
    drawDisc(ctx, x, y, 3, 16, c);                     // the lit lens in that car's colour
    if (on) drawDisc(ctx, x, y, 1, 16, 0xffffff);      // the chase's hot centre
  }));
}

// ---- pure helpers (tests) ----

const hexInt = c => (typeof c === 'number' ? c : parseInt(String(c ?? '#ffffff').replace('#', ''), 16) || 0xffffff);
// The strip's n LED colours: race order (standings(race), game/race.js) from index 0 (the leading end), one equal
// block per car.
export function ledColours(race, n, standings) {
  const order = standings(race), out = [];
  for (let i = 0; i < n; i++) out.push(hexInt(order[Math.min(order.length - 1, Math.floor((i * order.length) / n))]?.color));
  return out;
}

// What the Big Screen shows this frame (bigScreen.js SCREEN_MOODS): 'static' for a moment after Charlie is hit
// (armor lost, shorted out by an Arc Coil or EMP Pulse, or wrecked), 'grin' while he leads, 'glare' while he is
// behind. A race without Charlie shows him grinning: it is his studio. mem keeps what the last frame saw.
const MEMS = new WeakMap();
export const STATIC_SECS = 0.8;
export function screenMood(race, standings) {
  const c = race.cars.find(car => car.stats?.glitchTrail);
  if (!c) return 'grin';
  let mem = MEMS.get(race);
  if (!mem) MEMS.set(race, (mem = { armor: c.armor, until: -1 }));
  const hit = c.wrecked || c.status?.shorted > 0 || c.armor < mem.armor - 0.01;
  mem.armor = c.armor;
  if (hit) mem.until = race.time + STATIC_SECS;
  if (race.time < mem.until) return 'static';
  return standings(race)[0] === c ? 'grin' : 'glare';
}
