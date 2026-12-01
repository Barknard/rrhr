// Browser only: the Web Audio player for sfx, looping beds, music and announcer clips. Files live under base
// (assets/audio/sfx/<id>.mp3, assets/music/<name>.mp3, assets/audio/announcer/...). A file loads on first use; a
// missing or broken one is remembered as missing (silence, no retries, no errors).
// Nothing plays until there is an AudioContext: unlock() makes one from a user gesture (or pass ctx, for tests).
//
// Memory (S1 of the 2026-12-01 audit: the old player kept every decoded sound for the whole session, 760 MB after
// five races at 96 kHz). Decoded sfx and voice clips now sit in two byte-capped caches that drop the least recently
// used clip first (the sfx one holds every shipped effect, so in practice only Mel's clips are ever dropped); a clip that is playing, looping or still loading is never dropped. A dropped clip keeps its mp3
// bytes (a small capped cache of its own), so hearing it again only decodes, with no network. Music is never held
// decoded whole: it is decoded a few seconds at a time just ahead of the play head (see musicPlan). The pieces are
// sample-for-sample the samples a whole decode gives, checked once per session against a whole decode in this very
// browser; where they are not (another decoder, another sample rate) the track is decoded whole, as before, and
// released when the music changes.
const PITCH_SPREAD = 0.08;    // every one-shot plays ±8% off pitch, so nothing sounds copy-pasted
const LOOP_TC = 0.05;         // s: time constant for loop gain / rate changes (no clicks)
const LOOP_OUT = 0.3;         // s: a stopped loop fades this long, then stops
const MUSIC_FADE = 1;         // s: music crossfade
const VOICE_LEAD = 0.02;      // s: a voice line starts this far ahead, so its clips line up exactly
const clamp01 = v => Math.max(0, Math.min(1, v));

// Decoded bytes the caches may hold at a 48 kHz context (they scale with the context's rate, so the same seconds of
// sound fit everywhere). sfx: room for every effect the game ships (64 files, 134 s of stereo, 51.5 MB), so with
// today's files an effect is never dropped and always plays the instant it is asked for, exactly as before; the cap
// only bites if far more effects are added. voice: about 80 s of Mel (the shipped 996 clips are 66 minutes).
// ENC_CAP: the mp3 bytes kept for dropped clips, so hearing one again needs no network (128 kbps: about 17 minutes of
// speech; five races used 8 MB).
export const CACHE_48K = { sfx: 56e6, voice: 16e6 };
export const ENC_CAP = 16e6;

// Music pieces: CHUNK_FRAMES mp3 frames each (4.3 s), decoded with PRE_ROLL frames before (the decoder needs about
// two to warm up) and POST_ROLL after (a resampler needs a few samples past the end); AHEAD_CHUNKS pieces are kept
// scheduled ahead of the play head. MUSIC_LEAD: a track's first piece is scheduled this far ahead, on an exact
// sample, so every later piece can follow it exactly.
const CHUNK_FRAMES = 180, PRE_ROLL = 8, POST_ROLL = 4, AHEAD_CHUNKS = 3, MUSIC_LEAD = 0.05;
const MP3_DECODER_DELAY = 529; // samples every mp3 decoder adds in front (the LAME gapless convention)

// The speech in a decoded clip as [offset, length] in seconds: text-to-speech pads every clip with ~0.1 s of quiet
// before and ~0.25 s after, which turns into dead air where pieces of a line are stitched. A little is kept either
// side so no word gets clipped. All quiet, or nothing to read (a fake), leaves the clip whole.
const QUIET = 0.02, KEEP_BEFORE = 0.04, KEEP_AFTER = 0.07;
export function speechSpan(buf) {
  if (!buf?.getChannelData) return [0, buf?.duration ?? 0];
  const d = buf.getChannelData(0), sr = buf.sampleRate;
  let a = 0, b = d.length - 1;
  while (a < d.length && Math.abs(d[a]) < QUIET) a++;
  while (b > a && Math.abs(d[b]) < QUIET) b--;
  if (a >= b) return [0, buf.duration];
  const start = Math.max(0, a / sr - KEEP_BEFORE), end = Math.min(buf.duration, (b + 1) / sr + KEEP_AFTER);
  return [start, end - start];
}

