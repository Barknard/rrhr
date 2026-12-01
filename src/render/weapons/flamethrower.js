import { add, sparks, smoke, zs, carZ, R } from '../fx/kit.js';
import { drawDisc } from '../fx/drawFx.js';
import { abgr } from '../voxel/color.js';
import { BALANCE } from '../../combat/balance.js';

// FLAMETHROWER's look: ONE stream of fire, a wide cone of it, not a row of balls. The sim pours a puff every 0.07 s;
// each frame the look links one shooter's live puffs, youngest to oldest (emit, below), and the youngest draws the
// whole stream along that chain from the nozzle. It is painted pixel by pixel into a small buffer (rasterStream):
// every pixel of the cone gets a heat, white-hot down the middle at the root, cooling across the width and out along
// it through yellow and orange to dark red, the colour bands dithered into each other. The edges lick (a wave that
// runs out along the stream with the fire), and toward the tip the body tears into ragged scraps that ride out with
// the flow. Under and around it a wide additive glow lights the road and the cars. Where the stream runs into a car
// (a puff that touched one) or is cut short by a wall, the rest of it splashes: it fans out wide and short instead of
// carrying on. The puffs keep the heading they left with, so when the car turns the stream bends like a hose. Old
// puffs shed embers and smoke. A burning car has flames licking up off its body and a red glow; the shooter's nozzle
// flares while it pours.
const LICK = [0xfff3a0, 0xffb21e, 0xff3d00, 0xffd84a];
const F = () => BALANCE.flamethrower;
// The heat ramp, hottest first: [from heat, colour]. Heat runs 1 (the root's core) to 0 (the tip's edge).
const HOT = [[0.84, 0xffffff], [0.72, 0xfff6c8], [0.6, 0xffe060], [0.49, 0xffb830], [0.4, 0xff9424], [0.32, 0xf06a1c],
  [0.24, 0xc8401a], [0.16, 0x8a2814], [0.09, 0x5e1c14], [0, 0x3a1612]];
