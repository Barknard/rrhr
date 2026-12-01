// The 5x7 pixel font for everything drawn at scale 1: 5 px glyphs on a 6 px advance, 7 px tall (+1 for the shadow).
// One glyph set shared by the race HUD (render/font.js) and the menus (ui/uiFont.js). Bigger scales keep the 3x5 fonts.
const G = (...rows) => rows.join('');
const GLYPHS = {
  A: G('01110', '10001', '10001', '11111', '10001', '10001', '10001'),
  B: G('11110', '10001', '10001', '11110', '10001', '10001', '11110'),
  C: G('01110', '10001', '10000', '10000', '10000', '10001', '01110'),
  D: G('11110', '10001', '10001', '10001', '10001', '10001', '11110'),
  E: G('11111', '10000', '10000', '11110', '10000', '10000', '11111'),
  F: G('11111', '10000', '10000', '11110', '10000', '10000', '10000'),
  G: G('01110', '10001', '10000', '10111', '10001', '10001', '01111'),
  H: G('10001', '10001', '10001', '11111', '10001', '10001', '10001'),
  I: G('01110', '00100', '00100', '00100', '00100', '00100', '01110'),
  J: G('00111', '00010', '00010', '00010', '00010', '10010', '01100'),
  K: G('10001', '10010', '10100', '11000', '10100', '10010', '10001'),
  L: G('10000', '10000', '10000', '10000', '10000', '10000', '11111'),
  M: G('10001', '11011', '10101', '10101', '10001', '10001', '10001'),
  N: G('10001', '11001', '10101', '10011', '10001', '10001', '10001'),
  O: G('01110', '10001', '10001', '10001', '10001', '10001', '01110'),
  P: G('11110', '10001', '10001', '11110', '10000', '10000', '10000'),
  Q: G('01110', '10001', '10001', '10001', '10101', '10010', '01101'),
  R: G('11110', '10001', '10001', '11110', '10100', '10010', '10001'),
  S: G('01111', '10000', '10000', '01110', '00001', '00001', '11110'),
  T: G('11111', '00100', '00100', '00100', '00100', '00100', '00100'),
  U: G('10001', '10001', '10001', '10001', '10001', '10001', '01110'),
  V: G('10001', '10001', '10001', '10001', '10001', '01010', '00100'),
  W: G('10001', '10001', '10001', '10101', '10101', '11011', '10001'),
  X: G('10001', '10001', '01010', '00100', '01010', '10001', '10001'),
  Y: G('10001', '10001', '01010', '00100', '00100', '00100', '00100'),
  Z: G('11111', '00001', '00010', '00100', '01000', '10000', '11111'),
  0: G('01110', '10001', '10011', '10101', '11001', '10001', '01110'),
  1: G('00100', '01100', '00100', '00100', '00100', '00100', '01110'),
  2: G('01110', '10001', '00001', '00010', '00100', '01000', '11111'),
  3: G('11110', '00001', '00001', '01110', '00001', '00001', '11110'),
  4: G('00010', '00110', '01010', '10010', '11111', '00010', '00010'),
  5: G('11111', '10000', '11110', '00001', '00001', '10001', '01110'),
  6: G('00110', '01000', '10000', '11110', '10001', '10001', '01110'),
  7: G('11111', '00001', '00010', '00100', '01000', '01000', '01000'),
  8: G('01110', '10001', '10001', '01110', '10001', '10001', '01110'),
  9: G('01110', '10001', '10001', '01111', '00001', '00010', '01100'),
  '!': G('00100', '00100', '00100', '00100', '00100', '00000', '00100'),
  '?': G('01110', '10001', '00001', '00010', '00100', '00000', '00100'),
  "'": G('00100', '00100', '01000', '00000', '00000', '00000', '00000'),
  '.': G('00000', '00000', '00000', '00000', '00000', '01100', '01100'),
  ',': G('00000', '00000', '00000', '00000', '01100', '00100', '01000'),
  '/': G('00001', '00001', '00010', '00100', '01000', '10000', '10000'),
  '-': G('00000', '00000', '00000', '11111', '00000', '00000', '00000'),
  ':': G('00000', '01100', '01100', '00000', '01100', '01100', '00000'),
  ' ': G('00000', '00000', '00000', '00000', '00000', '00000', '00000'),
  '&': G('01100', '10010', '10100', '01000', '10101', '10010', '01101'),
  '(': G('00010', '00100', '01000', '01000', '01000', '00100', '00010'),
  ')': G('01000', '00100', '00010', '00010', '00010', '00100', '01000'),
  '+': G('00000', '00100', '00100', '11111', '00100', '00100', '00000'),
  '%': G('11001', '11010', '00010', '00100', '01000', '01011', '10011'),
  '"': G('01010', '01010', '00000', '00000', '00000', '00000', '00000'),
  '<': G('00010', '00100', '01000', '10000', '01000', '00100', '00010'),
  '>': G('01000', '00100', '00010', '00001', '00010', '00100', '01000'),
  '#': G('01010', '01010', '11111', '01010', '11111', '01010', '01010'),
  '=': G('00000', '00000', '11111', '00000', '11111', '00000', '00000'),
  '*': G('00000', '10101', '01110', '11111', '01110', '10101', '00000'),
};

export const SMALL_W = 5, SMALL_H = 7, SMALL_ADVANCE = 6;
export const hasSmallGlyph = ch => Object.hasOwn(GLYPHS, ch);
export const smallWidth = str => Math.max(0, String(str).length * SMALL_ADVANCE - 1);

