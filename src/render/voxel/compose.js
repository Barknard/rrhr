// A small z-buffer for one vehicle. Baked frames (see bake.js) are written pixel by pixel and the one
// nearest the camera wins, so a wheel under a fender or a leg behind the hull is hidden exactly where
// it should be, at every heading and in any draw order. The buffer's anchor is the vehicle's ground point.
// putMasked is put plus the damage byte (frame.dm, 255 where a frame has none) into comp.dm, for a car that chars
// this frame (vehicleDraw.js). comp.dm is never cleared: it is only read where px was written in the same frame.
// begin() clears only the box the puts since the last begin() could have written (the union of their frames, clipped
// to the buffer): a car covers 7-13 % of the 224 px buffer, so most of it is never touched and stays clear.
export function createCompositor(size = 224) {
  const n = size * size, anchor = size >> 1;
  let x0d = 0, y0d = 0, x1d = size, y1d = size; // the dirty box, [x0d, x1d) x [y0d, y1d): all of it until the first begin
  const comp = {
    size, anchor, px: new Uint32Array(n), zb: new Float32Array(n), dm: new Uint8Array(n),
    begin() {
      if (x1d > x0d) {
        const { px, zb } = comp;
        if (x0d === 0 && x1d === size) { const a = y0d * size, b = y1d * size; px.fill(0, a, b); zb.fill(-1e9, a, b); }
        else for (let y = y0d, i = y * size + x0d, w = x1d - x0d; y < y1d; y++, i += size) { px.fill(0, i, i + w); zb.fill(-1e9, i, i + w); }
      }
      x0d = y0d = size; x1d = y1d = 0;
    },
    // dx, dy: screen offset of the frame's anchor from the buffer anchor; dz: depth added to the frame's
    put(f, dx, dy, dz) {
      const x0 = anchor + Math.round(dx) - f.ox, y0 = anchor + Math.round(dy) - f.oy;
      const xa = Math.max(0, -x0), xb = Math.min(f.w, size - x0), ya = Math.max(0, -y0), yb = Math.min(f.h, size - y0);
      if (xa >= xb || ya >= yb) return;
      grow(x0 + xa, y0 + ya, x0 + xb, y0 + yb);
      for (let y = ya; y < yb; y++) {
        const row = (y0 + y) * size + x0, src = y * f.w;
        for (let x = xa; x < xb; x++) {
          const c = f.px[src + x];
          if (!c) continue;
          const z = f.zb[src + x] + dz, i = row + x;
          if (z > comp.zb[i]) { comp.zb[i] = z; comp.px[i] = c; }
        }
      }
    },
    putMasked(f, dx, dy, dz) {
      const x0 = anchor + Math.round(dx) - f.ox, y0 = anchor + Math.round(dy) - f.oy, fdm = f.dm;
      const xa = Math.max(0, -x0), xb = Math.min(f.w, size - x0), ya = Math.max(0, -y0), yb = Math.min(f.h, size - y0);
      if (xa >= xb || ya >= yb) return;
      grow(x0 + xa, y0 + ya, x0 + xb, y0 + yb);
      for (let y = ya; y < yb; y++) {
        const row = (y0 + y) * size + x0, src = y * f.w;
        for (let x = xa; x < xb; x++) {
          const c = f.px[src + x];
          if (!c) continue;
          const z = f.zb[src + x] + dz, i = row + x;
          if (z > comp.zb[i]) { comp.zb[i] = z; comp.px[i] = c; comp.dm[i] = fdm ? fdm[src + x] : 255; }
        }
      }
    },
  };
  function grow(a, b, c, d) {
    if (a < x0d) x0d = a; if (b < y0d) y0d = b;
    if (c > x1d) x1d = c; if (d > y1d) y1d = d;
  }
  comp.begin();
  return comp;
}
