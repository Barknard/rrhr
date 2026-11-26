import { LAYOUT } from './theme.js';

// The tap keyboard for the name and room-code screens on a phone, where a canvas brings up no keyboard of its own.
// Rows are 10 units wide; a key's number is how many units it spans. Room codes are letters only.
const ROWS = {
  name: [[...'1234567890'], [...'QWERTYUIOP'], [...'ASDFGHJKL', 'DEL'], [...'ZXCVBNM', 'SPC', ['OK', 2]]],
  join: [[...'QWERTYUIOP'], [...'ASDFGHJKL', 'DEL'], [...'ZXCVBNM', ['OK', 3]]],
};

// -> [{ k, x, y, w, h }] in 640x360 canvas pixels; empty on any other screen.
export function softKeys(screen) {
  const rows = ROWS[screen];
  if (!rows) return [];
  const { keyW, keyH, gap, top, back } = LAYOUT.keyboard;
  const rowW = 10 * keyW + 9 * gap, x0 = Math.round((LAYOUT.screen.w - rowW) / 2), keys = [];
  rows.forEach((row, r) => {
    let x = x0;
    for (const key of row) {
      const [k, units] = Array.isArray(key) ? key : [key, 1], w = units * keyW + (units - 1) * gap;
      keys.push({ k, x, y: top[screen] + r * (keyH + gap), w, h: keyH });
      x += w + gap;
    }
  });
  keys.push({ k: 'BACK', ...back });
  return keys;
}

// The cursor for a pad: the key to start on (A), and the key a direction leads to. Geometry decides, so it
// follows whatever the rows look like: left/right walk along the row (and wrap round it), up/down go to the
// nearest row that way, then the nearest key across. BACK, top left, is one up from the first row.
export const startKey = screen => Math.max(0, softKeys(screen).findIndex(k => k.k === 'A'));

export function moveKey(screen, idx, dir) {
  const keys = softKeys(screen), me = keys[idx];
  if (!me) return 0;
  const cx = k => k.x + k.w / 2, cy = k => k.y + k.h / 2;
  const others = keys.map((k, i) => ({ k, i })).filter(o => o.i !== idx);
  if (dir === 'left' || dir === 'right') {
    const row = others.filter(o => Math.abs(cy(o.k) - cy(me)) < me.h / 2).sort((a, b) => cx(a.k) - cx(b.k));
    if (!row.length) return idx;
    const ahead = dir === 'right' ? row.find(o => cx(o.k) > cx(me)) : [...row].reverse().find(o => cx(o.k) < cx(me));
    return (ahead ?? (dir === 'right' ? row[0] : row[row.length - 1])).i; // off the end: round to the other side
  }
  const sign = dir === 'down' ? 1 : -1;
  const beyond = others.filter(o => (cy(o.k) - cy(me)) * sign > me.h / 2);
  if (!beyond.length) return idx;
  const near = Math.min(...beyond.map(o => Math.abs(cy(o.k) - cy(me))));
  const row = beyond.filter(o => Math.abs(cy(o.k) - cy(me)) - near < me.h / 2);
  return row.reduce((best, o) => (Math.abs(cx(o.k) - cx(me)) < Math.abs(cx(best.k) - cx(me)) ? o : best)).i;
}
