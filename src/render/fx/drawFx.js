import { abgr } from '../voxel/color.js';
import { Z_SCALE } from '../../core/iso.js';
import { XY, placeAt } from './view.js';

// Draws the effects state from fx.js onto the canvas: dithered discs (smoke, fire, glow) from a cache,
// pixel-line sparks, shock rings, branching lightning. Browser only.
// view(gx, gy, zPx) -> [x, y] in view pixels, where zPx is screen pixels above the ground plane; a view from
// makeView (view.js, what scene.js passes) is worked out in place for each particle, ring and glow (placeAt).
// Nothing here builds a string, an array or a closure per particle per frame: the discs are cut from an atlas (a few small canvases)
// found by number, colours are turned into style strings once, and the lists are walked in the order they always were.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hex = c => `#${c.toString(16).padStart(6, '0')}`;
const HEX = new Map();
function hexOf(c) {
  let s = HEX.get(c);
  if (s === undefined) { if (HEX.size > 4096) HEX.clear(); s = hex(c); HEX.set(c, s); }
  return s;
}

// A disc of radius r (in px, at least 1), Bayer density dens (0..16), in color with an optional lit upper-left
// crescent: its pixels, as the canvas gets them (ABGR). The same for every cache below.
function discPixels(u, stride, r, dens, color, lit) {
  const s = 2 * r + 1;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = x - r, dy = y - r;
    if (dx * dx + dy * dy > r * r + r * 0.6 || BAYER[((y & 3) << 2) | (x & 3)] >= dens) continue;
    u[y * stride + x] = abgr(lit != null && dx + dy < -r * 0.5 ? lit : color);
  }
}

// The atlas: every disc with radius up to ATLAS_R, a whole colour (0..0xffffff) and lit either absent or a whole colour,
// cut once into the atlas, side by side in shelves (a row per disc size, a pixel of air between them). Found by number:
// colour, then lit (+1, 0 for none), then r * 17 + dens -> the slot, page << 16 | y << 8 | x.
// The atlas is pages of PAGE x PAGE px, a new page when the last is full. Only the newest page is ever written: on a
// software canvas a write makes the next draw from that canvas copy all of it, so a page is kept small, and the full
// pages are never touched again. After MAX_PAGES pages it starts over (the old pages are left to the collector; nothing
// drawn from them is lost, a canvas keeps what was drawn on it).
const PAGE = 256, MAX_PAGES = 48, ATLAS_R = 40;
let pages = [], page = null, shelves = null, nextY = 0, byColor = new Map(), lastColor = -1, lastLit = -2, lastSlots = null;
const KEY_MAX = 0xffffff;
const wholeColour = c => typeof c === 'number' && c >= 0 && c <= KEY_MAX && Math.floor(c) === c;
// How many atlas pages were started, discs cut into them, and discs drawn from a canvas of their own (the guard tests read it).
export const discStats = { pages: 0, sprites: 0, ownCanvases: 0, restarts: 0 };
function newPage() {
  if (pages.length >= MAX_PAGES) { pages = []; byColor = new Map(); lastColor = -1; lastLit = -2; lastSlots = null; discStats.restarts++; }
  discStats.pages++;
  const c = document.createElement('canvas'); c.width = PAGE; c.height = PAGE;
  page = c.getContext('2d'); pages.push(c);
  shelves = new Map(); nextY = 0;
}
// The disc's slot (its side is 2r + 1), cut the first time it is asked for.
function slot(r, dens, color, litKey, lit) {
  let slots;
  if (color === lastColor && litKey === lastLit) slots = lastSlots;
  else {
    let byLit = byColor.get(color);
    if (!byLit) { byLit = new Map(); byColor.set(color, byLit); }
    slots = byLit.get(litKey);
    if (!slots) { slots = new Int32Array((ATLAS_R + 1) * 17).fill(-1); byLit.set(litKey, slots); }
    lastColor = color; lastLit = litKey; lastSlots = slots;
  }
  const k = r * 17 + dens;
  let at = slots[k];
  if (at >= 0) return at;
  const s = 2 * r + 1;
  let shelf = page ? shelves.get(s) : null;
  if (!shelf || shelf.x + s > PAGE) {
    if (!page || nextY + s > PAGE) { const n = pages.length; newPage(); if (pages.length <= n) return slot(r, dens, color, litKey, lit); } // started over: find the slots again
    shelf = { x: 0, y: nextY }; nextY += s + 1; shelves.set(s, shelf);
  }
  const id = page.createImageData(s, s);
  discPixels(new Uint32Array(id.data.buffer), s, r, dens, color, lit);
  page.putImageData(id, shelf.x, shelf.y);
  discStats.sprites++;
  at = ((pages.length - 1) << 16) | (shelf.y << 8) | shelf.x;
  shelf.x += s + 1;
  slots[k] = at;
  return at;
}