const LUT = new Uint32Array(128); // heat (x 127) -> packed pixel
for (let i = 0; i < 128; i++) LUT[i] = abgr(HOT.find(([h]) => i / 127 >= h)[1]);
const BAYER = Uint8Array.of(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
const RND = new Float32Array(256);
for (let i = 0; i < 256; i++) { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; RND[i] = s - Math.floor(s); }
// (lifted by a multiple of 256 so the integer part is a plain truncation, the pattern unchanged)
const noise = x => { x += 1048576; const i = x | 0, f = x - i, a = RND[i & 255], b = RND[(i + 1) & 255]; return a + (b - a) * f * f * (3 - 2 * f); };

export const STREAM = {
  half: u => 5 + 18 * Math.sqrt(u),         // the body's half-width (px) by age along it: a cone
  heat: u => 1 - 0.95 * Math.pow(u, 1.4),   // the heat down its middle by age (1 at the nozzle, embers at the tip)
  edge: 0.66,                               // the heat at its edge, as a share of the middle's
  glow: 1.25,                               // the glow reaches this many half-widths out (plus a few px)
};
const MAX_S = 300; // samples along one stream, 1 px apart (it is about 60 px long; a corner at speed stretches it)
const SX = new Float64Array(MAX_S), SY = new Float64Array(MAX_S), SU = new Float64Array(MAX_S), SR = new Float64Array(MAX_S), SD = new Float64Array(MAX_S);
const NX = new Float64Array(MAX_S), NY = new Float64Array(MAX_S);
// The chain, rebuilt every step by emit (entities are listed oldest first): each puff's older and younger neighbour
// from the same shooter. Render-only: nothing is written onto the sim's entities.
const older = new WeakMap(), younger = new WeakMap(), lastOf = new WeakMap(), NOBODY = {};
export function linkPuff(e) {
  const key = e.owner ?? NOBODY, p = lastOf.get(key);
  if (p && p !== e && !p.dead && (p.age ?? 0) > (e.age ?? 0)) { older.set(e, p); younger.set(p, e); } else older.set(e, null);
  younger.set(e, null);
  lastOf.set(key, e);
}
const pouring = c => c && !c.wrecked && c.status?.flamethrower?.stream > 0;

// The stream from its youngest puff `e` back to the oldest, as samples (x, y, u, half-width, distance from the root).
// A puff that has touched a car marks where the stream runs into it; the stream splashes there (see splash).
function sampleStream(e, k) {
  const L = F().life, Z = k.Z_SCALE;
  let n = 0, d = 0, px, py, pu, hitAt = -1, oldest = 0;
  const push = (x, y, u) => { if (n < MAX_S) { SX[n] = x; SY[n] = y; SU[n] = u; SD[n] = d; n++; } };
  const c = e.owner;
  if (pouring(c) && (e.age ?? 0) < 0.15) { // still joined to the nozzle
    const h = c.heading, nz = F().nozzle;
    [px, py] = k.view(c.x + Math.cos(h) * nz, c.y + Math.sin(h) * nz, (c.z + 5) * Z); pu = 0;
    push(px, py, 0);
  }
  for (let p = e; p && !p.dead; p = older.get(p)) {
    const [x, y] = k.view(p.x, p.y, p.z * Z), u = Math.min(1, (p.age ?? 0) / L);
    oldest = u;
    if (px === undefined) { px = x; py = y; pu = u; push(x, y, u); } else {
      const len = Math.hypot(x - px, y - py);
      if (len > 90) break; // the chain is torn (a respawn): stop here
      const steps = Math.max(1, Math.ceil(len / 1.4));
      for (let s = 1; s <= steps; s++) { const f = s / steps; d += len / steps; push(px + (x - px) * f, py + (y - py) * f, pu + (u - pu) * f); }
      px = x; py = y; pu = u;
    }
    if (hitAt < 0 && p.hit) hitAt = n - 1;
  }
  if (n > 8) { // the tip runs on past the oldest puff (it is a flame's end, not the puff's centre)
    const dx = SX[n - 1] - SX[n - 8], dy = SY[n - 1] - SY[n - 8], l = Math.hypot(dx, dy) || 1, ex = SX[n - 1], ey = SY[n - 1], eu = SU[n - 1];
    for (let s = 1; s <= 7 && n < MAX_S; s++) { d += 1.4; SX[n] = ex + (dx / l) * 1.4 * s; SY[n] = ey + (dy / l) * 1.4 * s; SU[n] = Math.min(1, eu + s * 0.024); SD[n] = d; n++; }
  }
  // cut short: the oldest puff died young (a wall ate it) while the stream has poured long enough to reach full length
  const s = c?.status?.flamethrower, poured = s ? F().burst - s.stream : 0;
  const wall = n > 6 && oldest < 0.7 && poured > L + 0.1;
  return { n, at: hitAt >= 0 && hitAt < n - 2 ? hitAt : wall ? Math.max(1, n - 9) : -1 };
}

// Where the stream meets a car or a wall it stops a few px on and spreads out there, wide and climbing: a splash, not
// a ball carrying on through. Returns the stream's new length (in samples).
const SPLASH = 10; // px past the contact
function splash(n, at) {
  const d0 = SD[at], r0 = SR[at];
  let i = at + 1;
  for (; i < n && SD[i] - d0 <= SPLASH; i++) { const g = (SD[i] - d0) / SPLASH; SR[i] = r0 * (1 + 0.9 * g); SY[i] -= 3 * g; }
  return i;
}

// The buffer the stream's body is painted into (an ImageData's layout, so it goes to the canvas without a copy): a
// pixel is coloured the moment its heat rises, so there is no second pass over the box.
const BW = 256, BH = 192;
const HEAT = new Float32Array(BW * BH), PIX = new Uint32Array(BW * BH);
export const box = { x0: 0, y0: 0, w: 0, h: 0, pix: PIX, BW, BH };
// The glow it throws on the road and the cars: soft additive pools along it, each a cached sprite whose dither thins
// out to nothing at its rim (no edge to see), dim orange in the middle, dimmer out.
const GLOWS = new Map(), GLOW_SPOTS = []; // radius -> canvas; this frame's pools [x, y, r, strength 0..3]
function glowSprite(r, level) {
  const key = r * 4 + level;
  let c = GLOWS.get(key);
  if (c) return c;
  const s = 2 * r + 1, cols = [0x140802, 0x200c03, 0x301206, 0x401808].map(abgr);
  c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), id = g.createImageData(s, s), u = new Uint32Array(id.data.buffer);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.hypot(x - r, (y - r) * 1.25) / r; // a little flattened: it lies on the road
    if (d >= 1) continue;
    const f = 1 - d, b = BAYER[((y & 3) << 2) | (x & 3)];
    if (b >= 16 * Math.min(1, f * 1.6)) continue; // thins to nothing at the rim
    u[y * s + x] = cols[Math.min(3, Math.floor(f * 2.2 + level * 0.5))];
  }
  g.putImageData(id, 0, 0);
  GLOWS.set(key, c);
  return c;
}

