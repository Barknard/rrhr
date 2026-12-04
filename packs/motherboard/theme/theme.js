import { hash, NOISE, NOISE2, sample, shade, mix, abgr, KIND, OWN_KIND, kindAt } from '../../../src/kit/api.js';
import { expandLandmarks, onIsland, clearOfLandmarks, LANDMARK_TYPES } from './landmarks.js';
import { screenPixel } from './bigScreen.js';
import { markGlyph, markWidth, markLayout } from './models.js';
import { MODELS, warmKeys, drawLandmark, drawLedStrip, screenMood } from './draw.js';
import { PROPS } from './props.js';

// Series 2's world theme: THE MOTHERBOARD, the circuit-board twin of Series 1's world, plugged into the one baker
// (render/world/bakeWorld.js) and the one composite (composite.js); src/kit/api.js says what a theme holds. Every
// piece of Series 1's world swapped one for one:
//   dark rock ground          -> green solder mask board, mottled
//   the lava sea              -> the data sea (sea() below: a fine grid with light pulses running along its lines)
//   glowing fissures          -> copper traces between pads and vias, lit gold as pulses run through (KIND.HOT)
//   rock glowing beside lava  -> the board's edge with a rim light
//   asphalt, red/white curbs  -> cool grey road with white silkscreen dashes, gold and black pin curbs
//   concrete deck walls       -> black chip package sides with a row of silver pins as the lip
//   smokestacks, beacons      -> capacitors and LED towers (props.js; the scene draws them by prop type)
// Each course's landmarks (course `landmarks`, placed by landmarks.js) keep the board under them and the
// props off them; the flat ones are painted here: the Northbridge's part number and pin 1 dot on its deck, the
// Breadboard deck (Solder Swamp), the LED strip beside the Data Bus, the thermal paste spill, the Big Screen's
// cabinet and glass (the glass is this theme's own pixel, OWN_KIND, lit per frame by overlay() through bigScreen.js).
// The standing ones go out as world.landmarks for the scene, which draws them through LANDMARKS (draw.js).
// Each course has its own look (course `look`): the board, its traces, the rim light and the data sea's colours.

// sea: [substrate, grid, glow, pulse, peak] for sea()
export const CIRCUIT_LOOKS = {
  // classic bright green board, cyan data, crisp white silkscreen: fresh out of the box
  speedway: { board: [0x0b2418, 0x2e7049], trace: 0xb87333, lit: 0xffcc66, rim: 0x3ab0e8, silk: 0xe8ecef, sea: [0x050a14, 0x0f2a50, 0x2a7ac0, 0x7ae0ff, 0xe0fbff] },
  // older olive board, brown flux stains, silver solder, dim amber LEDs
  swamp: { board: [0x1a200e, 0x47562a], trace: 0x9aa0aa, lit: 0xffb43a, rim: 0xd8a040, silk: 0xcfc8b0, stain: 0x3a2a14, sea: [0x0a0a0a, 0x2a2410, 0x6a5420, 0xffb43a, 0xfff0c0] },
  // the board runs hot: green going brown toward the CPU, orange LEDs, pulses shifting to magenta
  alley: { board: [0x1e1a0c, 0x4a5a2a], trace: 0xb87333, lit: 0xff8a2a, rim: 0xff6a2a, silk: 0xe8dcc8, stain: 0x3a240e, sea: [0x0e0510, 0x3a0f3a, 0x8a2a8a, 0xff4ad8, 0xffd0f4] },
  // Charlie's studio: matte black board, gold traces, the Big Screen glowing phosphor green, magenta at its edges
  mainframe: { board: [0x0a0a0e, 0x22222a], trace: 0xd8b040, lit: 0xfff0a0, rim: 0xff3ad8, silk: 0xd8d8e0, sea: [0x020a06, 0x0a2a14, 0x1a7a3a, 0x5aff9a, 0xd8ffe8] },
};
const WALL_RGB = [0x15151a, 0x0e0e12, 0x22222a, 0x1a1a20, 0x30303a, 0xc0c6cc, 0x6a6e76]; // package sides, seams, pins
const BB_WALL = [0xd8d4c8, 0xbcb8ac, 0xe6e2d6, 0xcac6ba, 0xa8a498];                         // the Breadboard's plastic sides
const BB = { plastic: 0xe8e4d8, plastic2: 0xdcd8cc, hole: 0x34322e, groove: 0xb4b0a4, red: 0xc83a30, blue: 0x3a58c0 };

