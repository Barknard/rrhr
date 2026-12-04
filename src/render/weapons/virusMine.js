import { add, sparks, carZ, zs, R } from '../fx/kit.js';
import { BALANCE } from '../../combat/balance.js';
import { hash } from '../../core/iso.js';

// VIRUS MINE's look: a little circuit chip lying on the road, a dark green board with gold pins down two sides, a
// black die with a red skull-eye LED that blinks once it is armed, and every few frames a slice of it jumps sideways
// in magenta and cyan, as a glitch on a screen. A boss's glitch patch is no chip at all: a square of fizzing TV static
// laid flat on the asphalt, new snow every frame, with a scanline rolling through it. An infected car carries a crown
// of flickering glitch blocks and a swapped-arrows mark over it for as long as its wheel is backwards.
const V = () => BALANCE.virusMine;
const SNOW = ['#101014', '#3a3a44', '#7a7a86', '#b8b8c4', '#f0f0f8'];

// The chip, centred at (x, y) on screen, `f` the glitch frame.
function chip(ctx, x, y, armed, f, blink) {
  const X = Math.round(x), Y = Math.round(y);
  ctx.fillStyle = 'rgba(5,3,10,0.55)'; ctx.fillRect(X - 6, Y + 1, 13, 3); // its shadow on the road
  ctx.fillStyle = '#c8a040'; // the gold pins, four a side
  for (let i = 0; i < 4; i++) { ctx.fillRect(X - 8, Y - 4 + i * 2, 2, 1); ctx.fillRect(X + 7, Y - 4 + i * 2, 2, 1); }
  ctx.fillStyle = '#0f4a2a'; ctx.fillRect(X - 6, Y - 5, 13, 9); // the board
  ctx.fillStyle = '#2a8a4a'; ctx.fillRect(X - 6, Y - 5, 13, 1);
  ctx.fillStyle = '#16141c'; ctx.fillRect(X - 4, Y - 3, 9, 5); // the die
  ctx.fillStyle = '#3a3a48'; ctx.fillRect(X - 4, Y - 3, 9, 1);
  ctx.fillStyle = armed ? (blink ? '#ff3b5c' : '#6a1020') : '#4a4a52'; ctx.fillRect(X - 1, Y - 2, 3, 2); // the LED
  if (armed && blink) { ctx.fillStyle = '#ffd0d8'; ctx.fillRect(X, Y - 2, 1, 1); }
  if (hash(f, X, 3) < 0.3) { // a glitch: a slice torn sideways, in the two colours a bad signal shows
    const row = Y - 5 + Math.floor(hash(f, Y, 5) * 8), shift = Math.round((hash(f, X, 7) - 0.5) * 10);
    ctx.fillStyle = '#ff2ad4'; ctx.fillRect(X - 6 + shift, row, 13, 1);
    ctx.fillStyle = '#29e3ff'; ctx.fillRect(X - 6 - shift, row + 1, 13, 1);
  }
}

// A square of TV static `r` tiles from its middle to each side, lying flat, as 3 px flecks.
function staticPatch(ctx, k, e, r, fade, f) {
  const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), hw = r * 56 * fade, hh = r * 28 * fade;
  if (hw < 2) return;
  const X = Math.round(x), Y = Math.round(y), roll = Math.floor(((k.t * 1.3) % 1) * 2 * hh) - hh;
  for (let dy = -hh; dy < hh; dy += 3) {
    const w = hw * (1 - Math.abs(dy + 1.5) / hh);
    for (let dx = -w; dx < w; dx += 3) {
      const v = hash(Math.round(dx) * 7 + f * 131, Math.round(dy), 11);
      ctx.fillStyle = Math.abs(dy - roll) < 3 ? '#e8fff4' : SNOW[Math.floor(v * SNOW.length)];
      ctx.fillRect(X + Math.round(dx), Y + Math.round(dy), 3, 3);
    }
  }
}

