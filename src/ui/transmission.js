// The C&C-style transmission: King Cinder's briefing, played as pre-rendered "video" on a CRT. The timelines and
// transmissionAt are pure; drawTransmission is the browser side. The integrator supplies the pictures:
//   assets.flyover(ctx, secs)       draws the Slag Pit flyover (640x360) for the title card
//   assets.ride(ctx, secs)          draws the Slaghog turntable (640x360)
//   assets.portrait(key, frame)     a baked portrait: a canvas, or { canvas, ox, oy }. kingCinder frames 0/1 idle, 2/3 talk
//   assets.name                     the player's driver, for {name}
//   assets.makeCanvas(w, h)         optional; defaults to document.createElement('canvas')
// Purely visual: Math.random is never used, the noise is a hash of the time, so the race stays deterministic.
// He speaks his head shots in his own voice (createTransmissionRun below; transmissionVoice.js in the browser): a
// head shot then lasts as long as he talks, his words type out as he says them, and his jaw moves only while his
// voice sounds. With the voice off, or a recording that will not play, the fixed timeline below is the timing.
import { LINES } from '../audio/lines.js';
import { drawText, textWidth } from './uiFont.js';
import { TEXT, COLOR, rgba, tint } from './theme.js';

const W = 640, H = 360, BAR = 24; // the letterbox: black bars top and bottom
const LO_W = W / 2, LO_H = H / 2; // the "video" resolution: posterised and dithered, then doubled
const TYPE_CPS = 30, JAW_HZ = 9; // typewriter speed; the jaw flaps at JAW_HZ / 2 open-shut cycles a second
const BOOT_STATIC = 0.5, CUT_STATIC = 0.12; // the static burst at the start, and the flicker at each shot change
const LEVELS = 6; // colour levels per channel after posterising

const say = line => line.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(); // drop the ElevenLabs tags

// His spoken head lines, tags and all (the tags go to ElevenLabs, never on screen). `node tools/elevenlabs.mjs boss`
// records each in his voice, one whole take per driver: assets/audio/boss/kingCinder/tx_<key>_<driver>.mp3.
export const CINDER_SAYS = { intro1: LINES.cinder_intro[0], intro6: LINES.cinder_intro[5], taunt1: LINES.cinder_taunt[0] };

export const TRANSMISSIONS = {
  seriesIntro: [
    { at: 0, shot: 'boot', text: 'INCOMING TRANSMISSION...' },
    { at: 1.4, shot: 'boot', text: 'SIGNAL ACQUIRED' },
    { at: 2.4, shot: 'title', text: 'THE SLAG CIRCUIT' },
    { at: 6.4, shot: 'head', says: 'intro1', text: say(CINDER_SAYS.intro1) },
    { at: 10.6, shot: 'head', says: 'intro6', text: say(CINDER_SAYS.intro6) },
    { at: 14.8, shot: 'ride', text: 'THREAT LEVEL: MOLTEN' },
    { at: 18.4, shot: 'end', text: 'TRANSMISSION ENDS' },
    { at: 20, shot: 'end' }, // the static cut; the transmission is over
  ],
  finaleTaunt: [
    { at: 0, shot: 'boot', text: 'INCOMING TRANSMISSION...' },
    { at: 0.8, shot: 'head', says: 'taunt1', text: say(CINDER_SAYS.taunt1) },
    { at: 4.6, shot: 'ride', text: 'THREAT LEVEL: MOLTEN' },
    { at: 6.8, shot: 'end', text: 'TRANSMISSION ENDS' },
    { at: 8, shot: 'end' },
  ],
};
// The transmissions that also carry one of his ten recorded lines (bossIntro.js createBossLines): a second head shot
// right after his written one.
export const WITH_BOSS_LINE = new Set(['finaleTaunt']);

