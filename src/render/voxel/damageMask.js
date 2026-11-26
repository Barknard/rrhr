import { abgr } from './color.js';
import { hash } from '../../core/iso.js';

// The char mask: every voxel of a charred part set gets a fixed damage value d 0..255 from its position, and bake.js
// writes the d of the voxel that won each pixel into frame.dm (one byte per pixel). At draw time vehicleDraw.js chars
// every pixel whose d is under the car's damage level, so the scorch is glued to the body at every heading and grows
// over the same places as the armour drops. Pure, no DOM; deterministic (no random numbers, no clock).
//
// The values come from smooth 3D value noise (blotches a few voxels across), a little per-voxel grain and hot spots
// (engine, exhausts) that char first. They are ranked over the model's exposed voxels, so a level of L chars about
// L/255 of the visible surface whatever the noise does.

const h3 = (x, y, z, s) => hash(x, (Math.imul(y | 0, 92821) ^ Math.imul(z | 0, 68917)) | 0, s);
const sstep = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function vnoise(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = sstep(x - xi), v = sstep(y - yi), w = sstep(z - zi);
  return lerp(
    lerp(lerp(h3(xi, yi, zi, s), h3(xi + 1, yi, zi, s), u), lerp(h3(xi, yi + 1, zi, s), h3(xi + 1, yi + 1, zi, s), u), v),
    lerp(lerp(h3(xi, yi, zi + 1, s), h3(xi + 1, yi, zi + 1, s), u), lerp(h3(xi, yi + 1, zi + 1, s), h3(xi + 1, yi + 1, zi + 1, s), u), v), w);
}

// Raw (unranked) damage at a voxel: lower values char first.
// opts: { seed, scale, grain, hot: [{ at: [x, y, z], r, k }] } in the model's own voxel coordinates; k ~ 0.2..0.6 pulls
// the area around a hot spot forward by that much.
export function rawDamage(x, y, z, { seed = 7, scale = 4.5, grain = 0.15, hot = [] } = {}) {
  const s1 = 1 / scale, s2 = 1 / (scale * 0.45);
  let n = 0.62 * vnoise(x * s1, y * s1, z * s1, seed) + 0.38 * vnoise(x * s2, y * s2, z * s2, seed + 1);
  n = n * (1 - grain) + grain * h3(x, y, z, seed + 2);
  for (const h of hot) { const d2 = (x - h.at[0]) ** 2 + (y - h.at[1]) ** 2 + (z - h.at[2]) ** 2; n -= h.k * Math.exp(-d2 / (h.r * h.r)); }
  return n;
}

// rawDamage for every voxel of a list, the same numbers, but the noise lattice is hashed once per model (a few hundred
// corners) instead of 16 times per voxel: this runs inside the race-start bake, so it must be nearly free.
function lattice(voxels, k, seed) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const v of voxels) { if (v.x < x0) x0 = v.x; if (v.x > x1) x1 = v.x; if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; if (v.z < z0) z0 = v.z; if (v.z > z1) z1 = v.z; }
  const ox = Math.floor(x0 * k), oy = Math.floor(y0 * k), oz = Math.floor(z0 * k);
  const nx = Math.floor(x1 * k) - ox + 2, ny = Math.floor(y1 * k) - oy + 2, nz = Math.floor(z1 * k) - oz + 2, g = new Float64Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) g[(z * ny + y) * nx + x] = h3(ox + x, oy + y, oz + z, seed);
  const Y = nx, Z = nx * ny;
  return (px, py, pz) => {
    const xi = Math.floor(px), yi = Math.floor(py), zi = Math.floor(pz), u = sstep(px - xi), v = sstep(py - yi), w = sstep(pz - zi);
    const i = ((zi - oz) * ny + (yi - oy)) * nx + (xi - ox);
    return lerp(lerp(lerp(g[i], g[i + 1], u), lerp(g[i + Y], g[i + Y + 1], u), v), lerp(lerp(g[i + Z], g[i + Z + 1], u), lerp(g[i + Z + Y], g[i + Z + Y + 1], u), v), w);
  };
}
export function rawField(voxels, { seed = 7, scale = 4.5, grain = 0.15, hot = [] } = {}) {
  const out = new Float64Array(voxels.length);
  if (!voxels.length) return out;
  const s1 = 1 / scale, s2 = 1 / (scale * 0.45), n1 = lattice(voxels, s1, seed), n2 = lattice(voxels, s2, seed + 1);
  for (let i = 0; i < voxels.length; i++) {
    const { x, y, z } = voxels[i];
    let n = 0.62 * n1(x * s1, y * s1, z * s1) + 0.38 * n2(x * s2, y * s2, z * s2);
    n = n * (1 - grain) + grain * h3(x, y, z, seed + 2);
    for (const h of hot) { const d2 = (x - h.at[0]) ** 2 + (y - h.at[1]) ** 2 + (z - h.at[2]) ** 2; n -= h.k * Math.exp(-d2 / (h.r * h.r)); }
    out[i] = n;
  }
  return out;
}

// Which voxels have an open face (a dense grid: a body is checked in well under a millisecond).
export function exposedFlags(model) {
  const [sx, sy, sz] = model.size, grid = new Uint8Array(sx * sy * sz), vs = model.voxels, out = new Uint8Array(vs.length);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? 0 : grid[(z * sy + y) * sx + x]);
  for (const v of vs) grid[(v.z * sy + v.y) * sx + v.x] = 1;
  for (let i = 0; i < vs.length; i++) {
    const { x, y, z } = vs[i];
    out[i] = !at(x + 1, y, z) || !at(x - 1, y, z) || !at(x, y + 1, z) || !at(x, y - 1, z) || !at(x, y, z + 1) || !at(x, y, z - 1) ? 1 : 0;
  }
  return out;
}

