import { shade } from '../../render/voxel/color.js';
import { hash } from '../../core/iso.js';

// Voxel edits for built damage ("Look damaged 3" in docs/research/car-audit): dents, scrapes, bare metal,
// torn-off panels, bent parts and parts cut loose. Each works on an editable copy of a model in the model's own
// voxel coordinates, so the damage is the same object from every baked heading. Pure, no DOM. Candidate code:
// nothing in the game imports it.

const K = (x, y, z) => `${x},${y},${z}`;
const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const h3 = (x, y, z, s = 0) => hash(x, (Math.imul(y | 0, 92821) ^ Math.imul(z | 0, 68917)) | 0, s);

export const BARE = { lit: 0x99a0ab, mid: 0x747a86, dark: 0x50555f, scratch: 0xc8cdd5, rust: 0x8a4a28, rustD: 0x5e3420 };
export const CAVITY = 0x16131a;

export function editable(model) {
  const [sx, sy, sz] = model.size;
  const cells = new Map(model.voxels.map(v => [K(v.x, v.y, v.z), { ...v }]));
  const e = {
    size: [sx, sy, sz], cells,
    get: (x, y, z) => cells.get(K(x, y, z)),
    has: (x, y, z) => cells.has(K(x, y, z)),
    set(x, y, z, c, m) {
      x = Math.round(x); y = Math.round(y); z = Math.round(z);
      if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return;
      cells.set(K(x, y, z), { x, y, z, c, m });
    },
    del: (x, y, z) => cells.delete(K(x, y, z)),
    list: () => [...cells.values()],
    exposed: v => N6.some(([dx, dy, dz]) => !cells.has(K(v.x + dx, v.y + dy, v.z + dz))),
    // the open directions of a voxel (its outward normals)
    open: v => N6.filter(([dx, dy, dz]) => !cells.has(K(v.x + dx, v.y + dy, v.z + dz))),
    done: () => ({ size: [sx, sy, sz], voxels: [...cells.values()] }),
  };
  return e;
}

// Bare metal under paint: flat steel with a few glints, darker spots and a little rust, by voxel hash.
export function bareColour(v, seed = 3, rust = 0.12) {
  const r = h3(v.x, v.y, v.z, seed);
  if (r < rust * 0.5) return BARE.rustD;
  if (r < rust) return BARE.rust;
  if (r > 0.97) return BARE.scratch;
  return r > 0.88 ? BARE.lit : r < rust + 0.08 ? BARE.dark : BARE.mid; // mostly one flat grey: reads as a patch, not noise
}

// Removes `test`-matching voxels; recolours what the removal laid open with interior(v) (default: a dark
// cavity). Returns the removed voxels.
export function carve(e, test, interior = () => CAVITY) {
  const gone = e.list().filter(test);
  for (const v of gone) e.del(v.x, v.y, v.z);
  const seen = new Set();
  for (const g of gone) for (const [dx, dy, dz] of N6) {
    const v = e.get(g.x + dx, g.y + dy, g.z + dz);
    if (!v || seen.has(v)) continue;
    seen.add(v);
    const c = interior(v);
    if (c != null) { v.c = c; delete v.m; }
  }
  return gone;
}

// A dent: a sphere of radius r pushed `depth` voxels into the surface at `at` along the outward normal n.
// The floor of the dent darkens (it faces away from the light), the rim around it is scraped to bare metal.
export function dent(e, { at, n, r = 2.5, depth = 1, seed = 1 }) {
  const c = [at[0] + n[0] * (r - depth), at[1] + n[1] * (r - depth), at[2] + n[2] * (r - depth)];
  const inside = v => (v.x - c[0]) ** 2 + (v.y - c[1]) ** 2 + (v.z - c[2]) ** 2 <= r * r;
  const gone = carve(e, v => inside(v) && v.m !== 'emit', v => shade(v.c, 0.68));
  for (const v of e.list()) {
    const d = Math.hypot(v.x - c[0], v.y - c[1], v.z - c[2]);
    if (d > r && d <= r + 1.1 && e.exposed(v) && h3(v.x, v.y, v.z, seed) < 0.55) { v.c = bareColour(v, seed, 0); delete v.m; }
  }
  return gone.length;
}

