import { textWidth } from './uiFont.js'; // numeric-scale width: flame text, wrapping and letter boxes size text per call
import { COLOR, LAYOUT, TIMING, tint, smoke, drawStyled, styledWidth } from './theme.js';
import { MENU, OPTIONS, RIDE_ROWS, SERIES_ITEMS, driverList, vehicleList, pickedDriver, pickedVehicle, storeRows, menuLabel, nextSeries } from './screens.js';
import { drawIcon, WEAPON_INFO } from './icons.js';
import { WEAPONS } from '../combat/weapons.js';
import { statBars } from '../drivers/drivers.js';
import { CLASSES } from '../cars/carStats.js';
import { driverDef, vehicleStats } from '../series/bosses.js';
import { shopFor } from '../series/shops.js';
import { PACKS, packOfBoss, QUICK_RACE, TRACKS } from '../kit/packs.js';
import { softKeys } from './softKeyboard.js';
import { padText } from '../game/gamepad.js';
import { kbIndex } from './screens.js';
import { ECONOMY, LINES, MAX_LEVEL, money } from '../series/economy.js';
import { priceOf, canSellBack, statLines } from '../series/store.js';

// Draws whichever front-end screen is active, at 640x360. assets: { lava, showcase, portrait(key, frame), thumb?(key, frame), hits? }.
// Each screen registers its clickable rectangles in assets.hits as it draws (see pointer() in screens.js).
const W = 640, H = 360;
const hit = (a, x, y, w, h, action) => a.hits?.add(x, y, w, h, action);
// Touch mode swaps the keyboard hints for one tap hint.
const hint = (s, text) => (s.touch ? TOUCH_HINT : s.pad ? padText(text) : text); // a controller was the last thing used: say A, B and D-PAD
const footer = (ctx, s, text, y = LAYOUT.footerY) => drawStyled(ctx, hint(s, text), W / 2, y, 'small', 'muted', { align: 'center' });
export const TOUCH_HINT = 'TAP TO PICK';
const FIRE = COLOR.fire;
const box = (ctx, x, y, w, h, fill = COLOR.panel, edge = COLOR.panelEdge) => {
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = edge; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
};
const blink = (t, rate = 2) => Math.floor(t * rate) % 2 === 0;
const pseudo = n => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

// Big flaming text: dark outline, fire-gradient fill by row, and flame licks rising off the top.
function flameText(ctx, str, cx, y, scale, t) {
  const w = textWidth(str, scale), x = Math.round(cx - w / 2); // scale here is a number: flame text is sized per call
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [3, 3]]) drawStyled(ctx, str, x + dx, y + dy, 'small', 'outline', { shadow: null, scale: scale });
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, 5 * scale); ctx.clip();
  for (let r = 0; r < 5; r++) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y + r * scale, w, scale); ctx.clip();
    drawStyled(ctx, str, x, y, 'small', FIRE[r], { shadow: null, scale: scale }); ctx.restore();
  }
  ctx.restore();
  for (let i = 0; i < w / 3; i++) {
    const fx = x + pseudo(i) * w, life = (t * (0.8 + pseudo(i + 7)) + pseudo(i + 3)) % 1, h = 4 + pseudo(i + 11) * scale * 2.5;
    const fy = y - life * h;
    ctx.fillStyle = FIRE[Math.min(5, Math.floor(life * 6))];
    ctx.fillRect(Math.round(fx + Math.sin(t * 9 + i) * 1.5), Math.round(fy), life < 0.5 ? 2 : 1, life < 0.5 ? 2 : 1);
  }
}

// The landing page: the video does the warning, the words just list what's in the game.
export const GATE_TEXT = ['STRONG LANGUAGE.', 'CRUDE SEXUAL HUMOR.', 'BRUTAL INSULTS.', 'CARTOON VIOLENCE.', '', 'NOT FOR KIDS.', 'NOT EVEN A LITTLE.'];
export const GATE_PROMPT = ['PRESS ENTER OR CLICK', 'IF YOU ARE A GROWN-ASS ADULT'];
export const GATE_PROMPT_TOUCH = ['TAP', 'IF YOU ARE A GROWN-ASS ADULT'];

