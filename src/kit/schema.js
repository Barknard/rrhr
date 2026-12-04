// The series kit's manifest: what a pack is (docs/series-kit/KIT-DESIGN.md section 2.1) and the validator that
// says, in plain words, what is missing or wrong. Every finding names the pack, the file and the field:
//   rustBelt/courses/boltYard.js: hazards[2].kind 'fluxPool' is not one of the pack's hazards
// Pure: no files, no engine. check.js runs this first (check 'manifest'); the other checks assume it passed.
import { BUDGETS } from './budgets.js';

export const CAMEL = /^[a-z][a-zA-Z0-9]*$/;
export const UPGRADE_LINES = ['engine', 'armor', 'tires', 'nitro'];
export const MAX_LEVEL = 4;
export const CAR_CLASSES = ['brawler', 'speedster', 'handler', 'allRounder'];
export const CAR_NUMBERS = ['maxSpeed', 'accel', 'brake', 'turnRate', 'grip', 'mass', 'armor'];
export const WEAPON_SLOTS = ['forward', 'drop', 'self'];
// Mel's reactions to a boss: the announcer triggers a pack may point at its own line groups (pack.lines.mel)
export const MEL_BOSS_TRIGGERS = ['boss_enter', 'boss_leads', 'boss_wrecked', 'boss_beaten', 'boss_wins'];
// The stand-ins a pack may ship with while its real file is being made (pack.placeholders)
export const PLACEHOLDER = /^(voice|music|backdrop|theme|portrait|sprite|(rig|damage|look):[a-z][a-zA-Z0-9]*)$/;

// ---- findings ----
// { check, pack, file, field, msg }: one thing wrong. text(f) is the line a person reads.
export const finding = (check, pack, file, field, msg) => ({ check, pack, file, field, msg });
// a file inside the pack reads as <pack>/<file>; a repo path (today's series keep theirs outside any pack) as <pack>: <path>
export const text = f => `${f.pack}${/^(assets|src|tools|docs|packs|tests)\//.test(f.file) ? ': ' : '/'}${f.file}: ${f.field ? `${f.field} ` : ''}${f.msg}`;
export const courseFile = c => `courses/${typeof c?.key === 'string' ? c.key : '?'}.js`;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isInt = v => Number.isInteger(v);
const show = v => (v === undefined ? 'nothing' : typeof v === 'string' ? `'${v}'` : JSON.stringify(v)?.slice(0, 60) ?? String(v));

// The defaults a manifest may leave out.
export function withDefaults(pack) {
  const dir = pack.dir ?? `packs/${pack.key}`;
  return {
    released: false, toys: { open: false }, cars: [], weapons: [], hazards: [], placeholders: [], budgets: {}, music: {},
    ...pack,
    dir,
    voice: pack.voice ?? { dir: `${dir}/voice`, fileRoot: `${dir}/voice` },
  };
}