// An MPEG-1 Layer III file with a Xing/Info header and a LAME-style gapless tag -> { rate, channels, offsets (byte
// offset of each audio frame, plus the end), delay, padding }; null for anything else (then it is decoded whole).
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
export function mp3Layout(bytes) {
  try {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let o = 0;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
    const head = q => {
      if (q + 4 > b.length || b[q] !== 0xff || (b[q + 1] & 0xfe) !== 0xfa) return null; // sync, MPEG-1, Layer III, no CRC
      const kbps = KBPS[b[q + 2] >> 4], rate = [44100, 48000, 32000][(b[q + 2] >> 2) & 3];
      if (!kbps || !rate) return null;
      return { rate, channels: (b[q + 3] >> 6) === 3 ? 1 : 2, len: Math.floor(144000 * kbps / rate) + ((b[q + 2] >> 1) & 1) };
    };
    const info = head(o);
    if (!info) return null;
    const x = o + 4 + (info.channels === 1 ? 17 : 32), tag = String.fromCharCode(b[x], b[x + 1], b[x + 2], b[x + 3]);
    if (tag !== 'Xing' && tag !== 'Info') return null;
    const flags = b[x + 7];
    if (!(flags & 1)) return null;
    const frames = ((b[x + 8] << 24) | (b[x + 9] << 16) | (b[x + 10] << 8) | b[x + 11]) >>> 0;
    let p = x + 12 + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
    const enc = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
    if (enc !== 'LAME' && enc !== 'Lavc' && enc !== 'Lavf') return null;
    const delay = (b[p + 21] << 4) | (b[p + 22] >> 4), padding = ((b[p + 22] & 15) << 8) | b[p + 23];
    const offsets = new Int32Array(frames + 1);
    let q = o + info.len;
    for (let i = 0; i < frames; i++) {
      const h = head(q);
      if (!h || h.rate !== info.rate || h.channels !== info.channels) return null;
      offsets[i] = q; q += h.len;
    }
    if (q > b.length) return null;
    offsets[frames] = q;
    return { rate: info.rate, channels: info.channels, offsets, delay, padding, xingAt: x + 8 };
  } catch { return null; }
}

// How a layout plays at a context rate: its length in output samples (L, what a whole decode gives) and its pieces,
// each { from, to } in output samples, decoded from frames [fa, fb) (bytes [byteFrom, byteTo)) into rawLen samples,
// whose output sample `from` sits at index j0 of that decode. null when the rates do not line up on whole samples.
// The first and the last piece are decoded behind the file's own header (head: its frame count set to the frames
// sent), so the decoder trims the delay and the padding and (at a resampled rate) starts and ends its resampler
// exactly as it does for the whole file; the pieces between are bare frames.
export function musicPlan(layout, ctxRate) {
  if (!layout) return null;
  const r = ctxRate / layout.rate, fpo = 1152 * r, dOut = (layout.delay + MP3_DECODER_DELAY) * r, trim = (layout.delay + layout.padding) * r;
  if (!Number.isInteger(fpo) || !Number.isInteger(dOut) || !Number.isInteger(trim)) return null;
  const n = layout.offsets.length - 1, L = n * fpo - trim, K = CHUNK_FRAMES * fpo;
  if (!(L > 0)) return null;
  const chunks = [];
  for (let from = 0; from < L; from += K) {
    const to = Math.min(from + K, L), head = from === 0 || to === L;
    const fa = Math.max(0, Math.floor((from + dOut) / fpo) - PRE_ROLL), fb = Math.min(n, Math.ceil((to + dOut) / fpo) + POST_ROLL);
    chunks.push({ from, to, fa, fb, head, j0: head ? from - fa * fpo : from + dOut - fa * fpo, rawLen: (fb - fa) * fpo - (head ? trim : 0),
      byteFrom: layout.offsets[fa], byteTo: layout.offsets[fb] });
  }
  return { rate: ctxRate, fpo, L, K, chunks, headLen: layout.offsets[0], xingAt: layout.xingAt };
}

