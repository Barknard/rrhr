// The series kit's checks: one suite that proves any series from its pack, with no code for any one series
// (docs/series-kit/KIT-DESIGN.md section 3). Each check takes a pack-shaped object and a context, and returns what
// is wrong (findings; none means it passes), or { skip: why } when the context lacks what it needs.
//
// The context (tests/packs.test.js and tools/check-series.mjs build it; nothing here touches a file or a clock):
//   packs     every pack in the game (the rules across series: shared road, unique keys, the unlock chain)
//   engine    { carKeys, driverKeys, rigs, damage, coreWeapons, looks, lines, triggers }: the game's own tables
//   sims      { lap(course), pack(course), boss(boss, course) }: sims.js, or a cached copy of it
//   io        { read(path) -> bytes or null, list(dir) -> paths }: the pack's files (voice recordings and lists)
//   audio     { mp3Seconds(bytes), kbps, rate }: the house recording format (tools/elevenlabs.mjs BOSS_FORMAT)
//   site      path -> null, or why that path would not be published (tools/deploy.mjs)
//   measures  { [course key]: { worldBytes, bakeMs, compositeMs } } and ref: { bakeMs, compositeMs } for budgets
import { buildTrack } from '../track/buildTrack.js';
import { wordPlan } from '../ui/transmission.js';
import { BUDGETS } from './budgets.js';
import { validatePack, validateAcross, withDefaults, finding, text, courseFile } from './schema.js';
import { trackDef, lapSim, packSim, bossSim, LAP, PACK } from './sims.js';

export { text };
export const LENGTH = [350, 420];   // a course's lap, tiles (tests/courses.test.js)
export const RUNWAY = 12;           // tiles of drivable road after a launch pad
export const DROP = 12;             // a jump: a drop of at least this between two points
export const GRID = 12;             // tiles behind the line the starting grid takes up (8 cars, 4 rows)
export const SHARE = { near: 3, step: 2, most: 0.3 }; // two courses share a spot of road within `near` tiles; at most 30%
export const LINE_MIN = { intro: 6, taunt: 6, other: 1 }; // lines a group needs (a transmission picks the 1st and 6th)
// The slots a line may fill ({name} and so on): the announcer's own, plus {boss}.
export const LINE_SLOTS = new Set(['a', 'b', 'boss', 'car', 'giver', 'item', 'killer', 'lap', 'last', 'leader', 'loser', 'name', 'place', 'second', 'taker', 'track', 'victim', 'winner']);
const times = n => `${n} time${n === 1 ? '' : 's'}`;
const NOT_SHIPPED = f => /(^|\/)docs\//.test(f) || /\.md$/i.test(f) || /\.test\.js$/.test(f);

const tracks = new WeakMap(); // course -> its built track, once per run
const built = c => { if (!tracks.has(c)) tracks.set(c, buildTrack(trackDef(c))); return tracks.get(c); };
const allCourses = ctx => ctx.packs.flatMap(p => (Array.isArray(p?.courses) ? p.courses.map(c => ({ pack: p.key, c })) : []));

// ---- the checks, in the order the table prints them ----------------------------------------------------------
export const CHECKS = [
  { id: 'manifest', name: 'Manifest complete', run: (p, ctx) => [...validatePack(p), ...validateAcross(ctx.packs).filter(f => f.pack === p.key)] },
  { id: 'courses', name: 'Courses built right', run: courseShape },
  { id: 'grid', name: 'Hazards clear of the grid', run: hazardsClearOfGrid },
  { id: 'lap', name: 'Autopilot laps every course', heavy: true, run: autopilotLap },
  { id: 'pack', name: 'CPU pack finishes every course', heavy: true, run: cpuPackFinish },
  { id: 'road', name: 'Courses look different', run: sharedRoad },
  { id: 'theme', name: 'World theme complete', run: themeCheck },
  { id: 'boss', name: 'Boss beatable but the favourite', heavy: true, run: bossTune },
  { id: 'lines', name: 'Announcer lines exist', run: lineGroups },
  { id: 'voice', name: 'Recordings exist, right format, timed', run: recordings },
  { id: 'toys', name: 'Cars and weapons exist and are gated', run: toys },
  { id: 'unlock', name: 'Unlock chain has no dead end', run: unlockChain },
  { id: 'budgets', name: 'Within budgets', run: budgets },
  { id: 'published', name: 'Files would be published', run: published },
];

