// A boss's voice in the transmission, for the browser: which recording says a head shot, playing it on the
// voice bus through the audio player, and its loudness for the jaw and the typing (transmission.js
// createTransmissionRun's `voice`). His recordings: assets/audio/boss/<boss key>/manifest.json (King Cinder's:
// assets/audio/boss/kingCinder/), the entries with a `line` (a beat's `says` key: CINDER_SAYS, CHARLIE_SAYS) and a
// `driver`; the extra line's beat carries its own file. A boss with no folder yet plays his head shots as text.
import { speechSpan } from '../audio/audioPlayer.js';
import { envelopeOf, createTransmissionRun, castHeads, WITH_BOSS_LINE } from './transmission.js';
import { createLineDraw } from '../game/bossIntro.js';

const folder = boss => `assets/audio/boss/${boss}/`;
const fetchJson = url => () => fetch(url).then(r => {
  if (!r.ok) throw new Error(`boss voice ${url}: ${r.status}`);
  return r.json();
});
// A recording decoded on its own (not through the player, which keeps its buffers to itself), only to measure it.
async function decodeFile(path) {
  const AC = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  if (!AC) return null;
  const r = await fetch(`assets/${path}`);
  if (!r.ok) return null;
  const ab = await r.arrayBuffer(), ac = new AC(1, 1, 44100);
  return new Promise((res, rej) => { const d = ac.decodeAudioData(ab, res, rej); d?.then?.(res, rej); });
}
const measure = buf => (buf?.getChannelData ? envelopeOf(buf.getChannelData(0), buf.sampleRate, speechSpan(buf)[0]) : null);

// audio: the player (playSequence, stopVoice, latency); hush(): quiets Mel before he speaks; now(): a real clock in
// seconds (the game clamps a long frame, his voice runs on regardless); loadWords: his recordings' word timings
// (words.json; missing or failing: the words type by his loudness, as before).
// boss: whose folder (King Cinder's unless given).
export function createTransmissionVoice({ audio, hush = () => {}, boss = 'kingCinder', load = fetchJson(folder(boss) + 'manifest.json'), loadWords = fetchJson(folder(boss) + 'words.json'), decode = decodeFile, now = () => performance.now() / 1000 } = {}) {
  let entries = null, all = [], timed = {}, loading = null, gen = 0; // gen: a stop() cancels a line still loading
  const envs = new Map(); // file -> envelope | null (once measured)
  const ready = () => (loading ??= (async () => {
    const [m, w] = await Promise.all([Promise.resolve().then(load).catch(() => null), Promise.resolve().then(loadWords).catch(() => null)]);
    all = Array.isArray(m) ? m.filter(e => e?.file && !e.stale) : []; // stale: the line was rewritten, its take not yet
    entries = all.filter(e => e.line);
    timed = w && typeof w === 'object' ? w : {};
  })());
  const fileOf = (beat, driver) => beat.file ?? entries?.find(e => e.line === beat.says && (!e.driver || e.driver === driver))?.file ?? null;
  const measureFile = file => {
    if (!file || envs.has(file)) return;
    envs.set(file, null);
    Promise.resolve().then(() => decode(file)).then(buf => envs.set(file, measure(buf)), () => {});
  };
  return {
    // Loads the list and measures the recordings these beats need, ahead of their shots.
    async prepare(beats, driver) {
      await ready();
      for (const b of beats) if (b.shot === 'head') measureFile(fileOf(b, driver));
    },
    async play(beat, driver, onStart) {
      const mine = gen;
      await ready();
      const file = fileOf(beat, driver);
      if (!file || mine !== gen) return; // nobody recorded this one (an unknown driver): the shot plays as text
      measureFile(file);
      hush();
      await audio.playSequence([file], { onStart });
    },
    stop() { gen++; audio.stopVoice(); },
    envelope(beat, driver) { const f = fileOf(beat, driver); return f ? envs.get(f) ?? null : null; },
    // The line keys he has a recording of for this driver (a line without a driver: for anyone), once the list loads.
    async recorded(driver) { await ready(); return new Set(entries.filter(e => !e.driver || e.driver === driver).map(e => e.line)); },
    // The recording's timed words ([[word, start, end]] into the file), or null.
    words(beat, driver) { const f = fileOf(beat, driver), id = f && all.find(e => e.file === f)?.id; return (id && timed[id]?.words) || null; },
    latency: () => audio.latency?.() ?? 0,
    fileOf,
    now,
  };
}

// main.js's transmission: one call to start one. name: TRANSMISSIONS key; script: TRANSMISSIONS[name]; voice: the
// createTransmissionVoice; voiceOn: the voice setting; bossLines: createBossLines (his ten, for WITH_BOSS_LINE);
// lineDraw: createLineDraw (game/bossIntro.js), the bags his head shots' lines are drawn from (transmission.js
// castHeads): with the voice on, from the lines recorded for this driver, once his list has loaded; off, from all.
export function startTransmission(name, script, { player = 'DRIVER', driver = null, voice, voiceOn, bossLines = null, lineDraw = createLineDraw() }) {
  const extra = WITH_BOSS_LINE.has(name) && bossLines ? bossLines.next().catch(() => null) : null;
  const on = voiceOn && voice ? voice : null;
  // (a voice that cannot say what he recorded: his scripted lines, as before)
  const cast = !lineDraw || (on && !on.recorded) ? null : Promise.resolve(on ? on.recorded(driver) : null)
    .then(recorded => castHeads(script, { recorded, draw: lineDraw.peek }));
  const run = createTransmissionRun(script, { name: player, driver, voice: on, extra, cast });
  if (on) (cast ?? Promise.resolve()).then(() => on.prepare(run.beats, driver), () => on.prepare(run.beats, driver)); // (measures the lines drawn)
  if (on && extra) extra.then(line => line && on.prepare([{ shot: 'head', file: line.file }], driver));
  return run;
}