function drawGate(ctx, s, a = {}) {
  ctx.fillStyle = COLOR.gateBg; ctx.fillRect(0, 0, W, H);
  for (let r = 150; r > 0; r -= 10) { // a smoky spotlight behind her
    ctx.fillStyle = smoke(r);
    ctx.beginPath(); ctx.ellipse(140, 190, r, r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = COLOR.gateHazard;
  for (let i = 0; i < W; i += 24) { ctx.fillRect(i, 0, 12, 6); ctx.fillRect(i + 12, H - 6, 12, 6); } // hazard edges
  if (a.gateVideo?.playing) a.gateVideo.draw(ctx); // Eddie's video; nothing stands in for it while it loads

  const cx = 450;
  flameText(ctx, 'HOLD IT', cx, 40, 6, s.t);
  flameText(ctx, 'RIGHT THERE', cx, 84, 5, s.t + 0.37);
  GATE_TEXT.forEach((l, i) => drawStyled(ctx, l, cx, 136 + i * 16, 'body', 'text', { align: 'center' }));
  if (blink(s.t, 1.6)) (s.touch ? GATE_PROMPT_TOUCH : GATE_PROMPT).forEach((l, i) => drawStyled(ctx, s.pad && !s.touch ? padText(l) : l, cx, 268 + i * 16, 'body', 'gold', { align: 'center' }));
  if (!s.touch) drawStyled(ctx, hint(s, 'ESC TO LEAVE'), cx, 312, 'small', 'hint', { align: 'center' });
  hit(a, 0, 0, W, H, { a: 'ok' });
}

// The title opens like a trailer: the logo slams down from huge, a white flash and a shake, the tagline types
// itself out, then the menu slides in one line at a time. e: seconds since the title appeared.
function drawTitle(ctx, s, a) {
  const e = s.t - (s.titleAt ?? -10), ease = k => Math.max(0, Math.min(1, k));
  a.lava.draw(ctx, s.t, 0);
  ctx.fillStyle = COLOR.titleVeil; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (e > TIMING.slamStart && e < TIMING.slamEnd) ctx.translate(Math.round((pseudo(s.t * 60) - 0.5) * 10 * (TIMING.slamEnd - e) / TIMING.slamStart), Math.round((pseudo(s.t * 77) - 0.5) * 10 * (TIMING.slamEnd - e) / TIMING.slamStart));
  const z = 1 + (1 - ease(e / TIMING.slamStart)) ** 2 * 3;
  ctx.save(); ctx.translate(W / 2, 90); ctx.scale(z, z); ctx.translate(-W / 2, -90);
  flameText(ctx, 'ROLL AND ROCK', W / 2, 46, 7, s.t);
  flameText(ctx, 'HARD RACING', W / 2, 98, 9, s.t + 0.37);
  ctx.restore();
  const tag = 'AN ADULTS-ONLY COMBAT RACER';
  drawStyled(ctx, tag.slice(0, Math.floor(ease((e - TIMING.taglineStart) / TIMING.taglineSecs) * tag.length)), W / 2, 152, 'small', 'text', { align: 'center' });
  const slide = i => Math.round(-((1 - ease((e - TIMING.menuStart - i * TIMING.menuStagger) / TIMING.menuSlideSecs)) ** 2) * 340);
  ctx.save(); ctx.translate(slide(0), 0);
  box(ctx, W / 2 - 110, 178, 220, 22 + MENU.length * 18);
  ctx.restore();
  MENU.forEach((m, i) => {
    ctx.save(); ctx.translate(slide(i + 1), 0);
    const y = 190 + i * 18, sel = i === s.menuIdx;
    const label = m.disabled ? `${m.label}` : menuLabel(s, m); // SERIES: <NAME> once Series 2 is unlocked (left / right picks)
    drawStyled(ctx, label, W / 2, y, 'body', m.disabled ? 'dim' : sel ? 'gold' : 'text', { align: 'center' });
    if (sel) { const w = styledWidth(label, 'body') / 2 + 14; drawStyled(ctx, '>', W / 2 - w - 4 + (blink(s.t, 4) ? 0 : 2), y, 'body', 'accent'); drawStyled(ctx, '<', W / 2 + w - 2 - (blink(s.t, 4) ? 0 : 2), y, 'body', 'accent'); }
    if (m.disabled) drawStyled(ctx, 'SOON', W / 2 + 84, y + 3, 'small', 'soon', { shadow: null });
    ctx.restore();
    hit(a, W / 2 - 110, y - 4, 220, 18, { a: 'select', i });
  });
  if (e > TIMING.hintAt) footer(ctx, s, 'ARROWS OR WASD TO MOVE   ENTER TO PICK   ESC TO GO BACK');
  ctx.restore();
  if (e > TIMING.flashStart && e < TIMING.flashEnd) { ctx.fillStyle = tint('flash', ((TIMING.flashEnd - e) / (TIMING.flashEnd - TIMING.flashStart)) * 0.85); ctx.fillRect(0, 0, W, H); } // the slam's flash
}

function drawOptions(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  flameText(ctx, 'OPTIONS', W / 2, 40, 6, s.t);
  box(ctx, 160, 120, 320, 30 + OPTIONS.length * 26);
  OPTIONS.forEach((o, i) => {
    const y = 136 + i * 26, sel = i === s.optIdx;
    drawStyled(ctx, o.label, 180, y, 'body', sel ? 'gold' : 'text');
    if (o.toggle) drawStyled(ctx, s.settings[o.key] ? 'ON' : 'OFF', 420, y, 'body', s.settings[o.key] ? 'ok' : 'danger');
    hit(a, 160, y - 6, 320, 26, { a: 'select', i });
  });
}

function portrait(ctx, a, key, cx, by, t, i = 0) {
  const frame = (t + i * 0.7) % 3.2 > 3.0 ? 1 : 0; // a blink / glow every few seconds
  const p = (a.thumb ?? a.portrait)(key, frame); // (a.thumb: a portrait too tall for a small card at half size: showcase.js)
  ctx.drawImage(p.canvas, Math.round(cx - p.canvas.width / 2), Math.round(by - p.canvas.height));
}

function vehicleOnPedestal(ctx, a, key, cx, cy, t, dt, scale = 2) {
  ctx.fillStyle = tint('black', 0.55);
  ctx.beginPath(); ctx.ellipse(cx, cy, 88, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLOR.accent;
  for (let k = 0; k < 64; k++) { const ang = (k / 64) * Math.PI * 2 + t * 0.6; if (k % 4) ctx.fillRect(Math.round(cx + Math.cos(ang) * 90), Math.round(cy + Math.sin(ang) * 31), 2, 1); }
  const v = a.showcase?.vehicle(key, t * 0.55, dt);
  if (!v) { drawStyled(ctx, 'IN THE GARAGE', cx, cy - 30, 'body', 'hint', { align: 'center' }); return; }
  ctx.imageSmoothingEnabled = false;
  const size = v.canvas.width * scale;
  ctx.drawImage(v.canvas, Math.round(cx - v.anchor * scale), Math.round(cy - v.anchor * scale), size, size);
}

// Text widths the 6 px small font has to fit: the driver card, the ride's weapon blurb and trait line.
export const SELECT_CARD_W = 370, COMBO_INFO_W = 300, COMBO_CARD_TEXT_W = 300;

// Word-wrap upper-case text to a pixel width (the given scale's font).
export function wrap(text, width, scale = 1) {
  const lines = [''];
  for (const w of String(text).toUpperCase().split(' ')) {
    const cur = lines[lines.length - 1], next = cur ? `${cur} ${w}` : w;
    if (textWidth(next, scale) > width && cur) lines.push(w); else lines[lines.length - 1] = next;
  }
  return lines;
}

// A clickable button: an ember box when it's the selection.
function button(ctx, a, s, x, y, w, h, label, on, region, style = 'body') {
  box(ctx, x, y, w, h, on ? (blink(s.t, 3) ? COLOR.ember : COLOR.emberDim) : COLOR.panel, on ? COLOR.gold : COLOR.panelEdge);
  drawStyled(ctx, label, x + w / 2, y + ((h - 5 * (style === 'heading' ? 3 : style === 'body' ? 2 : 1)) >> 1), style, on ? 'gold' : 'muted', { align: 'center' });
  hit(a, x, y, w, h, region);
}

// A stat bar from base to total, green for gains and red for losses, with the change in per cent.
function statBar(ctx, b, x, y, w, h, pctX) {
  ctx.fillStyle = COLOR.barBack; ctx.fillRect(x, y, w, h);
  const base = Math.round(w * b.base), tot = Math.round(w * b.total);
  ctx.fillStyle = COLOR.text; ctx.fillRect(x, y, Math.min(base, tot), h);
  if (tot > base) { ctx.fillStyle = COLOR.ok; ctx.fillRect(x + base, y, tot - base, h); }
  if (tot < base) { ctx.fillStyle = COLOR.danger; ctx.fillRect(x + tot, y, base - tot, h); }
  const pct = Math.round((b.total / b.base - 1) * 100);
  drawStyled(ctx, pct ? `${pct > 0 ? '+' : ''}${pct}%` : '--', pctX, y, 'small', pct > 0 ? 'ok' : pct < 0 ? 'danger' : 'dim');
}

const MOD_LABELS = [['TOP SPEED', 'speed'], ['ACCEL', 'accel'], ['HANDLING', 'handling'], ['GRIP', 'grip'], ['ARMOR', 'armor']];

// The choosing screen's character panel (the animated sprite, or the bust) and the driver card beside it.
export const SELECT_PANEL = { x: 10, y: 40, w: 220, h: 196 }, SELECT_CARD = { x: 240, y: 40, w: 390, h: 196 };

// Phase 1, full screen: a big portrait on a spotlight, the driver's card, and the roster strip along the bottom.
function drawDriverPhase(ctx, s, a) {
  a.lava.draw(ctx, s.t, 1);
  const list = driverList(s), sel = s.select, dKey = pickedDriver(s), d = driverDef(dKey);
  if (!s.captionOn) flameText(ctx, 'CHOOSE YOUR DRIVER', W / 2, 8, 4, s.t);

  const P = SELECT_PANEL;
  box(ctx, P.x, P.y, P.w, P.h, COLOR.panelSoft);
  const spr = a.sprite?.frame(dKey, s.t); // the animated character, waist up, cut by the panel's bottom edge
  const lightY = spr ? 160 : 150; // the smoky spotlight sits behind his chest
  for (let r = 90; r > 0; r -= 10) { ctx.fillStyle = smoke(r * 1.6); ctx.beginPath(); ctx.ellipse(120, lightY, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.imageSmoothingEnabled = false;
  if (spr) {
    ctx.drawImage(spr.canvas, Math.round(P.x + (P.w - spr.w) / 2), P.y + P.h - 1 - spr.h);
    a.sprite.warm(dKey); // spare time: the next frame of his loop
  } else { // no sprite drawn for this driver yet: the voxel bust
    const p = a.portrait(dKey, frameOf(dKey, s.t));
    ctx.drawImage(p.canvas, Math.round(120 - p.canvas.width), Math.round(232 - p.canvas.height * 2), p.canvas.width * 2, p.canvas.height * 2);
  }

  box(ctx, SELECT_CARD.x, SELECT_CARD.y, SELECT_CARD.w, SELECT_CARD.h);
  drawStyled(ctx, d.name, 250, 48, 'heading', 'gold');
  drawStyled(ctx, `AKA ${d.short}`.toUpperCase(), 250, 68, 'small', 'muted');
  wrap(d.look, SELECT_CARD_W).slice(0, 2).forEach((l, i) => drawStyled(ctx, l, 250, 80 + i * 9, 'small', 'text'));
  drawStyled(ctx, `SKILL: ${d.skill.name}`, 250, 102, 'body', 'cyan');
  wrap(d.skill.text, SELECT_CARD_W).slice(0, 3).forEach((l, i) => drawStyled(ctx, l, 250, 120 + i * 9, 'small', 'text'));
  drawStyled(ctx, `FAVORITE RIDE: ${vehicleStats(d.fav)?.name ?? ''}`, 250, 150, 'small', 'salmon');
  MOD_LABELS.forEach(([label, k], i) => { // the driver's modifiers, out from a centre line
    const y = 166 + i * 13, v = d.mods?.[k] ?? 0, len = Math.max(-80, Math.min(80, v * 8));
    drawStyled(ctx, label, 250, y, 'small', 'muted');
    ctx.fillStyle = COLOR.barBack; ctx.fillRect(340, y, 160, 6);
    ctx.fillStyle = v > 0 ? COLOR.ok : COLOR.danger; ctx.fillRect(len > 0 ? 420 : 420 + len, y, Math.abs(len), 6);
    ctx.fillStyle = COLOR.text; ctx.fillRect(420, y - 1, 1, 8);
    drawStyled(ctx, v ? `${v > 0 ? '+' : ''}${v}%` : '--', 510, y, 'small', v > 0 ? 'ok' : v < 0 ? 'danger' : 'dim');
  });

  const cell = 66, x0 = Math.round((W - list.length * cell) / 2);
  list.forEach((k, i) => {
    const x = x0 + i * cell, y = 244, on = i === sel.driverIdx;
    ctx.fillStyle = on ? (blink(s.t, 4) ? COLOR.gold : COLOR.accent) : COLOR.barBack;
    ctx.fillRect(x, y, 64, 72);
    ctx.fillStyle = on ? COLOR.rowHi : COLOR.portraitBack; ctx.fillRect(x + 2, y + 2, 60, 68);
    portrait(ctx, a, k, x + 32, y + 58, s.t, i);
    drawStyled(ctx, driverDef(k).short.replace(/^the /i, '').replace(/^king /i, ''), x + 32, y + 62, 'small', on ? 'gold' : 'muted', { align: 'center' });
    hit(a, x, y, 64, 72, { a: 'select', i });
  });
  button(ctx, a, s, 10, 322, 90, 20, 'BACK', false, { a: 'back' }, 'small');
  button(ctx, a, s, 540, 322, 90, 20, 'LOCK IN', true, { a: 'ok' }, 'small');
  footer(ctx, s, 'ARROWS PICK A DRIVER   ENTER TO LOCK IN   ESC BACK');
}

// A boss talks with his jaw (frames 2 and 3); everyone else blinks now and then (frame 1).
const frameOf = (key, t, i = 0) => ((t + i * 0.7) % 3.2 > 3.0 ? 1 : 0);

// Phase 2, full screen: the turntable, the combined stats, the weapons, the ride strip and GO TO RACE / BACK.
function drawRidePhase(ctx, s, a, dt) {
  a.lava.draw(ctx, s.t, 2);
  const list = vehicleList(s), sel = s.select, dKey = pickedDriver(s), d = driverDef(dKey), vKey = pickedVehicle(s), v = vehicleStats(vKey);
  const fav = d.fav === vKey, row = sel.row;
  if (!s.captionOn) flameText(ctx, 'CHOOSE YOUR RIDE', W / 2, 8, 4, s.t);

  // the turntable
  box(ctx, 10, 36, 300, 196, row === 'vehicle' ? COLOR.panelStrong : COLOR.panelSoft, row === 'vehicle' ? COLOR.gold : COLOR.panelEdge);
  drawStyled(ctx, v.name, 160, 42, 'heading', row === 'vehicle' ? 'gold' : 'text', { align: 'center' });
  if (CLASSES[v.cls]) {
    drawStyled(ctx, CLASSES[v.cls].label, 160, 62, 'small', 'cyan', { align: 'center' });
    drawStyled(ctx, wrap(CLASSES[v.cls].wins, 280)[0], 160, 72, 'small', 'muted', { align: 'center' });
  }
  vehicleOnPedestal(ctx, a, vKey, 160, 196, s.t, dt);
  drawStyled(ctx, '<', 18, 120, 'heading', 'accent'); drawStyled(ctx, '>', 290, 120, 'heading', 'accent');
  hit(a, 10, 100, 40, 60, { a: 'select', i: 0, then: 'left' });
  hit(a, 270, 100, 40, 60, { a: 'select', i: 0, then: 'right' });
  hit(a, 50, 36, 220, 196, { a: 'select', i: 0, then: null });
  drawStyled(ctx, `${sel.vehicleIdx + 1}/${list.length}`, 302, 222, 'small', 'dim', { shadow: null, align: 'right' });

  // the pairing's stats, trait and favourite-ride badge
  box(ctx, 316, 36, 314, 112);
  drawStyled(ctx, `${d.short} + ${v.name}`.toUpperCase(), 324, 42, 'small', 'text');
  statBars(v, dKey).forEach((b, i) => {
    const y = 54 + i * 13;
    drawStyled(ctx, b.label, 324, y, 'small', 'muted');
    statBar(ctx, b, 390, y, 170, 6, 566);
  });
  if (v.trait) drawStyled(ctx, `TRAIT: ${v.trait.name}`, 324, 118, 'small', 'salmon');
  if (fav) { box(ctx, 320, 130, 306, 14, blink(s.t, 3) ? COLOR.ember : COLOR.emberDeep, COLOR.amber); drawStyled(ctx, 'FAVORITE RIDE!  +5% ALL STATS', 473, 134, 'small', 'gold', { align: 'center' }); }
  else drawStyled(ctx, `FAVORITE RIDE: ${vehicleStats(d.fav)?.name ?? ''}`, 324, 134, 'small', 'dim');

  // the weapons
  box(ctx, 316, 152, 314, 84);
  [['forward', 'SPACE', 'FIRE'], ['drop', 'SHIFT', 'DROP']].forEach(([r, key, verb], i) => {
    const y = 156 + i * 34, on = row === r, w = s.loadout[r], ri = RIDE_ROWS.indexOf(r);
    if (on) { ctx.fillStyle = blink(s.t, 3) ? COLOR.rowHi : COLOR.rowHiDim; ctx.fillRect(320, y - 2, 306, 32); }
    drawStyled(ctx, key, 324, y + 4, 'small', 'muted');
    drawStyled(ctx, verb, 324, y + 12, 'small', 'dim');
    drawStyled(ctx, '<', 360, y + 2, 'body', on ? 'accent' : 'dim');
    drawIcon(ctx, w, 374, y, 2);
    drawStyled(ctx, WEAPONS[w].name, 398, y + 2, 'body', on ? 'gold' : 'text');
    drawStyled(ctx, '>', 612, y + 2, 'body', on ? 'accent' : 'dim');
    wrap(WEAPON_INFO[w], COMBO_INFO_W).slice(0, 2).forEach((l, n) => drawStyled(ctx, l, 398, y + 14 + n * 8, 'small', on ? 'text' : 'hint'));
    hit(a, 316, y - 2, 314, 32, { a: 'select', i: ri, then: null });
    hit(a, 354, y - 2, 18, 18, { a: 'select', i: ri, then: 'left' });
    hit(a, 606, y - 2, 20, 18, { a: 'select', i: ri, then: 'right' });
  });
  drawIcon(ctx, 'nitro', 324, 222, 1);
  drawStyled(ctx, 'E NITRO X3   CHARGES REFILL EVERY LAP', 338, 224, 'small', 'text');

  // the ride strip: two rows of names
  box(ctx, 10, 240, 620, 30);
  list.forEach((k, i) => {
    const col = i % 8, r = Math.floor(i / 8), x = 12 + col * 77, y = 242 + r * 13, on = i === sel.vehicleIdx;
    if (on) { ctx.fillStyle = COLOR.rowHi; ctx.fillRect(x, y, 76, 12); }
    drawStyled(ctx, vehicleStats(k).name, x + 38, y + 3, 'small', on ? 'gold' : 'muted', { align: 'center' });
    hit(a, x, y, 76, 12, { a: 'vehicle', i, then: null });
  });

  button(ctx, a, s, 10, 276, 140, 48, 'BACK', row === 'back', { a: 'select', i: RIDE_ROWS.indexOf('back') }, 'heading');
  button(ctx, a, s, 428, 276, 202, 48, s.mode === 'series' && !s.online ? 'START SERIES' : 'GO TO RACE', row === 'go', { a: 'select', i: RIDE_ROWS.indexOf('go') }, 'heading');
  const help = { vehicle: 'LEFT/RIGHT CHANGE RIDE', forward: 'LEFT/RIGHT CHANGE GUN', drop: 'LEFT/RIGHT CHANGE DROP', go: 'ENTER TO RACE', back: 'ENTER TO CHANGE DRIVER' }[row];
  if (!s.touch) drawStyled(ctx, hint(s, help), 289, 296, 'small', 'text', { align: 'center' });
  footer(ctx, s, 'UP/DOWN CHOOSE   LEFT/RIGHT CHANGE   ENTER CONFIRM   ESC CHANGE DRIVER');
}

function drawSelect(ctx, s, a, dt) {
  if (s.select.step === 'ride') drawRidePhase(ctx, s, a, dt); else drawDriverPhase(ctx, s, a);
}

function card(ctx, a, combo, x, y, t, label, i) {
  box(ctx, x, y, 190, 70, COLOR.panelStrong, label === 'YOU' ? COLOR.gold : COLOR.danger);
  portrait(ctx, a, combo.driver, x + 34, y + 66, t, i);
  drawStyled(ctx, label, x + 70, y + 8, 'body', label === 'YOU' ? 'gold' : 'danger');
  drawStyled(ctx, driverDef(combo.driver).short, x + 70, y + 28, 'small', 'text');
  drawStyled(ctx, vehicleStats(combo.vehicle).name, x + 70, y + 40, 'small', 'muted');
  if (driverDef(combo.driver).fav === combo.vehicle) drawStyled(ctx, 'FAVORITE RIDE', x + 70, y + 54, 'small', 'amber');
}

function drawVs(ctx, s, a) {
  a.lava.draw(ctx, s.t, 1);
  const k = Math.min(1, s.vs.timer / 0.35), ease = 1 - (1 - k) ** 3;
  card(ctx, a, s.player, -200 + ease * 230, 140, s.t, 'YOU', 0);
  s.vs.rivals.forEach((r, i) => {
    const kk = Math.min(1, Math.max(0, (s.vs.timer - 0.1 * i) / 0.35)), e = 1 - (1 - kk) ** 3;
    card(ctx, a, r, W + 10 - e * 230, 36 + i * 82, s.t, `CPU ${i + 1}`, i + 1);
  });
  const pulse = 9 + (Math.floor(s.t * 8) % 2);
  flameText(ctx, 'VS', 300, 150, pulse, s.t);
  drawStyled(ctx, TRACKS[QUICK_RACE].name, 300, 222, 'body', 'text', { align: 'center' }); // the quick race's course
  if (blink(s.t, 3)) drawStyled(ctx, 'GET READY TO GET WRECKED', 300, 244, 'small', 'gold', { align: 'center' });
  hit(a, 0, 0, W, H, { a: 'ok' }); // a click skips
}

// A row of letter boxes for typing (name, room code), with a blinking cursor in the next box.
function letterBoxes(ctx, text, slots, cx, y, t, scale = 4) {
  const cell = 5 * scale + 10, x0 = Math.round(cx - (slots * cell) / 2);
  for (let i = 0; i < slots; i++) {
    const x = x0 + i * cell;
    box(ctx, x, y, cell - 4, 5 * scale + 12, COLOR.panelStrong, i === text.length ? (blink(t, 2) ? COLOR.gold : COLOR.dim) : COLOR.panelEdge);
    if (text[i]) drawStyled(ctx, text[i], x + (cell - 4 - textWidth(text[i], scale)) / 2, y + 6, 'small', 'gold', { scale: scale });
  }
}

// The tap keyboard, in touch mode: each key is a tap region (pointer() in screens.js types it).
const keysShown = s => s.touch || s.pad; // a controller needs the keys on screen too (its cursor walks over them)
function drawKeys(ctx, s, a) {
  const cursor = s.pad && !s.touch ? kbIndex(s) : -1;
  softKeys(s.screen).forEach((key, i) => {
    box(ctx, key.x, key.y, key.w, key.h, i === cursor ? COLOR.rowHi : COLOR.panelStrong, i === cursor ? COLOR.gold : key.k === 'OK' ? COLOR.ok : COLOR.panelEdge);
    const label = key.k === 'SPC' ? '_' : key.k, small = label.length > 1;
    drawStyled(ctx, label, key.x + key.w / 2, key.y + (small ? 11 : 5), small ? 'body' : 'heading', key.k === 'OK' ? 'ok' : 'gold', { align: 'center' });
    hit(a, key.x, key.y, key.w, key.h, { a: 'key', k: key.k });
  });
}

const PAD_NAME_HELP = 'D-PAD AND A PICK LETTERS   Y DELETES   START WHEN DONE'; // (the keys cover the footer)
function drawName(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  flameText(ctx, 'WHO ARE YOU?', W / 2, 50, 6, s.t);
  drawStyled(ctx, s.touch ? 'TAP YOUR NAME. YOUR FRIENDS WILL SEE IT IN THE LOBBY.' : s.pad ? PAD_NAME_HELP : 'TYPE YOUR NAME. YOUR FRIENDS WILL SEE IT IN THE LOBBY.', W / 2, 108, 'small', 'text', { align: 'center' });
  letterBoxes(ctx, s.nameInput, 10, W / 2, 140, s.t, 3);
  if (keysShown(s)) drawKeys(ctx, s, a);
  else { footer(ctx, s, 'ENTER TO CONTINUE   BACKSPACE TO FIX   ESC BACK'); hit(a, W / 2 - 160, 140, 320, 40, { a: 'ok' }); }
}

function drawJoin(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  flameText(ctx, 'JOIN ONLINE', W / 2, 40, 6, s.t);
  drawStyled(ctx, `${s.touch ? 'TAP' : s.pad ? 'PICK' : 'TYPE'} THE 4-LETTER ROOM CODE YOUR FRIEND SEES ON THEIR SCREEN`, W / 2, 100, 'small', 'text', { align: 'center' });
  letterBoxes(ctx, s.joinCode, 4, W / 2, 128, s.t, 6);
  const statusY = keysShown(s) ? LAYOUT.keyboard.statusY : 210; // above the tap keyboard in touch mode
  if (s.joinStatus === 'connecting') drawStyled(ctx, `CONNECTING${'.'.repeat(1 + (Math.floor(s.t * 3) % 3))}`, W / 2, statusY, 'body', 'cyan', { align: 'center' });
  if (s.joinError) {
    const lines = wrap(s.joinError, 520, 2);
    lines.forEach((l, i) => drawStyled(ctx, l, W / 2, statusY + i * 16, 'body', 'danger', { align: 'center' }));
  }
  if (keysShown(s)) drawKeys(ctx, s, a);
  else { footer(ctx, s, 'ENTER TO JOIN   BACKSPACE TO FIX   ESC BACK'); hit(a, W / 2 - 160, 128, 320, 60, { a: 'ok' }); }
}

const LOBBY_LABEL = { pick: 'PICK YOUR COMBO', start: 'GO TO RACE', leave: 'LEAVE' };
function drawLobby(ctx, s, a) {
  a.lava.draw(ctx, s.t, 1);
  const lb = s.lobby;
  flameText(ctx, lb.role === 'host' ? 'YOUR RACE' : 'LOBBY', W / 2, 10, 4, s.t);
  box(ctx, 160, 40, 320, 50);
  drawStyled(ctx, 'ROOM CODE', W / 2, 46, 'small', 'muted', { align: 'center' });
  drawStyled(ctx, lb.code, W / 2, 56, 'display', 'gold', { align: 'center' });
  if (lb.role === 'host') drawStyled(ctx, 'FRIENDS: PRESS JOIN ONLINE AND TYPE THIS CODE', W / 2, 94, 'small', 'text', { align: 'center' });
  for (let i = 0; i < 4; i++) {
    const seat = lb.seats[i], y = 108 + i * 36;
    box(ctx, 40, y, 560, 32, seat ? COLOR.panelStrong : COLOR.panelSoft, seat?.ready ? COLOR.ok : COLOR.panelEdge);
    if (!seat) { drawStyled(ctx, `SEAT ${i + 1}: OPEN (A CPU DRIVES IF NOBODY JOINS)`, 52, y + 12, 'small', 'dim'); continue; }
    if (seat.driver) { const p = a.portrait(seat.driver, 0); ctx.drawImage(p.canvas, 46, y + 31 - Math.min(30, p.canvas.height), Math.round(p.canvas.width * (30 / p.canvas.height)), 30); }
    drawStyled(ctx, `${seat.name}${seat.host ? ' (HOST)' : ''}`, 90, y + 6, 'body', seat.connected === false ? 'dim' : 'gold');
    drawStyled(ctx, seat.driver ? `${driverDef(seat.driver)?.short ?? ''} IN THE ${vehicleStats(seat.vehicle)?.name ?? ''}` : 'PICKING A COMBO...', 90, y + 22, 'small', 'muted');
    drawStyled(ctx, seat.connected === false ? 'LEFT' : seat.ready ? 'READY' : 'NOT READY', 520, y + 12, 'small', seat.connected === false ? 'dim' : seat.ready ? 'ok' : 'salmon');
  }
  lb.items.forEach((item, i) => {
    const x = 120 + i * 140, on = i === lb.idx, w = 130;
    box(ctx, x, 256, w, 26, on ? (blink(s.t, 3) ? COLOR.ember : COLOR.emberDim) : COLOR.panel, on ? COLOR.gold : COLOR.panelEdge);
    drawStyled(ctx, LOBBY_LABEL[item], x + w / 2, 265, 'small', on ? 'gold' : 'muted', { align: 'center' });
    hit(a, x, 256, w, 26, { a: 'select', i });
  });
  drawStyled(ctx, lb.role === 'host' ? 'GO TO RACE STARTS WHEN YOU ARE READY. ANYONE NOT READY IS DRIVEN BY THE CPU' : 'THE HOST STARTS THE RACE. PICK YOUR COMBO TO GET READY', W / 2, 296, 'small', 'text', { align: 'center' });
  footer(ctx, s, 'LEFT/RIGHT OR UP/DOWN CHOOSE   ENTER PICK   ESC LEAVE');
}

// ---------- the series, between races ----------
const SERIES_LABEL = { next: 'TO THE SHOP', quit: 'QUIT', done: 'CONTINUE', retry: 'RETRY FINALE' };
const PLACE = ['1ST', '2ND', '3RD', '4TH'];
function seriesButtons(ctx, s, a, y) {
  const items = SERIES_ITEMS[s.screen], w = 150, x0 = W / 2 - (items.length * (w + 10) - 10) / 2;
  items.forEach((item, i) => button(ctx, a, s, x0 + i * (w + 10), y, w, 28, SERIES_LABEL[item], i === s.seriesIdx, { a: 'select', i }));
}

// QUIT THE SERIES? over the page; a click anywhere else (or Esc) answers NO.
function quitAsk(ctx, s, a) {
  if (!s.quitAsk) return;
  const P = LAYOUT.pause;
  ctx.fillStyle = COLOR.pauseVeil; ctx.fillRect(0, 0, W, H);
  hit(a, 0, 0, W, H, { a: 'back' });
  const bw = styledWidth('QUIT THE SERIES?', 'title') + 32, top = P.menuTitleY - 12; // a panel, so busy screens (the store) don't show through the words
  box(ctx, (W - bw) / 2, top, bw, P.btnY + 2 * P.btnH + P.btnGap + 12 - top);
  drawStyled(ctx, 'QUIT THE SERIES?', W / 2, P.menuTitleY, 'title', 'gold', { align: 'center' });
  ['YES', 'NO'].forEach((label, i) => button(ctx, a, s, (W - P.btnW) / 2, P.btnY + i * (P.btnH + P.btnGap), P.btnW, P.btnH, label, i === s.quitAsk.idx, { a: 'select', i }));
}

function drawStandings(ctx, s, a) {
  a.lava.draw(ctx, s.t, 1);
  const v = s.series ?? { table: [], result: [], race: 0, total: 4, caption: '' };
  if (!s.captionOn) flameText(ctx, 'STANDINGS', W / 2, 8, 4, s.t);
  drawStyled(ctx, `RACE ${v.race} OF ${v.total}`, W / 2, 44, 'body', 'text', { align: 'center' });
  box(ctx, 20, 64, 280, 196);
  drawStyled(ctx, 'RACE RESULT', 30, 72, 'small', 'muted');
  v.result.forEach((r, i) => drawStyled(ctx, `${PLACE[i]}  ${r.name}`, 30, 90 + i * 22, 'body', r.isPlayer ? 'gold' : r.isBoss ? 'danger' : 'text'));
  box(ctx, 320, 64, 300, 196);
  drawStyled(ctx, 'POINTS', 330, 72, 'small', 'muted');
  v.table.forEach((r, i) => {
    const y = 90 + i * 30, col = r.out ? 'dim' : r.isPlayer ? 'gold' : r.isBoss ? 'danger' : 'text';
    drawStyled(ctx, r.name, 330, y, 'body', col);
    drawStyled(ctx, r.out ? `${r.car}   OUT FOR THE FINALE` : r.car, 330, y + 14, 'small', r.out ? 'dim' : 'muted');
    drawStyled(ctx, String(r.points), 610, y, 'body', col, { align: 'right' });
  });
  if (v.earned) earnings(ctx, v.earned, v.purse);
  if (v.caption) drawStyled(ctx, v.caption, W / 2, 270, 'small', 'gold', { align: 'center' });
  seriesButtons(ctx, s, a, 290);
  footer(ctx, s, 'LEFT/RIGHT CHOOSE   ENTER PICK   ESC QUIT');
  quitAsk(ctx, s, a);
}

// Under the race result: place money + the wreck bonus, and the purse it all went into. Money is drawn in the menu
// font (the small font has no $).
export const EARN = { x: 30, right: 290, y: 184, rowH: 15 };
function earnings(ctx, e, purse) {
  const E = EARN, row = (i, label, amount, col = 'text') => {
    const y = E.y + 11 + i * E.rowH + (i === 3 ? 4 : 0); // the purse sits under a rule
    drawStyled(ctx, label, E.x, y, 'body', col);
    drawStyled(ctx, money(amount), E.right, y, 'body', col, { align: 'right' });
  };
  drawStyled(ctx, 'YOU EARNED', E.x, E.y, 'small', 'muted');
  row(0, `${PLACE[e.place - 1] ?? ''} PLACE`, e.prize);
  row(1, `${e.wrecks} WRECK${e.wrecks === 1 ? '' : 'S'}`, e.bonus, e.wrecks ? 'text' : 'dim');
  row(2, 'THIS RACE', e.total, 'text');
  ctx.fillStyle = COLOR.panelEdge; ctx.fillRect(E.x, E.y + 12 + 3 * E.rowH, E.right - E.x, 1);
  row(3, 'PURSE', purse, 'gold');
}

// ---------- the series' store, between series races ----------
// Left: the upgrade lines, the ammo, the weapon shelf and a line about the selection. Right: the purse, the car's
// numbers (now, and after the selected buy) and the weapon pickers. Along the bottom: START NEXT RACE, QUIT SERIES.
export const STORE = {
  list: { x: 8, y: 40, w: 404, h: 238 }, side: { x: 420, y: 40, w: 212, h: 238 },
  row: { x: 12, w: 396, h: 18, gap: 19 }, linesY: 54, ammoY: 142, shelfY: 194, infoY: 254,
  col: { name: 18, pips: 136, price: 192, need: 254, needMoney: 280, sell: 342, sellW: 62 },
  tile: { w: 130, h: 27, gap: 3, perRow: 3, rows: 2 },
  side_: { purseY: 52, carY: 86, headY: 100, statY: 110, statH: 10, nowR: 572, nextR: 624, pickY: 204, pickH: 24, pickGap: 26, rivalsY: 262 },
  buttons: { y: 284, h: 30 }, helpY: 322,
};
// The store's own words. Its sign and any of these it renames are the series' (its pack's shop: series/shops.js).
export const STORE_TEXT = {
  purse: 'PURSE', upgrades: 'UPGRADES', ammo: 'AMMO: ONE MORE EVERY LAP', shelf: 'WEAPON SHELF',
  empty: 'NOTHING ON THE SHELF YET', rivals: 'RIVALS ARE UPGRADING TOO', now: 'NOW', next: 'NEXT', need: 'NEED',
  sell: 'SELL BACK', sellShort: 'SELL', max: 'MAX', owned: 'OWNED', start: 'START NEXT RACE', quit: 'QUIT SERIES', gun: 'GUN', drop: 'DROP',
  info: {
    engine: 'TOP SPEED AND ACCELERATION', armor: 'MORE ARMOR: IT TAKES MORE HITS TO WRECK YOU',
    tires: 'GRIP AND TURNING: LESS SLIDING IN THE CORNERS', nitro: 'LONGER BURNS, AND ONE MORE NITRO AT LEVELS 2 AND 4',
    'ammo.forward': 'ONE MORE SHOT OF YOUR GUN EVERY LAP', 'ammo.drop': 'ONE MORE DROP EVERY LAP',
    weapon: 'YOURS FOR THE REST OF THE SERIES. PICK IT AS YOUR', forward: 'YOUR GUN FOR THE NEXT RACE', drop: 'YOUR DROP FOR THE NEXT RACE',
    start: 'WHAT YOU BOUGHT IS FINAL ONCE YOU LEAVE', quit: 'QUIT THE SERIES: THE MONEY AND UPGRADES GO WITH IT',
    thisVisit: 'BOUGHT THIS VISIT: LEFT SELLS IT BACK FOR WHAT YOU PAID', earlier: 'BOUGHT ON AN EARLIER VISIT: IT STAYS',
  },
  help: { buy: 'ENTER BUY', sell: 'ENTER BUY   LEFT SELL BACK', forward: 'LEFT/RIGHT CHANGE GUN', drop: 'LEFT/RIGHT CHANGE DROP', start: 'ENTER TO RACE', quit: 'ENTER TO QUIT' },
  footer: 'UP/DOWN CHOOSE   ENTER BUY   LEFT SELL BACK   ESC QUIT',
};
const T = STORE_TEXT;
export const itemName = (st, id) => (LINES.includes(id) ? ECONOMY.lines[id].name : id.startsWith('ammo.') ? ECONOMY.ammo[id.slice(5)].name : st.registry[id.slice(7)]?.name ?? id);
const weaponName = (st, k) => st.registry[k]?.name ?? WEAPONS[k]?.name ?? k.toUpperCase();
// A name cut to fit its box (registry names are not ours to keep short).
export const fitText = (str, w, style) => { let t = String(str); while (t.length > 1 && styledWidth(t, style) > w) t = t.slice(0, -1); return t; };

function pips(ctx, x, y, have, n, fresh) { // owned levels filled; the ones bought on this visit in amber
  for (let p = 0; p < n; p++) {
    ctx.fillStyle = p < have ? (p >= have - fresh ? COLOR.amber : COLOR.gold) : COLOR.barBack;
    ctx.fillRect(x + p * 12, y, 9, 7);
    if (p >= have) { ctx.fillStyle = COLOR.panelEdge; ctx.fillRect(x + p * 12, y, 9, 1); ctx.fillRect(x + p * 12, y + 6, 9, 1); }
  }
}

function sellButton(ctx, a, x, y, w, h, label, i) {
  box(ctx, x, y, w, h, COLOR.emberDeep, COLOR.amber);
  drawStyled(ctx, label, x + w / 2, y + ((h - 7) >> 1), 'small', 'amber', { align: 'center' });
  hit(a, x, y, w, h, { a: 'select', i, then: 'left' });
}

// One buyable row: name, pips, the next price (or MAX / OWNED), the shortfall when it is too dear, SELL BACK.
function storeRow(ctx, s, a, id, i, y) {
  const st = s.store, g = st.garage, R = STORE.row, C = STORE.col, on = storeRows(s)[st.idx] === id;
  const price = priceOf(g, id, st.registry), broke = price !== null && price > g.purse, line = LINES.includes(id);
  if (on) { ctx.fillStyle = blink(s.t, 3) ? COLOR.rowHi : COLOR.rowHiDim; ctx.fillRect(R.x, y, R.w, R.h); }
  hit(a, R.x, y, R.w, R.h, { a: 'select', i });
  drawStyled(ctx, shopFor(s.series?.seriesKey).lines?.[id] ?? itemName(st, id), C.name, y + 4, 'body', broke ? 'dim' : on ? 'gold' : 'text'); // Series 2 renames the lines
  const fresh = g.visit?.filter(v => v.id === id).length ?? 0;
  if (line) pips(ctx, C.pips, y + 5, g.levels[id], MAX_LEVEL, fresh);
  else pips(ctx, C.pips, y + 5, g.ammo[id.slice(5)] ? 1 : 0, 1, fresh);
  if (price === null) drawStyled(ctx, line ? T.max : T.owned, C.price, y + 4, 'body', 'ok');
  else drawStyled(ctx, money(price), C.price, y + 4, 'body', broke ? 'dim' : on ? 'gold' : 'text');
  if (broke) { drawStyled(ctx, T.need, C.need, y + 6, 'small', 'danger'); drawStyled(ctx, money(price - g.purse), C.needMoney, y + 4, 'body', 'danger'); }
  if (canSellBack(g, id)) sellButton(ctx, a, C.sell, y + 2, C.sellW, 14, T.sell, i);
}

// The shelf: every store weapon as a tile: its icon (as big as the ride step's), name, slot, and price or OWNED.
function shelfTile(ctx, s, a, id, i, x, y) {
  const st = s.store, g = st.garage, K = STORE.tile, on = storeRows(s)[st.idx] === id, key = id.slice(7);
  const price = priceOf(g, id, st.registry), broke = price !== null && price > g.purse;
  box(ctx, x, y, K.w, K.h, on ? (blink(s.t, 3) ? COLOR.rowHi : COLOR.rowHiDim) : COLOR.panelSoft, on ? COLOR.gold : COLOR.panelEdge);
  hit(a, x, y, K.w, K.h, { a: 'select', i });
  drawIcon(ctx, key, x + 4, y + 4, 2);
  const slot = st.registry[key]?.slot === 'drop' ? T.drop : T.gun, slotW = styledWidth(slot, 'small');
  drawStyled(ctx, slot, x + K.w - 4, y + 4, 'small', 'muted', { align: 'right' });
  drawStyled(ctx, fitText(weaponName(st, key), K.w - 34 - slotW, 'small'), x + 26, y + 4, 'small', broke ? 'dim' : on ? 'gold' : 'text');
  if (price === null) drawStyled(ctx, T.owned, x + 26, y + 16, 'small', 'ok');
  else drawStyled(ctx, money(price), x + 26, y + 14, 'body', broke ? 'danger' : 'text');
  if (canSellBack(g, id)) sellButton(ctx, a, x + K.w - 36, y + 14, 33, 11, T.sellShort, i);
}
// The page of the shelf on show: the one holding the selection, so a long shelf never hides what is selected.
export function shelfPage(s) {
  const shelf = storeRows(s).filter(id => id.startsWith('weapon.')), K = STORE.tile, per = K.perRow * K.rows;
  const at = shelf.indexOf(storeRows(s)[s.store.idx]), page = at < 0 ? 0 : Math.floor(at / per);
  return { tiles: shelf.slice(page * per, page * per + per), more: shelf.length > per, page, pages: Math.ceil(shelf.length / per) };
}

// A weapon picker, like the ride step's: a tap cycles it, the arrows go either way.
function storePicker(ctx, s, a, slot, i, y) {
  const st = s.store, S = STORE.side, P = STORE.side_, on = storeRows(s)[st.idx] === slot, w = s.loadout[slot];
  box(ctx, S.x + 4, y, S.w - 8, P.pickH, on ? (blink(s.t, 3) ? COLOR.rowHi : COLOR.rowHiDim) : COLOR.panelSoft, on ? COLOR.gold : COLOR.panelEdge);
  hit(a, S.x + 4, y, S.w - 8, P.pickH, { a: 'select', i });
  drawStyled(ctx, slot === 'forward' ? T.gun : T.drop, 428, y + 9, 'small', 'muted');
  drawStyled(ctx, '<', 456, y + 7, 'body', on ? 'accent' : 'dim');
  drawIcon(ctx, w, 467, y + 3, 2); // the ride step's icon size, as on the shelf
  drawStyled(ctx, fitText(weaponName(st, w), 124, 'body'), 489, y + 7, 'body', on ? 'gold' : 'text');
  drawStyled(ctx, '>', 618, y + 7, 'body', on ? 'accent' : 'dim');
  hit(a, 450, y, 18, P.pickH, { a: 'select', i, then: 'left' });
  hit(a, 610, y, 20, P.pickH, { a: 'select', i, then: 'right' });
}

// Two short lines about the selection: what it does, and whether it can still be sold back.
export function storeInfo(s) {
  const st = s.store, g = st.garage, id = storeRows(s)[st.idx];
  if (id.startsWith('weapon.')) {
    const k = id.slice(7), what = WEAPON_INFO[k];
    return [what ? `${weaponName(st, k)}: ${what}` : weaponName(st, k), canSellBack(g, id) ? T.info.thisVisit : `${T.info.weapon} ${st.registry[k]?.slot === 'drop' ? 'DROP' : 'GUN'}`];
  }
  if (id === 'forward' || id === 'drop') return [T.info[id], WEAPON_INFO[s.loadout[id]] ?? ''];
  if (id === 'start' || id === 'quit') return [T.info[id], ''];
  const owned = LINES.includes(id) ? g.levels[id] > 0 : g.ammo[id.slice(5)];
  return [T.info[id], canSellBack(g, id) ? T.info.thisVisit : owned ? T.info.earlier : ''];
}

function drawStore(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  const st = s.store, g = st.garage, L = STORE.list, S = STORE.side, P = STORE.side_, rows = storeRows(s), item = rows[st.idx];
  if (!s.captionOn) flameText(ctx, shopFor(s.series?.seriesKey).title, W / 2, 8, 4, s.t); // the series' own shop sign

  // the left: upgrades, ammo, the shelf, and a line about the selection
  box(ctx, L.x, L.y, L.w, L.h);
  drawStyled(ctx, T.upgrades, 16, L.y + 4, 'small', 'muted');
  if (st.nextTrack) drawStyled(ctx, `NEXT: ${st.nextTrack}`, L.x + L.w - 8, L.y + 4, 'small', 'gold', { align: 'right' });
  LINES.forEach((id, n) => storeRow(ctx, s, a, id, rows.indexOf(id), STORE.linesY + n * STORE.row.gap));
  drawStyled(ctx, T.ammo, 16, STORE.ammoY - 9, 'small', 'muted');
  ['ammo.forward', 'ammo.drop'].forEach((id, n) => storeRow(ctx, s, a, id, rows.indexOf(id), STORE.ammoY + n * STORE.row.gap));
  drawStyled(ctx, shopFor(s.series?.seriesKey).words?.shelf ?? T.shelf, 16, STORE.shelfY - 10, 'small', 'muted');
  const shelf = shelfPage(s), K = STORE.tile;
  if (!shelf.tiles.length) drawStyled(ctx, T.empty, 16, STORE.shelfY + 4, 'small', 'dim');
  if (shelf.more) drawStyled(ctx, `${shelf.page + 1}/${shelf.pages}`, L.x + L.w - 8, STORE.shelfY - 10, 'small', 'muted', { align: 'right' }); // more than fits: UP/DOWN pages through
  shelf.tiles.forEach((id, n) => shelfTile(ctx, s, a, id, rows.indexOf(id), STORE.row.x + (n % K.perRow) * (K.w + K.gap), STORE.shelfY + Math.floor(n / K.perRow) * (K.h + 2)));
  storeInfo(s).forEach((l, n) => { if (l) drawStyled(ctx, wrap(l, L.w - 16)[0], 16, STORE.infoY + n * 10, 'small', n ? 'salmon' : 'text'); });

  // the right: the purse, the car's numbers now and after the selected buy, the weapons
  box(ctx, S.x, S.y, S.w, S.h);
  drawStyled(ctx, T.purse, 428, S.y + 4, 'small', 'muted');
  drawStyled(ctx, money(st.shown), S.x + S.w - 8, P.purseY, 'display', 'gold', { align: 'right' });
  drawStyled(ctx, vehicleStats(st.vehicle)?.name ?? '', 428, P.carY, 'body', 'text');
  drawStyled(ctx, (driverDef(st.driver)?.short ?? '').toUpperCase(), P.nextR, P.carY + 2, 'small', 'muted', { align: 'right' });
  const lines = statLines(st.vehicle, st.driver, g, item, st.registry);
  drawStyled(ctx, T.now, P.nowR, P.headY, 'small', 'dim', { align: 'right' });
  if (lines.some(l => l.next)) drawStyled(ctx, T.next, P.nextR, P.headY, 'small', 'dim', { align: 'right' });
  lines.forEach((l, n) => {
    const y = P.statY + n * P.statH;
    drawStyled(ctx, l.label, 428, y, 'small', l.next ? 'text' : 'muted');
    drawStyled(ctx, l.now, P.nowR, y, 'small', 'text', { align: 'right' });
    if (l.next) { drawStyled(ctx, '>', P.nowR + 7, y, 'small', 'accent'); drawStyled(ctx, l.next, P.nextR, y, 'small', 'ok', { align: 'right' }); }
  });
  ['forward', 'drop'].forEach((slot, n) => storePicker(ctx, s, a, slot, rows.indexOf(slot), P.pickY + n * P.pickGap));
  if (st.rivalsUpgrading) drawStyled(ctx, T.rivals, S.x + S.w / 2, P.rivalsY, 'small', 'salmon', { align: 'center' });

  // leave: race on, or quit (with the are-you-sure)
  const B = STORE.buttons;
  button(ctx, a, s, L.x, B.y, L.w, B.h, T.start, item === 'start', { a: 'select', i: rows.indexOf('start') }, 'heading');
  button(ctx, a, s, S.x, B.y, S.w, B.h, T.quit, item === 'quit', { a: 'select', i: rows.indexOf('quit') });
  const help = ['forward', 'drop', 'start', 'quit'].includes(item) ? T.help[item] : canSellBack(g, item) ? T.help.sell : T.help.buy;
  if (!s.touch && !s.flash) drawStyled(ctx, hint(s, help), W / 2, STORE.helpY, 'small', 'text', { align: 'center' }); // a toast (NEED $X MORE) sits here
  footer(ctx, s, T.footer);
  quitAsk(ctx, s, a);
}

// The boss of the series on the screen (the view's boss: his driver key), from his pack; the first series' when none.
const bossHere = s => (packOfBoss(s.series?.boss) ?? PACKS[0]).boss;

function drawChampion(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  flameText(ctx, 'SERIES CHAMPION', W / 2, 24, 6, s.t);
  box(ctx, 120, 80, 400, 64);
  drawStyled(ctx, 'UNLOCKED', W / 2, 88, 'small', 'muted', { align: 'center' });
  const boss = bossHere(s), next = nextSeries(s); // the series' boss (its pack); a LOCKED next series: COMING SOON
  drawStyled(ctx, boss.screen.champion, W / 2, 102, 'body', 'gold', { align: 'center' });
  drawStyled(ctx, 'ARE ON YOUR SELECT SCREENS', W / 2, 122, 'small', 'text', { align: 'center' });
  box(ctx, 220, 152, 200, 120, COLOR.portraitBack, COLOR.panelEdge); // the next boss, in silhouette
  ctx.fillStyle = COLOR.shadow;
  ctx.beginPath(); ctx.ellipse(320, 196, 34, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(278, 222, 84, 46);
  drawStyled(ctx, '?', 320, 186, 'heading', 'dim', { align: 'center' });
  drawStyled(ctx, next ? `NEXT: ${next.name} - PICK IT ON THE TITLE SCREEN` : 'NEXT SERIES - COMING SOON', W / 2, 278, 'small', 'amber', { align: 'center' });
  seriesButtons(ctx, s, a, 296);
}

function drawBeaten(ctx, s, a) {
  a.lava.draw(ctx, s.t, 2);
  const boss = bossHere(s); // the series' boss (its pack)
  flameText(ctx, boss.screen.wins, W / 2, 20, 5, s.t);
  const talk = Math.floor(s.t * 4.5) % 2, p = a.portrait(boss.driver.key, blink(s.t, 0.5) ? 2 + talk : 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(p.canvas, Math.round(W / 2 - p.canvas.width), Math.round(232 - p.canvas.height * 2), p.canvas.width * 2, p.canvas.height * 2);
  drawStyled(ctx, boss.screen.beaten[0], W / 2, 246, 'body', 'text', { align: 'center' });
  drawStyled(ctx, boss.screen.beaten[1], W / 2, 266, 'small', 'muted', { align: 'center' });
  seriesButtons(ctx, s, a, 290);
  quitAsk(ctx, s, a);
}

export function drawScreen(ctx, s, assets, dt = 1 / 60) {
  // the ride on the pedestal and its neighbours bake in the background from the title on (ui/showcase.js ahead)
  if (s.screen === 'title' || s.screen === 'select') assets.showcase?.ahead?.(vehicleList(s), s.select.vehicleIdx);
  if (s.screen === 'gate') drawGate(ctx, s, assets);
  else if (s.screen === 'intro') { ctx.fillStyle = COLOR.introBg; ctx.fillRect(0, 0, W, H); assets.introPlayer?.draw(ctx, s.intro, s.t); hit(assets, 0, 0, W, H, { a: 'ok' }); }
  else if (s.screen === 'title') drawTitle(ctx, s, assets);
  else if (s.screen === 'options') drawOptions(ctx, s, assets);
  else if (s.screen === 'name') drawName(ctx, s, assets);
  else if (s.screen === 'join') drawJoin(ctx, s, assets);
  else if (s.screen === 'lobby') drawLobby(ctx, s, assets);
  else if (s.screen === 'select') drawSelect(ctx, s, assets, dt);
  else if (s.screen === 'vs' || s.screen === 'race') drawVs(ctx, s, assets);
  else if (s.screen === 'standings') drawStandings(ctx, s, assets);
  else if (s.screen === 'store') drawStore(ctx, s, assets);
  else if (s.screen === 'champion') drawChampion(ctx, s, assets);
  else if (s.screen === 'beaten') drawBeaten(ctx, s, assets);
  if (s.flash) {
    const w = styledWidth(s.flash.text, 'body') + 16;
    box(ctx, (W - w) / 2, LAYOUT.toast.y, w, LAYOUT.toast.h, COLOR.toast, COLOR.accent);
    drawStyled(ctx, s.flash.text, W / 2, LAYOUT.toast.y + 6, 'body', 'gold', { align: 'center' });
  }
}

// The caption strip for whatever the announcer is saying, word-wrapped. x/w place it (the race keeps it clear
// of the HUD in the bottom-left corner).
// who: the speaker's name on the strip (a boss has his say before the finale; everything else is Mel).
export function drawCaption(ctx, text, alpha = 1, { x = LAYOUT.caption.x, w = LAYOUT.caption.w, top = null, who = 'MEL' } = {}) {
  if (!text) return;
  const indent = Math.max(34, styledWidth(`${who}:`, 'small') + 11); // (MEL: keeps its 34)
  const words = text.toUpperCase().split(' '), lines = [''];
  for (const wd of words) { const cur = lines[lines.length - 1]; if (styledWidth(`${cur} ${wd}`, 'small') > w - indent - 12 && cur) lines.push(wd); else lines[lines.length - 1] = cur ? `${cur} ${wd}` : wd; }
  const h = 8 + lines.length * 10, y = top ?? H - LAYOUT.caption.bottomGap - h;
  ctx.globalAlpha = alpha;
  box(ctx, x, y, w, h, tint('black', 0.8), COLOR.amber);
  drawStyled(ctx, `${who}:`, x + 6, y + 5, 'small', 'amber', { shadow: null });
  lines.forEach((l, i) => drawStyled(ctx, l, x + indent, y + 5 + i * 10, 'small', 'white'));
  ctx.globalAlpha = 1;
}
