import { add, sparks, carZ, zs, R } from '../fx/kit.js';

// ZIP BOMB's look: a fat yellow folder with a tab on top and a zipper down its middle, tumbling ahead with its shadow
// on the road. When it unzips it bursts in a puff of white and yellow flecks and three little folders fly out, each
// trailing a short streak of grey static, with a blinking corner mark over the car it is after. A packet's hit is a
// spit of yellow sparks; one that runs out fizzles in grey.
const STATIC = [0xf0f0f8, 0x9a9aa6, 0x5a5a66];

// A folder at (x, y) on screen: big for the packed bomb, small for a packet.
function folder(ctx, x, y, big) {
  const X = Math.round(x), Y = Math.round(y), w = big ? 9 : 5, h = big ? 7 : 4, l = X - (w >> 1), t = Y - h;
  ctx.fillStyle = 'rgba(5,3,10,0.5)'; ctx.fillRect(l, Y + (big ? 6 : 4), w, 2); // its shadow on the road below
  ctx.fillStyle = '#16141c'; ctx.fillRect(l - 1, t - 1, w + 2, h + 2); // the outline
  ctx.fillStyle = '#ffd23a'; ctx.fillRect(l, t, w, h);
  ctx.fillStyle = '#ffe98a'; ctx.fillRect(l, t, w, 1);
  ctx.fillStyle = '#ffd23a'; ctx.fillRect(l, t - 2, big ? 4 : 2, 2); // the tab
  if (big) { // the zipper: dark teeth down the middle
    ctx.fillStyle = '#5a4a1a';
    for (let i = 1; i < h; i += 2) ctx.fillRect(X - 1 + (i & 2 ? 1 : 0), t + i, 1, 1);
  }
}

export default {
  key: 'zipBomb', short: 'ZIP BOMB', info: 'A PACKET THAT UNZIPS INTO THREE HOMING BITS',
  banner: 'BONUS: ZIP BOMB x2 - UNZIP IT!',
  icon: { pal: { a: '#ffd23a', b: '#ffe98a', c: '#5a4a1a', d: '#16141c' }, rows: [
    'dddd.....', 'daad.....', 'ddddddddd', 'dbbbbbbbd', 'daaacaaad', 'daaaacaad', 'daaacaaad', 'daaaacaad', 'ddddddddd'] },
  // no zip files yet: a launch pad's whump for the throw, an electric fizz as it unzips, a thud for each packet's hit
  sounds: { fire: 'pad_launch', hit: null, events: { zipSplit: 'arc_fizzle', zipHit: 'bump' } },
  fx: {
    zipLaunch(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 5, rng, { speed: 2, up: 20, color: 0xffd23a }); },
    zipSplit(fx, e, rng) {
      const z = zs(e.z);
      sparks(fx, e.x, e.y, z, 10, rng, { speed: 4, up: 40, color: 0xffd23a });
      sparks(fx, e.x, e.y, z, 8, rng, { speed: 3, up: 30, color: 0xf0f0f8 });
      fx.rings.push({ x: e.x, y: e.y, z, age: 0, life: 0.25, size: 0.3, color: 0xffe98a });
    },
    zipHit(fx, e, rng) {
      const t = e.target;
      sparks(fx, e.x, e.y, carZ(t) + 4, 10, rng, { speed: 4, up: 40, color: 0xffd23a });
      fx.shake = Math.max(fx.shake, 1);
    },
    zipFizzle(fx, e, rng) { sparks(fx, e.x, e.y, zs(e.z), 5, rng, { speed: 1.5, up: 15, color: 0x9a9aa6 }); },
  },
  // the static trails: a fleck or two of grey snow a frame where the packet just was
  emit: {
    zipBomb(fx, e, dt, rng) {
      add(fx, { kind: 'spark', x: e.x - (e.vx ?? 0) * 0.03, y: e.y - (e.vy ?? 0) * 0.03, z: zs(e.z) + R(rng, -2, 2), floor: 0, vx: R(rng, -0.5, 0.5), vy: R(rng, -0.5, 0.5), vz: R(rng, -5, 5), life: 0.12, color: STATIC[Math.floor(rng() * 3)] });
    },
    zipPacket(fx, e, dt, rng) {
      const h = e.heading ?? Math.atan2(e.vy ?? 0, e.vx ?? 1), c = Math.cos(h), s = Math.sin(h);
      for (let j = 0; j < 2; j++) add(fx, { kind: 'spark', x: e.x - c * (0.15 + j * 0.15), y: e.y - s * (0.15 + j * 0.15), z: zs(e.z) + R(rng, -2, 2), floor: 0, vx: R(rng, -0.6, 0.6), vy: R(rng, -0.6, 0.6), vz: R(rng, -6, 6), life: 0.1, color: STATIC[Math.floor(rng() * 3)] });
    },
  },
  draw: {
    zipBomb(ctx, e, k) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE), bob = Math.floor(k.t * 12) % 2;
      folder(ctx, x, y + bob, true);
    },
    zipPacket(ctx, e, k) {
      const [x, y] = k.view(e.x, e.y, e.z * k.Z_SCALE);
      folder(ctx, x, y, false);
      const t = e.target;
      if (t && !t.wrecked && Math.floor(k.t * 8) % 2) { // the lock: yellow corner marks over the car it is after
        const [lx, ly] = k.view(t.x, t.y, t.z * k.Z_SCALE + 10), X = Math.round(lx), Y = Math.round(ly);
        ctx.fillStyle = '#ffd23a';
        ctx.fillRect(X - 12, Y - 8, 4, 1); ctx.fillRect(X - 12, Y - 8, 1, 4);
        ctx.fillRect(X + 9, Y - 8, 4, 1); ctx.fillRect(X + 12, Y - 8, 1, 4);
        ctx.fillRect(X - 12, Y + 8, 4, 1); ctx.fillRect(X - 12, Y + 5, 1, 4);
        ctx.fillRect(X + 9, Y + 8, 4, 1); ctx.fillRect(X + 12, Y + 5, 1, 4);
      }
    },
  },
  banners: {
    zipSplit: (e, player) => (e.car === player ? 'UNZIPPED!' : null),
  },
};