// a point inside a rounded rect [x0, y0, x1, y1] with corner radius r
function inRR(x, y, [x0, y0, x1, y1], r) {
  if (x < x0 || y < y0 || x >= x1 || y >= y1) return false;
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return dx * dx + dy * dy <= r * r;
}
// the Big Screen's cabinet, bezel, knobs and glass at layer pixel (px, py): [colour, kind], or null outside it
function screenPaint(scr, px, py, r) {
  const { outer, glass, cab } = scr;
  if (!inRR(px, py, outer, scr.r)) return null;
  if (inRR(px, py, glass, 10)) return [0x03140a, OWN_KIND];
  if (!inRR(px, py, [outer[0] + cab, outer[1] + cab, outer[2] - cab, outer[3] - cab], scr.r - cab)) // the wooden cabinet
    return [[0x5a3a22, 0x6a4628, 0x7a522e][(Math.floor((px + py) / 3) + (r < 0.3 ? 1 : 0)) % 3], KIND.SOLID];
  const kx = glass[2] + 18;
  for (const ky of [glass[1] + 26, glass[1] + 62]) { // two knobs on the control strip
    const d = Math.hypot(px - kx, (py - ky) * 1.1);
    if (d < 10) return [d < 3 ? 0x6a604a : px - kx + py - ky < -4 ? 0xd8ccb0 : 0xa89c80, KIND.SOLID];
  }
  if (px > kx - 9 && px < kx + 9 && py > glass[1] + 84 && py < glass[3] - 10) return [(py & 3) ? 0xb8ac90 : 0x3a342a, KIND.SOLID]; // the speaker grille
  const near = Math.min(Math.abs(px - glass[0]), Math.abs(px - glass[2]), Math.abs(py - glass[1]), Math.abs(py - glass[3]));
  return [near < 4 ? 0x8a806a : r < 0.5 ? 0xcfc4a8 : 0xc8bda2, KIND.SOLID];                        // the beige bezel
}

// Copper traces: thin runs along the grid in both directions, in short bundles, with round vias where they end.
// Returns 0 (none), 1 (a trace) or 2 (a via pad).
function traceAt(gx, gy, seed) {
  const fx = gx * 2, fy = gy * 2, ix = Math.floor(fx), iy = Math.floor(fy);
  const vx = fx - ix, vy = fy - iy;
  const runX = hash(iy, Math.floor(gx / 5), seed) < 0.3, runY = hash(ix, Math.floor(gy / 5), seed + 1) < 0.3;
  const onX = runX && Math.abs(vy - 0.5) < 0.07, onY = runY && Math.abs(vx - 0.5) < 0.07;
  const via = hash(ix, iy, seed + 2) < 0.05 && (vx - 0.5) ** 2 + (vy - 0.5) ** 2 < 0.05;
  return via ? 2 : onX || onY ? 1 : 0;
}