// Anything else (a radius past the atlas, an odd colour, a density that is not a number) is drawn as it always was:
// its own small canvas, kept under a key made of its numbers.
const discs = new Map();
function disc(r, dens, color, lit) {
  r = Math.max(1, Math.round(r)); dens = Math.max(0, Math.min(16, Math.round(dens)));
  const key = `${r},${dens},${color},${lit ?? -1}`;
  let c = discs.get(key);
  if (c) return c;
  const s = 2 * r + 1;
  discStats.ownCanvases++;
  c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), id = g.createImageData(s, s);
  discPixels(new Uint32Array(id.data.buffer), s, r, dens, color, lit);
  g.putImageData(id, 0, 0);
  if (discs.size > 4000) discs.clear();
  discs.set(key, c);
  return c;
}
export function drawDisc(ctx, x, y, r, dens, color, lit) {
  if (dens <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const rr = Math.max(1, Math.round(r)), dd = Math.max(0, Math.min(16, Math.round(dens)));
  if (rr <= ATLAS_R && dd === dd && wholeColour(color) && (lit == null || wholeColour(lit))) { atlasDisc(ctx, Math.round(x - rr), Math.round(y - rr), rr, dd, color, lit); return; }
  const c = disc(r, dens, color, lit);
  ctx.drawImage(c, Math.round(x - (c.width - 1) / 2), Math.round(y - (c.width - 1) / 2));
}
// The disc from its atlas page with its top-left at (px, py): whole numbers only.
function atlasDisc(ctx, px, py, rr, dd, color, lit) {
  const at = slot(rr, dd, color, lit == null ? 0 : lit + 1, lit), s = 2 * rr + 1;
  ctx.drawImage(pages[at >>> 16], at & 255, (at >>> 8) & 255, s, s, px, py, s, s);
}
// Inside this file the particles' discs and lines take their fractional numbers through these scratch slots instead
// of as arguments (a fraction handed to a call that is not inlined is boxed: a small allocation per disc). Callers
// here pass only numbers; the results are the same as drawDisc and pixelLine with the same numbers.
const D = new Float64Array(3); // x, y, r
function discD(ctx, dens, color, lit) {
  const x = D[0], y = D[1];
  if (dens <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const r = D[2], rr = Math.max(1, Math.round(r)), dd = Math.max(0, Math.min(16, Math.round(dens)));
  if (rr <= ATLAS_R && dd === dd && wholeColour(color) && (lit == null || wholeColour(lit))) { atlasDisc(ctx, Math.round(x - rr), Math.round(y - rr), rr, dd, color, lit); return; }
  const c = disc(r, dens, color, lit);
  ctx.drawImage(c, Math.round(x - (c.width - 1) / 2), Math.round(y - (c.width - 1) / 2));
}

export function pixelLine(ctx, x0, y0, x1, y1, color, w = 1) {
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return;
  bresenham(ctx, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), color, w);
}
function bresenham(ctx, x0, y0, x1, y1, color, w) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (let n = 0; n < 2000; n++) {
    ctx.fillRect(x0, y0, w, w);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
const L = new Float64Array(4); // x0, y0, x1, y1
function lineL(ctx, color) {
  const x0 = L[0], y0 = L[1], x1 = L[2], y1 = L[3];
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return;
  bresenham(ctx, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), color, 1);
}

const FIRE = [[0.08, 0xfffbe0, 0xffffff], [0.22, 0xffd84a, 0xfff2a0], [0.42, 0xff8a24, 0xffc040], [0.62, 0xd8401a, 0xff7a2a], [0.8, 0x7a2412, 0xa83a1a], [1.01, 0x3a2a2e, 0x5a4448]];
function fireStage(a) {
  for (let i = 0; i < FIRE.length; i++) if (a < FIRE[i][0]) return FIRE[i];
  return FIRE.find(f => a < f[0]); // none (a is not a number): undefined, and the caller throws as it always did
}

function drawPart(ctx, p, view) {
  if (p.delay > 0) return;
  placeAt(view, p, 0);
  const x = XY[0], y = XY[1], a = 1 - p.life / p.max;
  switch (p.kind) {
    case 'ember': ctx.fillStyle = a < 0.3 ? '#fff0a0' : a < 0.6 ? '#ffa030' : '#d04010'; ctx.fillRect(Math.round(x), Math.round(y), 1, a < 0.2 ? 2 : 1); break;
    case 'bubble': { const r = 1 + a * 3; D[0] = x; D[1] = y; D[2] = r; discD(ctx, 16, 0xff7020, 0xffc040); if (r > 2) { D[1] = y - 1; D[2] = r - 1.5; discD(ctx, 10, 0xffe080); } break; }
    case 'drop': ctx.fillStyle = '#ffc040'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); break;
    case 'spark': {
      placeAt(view, p, 0.025);
      const px = XY[0], py = XY[1];
      const col = p.color != null ? hexOf(p.color) : p.blue ? (a < 0.5 ? '#e8f4ff' : '#6aa0ff') : a < 0.4 ? '#fff8d0' : a < 0.7 ? '#ffc040' : '#ff6a1a';
      L[0] = x; L[1] = y; L[2] = px; L[3] = py; lineL(ctx, col);
      break;
    }
    case 'flame': D[0] = x; D[1] = y; D[2] = p.r * (1 - a * 0.5); discD(ctx, 16, p.blue ? (a < 0.4 ? 0xe8fbff : 0x29a3ff) : a < 0.3 ? 0xfff4b0 : a < 0.6 ? 0xffb030 : 0xff5a1a, a < 0.5 ? 0xffffff : undefined); break;
    case 'smoke': D[0] = x; D[1] = y; D[2] = p.r0 + (p.r1 - p.r0) * Math.sqrt(a); discD(ctx, Math.round(13 * (1 - a) + 2), p.color, p.lit); break;
    case 'shimmer': D[0] = x; D[1] = y; D[2] = p.r; discD(ctx, 3, 0xffd8b0); break;
    case 'fire': {
      const f = fireStage(a), c = f[1], l = f[2];
      const r = p.r0 + (p.r1 - p.r0) * Math.sqrt(a), dens = a < 0.62 ? 16 : Math.round((16 * (1 - a)) / 0.38);
      D[0] = x; D[1] = y; D[2] = r; discD(ctx, dens, c, l);
      if (a < 0.45) { D[0] = x - r * 0.25; D[1] = y - r * 0.25; D[2] = r * 0.5; discD(ctx, 12, l); }
      break;
    }
    case 'debris': {
      const s = p.size, c = p.glow ? (a < 0.5 ? '#ffb030' : '#a83a1a') : p.color != null ? hexOf(p.color) : '#2a2830';
      ctx.fillStyle = '#0c0910'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, s + 2, s + 2);
      ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), s, s);
      if (!p.glow) { ctx.fillStyle = '#5a5866'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
      break;
    }
    case 'glowdot': if ((p.life * 37) % 1 > 0.15) { ctx.fillStyle = a < 0.5 ? '#ffb030' : '#c03a14'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); } break;
    default: break;
  }
}