// Every check on every pack (or the ones named). -> rows { pack, check, name, status: pass|fail|skip, findings, note }
export function runChecks(ctx, { packs = ctx.packs, only = null, skip = [] } = {}) {
  const rows = [];
  for (const p of packs) {
    const broken = validatePack(p).length > 0; // the other checks assume the manifest's shape
    for (const c of CHECKS) {
      if ((only && !only.includes(c.id)) || skip.includes(c.id)) continue;
      const key = p?.key ?? '(no key)';
      if (broken && c.id !== 'manifest') { rows.push({ pack: key, check: c.id, name: c.name, status: 'skip', findings: [], note: 'the manifest must pass first' }); continue; }
      let r;
      try { r = c.run(broken ? p : withDefaults(p), ctx); } catch (e) { r = [finding(c.id, key, 'pack.js', '', `the check could not run: ${e.message}`)]; }
      if (r && !Array.isArray(r) && r.skip) rows.push({ pack: key, check: c.id, name: c.name, status: 'skip', findings: [], note: r.skip });
      else {
        const findings = Array.isArray(r) ? r : r.findings;
        rows.push({ pack: key, check: c.id, name: c.name, status: findings.length ? 'fail' : 'pass', findings, note: Array.isArray(r) ? '' : r.note ?? '' });
      }
    }
  }
  return rows;
}

// ---- 2. courses: a closed loop of the right length, a pit, a pad with runway, a jump; data inside the lap ------
function courseShape(p) {
  const out = [], kinds = new Set(p.hazards.map(h => h.kind));
  for (const c of p.courses) {
    const F = courseFile(c), bad = (field, msg) => out.push(finding('courses', p.key, F, field, msg));
    let track;
    try { track = built(c); } catch (e) { bad('points', `the track builder could not build it: ${e.message}`); continue; }
    const L = track.length;
    if (!(L >= LENGTH[0] && L <= LENGTH[1])) bad('points', `make a lap of ${L.toFixed(0)} tiles: a course is ${LENGTH[0]} to ${LENGTH[1]}`);
    if (c.pits.length < 1 || c.pits.length > 2) bad('pits', `has ${c.pits.length} pits: a course has 1 or 2`);
    const pts = c.points;
    if (!pts.some((q, i) => q[2] - pts[(i + 1) % pts.length][2] >= DROP)) bad('points', `has no jump: no point drops ${DROP} or more to the next`);
    if (c.pads.length < 1) bad('pads', 'has no launch pad: a course needs one');
    for (const s of c.pads) {
      if (!(s >= 0 && s < L)) { bad('pads', `${s} is outside the lap (0 to ${L.toFixed(0)})`); continue; }
      for (let d = 0; d <= RUNWAY; d += 0.5) {
        const q = track.pointAt(s + d);
        if (!track.isDrivable(q.x, q.y)) { bad('pads', `the pad at ${s} has no runway ${d} tiles on: it needs ${RUNWAY} tiles of road`); break; }
      }
    }
    c.crates.forEach((s, i) => { if (!(s >= 0 && s < L)) bad(`crates[${i}]`, `${s} is outside the lap (0 to ${L.toFixed(0)})`); });
    (c.landmarks ?? []).forEach((l, i) => { if (l.x < 0 || l.y < 0 || l.x > c.size || l.y > c.size) bad(`landmarks[${i}]`, `at ${l.x}, ${l.y} is off the ${c.size}-tile map`); });
    (c.hazards ?? []).forEach((h, i) => { if (!kinds.has(h.kind)) bad(`hazards[${i}].kind`, `'${h.kind}' is not one of the pack's hazards (${[...kinds].join(', ') || 'it has none'})`); });
  }
  return out;
}