// Paints the sampled stream into PIX (box says where it sits on the view) and lists its glow pools. Pure: no canvas.
export function rasterStream(n, at, t) {
  const flow = t * 170; // the licks and the tears run out along the stream at about its speed (px/s)
  for (let i = 0; i < n; i++) SR[i] = STREAM.half(SU[i]);
  if (at >= 0) n = splash(n, at);
  // the normals come off the smooth chain (a span of samples either side), before any wobble, so the slices across
  // the stream stay parallel and never fan out into streaks
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), dx = SX[b] - SX[a], dy = SY[b] - SY[a], l = Math.hypot(dx, dy);
    if (l > 0.01) { NX[i] = -dy / l; NY[i] = dx / l; } else { NX[i] = i ? NX[i - 1] : 0; NY[i] = i ? NY[i - 1] : 1; }
  }
  for (let i = 0; i < n; i++) { // the wobble: each sample pushed sideways and hot gas rising toward the tip
    const u = SU[i], off = Math.sin(SD[i] * 0.21 - t * 30) * (0.3 + 1.6 * u) + Math.sin(SD[i] * 0.09 - t * 19) * 1.4 * u;
    SX[i] += NX[i] * off; SY[i] += NY[i] * off - 3 * u * u;
  }
  const last = SD[n - 1];
  GLOW_SPOTS.length = 0; // two pools along it, sized to the stream there
  for (let p = 0; p < 2; p++) {
    const i = Math.floor(n * (0.2 + 0.36 * p)), end = Math.min(1, (last - SD[i]) / 16 + 0.3), r = Math.round((SR[i] * STREAM.glow + 4) * end);
    if (r >= 3) GLOW_SPOTS.push(SX[i], SY[i] + 2, r, Math.round(3 * (1 - SU[i]) * end));
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const g = SR[i] * 1.3 + 2; // the body's widest lick
    if (SX[i] - g < minX) minX = SX[i] - g; if (SX[i] + g > maxX) maxX = SX[i] + g;
    if (SY[i] - g < minY) minY = SY[i] - g; if (SY[i] + g > maxY) maxY = SY[i] + g;
  }
  // a box no bigger than the buffer, kept around the root if the stream is somehow bigger
  let x0 = Math.floor(minX), y0 = Math.floor(minY), w = Math.ceil(maxX) - x0 + 1, h = Math.ceil(maxY) - y0 + 1;
  if (w > BW) { x0 = Math.round(SX[0] - BW / 2); w = BW; }
  if (h > BH) { y0 = Math.round(SY[0] - BH / 2); h = BH; }
  box.x0 = x0; box.y0 = y0; box.w = w; box.h = h;
  HEAT.fill(0, 0, h * BW); PIX.fill(0, 0, h * BW);
  const edge = STREAM.edge, bx = x0 & 3, by = y0 & 3;
  for (let i = 0; i < n; i++) {
    const nx = NX[i], ny = NY[i], u = SU[i], R = SR[i], sx = SX[i] - x0, sy = SY[i] - y0, along = SD[i] - flow;
    // each edge licks on its own: waves running out with the flow; the upper edge throws taller tongues
    const q = along * 0.09, up = ny < 0 ? 1 : -1; // +t is the upper side when the normal points up the screen
    // the front closes over its last stretch (a billowing front, its edge still licking), never a flat cut; a splash
    // stays wide to its end
    const fr = (last - SD[i]) / (at >= 0 ? 4 : R * 0.9), cap = fr < 1 ? Math.sqrt(fr) * (0.75 + 0.5 * noise(along * 0.4 + 23.9)) : 1;
    const rUp = cap * R * (0.7 + (0.35 + 0.45 * Math.min(1, u * 2)) * noise(q + 11.3 + t * 3) + 0.15 * noise(along * 0.3 + 17.1));
    const rDn = cap * R * (0.76 + 0.3 * noise(q * 1.3 + 47.9 - t * 2) + 0.12 * noise(along * 0.27 + 61.7));
    const tear = u > 0.55 ? (u - 0.55) * 1.8 : 0, hu = STREAM.heat(u);
    const lo = up > 0 ? -rDn : -rUp, hi = up > 0 ? rUp : rDn, xs = along * 0.09 + 50, xt = along * 0.06 + 3.1;
    let js = -1e9, sa = 0, sb = 0, jt = -1e9, ta = 0, tb = 0; // the streak and tear noise rows, fetched as tt crosses them
    // each pixel also covers its neighbour toward the next slice (along the stream's main screen axis), so the slices,
    // 1 px apart, leave no pinholes between them
    const tx = ny, ty = -nx, ox = Math.abs(tx) >= Math.abs(ty) ? (tx < 0 ? -1 : 1) : 0, oy = ox ? 0 : ty < 0 ? -1 : 1, ok = ox + oy * BW;
    for (let tt = lo; tt < hi; tt += 1) {
      const x = (sx + nx * tt) | 0, y = (sy + ny * tt) | 0;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const ad = tt < 0 ? tt / lo : tt / hi; // 0 down the middle, 1 at the edge
      if (tear) { // toward the tip it tears into ragged tongues, long along the flow and riding out with it, the edges first
        const v = tt * 0.2 + 7, j = Math.floor(v);
        if (j !== jt) { jt = j; ta = noise(xt + j * 31.7); tb = noise(xt + (j + 1) * 31.7); }
        if (ta + (tb - ta) * (v - j) < tear * (1 + 0.2 * ad)) continue;
      }
      // inside, brighter and darker streaks run out with the flow: the heat is never one flat band
      const v = tt * 0.25 + 3, j = Math.floor(v);
      if (j !== js) { js = j; sa = noise(xs + j * 31.7); sb = noise(xs + (j + 1) * 31.7); }
      const k = y * BW + x, heat = hu * (0.8 + 0.4 * (sa + (sb - sa) * (v - j))) * (edge + (1 - edge) * (1 - ad));
      if (heat > HEAT[k]) { // the colour bands dithered into each other (the dither fixed to the screen, not the box)
        HEAT[k] = heat;
        const qd = (heat * 127 + (BAYER[(((y + by) & 3) << 2) | ((x + bx) & 3)] - 7.5) * 0.635) | 0;
        PIX[k] = LUT[qd > 127 ? 127 : qd < 0 ? 0 : qd];
      }
      const x2 = x + ox, y2 = y + oy, k2 = k + ok;
      if (x2 >= 0 && y2 >= 0 && x2 < w && y2 < h && heat > HEAT[k2]) {
        HEAT[k2] = heat;
        const qd = (heat * 127 + (BAYER[(((y2 + by) & 3) << 2) | ((x2 + bx) & 3)] - 7.5) * 0.635) | 0;
        PIX[k2] = LUT[qd > 127 ? 127 : qd < 0 ? 0 : qd];
      }
    }
  }
  return box;
}

