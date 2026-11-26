import { sparks, rejitter, zs, carZ } from '../fx/kit.js';

// ARC COIL's look: a jagged blue bolt from the coil to each car it chains through, sparks where it lands.
export default {
  key: 'arc', short: 'ARC', info: 'LIGHTNING THAT CHAINS TO NEARBY CARS',
  icon: { pal: { a: '#e9fdff', b: '#29e3ff', c: '#1f6fb0' }, rows: [
    '....bbb..', '...bab...', '..bab....', '.bbaabb..', '..bbaab..', '....bab..', '...bab...', '..bab....', '..bb.....'] },
  sounds: { fire: 'arc_fire', hit: null, events: { zap: e => (e.targets?.length ? 'arc_zap' : 'arc_fizzle') }, extra: ['arc_zap', 'arc_fizzle'] },
  fx: {
    zap(fx, e, rng) {
      const bolt = { points: e.points.map(p => [...p]), age: 0, life: 0.35 };
      rejitter(bolt, rng);
      fx.bolts.push(bolt);
      for (const t of e.targets ?? []) sparks(fx, t.x, t.y, carZ(t), 14, rng, { blue: true, speed: 5 });
      if (!(e.targets ?? []).length) { const p = e.points[e.points.length - 1]; sparks(fx, p[0], p[1], zs(p[2] - 6), 8, rng, { blue: true }); }
    },
  },
};