// ---- the world theme (src/kit/api.js THE WORLD THEME): its shape, its key named by every course, its props and
// landmark hooks, a landmark type for every course landmark, the ambience, and a backdrop or the stand-in ------------
const isFn = v => typeof v === 'function';
function themeCheck(p, ctx) {
  const th = p.theme, F = 'theme/theme.js', out = [], bad = (field, msg) => out.push(finding('theme', p.key, F, field, msg));
  if (th === null || typeof th !== 'object') return [finding('theme', p.key, 'pack.js', 'theme', 'names no world theme: import it from ./theme/theme.js (src/kit/api.js says what a theme holds)')];
  const first = [...ctx.packs].sort((a, b) => a.order - b.order)[0]?.key === p.key; // the default world and menu backdrop
  if (typeof th.key !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(th.key)) bad('key', `must be a camelCase key, got ${JSON.stringify(th.key)}`);
  for (const q of ctx.packs) if (q.key !== p.key && q.theme?.key === th.key && q.order < p.order) bad('key', `'${th.key}' is ${q.key}'s theme key too: each pack's is its own`);
  for (const f of ['painter', 'sea', 'glow']) if (!isFn(th[f])) bad(f, 'must be a function');
  for (const f of ['frame', 'overlay', 'backdrop']) if (th[f] !== undefined && !isFn(th[f])) bad(f, 'must be a function or left out');
  for (const c of p.courses) if (c.theme !== th.key && !(first && c.theme === undefined)) out.push(finding('theme', p.key, courseFile(c), 'theme', `is ${JSON.stringify(c.theme)}: it must name its pack's theme, '${th.key}'`));
  for (const [type, d] of Object.entries(th.props ?? {})) {
    if (!isFn(d?.model)) bad(`props.${type}.model`, 'must be a function that builds its voxel model');
    if (d?.glow !== undefined && !isFn(d.glow)) bad(`props.${type}.glow`, 'must be a function or left out');
    if (d?.smoke && !(typeof d.top === 'number')) bad(`props.${type}.top`, 'must be the px its smoke comes out at');
  }
  const lm = th.landmarks, used = p.courses.flatMap(c => (c.landmarks ?? []).map(l => [c, l.type]));
  if (lm !== undefined) {
    if (!Array.isArray(lm.types)) bad('landmarks.types', 'must list the landmark types a course may name');
    if (lm.models === null || typeof lm.models !== 'object') bad('landmarks.models', 'must map model keys to model makers');
    for (const f of ['warm', 'draw']) if (!isFn(lm[f])) bad(`landmarks.${f}`, 'must be a function');
    for (const f of ['live', 'ground']) if (lm[f] !== undefined && !isFn(lm[f])) bad(`landmarks.${f}`, 'must be a function or left out');
  }
  for (const [c, type] of used) if (!lm?.types?.includes(type)) out.push(finding('theme', p.key, courseFile(c), 'landmarks', `'${type}' is not a landmark type of the theme (${lm?.types?.join(', ') || 'it has none'})`));
  if (th.seaFx !== undefined && th.seaFx !== null && th.seaFx !== 'embers') bad('seaFx', `must be 'embers' or null, got ${JSON.stringify(th.seaFx)}`);
  if (th.ambient != null && (typeof th.ambient.sound !== 'string' || typeof th.ambient.gain !== 'number')) bad('ambient', 'must be { sound, gain } or null');
  if (th.backdrop === undefined) {
    if (first) bad('backdrop', "is missing: the first series' backdrop is every series' stand-in, so it must have one");
    else if (!p.placeholders.includes('backdrop')) bad('backdrop', "is missing and 'backdrop' is not in placeholders: list the stand-in (the menus show the first series' backdrop)");
  }
  return out;
}

