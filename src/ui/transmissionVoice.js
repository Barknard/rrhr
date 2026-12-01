// King Cinder's voice in the transmission, for the browser: which recording says a head shot, playing it on the
// voice bus through the audio player, and its loudness for the jaw and the typing (transmission.js
// createTransmissionRun's `voice`). His recordings: assets/audio/boss/kingCinder/manifest.json, the entries with a
// `line` (CINDER_SAYS key) and a `driver`; the extra line's beat carries its own file.
import { speechSpan } from '../audio/audioPlayer.js';
import { envelopeOf, createTransmissionRun, WITH_BOSS_LINE } from './transmission.js';

const MANIFEST = 'assets/audio/boss/kingCinder/manifest.json';
const fetchManifest = () => fetch(MANIFEST).then(r => {
  if (!r.ok) throw new Error(`king cinder manifest: ${r.status}`);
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

// audio: the player (playSequence, stopVoice); hush(): quiets Mel before he speaks; now(): a real clock in seconds
// (the game clamps a long frame, his voice runs on regardless).
export function createTransmissionVoice({ audio, hush = () => {}, load = fetchManifest, decode = decodeFile, now = () => performance.now() / 1000 } = {}) {
  let entries = null, loading = null, gen = 0; // gen: a stop() cancels a line still loading
  const envs = new Map(); // file -> envelope | null (once measured)
  const ready = () => (loading ??= (async () => {
    try { const m = await load(); entries = Array.isArray(m) ? m.filter(e => e?.line && e?.file) : []; } catch { entries = []; }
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
    fileOf,
    now,
  };
}

// main.js's transmission: one call to start one. name: TRANSMISSIONS key; script: TRANSMISSIONS[name]; voice: the
// createTransmissionVoice; voiceOn: the voice setting; bossLines: createBossLines (his ten, for WITH_BOSS_LINE).
export function startTransmission(name, script, { player = 'DRIVER', driver = null, voice, voiceOn, bossLines = null }) {
  const extra = WITH_BOSS_LINE.has(name) && bossLines ? bossLines.next().catch(() => null) : null;
  const on = voiceOn && voice ? voice : null;
  on?.prepare(script, driver);
  if (on && extra) extra.then(line => line && on.prepare([{ shot: 'head', file: line.file }], driver));
  return createTransmissionRun(script, { name: player, driver, voice: on, extra });
}