export default {
  key: 'virusMine', short: 'VIRUS', info: 'DROPPED: A CHIP THAT FLIPS STEERING',
  icon: { pal: { a: '#ff3b5c', b: '#0f4a2a', c: '#2a8a4a', d: '#16141c', e: '#c8a040', f: '#ff2ad4', g: '#29e3ff' }, rows: [
    '.........', '.e.e.e.e.', '.ccccccc.', '.bdddddb.', 'fbddaddb.', '.bdddddbg', '.bbbbbbb.', '.e.e.e.e.', '.........'] },
  // no virus files yet: the mine's clunk as it goes down, an electric zap as a car's wheel is hacked
  sounds: { fire: 'mine_drop', hit: null, events: { virusHit: 'arc_zap' } },
  fx: {
    virusDrop(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 6, rng, { speed: 2, up: 25, color: 0x29e3ff }); },
    virusHit(fx, e, rng) {
      const t = e.target, z = carZ(t);
      sparks(fx, t.x, t.y, z, 10, rng, { speed: 3, up: 40, color: 0xff2ad4 });
      sparks(fx, t.x, t.y, z, 10, rng, { speed: 3, up: 40, color: 0x29e3ff });
      for (let q = 0; q < 8; q++) add(fx, { kind: 'debris', x: t.x + R(rng, -0.3, 0.3), y: t.y + R(rng, -0.3, 0.3), z: z + 6, floor: z, vx: R(rng, -1.5, 1.5), vy: R(rng, -1.5, 1.5), vz: R(rng, 30, 60), life: R(rng, 0.4, 0.7), max: 0.7, size: 2, color: q % 2 ? 0x2a8a4a : 0xc8a040 });
    },
  },
  draw: {
    virusMine(ctx, e, k) {
      const n = V(), age = e.age ?? 0, life = e.life ?? n.life, f = Math.floor(k.t * 20);
      const fade = Math.min(1, 0.3 + age / 0.3) * Math.min(1, Math.max(0, (life - age) / 0.6)); // boots up, then dies away
      if (e.glitch) { staticPatch(ctx, k, e, e.r ?? n.r, fade, f); return; }
      if (fade <= 0) return;
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE);
      chip(ctx, x, y - 2, age >= n.arm, f, Math.floor(k.t * 4) % 2 === 0);
    },
  },
  car(ctx, car, k) {
    if (!(car.status?.virusMine?.flip > 0) || car.wrecked) return;
    const [x, y] = k.view(car.x, car.y, car.z * k.Z_SCALE), f = Math.floor(k.t * 15);
    for (let i = 0; i < 6; i++) { // glitch blocks flickering over the body
      if (hash(car.id + i, f, 1) < 0.35) continue;
      const bx = Math.round(x + (hash(i, f, 2) - 0.5) * 30), by = Math.round(y - 4 - hash(f, i, 4) * 18);
      ctx.fillStyle = i % 2 ? '#ff2ad4' : '#29e3ff'; ctx.fillRect(bx, by, 3 + (i % 3) * 2, 2);
    }
    const [mx, my] = k.view(car.x, car.y, car.z * k.Z_SCALE + 44), X = Math.round(mx), Y = Math.round(my);
    ctx.fillStyle = '#16141c'; ctx.fillRect(X - 6, Y - 5, 13, 11); // the swapped-arrows mark: this wheel is backwards
    ctx.fillStyle = f % 2 ? '#29e3ff' : '#ff2ad4';
    ctx.fillRect(X - 4, Y - 3, 8, 1); ctx.fillRect(X + 2, Y - 4, 1, 3); // right, on top
    ctx.fillRect(X - 3, Y + 2, 8, 1); ctx.fillRect(X - 3, Y + 1, 1, 3); // left, below
  },
  banners: {
    virusHit: (e, player) => (e.target === player ? 'STEERING HACKED!' : e.car === player ? `${e.target.name} HACKED!` : null),
  },
};