// A scrape: a streak of bare metal along a side, from `from` to `to`, `width` voxels tall, on voxels open
// toward n. Streaks broken by hash so it reads as scratches, not a stripe.
export function scrape(e, { from, to, width = 1.5, n, seed = 2, density = 0.8 }) {
  const [ax, ay, az] = from, [bx, by, bz] = to, L2 = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2 || 1;
  let k = 0;
  for (const v of e.list()) {
    if (!e.open(v).some(o => o[0] === n[0] && o[1] === n[1] && o[2] === n[2])) continue;
    const t = Math.max(0, Math.min(1, ((v.x - ax) * (bx - ax) + (v.y - ay) * (by - ay) + (v.z - az) * (bz - az)) / L2));
    const d = Math.hypot(v.x - (ax + (bx - ax) * t), v.y - (ay + (by - ay) * t), v.z - (az + (bz - az) * t));
    if (d > width || h3(v.x, v.y, v.z, seed) > density) continue;
    v.c = d < width * 0.5 ? (h3(v.x, 0, v.z, seed + 1) < 0.5 ? BARE.scratch : BARE.lit) : BARE.mid; delete v.m; k++;
  }
  return k;
}

// Paint stripped to bare metal wherever test(v) holds, on exposed paint voxels (isPaint(v)).
export function strip(e, test, isPaint, seed = 4) {
  let k = 0;
  for (const v of e.list()) if (isPaint(v) && e.exposed(v) && test(v)) { v.c = bareColour(v, seed, 0.22); delete v.m; k++; }
  return k;
}

// Moves voxels matching test by fn(v) -> [x, y, z] (bending a bumper, crumpling a corner). Moved voxels
// overwrite what they land on; the cells they left are empty.
export function bend(e, test, fn) {
  const moved = e.list().filter(test);
  for (const v of moved) e.del(v.x, v.y, v.z);
  for (const v of moved) { const [x, y, z] = fn(v); e.set(x, y, z, v.c, v.m); }
  return moved.length;
}

// Cuts the voxels matching test out of the model into a new model of the same size (a part torn loose).
export function cut(e, test) {
  const part = e.list().filter(test);
  for (const v of part) e.del(v.x, v.y, v.z);
  return { size: [...e.size], voxels: part.map(v => ({ ...v })) };
}

// Paints one voxel if it exists (cracked lamps, crazed glass).
export function recolour(e, x, y, z, c, m) { const v = e.get(x, y, z); if (v) { v.c = c; if (m) v.m = m; else delete v.m; } return !!v; }


// builder.js transform() (roll about x, pitch about y, yaw about z around a pivot; box rebuilt symmetric about
// the pivot in x/y, z absolute) but keeping every voxel field, so a damage value d survives the rotation.
export function rotate(model, { roll = 0, pitch = 0, yaw = 0, pivot } = {}) {
  const [sx, sy, sz] = model.size;
  const [px, py, pz] = pivot ?? [(sx - 1) / 2, (sy - 1) / 2, (sz - 1) / 2];
  const rot = (x, y, z) => {
    let c = Math.cos(roll), s = Math.sin(roll);
    [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(pitch); s = Math.sin(pitch);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(yaw); s = Math.sin(yaw);
    return [x * c - y * s, x * s + y * c, z];
  };
  const inv = (x, y, z) => {
    let c = Math.cos(-yaw), s = Math.sin(-yaw);
    [x, y] = [x * c - y * s, x * s + y * c];
    c = Math.cos(-pitch); s = Math.sin(-pitch);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(-roll); s = Math.sin(-roll);
    return [x, y * c - z * s, y * s + z * c];
  };
  const src = new Map(model.voxels.map(v => [K(v.x, v.y, v.z), v]));
  let rx = 0, ry = 0, zmax = 0;
  for (const v of model.voxels) {
    const [x, y, z] = rot(v.x - px, v.y - py, v.z - pz);
    rx = Math.max(rx, Math.abs(x)); ry = Math.max(ry, Math.abs(y)); zmax = Math.max(zmax, z + pz);
  }
  const hx = Math.ceil(rx + 0.5), hy = Math.ceil(ry + 0.5), nx = 2 * hx + 1, ny = 2 * hy + 1, nz = Math.ceil(zmax + 0.5) + 1;
  const voxels = [];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    const [ox, oy, oz] = inv(x - hx, y - hy, z - pz);
    const v = src.get(K(Math.round(ox + px), Math.round(oy + py), Math.round(oz + pz)));
    if (v) voxels.push({ ...v, x, y, z });
  }
  return { size: [nx, ny, nz], voxels };
}