let canvas = null, cctx = null, image = null;
function blit(ctx) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; // the glow first, under the body
  for (let i = 0; i < GLOW_SPOTS.length; i += 4) {
    const r = GLOW_SPOTS[i + 2], c = glowSprite(r, GLOW_SPOTS[i + 3]);
    ctx.drawImage(c, Math.round(GLOW_SPOTS[i] - r), Math.round(GLOW_SPOTS[i + 1] - r));
  }
  ctx.restore();
  if (!canvas) {
    canvas = document.createElement('canvas'); canvas.width = BW; canvas.height = BH;
    cctx = canvas.getContext('2d');
    image = typeof ImageData === 'function' ? new ImageData(new Uint8ClampedArray(PIX.buffer), BW, BH) : cctx.createImageData(BW, BH);
  }
  const { x0, y0, w, h } = box;
  if (w <= 0 || h <= 0) return;
  cctx.putImageData(image, 0, 0, 0, 0, w, h);
  ctx.drawImage(canvas, 0, 0, w, h, x0, y0, w, h);
}

export default {
  key: 'flamethrower', short: 'FLAMER', info: 'A SECOND OF FIRE AHEAD: CARS IN IT BURN',
  banner: 'BONUS: FLAMETHROWER x2 - GET CLOSE!',
  icon: { pal: { a: '#fff3a0', b: '#ffb21e', c: '#ff3d00', d: '#6a7080', e: '#3a3a44' }, rows: [
    '......c..', '....ccbc.', '...cbbabc', 'dddbaaab.', 'eddaaaabc', 'dddbaaab.', '...cbbabc', '....ccbc.', '......c..'] },
  // no flamethrower files yet: the napalm nozzle's spray-and-whoosh for the shot, its sizzle when a car catches
  sounds: { fire: 'napalm_drop', hit: null, events: { flameIgnite: 'napalm_burn' } },
  fx: {
    flameOn(fx, e, rng) { // the stream itself is the gout; a spit of sparks off the nozzle and a kick
      const c = e.car, h = c.heading, x = c.x + Math.cos(h) * 0.7, y = c.y + Math.sin(h) * 0.7, z = carZ(c) + 9;
      sparks(fx, x, y, z - 4, 6, rng, { speed: 3, up: 25 });
      fx.shake = Math.max(fx.shake, 1);
    },
    flameIgnite(fx, e, rng) { // the car catches: small flames all over it, climbing (not one fireball)
      const t = e.target, z = carZ(t);
      for (let k = 0; k < 8; k++) {
        const l = R(rng, 0.3, 0.5);
        add(fx, { kind: 'fire', x: t.x + R(rng, -0.45, 0.45), y: t.y + R(rng, -0.45, 0.45), z: z + R(rng, 4, 12), floor: z, vx: R(rng, -0.6, 0.6), vy: R(rng, -0.6, 0.6), vz: R(rng, 20, 40), life: l, max: l, r0: R(rng, 1.5, 2.5), r1: R(rng, 3, 4.5) });
      }
      sparks(fx, t.x, t.y, z, 10, rng, { speed: 3, up: 40 });
    },
  },
  draw: {
    // only the youngest puff of a chain draws (the whole stream); the rest are already in it
    flame(ctx, e, k) {
      const y = younger.get(e);
      if (y && !y.dead) return;
      const { n, at } = sampleStream(e, k);
      if (!n) return;
      rasterStream(n, at, k.t);
      blit(ctx);
    },
  },
  emit: {
    flame(fx, e, dt, rng) {
      linkPuff(e);
      const u = (e.age ?? 0) / F().life, z = zs(e.z);
      if (u > 0.4 && rng() < 0.35) { const l = R(rng, 0.6, 1.2); add(fx, { kind: 'ember', x: e.x, y: e.y, z, vx: R(rng, -0.5, 0.5), vy: R(rng, -0.5, 0.5), vz: R(rng, 15, 35), life: l, sway: R(rng, 0, 6) }); }
      if (u > 0.8 && rng() < 0.2) smoke(fx, e.x, e.y, z, 1, rng, { r0: 2, r1: 7, life: 0.9, color: 0x2e2628, lit: 0x5a4448, spread: 0.1, rise: 16 }); // off the tip, rising clear of the stream
    },
  },
  car(ctx, car, k) {
    const s = car.status?.flamethrower;
    if (!s || car.wrecked) return;
    const t = k.t;
    if (s.stream > 0) { // the nozzle flares while it pours
      const h = car.heading, [nx, ny] = k.view(car.x + Math.cos(h) * 0.55, car.y + Math.sin(h) * 0.55, (car.z + 5) * k.Z_SCALE);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, nx, ny, 7, 8, 0xc05010); ctx.restore();
      drawDisc(ctx, nx, ny, 2.5 + Math.sin(t * 40), 16, 0xfff4b0, 0xffffff);
    }
    if (s.burn > 0) { // on fire: flames lick up off the body, flickering
      const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), fade = Math.min(1, s.burn / 0.5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawDisc(ctx, x, y - 12, 24, Math.round(7 * fade), 0x902808); ctx.restore();
      for (let i = 0; i < 11; i++) {
        const ph = (t * 2.6 + i * 0.29) % 1, ox = Math.sin(i * 2.3 + t * 3) * 15, rise = ph * 26;
        const r = (5 - ph * 3.5) * (0.6 + 0.4 * fade);
        drawDisc(ctx, x + ox, y - 6 - rise, r, 16, LICK[(i + Math.floor(ph * 3)) % 4], ph < 0.3 ? 0xffffff : undefined);
      }
      const [sx, sy] = k.view(car.x, car.y, (car.z + 14) * k.Z_SCALE); // a wisp of black smoke off the top
      drawDisc(ctx, sx + Math.sin(t * 2) * 3, sy - ((t * 20) % 10), 5, 6, 0x2a2228);
    }
  },
  banners: { flameIgnite: (e, player) => (e.target === player ? "YOU'RE ON FIRE!" : null) },
};