// ---- 6. hazards clear of the starting grid --------------------------------------------------------------------
export const hazardSpan = (h, L) => (h.r != null ? [h.s - h.r, h.s + h.r] : [h.s0, h.s1 >= h.s0 ? h.s1 : h.s1 + L]);
function hazardsClearOfGrid(p) {
  const out = [];
  for (const c of p.courses) {
    if (!c.hazards?.length) continue;
    const L = built(c).length;
    c.hazards.forEach((h, i) => {
      const [a, b] = hazardSpan(h, L);
      for (let s = a; s <= b; s += 0.5) {
        const w = ((s % L) + L) % L;
        if (w >= L - GRID) { out.push(finding('grid', p.key, courseFile(c), `hazards[${i}]`, `${h.kind} reaches the starting grid at ${w.toFixed(1)} (the grid is the last ${GRID} tiles of the ${L.toFixed(0)}-tile lap)`)); break; }
      }
    });
  }
  return out;
}

// ---- 3, 4. driving: the autopilot laps it without falling; a CPU pack finishes it ------------------------------
function autopilotLap(p, ctx) {
  const out = [], lap = ctx.sims?.lap ?? lapSim;
  let worst = 0;
  for (const c of p.courses) {
    const r = lap(c);
    worst = Math.max(worst, r.secs);
    if (r.laps < 1) out.push(finding('lap', p.key, courseFile(c), '', `the test autopilot did not finish a lap in ${LAP.maxSecs} s (it fell ${times(r.falls)})`));
    else if (r.falls > 0) out.push(finding('lap', p.key, courseFile(c), '', `the test autopilot fell off ${times(r.falls)} in a lap: the road loses a car that just follows it`));
  }
  return { findings: out, note: `slowest lap ${worst.toFixed(1)} s` };
}
function cpuPackFinish(p, ctx) {
  const out = [], pack = ctx.sims?.pack ?? packSim;
  for (const c of p.courses) {
    const r = pack(c);
    if (r.finished < PACK.need) out.push(finding('pack', p.key, courseFile(c), '', `only ${r.finished} of ${r.of} CPU cars finished in ${PACK.maxSecs} s: at least ${PACK.need} must`));
  }
  return out;
}

// ---- 5. courses look different: at most 30% shared road with another course of the series (a course may play like
// another series' course on purpose: the manifest's playsLike); every seed in the game differs -------------------
const dense = new WeakMap();
function road(c) {
  if (!dense.has(c)) { const t = built(c), pts = []; for (let s = 0; s < t.length; s += SHARE.step) pts.push(t.pointAt(s)); dense.set(c, pts); }
  return dense.get(c);
}
export const sharedShare = (a, b) => { const A = road(a), B = road(b); return A.filter(q => B.some(r => Math.hypot(q.x - r.x, q.y - r.y) <= SHARE.near)).length / A.length; };
function sharedRoad(p, ctx) {
  const out = [];
  for (const c of p.courses) {
    for (const o of p.courses) {
      if (o === c) continue;
      const share = sharedShare(c, o);
      if (share > SHARE.most) out.push(finding('road', p.key, courseFile(c), '', `shares ${(share * 100).toFixed(0)}% of its road with ${courseFile(o)}: at most ${SHARE.most * 100}% within a series`));
    }
    for (const o of allCourses(ctx)) if (o.c !== c && o.c.seed === c.seed) out.push(finding('road', p.key, courseFile(c), 'seed', `${c.seed} is also ${o.pack}/${courseFile(o.c)}'s: every course in the game has its own`));
  }
  return out;
}

