import { applyDamage } from '../damage.js';
import { alive, fwd } from './common.js';

// ARC COIL: lightning at the nearest car in a cone ahead, chaining on to cars bunched behind it.
// Widowmaker's legs conduct (arcWeak); Voltage's overcharge adds to every zap (src/drivers/skills.js).
const N = { range: 7, coneDeg: 30, chain: 4.5, links: 2, dmg: 10, chainDmg: 6 };

export default {
  key: 'arc', name: 'ARC COIL', slot: 'forward', from: 'start', crate: 1,
  numbers: N,
  ai: { use: 'ahead', range: 6.5, cone: 0.45 },
  events: ['zap'],
  launch(race, car) {
    const cone = Math.cos((N.coneDeg * Math.PI) / 180);
    const [dx, dy] = fwd(car);
    const cands = race.cars.filter(c => c !== car && alive(c) && Math.abs(c.z - car.z) < 20);
    let first = null, best = Infinity;
    for (const c of cands) {
      const rx = c.x - car.x, ry = c.y - car.y, d = Math.hypot(rx, ry);
      if (d > N.range || d < 1e-6 || (rx * dx + ry * dy) / d < cone) continue;
      if (d < best) { best = d; first = c; }
    }
    const points = [[car.x, car.y, car.z + 6]];
    const targets = [];
    if (first) {
      targets.push(first);
      while (targets.length < 1 + N.links) {
        const cur = targets[targets.length - 1];
        let next = null, nd = N.chain;
        for (const c of cands) {
          if (targets.includes(c)) continue;
          const d = Math.hypot(c.x - cur.x, c.y - cur.y);
          if (d <= nd) { nd = d; next = c; }
        }
        if (!next) break;
        targets.push(next);
      }
      for (const c of targets) points.push([c.x, c.y, c.z + 6]);
      targets.forEach((c, i) => applyDamage(race, c, (i ? N.chainDmg : N.dmg) * (c.stats.arcWeak ?? 1), car, 'arc'));
    } else {
      points.push([car.x + dx * 4, car.y + dy * 4, car.z + 6]); // fizzles into the air
    }
    race.events.push({ type: 'zap', car, points, targets });
  },
};