export function drawSmall(ctx, str, x, y, color, shadow = '#000') {
  str = String(str).toUpperCase();
  x = Math.round(x); y = Math.round(y);
  const doc = glyphSpriteTarget(ctx, x, y);
  for (const [d, col] of shadow ? [[1, shadow], [0, color]] : [[0, color]]) {
    ctx.fillStyle = col;
    if (doc && drawGlyphSprites(ctx, doc, SMALL_FONT, str, x + d, y + d, 1)) continue;
    for (let i = 0; i < str.length; i++) {
      const g = GLYPHS[str[i]] || GLYPHS[' '];
      for (let b = 0; b < 35; b++) if (g[b] === '1') ctx.fillRect(x + i * SMALL_ADVANCE + (b % 5) + d, y + ((b / 5) | 0) + d, 1, 1);
    }
  }
}

// Glyph sprites: a pass of text in one opaque colour is one drawImage per glyph from a cached atlas (one small
// canvas per font and colour, each lit cell one pixel, filled once with fillRect), instead of one fillRect per lit
// pixel. A bigger scale draws the same atlas cell scaled up by a whole number with smoothing off (nearest
// neighbour), which is the same scale x scale blocks the rects would fill. Taken only where the result is the same
// pixels as the rects: a real canvas, whole-pixel position and translation, no scaling or rotation, globalAlpha 1,
// source-over, no filter, no canvas shadow, a whole-number scale, and a colour the canvas reads back as opaque
// '#rrggbb'. Anything else (an rgba colour, a fade, a zoom, a stub context in a test) keeps the per-pixel rects.
// font: { glyphs, cols, rows, adv } (adv in glyph cells); a glyph is a string of cols*rows '0'/'1' cells.
export const glyphFont = (glyphs, cols, rows, adv) => {
  const keys = Object.keys(glyphs).filter(k => glyphs[k].includes('1')); // blank glyphs draw nothing
  const index = Object.create(null);
  keys.forEach((k, j) => { index[k] = j; });
  return { glyphs, cols, rows, adv, keys, index, atlases: new Map() };
};
const SMALL_FONT = glyphFont(GLYPHS, 5, 7, SMALL_ADVANCE);

// The cache is bounded: one atlas per font and text colour (8 KB or less each), starting over past MAX_ATLASES in a
// font. A whole session (the race HUD, every menu, the store, the transmission) made 28 atlases, 159 KB, in all.
const MAX_ATLASES = 96;
const stats = { count: 0, bytes: 0 };
export const glyphAtlasStats = () => ({ ...stats });

// The document to make atlases in when ctx can take the sprite path at (x, y), else null.
export function glyphSpriteTarget(ctx, x, y) {
  const doc = ctx.canvas?.ownerDocument;
  if (!doc || typeof ctx.drawImage !== 'function' || typeof ctx.getTransform !== 'function') return null;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (ctx.globalAlpha !== 1 || ctx.globalCompositeOperation !== 'source-over' || (ctx.filter ?? 'none') !== 'none') return null;
  if ((ctx.shadowBlur ?? 0) !== 0 || (ctx.shadowOffsetX ?? 0) !== 0 || (ctx.shadowOffsetY ?? 0) !== 0) return null;
  const m = ctx.getTransform();
  if (m.a !== 1 || m.b !== 0 || m.c !== 0 || m.d !== 1 || !Number.isInteger(m.e) || !Number.isInteger(m.f)) return null;
  return doc;
}

function atlasFor(doc, font, col) {
  let atlas = font.atlases.get(col);
  if (atlas) return atlas;
  const { cols, rows, keys, glyphs } = font, n = cols * rows, bytes = keys.length * cols * rows * 4;
  if (font.atlases.size >= MAX_ATLASES) { stats.count -= font.atlases.size; stats.bytes -= font.atlases.size * bytes; font.atlases.clear(); }
  atlas = doc.createElement('canvas');
  atlas.width = keys.length * cols; atlas.height = rows;
  const g = atlas.getContext('2d');
  g.fillStyle = col;
  keys.forEach((k, j) => { for (let b = 0; b < n; b++) if (glyphs[k][b] === '1') g.fillRect(j * cols + (b % cols), (b / cols) | 0, 1, 1); });
  font.atlases.set(col, atlas); stats.count++; stats.bytes += bytes;
  return atlas;
}

// One pass of str in ctx's current fillStyle with its top-left at (x, y), as sprites. -> false (nothing drawn) when
// the colour is not opaque or the scale not a whole number, so the caller draws that pass pixel by pixel.
export function drawGlyphSprites(ctx, doc, font, str, x, y, scale) {
  const col = ctx.fillStyle;
  if (!Number.isInteger(scale) || scale < 1 || typeof col !== 'string' || col.length !== 7 || col[0] !== '#') return false;
  const atlas = atlasFor(doc, font, col);
  const { cols, rows } = font, w = cols * scale, h = rows * scale, step = font.adv * scale;
  const smooth = ctx.imageSmoothingEnabled;
  if (smooth) ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < str.length; i++) {
    const j = font.index[str[i]];
    if (j !== undefined) ctx.drawImage(atlas, j * cols, 0, cols, rows, x + i * step, y, w, h);
  }
  if (smooth) ctx.imageSmoothingEnabled = true;
  return true;
}
