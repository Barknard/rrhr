import { KIND } from './kinds.js';

// A baked world's layers, packed (audit G7: most of the layer is the sea, and only about 6% is hot rock), and the small
// functions everything reads and writes them through. Every world theme shares them (bakeWorld.js, packs/<key>/theme/).
//   spans     row y stores only its pixels from spanL[y] to spanR[y] - 1 (from its first to its last pixel that is not
//             plain lava); everything outside is lava with no colour, computed by the composite like the sea
//   spanBase  the base colour (ABGR) of each stored pixel: pixel (x, y) is spanBase[spanAt[y] + x]
//   spanKind  its kind, two bits a pixel at the same index (four to a byte, lowest bits first). Kind 0 (BG, stored as
//             lava) is free once packed: a theme's own pixel (kinds.js OWN_KIND) is stored as 0
//   hot rock  hotColor (ABGR) and heat, one per hot-rock pixel, row by row, left to right: row y's are at hotRow[y] to
//             hotRow[y + 1] - 1; hotBlock[y * ceil(W / 64) + b] counts row y's hot-rock pixels left of x = 64 b
const LAVA_K = KIND.LAVA, HOT_K = KIND.HOT;
const blocks = W => (W + 63) >> 6; // hotBlock entries a row: one per 64 pixels
// the kind each painted kind is stored as: BG (never painted: the sea) as lava, a theme's own pixel (OWN_KIND 4) as 0
const PACK_K = Uint8Array.of(LAVA_K, KIND.SOLID, LAVA_K, HOT_K, 0);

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
      const i = r + x, p = at + x, k = PACK_K[kind[i]];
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