// The bake's painters for one course. ctx: { track, terrain (bakeWorld.js makeTerrain), put, origin }.
function painter({ track, terrain, put, origin }) {
  const hw = track.halfWidth, L = track.length, def = track.def;
  const look = CIRCUIT_LOOKS[def.look] ?? CIRCUIT_LOOKS.speedway;
  const lm = expandLandmarks(track, origin), nb = lm.northbridge, led = lm.ledStrip, paste = lm.paste;
  const nbMark = nb ? markLayout(nb.text) : null; // where each letter of its part number starts, in cells
  const NB_LONG = 6.9; // tiles: the marking's length (NB6600 in 3-wide letters, 23 cells of 0.3)

  // the Breadboard deck: off-white plastic, rows of holes in fives either side of the centre groove, red and blue
  // power rails along the edges in place of the pin curbs
  function breadboard(p, d, r) {
    if (d > hw - 0.12) return shade(BB.plastic2, 0.82);
    const side = sideAt(p), a = Math.abs(side);
    if (d > hw - 0.22) return side > 0 ? BB.red : BB.blue;
    if (d > hw - 0.4) { const f = ((p.s / 0.32) % 1 + 1) % 1; return Math.abs(f - 0.5) < 0.2 && Math.abs(d - (hw - 0.31)) < 0.05 ? BB.hole : BB.plastic; }
    if (a < 0.13) return BB.groove;
    const fs = ((p.s / 0.32) % 1 + 1) % 1, fr = (a - 0.22) / 0.31;
    if (fr >= 0 && fr < 5 && Math.abs((fr % 1) - 0.5) < 0.2 && Math.abs(fs - 0.5) < 0.2) return BB.hole;
    return r < 0.5 ? BB.plastic : BB.plastic2;
  }
  const sideAt = p => { const g = track.segs[p.seg]; return (p.gx - p.px) * -g.uy + (p.gy - p.py) * g.ux; };
  // the Northbridge: its part number printed across the deck in silkscreen, and the white pin 1 dot
  function northbridge(p, gx, gy, d) {
    if (nb.pin1 && Math.hypot(gx - nb.pin1[0], gy - nb.pin1[1]) < 0.55) return 0xf4f6f8;
    if (d > hw - 0.45) return null;
    let along = p.s - nb.s;
    if (along > L / 2) along -= L; else if (along < -L / 2) along += L;
    const k = Math.min(0.3, NB_LONG / nbMark.w), w = nbMark.w * k, a = along + w / 2; // (cells a hair smaller with the wide N, so the marking keeps its length clear of the centre-line dashes)
    if (a < 0 || a >= w) return null;
    const ci = Math.floor(a / k), row = Math.floor((sideAt(p) + 2.5 * k) / k); // the letters' tops toward -side
    if (row < 0 || row > 4) return null;
    let i = nbMark.at.length - 1;
    while (i > 0 && nbMark.at[i] > ci) i--;
    const ch = nb.text[i], gc = ci - nbMark.at[i], gw = markWidth(ch);
    if (gc >= gw) return null; // the gap after a letter
    return markGlyph(ch)[row * gw + gc] === '1' ? look.silk : null;
  }

  function ground(gx, gy, px, py, h, pitTile) {
    const p = track.project(gx, gy), d = p.dist, r = hash(px, py, 1);
    p.gx = gx; p.gy = gy; // for sideAt
    if (d <= hw) {
      if (pitTile && track.inPit(p.seg, p.t)) return put(px, py, 0, KIND.LAVA); // a pit is a hole through the board to the data sea
      const sOff = p.s < L / 2 ? p.s : p.s - L;
      if (Math.abs(sOff) < 0.5) { // start/finish checkers
        const g = track.segs[p.seg], side = (gx - p.px) * -g.uy + (gy - p.py) * g.ux;
        return put(px, py, (Math.floor((side + hw) / 0.5) + Math.floor((sOff + 0.5) / 0.5)) & 1 ? 0xe8ecef : 0x121418, KIND.SOLID);
      }
      if (h > 0 && lm.breadboard) return put(px, py, breadboard(p, d, r), KIND.SOLID);
      if (nb) { const c = northbridge(p, gx, gy, d); if (c != null) return put(px, py, c, KIND.SOLID); }
      if (d > hw - 0.32) { // gold and black pin curbs
        let c = Math.floor(p.s / 0.75) & 1 ? 0xd8b040 : 0x121418;
        if (d > hw - 0.07) c = shade(c, 0.62); else if (d < hw - 0.27) c = shade(c, 1.15);
        return put(px, py, c, KIND.SOLID);
      }
      let c = mix(0x1e2228, 0x2a3038, sample(NOISE2, gx * 26, gy * 26));
      if (r < 0.04) c = 0x3a424c; else if (r > 0.975) c = 0x14161a;
      if (Math.abs(d - 1.15) < 0.34 || Math.abs(d - hw * 0.45) < 0.3) c = shade(c, 0.88); // worn racing lines
      if (d < 0.07 && (Math.floor(p.s / 1.1) & 1) && r > 0.18) c = look.silk;            // silkscreen centre dashes
      return put(px, py, c, KIND.SOLID);
    }
    if (d < hw + 0.13) return put(px, py, r < 0.5 ? 0xc0c6cc : 0xa8aeb6, KIND.SOLID);                  // the pin row along the edge
    if (d < hw + 0.3) return put(px, py, Math.floor(p.s * 2.2) % 2 === 0 ? 0x15151a : 0x6a6e76, KIND.SOLID); // pins and their gaps
    if (d < hw + 0.85) return put(px, py, shade(look.board[0], r < 0.5 ? 1.1 : 0.95), KIND.SOLID);      // a dark keep-out margin
    if (h === 0 && lm.screen) { const c = screenPaint(lm.screen, px, py, r); if (c) return put(px, py, c[0], c[1]); }
    if (h === 0 && led && gx > led.x0 - 0.4 && gx < led.x1 + 0.4 && Math.abs(gy - led.y) < 0.3) { // the LED strip
      const f = Math.abs(gx - led.x0 - Math.round(gx - led.x0)), e = Math.abs(gy - led.y);
      return put(px, py, f < 0.1 && e < 0.1 ? 0x5a606c : f < 0.17 && e < 0.17 ? 0xb8bec8 : e > 0.25 ? 0x3a3e48 : 0x101216, KIND.SOLID); // dull lenses: the scene lights them
    }
    if (h === 0 && paste) { // the thermal paste spill
      const dx = gx - paste.x, dy = gy - paste.y, a = Math.atan2(dy, dx);
      const rr = paste.r * (0.82 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7)), dd = Math.hypot(dx, dy);
      if (dd < rr) return put(px, py, dd > rr - 0.12 ? 0x5c6066 : dx + dy < -0.35 * rr && dd < rr * 0.75 ? (r < 0.5 ? 0xc4c8ce : 0xb4b8be) : r < 0.5 ? 0x8e939a : 0x868b92, KIND.SOLID);
    }
    if (h === 0 && !onIsland(lm, gx, gy) && terrain.seaAt(gx, gy, p)) return put(px, py, 0, KIND.LAVA);
    const n = sample(NOISE, gx * 16 + 9, gy * 16);
    let c = mix(look.board[0], look.board[1], Math.max(0, Math.min(1, n * 1.1 - 0.05 + (r - 0.5) * 0.15)));
    if (look.stain && sample(NOISE2, gx * 5 + 30, gy * 5) > 0.66) c = mix(c, look.stain, 0.55); // flux stains, scorch
    const tr = traceAt(gx, gy, def.seed);
    if (tr === 2) return put(px, py, 0xc0c6cc, KIND.HOT, look.lit, 120);                      // a via: a silver pad
    if (tr === 1) return put(px, py, look.trace, KIND.HOT, look.lit, 170);                    // copper, lit by the pulses
    if (hash(Math.floor(gx * 1.5), Math.floor(gy * 1.5), def.seed + 7) < 0.012 && r < 0.6) return put(px, py, look.silk, KIND.SOLID); // silkscreen labels
    return put(px, py, c, KIND.SOLID);
  }

  // a chip deck: black package sides, a row of silver pins along the lip (the Breadboard's: white plastic, no pins)
  function wall(left, i, k, wallH, cx) {
    let c = left ? WALL_RGB[0] : WALL_RGB[1];
    if (lm.breadboard) {
      c = k % 11 === 0 || i % 18 === 0 ? (left ? BB_WALL[2] : BB_WALL[3]) : hash(cx + i, k, 7) < 0.03 ? BB_WALL[4] : left ? BB_WALL[0] : BB_WALL[1];
    } else if (k < 4 && wallH > 8) c = (i >> 1) % 3 ? WALL_RGB[5] : WALL_RGB[6]; // the pins
    else if (k % 11 === 0 || i % 18 === 0) c = left ? WALL_RGB[2] : WALL_RGB[3];
    else if (hash(cx + i, k, 7) < 0.03) c = WALL_RGB[4];
    return c;
  }

  // the board's cut edge drops into the sea (6 rows, layered like fibreglass), lit by the rim light; board right
  // beside the sea catches it too (2 pixels)
  const edge = {
    cliffRows: 6,
    cliff(k) {
      let c = mix(shade(look.board[0], 0.7), 0x020304, (k - 1) / 5);
      if (k === 2 || k === 4) c = shade(c, 1.3);
      if (k === 1) c = mix(look.board[1], 0xffffff, 0.15);
      return c;
    },
    cliffHot: (c, k) => mix(c, look.rim, 0.35 + k * 0.06),
    cliffHeat: k => Math.min(255, 90 + k * 25),
    glowRows: 2,
    glowHot: rgb => mix(rgb, look.rim, 0.4),
    glowHeat: j => 70 * (3 - j),
  };

  // the baker's props, reskinned: smokestacks become capacitors, beacon towers become LED towers (minus any
  // standing where a landmark is)
  const props = terrain.props.filter(p => clearOfLandmarks(lm, p.x, p.y)).map(p => ({ ...p, type: p.type === 'stack' ? 'capacitor' : 'ledTower' }));
  return { ground, wall, edge, props, extra: { theme: 'circuit', seaPal: look.sea.map(abgr), landmarks: lm.standing, ledStrip: led, screen: lm.screen } };
}