// One pack's manifest -> findings (empty: the shape is right).
export function validatePack(raw) {
  const out = [];
  const key = isObj(raw) && typeof raw.key === 'string' && raw.key ? raw.key : '(a pack with no key)';
  const bad = (file, field, msg) => out.push(finding('manifest', key, file, field, msg));
  if (!isObj(raw)) { bad('pack.js', '', 'the default export must be an object'); return out; }
  const p = withDefaults(raw);
  const M = 'pack.js';
  const str = (file, obj, field, path = field) => { if (typeof obj?.[field] !== 'string' || !obj[field].trim()) { bad(file, path, `must be some words, got ${show(obj?.[field])}`); return false; } return true; };
  const camel = (file, obj, field, path = field) => { if (typeof obj?.[field] !== 'string' || !CAMEL.test(obj[field])) { bad(file, path, `must be a camelCase key like 'rustBowl', got ${show(obj?.[field])}`); return false; } return true; };
  const arr = (file, obj, field, path = field) => { if (!Array.isArray(obj?.[field])) { bad(file, path, `must be a list, got ${show(obj?.[field])}`); return false; } return true; };

  camel(M, p, 'key');
  str(M, p, 'name');
  if (!isInt(p.order) || p.order < 1) bad(M, 'order', `must be the series number (1, 2, 3...), got ${show(p.order)}`);
  if (typeof p.released !== 'boolean') bad(M, 'released', `must be true or false, got ${show(p.released)}`);
  if (!isObj(p.unlock)) bad(M, 'unlock', `must be { needs: <the key of the series to beat first> } (null for the first series), got ${show(p.unlock)}`);
  else if (p.unlock.needs !== null && (typeof p.unlock.needs !== 'string' || !CAMEL.test(p.unlock.needs))) bad(M, 'unlock.needs', `must be a series key or null, got ${show(p.unlock.needs)}`);
  if (isObj(p.unlock) && p.unlock.legacyKey !== undefined && (typeof p.unlock.legacyKey !== 'string' || !p.unlock.legacyKey)) bad(M, 'unlock.legacyKey', `must be the key an old save holds (a new series leaves it out), got ${show(p.unlock.legacyKey)}`);

  // courses
  if (arr(M, p, 'courses')) {
    if (p.courses.length < 1) bad(M, 'courses', 'must list at least one course (the last is the finale)');
    p.courses.forEach((c, i) => validateCourse(c, i, p, bad));
  }

  // boss
  const B = 'boss/boss.js', b = p.boss;
  if (!isObj(b)) bad(B, '', `the pack must have a boss, got ${show(b)}`);
  else {
    if (!isObj(b.driver)) bad(B, 'driver', `must be { key, name, short, ... }, got ${show(b.driver)}`);
    else { camel(B, b.driver, 'key', 'driver.key'); str(B, b.driver, 'name', 'driver.name'); str(B, b.driver, 'short', 'driver.short'); }
    if (!isObj(b.car)) bad(B, 'car', `must be { key, name, cls, maxSpeed, ... }, got ${show(b.car)}`);
    else validateCarStats(b.car, B, 'car', bad, camel, str);
    if (!isObj(b.upgrades)) bad(B, 'upgrades', `must be his store levels { engine, armor, tires, nitro }, got ${show(b.upgrades)}`);
    else for (const l of UPGRADE_LINES) if (!isInt(b.upgrades[l]) || b.upgrades[l] < 0 || b.upgrades[l] > MAX_LEVEL) bad(B, `upgrades.${l}`, `must be a level from 0 to ${MAX_LEVEL}, got ${show(b.upgrades[l])}`);
    const t = b.tune;
    if (!isObj(t)) bad(B, 'tune', `must be { laps, wins: [fewest, most], of }, got ${show(t)}`);
    else {
      if (!isInt(t.laps) || t.laps < 1) bad(B, 'tune.laps', `must be a whole number of laps, got ${show(t.laps)}`);
      if (!isInt(t.of) || t.of < 1) bad(B, 'tune.of', `must be how many races the check runs, got ${show(t.of)}`);
      if (!Array.isArray(t.wins) || t.wins.length !== 2 || !t.wins.every(isInt) || t.wins[0] < 0 || t.wins[0] > t.wins[1] || t.wins[1] > t.of) bad(B, 'tune.wins', `must be [fewest, most] wins out of ${show(t.of)}, got ${show(t.wins)}`);
      else if (t.wins[1] >= t.of) bad(B, 'tune.wins', `lets the boss win every race (${t.wins[1]} of ${t.of}): he must be beatable`);
      else if (t.wins[0] < 1) bad(B, 'tune.wins', `lets the boss lose every race (${t.wins[0]} of ${t.of}): he must be the favourite`);
    }
    if (b.onGrid !== undefined && typeof b.onGrid !== 'boolean') bad(B, 'onGrid', `must be true or false, got ${show(b.onGrid)}`);
    // the words the screens and the standings print for him (ui/drawScreens.js, series/flow.js)
    if (!isObj(b.screen)) bad(B, 'screen', `must be { wins, champion, beaten: [line, retry hint], takesSeat }, got ${show(b.screen)}`);
    else {
      str(B, b.screen, 'wins', 'screen.wins'); str(B, b.screen, 'champion', 'screen.champion');
      if (!Array.isArray(b.screen.beaten) || b.screen.beaten.length !== 2 || !b.screen.beaten.every(x => typeof x === 'string' && x.trim())) bad(B, 'screen.beaten', `must be [the beaten screen's line, its retry hint], got ${show(b.screen.beaten)}`);
      if (str(B, b.screen, 'takesSeat', 'screen.takesSeat') && !b.screen.takesSeat.includes('{name}')) bad(B, 'screen.takesSeat', "must name the benched driver with {name} (and him with {boss})");
    }
    if (!isObj(b.transmission)) bad(B, 'transmission', `must be { signal, threat }, got ${show(b.transmission)}`);
    else { str(B, b.transmission, 'signal', 'transmission.signal'); str(B, b.transmission, 'threat', 'transmission.threat'); }
  }

  // lines
  if (!isObj(p.lines)) bad(M, 'lines', `must name the boss's line groups { intro, taunt, mel }, got ${show(p.lines)}`);
  else {
    camelOrSnake(p.lines, 'intro', 'lines.intro', bad); camelOrSnake(p.lines, 'taunt', 'lines.taunt', bad);
    if (p.lines.mel !== undefined) {
      if (!isObj(p.lines.mel)) bad(M, 'lines.mel', `must map Mel's boss calls to groups, got ${show(p.lines.mel)}`);
      else for (const [k] of Object.entries(p.lines.mel)) {
        if (!MEL_BOSS_TRIGGERS.includes(k)) bad(M, `lines.mel.${k}`, `is not one of Mel's boss calls (${MEL_BOSS_TRIGGERS.join(', ')})`);
        else camelOrSnake(p.lines.mel, k, `lines.mel.${k}`, bad);
      }
    }
  }

  // shop words (optional)
  if (p.shop !== undefined) {
    if (!isObj(p.shop)) bad(M, 'shop', `must be { title, lines, words, rewards }, got ${show(p.shop)}`);
    else {
      str(M, p.shop, 'title', 'shop.title');
      if (p.shop.lines !== undefined) for (const l of Object.keys(p.shop.lines)) if (!UPGRADE_LINES.includes(l)) bad(M, `shop.lines.${l}`, `is not a store line (${UPGRADE_LINES.join(', ')})`);
      for (const k of ['prices', 'price', 'prize']) if (k in p.shop) bad(M, `shop.${k}`, 'a pack names its shop, it never sets prices');
    }
  }

  // toys
  if (arr(M, p, 'cars')) p.cars.forEach((c, i) => { if (!isObj(c)) bad(M, `cars[${i}]`, `must be a car's stats, got ${show(c)}`); else validateCarStats(c, `cars/${c.key ?? i}/stats.js`, '', bad, camel, str); });
  if (arr(M, p, 'weapons')) p.weapons.forEach((w, i) => {
    const F = `weapons/${w?.key ?? i}/sim.js`;
    if (!isObj(w)) { bad(M, `weapons[${i}]`, `must be a weapon's registry entry, got ${show(w)}`); return; }
    camel(F, w, 'key'); str(F, w, 'name');
    if (!WEAPON_SLOTS.includes(w.slot)) bad(F, 'slot', `must be one of ${WEAPON_SLOTS.join(', ')}, got ${show(w.slot)}`);
  });
  if (arr(M, p, 'hazards')) p.hazards.forEach((h, i) => { if (!isObj(h) || !CAMEL.test(h.kind ?? '')) bad(M, `hazards[${i}]`, `must be { kind: <camelCase>, effect, ... }, got ${show(h)}`); });
  if (!isObj(p.toys) || typeof p.toys.open !== 'boolean') bad(M, 'toys', `must be { open: true or false }, got ${show(p.toys)}`);
  if (arr(M, p, 'placeholders')) p.placeholders.forEach((x, i) => { if (typeof x !== 'string' || !PLACEHOLDER.test(x)) bad(M, `placeholders[${i}]`, `${show(x)} is not a stand-in the kit knows (voice, music, backdrop, theme, portrait, sprite, rig:<car>, damage:<car>, look:<weapon>)`); });
  if (!isObj(p.music)) bad(M, 'music', `must map courses to { standIn: <course> }, got ${show(p.music)}`);

  // budgets: tighten only
  if (!isObj(p.budgets)) bad(M, 'budgets', `must be an object, got ${show(p.budgets)}`);
  else for (const [k, v] of Object.entries(p.budgets)) {
    if (!(k in BUDGETS)) bad(M, `budgets.${k}`, `is not a kit budget (${Object.keys(BUDGETS).join(', ')})`);
    else if (!isNum(v) || v <= 0) bad(M, `budgets.${k}`, `must be a number above 0, got ${show(v)}`);
    else if (v > BUDGETS[k]) bad(M, `budgets.${k}`, `${v} is looser than the kit's ${BUDGETS[k]}: a pack may only tighten a budget`);
  }
  return out;
}

