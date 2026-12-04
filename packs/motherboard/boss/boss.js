// Computer Chip Charlie, Series 2's boss, and his Overclock: everything the game knows about him that is data. The
// registry (src/kit/packs.js) reads it from the manifest (pack.js `boss`); the engine never names him. The fields
// are Series 1's (packs/slagCircuit/boss/boss.js says what each means), plus:
//   lines         the line groups his transmissions speak (audio/lines.js) in his own voice, not Mel's
// He has no Mel groups of his own (`mel` left out): Mel greets him with her generic boss set, his name in the
// {boss} slot (Eddie's pick 4a, 2026-12-01).
// His car is fast and tricky where the Slaghog is heavy and brutal: a speedster's pace with a handler's turn-in,
// light and thin-skinned (tests/charlie.test.js has the tune on his home track). Its Glitch Trail: every few
// seconds a static patch behind it that scrambles the steering of whoever drives through it (combat/motherboard.js
// runs it from car.glitchTrail; lane K4 moves the trick into this pack). Same rhythm as the Molten Trail.
const trail = { every: 2.5, back: 1.0, r: 0.8, life: 8, arm: 0.25, scramble: 1.0, clear: 1.5, cap: 6 };

export default {
  driver: {
    key: 'charlie', name: 'COMPUTER CHIP CHARLIE', short: 'Charlie', look: "CRT Showman: a beige 80s TV stapled onto a bodybuilder's bleeding neck, in a tux two sizes too small", // docs/series2/CHARLIE.md
    mods: { speed: 0, accel: 0, handling: 0, grip: 0, armor: 0 },
    skill: { id: 'channelSurf', name: 'CHANNEL SURF', text: 'Owns the broadcast. Stay tuned, folks' }, fav: 'overclock',
  },
  car: { key: 'overclock', name: 'OVERCLOCK', cls: 'speedster', size: [1.36, 0.75], color: '#d8b040', maxSpeed: 7.4, accel: 8.5, brake: 13, turnRate: 3.7, grip: 6.5, mass: 0.9, armor: 90, glitchTrail: trail.every,
    trait: { name: 'GLITCH TRAIL', text: 'Drops a patch of static every few seconds that scrambles your steering' } },
  trail,
  upgrades: { engine: 2, armor: 1, tires: 2, nitro: 1 },
  tune: { laps: 2, wins: [2, 6], of: 8 },
  screen: {
    wins: 'CHARLIE WINS',
    champion: 'COMPUTER CHIP CHARLIE AND THE OVERCLOCK',
    beaten: ['YOU FINISHED BEHIND CHARLIE', 'RETRY FINALE: SAME PICKS, STRAIGHT BACK TO THE MAINFRAME'],
    takesSeat: "{boss} TAKES {name}'S SEAT FOR THE FINALE",
  },
  transmission: { signal: 'SIGNAL HIJACKED', threat: 'THREAT LEVEL: OVERCLOCKED' },
  lines: { intro: 'charlie_intro', taunt: 'charlie_taunt' },
  voice: { id: 'j9tNBBhFtyiVNEy3d1wQ' },
};
