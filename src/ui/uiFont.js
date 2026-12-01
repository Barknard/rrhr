import { drawSmall, smallWidth, glyphFont, glyphSpriteTarget, drawGlyphSprites } from '../render/smallFont.js';
// The 3x5 pixel font from render/font.js plus the symbols the menus need (& + % " < > ( ) # = * $).
// TODO(integration): fold the extra glyphs into render/font.js and drop this copy.
const GLYPHS = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
  9: '111101111001110', '!': '010010010000010', '?': '110001010000010', "'": '010010000000000', '.': '000000000000010',
  ',': '000000000010100', '/': '001001010100100', '-': '000000111000000', ':': '000010000010000', ' ': '000000000000000',
  '&': '010101010101011', '+': '000010111010000', '%': '101001010100101', '"': '101101000000000', '<': '001010100010001',
  '>': '100010001010100', '(': '010100100100010', ')': '010001001001010', '#': '101111101111101', '=': '000111000111000',
  '*': '000101010101000', $: '011110010011110',
};
const FONT = glyphFont(GLYPHS, 3, 5, 4); // the same glyphs as sprites (smallFont.js drawGlyphSprites)
export const hasGlyph = ch => Object.hasOwn(GLYPHS, String(ch).toUpperCase());

export const textWidth = (str, scale = 1) => (scale === 1 ? smallWidth(str) : Math.max(0, String(str).length * 4 - 1) * scale);

export function drawText(ctx, str, x, y, color, shadow = '#000', scale = 1) {
  if (scale === 1) { drawSmall(ctx, str, x, y, color, shadow); return; }
  str = String(str).toUpperCase();
  x = Math.round(x); y = Math.round(y);
  const doc = glyphSpriteTarget(ctx, x, y);
  for (const [dx, col] of shadow ? [[scale, shadow], [0, color]] : [[0, color]]) {
    ctx.fillStyle = col;
    if (doc && drawGlyphSprites(ctx, doc, FONT, str, x + dx, y + dx, scale)) continue;
    for (let i = 0; i < str.length; i++) {
      const g = GLYPHS[str[i]] || GLYPHS[' '];
      for (let b = 0; b < 15; b++) if (g[b] === '1') ctx.fillRect(x + (i * 4 + (b % 3)) * scale + dx, y + ((b / 3) | 0) * scale + dx, scale, scale);
    }
  }
}

export const drawCentered = (ctx, str, cx, y, color, shadow, scale = 1) => drawText(ctx, str, cx - textWidth(str, scale) / 2, y, color, shadow, scale);
