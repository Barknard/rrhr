// Generators shared by Lady Voltage, Count Crashula, Lil' Sprocket and King Cinder: pixel lists for overlays
// ([[x, y, 'material', tone]], tone 0..4 or 'r'), in the format sprite.js composes. Everything is seeded, so a
// sprite builds the same on every load.

// A small LCG: the same numbers on every load.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
}

// Merge pixel lists: a later pixel at the same place replaces an earlier one (so glow goes first, the core last).
export function merge(...lists) {
  const at = new Map();
  for (const l of lists) for (const p of l) at.set(`${p[0]},${p[1]}`, p);
  return [...at.values()];
}

// A 1 px line between two points (Bresenham), each pixel as [x, y].
export function line(x0, y0, x1, y1) {
  const out = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    out.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return out;
}

// An electric arc along a path of points: a jagged 1 px core (tone 4) wrapped in a sparse glow (tone 2), the glow
// only on the side away from the light so the core keeps its edge. `seed` moves the jags; `glow` 0 drops it.
export function bolt(points, { mat = 'spark', seed = 1, jag = 1.6, glow = 1, core = 4 } = {}) {
  const r = rng(seed), pts = [points[0]];
  for (let k = 0; k < points.length - 1; k++) {
    const [ax, ay] = points[k], [bx, by] = points[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 4));
    const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1;
    for (let s = 1; s <= n; s++) {
      const t = s / n, j = s === n ? 0 : (r() * 2 - 1) * jag;
      pts.push([Math.round(ax + (bx - ax) * t + (nx / nl) * j), Math.round(ay + (by - ay) * t + (ny / nl) * j)]);
    }
  }
  const coreAt = [];
  for (let k = 0; k < pts.length - 1; k++) for (const p of line(...pts[k], ...pts[k + 1])) coreAt.push(p);
  const g = [];
  if (glow) for (const [x, y] of coreAt) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 0]]) if ((x + y + dx) % 2 === 0 || dx === 1) g.push([x + dx, y + dy, mat, 2]);
  return merge(g, coreAt.map(([x, y]) => [x, y, mat, core]));
}

// A spark burst: a plus of `r` arms with a bright centre, the diagonals at r - 1 (tone 3), fading at the ends.
export function star(x, y, r = 2, mat = 'spark') {
  const px = [[x, y, mat, 4]];
  for (let k = 1; k <= r; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px.push([x + dx * k, y + dy * k, mat, k === r ? 2 : 3]);
  for (let k = 1; k < r; k++) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) px.push([x + dx * k, y + dy * k, mat, 2]);
  return px;
}

// A fist seen from the knuckle side, gripping something that runs up and down through it: `n` finger bands stacked
// top to bottom (index first), each `fh` px tall, lit from the upper left, the creases dark, the outline the skin's
// tinted line. `thumb` lays the thumb across the top band from the `side` ('l' or 'r'). widths: one per finger.
export function fist(x0, y0, { widths = [9, 9, 9, 7], fh = 3, mat = 'skin', thumb = true, side = 'l', shift = [] } = {}) {
  const px = [], put = (x, y, t) => px.push([x, y, mat, t]);
  widths.forEach((w, i) => {
    const top = y0 + i * fh + (thumb ? 2 : 0), dx = (shift[i] ?? 0) + (i === widths.length - 1 ? 1 : 0);
    for (let r = 0; r < fh; r++) for (let c = 0; c < w; c++) {
      const x = x0 + dx + c, y = top + r, u = c / (w - 1);
      let t;
      if (c === 0 || c === w - 1) t = 0;
      else if (r === fh - 1) t = u < 0.5 ? 1 : 0;                    // the crease under each finger
      else if (r === 0 && u < 0.45) t = i === 0 && c <= 2 ? 4 : 3;  // the knuckle row catches the light
      else t = u < 0.3 ? 3 : u < 0.75 ? 2 : 1;
      put(x, y, t);
    }
  });
  if (thumb) { // the thumb: a lit pad across the top of the index finger, its tip over the far side
    const w = widths[0] - 1, x1 = side === 'l' ? x0 : x0 + 1;
    for (let c = 0; c < w; c++) {
      const u = c / (w - 1), x = x1 + c;
      put(x, y0, c === 0 || c === w - 1 ? 0 : 0);
      put(x, y0 + 1, c === 0 || c === w - 1 ? 0 : u < 0.35 ? 4 : u < 0.7 ? 3 : 2);
      put(x, y0 + 2, c === w - 1 ? 0 : u < 0.5 ? 2 : 1);
    }
  }
  return px;
}

// Rows of characters to a pixel list through a legend ('mat:tone'), so a generator can mix hand rows in.
export function rows(x0, y0, rs, legend) {
  const px = [];
  rs.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.' || ch === ' ') return;
    const [m, t] = legend[ch].split(':');
    px.push([x0 + x, y0 + y, m, t === 'r' ? 'r' : Number(t)]);
  }));
  return px;
}

