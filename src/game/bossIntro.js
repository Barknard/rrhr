// King Cinder has his say before the finale. Offline, with him on the grid, he speaks first: one of his recorded
// lines, captioned under his name, his talking portrait where the HUD keeps the driver's, while the camera holds on
// his Slaghog; then Mel announces him and the camera tours the course, as before; then the countdown. The order
// lives in introHold.js (the boss phases); this module picks his line, plays it and draws him talking.
// His lines: assets/audio/boss/kingCinder/manifest.json [{ id, text, file, seconds }], written by
// `node tools/elevenlabs.mjs boss` from docs/audio/king-cinder-lines.md (the entries with a `line` are his
// transmission lines, ui/transmissionVoice.js's, not these).
// KING_ON_GRID: the one switch for his line on the grid. Off (2026-12-01): he says one of these in the finale's
// transmission instead, right before the race, so the race starts as before today (Mel's boss line and the tour, then
// the countdown). On: he also has his say on the grid first, as below.
export const KING_ON_GRID = false;
import { createIntroHold, hearBoss, bossSpeaking } from './introHold.js';
import { TIMING, LAYOUT } from '../ui/theme.js';
import { VIEW_H } from './camera.js';

const MANIFEST = 'assets/audio/boss/kingCinder/manifest.json';
const KING_BAG = 'rrhr.kingCinder.bag';
export const BOSS_DRIVER = 'kingCinder';

// The shuffle bag, as Mel's (announcer.js): every line once, in a random order, before any comes round again, and a
// new round never opens with the line that closed the last. bag: { order, pos, last } or anything else (a fresh
// one). Pure: -> { index, bag } (the bag to keep).
const validBag = (b, n) => !!b && Array.isArray(b.order) && b.order.length === n && Number.isInteger(b.pos) && b.pos >= 0 &&
  b.pos <= n && [...b.order].sort((x, y) => x - y).every((v, i) => v === i);
export function nextFromBag(n, bag, rng = Math.random) {
  let b = validBag(bag, n) ? { ...bag, order: [...bag.order] } : { order: null, pos: n, last: bag?.last ?? -1 };
  if (b.pos >= n) {
    const order = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (n > 1 && order[0] === b.last) [order[0], order[1]] = [order[1], order[0]];
    b = { order, pos: 0, last: b.last };
  }
  const index = b.order[b.pos];
  return { index, bag: { ...b, pos: b.pos + 1, last: index } };
}

// A transmission's written lines, drawn (Eddie 2026-12-01: "rotate the saying so all are used"). The same bag, over
// a pool of line keys (['intro1', 'intro2', ...]: a family's lines, or the ones recorded for the player's driver),
// n lines for one transmission's n head shots: every line once before any comes again, and never the same line twice
// in one transmission (a new round that would repeat one already drawn takes the next unsaid one of that round
// instead). kept: { pool, order, pos, last } or anything else; a different pool (a line recorded since) starts a fresh
// round that does not open with the last line said. Pure: -> { keys, kept } (the bag to keep).
export function drawKeys(pool, n, kept, rng = Math.random) {
  const same = Array.isArray(kept?.pool) && kept.pool.length === pool.length && kept.pool.every((k, i) => k === pool[i]);
  let b = same ? kept : { last: pool.indexOf(Array.isArray(kept?.pool) ? kept.pool[kept.last] : undefined) };
  const used = new Set();
  for (let k = 0; k < Math.min(n, pool.length); k++) {
    const pick = nextFromBag(pool.length, b, rng);
    b = pick.bag;
    if (used.has(pick.index)) { // (only when this transmission opened a new round)
      const j = b.order.findIndex((v, p) => p >= b.pos && !used.has(v));
      if (j >= 0) { [b.order[b.pos - 1], b.order[j]] = [b.order[j], b.order[b.pos - 1]]; b.last = b.order[b.pos - 1]; }
    }
    used.add(b.last);
  }
  return { keys: [...used].map(i => pool[i]), kept: { pool: [...pool], order: b.order, pos: b.pos, last: b.last } };
}
// The bags, one per line family, kept in storage (rrhr.lines.<family>) so a reload does not start a family over.
//   peek(family, pool, n) -> { keys, keep() }: keep() stores the bag once the lines are really used.
export function createLineDraw({ storage = globalThis.localStorage ?? null, rng = Math.random } = {}) {
  const KEY = family => `rrhr.lines.${family}`;
  return {
    peek(family, pool, n) {
      let kept = null;
      try { kept = JSON.parse(storage?.getItem(KEY(family)) ?? 'null'); } catch { /* none kept */ }
      const d = drawKeys(pool, n, kept, rng);
      return { keys: d.keys, keep: () => { try { storage?.setItem(KEY(family), JSON.stringify(d.kept)); } catch { /* not kept */ } } };
    },
  };
}