// ---- the composite's side ----
const CELL = 0.5; // the data sea's grid cell, in tiles

// One data-sea pixel (world.seaPal: [substrate, grid, glow, pulse, peak], ABGR): g = distance to the nearest grid line
// (0..0.5 cells); pulses run along x and y lines, brightening where two meet.
function sea(gx, gy, t, b, wave, P) {
  const cx = gx / CELL, cy = gy / CELL;
  const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy);
  const dx = Math.min(fx, 1 - fx), dy = Math.min(fy, 1 - fy);
  const lineX = Math.floor(cy + 0.5), lineY = Math.floor(cx + 0.5); // which line each distance belongs to
  if (dx > 0.09 && dy > 0.09) {
    const n = NOISE[((((cy * 3) | 0) & 255) << 8) | (((cx * 3 + t * 0.4) | 0) & 255)];
    return n * 0.25 > b + 0.1 ? P[1] : P[0];
  }
  // a pulse on this line: each line has its own speed and phase from a hash of its index
  const onX = dy <= 0.09, k = onX ? lineX : lineY, along = onX ? cx : cy;
  const h = ((k * 374761393) ^ (k >>> 3)) >>> 0, speed = 3 + (h & 7), phase = (h >>> 8) & 63;
  const u = ((along + t * speed * (h & 1 ? 1 : -1) + phase) % 16 + 16) % 16;
  const lvl = u < 0.6 ? 1 : u < 2.2 ? 0.55 - (u - 0.6) * 0.3 : 0;
  const cross = dx <= 0.09 && dy <= 0.09;
  const v = lvl + (cross ? 0.18 : 0) + (b - 0.5) * 0.1;
  return v > 0.9 ? P[4] : v > 0.4 ? P[3] : v > 0.12 ? P[2] : P[1];
}