function camelOrSnake(obj, field, path, bad) {
  if (typeof obj[field] !== 'string' || !/^[a-z][a-zA-Z0-9_]*$/.test(obj[field])) bad('pack.js', path, `must be the name of a line group like 'boss_intro', got ${show(obj[field])}`);
}

function validateCarStats(c, file, prefix, bad, camel, str) {
  const at = f => (prefix ? `${prefix}.${f}` : f);
  camel(file, c, 'key', at('key'));
  str(file, c, 'name', at('name'));
  if (!CAR_CLASSES.includes(c.cls)) bad(file, at('cls'), `must be one of ${CAR_CLASSES.join(', ')}, got ${show(c.cls)}`);
  for (const n of CAR_NUMBERS) if (!isNum(c[n]) || c[n] <= 0) bad(file, at(n), `must be a number above 0, got ${show(c[n])}`);
}

function validateCourse(c, i, p, bad) {
  const F = courseFile(c);
  const b = (field, msg) => bad(F, field, msg);
  if (!isObj(c)) { bad('pack.js', `courses[${i}]`, `must be a course, got ${show(c)}`); return; }
  if (typeof c.key !== 'string' || !CAMEL.test(c.key)) b('key', `must be a camelCase key like 'rustBowl', got ${show(c.key)}`);
  if (typeof c.name !== 'string' || !c.name.trim()) b('name', `must be the course's name, got ${show(c.name)}`);
  if (!isNum(c.size) || c.size < 20) b('size', `must be the map's size in tiles (20 or more), got ${show(c.size)}`);
  if (!isNum(c.width) || c.width <= 0) b('width', `must be the road's width in tiles, got ${show(c.width)}`);
  if (!Array.isArray(c.points) || c.points.length < 4) b('points', `must be the centreline, at least 4 points [x, y, height], got ${show(c.points)}`);
  else c.points.forEach((q, j) => {
    if (!Array.isArray(q) || q.length !== 3 || !q.every(isNum)) b(`points[${j}]`, `must be [x, y, height], got ${show(q)}`);
    else if (isNum(c.size) && (q[0] < 0 || q[1] < 0 || q[0] > c.size || q[1] > c.size)) b(`points[${j}]`, `[${q[0]}, ${q[1]}] is off the ${c.size}-tile map`);
  });
  if (!Array.isArray(c.pits)) b('pits', `must be a list (empty for none), got ${show(c.pits)}`);
  else c.pits.forEach((t, j) => {
    if (!isObj(t) || !isInt(t.seg) || !isNum(t.t0) || !isNum(t.t1) || t.t0 < 0 || t.t1 > 1 || t.t0 >= t.t1) b(`pits[${j}]`, `must be { seg, t0, t1 } with 0 <= t0 < t1 <= 1, got ${show(t)}`);
    else if (Array.isArray(c.points) && t.seg >= c.points.length) b(`pits[${j}].seg`, `${t.seg} is past the last segment (${c.points.length - 1})`);
  });
  for (const f of ['pads', 'crates']) if (!Array.isArray(c[f]) || !c[f].every(isNum)) b(f, `must be a list of distances along the lap, got ${show(c[f])}`);
  const sea = c.sea ?? c.lava;
  if (c.sea !== undefined && c.lava !== undefined) b('sea', "and 'lava' are the same field: give one");
  if (sea !== undefined && (!Array.isArray(sea) || !sea.every(r => Array.isArray(r) && r.length === 4 && r.every(isNum)))) b('sea', `must be a list of [x0, y0, x1, y1] fields, got ${show(sea)}`);
  if (!isInt(c.seed)) b('seed', `must be a whole number, got ${show(c.seed)}`);
  if (c.quickRace !== undefined && typeof c.quickRace !== 'boolean') b('quickRace', `must be true or false, got ${show(c.quickRace)}`);
  if (c.playsLike !== undefined && (typeof c.playsLike !== 'string' || !CAMEL.test(c.playsLike))) b('playsLike', `must be a course key, got ${show(c.playsLike)}`);
  if (c.hazards !== undefined) {
    if (!Array.isArray(c.hazards)) b('hazards', `must be a list, got ${show(c.hazards)}`);
    else c.hazards.forEach((h, j) => {
      const strip = isObj(h) && ['s0', 's1', 'off0', 'off1'].every(k => isNum(h[k]));
      const blob = isObj(h) && ['s', 'off', 'r'].every(k => isNum(h[k])) && h.r > 0;
      if (!isObj(h) || typeof h.kind !== 'string') b(`hazards[${j}]`, `must name its kind, got ${show(h)}`);
      else if (!strip && !blob) b(`hazards[${j}]`, 'must be a strip { s0, s1, off0, off1 } or a blob { s, off, r }');
    });
  }
  if (c.landmarks !== undefined) {
    if (!Array.isArray(c.landmarks)) b('landmarks', `must be a list, got ${show(c.landmarks)}`);
    else c.landmarks.forEach((l, j) => { if (!isObj(l) || typeof l.type !== 'string' || !isNum(l.x) || !isNum(l.y)) b(`landmarks[${j}]`, `must be { type, x, y }, got ${show(l)}`); });
  }
}