const fetchManifest = (url = MANIFEST) => () => fetch(url).then(r => {
  if (!r.ok) throw new Error(`boss manifest ${url}: ${r.status}`);
  return r.json();
});

// His lines for the session: the manifest loads once (if it fails he has nothing to say, and Mel goes first as
// in any other race); the bag is kept in storage so a reload does not start him over.
// boss: another series' boss (his own folder, assets/audio/boss/<boss>/, and his own bag); King Cinder's by default.
export function createBossLines({ boss = BOSS_DRIVER, load = fetchManifest(boss === BOSS_DRIVER ? MANIFEST : `assets/audio/boss/${boss}/manifest.json`), storage = globalThis.localStorage ?? null, rng = Math.random } = {}) {
  const BAG_KEY = boss === BOSS_DRIVER ? KING_BAG : `rrhr.${boss}.bag`;
  let lines = null, loading = null;
  const ready = () => (loading ??= (async () => {
    try { const m = await load(); lines = Array.isArray(m) ? m.filter(l => l?.file && l?.text && !l.line).map(l => (l.stale ? { ...l, file: null } : l)) : []; } catch { lines = []; } // stale: a rewritten line, its words with no take
  })());
  return {
    async next() { // -> { id, text, file, seconds } or null
      await ready();
      if (!lines.length) return null;
      let bag = null;
      try { bag = JSON.parse(storage?.getItem(BAG_KEY) ?? 'null'); } catch { /* none kept */ }
      const pick = nextFromBag(lines.length, bag, rng);
      try { storage?.setItem(BAG_KEY, JSON.stringify(pick.bag)); } catch { /* not kept */ }
      return lines[pick.index];
    },
  };
}

// The finale's start, offline: -> the hold main.js steps (createIntroHold's, in its boss phase). He goes first:
//   lines     createBossLines()
//   audio     the player (audioPlayer.js): his clip plays on the voice bus, so the voice volume applies
//   settings  () -> { voice, captions } (the OPTIONS switches): voice off, his caption gets its reading time instead
//   hush      () silences whoever was talking on the way in (Mel on the VS screen)
//   then      () starts Mel's intro and the tour, on this same hold (main.js's melIntro), when he is done
//   onGrid    KING_ON_GRID unless given. Off: no hold of his (null), nothing hushed, and then() runs straight after
//             this returns, so the race starts as any boss race did before (Mel's intro on a hold of its own)
export function kingCinderFirst({ track, car, boss, lines, audio, settings, hush, then, onGrid = KING_ON_GRID }) {
  if (!onGrid) { Promise.resolve().then(then); return null; }
  const hold = createIntroHold({ track, car, boss });
  hush();
  hearBoss(hold, async onStart => {
    const line = await lines.next();
    if (!line || !bossSpeaking(hold)) return; // nothing recorded (or skipped meanwhile): straight to Mel
    hold.bossLine = line;
    const { voice, captions } = settings();
    if (!voice || !line.file) { hold.bossRead = captions ? readSecs(line.text) : 0; return; }
    await audio.playSequence([line.file], { onStart });
  }, then);
  return hold;
}
const readSecs = text => text.split(/\s+/).length / TIMING.readWordsPerSec + TIMING.readPadSecs; // (frontEnd's caption time)

// While he talks: his talking portrait (2x, as on his KING CINDER WINS screen) standing just left of the caption
// strip, in the HUD's portrait corner (the tour hides the HUD), and his words on the strip under his name.
// drawCaption: drawScreens.js's; portrait(key, frame) -> { canvas }; place: the strip's { x, w } in the race.
// t: game time, for the jaw (frames 2/3 open, 0/1 shut) and the glowing seams (odd frames).
export const BOSS_PORTRAIT_SCALE = 2;
export function drawBossTalking(ctx, hold, t, { portrait, drawCaption, place, captions = true }) {
  if (!bossSpeaking(hold) || !hold.bossLine) return;
  const flap = hold.bossTalking || hold.phase === 'bossRead' ? Math.floor(hold.bossT * 9) % 2 === 0 : false;
  const p = portrait(BOSS_DRIVER, (flap ? 2 : 0) + (Math.floor(t * 2.5) % 2));
  if (p?.canvas) {
    const k = BOSS_PORTRAIT_SCALE, w = p.canvas.width * k, h = p.canvas.height * k;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(p.canvas, Math.round(place.x - 4 - w), Math.round(VIEW_H - LAYOUT.caption.bottomGap + 4 - h), w, h);
  }
  if (captions) drawCaption(ctx, hold.bossLine.text, 1, { ...place, who: 'KING CINDER' });
}
