import { hash } from '../../core/iso.js';
import { NOISE, NOISE2, sample } from './noise.js';
import { shade, mix, abgr, rgbOf } from '../voxel/color.js';

// Pre-renders a track into an HD per-pixel layer (pure: no DOM). Every pixel gets a base colour and a
// kind; lava pixels are coloured per frame by composite.js, and "hot" pixels (rock lit by lava, glowing
// fissures, cliff faces) flicker between their base and hot colours.
//   layer pixel of a grid point = origin + (gx - gy) * 28, (gx + gy) * 14 - gz * 1.75
// The world keeps its layers packed (audit G7: most of the layer is the lava sea, and only about 6% is hot rock):
//   { W, H, origin, spanL, spanR, spanAt, spanBase, spanKind, hotRow, hotBlock, hotColor, heat, props, toLayer }
//   spans     row y stores only its pixels from spanL[y] to spanR[y] - 1 (from its first to its last pixel that is not
//             plain lava); everything outside is lava with no colour, computed by the composite like the sea
//   spanBase  the base colour (ABGR) of each stored pixel: pixel (x, y) is spanBase[spanAt[y] + x]
//   spanKind  its kind, two bits a pixel at the same index (four to a byte, lowest bits first)
//   hot rock  hotColor (ABGR) and heat, one per hot-rock pixel, row by row, left to right: row y's are at hotRow[y] to
//             hotRow[y + 1] - 1; hotBlock[y * ceil(W / 64) + b] counts row y's hot-rock pixels left of x = 64 b
// Read and write them through kindAt, baseAt, setBase, hotIndex, readRow, writeRow and setHot (below);
// unpackLayers gives the plain per-pixel layers (base, hot, kind, heat) back, for tests and tools.
export const KIND = { BG: 0, SOLID: 1, LAVA: 2, HOT: 3 };
const HX = 28, HY = 14, ZS = 1.75;
const ROCK = [0x16121a, 0x201a24, 0x2a2330, 0x352c3b, 0x433847, 0x544756];
const WALL_RGB = [0x6c6274, 0x564e60, 0x4a4252, 0x3a3442, 0x2c2832, 0xf0bd2a, 0x1e1b24];
export const WALL = WALL_RGB.map(abgr); // raised-road side walls: concrete, seams, hazard lip

// Terrain rules shared by the baker and the tests: where lava may go, and where the props stand.
export function makeTerrain(track) {
  const hw = track.halfWidth, def = track.def, N = track.size;
  const props = [];
  for (let x = 1; x < N - 1; x++) for (let y = 1; y < N - 1; y++) {
    if (hash(x, y, def.seed + 31) > 0.024) continue;
    const px = x + 0.5, py = y + 0.5;
    if (track.project(px, py).dist < hw + 2.5) continue;
    if (props.some(p => Math.hypot(p.x - px, p.y - py) < 4)) continue;
    props.push({ type: hash(x, y, def.seed + 32) < 0.6 ? 'stack' : 'beacon', x: px, y: py });
  }
  // props by map cell, so lavaAt looks at the few props near a point instead of all of them
  const cells = Array.from({ length: N * N }, () => []);
  for (const q of props) cells[Math.floor(q.x) * N + Math.floor(q.y)].push(q);
  const nearProp = (gx, gy) => { // any prop within 1.3; the 2-cell window holds every such prop
    const x0 = Math.max(0, Math.floor(gx) - 2), x1 = Math.min(N - 1, Math.floor(gx) + 2);
    const y0 = Math.max(0, Math.floor(gy) - 2), y1 = Math.min(N - 1, Math.floor(gy) + 2);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      for (const q of cells[x * N + y]) if (Math.hypot(gx - q.x, gy - q.y) < 1.3) return true;
    }
    return false;
  };
  const rects = def.lava ?? [];
  const inRect = (gx, gy) => {
    for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (gx >= r[0] && gx < r[2] && gy >= r[1] && gy < r[3]) return true; }
    return false;
  };
  function lavaAt(gx, gy, p = track.project(gx, gy)) {
    if (p.dist < hw + 1.5) return false;
    if (nearProp(gx, gy)) return false;
    if (inRect(gx, gy)) return true;
    const n = sample(NOISE, gx * 7, gy * 7);
    return n > 0.565 || Math.abs(n - 0.43) < 0.022; // lakes (about 30% of the open ground) and thin rivers
  }
  return { props, lavaAt };
}