// Rules across every pack in the game: keys unique, series numbers unique, exactly one quick-race course.
export function validateAcross(packs) {
  const out = [];
  const seen = new Map();
  const claim = (kind, k, pack, file, field) => {
    if (typeof k !== 'string') return;
    const id = `${kind}:${k}`;
    if (seen.has(id)) out.push(finding('manifest', pack, file, field, `${kind} key '${k}' is already used by ${seen.get(id)}: keys must be unique across every series`));
    else seen.set(id, `${pack}/${file}`);
  };
  const orders = new Map();
  let quick = [];
  for (const raw of packs) {
    if (!isObj(raw)) continue;
    const p = withDefaults(raw), k = p.key;
    claim('series', k, k, 'pack.js', 'key');
    if (isInt(p.order)) { if (orders.has(p.order)) out.push(finding('manifest', k, 'pack.js', 'order', `${p.order} is also ${orders.get(p.order)}'s series number`)); else orders.set(p.order, k); }
    for (const c of Array.isArray(p.courses) ? p.courses : []) { claim('course', c?.key, k, courseFile(c), 'key'); if (c?.quickRace === true) quick.push({ pack: k, at: `${k}/${courseFile(c)}`, file: courseFile(c) }); }
    if (isObj(p.boss)) { claim('driver', p.boss.driver?.key, k, 'boss/boss.js', 'driver.key'); claim('car', p.boss.car?.key, k, 'boss/boss.js', 'car.key'); }
    for (const c of Array.isArray(p.cars) ? p.cars : []) claim('car', c?.key, k, `cars/${c?.key}/stats.js`, 'key');
    for (const w of Array.isArray(p.weapons) ? p.weapons : []) claim('weapon', w?.key, k, `weapons/${w?.key}/sim.js`, 'key');
  }
  // exactly one quick-race course: none is the first series' fault; a second is the fault of the pack that adds it
  const first = [...packs].filter(isObj).sort((a, b) => a.order - b.order)[0];
  if (!quick.length && first) out.push(finding('manifest', first.key, 'pack.js', 'courses', 'have no course with quickRace: true: exactly one course in the game is the quick race'));
  for (const q of quick.slice(1)) out.push(finding('manifest', q.pack, q.file, 'quickRace', `is true, and so is ${quick[0].at}'s: exactly one course in the game is the quick race`));
  return out;
}