// The traces' flash: the whole board shimmers as data runs through it (gate, once a frame) and a pulse sweeping the
// board diagonally lights the traces it crosses.
const frame = t => 0.5 + 0.5 * Math.sin(t * 2.3);
function glow(gx, gy, t, flick, gate) {
  const w = (((gx + gy) * 0.5 - t * 2.2) % 6 + 6) % 6, lit = w < 1 ? 1 - w : 0;
  return 0.35 + 0.35 * gate + 0.6 * lit;
}

// The Big Screen's glass (Charlie's Mainframe): lit per pixel with his face in world.screenMood (draw.js screenMood;
// LANDMARKS.live sets it each frame), over what the composite copied there.
function overlay(world, camX, camY, t, out, W, H) {
  const scr = world.screen;
  if (!scr) return;
  const [gx0, gy0, gx1, gy1] = scr.glass;
  const y0 = Math.max(gy0, camY, 0), y1 = Math.min(gy1, camY + H, world.H), x0 = Math.max(gx0, camX, 0), x1 = Math.min(gx1, camX + W, world.W);
  for (let py = y0; py < y1; py++) {
    const o = (py - camY) * W - camX;
    for (let px = x0; px < x1; px++) if (kindAt(world, px, py) === 0) out[o + px] = screenPixel(px, py, t, scr, world.screenMood);
  }
}

// The landmarks' scene hooks (src/kit/api.js): the standing models drawn in the depth sort, the LED strip on the ground
// under them, the Big Screen's mood worked out once a frame.
const LANDMARKS = {
  types: LANDMARK_TYPES,
  models: MODELS,
  warm: warmKeys,
  live(world, race, k) { if (world.screen) world.screenMood = screenMood(race, k.standings); },
  ground: (ctx, world, race, k) => drawLedStrip(ctx, world, race, k),
  draw: drawLandmark,
};

export default {
  key: 'circuit', painter, sea, glow, frame, overlay,
  props: PROPS,
  landmarks: LANDMARKS,
  seaFx: 'embers',                          // as Series 1's world (the data sea throws the same sparks)
  ambient: { sound: 'lava_amb', gain: 0.3 }, // Series 1's bed of sound, until this series has its own
  // no backdrop of its own yet (placeholders: 'backdrop'): the menus show the first series' while it is picked
};