// ---- 7. the boss wins within the tuned bound against roster CPUs on the finale ---------------------------------
function bossTune(p, ctx) {
  const boss = ctx.sims?.boss ?? bossSim, finale = p.courses.at(-1), t = p.boss.tune;
  const r = boss(p.boss, finale);
  const note = `won ${r.wins} of ${r.of} (${r.record}) on ${finale.key}`;
  if (r.wins > t.wins[1]) return { findings: [finding('boss', p.key, 'boss/boss.js', 'tune', `${p.boss.driver.name} won ${r.wins} of ${r.of} races (${r.record}) on ${finale.key}: more than ${t.wins[1]}, so he is too hard to beat`)], note };
  if (r.wins < t.wins[0]) return { findings: [finding('boss', p.key, 'boss/boss.js', 'tune', `${p.boss.driver.name} won ${r.wins} of ${r.of} races (${r.record}) on ${finale.key}: fewer than ${t.wins[0]}, so he is not the favourite`)], note };
  return { findings: [], note };
}

// ---- 9. every line group the pack names is in the bank, with enough lines and known slots ----------------------
function lineGroups(p, ctx) {
  const lines = { ...(ctx.engine?.lines ?? {}), ...(p.lines.module?.LINES ?? {}) };
  const triggers = { ...(ctx.engine?.triggers ?? {}), ...(p.lines.module?.TRIGGERS ?? {}) };
  if (!Object.keys(lines).length) return { skip: 'no line bank given' };
  const out = [], bad = (field, msg) => out.push(finding('lines', p.key, 'pack.js', field, msg));
  const named = [['lines.intro', p.lines.intro, LINE_MIN.intro], ['lines.taunt', p.lines.taunt, LINE_MIN.taunt],
    ...Object.entries(p.lines.mel ?? {}).map(([k, g]) => [`lines.mel.${k}`, g, LINE_MIN.other])];
  for (const [field, g, min] of named) {
    const got = lines[g];
    if (!Array.isArray(got)) { bad(field, `names the line group '${g}', which is not in the line bank`); continue; }
    if (got.length < min) bad(field, `'${g}' has ${got.length} lines: it needs at least ${min}`);
    if (!triggers[g]) bad(field, `'${g}' has no entry in the bank's TRIGGERS (priority, chance, cooldown), so it can never play`);
    got.forEach((l, i) => { for (const m of String(l).matchAll(/\{(\w+)\}/g)) if (!LINE_SLOTS.has(m[1])) bad(field, `'${g}' line ${i + 1} has the slot {${m[1]}}, which nothing fills`); });
  }
  // a transmission's spoken beats say lines the pack has
  for (const [name, script] of Object.entries(p.transmissions?.scripts ?? {})) {
    script.forEach((b, i) => { if (b.says && !(b.says in (p.transmissions.says ?? {}))) out.push(finding('lines', p.key, 'transmissions.js', `${name}[${i}].says`, `'${b.says}' is not one of the boss's spoken lines`)); });
  }
  return out;
}

