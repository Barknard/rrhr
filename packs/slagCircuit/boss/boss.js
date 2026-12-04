// King Cinder, Series 1's boss, and his Slaghog: everything the game knows about him that is data. The registry
// (src/kit/packs.js) reads it from the manifest (pack.js `boss`); the engine never names him.
//   driver        his driver row: the select strips (once beaten), the HUD, Mel's {boss} name
//   car           his car's stats, with its key: heavy and brutal, the roster's top brawler pace with modest armor,
//                 grip and accel, slow to turn like every brawler. Tuned so he wins about half of the short finale
//                 check (`tune`, tests/boss.test.js)
//   trail         the Molten Trail's numbers (combat/abilities.js runs it from car.moltenTrail; lane K4 moves the
//                 trick itself into this pack)
//   upgrades      his store levels in the finale, so he stays about as beatable for an upgraded player as he was
//                 for a stock one
//   tune          the kit's bound: he wins wins[0]..wins[1] of `of` races of `laps` laps on the finale
//   screen        the beaten screen's title (wins), the champion screen's unlock line, the beaten screen's line and
//                 its retry hint, and the standings caption when he takes a benched rival's seat ({boss}, {name})
//   transmission  the transmission's stamps: what the boot screen says once the picture locks, the threat level
//   mel           Mel's reactions to him: his own line groups (audio/lines.js), one per boss call
//   voice         his ElevenLabs voice (tools/elevenlabs.mjs records his lines with it)
const trail = { every: 2.5, back: 1.0, damageMul: 0.5 };

export default {
  driver: {
    key: 'kingCinder', name: 'KING CINDER', short: 'King Cinder', look: 'Hulking molten-rock brute, obsidian crown, glowing seams',
    mods: { speed: 0, accel: 0, handling: 0, grip: 0, armor: 0 },
    skill: { id: 'kingsTemper', name: "KING'S TEMPER", text: 'Rules the Crucible. Bow, peasants' }, fav: 'slaghog',
  },
  car: { key: 'slaghog', name: 'SLAGHOG', cls: 'brawler', size: [1.43, 1.02], color: '#ff6a1a', maxSpeed: 7.75, accel: 7, brake: 15, turnRate: 3.3, grip: 8, mass: 2.0, armor: 110, moltenTrail: trail.every,
    trait: { name: 'MOLTEN TRAIL', text: 'Drops a burning slag patch behind it every few seconds' } },
  trail,
  upgrades: { engine: 3, armor: 2, tires: 1, nitro: 1 },
  tune: { laps: 2, wins: [2, 6], of: 8 },
  screen: {
    wins: 'KING CINDER WINS',
    champion: 'KING CINDER AND THE SLAGHOG',
    beaten: ['YOU FINISHED BEHIND THE KING', 'RETRY FINALE: SAME PICKS, STRAIGHT BACK TO THE CRUCIBLE'],
    takesSeat: "{boss} TAKES {name}'S SEAT FOR THE FINALE",
  },
  transmission: { signal: 'SIGNAL ACQUIRED', threat: 'THREAT LEVEL: MOLTEN' },
  mel: { boss_enter: 'boss_enter', boss_leads: 'boss_leads', boss_wrecked: 'boss_wrecked', boss_beaten: 'boss_beaten', boss_wins: 'boss_wins' },
  voice: { id: 'eOSnVS3zJ5rtlOVyM6S3' },
};