// The ranking a model's values are measured against: its exposed voxels' raw values, sorted. Keep the fresh model's
// ranks for its damaged variants (markDamageFrom), so a voxel keeps its value and the scorch does not jump.
export function damageRanks(model, opts = {}, raw = rawField(model.voxels, opts)) {
  const ex = exposedFlags(model);
  let n = 0;
  for (let i = 0; i < raw.length; i++) n += ex[i];
  const pick = new Float64Array(n);
  for (let i = 0, j = 0; i < raw.length; i++) if (ex[i]) pick[j++] = raw[i];
  return { sorted: pick.sort(), opts };
}
export function rankOf({ sorted }, r) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < r) lo = m + 1; else hi = m; }
  return Math.min(255, Math.round((lo / Math.max(1, sorted.length)) * 255));
}

// The damage values go in model.dv, a Uint8Array aligned with model.voxels (never on the voxel objects themselves: an
// extra field would give them a second shape and slow every bake down). bake.js writes frame.dm from it.
// ranks: the reference (default: the model itself).
export function markDamage(model, opts = {}, ranks = null, field = null) {
  const raw = field ?? rawField(model.voxels, ranks?.opts ?? opts), R = ranks ?? damageRanks(model, opts, raw), dv = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) dv[i] = rankOf(R, raw[i]);
  model.dv = dv;
  return model;
}

// A damaged variant of a model (built damage, pass 2): voxels still as they were on the fresh model (same place, same
// colour) take the fresh model's value; what the damage laid bare (bare metal, frame, cavities, moved panels) gets 255
// and never soots, so the wounds stay readable through the char.
export function markDamageFrom(model, fresh, ranks) {
  const [sx, sy] = fresh.size, orig = new Map();
  for (const v of fresh.voxels) orig.set((v.z * sy + v.y) * sx + v.x, v.c);
  const raw = rawField(model.voxels, ranks.opts), dv = new Uint8Array(raw.length);
  model.voxels.forEach((v, i) => {
    const k = v.x < sx && v.y < sy ? (v.z * sy + v.y) * sx + v.x : -1;
    dv[i] = k >= 0 && orig.get(k) === v.c ? rankOf(ranks, raw[i]) : 255;
  });
  model.dv = dv;
  return model;
}

// For edits that move voxels about (a hanging part rolled about its pivot, in the background): the values ride on the
// voxels as v.d while they move (withD), then go back into model.dv on clean voxel objects (fromD).
export const withD = model => ({ size: model.size, voxels: model.voxels.map((v, i) => ({ ...v, d: model.dv ? model.dv[i] : 255 })) });
export function fromD(model) {
  return { size: model.size, voxels: model.voxels.map(({ x, y, z, c, m }) => ({ x, y, z, c, m })), dv: Uint8Array.from(model.voxels, v => v.d ?? 255) };
}

// ---------- the char itself (per pixel, on the drawn composite; vehicleDraw.js) ----------
// A tone: the colours a vehicle chars to. The default reads on bright paint; a near-black car takes an ash tone
// (char lighter than its paint, grey soot) so the burn shows as ash and embers instead of vanishing.
const TONES = {
  soot: { char: 0x1e1a1e, soot: 0x3a3438, heat: 0x4a2a1e, charW: 0.86, sootW: 0.72, ember: [0xff6a1a, 0xd8401a, 0xff8a24, 0xa82a10] },
  ash: { char: 0x55504e, soot: 0x6e6460, heat: 0x7a3a1c, charW: 0.8, sootW: 0.6, ember: [0xff7a24, 0xe04a1a, 0xffa030, 0xc0301a] },
};
export function charTone(name = 'soot', over = {}) {
  const t = { ...TONES[name], ...over };
  return { char: abgr(t.char), soot: abgr(t.soot), heat: abgr(t.heat), charW: Math.round(t.charW * 256), sootW: Math.round(t.sootW * 256), heatW: 102, ember: t.ember.map(abgr) };
}
export const DEFAULT_TONE = charTone();

// c mixed toward t by w/256, both ABGR (alpha kept opaque: every car pixel is).
export function blend(c, t, w) {
  const iw = 256 - w;
  const r = ((c & 0xff) * iw + (t & 0xff) * w) >> 8, g = (((c >>> 8) & 0xff) * iw + ((t >>> 8) & 0xff) * w) >> 8, b = (((c >>> 16) & 0xff) * iw + ((t >>> 16) & 0xff) * w) >> 8;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

// One pixel through the char at `level`. d: its damage byte (255 = never chars: outlines, uncharred parts).
// Bands: d well under the level -> char; the 24 just under -> grey soot; the 14 just over -> a brown heat stain.
// embers 1: the burn front (5 under the level) glows and flickers with tick; 2 (the hulk): thin glowing seams crawl
// over the burnt shell (the d-bands that match the tick).
// The hulk (embers 2) also darkens what never chars (d 255: wheels, legs, riders, outlines) to about 38%, so the whole
// wreck reads burnt out.
export function charPixel(c, d, level, tone, embers, tick) {
  if (d === 255) return embers === 2 ? ((c & 0xff000000) | (((c >>> 2) & 0x3f3f3f) + ((c >>> 3) & 0x1f1f1f) + 0x080a14)) >>> 0 : c;
  if (d >= level + 14) return c;
  if (d >= level) return blend(c, tone.heat, tone.heatW);
  if (embers === 1 && d >= level - 5) return tone.ember[(d + tick) & 3];
  if (embers === 2 && ((d + (tick >> 1)) & 31) < 2) return tone.ember[(d + tick) & 3];
  return d < level - 24 ? blend(c, tone.char, tone.charW) : blend(c, tone.soot, tone.sootW);
}