// ---- 10. every recording: there, mono MP3 at the house rate, its length right, its words timed -----------------
// The first MPEG frame header of an MP3: { kbps, rate, mono } (MPEG-1 layer III), or null.
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], RATES = [44100, 48000, 32000];
export function mp3Header(b) {
  if (!b || b.length < 4) return null;
  let i = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  while (i + 4 <= b.length && !(b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0)) i++;
  if (i + 4 > b.length) return null;
  return { kbps: KBPS[b[i + 2] >> 4] ?? 0, rate: RATES[(b[i + 2] >> 2) & 3] ?? 0, mono: b[i + 3] >> 6 === 3 };
}
const json = (io, path) => { const b = io.read(path); if (!b) return undefined; try { return JSON.parse(String(b)); } catch (e) { return { $bad: e.message }; } };
function recordings(p, ctx) {
  if (!ctx.io) return { skip: 'no file access given' };
  const out = [], v = p.voice, M = `${v.dir}/manifest.json`, W = `${v.dir}/words.json`;
  const bad = (file, field, msg) => out.push(finding('voice', p.key, file, field, msg));
  const manifest = json(ctx.io, M);
  if (manifest === undefined) {
    if (!p.placeholders.includes('voice')) bad('pack.js', 'placeholders', `has no recordings (${M} is missing) and does not list 'voice' as a stand-in`);
    return out;
  }
  if (manifest.$bad || !Array.isArray(manifest)) { bad(M, '', `is not a list of recordings: ${manifest.$bad ?? 'not a list'}`); return out; }
  const words = json(ctx.io, W);
  if (words === undefined) bad(W, '', 'is missing: every recording needs its word timings (node tools/elevenlabs.mjs boss align)');
  else if (words.$bad) { bad(W, '', `is not readable: ${words.$bad}`); return out; }
  const { kbps, rate, mp3Seconds } = ctx.audio ?? {};
  for (const e of manifest) {
    const path = `${v.fileRoot}/${e.file}`, b = ctx.io.read(path);
    if (!b) { bad(M, e.id, `names ${path}, which is missing`); continue; }
    const h = mp3Header(b);
    if (!h) { bad(path, '', 'is not an MP3'); continue; }
    if (!h.mono) bad(path, '', 'is stereo: recordings are mono');
    if (kbps && h.kbps !== kbps) bad(path, '', `is ${h.kbps} kbps: recordings are ${kbps} kbps`);
    if (rate && h.rate !== rate) bad(path, '', `is ${h.rate} Hz: recordings are ${rate} Hz`);
    if (mp3Seconds && Math.abs(mp3Seconds(b) - e.seconds) > 0.05) bad(M, `${e.id}.seconds`, `says ${e.seconds} s but the file is ${mp3Seconds(b).toFixed(2)} s`);
    if (e.stale) { // its line was rewritten and the take waits to be recorded again: the game shows the words, no take
      if (!p.placeholders.includes('voice')) bad(M, e.id, "is stale (its line was rewritten) and the pack does not list 'voice' as a stand-in");
      continue;
    }
    if (words && !words.$bad) {
      const w = words[e.id]?.words;
      if (!w) bad(W, e.id, 'has no word timings: the words could type before he says them');
      else if (!wordPlan(e.text, w)) bad(W, e.id, `has timings whose words are not the line's words ("${String(e.text).slice(0, 40)}...")`);
    }
  }
  return { findings: out, note: `${manifest.length} recordings` };
}

// ---- 11. the cars and weapons the pack names exist and stay in their series ------------------------------------
function toys(p, ctx) {
  const E = ctx.engine;
  if (!E?.carKeys) return { skip: 'no game tables given' };
  const out = [], open = p.toys.open === true, stand = new Set(p.placeholders);
  const has = (table, key, own, ph) => !!(table?.[key] || own || stand.has(ph));
  const B = 'boss/boss.js', b = p.boss;
  if (E.driverKeys.includes(b.driver.key)) out.push(finding('toys', p.key, B, 'driver.key', `'${b.driver.key}' is a roster driver: a boss stays off the roster, so online never offers him`));
  if (E.carKeys.includes(b.car.key)) out.push(finding('toys', p.key, B, 'car.key', `'${b.car.key}' is a roster car: a boss car stays off the roster`));
  if (!has(E.rigs, b.car.key, b.rig, `rig:${b.car.key}`)) out.push(finding('toys', p.key, B, 'rig', `the boss car '${b.car.key}' has no rig (boss/rig.js), and 'rig:${b.car.key}' is not a listed stand-in`));
  if (!has(E.damage, b.car.key, b.damage, `damage:${b.car.key}`)) out.push(finding('toys', p.key, B, 'damage', `the boss car '${b.car.key}' has no built damage (boss/damage.js), and 'damage:${b.car.key}' is not a listed stand-in`));
  for (const c of p.cars) {
    const F = `cars/${c.key}/stats.js`;
    if (E.carKeys.includes(c.key)) out.push(finding('toys', p.key, F, 'key', `'${c.key}' is a roster car: series cars stay off the roster, so online never sees them`));
    if (!has(E.rigs, c.key, c.rig, `rig:${c.key}`)) out.push(finding('toys', p.key, F, 'rig', `'${c.key}' has no rig (cars/${c.key}/rig.js), and 'rig:${c.key}' is not a listed stand-in`));
    if (!has(E.damage, c.key, c.damage, `damage:${c.key}`)) out.push(finding('toys', p.key, F, 'damage', `'${c.key}' has no built damage, and 'damage:${c.key}' is not a listed stand-in`));
    if (c.series !== p.key && !open) out.push(finding('toys', p.key, F, 'series', `is ${c.series === undefined ? 'missing' : `'${c.series}'`}: the car would show outside its series (set series: '${p.key}', or open the pack's toys)`));
  }
  for (const w of p.weapons) {
    const F = `weapons/${w.key}/sim.js`;
    if (E.coreWeapons?.includes(w.key)) out.push(finding('toys', p.key, F, 'key', `'${w.key}' is a core weapon's key`));
    if (!has(E.looks, w.key, w.look, `look:${w.key}`)) out.push(finding('toys', p.key, F, 'look', `'${w.key}' has no look (weapons/${w.key}/look.js), and 'look:${w.key}' is not a listed stand-in`));
    if (w.series !== p.key && !open) out.push(finding('toys', p.key, F, 'series', `is ${w.series === undefined ? 'missing' : `'${w.series}'`}: the weapon would be in every crate and picker (set series: '${p.key}', or open the pack's toys)`));
  }
  return out;
}