export function bakeWorld(track) {
  const N = track.size, hw = track.halfWidth, L = track.length, terrain = makeTerrain(track);
  const padX = 64, padTop = 120, padBot = 40;
  const W = N * 2 * HX + 2 * padX, H = N * 2 * HY + padTop + padBot;
  const origin = { x: N * HX + padX, y: padTop };
  const base = new Uint32Array(W * H), hot = new Uint32Array(W * H), kind = new Uint8Array(W * H), heat = new Uint8Array(W * H);
  const put = (x, y, c, k, hc = 0, ht = 0) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    base[i] = abgr(c); kind[i] = k; hot[i] = hc ? abgr(hc) : 0; heat[i] = ht;
  };

  // paints layer pixel (px, py) with the ground at grid point (gx, gy) on a surface of height h
  function ground(gx, gy, px, py, h, pitTile) {
    const p = track.project(gx, gy), d = p.dist, r = hash(px, py, 1);
    if (d <= hw) {
      if (pitTile && track.inPit(p.seg, p.t)) return put(px, py, 0, KIND.LAVA);
      const sOff = p.s < L / 2 ? p.s : p.s - L;
      if (Math.abs(sOff) < 0.5) { // start/finish checkers
        const g = track.segs[p.seg], side = (gx - p.px) * -g.uy + (gy - p.py) * g.ux;
        return put(px, py, (Math.floor((side + hw) / 0.5) + Math.floor((sOff + 0.5) / 0.5)) & 1 ? 0xe8e4e0 : 0x18161c, KIND.SOLID);
      }
      if (d > hw - 0.32) { // curbs
        let c = Math.floor(p.s / 0.75) & 1 ? 0xd8d2cc : 0xc22a20;
        if (d > hw - 0.07) c = shade(c, 0.62); else if (d < hw - 0.27) c = shade(c, 1.12);
        return put(px, py, c, KIND.SOLID);
      }
      let c = mix(0x29262f, 0x3d3945, sample(NOISE2, gx * 26, gy * 26));
      if (r < 0.045) c = 0x56505f; else if (r > 0.975) c = 0x1b1921;
      if (Math.abs(d - 1.15) < 0.34 || Math.abs(d - hw * 0.45) < 0.3) c = shade(c, 0.87); // worn racing grooves
      if (sample(NOISE, gx * 11 + 40, gy * 11) > 0.69) c = shade(c, 0.76);                 // oil stains
      if (d < 0.07 && (Math.floor(p.s / 1.1) & 1) && r > 0.18) c = 0xd2b856;                // centre dashes
      return put(px, py, c, KIND.SOLID);
    }
    if (d < hw + 0.13) return put(px, py, r < 0.5 ? 0xa9afbd : 0x9399a8, KIND.SOLID);                  // guard rail top
    if (d < hw + 0.3) return put(px, py, Math.floor(p.s * 1.4) % 3 === 0 ? 0x2a2c34 : 0x4c505c, KIND.SOLID); // rail face + posts
    if (d < hw + 0.85) return put(px, py, r < 0.3 ? 0x3e3438 : r < 0.85 ? 0x2c2428 : 0x564a50, KIND.SOLID);   // gravel
    if (h === 0 && terrain.lavaAt(gx, gy, p)) return put(px, py, 0, KIND.LAVA);
    const n = sample(NOISE, gx * 16 + 9, gy * 16);
    const c = ROCK[Math.max(0, Math.min(5, Math.floor(n * 6 + (r - 0.5) * 0.9)))];
    if (Math.abs(sample(NOISE2, gx * 9, gy * 9) - 0.5) < 0.011) return put(px, py, 0x120e14, KIND.HOT, 0xff6a1a, 210); // glowing fissure
    return put(px, py, c, KIND.SOLID);
  }

  const heightOf = (tx, ty) => { const t = track.tiles[tx]?.[ty]; return t && t.type === 'road' ? t.h : 0; };
  function drawTile(tx, ty) {
    const t = track.tiles[tx][ty];
    const raised = t.type === 'road' && t.h > 0, h = raised ? t.h : 0;
    const cx = origin.x + (tx - ty) * HX, top = Math.round(origin.y + (tx + ty) * HY - h * ZS);
    if (raised) { // concrete side walls down to whatever is in front, with seams and a hazard-striped lip
      // the left face looks toward +y, the right face toward +x; small steps on ramps get no stripe
      const drop = [Math.round(Math.max(0, h - heightOf(tx, ty + 1)) * ZS), Math.round(Math.max(0, h - heightOf(tx + 1, ty)) * ZS)];
      for (let i = 0; i < 2 * HX; i++) {
        const left = i < HX, y0 = left ? top + HY + (i >> 1) : top + 2 * HY - ((i - HX) >> 1), wallH = drop[left ? 0 : 1];
        for (let k = 0; k < wallH; k++) {
          let c = left ? WALL_RGB[0] : WALL_RGB[1];
          if (k < 3 && wallH > 8) c = ((i + k) >> 1) & 1 ? WALL_RGB[5] : WALL_RGB[6];
          else if (k % 9 === 0 || i % 14 === 0) c = left ? WALL_RGB[2] : WALL_RGB[3];
          else if (hash(cx + i, k, 7) < 0.04) c = WALL_RGB[4];
          put(cx - HX + i, y0 + k, c, KIND.SOLID);
        }
      }
    }
    for (let r = 0; r < 2 * HY; r++) {
      const half = r < HY ? (r + 1) * 2 : (2 * HY - r) * 2, py = top + r;
      for (let px = cx - half; px < cx + half; px++) {
        const a = (px - origin.x) / HX, b = (py - origin.y + h * ZS) / HY;
        ground((a + b) / 2, (b - a) / 2, px, py, h, t.type === 'pit');
      }
    }
  }
  for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) { const y = s - x; if (y >= 0 && y < N) drawTile(x, y); }

  // the map is an island in a sea of lava: everything outside it is lava too. (Nothing painted it, so it is still BG
  // here: this pass reads BG as lava, and packLayers stores it as lava. BG is 0 and LAVA 2, so v | 2 is 2 for both.)
  if (KIND.BG !== 0 || KIND.LAVA !== 2 || KIND.SOLID !== 1 || KIND.HOT !== 3) throw new Error('bakeWorld expects KIND BG 0, SOLID 1, LAVA 2, HOT 3');

  // lava sits below the rock: cliffs drop into it, and rock right next to it glows. Decided from a
  // snapshot of the kinds, so converting one row never makes the next row look like it is under rock.
  const was = kind.slice();
  // (a lava pixel's cliff is the rock nearest above it, within 8 rows with only lava between: every kind is lava-like
  // or rock, so that is the column's last rock row, kept per column as the rows go down)
  const rockAt = new Int32Array(W).fill(-1e9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if ((was[i] | 2) === 2) { // lava (or the sea, still BG)
      const k = y - rockAt[x];
      if (k > 8) continue;
      let c = mix(0x3e3140, 0x140d14, (k - 1) / 7);
      if (hash(x, 0, 5) < 0.3) c = shade(c, 0.78);
      if (k === 1) c = 0x5a4a5c;
      base[i] = abgr(c); kind[i] = KIND.HOT; hot[i] = abgr(mix(c, 0xff5a1a, 0.25 + k * 0.07)); heat[i] = Math.min(255, k * 36);
    } else {
      rockAt[x] = y; // solid or hot rock
      if (was[i] !== KIND.SOLID) continue;
      for (let j = 1; j <= 3; j++) {
        if ((x + j < W && (was[i + j] | 2) === 2) || (x - j >= 0 && (was[i - j] | 2) === 2) || (y + j < H && (was[i + j * W] | 2) === 2)) {
          kind[i] = KIND.HOT; heat[i] = 60 * (4 - j); hot[i] = abgr(mix(rgbOf(base[i]), 0xff7a2a, 0.32));
          break;
        }
      }
    }
  }

  return withToLayer({ W, H, origin, ...packLayers(base, hot, kind, heat, W, H), props: terrain.props });
}