// The bytes to decode for piece c of a plan made from the mp3 `enc`.
export function chunkBytes(enc, plan, c) {
  const k = plan.chunks[c];
  if (!k.head) return enc.slice(k.byteFrom, k.byteTo);
  const out = new Uint8Array(plan.headLen + k.byteTo - k.byteFrom), n = k.fb - k.fa;
  out.set(new Uint8Array(enc, 0, plan.headLen));
  out.set(new Uint8Array(enc, k.byteFrom, k.byteTo - k.byteFrom), plan.headLen);
  out.set([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], plan.xingAt);
  return out.buffer;
}

export function createAudio({ base = 'assets/', ctx = null, fetchFn = globalThis.fetch?.bind(globalThis), rand = Math.random,
  caps = {}, encCap = ENC_CAP, musicLead = MUSIC_LEAD } = {}) {
  let ac = ctx, graph = null, held = false; // held: suspend() was asked for, so unlock() leaves it asleep
  const volumes = { music: 1, sfx: 1, voice: 1 };
  const wanted = new Set();  // preloads asked for before there was a context
  const loops = new Map();   // name -> { want: {id, gain, rate}, live: {id, path, src, g} | null, waiting }
  const voices = new Set();  // sequences playing or loading
  let musicWant = null, musicLive = null; // live: a track (startTrack)

  const sfxPath = id => `audio/sfx/${id}.mp3`;
  const now = () => ac.currentTime;
  const NONE = Promise.resolve(null);

  function bus() {
    if (graph || !ac) return graph;
    const master = ac.createGain();
    master.connect(ac.destination);
    graph = { master };
    for (const k of ['music', 'sfx', 'voice']) { const g = ac.createGain(); g.gain.value = volumes[k]; g.connect(master); graph[k] = g; }
    return graph;
  }

  const decode = ab => new Promise((res, rej) => { const d = ac.decodeAudioData(ab, res, rej); d?.then?.(res, rej); });
  const copyOf = ab => (typeof ab?.slice === 'function' ? ab.slice(0) : ab); // decoding detaches what it is given
  const sizeOf = buf => (buf?.length ?? 0) * (buf?.numberOfChannels ?? 0) * 4;

  // ---- the clip caches (sfx and voice) ----
  // path -> { path, kind, buf (decoded, or null), enc (mp3 bytes, or null), missing, loading, pins, seen (decoded before) }
  const entries = new Map();
  const lru = { sfx: new Map(), voice: new Map() }, heldBytes = { sfx: 0, voice: 0 }; // Map order = least recently used first
  const encLru = new Map();
  let encBytes = 0;
  const count = { decodes: 0, redecodes: 0, evicted: 0, late: 0 };
  const capOf = kind => (caps[kind] ?? CACHE_48K[kind]) * ((ac?.sampleRate || 48000) / 48000);
  const entry = path => {
    let e = entries.get(path);
    if (!e) entries.set(path, (e = { path, kind: path.startsWith('audio/sfx/') ? 'sfx' : 'voice', buf: null, enc: null, missing: false, loading: null, pins: 0, seen: false, bytes: 0, encBytes: 0 }));
    return e;
  };
  const touch = e => {
    if (e.buf) { lru[e.kind].delete(e.path); lru[e.kind].set(e.path, e); }
    if (e.enc) { encLru.delete(e.path); encLru.set(e.path, e); }
  };
  const free = e => !e.pins && !e.loading;
  function evict(kind) {
    const m = lru[kind];
    for (const e of m.values()) {
      if (heldBytes[kind] <= capOf(kind)) break;
      if (!free(e)) continue;
      m.delete(e.path); heldBytes[kind] -= e.bytes; e.buf = null; e.bytes = 0; count.evicted++;
    }
    for (const e of encLru.values()) {
      if (encBytes <= encCap) break;
      if (!free(e) || e.buf) continue; // a decoded clip's bytes go when the clip goes
      encLru.delete(e.path); encBytes -= e.encBytes; e.enc = null; e.encBytes = 0;
    }
  }
  const pin = path => { entry(path).pins++; };
  const unpin = path => { const e = entries.get(path); if (e) { e.pins--; evict(e.kind); } };

  function load(path) {
    const e = entry(path);
    if (e.missing) return NONE;
    if (e.buf) { touch(e); return Promise.resolve(e.buf); }
    if (e.loading) return e.loading;
    const again = e.seen;
    e.loading = Promise.resolve()
      .then(() => e.enc ?? Promise.resolve(fetchFn(base + path)).then(r => (r?.ok ? r.arrayBuffer() : null)))
      .then(ab => {
        if (!ab) return null;
        if (e.enc !== ab) { e.enc = ab; e.encBytes = ab.byteLength ?? 0; encBytes += e.encBytes; }
        return decode(copyOf(ab));
      })
      .catch(() => null)
      .then(buf => {
        e.loading = null;
        if (!buf) {
          e.missing = true;
          if (e.enc) { encLru.delete(path); encBytes -= e.encBytes; e.enc = null; e.encBytes = 0; }
          return null;
        }
        count.decodes++; if (again) count.redecodes++;
        e.buf = buf; e.seen = true; e.bytes = sizeOf(buf); heldBytes[e.kind] += e.bytes;
        touch(e);
        evict(e.kind);
        return buf;
      });
    return e.loading;
  }

  function source(buf, out, { loop = false, rate = 1, gain = 1 } = {}) {
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.loop = loop; src.playbackRate.value = rate;
    g.gain.value = gain;
    src.connect(g); g.connect(out);
    return { src, g };
  }
  const fadeOut = ({ src, g }, secs, tc = secs / 3) => {
    g.gain.setTargetAtTime(0, now(), tc);
    try { src.stop(now() + secs); } catch { /* already stopped */ }
  };

  function realizeLoop(name) {
    const l = loops.get(name);
    if (!l || !bus()) return;
    const { id, gain, rate } = l.want, path = sfxPath(id), e = entry(path);
    if (!e.buf && !e.missing) {
      if (!l.waiting) {
        l.waiting = true; pin(path); // held while it loads, so it cannot be dropped before it starts
        load(path).then(() => { l.waiting = false; if (loops.get(name) === l) realizeLoop(name); unpin(path); });
      }
      return;
    }
    if (e.buf) touch(e);
    const buf = e.buf;
    if (l.live && l.live.id === id) {
      l.live.g.gain.setTargetAtTime(gain, now(), LOOP_TC);
      l.live.src.playbackRate.setTargetAtTime(rate, now(), LOOP_TC);
      return;
    }
    if (l.live) { fadeOut(l.live, LOOP_OUT); unpin(l.live.path); l.live = null; }
    if (!buf) return;
    const n = source(buf, graph.sfx, { loop: true, rate, gain: 0 });
    n.g.gain.setTargetAtTime(gain, now(), LOOP_TC);
    n.src.start();
    pin(path);
    l.live = { id, path, ...n };
  }

  function stopLoopNow(name) {
    const l = loops.get(name);
    if (!l) return;
    loops.delete(name);
    if (l.live) { fadeOut(l.live, LOOP_OUT); unpin(l.live.path); }
  }

  // ---- music ----
  const musicBytes = new Map(); // name -> Promise<mp3 bytes | null>: kept for the session (all five tracks: 13 MB)
  const musicBad = new Set();   // decoded to nothing: never tried again
  const plans = new Map();      // name -> plan | null, at the context's rate
  const preparing = new Map();  // name -> Promise<prep | null> while it is being readied
  let chunkMode = 'untested';   // 'untested' | 'testing' | 'yes' (pieces proven exact here) | 'no'
  const musicEnc = name => {
    if (!musicBytes.has(name)) {
      musicBytes.set(name, Promise.resolve().then(() => fetchFn(`${base}music/${name}.mp3`)).then(r => (r?.ok ? r.arrayBuffer() : null)).catch(() => null));
    }
    return musicBytes.get(name);
  };
  const planOf = (name, enc) => {
    if (!plans.has(name)) plans.set(name, enc instanceof ArrayBuffer ? musicPlan(mp3Layout(enc), ac.sampleRate) : null);
    return plans.get(name);
  };
  // The time of sample frame f, never a hair early: Chrome starts a source whose time lands a rounding error before
  // a frame on that frame but blends in a 1e-9 sample offset (MEASURED: 1-ulp noise); on or just after it, it starts
  // clean. So f / sr, raised by an ulp or two until it is not below f.
  function at(f) {
    const sr = ac.sampleRate;
    let t = f / sr;
    for (let i = 0; i < 8 && t * sr < f; i++) t = nextUp(t);
    return t;
  }

  // Piece c of a plan, decoded and cut to its exact samples. prev: the piece before it (already scheduled): the
  // warm part of this decode's pre-roll must equal its tail sample for sample, or this decoder does not cut cleanly.
  async function decodeChunk(plan, enc, c, prev) {
    const k = plan.chunks[c];
    const raw = await decode(chunkBytes(enc, plan, c)).catch(() => null);
    if (!raw?.getChannelData || raw.sampleRate !== plan.rate || raw.length !== k.rawLen) return null;
    const len = k.to - k.from, chs = raw.numberOfChannels;
    if (prev) {
      const w = Math.min(k.j0 - 4 * plan.fpo, prev.length);
      if (prev.numberOfChannels !== chs) return null;
      for (let i = 0; i < chs; i++) {
        const a = raw.getChannelData(i), p = prev.getChannelData(i), pl = p.length;
        for (let s = 1; s <= w; s++) if (a[k.j0 - s] !== p[pl - s]) return null;
      }
    }
    const span = ac.createBuffer(chs, len, plan.rate);
    for (let i = 0; i < chs; i++) span.getChannelData(i).set(raw.getChannelData(i).subarray(k.j0, k.j0 + len));
    return span;
  }

  // Once a session: every piece of the first track, compared with its whole decode. Exact everywhere -> pieces.
  function calibrate(name, enc, full) {
    chunkMode = 'testing';
    (async () => {
      const plan = planOf(name, enc);
      if (!plan || !full?.getChannelData || plan.L !== full.length) return false;
      for (let c = 0; c < plan.chunks.length; c++) {
        const span = await decodeChunk(plan, enc, c, null), k = plan.chunks[c];
        if (!span || span.numberOfChannels !== full.numberOfChannels) return false;
        for (let i = 0; i < span.numberOfChannels; i++) {
          const a = span.getChannelData(i), b = full.getChannelData(i);
          for (let s = 0; s < a.length; s++) if (a[s] !== b[k.from + s]) return false;
        }
      }
      return true;
    })().catch(() => false).then(ok => { chunkMode = ok ? 'yes' : 'no'; });
  }

  // -> { plan, enc, first } (pieces) or { buf } (whole), or null for a missing or broken track.
  function prepareMusic(name) {
    if (!preparing.has(name)) {
      preparing.set(name, musicEnc(name).then(async enc => {
        if (!enc || musicBad.has(name)) return null;
        const plan = chunkMode === 'yes' ? planOf(name, enc) : null;
        if (plan) { const first = await decodeChunk(plan, enc, 0, null); if (first) return { plan, enc, first }; }
        const buf = await decode(copyOf(enc)).catch(() => null);
        if (!buf) { musicBad.add(name); return null; }
        if (chunkMode === 'untested') calibrate(name, enc, buf);
        return { buf, enc };
      }).catch(() => null).finally(() => preparing.delete(name)));
    }
    return preparing.get(name);
  }

  function startTrack(name, prep) {
    const track = { name, srcs: new Set(), stopped: false, g: null, plan: prep.plan, enc: prep.enc, held: 0 };
    if (!prep.plan) { // whole: exactly the old player's way
      const n = source(prep.buf, graph.music, { loop: true, gain: 0 });
      n.g.gain.setValueAtTime(0, now());
      n.g.gain.linearRampToValueAtTime(1, now() + MUSIC_FADE);
      n.src.start();
      track.g = n.g; track.srcs.add(n.src); track.held = sizeOf(prep.buf);
      return track;
    }
    const sr = ac.sampleRate, f0 = Math.ceil(now() * sr - 1e-6) + Math.round(musicLead * sr);
    track.g = ac.createGain(); track.g.gain.value = 0; track.g.connect(graph.music);
    track.g.gain.setValueAtTime(0, now() + musicLead); // the fade-in starts with the first piece (within a sample)
    track.g.gain.linearRampToValueAtTime(1, now() + musicLead + MUSIC_FADE);
    Object.assign(track, { next: 1 % prep.plan.chunks.length, nextFrame: f0, prev: null, busy: false });
    playPiece(track, prep.first, 0);
    pump(track);
    return track;
  }
  function playPiece(track, span, c) {
    const src = ac.createBufferSource();
    src.buffer = span; src.connect(track.g);
    src.onended = () => { track.srcs.delete(src); track.held -= sizeOf(span); pump(track); };
    src.start(at(track.nextFrame));
    track.srcs.add(src); track.held += sizeOf(span);
    track.prev = c === track.plan.chunks.length - 1 ? null : span; // the loop's wrap is a seam of its own
    track.nextFrame += span.length;
  }
  // Keep AHEAD_CHUNKS pieces scheduled past the play head.
  function pump(track) {
    if (track.stopped || track.busy || !track.plan) return;
    if (track.nextFrame - now() * ac.sampleRate > AHEAD_CHUNKS * track.plan.K) return;
    const c = track.next;
    track.busy = true;
    decodeChunk(track.plan, track.enc, c, track.prev).then(span => {
      track.busy = false;
      if (track.stopped) return;
      if (!span) { fallBack(track, c); return; }
      playPiece(track, span, c);
      track.next = (c + 1) % track.plan.chunks.length;
      pump(track);
    });
  }
  // A piece that did not cut cleanly: from its first sample on, the whole decode loops instead (and no more pieces
  // this session).
  function fallBack(track, c) {
    chunkMode = 'no';
    const plan = track.plan;
    track.plan = null;
    decode(copyOf(track.enc)).catch(() => null).then(buf => {
      if (!buf || track.stopped) return;
      const src = ac.createBufferSource();
      src.buffer = buf; src.loop = true; src.connect(track.g);
      src.start(at(Math.max(track.nextFrame, Math.ceil(now() * ac.sampleRate))), plan.chunks[c].from / ac.sampleRate);
      track.srcs.add(src); track.held += sizeOf(buf);
    });
  }
  function stopTrack(track) {
    track.stopped = true;
    track.g.gain.setTargetAtTime(0, now(), MUSIC_FADE / 3);
    for (const src of track.srcs) { try { src.stop(now() + MUSIC_FADE); } catch { /* already stopped */ } }
  }

  function realizeMusic() {
    if (!bus() || musicLive?.name === musicWant) return;
    if (musicLive) { stopTrack(musicLive); musicLive = null; }
    const name = musicWant;
    if (!name) return;
    prepareMusic(name).then(prep => {
      if (!prep || musicWant !== name || musicLive) return;
      musicLive = startTrack(name, prep);
    });
  }

  return {
    // From a user gesture: make (once) and wake the AudioContext. false when there is no Web Audio.
    unlock() {
      if (!ac) {
        const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AC) return false;
        try { ac = new AC(); } catch { return false; }
      }
      if (!held && ac.state !== 'running') ac.resume?.()?.catch?.(() => {});
      bus();
      for (const id of wanted) load(sfxPath(id));
      wanted.clear();
      for (const name of loops.keys()) realizeLoop(name);
      realizeMusic();
      return true;
    },
    setVolumes(v = {}) {
      for (const k of ['music', 'sfx', 'voice']) {
        if (!Number.isFinite(v[k])) continue;
        volumes[k] = clamp01(v[k]);
        if (graph) graph[k].gain.setTargetAtTime(volumes[k], now(), 0.02);
      }
    },
    preload(ids) {
      for (const id of ids) if (bus()) load(sfxPath(id)); else wanted.add(id);
    },
    play(id, { gain = 1, rate = 1 } = {}) {
      if (!bus()) return;
      const e = entry(sfxPath(id));
      if (e.missing) return;
      if (e.buf) { touch(e); source(e.buf, graph.sfx, { gain, rate: rate * (1 + (rand() * 2 - 1) * PITCH_SPREAD) }).src.start(); return; }
      if (!e.seen) { load(e.path); return; } // first use: it loads now and plays from the next call (as always)
      // Dropped from the cache: the old player still had it, so it plays the moment it is decoded again.
      const r = rate * (1 + (rand() * 2 - 1) * PITCH_SPREAD);
      count.late++;
      load(e.path).then(buf => { if (buf) source(buf, graph.sfx, { gain, rate: r }).src.start(); });
    },
    // Start or update a named looping sound (engine, lava bed, gate drone); call it every frame if you like.
    loop(name, id, { gain = 1, rate = 1 } = {}) {
      let l = loops.get(name);
      if (!l) loops.set(name, (l = { want: null, live: null, waiting: false }));
      l.want = { id, gain, rate };
      realizeLoop(name);
    },
    stopLoop: stopLoopNow,
    stopAllLoops() { for (const name of [...loops.keys()]) stopLoopNow(name); },
    // Crossfade to assets/music/<name>.mp3 (looping), or to silence with null.
    music(name) {
      name ??= null;
      if (name === musicWant) return;
      musicWant = name;
      realizeMusic();
    },
    // Voice clips (paths under base) back to back on the voice bus. Resolves when done, cut, or not playable.
    playSequence(paths, { gain = 1, onStart = null } = {}) { // onStart(seconds): the line is scheduled and runs this long
      if (!paths?.length || !bus()) return Promise.resolve();
      return new Promise(resolve => {
        const seq = { srcs: [], done: false };
        for (const p of paths) pin(p); // a line's clips stay in the cache while it loads and plays
        seq.finish = () => { if (seq.done) return; seq.done = true; voices.delete(seq); for (const p of paths) unpin(p); resolve(); };
        voices.add(seq);
        Promise.all(paths.map(load)).then(bufs => {
          if (seq.done) return;
          if (bufs.some(b => !b)) { seq.finish(); return; }
          const g = ac.createGain();
          g.gain.value = gain;
          g.connect(graph.voice);
          let t = now() + VOICE_LEAD;
          for (const buf of bufs) {
            const src = ac.createBufferSource(), [offset, len] = speechSpan(buf);
            src.buffer = buf; src.connect(g); src.start(t, offset, len);
            t += len;
            seq.srcs.push(src);
          }
          seq.srcs[seq.srcs.length - 1].onended = seq.finish;
          onStart?.(t - now());
        });
      });
    },
    stopVoice() {
      for (const seq of [...voices]) {
        for (const src of seq.srcs) { try { src.stop(); } catch { /* not started */ } }
        seq.finish();
      }
    },
    // Seconds from the audio clock to the speakers: the context's base and output latency, where the browser reports
    // them (King Cinder's words wait for his voice to be heard: ui/transmission.js).
    latency() {
      const ok = v => (Number.isFinite(v) && v > 0 ? v : 0);
      return ac ? ok(ac.baseLatency) + ok(ac.outputLatency) : 0;
    },
    // Pause menu / hidden tab.
    suspend() { held = true; ac?.suspend?.()?.catch?.(() => {}); },
    resume() { held = false; ac?.resume?.()?.catch?.(() => {}); },
    // What the player holds right now, for tests and the memory census.
    stats() {
      let music = 0;
      if (musicLive) music += musicLive.held;
      return {
        decodedBytes: { sfx: heldBytes.sfx, voice: heldBytes.voice }, caps: { sfx: capOf('sfx'), voice: capOf('voice') },
        encBytes, musicHeldBytes: music, chunkMode, ...count,
      };
    },
  };
}

// The next double above t (t > 0).
const F64 = new Float64Array(1), U64 = new BigUint64Array(F64.buffer);
function nextUp(t) { F64[0] = t; U64[0] += 1n; return F64[0]; }
