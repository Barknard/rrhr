import { hash } from '../../../src/kit/api.js';

// Where Series 2's course landmarks go (THE MOTHERBOARD). A course lists its set pieces in `landmarks` (each with
// the x, y it is centred on, in grid tiles; courses/<course>.js); this turns them into what the bake and the scene
// need. Pure: no DOM. Two kinds:
//   standing  voxel models (models.js) drawn by draw.js, depth-sorted with the cars:
//             { model, x, y, hx, hy }, hx/hy the half-size of its footprint in tiles (tests keep it off the road)
//   flat      painted into the board by the theme's painter (theme.js): the Northbridge's marking and pin 1 dot, the Breadboard deck,
//             the LED strip, the thermal paste spill, the Big Screen
// Every landmark also keeps the board under it (no data sea, no noise lakes; `islands`) and keeps the scattered
// capacitors and LED towers off it (`clears`). The soldering iron is the one exception: it hangs over the swamp.
export const LANDMARK_TYPES = ['crystal', 'northbridge', 'ledStrip', 'iron', 'pinForest', 'breadboard', 'cpu', 'paste', 'fan', 'heatSink', 'bigScreen', 'capacitors', 'antenna'];

const STAND = { // model key: footprint half-size in tiles (x, y) and the island radius round it
  crystal: { hx: 0.8, hy: 2.15, island: 3 },
  pin: { hx: 0.35, hy: 0.35, island: 0.7 },
  iron: { hx: 0.3, hy: 0.3, island: 0 },
  cpuSocket: { hx: 1.72, hy: 1.72, island: 2.9 },
  fan: { hx: 1.36, hy: 0.22, island: 1.6 },
  heatSink: { hx: 1, hy: 0.57, island: 1.3 },
  bankCap: { hx: 0.45, hy: 0.45, island: 1 },
  antenna: { hx: 0.55, hy: 0.55, island: 1.1 },
};
export const standSize = model => STAND[model];

// The Pin Forest: pins on both sides of the slalom inside its box, between hw + 1.4 and hw + 2.8 off the centreline
// (clear of the curb's keep-out margin), at least 3.2 tiles apart, never in the open sea. Chosen in a fixed order so every bake picks the same pins.
function pinForest(track, l) {
  const hw = track.halfWidth, out = [], rects = track.sea;
  for (let y = l.y0; y <= l.y1; y += 0.5) for (let x = l.x0; x <= l.x1; x += 0.5) {
    const d = track.project(x, y).dist;
    if (d < hw + 1.4 || d > hw + 2.8) continue;
    if (rects.some(r => x >= r[0] - 0.8 && x < r[2] + 0.8 && y >= r[1] - 0.8 && y < r[3] + 0.8)) continue;
    if (hash(Math.round(x * 2), Math.round(y * 2), track.def.seed + 90) > 0.3) continue;
    if (out.some(p => Math.hypot(p.x - x, p.y - y) < 3.2)) continue;
    out.push({ model: 'pin', x, y });
  }
  return out;
}

// The Big Screen's glass and bezel, in layer pixels: the biggest 4:3 upright screen that fits inside the open ground
// it replaces (the sea field holding the landmark), a tile in from its edges. HX, HY: the iso tile half-size.
function screenFrame(rect, origin, HX = 28, HY = 14) {
  const [x0, y0, x1, y1] = rect, m = 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const L = (gx, gy) => [origin.x + (gx - gy) * HX, origin.y + (gx + gy) * HY];
  const [sx, sy] = L(cx, cy);
  const inside = (px, py) => { // back to the grid, inside the inset rect?
    const a = (px - origin.x) / HX, b = (py - origin.y) / HY, gx = (a + b) / 2, gy = (b - a) / 2;
    return gx >= x0 + m && gx <= x1 - m && gy >= y0 + m && gy <= y1 - m;
  };
  let w = 40;
  while (w < 4000) {
    const nw = w + 4, nh = nw * 0.75;
    if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => inside(sx + (u * nw) / 2, sy + (v * nh) / 2))) break;
    w = nw;
  }
  const h = Math.round(w * 0.75), X0 = Math.round(sx - w / 2), Y0 = Math.round(sy - h / 2);
  const cab = 8, bez = 18, knobs = 34; // wood cabinet, beige bezel, the control strip on the right
  return { outer: [X0, Y0, X0 + w, Y0 + h], glass: [X0 + cab + bez, Y0 + cab + bez, X0 + w - cab - bez - knobs, Y0 + h - cab - bez], cab, r: 18 };
}