// ---- the packed layers (see the top of this file) -----------------------------------------------------------------
const LAVA_K = KIND.LAVA, HOT_K = KIND.HOT;
const blocks = W => (W + 63) >> 6; // hotBlock entries a row: one per 64 pixels

// The per-pixel layers as the bake paints them, packed; BG (never painted: the sea) is stored as lava. Exact:
// unpackLayers gives every byte back (with lava for BG), provided nothing off hot rock has a hot colour or a heat (the
// bake never gives one; tests/world.test.js and tools/composite-proof.mjs check the unpacked layers against the bake's).
export function packLayers(base, hot, kind, heat, W, H) {
  if (W > 65535) throw new Error('packLayers: hotBlock counts a row in 16 bits');
  const spanL = new Int32Array(H), spanR = new Int32Array(H), spanAt = new Int32Array(H), hotRow = new Uint32Array(H + 1);
  const NB = blocks(W), hotBlock = new Uint16Array(H * NB);
  // the spans: from each row's first to its last pixel that is not plain lava (lava with no colour)
  let n = 0;
  for (let y = 0, r = 0; y < H; y++, r += W) {
    let L = 0, R = W;
    while (L < W && (kind[r + L] | 2) === 2 && base[r + L] === 0 && hot[r + L] === 0) L++;
    if (L === W) L = R = 0;
    else while ((kind[r + R - 1] | 2) === 2 && base[r + R - 1] === 0 && hot[r + R - 1] === 0) R--;
    spanL[y] = L; spanR[y] = R; spanAt[y] = n - L; n += R - L;
  }
  // one walk over the spans: colours, kinds, and hot rock (into room for every span pixel, cut to size after)
  const spanBase = new Uint32Array(n), spanKind = new Uint8Array(((n + 15) >> 4) << 2); // whole 32-bit words
  const hotAll = new Uint32Array(n), heatAll = new Uint8Array(n);
  let h = 0;
  for (let y = 0, r = 0; y < H; y++, r += W) {
    const L = spanL[y], R = spanR[y], at = spanAt[y], hb = y * NB, h0 = h;
    hotRow[y] = h;
    spanBase.set(base.subarray(r + L, r + R), at + L);
    for (let x = L; x < R; x++) {
      if ((x & 63) === 0) hotBlock[hb + (x >> 6)] = h - h0; // a block gets the row's count left of its first pixel
      const i = r + x, p = at + x, k = kind[i] || LAVA_K;
      spanKind[p >> 2] |= k << ((p & 3) << 1);
      if (k === HOT_K) { hotAll[h] = hot[i]; heatAll[h++] = heat[i]; }
    }
    for (let b = (R + 63) >> 6; b < NB; b++) hotBlock[hb + b] = h - h0; // (blocks left of the span keep 0)
  }
  hotRow[H] = h;
  return { spanL, spanR, spanAt, spanBase, spanKind, hotRow, hotBlock, hotColor: hotAll.slice(0, h), heat: heatAll.slice(0, h) };
}

