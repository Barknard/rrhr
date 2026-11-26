// The armour stages the owner picked: fresh, under 66%, under 33%, under 15% (about to blow), and the wreck's hulk
// beyond them. Pure. anim.js turns armour into a stage; vehicleDraw.js chars by it (`level`, out of 255: about that
// share of the visible surface burns); fx.js emitCarFx smokes by it.
//   level      the char when the car shows its fresh body (scorch only)
//   withBuilt  a lighter char over a built damaged body (pass 2), so its torn panels and bare metal stay readable
//   embers     0: none; 1: the burn front glows; 2: the hulk: embers scattered over the whole burnt shell
export const DAMAGE_STAGES = [
  { name: 'FRESH', under: Infinity, level: 0, withBuilt: 0, embers: 0 },
  { name: 'STAGE 1', under: 0.66, level: 64, withBuilt: 56, embers: 0 },
  { name: 'STAGE 2', under: 0.33, level: 132, withBuilt: 96, embers: 0 },
  { name: 'STAGE 3', under: 0.15, level: 200, withBuilt: 175, embers: 1 },
];
export const HULK = 4; // the stage a wreck is drawn at
export const HULK_STAGE = { name: 'HULK', level: 264, withBuilt: 264, embers: 2 }; // past 255: every charring pixel is char or soot
export const stageDef = s => (s >= HULK ? HULK_STAGE : DAMAGE_STAGES[s] ?? DAMAGE_STAGES[0]);

// armour fraction (0..1) -> 0..3. Anything not a finite number is a healthy car.
export function damageStage(frac) {
  if (!Number.isFinite(frac)) return 0;
  let s = 0;
  for (let k = 1; k < DAMAGE_STAGES.length; k++) if (frac < DAMAGE_STAGES[k].under) s = k;
  return s;
}