// Where a transmission is at time t (seconds) on its fixed timeline: the shot, its full text ({name} filled in), the
// part typed so far, whether King Cinder's jaw is open, the seconds into this beat, and whether it has finished.
export function transmissionAt(script, t, name = 'DRIVER') {
  let i = 0;
  while (i + 1 < script.length && script[i + 1].at <= t) i++;
  const beat = script[i], since = Math.max(0, t - beat.at);
  const text = (beat.text ?? '').replaceAll('{name}', name);
  const typed = text.slice(0, Math.floor(since * TYPE_CPS));
  const typing = typed.length < text.length;
  const jawOpen = beat.shot === 'head' && typing && Math.floor(since * JAW_HZ) % 2 === 0;
  return { shot: beat.shot, text, typed, jawOpen, since, index: i, done: i === script.length - 1 && t >= beat.at };
}

// ---- his voice ----
// A recording's loudness, for the jaw and the typing: 50 ms windows, each sounding or not. Pure.
//   samples: the decoded mono samples; offset: where playback starts in the file (audioPlayer.js speechSpan skips the
//   quiet a recording opens with). -> { step, offset, on: [0|1 per window], cum: [sounding windows before k], last }
export const ENV_STEP = 0.05, VOICE_LEAD = 0.02; // (audioPlayer.js starts a voice line VOICE_LEAD after scheduling it)
const SOUNDING = 0.05; // a window sounds when its loudness is over this share of the line's loudest (measured on his
// 34 takes: the last such window ends within ~0.15 s of his last audible sound; at 0.12, up to 0.5 s early)
export function envelopeOf(samples, sampleRate, offset = 0) {
  const n = Math.max(1, Math.round(sampleRate * ENV_STEP)), rms = [];
  for (let i = 0; i < samples.length; i += n) {
    let s = 0;
    const end = Math.min(samples.length, i + n);
    for (let k = i; k < end; k++) s += samples[k] * samples[k];
    rms.push(Math.sqrt(s / Math.max(1, end - i)));
  }
  const peak = rms.reduce((a, v) => Math.max(a, v), 1e-6), on = rms.map(v => (v > peak * SOUNDING && v > 0.005 ? 1 : 0)), cum = [0];
  on.forEach(v => cum.push(cum[cum.length - 1] + v));
  return { step: ENV_STEP, offset, on, cum, last: on.lastIndexOf(1) };
}
// His voice f seconds into the file: sounding? And the share of his sounding time already said (the typing).
export const soundingAt = (env, f) => { const k = Math.floor(f / env.step); return k >= 0 && k < env.on.length && env.on[k] === 1; };
export function saidShare(env, f) {
  const total = env.cum[env.cum.length - 1];
  if (!total) return 1;
  const k = Math.floor(f / env.step);
  if (k < 0) return 0;
  if (k >= env.on.length) return 1;
  return Math.min(1, (env.cum[k] + env.on[k] * (f / env.step - k)) / total);
}

// His words, timed (Eddie 2026-12-01: "the first word of king cinders talk appear before he speaks"): a share of his
// loudness cannot know which word he is on (a slow first word, a sigh before it), so a recording with word timings
// types by them. words.json beside his manifest (tools/elevenlabs.mjs boss align: forced alignment of his own takes)
// holds, per recording, [[word, start, end]] in seconds into the file.
//   wordPlan(text, words) -> the words laid on the text on screen ([{ a: where it starts, core: its letters (the
//   punctuation after them waits for the word's end), next: where the next word starts, s, e }]), or null when they
//   are not the same words in the same order (then the loudness types it, as before).
const norm = w => w.toLowerCase().replace(/[^a-z0-9]/g, '');
export function wordPlan(text, words) {
  if (!Array.isArray(words) || !words.length) return null;
  const toks = [...text.matchAll(/\S+/g)];
  if (toks.length !== words.length) return null;
  const plan = [];
  for (let i = 0; i < toks.length; i++) {
    const [w, s, e] = words[i], tok = toks[i][0];
    if (norm(tok) !== norm(String(w)) || !(s >= 0) || !(e >= s) || (i && s < plan[i - 1].s)) return null;
    plan.push({ a: toks[i].index, core: tok.replace(/[^a-z0-9]+$/i, '').length, next: i + 1 < toks.length ? toks[i + 1].index : text.length, s, e });
  }
  return plan;
}
// How much of the text is on screen f seconds into his recording: nothing of a word before he starts it; its letters
// over its own length (the first as he starts it, the last before he finishes); its punctuation and the space after
// when he ends it; nothing new in a pause, a sigh or a laugh; all of it once his last word ends.
export function typedByWords(plan, f) {
  let i = -1;
  while (i + 1 < plan.length && plan[i + 1].s <= f) i++;
  if (i < 0) return 0;
  const w = plan[i];
  if (f >= w.e) return w.next;
  return w.a + Math.min(w.core, 1 + Math.floor(((f - w.s) / Math.max(1e-6, w.e - w.s)) * w.core));
}
// The sound leaves the speakers later than the audio clock says: the voice's latency() (the context's base and output
// latency, where the browser reports them) and WORD_LAG more, so the words come a hair late, never early.
export const WORD_LAG = 0.03;