// The ring's 160 points: the same angles as (k / 160) * 2 * PI, their cosines and sines worked out once.
const RING_COS = new Float64Array(160), RING_SIN = new Float64Array(160);
for (let k = 0; k < 160; k++) { const ang = (k / 160) * 2 * Math.PI; RING_COS[k] = Math.cos(ang); RING_SIN[k] = Math.sin(ang); }
function drawRing(ctx, r, view) {
  placeAt(view, r, 0);
  const cx = XY[0], cy = XY[1], a = r.age / r.life, R = (6 + a * 70) * (r.size ?? 1), dens = Math.round(16 * (1 - a));
  ctx.fillStyle = r.color != null ? hexOf(r.color) : a < 0.3 ? '#fff6e0' : '#ffb870';
  for (let k = 0; k < 160; k++) {
    if (BAYER[k & 15] >= dens) continue;
    ctx.fillRect(Math.round(cx + RING_COS[k] * R), Math.round(cy + RING_SIN[k] * R * 0.5), 2, 1);
  }
}

// A bolt's lines, in screen pixels, as (x, y) pairs one after another: the main line of a segment then each branch.
// Reused from frame to frame (grown when a bolt needs more).
let PTS = new Float64Array(64), LN = new Float64Array(512), LINE_AT = new Int32Array(8), LINE_N = new Int32Array(8);
// The points of path ([u, o] pairs) laid from P to Q, written into LN from index o2 (pairs): as along() in the old code,
// P + d * u + n * o * len, with the same sums in the same order.
function along(p0, p1, q0, q1, path, o2) {
  const dx = q0 - p0, dy = q1 - p1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  for (let i = 0; i < path.length; i++) { const u = path[i][0], o = path[i][1]; LN[2 * (o2 + i)] = p0 + dx * u + nx * o * len; LN[2 * (o2 + i) + 1] = p1 + dy * u + ny * o * len; }
}
function drawBolt(ctx, b, view, t) {
  if (b.rope) {
    let v = view(b.a.x, b.a.y, (b.a.z + 5) * Z_SCALE);
    const ax = v[0], ay = v[1];
    v = view(b.b.x, b.b.y, (b.b.z + 5) * Z_SCALE);
    const bx = v[0], by = v[1];
    pixelLine(ctx, ax, ay + 1, bx, by + 1, '#5a4a30'); pixelLine(ctx, ax, ay, bx, by, '#d8c49a');
    return;
  }
  if (Math.floor(t * 30) % 3 === 2) return; // flicker
  const np = b.points.length;
  if (np < 2) return;
  if (PTS.length < 2 * np) PTS = new Float64Array(4 * np);
  for (let i = 0; i < np; i++) { const q = b.points[i], v = view(q[0], q[1], q[2] * Z_SCALE); PTS[2 * i] = v[0]; PTS[2 * i + 1] = v[1]; }
  const nb = b.branches.length, mainN = b.path.length;
  let need = mainN;
  for (let k = 0; k < nb; k++) need += b.branches[k].path.length;
  if (LN.length < 2 * need) LN = new Float64Array(4 * need);
  if (nb + 1 > LINE_AT.length) { LINE_AT = new Int32Array(2 * (nb + 1)); LINE_N = new Int32Array(2 * (nb + 1)); }
  for (let s = 0; s < np - 1; s++) {
    const A0 = PTS[2 * s], A1 = PTS[2 * s + 1], B0 = PTS[2 * s + 2], B1 = PTS[2 * s + 3];
    along(A0, A1, B0, B1, b.path, 0);
    LINE_AT[0] = 0; LINE_N[0] = mainN;
    let o2 = mainN;
    for (let k = 0; k < nb; k++) {
      const br = b.branches[k], m = Math.floor(br.at * (mainN - 1)), s0 = LN[2 * m], s1 = LN[2 * m + 1];
      const ang = Math.atan2(B1 - A1, B0 - A0) + br.dir, len = Math.hypot(B0 - A0, B1 - A1) * 0.35;
      along(s0, s1, s0 + Math.cos(ang) * len, s1 + Math.sin(ang) * len, br.path, o2);
      LINE_AT[k + 1] = o2; LINE_N[k + 1] = br.path.length; o2 += br.path.length;
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let li = 0; li <= nb; li++) for (let i = 0; i < LINE_N[li]; i += 2) { const j = 2 * (LINE_AT[li] + i); D[0] = LN[j]; D[1] = LN[j + 1]; D[2] = 4; discD(ctx, 4, 0x2840c0); }
    ctx.restore();
    for (let li = 0; li <= nb; li++) {
      const at = LINE_AT[li], n = LINE_N[li];
      for (let i = 0; i < n - 1; i++) {
        const j = 2 * (at + i);
        L[0] = LN[j] + 1; L[1] = LN[j + 1]; L[2] = LN[j + 2] + 1; L[3] = LN[j + 3]; lineL(ctx, '#5a88ff');
        L[0] = LN[j]; L[1] = LN[j + 1]; L[2] = LN[j + 2]; L[3] = LN[j + 3]; lineL(ctx, li ? '#b8d4ff' : '#ffffff');
      }
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    D[0] = B0; D[1] = B1; D[2] = 7; discD(ctx, 8, 0x3a5aff, 0xa8c8ff);
    ctx.restore();
  }
}

// The glows' colours ('#rrggbb') as numbers, worked out once each.
const GLOW = new Map();
function glowColour(s) {
  let c = GLOW.get(s);
  if (c === undefined) { if (GLOW.size > 1024) GLOW.clear(); c = parseInt(s.slice(1), 16); GLOW.set(s, c); }
  return c;
}

// The flying kinds, drawn kind by kind in this order (each in list order): smoke, shimmer, fire, flame, debris, spark,
// ember. One walk sorts them into these lists, kept from frame to frame with a count each (never emptied by length,
// which would give their storage back and grow it again every frame); emptied of particles after the draw.
const AIR = [[], [], [], [], [], [], []], AIR_N = new Int32Array(7);
function airIndex(kind) {
  switch (kind) {
    case 'smoke': return 0; case 'shimmer': return 1; case 'fire': return 2; case 'flame': return 3;
    case 'debris': return 4; case 'spark': return 5; case 'ember': return 6; default: return -1;
  }
}

// layer 'ground': glows, rings and things lying on the ground (drawn before vehicles);
// layer 'air': everything that flies (drawn after vehicles), plus lightning and ropes.
export function drawFx(ctx, fx, view, layer, t) {
  if (layer === 'ground') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < fx.glows.length; i++) { const g = fx.glows[i]; placeAt(view, g, 0); D[0] = XY[0]; D[1] = XY[1]; D[2] = g.r; discD(ctx, Math.round(16 * g.a), glowColour(g.color)); }
    ctx.restore();
    for (let i = 0; i < fx.rings.length; i++) drawRing(ctx, fx.rings[i], view);
    for (let i = 0; i < fx.parts.length; i++) { const p = fx.parts[i], k = p.kind; if (k === 'glowdot' || k === 'bubble' || k === 'drop') drawPart(ctx, p, view); }
    return;
  }
  const parts = fx.parts;
  AIR_N.fill(0);
  for (let i = 0; i < parts.length; i++) {
    const k = airIndex(parts[i].kind);
    if (k < 0) continue;
    const list = AIR[k], n = AIR_N[k]++;
    if (n < list.length) list[n] = parts[i]; else list.push(parts[i]);
  }
  for (let k = 0; k < AIR.length; k++) {
    const list = AIR[k], n = AIR_N[k];
    for (let i = 0; i < n; i++) drawPart(ctx, list[i], view);
    list.fill(null, 0, n); // the particles go back to the pool; the lists keep no hold on them
  }
  for (let i = 0; i < fx.bolts.length; i++) drawBolt(ctx, fx.bolts[i], view, t);
}