export function expandLandmarks(track, origin) {
  const def = track.def, out = { standing: [], islands: [], clears: [], ledStrip: null, northbridge: null, breadboard: false, paste: null, screen: null };
  const stand = (model, x, y, extra) => {
    const s = STAND[model];
    out.standing.push({ model, x, y, hx: s.hx, hy: s.hy, ...extra });
    if (s.island) out.islands.push({ x, y, r: s.island });
    out.clears.push({ x, y, r: Math.max(s.hx, s.hy) + 1.6 });
  };
  for (const l of def.landmarks ?? []) {
    if (l.type === 'crystal') stand('crystal', l.x, l.y);
    else if (l.type === 'iron') stand('iron', l.x, l.y);
    else if (l.type === 'cpu') stand('cpuSocket', l.x, l.y);
    else if (l.type === 'fan') stand('fan', l.x, l.y);
    else if (l.type === 'antenna') stand('antenna', l.x, l.y);
    else if (l.type === 'pinForest') for (const p of pinForest(track, l)) stand('pin', p.x, p.y);
    else if (l.type === 'heatSink') for (let x = l.x - l.len / 2 + 1; x <= l.x + l.len / 2 - 1 + 1e-9; x += 2) stand('heatSink', x, l.y);
    else if (l.type === 'capacitors') { const n = Math.round(l.len / 2.8); for (let i = 0; i <= n; i++) stand('bankCap', l.x - l.len / 2 + (l.len * i) / n, l.y); }
    else if (l.type === 'ledStrip') {
      out.ledStrip = { x0: l.x - l.len / 2, x1: l.x + l.len / 2, y: l.y };
      for (let x = out.ledStrip.x0; x <= out.ledStrip.x1; x += 1) { out.islands.push({ x, y: l.y, r: 0.9 }); out.clears.push({ x, y: l.y, r: 1.4 }); }
    } else if (l.type === 'northbridge') {
      const s = track.project(l.x, l.y).s;
      out.northbridge = { s, text: l.text, pin1: l.pin1 };
    } else if (l.type === 'breadboard') out.breadboard = true;
    else if (l.type === 'paste') {
      out.paste = { x: l.x, y: l.y, r: l.r ?? 1.6 };
      out.islands.push({ x: l.x, y: l.y, r: out.paste.r + 0.8 }); out.clears.push({ x: l.x, y: l.y, r: out.paste.r + 1.4 });
    } else if (l.type === 'bigScreen') {
      const rect = track.sea.find(([a, b, c, d]) => l.x >= a && l.x < c && l.y >= b && l.y < d);
      if (rect && origin) out.screen = { rect, ...screenFrame(rect, origin) };
      if (rect) out.clears.push({ rect });
    }
  }
  return out;
}

// Is (gx, gy) kept as board by a landmark (an island, or the Big Screen's ground)?
export function onIsland(lm, gx, gy) {
  for (const i of lm.islands) if ((gx - i.x) ** 2 + (gy - i.y) ** 2 < i.r * i.r) return true;
  const r = lm.screen?.rect;
  return !!r && gx >= r[0] && gx < r[2] && gy >= r[1] && gy < r[3];
}

// Should a scattered prop at (x, y) give way to a landmark?
export function clearOfLandmarks(lm, x, y) {
  for (const c of lm.clears) {
    if (c.rect) { if (x >= c.rect[0] - 1 && x < c.rect[2] + 1 && y >= c.rect[1] - 1 && y < c.rect[3] + 1) return false; }
    else if ((x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r) return false;
  }
  return true;
}