// One transmission as it plays, with or without his voice. Pure: main.js steps it with game time.
//   script   TRANSMISSIONS[name]
//   name     the player's driver for {name}; driver: its key, for his recordings
//   voice    null (voice off), or { play(beat, driver, onStart) -> a promise that settles when his line is over, cut
//            or not playable (onStart(secs): it sounds now, for secs), stop(), envelope(beat, driver) -> envelopeOf
//            or null (not decoded yet: the jaw flaps and the words type evenly over his line instead), now() (optional)
//            -> seconds on a real clock, so the words and the jaw follow his voice even when a long frame is clamped,
//            words(beat, driver) (optional) -> that recording's timed words (wordPlan: the words type by them; none,
//            or not the words on screen: by the loudness), latency() (optional) -> seconds the sound reaches the
//            speakers after the clock }
//   extra    a promise of one of his ten lines ({ id, text, file }), or null: a second head shot after his written
//            one, if it arrives before that shot is over
// A head shot with his voice lasts until his line is over plus VOICE_BEAT (never cut mid-word); every later shot
// moves with it. Without his voice a shot keeps its fixed length and the words type at TYPE_CPS, as before.
export const VOICE_BEAT = 0.7;  // s: the head shot holds this long after his last word
export const VOICE_WAIT = 1.5;  // s: his line has not started by now (it will not load): the shot plays as text
export const VOICE_GRACE = 1.5; // s: his line ran this long past its length without ending: move on regardless
export const EXTRA_HOLD = 1.2;  // s: the extra line's shot, as text: its typing time plus this
export function createTransmissionRun(script, { name = 'DRIVER', driver = null, voice = null, extra = null } = {}) {
  const beats = script.map((b, i) => ({ ...b, dur: i + 1 < script.length ? script[i + 1].at - b.at : 0 }));
  const lastHead = beats.map(b => b.shot).lastIndexOf('head');
  const run = { beats, i: 0, t: 0, time: 0, done: false, v: null, log: [] };
  let token = 0;
  const note = (e, o = {}) => run.log.push({ e, beat: run.i, time: +run.time.toFixed(3), ...o });

  if (extra && lastHead >= 0) {
    Promise.resolve(extra).then(line => {
      if (!line?.text || run.done || run.i > lastHead) return; // too late: that shot is gone
      const text = say(line.text);
      beats.splice(lastHead + 1, 0, { shot: 'head', bag: line.id ?? 'line', file: line.file, text, dur: text.length / TYPE_CPS + EXTRA_HOLD });
    }, () => {});
  }

  function enter() {
    const b = beats[run.i], mine = ++token;
    run.t = 0;
    run.v = null;
    if (run.i === beats.length - 1) { run.done = true; return; }
    if (b.shot !== 'head' || !voice || !(b.says || b.file)) return;
    const v = run.v = { state: 'asked', startT: 0, startNow: 0, secs: 0, endT: 0 };
    const over = () => {
      if (mine !== token) return;
      if (v.state === 'playing') { v.state = 'ended'; v.endT = run.t; note('ended'); } else if (v.state === 'asked') { v.state = 'failed'; note('failed'); }
    };
    note('asked', { line: b.says ?? b.bag });
    Promise.resolve().then(() => voice.play(b, driver, secs => {
      if (mine !== token || v.state !== 'asked') return;
      Object.assign(v, { state: 'playing', startT: run.t, startNow: voice.now?.() ?? 0, secs });
      note('started', { secs: +secs.toFixed(3) });
    })).then(over, over);
  }

  // How long this beat lasts: Infinity while his line runs.
  function length(b, v) {
    if (!v || v.state === 'failed') return b.dur;
    if (v.state === 'asked') {
      if (run.t < VOICE_WAIT) return Infinity;
      token++; voice.stop(); v.state = 'failed'; note('gave up'); // it never started: the fixed timing from here
      return b.dur;
    }
    if (v.state === 'playing') {
      if (run.t < v.startT + v.secs + VOICE_GRACE) return Infinity;
      token++; voice.stop(); v.state = 'ended'; v.endT = run.t; note('cut (no end)');
    }
    return v.endT + VOICE_BEAT; // (from when his voice really ended)
  }

  run.step = dt => {
    if (run.done) return run;
    run.time += dt; run.t += dt;
    for (let guard = 0; !run.done && guard <= beats.length; guard++) {
      const len = length(beats[run.i], run.v);
      if (run.t < len) break;
      const carry = run.t - len;
      run.i++; enter();
      if (!run.done) run.t = carry;
    }
    return run;
  };

  // What to show now, in transmissionAt's shape (plus voiced: his voice drives this shot; bag: the extra line's id).
  run.frame = () => {
    const b = beats[run.i], v = run.v, t = run.t;
    const text = (b.text ?? '').replaceAll('{name}', name);
    let typed = text.slice(0, Math.floor(t * TYPE_CPS));
    let jawOpen = b.shot === 'head' && typed.length < text.length && Math.floor(t * JAW_HZ) % 2 === 0;
    if (v?.state === 'asked') { typed = ''; jawOpen = false; } // a moment while his line loads
    else if (v && (v.state === 'playing' || v.state === 'ended')) {
      const into = voice.now ? voice.now() - v.startNow : t - v.startT, env = voice.envelope?.(b, driver) ?? null;
      const late = Math.max(0, voice.latency?.() ?? 0); // the sound reaches the speakers this much after the clock
      const f = into - VOICE_LEAD - late + (env?.offset ?? 0);
      if (v.plan === undefined) v.plan = wordPlan(text, voice.words?.(b, driver)); // (the words load with his list, before he starts)
      if (v.state === 'ended') typed = text;
      else if (v.plan) typed = text.slice(0, typedByWords(v.plan, f - WORD_LAG)); // (not measured yet: no trim known, so later still)
      else typed = text.slice(0, Math.round((into < 0 ? 0 : env ? saidShare(env, f) : Math.min(1, into / Math.max(0.1, v.secs - 0.1))) * text.length));
      const live = v.state === 'playing' && into >= 0 && (env ? soundingAt(env, f) : into < v.secs - 0.1);
      jawOpen = live && Math.floor(into * JAW_HZ) % 2 === 0;
    }
    return { shot: b.shot, text, typed, jawOpen, since: t, index: run.i, done: run.done, voiced: !!v && v.state !== 'failed', bag: b.bag ?? null };
  };

  // A skip: silence him and cut to the closing static.
  run.skip = () => {
    if (run.done) return;
    token++; voice?.stop();
    note('skipped');
    run.i = beats.length - 1; run.t = 0; run.v = null; run.done = true;
  };

  enter();
  return run;
}

