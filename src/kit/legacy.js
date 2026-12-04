// TEMPORARY: lane K7 deletes this file (docs/series-kit/KIT-DESIGN.md, lanes K0 and K7). The kit's checks (check.js)
// read a series in the full shape of a pack; the real packs (packs/<key>/, through the registry src/kit/packs.js)
// hold only part of it so far, and this fills in the rest from today's tables.
// From the real packs: the courses, the series' identity (key, name, order), released, unlock.needs, the stand-ins
// (placeholders), the pack's own files (lane K1); the boss (driver, car, finale upgrades, tune bound, screen words,
// transmission stamps, Mel's groups, voice id) and the shop words (lane K2); the world theme, whole (lane K3:
// pack.theme, packs/<key>/theme/: palettes, sea, props, landmarks, ambience, menu backdrop).
// Still adapted from the engine's tables, until each lane moves its part into the packs:
//   K4  the series cars (series/seriesCars.js), weapons (combat/weapons), toys switch (series/toys.js), hazard kinds
//       (track/hazards.js)
//   K5  the lines; the first series' transmission line groups (found by their words in ui/transmission.js's
//       CINDER_SAYS); the transmissions (ui/transmission.js); the boss on the grid (game/bossIntro.js KING_ON_GRID);
//       the voice folder (assets/audio/boss/<boss>/)
// It is the one file in src/kit/ allowed to name a series (the neutrality scan skips it). It holds no rules, only the
// facts today's code keeps outside its data, each marked where it lives.
import { PACKS } from './packs.js';
import { SERIES_CARS } from '../series/seriesCars.js';
import { WEAPON_LIST } from '../combat/weapons/index.js';
import { OPEN_SERIES_TOYS } from '../series/toys.js';
import { HAZARD } from '../track/hazards.js';
import { KING_ON_GRID } from '../game/bossIntro.js';
import { TRANSMISSIONS, CINDER_SAYS } from '../ui/transmission.js';
import { LINES } from '../audio/lines.js';

// the groups his transmission lines come from (ui/transmission.js reads them by name; found here by their words)
const groupOf = line => Object.keys(LINES).find(g => LINES[g].includes(line));
const FIRST = { lines: { intro: groupOf(CINDER_SAYS.intro1), taunt: groupOf(CINDER_SAYS.taunt1) }, onGrid: KING_ON_GRID,
  transmissions: { scripts: TRANSMISSIONS, says: CINDER_SAYS } };
// The shared engine files that still hold part of every series (the lines, the transmissions)
const STILL_SHARED = ['src/audio/lines.js', 'src/ui/transmission.js'];

// Pack manifests -> full packs. `t` is the registry's packs and the trunk's tables by default; a dry run may pass
// another branch's (its SERIES_CARS and WEAPON_LIST give its toys).
export function toPacks(t = { PACKS, SERIES_CARS, WEAPON_LIST, OPEN_SERIES_TOYS }) {
  return t.PACKS.map(m => {
    const b = m.boss, first = m.unlock.needs === null ? FIRST : {};
    const dir = `packs/${m.key}`;
    return {
      key: m.key, name: m.name, order: m.order, released: m.released === true,
      unlock: { needs: m.unlock.needs },
      courses: m.courses, // as the pack's course files hold them (key and quickRace included)
      theme: m.theme,     // the pack's own theme/theme.js
      boss: { ...b, onGrid: b.onGrid ?? first.onGrid ?? false },
      lines: { ...(b.lines ?? first.lines), ...(b.mel ? { mel: b.mel } : {}) },
      ...(m.shop ? { shop: m.shop } : {}),
      transmissions: first.transmissions,
      cars: Object.entries(t.SERIES_CARS ?? {}).filter(([, c]) => c.series === m.key).map(([key, c]) => ({ key, ...c })),
      weapons: (t.WEAPON_LIST ?? []).filter(w => w.series === m.key),
      toys: { open: !!t.OPEN_SERIES_TOYS },
      voice: { dir: `assets/audio/boss/${b.driver.key}`, fileRoot: 'assets' },
      // the hazard kinds (track/hazards.js HAZARD, one table for every series) its courses use
      hazards: Object.keys(HAZARD).filter(k => m.courses.some(c => (c.hazards ?? []).some(h => h.kind === k))).map(kind => ({ kind, ...HAZARD[kind] })),
      placeholders: m.placeholders ?? [],
      files: [`${dir}/pack.js`, ...m.courses.map(c => `${dir}/courses/${c.key}.js`), `${dir}/boss/boss.js`, ...(m.theme ? [`${dir}/theme/theme.js`] : []), ...STILL_SHARED],
      dir,
    };
  });
}

export const LEGACY_PACKS = toPacks();
