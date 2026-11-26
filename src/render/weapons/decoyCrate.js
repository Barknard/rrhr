import { add, smoke, zs, R } from '../fx/kit.js';

// DECOY CRATE's look: exactly a mystery crate. It is drawn by the scene's own crate drawer (k.crate: the same baked
// box, the same spin and bob, the same shadow), keyed by where it lies along the track as a real crate is, so nothing
// on screen tells them apart. The truth comes out in the blast (the shared explosion) with the crate's own planks
// flying out of it; one left to rot puffs away in a little smoke.
const PLANKS = [0xc08a3a, 0x8a5a2a, 0xffd23a];

export default {
  key: 'decoyCrate', short: 'DECOY', info: 'DROPPED: A FAKE CRATE THAT BLOWS UP',
  banner: 'BONUS: DECOY CRATE x2 - DROP IT!',
  icon: { pal: { a: '#ffd23a', b: '#c08a3a', c: '#8a5a2a', d: '#ff3b5c', e: '#111111' }, rows: [
    '......d..', '.....e...', 'aaaaaaaaa', 'abbbdbbba', 'abbbdbbca', 'abcbdbbba', 'abbbbbbba', 'abbcdbbba', 'aaaaaaaaa'] },
  // no decoy files yet: a quiet thud as it goes down (a crate landing would be better); the blast is the shared boom
  sounds: { fire: 'bump', hit: null },
  fx: {
    decoyBoom(fx, e, rng) {
      const z = zs(e.z) + 8;
      for (let k = 0; k < 14; k++) { const a = R(rng, 0, 6.283), sp = R(rng, 1.5, 4.5); add(fx, { kind: 'debris', x: e.x, y: e.y, z, floor: zs(e.z), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: R(rng, 60, 120), life: R(rng, 1.2, 2), max: 2, size: 3, color: PLANKS[k % 3] }); }
    },
    decoyFizzle(fx, e, rng) { smoke(fx, e.x, e.y, zs(e.z), 4, rng, { r0: 3, r1: 9, life: 1, color: 0x6a6070, lit: 0x8a8090, spread: 0.2, rise: 8 }); },
  },
  draw: {
    decoyCrate(ctx, e, k) { k.crate?.(e.x, e.y, e.z, e.phase ?? 0); },
  },
  banners: {
    decoyBoom: (e, player) => (e.target === player ? (e.car === player ? 'YOUR OWN DECOY!' : 'IT WAS A DECOY!') : e.car === player ? `YOUR DECOY GOT ${e.target.name}!` : null),
  },
};
