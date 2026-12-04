import { hash } from '../core/iso.js';

// The road is every point within halfWidth of the centerline polyline, so its edges are
// smooth lines and round outer corners. Tiles exist only for drawing the scenery.
// track.sea: the course's open fields off the road, [x0, y0, x1, y1) tile rects, drawn as its theme's sea (the course
// field `sea`; Series 1's and 2's data call it `lava`, read as the same thing).
export function buildTrack(def) {
  const sea = def.sea ?? def.lava ?? [];
  const pts = def.points, n = pts.length;
  const halfWidth = def.width / 2;
  const segs = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay, ah] = pts[i], [bx, by, bh] = pts[(i + 1) % n];
    const len = Math.hypot(bx - ax, by - ay);
    segs.push({ ax, ay, ah, bx, by, bh, len, ux: (bx - ax) / len, uy: (by - ay) / len, s0: length });
    length += len;
  }

  // Nearest centerline point. Ties go to the lowest segment index (a strict < over the segments in
  // order). Inside the map only the cell's candidate segments are visited (see segGrid below), in index
  // order, so the winner and every returned number are exactly what the full scan gives.
  const nSeg = segs.length;
  function project(x, y) {
    let k = 0, end = nSeg, list = null;
    const cx = Math.floor(x), cy = Math.floor(y);
    if (gridN > 0 && cx >= 0 && cy >= 0 && cx < gridN && cy < gridN) {
      const c = cx * gridN + cy;
      k = cellStart[c]; end = cellStart[c + 1]; list = cellSegs;
    }
    let bi = -1, bt = 0, bd = 0;
    for (; k < end; k++) {
      const i = list === null ? k : list[k], g = segs[i];
      const t = Math.max(0, Math.min(1, ((x - g.ax) * g.ux + (y - g.ay) * g.uy) / g.len));
      const px = g.ax + g.ux * g.len * t, py = g.ay + g.uy * g.len * t;
      const dist = Math.hypot(x - px, y - py);
      if (bi < 0 || dist < bd) { bi = i; bt = t; bd = dist; }
    }
    if (bi < 0) return null;
    const g = segs[bi], t = bt;
    return { s: g.s0 + t * g.len, h: g.ah + (g.bh - g.ah) * t, dist: bd, seg: bi, t, px: g.ax + g.ux * g.len * t, py: g.ay + g.uy * g.len * t };
  }

  // Candidate segments per map cell: every segment that can be the nearest anywhere in the cell. Distance
  // to a segment changes by at most |p - c| from the cell centre c, so a segment more than 2r + eps
  // farther from c than the nearest one can never win (r = half the cell diagonal; eps dwarfs rounding).
  // A track with a degenerate segment keeps the full scan everywhere.
  let gridN = 0, cellStart = null, cellSegs = null;
  if (nSeg > 0 && segs.every(g => g.len > 0 && Number.isFinite(g.len))) {
    const N = def.size, r = Math.SQRT1_2, slack = 2 * r + 1e-6, d = new Float64Array(nSeg), list = [];
    cellStart = new Int32Array(N * N + 1);
    for (let cx = 0; cx < N; cx++) for (let cy = 0; cy < N; cy++) {
      const x = cx + 0.5, y = cy + 0.5;
      let dmin = Infinity;
      for (let i = 0; i < nSeg; i++) {
        const g = segs[i];
        const t = Math.max(0, Math.min(1, ((x - g.ax) * g.ux + (y - g.ay) * g.uy) / g.len));
        d[i] = Math.hypot(x - (g.ax + g.ux * g.len * t), y - (g.ay + g.uy * g.len * t));
        if (d[i] < dmin) dmin = d[i];
      }
      for (let i = 0; i < nSeg; i++) if (d[i] <= dmin + slack) list.push(i);
      cellStart[cx * N + cy + 1] = list.length;
    }
    cellSegs = Int32Array.from(list);
    gridN = N;
  }
  const segGrid = { n: gridN, start: cellStart, segs: cellSegs };

  function pointAt(s) {
    s = ((s % length) + length) % length;
    let i = 0;
    while (i < segs.length - 1 && s > segs[i].s0 + segs[i].len) i++;
    const g = segs[i], t = (s - g.s0) / g.len;
    return { x: g.ax + (g.bx - g.ax) * t, y: g.ay + (g.by - g.ay) * t, h: g.ah + (g.bh - g.ah) * t, dir: Math.atan2(g.uy, g.ux) };
  }

  const inPit = (seg, t) => def.pits.some(p => p.seg === seg && t >= p.t0 && t <= p.t1);
  const surfaceOf = p => (p.dist > halfWidth ? null : inPit(p.seg, p.t) ? 'pit' : 'road');
  const surfaceAt = (gx, gy) => surfaceOf(project(gx, gy));
  const isDrivable = (gx, gy) => surfaceAt(gx, gy) !== null;
  function groundAt(gx, gy) {
    const p = project(gx, gy);
    const s = surfaceOf(p);
    return s === null ? null : s === 'pit' ? -Infinity : p.h;
  }

  // Scenery tiles for the renderer. A tile any part of which touches the road is a road tile
  // (drawn at the road's height); the renderer decides road vs shoulder per pixel.
  const size = def.size;
  const tiles = [];
  for (let x = 0; x < size; x++) {
    tiles.push([]);
    for (let y = 0; y < size; y++) {
      const c = project(x + 0.5, y + 0.5);
      let tile;
      if (c.dist <= halfWidth + 0.72) tile = { type: inPit(c.seg, c.t) && c.dist <= halfWidth ? 'pit' : 'road', h: Math.round(c.h / 2) * 2 };
      else if (sea.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) tile = { type: 'sea', h: 0 };
      else if (c.dist > halfWidth + 2 && hash(x, y, def.seed) < 0.12) tile = { type: 'rock', h: 16 + Math.floor(hash(x, y, def.seed + 2) * 3) * 7 };
      else tile = { type: 'ground', h: 0 };
      tiles[x].push(tile);
    }
  }
  const tileAt = (gx, gy) => tiles[Math.floor(gx)]?.[Math.floor(gy)] ?? null;

  return { def, size, halfWidth, sea, tiles, segs, segGrid, length, project, pointAt, tileAt, surfaceAt, groundAt, isDrivable, inPit };
}
