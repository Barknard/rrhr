import { builder, transform } from '../../render/voxel/builder.js';
import { bakeModel } from '../../render/voxel/bake.js';
import { headingIndex } from '../rigs/rig.js';
import { createAnim, stepAnim } from '../anim.js';

// The true 3D barrel roll ("Flip 2" in docs/research/car-audit): the whole vehicle, every part at its rest
// pose, merged into one voxel model, rolled about its long axis in `steps` steps and baked at `headings`
// headings. Baked lazily, the first time that vehicle flies off. Candidate code, nothing in the game imports it.

const TAU = 2 * Math.PI;

// The vehicle's parts at `items` (rig.pose output) as one model in vehicle space. The vehicle's ground point
// (origin) lands on voxel (o[0], o[1]); z is lifted by `lift` so a rolled car never goes below z 0.
export function mergePose(rig, items, { lift = 0 } = {}) { // returns { model, origin }
  const pts = [];
  for (const it of items) {
    let m = rig.sets[it.set].make(it.variant ?? 0);
    const [sx, sy] = m.size;
    if (it.dh) m = transform(m, { yaw: it.dh, pivot: [(sx - 1) / 2, (sy - 1) / 2, 0] });
    const cx = (m.size[0] - 1) / 2, cy = (m.size[1] - 1) / 2, ox = it.ox ?? 0, oy = it.oy ?? 0, oz = it.oz ?? 0;
    for (const v of m.voxels) pts.push({ x: v.x - cx + ox, y: v.y - cy + oy, z: v.z + oz + lift, c: v.c, m: v.m });
  }
  // the body box is even-sized, so its voxels sit on half units: shift everything by half a voxel
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = 0;
  for (const p of pts) { p.x += 0.5; p.y += 0.5; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); z1 = Math.max(z1, p.z); }
  const hx = Math.ceil(Math.max(-x0, x1)) + 1, hy = Math.ceil(Math.max(-y0, y1)) + 1;
  const b = builder(2 * hx + 1, 2 * hy + 1, Math.ceil(z1) + 2);
  for (const p of pts) b.set(Math.round(p.x) + hx, Math.round(p.y) + hy, Math.round(p.z), p.c, p.m);
  return { model: b.done(), origin: [hx, hy] };
}

// The rest pose of a rig (a stand-in car parked for half a second), as composeParts would draw it.
export function restItems(rig) {
  const anim = createAnim(), car = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, prevInput: { throttle: 0, steer: 0 } };
  for (let i = 0; i < 30; i++) stepAnim(anim, car, 1 / 60, rig.stride ?? 1);
  anim.aim = 0;
  return rig.pose(anim, car, anim.t).map(it => ({ ...it, oz: 0 })); // no idle shake in the merged model
}

// The model rolled by `angle` about the x axis through (y = py, z = pz): inverse lookup on a typed grid
// (builder.js transform() does the same with string keys, about ten times slower). Output keeps x, is
// centred on py in y (so the baker's anchor stays on the vehicle's centre line) and keeps z absolute.
export function rollModel(model, angle, py, pz) {
  const [sx, sy, sz] = model.size, grid = new Int32Array(sx * sy * sz);
  model.voxels.forEach((v, i) => { grid[v.x + sx * (v.y + sy * v.z)] = i + 1; });
  let r = 0;
  for (const v of model.voxels) r = Math.max(r, Math.hypot(v.y - py, v.z - pz));
  const hy = Math.ceil(r + 1), ny = 2 * hy + 1, nz = Math.ceil(pz + r + 2), c = Math.cos(-angle), s = Math.sin(-angle), voxels = [];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) {
    const dy = y - hy, dz = z - pz, oy = Math.round(dy * c - dz * s + py), oz = Math.round(dy * s + dz * c + pz);
    if (oy < 0 || oz < 0 || oy >= sy || oz >= sz) continue;
    for (let x = 0; x < sx; x++) { const i = grid[x + sx * (oy + sy * oz)]; if (i) voxels.push({ ...model.voxels[i - 1], x, y, z }); }
  }
  return { size: [sx, ny, nz], voxels };
}

// frames[step][heading]: roll angle step * 2PI / steps about the long axis through the centre line, pivotZ
// voxels up. The model is lifted just enough that no rolled voxel goes below z 0 (the baker's floor); draw a
// frame with its anchor `lift` px below the ground point (comp.put(f, 0, lift, 0)).
export function bakeRoll(rig, { steps = 12, headings = 8, pivotZ = 10, items = restItems(rig) } = {}) {
  const flat = mergePose(rig, items).model, oy = (flat.size[1] - 1) / 2;
  let r = 0;
  for (const v of flat.voxels) r = Math.max(r, Math.hypot(v.y - oy, v.z - pivotZ));
  const lift = Math.max(0, Math.ceil(r + 1 - pivotZ));
  const model = { size: [flat.size[0], flat.size[1], flat.size[2] + lift], voxels: flat.voxels.map(v => ({ ...v, z: v.z + lift })) };
  const frames = [];
  let minZ = Infinity, kept = Infinity;
  for (let k = 0; k < steps; k++) {
    const m = rollModel(model, (k * TAU) / steps, oy, pivotZ + lift);
    for (const v of m.voxels) minZ = Math.min(minZ, v.z);
    kept = Math.min(kept, m.voxels.length / model.voxels.length);
    frames.push(bakeModel(m, headings));
  }
  return { frames, steps, headings, lift, minZ, kept, voxels: model.voxels.length };
}

const lazy = new Map();
// The roll set for a rig, baked the first time it is asked for (the first fly-off of that vehicle).
export function rollSet(rig, opts) { if (!lazy.has(rig.key)) lazy.set(rig.key, bakeRoll(rig, opts)); return lazy.get(rig.key); }

// Which baked frame shows roll angle `roll` (rad) at `heading` (rad).
export function rollFrame(set, roll, heading) {
  const k = ((Math.round((roll / TAU) * set.steps) % set.steps) + set.steps) % set.steps;
  return set.frames[k][headingIndex(heading, set.headings)];
}