// ---- drawing ----

let buf = null;
function buffers(assets) {
  if (buf) return buf;
  const make = assets.makeCanvas ?? ((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  const src = make(W, H), lo = make(LO_W, LO_H), fringe = make(LO_W, LO_H);
  buf = { src, sctx: src.getContext('2d'), lo, lctx: lo.getContext('2d', { willReadFrequently: true }), fringe, fctx: fringe.getContext('2d') };
  return buf;
}

const hash = (x, y, f) => { // 0..1, stable for a given pixel and frame
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(f, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.5);

function staticAmount(s) {
  if (s.done) return 1;
  if (s.index === 0 && s.since < BOOT_STATIC) return 1 - (s.since / BOOT_STATIC) * 0.7;
  if (s.since < CUT_STATIC) return 0.6;
  return s.shot === 'boot' || s.shot === 'end' ? 0.12 : 0.03;
}

function drawHead(c, s, t, assets) {
  const g = c.createLinearGradient ? c.createLinearGradient(0, 0, 0, H) : null;
  if (g) { g.addColorStop(0, '#1a0806'); g.addColorStop(1, '#4a1408'); c.fillStyle = g; } else c.fillStyle = '#2a0c06';
  c.fillRect(0, 0, W, H);
  const pulse = Math.floor(t * 2.5) % 2; // frames 0/1 (and 2/3) pulse the seams and eyes
  const p = assets.portrait?.('kingCinder', (s.jawOpen ? 2 : 0) + pulse);
  if (!p) return;
  const img = p.canvas ?? p, pw = img.width, ph = img.height, S = 3;
  const x0 = Math.round((W - pw * S) / 2), y0 = Math.round(H - BAR - 40 - ph * S + 20);
  c.imageSmoothingEnabled = false;
  for (let row = 0; row < ph; row += 2) { // heat haze: each strip wobbles sideways a pixel
    const dx = Math.round(Math.sin(t * 5 + row * 0.35)) * S;
    c.drawImage(img, 0, row, pw, 2, x0 + dx, y0 + row * S, pw * S, 2 * S);
  }
  for (let d = 0; d < 6; d++) { // lava drips falling off the jaw and shoulders
    const fall = (t * 0.7 + d * 0.37) % 1, x = x0 + Math.round(pw * S * (0.2 + 0.12 * d));
    c.fillStyle = fall < 0.8 ? COLOR.accent : COLOR.gold;
    c.fillRect(x, y0 + ph * S * 0.55 + fall * ph * S * 0.5, S, S * 2);
  }
  c.fillStyle = rgba(255, 90, 20, 0.05 + 0.04 * pulse); // the glow he gives off
  c.fillRect(0, 0, W, H);
}

function drawScene(c, s, t, assets) {
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  if (s.shot === 'title') assets.flyover?.(c, s.since);
  else if (s.shot === 'ride') { c.fillStyle = '#120808'; c.fillRect(0, 0, W, H); assets.ride?.(c, s.since); }
  else if (s.shot === 'head') drawHead(c, s, t, assets);
}

// Posterise and dither the half-res frame, mixing in static.
function filterVideo(lctx, amount, frame) {
  const img = lctx.getImageData(0, 0, LO_W, LO_H), d = img.data, step = 255 / (LEVELS - 1);
  for (let y = 0, i = 0; y < LO_H; y++) for (let x = 0; x < LO_W; x++, i += 4) {
    const b = BAYER[(y & 3) * 4 + (x & 3)] * step, n = hash(x, y, frame) * 255;
    for (let k = 0; k < 3; k++) {
      const v = d[i + k] + (n - d[i + k]) * amount;
      d[i + k] = Math.round((v + b) / step) * step;
    }
    d[i + 3] = 255;
  }
  lctx.putImageData(img, 0, 0);
}

function wrapWords(text, width, scale) {
  const lines = [];
  let line = '';
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (line && textWidth(next, scale) > width) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawOverlay(ctx, s, t) {
  const blink = Math.floor(t * 3) % 2 === 0, cursor = s.typed.length < s.text.length || blink ? '_' : '';
  if (s.shot === 'boot' || (s.shot === 'end' && s.text)) {
    const sc = TEXT.heading.scale, x = (W - textWidth(s.text, sc)) / 2;
    drawText(ctx, s.typed + cursor, x, H / 2 - 8, COLOR.amber, COLOR.shadow, sc);
  } else if (s.shot === 'title') {
    const sc = TEXT.display.scale, x = (W - textWidth(s.text, sc)) / 2;
    drawText(ctx, s.typed, x, 120, COLOR.gold, COLOR.outline, sc);
    if (s.typed === s.text) drawText(ctx, 'SERIES 1   FOUR RACES   ONE KING', (W - textWidth('SERIES 1   FOUR RACES   ONE KING', 2)) / 2, 160, COLOR.text, COLOR.shadow, TEXT.body.scale);
  } else if (s.shot === 'head') {
    const sc = TEXT.body.scale, lines = wrapWords(s.text.toUpperCase(), W - 80, sc);
    const y0 = H - BAR - 14 - lines.length * 13;
    ctx.fillStyle = tint('black', 0.55);
    ctx.fillRect(30, y0 - 18, W - 60, lines.length * 13 + 24);
    drawText(ctx, 'KING CINDER', 40, y0 - 13, COLOR.accent, COLOR.shadow, 1);
    let left = s.typed.length;
    lines.forEach((l, i) => {
      const shown = l.slice(0, Math.max(0, left));
      left -= l.length + 1;
      if (shown) drawText(ctx, shown, 40, y0 + i * 13, COLOR.text, COLOR.shadow, sc);
    });
  } else if (s.shot === 'ride' && s.since > 0.6) { // the stamp slams down
    const k = Math.min(1, (s.since - 0.6) / 0.15), sc = TEXT.title.scale, tw = textWidth(s.text, sc);
    ctx.save();
    ctx.translate(W / 2, H - BAR - 60);
    ctx.rotate(-0.1);
    ctx.scale(1.8 - 0.8 * k, 1.8 - 0.8 * k);
    ctx.globalAlpha = k;
    ctx.strokeStyle = COLOR.danger;
    ctx.lineWidth = 3;
    ctx.strokeRect(-tw / 2 - 10, -14, tw + 20, 34);
    drawText(ctx, s.text, -tw / 2, -6, COLOR.danger, COLOR.outline, sc);
    ctx.restore();
  }
}

// The CRT over the monitor area: colour fringe, scanlines, a rolling bar and grain.
function crt(ctx, b, t, frame) {
  const { fringe, fctx, lo } = b;
  for (const [dx, col] of [[2, '#f00'], [-2, '#0ff']]) { // colour fringe: a red copy right, a cyan copy left
    fctx.globalCompositeOperation = 'copy';
    fctx.drawImage(lo, 0, 0);
    fctx.globalCompositeOperation = 'multiply';
    fctx.fillStyle = col;
    fctx.fillRect(0, 0, LO_W, LO_H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(fringe, dx, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = tint('black', 0.3);
  for (let y = BAR; y < H - BAR; y += 2) ctx.fillRect(0, y, W, 1);
  const span = H - 2 * BAR + 60, barY = BAR - 60 + ((t * 45) % span);
  ctx.fillStyle = rgba(255, 255, 255, 0.05);
  ctx.fillRect(0, barY, W, 40);
  for (let i = 0; i < 300; i++) {
    const r = hash(i, 7, frame);
    ctx.fillStyle = r < 0.5 ? rgba(255, 255, 255, 0.14) : tint('black', 0.2);
    ctx.fillRect(Math.floor(hash(i, 1, frame) * W), BAR + Math.floor(hash(i, 2, frame) * (H - 2 * BAR)), 2, 2);
  }
}

export function drawTransmission(ctx, script, t, assets = {}) {
  drawTransmissionFrame(ctx, transmissionAt(script, t, assets.name), t, assets);
}
// s: what to show (transmissionAt, or a run's frame()); t: seconds since the transmission began (noise, pulses).
export function drawTransmissionFrame(ctx, s, t, assets = {}) {
  const b = buffers(assets), frame = Math.floor(t * 24);
  drawScene(b.sctx, s, t, assets);
  b.lctx.imageSmoothingEnabled = true; // average down, so the dither has something to work with
  b.lctx.drawImage(b.src, 0, 0, LO_W, LO_H);
  const amount = staticAmount(s);
  filterVideo(b.lctx, amount, frame);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(b.lo, 0, 0, W, H);
  if (amount < 1) drawOverlay(ctx, s, t);
  crt(ctx, b, t, frame);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, BAR);
  ctx.fillRect(0, H - BAR, W, BAR);
  ctx.restore();
}
