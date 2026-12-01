// The race view's projection: grid (gx, gy) plus zPx screen pixels above the ground plane -> view pixels, for a view
// whose top-left is (cx, cy) in the world layer whose origin is (ox, oy). scene.js draws the whole frame with it.
// The four numbers ride on the function, so the effects (drawFx.js) can project a particle with the same sums in
// place (placeAt below) instead of handing three fractions to a call per particle, which boxes each one.
export function makeView(ox, oy, cx, cy) {
  const view = (gx, gy, zPx = 0) => [ox + (gx - gy) * 28 - cx, oy + (gx + gy) * 14 - zPx - cy];
  view.ox = ox; view.oy = oy; view.cx = cx; view.cy = cy;
  return view;
}

// Where q (anything with x, y, z: a particle, a ring, a glow) is on the view, into XY, back by `back` seconds of its
// velocity (vx, vy, vz) when back is not 0 (a spark's tail). A view from makeView is worked out here with exactly the
// sums above, in the same order; any other view (a test's, a tool's) is called.
export const XY = new Float64Array(2);
export function placeAt(view, q, back) {
  let gx = q.x, gy = q.y, z = q.z;
  if (back !== 0) { gx = q.x - q.vx * back; gy = q.y - q.vy * back; z = q.z - q.vz * back; }
  const ox = view.ox;
  if (ox !== undefined) {
    const zPx = z === undefined ? 0 : z;
    XY[0] = ox + (gx - gy) * 28 - view.cx;
    XY[1] = view.oy + (gx + gy) * 14 - zPx - view.cy;
    return;
  }
  const v = view(gx, gy, z);
  XY[0] = v[0]; XY[1] = v[1];
}