// ---- rock and molten cracks (King Cinder) --------------------------------------------------------------------
// Voronoi cells over a region: a pixel lies on a crack where its two nearest seeds are almost equally near, so
// the cracks branch like cooling lava. `inMask(x, y)` limits it to the rock. Returns { seam, heat }: seam pixels
// (the glowing crack, 1 px) and heat pixels (the rock either side of a crack, warmed), as [x, y] lists.
export function cracks(box, inMask, { cells = 30, seed = 7, width = 0.9, heat = 2.2, squash = 1 } = {}) {
  const r = rng(seed), [x0, y0, x1, y1] = box;
  const seeds = Array.from({ length: cells }, () => [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)]);
  const seam = [], warm = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inMask(x, y)) continue;
    let d1 = 1e9, d2 = 1e9;
    for (const [sx, sy] of seeds) {
      const d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * squash);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const gap = d2 - d1;
    if (gap < width) seam.push([x, y]);
    else if (gap < heat) warm.push([x, y]);
  }
  return { seam, warm, seeds };
}

// Split a convex region into rock plates (Voronoi cells, each one convex): returns { plates: [[x1, y1, ...]] (each
// a polygon prim's points, the hull of its pixels' corners, so the plates tile the region exactly), borders:
// Map('a,b' -> [[x, y]]) (the pixels of plate a that touch plate b, a < b) }. `inside(x, y)` tests a pixel centre.
export function plates(box, inside, { cells = 8, seed = 1, squash = 1 } = {}) {
  const r = rng(seed), [x0, y0, x1, y1] = box, w = x1 - x0 + 1, h = y1 - y0 + 1;
  const seeds = Array.from({ length: cells }, () => [x0 + r() * w, y0 + r() * h]);
  const own = new Int16Array(w * h).fill(-1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inside(x + 0.5, y + 0.5)) continue;
    let best = -1, bd = 1e9;
    seeds.forEach(([sx, sy], i) => { const d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * squash); if (d < bd) { bd = d; best = i; } });
    own[(y - y0) * w + x - x0] = best;
  }
  const pts = seeds.map(() => []), borders = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = own[y * w + x];
    if (a < 0) continue;
    pts[a].push([x0 + x, y0 + y], [x0 + x + 1, y0 + y], [x0 + x, y0 + y + 1], [x0 + x + 1, y0 + y + 1]);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const X = x + dx, Y = y + dy;
      if (X >= w || Y >= h) continue;
      const b = own[Y * w + X];
      if (b < 0 || b === a) continue;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!borders.has(key)) borders.set(key, []);
      borders.get(key).push([x0 + x, y0 + y]);
    }
  }
  const hull = P => { // the monotone chain
    const s = [...new Map(P.map(p => [`${p[0]},${p[1]}`, p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (s.length < 3) return s;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of s.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  return { plates: pts.map(P => (P.length ? hull(P).flat() : null)), borders, seeds };
}

// Is a point inside a polygon [x1, y1, x2, y2, ...]?
export function inPoly(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    if ((P[i + 1] > y) !== (P[j + 1] > y) && x < ((P[j] - P[i]) * (y - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c;
  }
  return c;
}

// A boulder of faceted obsidian: a convex polygon split into plates, each a part of its own with a flat face
// tilted the way its place on the boulder faces (upper-left plates towards the light, lower-right ones away) plus
// a little seeded wobble, so the rock reads as chipped facets, not a pillow. `glow` is the share of the joints
// between plates that are molten seams. Returns { parts, seam: [[x, y]], heat: [[x, y]] }.
export function boulder(name, poly, { cells = 6, seed = 1, mat = 'rock', z = 10, layer = 'body', form = 0.9, wobble = 0.35, glow = 0.5, extra = {} } = {}) {
  const xs = poly.filter((_, i) => !(i % 2)), ys = poly.filter((_, i) => i % 2);
  const box = [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys)), Math.ceil(Math.max(...xs)), Math.ceil(Math.max(...ys))];
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, rw = (box[2] - box[0]) / 2, rh = (box[3] - box[1]) / 2;
  const { plates: P, borders } = plates(box, (x, y) => inPoly(poly, x, y), { cells, seed });
  const r = rng(seed * 7 + 3);
  const parts = [];
  P.forEach((pts, i) => {
    if (!pts || pts.length < 6) return;
    let sx = 0, sy = 0;
    for (let k = 0; k < pts.length; k += 2) { sx += pts[k]; sy += pts[k + 1]; }
    const px = sx / (pts.length / 2), py = sy / (pts.length / 2);
    parts.push({ name: `${name}${i}`, layer, z: z + i * 0.001, mat, round: 3, bulge: 0.15, rim: true, cast: 1, open: 'lrb',
      tilt: [((px - cx) / rw) * form + (r() - 0.5) * wobble, ((py - cy) / rh) * form + (r() - 0.5) * wobble], prims: [['p', ...pts]], ...extra });
  });
  // a molten joint does not run ruler-straight: it wanders a pixel either side of the plates' edge, swells into a
  // 2 px channel here and there and is bridged by cool rock in places
  const seam = [], heat = [], on = new Set();
  for (const [, pix] of borders) {
    if (r() >= glow || pix.length < 4) continue;
    const xs2 = pix.map(p => p[0]), ys2 = pix.map(p => p[1]);
    const flat = Math.max(...xs2) - Math.min(...xs2) >= Math.max(...ys2) - Math.min(...ys2), ph = r() * 6.3, ph2 = r() * 6.3;
    for (const [x, y] of pix) {
      const s = flat ? x : y, n = Math.sin(s * 0.5 + ph) * 0.7 + Math.sin(s * 1.3 + ph2) * 0.5;
      if (n < -0.95) continue; // a bridge of cool rock
      const d = Math.round(Math.sin(s * 0.33 + ph2) * 1.1), X = flat ? x : x + d, Y = flat ? y + d : y;
      for (const [a, b] of n > 0.55 ? [[X, Y], flat ? [X, Y + 1] : [X + 1, Y]] : [[X, Y]]) {
        const k = `${a},${b}`;
        if (!on.has(k)) { on.add(k); seam.push([a, b]); }
      }
    }
  }
  const near = new Map();
  for (const [x, y] of seam) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const d = Math.abs(dx) + Math.abs(dy), k = `${x + dx},${y + dy}`;
    if (!d || d > 2 || on.has(k)) continue;
    near.set(k, Math.min(near.get(k) ?? 9, d));
  }
  for (const [k, d] of near) {
    const [x, y] = k.split(',').map(Number);
    if (d === 1 || (x + y) % 2 === 0) heat.push([x, y, d]);
  }
  return { parts, seam, heat };
}

// Cracks as walked paths: each start [x, y, angle, length] wanders (a slow drift and the odd sharp jog, as cooling
// rock splits) and branches now and then. The trunk is 2 px wide for its first stretch and the ends thin to
// single pixels. Returns { seam: [[x, y, tone]], heat: [[x, y]] }: tone 4 for the trunk's core, 3 the body of a
// crack, 2 its fading end; heat is the rock within 1 px of a seam (the caller dithers or tones it).
export function crackPaths(starts, { seed = 1, branch = 0.07, jog = 0.12 } = {}) {
  const r = rng(seed), at = new Map(), put = (x, y, t) => { const k = `${x},${y}`; if ((at.get(k) ?? -1) < t) at.set(k, t); };
  const walk = (x, y, a, len, depth) => {
    for (let i = 0; i < len; i++) {
      const u = i / len, t = u > 0.8 ? 2 : depth === 0 && u < 0.25 ? 4 : 3;
      const X = Math.round(x), Y = Math.round(y);
      put(X, Y, t);
      if (depth === 0 && u < 0.45) put(Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? X : X + 1, Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? Y + 1 : Y, t === 4 ? 3 : t);
      a += (r() - 0.5) * 0.12;
      if (r() < jog) a += (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.4);
      if (depth < 2 && i > 3 && r() < branch) walk(x, y, a + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.5), Math.round((len - i) * (0.4 + r() * 0.3)), depth + 1);
      x += Math.cos(a); y += Math.sin(a);
    }
  };
  for (const [x, y, a, len] of starts) walk(x, y, a, len, 0);
  const seam = [...at].map(([k, t]) => { const [x, y] = k.split(',').map(Number); return [x, y, t]; });
  const heat = [];
  for (const [x, y] of seam) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const k = `${x + dx},${y + dy}`;
    if (!at.has(k)) { at.set(k, -1); heat.push([x + dx, y + dy]); }
  }
  return { seam, heat };
}

// Embers lifting off a point: each spark rises along its own wavering path and dims as it goes; `stage` 0..n-1
// moves them up the path so a loop of frames shows them climbing. Tones 4 (new) to 1 (dying).
export function embers(sources, stage, { mat = 'ember', rise = 5, seed = 3, life = 4 } = {}) {
  const r = rng(seed), px = [];
  sources.forEach(([x, y], k) => {
    const phase = Math.floor(r() * life), sway = r() * 2 - 1;
    const age = (stage + phase) % life;
    const X = Math.round(x + Math.sin((age + k) * 1.3) * 1.2 + sway * age * 0.6), Y = Math.round(y - age * rise);
    const t = [4, 3, 2, 1][Math.min(3, age)];
    px.push([X, Y, mat, t]);
    if (age < 2) px.push([X, Y + 1, mat, t - 1]); // a short tail while it is young and quick
  });
  return px;
}
