// 9x9 pixel icons for the weapons, nitro and the bomb, shared by the combo screen and the race HUD so
// what you pick is what you see in the race. Each row is 9 characters: '.' empty, letters index the palette.
import { LOOKS, LOOK_LIST } from '../render/weapons/index.js';

// Each weapon's icon is in its look (src/render/weapons/<key>.js); these are the rest.
const ICONS = {
  nitro: { pal: { a: '#ffffff', b: '#29e3ff', c: '#1f6fb0', d: '#ffb21e' }, rows: [
    '...aaa...', '..bbbbb..', '..bacbb..', '..bacbb..', '..bacbb..', '..bbbbb..', '..ccccc..', '...ddd...', '....d....'] },
  bomb: { pal: { a: '#ffe14a', b: '#111111', c: '#3a3a44', d: '#ff3b5c' }, rows: [
    '......a.d', '.....b...', '...bbbb..', '..bbbbbb.', '.bbcbbbbb', '.bcbbbbbb', '.bbbbbbbb', '..bbbbbb.', '...bbbb..'] },
};

export const ICON_SIZE = 9;

export function drawIcon(ctx, key, x, y, scale = 1) {
  const icon = Object.hasOwn(ICONS, key) ? ICONS[key] : LOOKS[key]?.icon;
  if (!icon) return;
  x = Math.round(x); y = Math.round(y);
  icon.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const col = icon.pal[row[c]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
    }
  });
}

// What each weapon does, in a line short enough for the combo screen (from each weapon's look).
export const WEAPON_INFO = Object.fromEntries(LOOK_LIST.map(l => [l.key, l.info]));