// ---- 12. the unlock chain: one first series, every series reachable, no loop ----------------------------------
// A series not released (released: false) is a legal, closed end: players stop at the last released one (its
// champion screen says COMING SOON) and the locked one waits for its release. What players can never get past is a
// locked series in the middle: a released series that needs one, or a first series that is locked.
function unlockChain(p, ctx) {
  const out = [], by = new Map(ctx.packs.map(q => [q.key, q]));
  const roots = ctx.packs.filter(q => q.unlock?.needs === null).sort((a, b) => a.order - b.order);
  const bad = msg => out.push(finding('unlock', p.key, 'pack.js', 'unlock.needs', msg));
  if (roots.length > 1 && roots.indexOf(p) > 0) bad(`is null, and so is ${roots[0].key}'s: exactly one series is open from the start`);
  if (p.unlock?.needs === null && p.released !== true) out.push(finding('unlock', p.key, 'pack.js', 'released', 'is false on the first series: no player could play anything (release it)'));
  const seen = [p.key];
  let at = p;
  while (at.unlock?.needs != null) {
    const next = by.get(at.unlock.needs);
    if (!next) { bad(at === p ? `'${at.unlock.needs}' is no series: this one can never be opened` : `leads to '${at.key}', which needs '${at.unlock.needs}', which is no series: this one can never be opened`); break; }
    if (seen.includes(next.key)) { bad(`goes round in a loop (${[...seen, next.key].join(' needs ')}): none of them can ever be opened`); break; }
    if (p.released === true && next.released !== true) { bad(`leads to '${next.key}', which is not released: players can never open this released series (release '${next.key}' first, or lock this one)`); break; }
    seen.push(next.key);
    at = next;
  }
  return out;
}