// The plain per-pixel layers back (W x H each: base, hot, kind, heat), for the tests and tools that compare layers.
export function unpackLayers(world) {
  const { W, H, spanL, spanR, spanAt, spanBase, spanKind, hotColor, heat: packedHeat } = world, N = W * H;
  const base = new Uint32Array(N), hot = new Uint32Array(N), kind = new Uint8Array(N).fill(LAVA_K), heat = new Uint8Array(N);
  for (let y = 0, r = 0, h = 0; y < H; y++, r += W) {
    const L = spanL[y], R = spanR[y], at = spanAt[y];
    base.set(spanBase.subarray(at + L, at + R), r + L);
    for (let x = L; x < R; x++) {
      const p = at + x, k = (spanKind[p >> 2] >> ((p & 3) << 1)) & 3;
      kind[r + x] = k;
      if (k === HOT_K) { hot[r + x] = hotColor[h]; heat[r + x] = packedHeat[h++]; }
    }
  }
  return { base, hot, kind, heat };
}

// The kind of layer pixel (x, y) (y inside the layer; x anywhere: off the stored span is lava).
export function kindAt(world, x, y) {
  if (x < world.spanL[y] || x >= world.spanR[y]) return LAVA_K;
  const p = world.spanAt[y] + x;
  return (world.spanKind[p >> 2] >> ((p & 3) << 1)) & 3;
}
// Its base colour (ABGR; 0 off the stored span, as the bake leaves the sea), and a new one (ignored off the span:
// nothing there is ever shown but computed lava).
export function baseAt(world, x, y) {
  return x < world.spanL[y] || x >= world.spanR[y] ? 0 : world.spanBase[world.spanAt[y] + x];
}
// The base colour of a rock pixel (solid or hot rock: never 0, as every painted colour is opaque), or 0 for lava.
export function rockBase(world, x, y) {
  const L = world.spanL[y];
  if (x < L || x >= world.spanR[y]) return 0;
  const p = world.spanAt[y] + x;
  return (world.spanKind[p >> 2] >> ((p & 3) << 1)) & 1 ? world.spanBase[p] : 0; // SOLID 1 and HOT 3 are the odd kinds
}
export function setBase(world, x, y, v) {
  if (x >= world.spanL[y] && x < world.spanR[y]) world.spanBase[world.spanAt[y] + x] = v;
}
// Where row y's first hot-rock pixel at or right of x sits in hotColor and heat.
export function hotIndex(world, x, y) {
  const L = world.spanL[y], R = world.spanR[y];
  if (x <= L) return world.hotRow[y];
  if (x >= R) return world.hotRow[y + 1];
  let h = world.hotRow[y] + world.hotBlock[y * blocks(world.W) + (x >> 6)];
  const K = world.spanKind, at = world.spanAt[y], e = at + x; // count the hot rock from the block's start to x
  let p = at + Math.max(L, x & ~63);
  for (; p < e && (p & 3); p++) if (((K[p >> 2] >> ((p & 3) << 1)) & 3) === HOT_K) h++;
  for (; p + 4 <= e; p += 4) h += HOT4[K[p >> 2]]; // four at a time
  for (; p < e; p++) if (((K[p >> 2] >> ((p & 3) << 1)) & 3) === HOT_K) h++;
  return h;
}
// how many of a kinds byte's four pixels are hot rock
const HOT4 = Uint8Array.from({ length: 256 }, (_, b) => [0, 2, 4, 6].filter(s => ((b >> s) & 3) === HOT_K).length);
// A new hot colour for the hot-rock pixel at index h (from hotIndex or readRow).
export function setHot(world, h, v) { world.hotColor[h] = v; }

// Row y's pixels x0 to x0 + n - 1 (n <= 31) into base[o..] and hot[o..] (0 off hot rock); meta[m] gets the hotColor
// index of the first hot-rock pixel among them, and meta[m + 1] which of them are hot rock (bit k for pixel x0 + k).
export function readRow(world, x0, y, n, base, hot, o, meta, m) {
  const L = world.spanL[y], R = world.spanR[y], at = world.spanAt[y], K = world.spanKind, B = world.spanBase, C = world.hotColor;
  let h = hotIndex(world, x0, y), mask = 0;
  meta[m] = h;
  for (let k = 0; k < n; k++) {
    const x = x0 + k;
    if (x < L || x >= R) { base[o + k] = 0; hot[o + k] = 0; continue; }
    const p = at + x;
    base[o + k] = B[p];
    if (((K[p >> 2] >> ((p & 3) << 1)) & 3) === HOT_K) { hot[o + k] = C[h++]; mask |= 1 << k; } else hot[o + k] = 0;
  }
  meta[m + 1] = mask;
}
// And back: the base colours of row y's pixels x0 to x0 + n - 1 from base[o..], and the hot colours of those the
// mask (from readRow) marks hot rock from hot[o..], the first of them at hotColor index h.
export function writeRow(world, x0, y, n, base, hot, o, h, mask) {
  const L = world.spanL[y], R = world.spanR[y], at = world.spanAt[y], B = world.spanBase, C = world.hotColor;
  const a = Math.max(x0, L), e = Math.min(x0 + n, R);
  if (e > a) B.set(base.subarray(o + a - x0, o + e - x0), at + a);
  for (let k = 0; mask; k++, mask >>>= 1) if (mask & 1) C[h++] = hot[o + k];
}

// Gives a world (fresh, or cloned back from the bake worker, where functions can't travel) its grid-to-layer mapping.
export function withToLayer(world) {
  const { origin } = world;
  world.toLayer = (gx, gy, gz = 0) => [origin.x + (gx - gy) * HX, origin.y + (gx + gy) * HY - gz * ZS];
  return world;
}