// ---- 13. budgets: world size per course (exact); bake time and draw cost against the reference (the tool) -------
function budgets(p, ctx) {
  const m = ctx.measures;
  if (!m) return { skip: 'nothing measured (npm run check-series -- --perf measures time; the suite measures size)' };
  const lim = { ...BUDGETS, ...p.budgets }, out = [], notes = [];
  let biggest = 0, bake = 0, draw = 0;
  for (const c of p.courses) {
    const x = m[c.key], F = courseFile(c);
    if (!x) { out.push(finding('budgets', p.key, F, '', 'was not measured')); continue; }
    if (x.worldBytes != null) {
      biggest = Math.max(biggest, x.worldBytes);
      if (x.worldBytes > lim.worldMB * 1e6) out.push(finding('budgets', p.key, F, 'world', `bakes to ${(x.worldBytes / 1e6).toFixed(1)} MB: the budget is ${lim.worldMB} MB a course (a smaller map, or fewer raised decks)`));
    }
    if (x.bakeMs != null && m.ref?.bakeMs) {
      const r = x.bakeMs / m.ref.bakeMs;
      bake = Math.max(bake, r);
      if (r > lim.bakeVsRef) out.push(finding('budgets', p.key, F, 'bake', `bakes in ${x.bakeMs.toFixed(0)} ms, ${r.toFixed(2)}x the reference course's ${m.ref.bakeMs.toFixed(0)} ms: the budget is ${lim.bakeVsRef}x`));
    }
    if (x.compositeMs != null && m.ref?.compositeMs) {
      const r = x.compositeMs / m.ref.compositeMs;
      draw = Math.max(draw, r);
      if (r > lim.compositeVsRef) out.push(finding('budgets', p.key, F, 'draw', `draws a view in ${x.compositeMs.toFixed(2)} ms (median), ${r.toFixed(2)}x the reference course's ${m.ref.compositeMs.toFixed(2)} ms: the budget is ${lim.compositeVsRef}x`));
    }
  }
  if (biggest) notes.push(`biggest world ${(biggest / 1e6).toFixed(1)} of ${lim.worldMB} MB`);
  if (bake) notes.push(`slowest bake ${bake.toFixed(2)}x of ${lim.bakeVsRef}x`);
  if (draw) notes.push(`costliest draw ${draw.toFixed(2)}x of ${lim.compositeVsRef}x`);
  return { findings: out, note: notes.join('; ') };
}

// ---- 17. published: every file of the pack would be in the site ---------------------------------------------
function published(p, ctx) {
  if (!ctx.site) return { skip: 'no site rule given' };
  const named = [...(p.files ?? ctx.io?.list?.(p.dir) ?? [])];
  const manifest = ctx.io ? json(ctx.io, `${p.voice.dir}/manifest.json`) : undefined; // the recordings the game loads
  if (Array.isArray(manifest)) named.push(`${p.voice.dir}/manifest.json`, `${p.voice.dir}/words.json`, ...manifest.map(e => `${p.voice.fileRoot}/${e.file}`));
  const files = [...new Set(named)].filter(f => !NOT_SHIPPED(f));
  const out = [];
  if (!files.length) return [finding('published', p.key, 'pack.js', '', `has no files to publish (nothing found in ${p.dir})`)];
  for (const f of files) {
    const why = ctx.site(f);
    if (why) out.push(finding('published', p.key, 'pack.js', 'files', `name ${f}, which would not be published: ${why}`));
  }
  return { findings: out, note: `${files.length} files` };
}

// ---- plain-words table -----------------------------------------------------------------------------------------
// rows (runChecks) -> the lines a person reads: one per pack and check, PASS / FAIL / SKIP, then what is wrong.
export function table(rows) {
  const w = Math.max(...CHECKS.map(c => c.name.length)), lines = [];
  let last = null;
  for (const r of rows) {
    if (r.pack !== last) { lines.push('', `SERIES ${r.pack}`); last = r.pack; }
    const word = { pass: 'PASS', fail: 'FAIL', skip: 'skip' }[r.status];
    lines.push(`  ${word.padEnd(4)}  ${r.note ? `${r.name.padEnd(w)}  (${r.note})` : r.name}`);
    for (const f of r.findings) lines.push(`          - ${text(f)}`);
  }
  const fails = rows.filter(r => r.status === 'fail').length;
  lines.push('', fails ? `${fails} check${fails > 1 ? 's' : ''} FAILED` : `ALL PASS (${rows.filter(r => r.status === 'pass').length} checks${rows.some(r => r.status === 'skip') ? `, ${rows.filter(r => r.status === 'skip').length} skipped` : ''})`);
  return lines.join('\n');
}
