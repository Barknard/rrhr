import { Z_SCALE } from '../core/iso.js';
import { composite } from './world/composite.js';
import { drawStamps, drawCraters } from './world/scars.js';
import { drawFx, drawDisc } from './fx/drawFx.js';
import { makeView } from './fx/view.js';
import { bakeModel } from './voxel/bake.js';
import { framesToCanvases } from './vehicleDraw.js';
import { shadowShape } from './shadow.js';
import { FLYOFF_TIME, FLYOFF_SINK } from '../physics/carPhysics.js';
import { crateModel } from './props.js';
import { drawHazards } from './hazards.js';
import { LOOK_LIST, DRAW_BY_ENTITY, CAR_DRAWS } from './weapons/index.js';
import { THEMES, themeOf } from '../kit/packs.js';
import { standings } from '../game/race.js';

// Draws a whole frame of the race in HD: the animated world, road marks and craters, launch pads, ground effects,
// then everything standing on the track depth-sorted (props, landmarks, crates, every weapon's entities as its look
// draws them, vehicles, trailers), then flying effects and the flash. Browser only. The world's own scenery (its
// props and landmarks) is its theme's (src/kit/api.js): drawn here through the theme's hooks, naming none.

export function bakeSceneSprites() {
  return {
    // every theme's props, by theme key and prop type
    props: Object.fromEntries(Object.values(THEMES).map(th => [th.key, Object.fromEntries(Object.entries(th.props ?? {}).map(([type, p]) => [type, framesToCanvases(bakeModel(p.model(), 1))[0]]))])),
    crate: framesToCanvases(bakeModel(crateModel(), 32)),
    weapons: Object.fromEntries(LOOK_LIST.filter(l => l.bake).map(l => [l.key, l.bake()])), // each look's own sprites
  };
}

// A theme's landmark models, each baked the first time it shows and kept (per theme); a world's are all baked on its
// first frame (the intro tour), so no landmark costs a hitch mid-race.
const MARKS = new WeakMap(), WARM = new WeakSet();
function landmarkSprite(lm) {
  let cache = MARKS.get(lm);
  if (!cache) MARKS.set(lm, (cache = new Map()));
  return key => {
    let s = cache.get(key);
    if (!s) cache.set(key, (s = framesToCanvases(bakeModel(lm.models[key](), 1))[0]));
    return s;
  };
}

const DEFAULT_SIZE = [1.2, 0.8]; // a car with no stats (never in a real race) still casts a shadow

// A vehicle shadow (shadow.js) as a canvas, made the first time that shape is drawn.
function shadowCanvas(sh) {
  if (sh.canvas) return sh.canvas;
  const c = document.createElement('canvas');
  c.width = sh.w; c.height = sh.h;
  const g = c.getContext('2d'), id = g.createImageData(sh.w, sh.h);
  new Uint32Array(id.data.buffer).set(sh.px);
  g.putImageData(id, 0, 0);
  return (sh.canvas = c);
}
// On the ground under a car or trailer: sized from its footprint, turned with its heading, smaller and thinner
// the higher it is above that spot. Drawn before any standing item, so it never lands on another car.
function castShadow(ctx, sx, sy, size, heading, height) {
  const sh = shadowShape(size, heading, height);
  ctx.drawImage(shadowCanvas(sh), Math.round(sx) - sh.ox, Math.round(sy) - sh.oy);
}

// A car flying off the track tumbles (rolls by its spin) and swells toward the camera at the top of the arc,
// then shrinks as it sinks into the sea; once it is under, only the splash shows.
function tumbleOf(car) {
  if (!car.flying) return null;
  const k = Math.min(1, car.flying.t / FLYOFF_TIME), sink = Math.max(0.3, Math.min(1, 1 + (car.z ?? 0) / 12));
  return { spin: car.flying.spin, scale: (1 + 0.35 * Math.sin(Math.PI * k)) * sink };
}
const sunk = car => (car.flying ? car.z < -8 : car.fallen && car.z <= FLYOFF_SINK + 1);

const blit = (ctx, s, x, y) => ctx.drawImage(s.canvas, Math.round(x) - s.ox, Math.round(y) - s.oy);

// s: { race, world, frame: { img, u32 }, cam: { x, y } (top-left of the view in layer px), t, fx, sprites,
//      vehicles: [{ car, rig, baked, anim }], vdraw, viewW, viewH }
export function drawScene(ctx, s) {
  const { race, world, cam, t, fx, sprites, vdraw } = s;
  const view = makeView(world.origin.x, world.origin.y, cam.x, cam.y); // (gx, gy, zPx = 0) -> [x, y] on the view (fx/view.js)
  const theme = themeOf(world.theme), lm = theme.landmarks; // the world's own look and its set pieces' hooks
  const lk = lm && { view, t, sprite: landmarkSprite(lm), standings }; // what a theme's landmark hooks get

  drawStamps(world, race.track, fx.stamps); // marks are written into the world once, never redrawn
  fx.stamps.length = 0;
  drawCraters(world, race);
  if (lm && world.landmarks && !WARM.has(world)) { WARM.add(world); for (const key of lm.warm(world)) lk.sprite(key); }
  lm?.live?.(world, race, lk); // a set piece that follows the race (Series 2: the Big Screen's mood)
  composite(world, cam.x, cam.y, t, s.frame.u32, s.viewW, s.viewH);
  ctx.putImageData(s.frame.img, 0, 0);

  // launch pads: blinking cyan chevrons painted on the road
  for (const pad of race.pads) {
    const blink = Math.floor(t * 6) % 3;
    for (let i = 0; i < 3; i++) {
      const along = (i - 1) * 0.7, gx = pad.x + Math.cos(pad.dir) * along, gy = pad.y + Math.sin(pad.dir) * along;
      const [x, y] = view(gx, gy, pad.z * Z_SCALE);
      const [tx, ty] = view(gx + Math.cos(pad.dir), gy + Math.sin(pad.dir), pad.z * Z_SCALE), len = Math.hypot(tx - x, ty - y);
      const ux = (tx - x) / len, uy = (ty - y) / len;
      ctx.fillStyle = i === blink ? '#bff6ff' : '#29e3ff';
      for (let k = -11; k <= 11; k++) {
        const back = Math.abs(k) * 0.6;
        ctx.fillRect(Math.round(x - uy * k - ux * back), Math.round(y + ux * k * 0.5 - uy * back), 3, 2);
      }
    }
  }

  drawHazards(ctx, race, view, t); // Series 2's track hazards (render/hazards.js); nothing on a course without any
  lm?.ground?.(ctx, world, race, lk); // a set piece painted on the ground under everything standing
  drawFx(ctx, fx, view, 'ground', t);

  const items = [];
  const add = (gx, gy, draw) => items.push({ d: gx + gy, draw });
  const propSprites = sprites.props[theme.key], props = theme.props ?? {};
  for (const p of world.props) {
    add(p.x, p.y, () => {
      const [x, y] = view(p.x, p.y, 0);
      drawDisc(ctx, x + 2, y + 1, 9, 8, 0x05030a);
      blit(ctx, propSprites[p.type], x, y);
      props[p.type]?.glow?.(ctx, x, y, t, p); // its lights (a blinking beacon, an LED)
    });
  }
  if (lm) for (const p of world.landmarks ?? []) add(p.x, p.y, () => lm.draw(ctx, p, lk)); // the course's set pieces
  // a mystery crate, spinning and bobbing (phase: where in its spin it is); a look may draw one too (a decoy)
  const crate = (gx, gy, gz, phase) => {
    const [x, y] = view(gx, gy, gz * Z_SCALE);
    drawDisc(ctx, x, y + 1, 6, 6, 0x05030a);
    blit(ctx, sprites.crate[Math.floor(t * 5 + phase) % 32], x, y - 8 - Math.round(Math.sin(t * 4 + phase) * 2.5));
  };
  for (const c of race.crates) if (c.active) add(c.x, c.y, () => crate(c.x, c.y, c.z, c.s));
  const k = { view, t, sprites, blit, crate, Z_SCALE }; // what a look's draw gets
  for (const e of race.entities) {
    const look = DRAW_BY_ENTITY[e.type];
    if (look) add(e.x, e.y, () => look.draw(ctx, e, k, sprites.weapons[look.key]));
  }
  // a vehicle's composite spans 112 px around its anchor: skip any whose box is entirely off the view
  const onScreen = (gx, gy, zPx) => { const [x, y] = view(gx, gy, zPx); return x > -112 && x < s.viewW + 112 && y > -112 && y < s.viewH + 112; };
  for (const v of s.vehicles) {
    const { car, rig, baked, anim } = v;
    if (sunk(car)) continue; // a wreck stays on the track as a burnt hulk until it respawns (anim.js)
    const size = car.stats?.size ?? DEFAULT_SIZE;
    if (onScreen(car.x, car.y, car.z * Z_SCALE)) {
      const g = race.track.groundAt(car.x, car.y);
      if (Number.isFinite(g) && !car.fallen) { const [sx, sy] = view(car.x, car.y, g * Z_SCALE); castShadow(ctx, sx, sy, size, car.heading, car.z - g); }
      add(car.x, car.y, () => {
        const [x, y] = view(car.x, car.y, car.z * Z_SCALE);
        vdraw.drawVehicle(ctx, v, x, y, t, tumbleOf(car));
        for (const d of CAR_DRAWS) d.draw(ctx, car, k, sprites.weapons[d.key]); // a weapon's mark on a car (a shield, a stun)
        if (car.bomb) {
          const [bx, by] = view(car.x, car.y, car.z * Z_SCALE + 44);
          drawDisc(ctx, bx, by, 4, 16, 0x16141c, 0x4a4652);
          ctx.fillStyle = Math.floor(t * (car.bomb.fuse < 1.5 ? 14 : 6)) % 2 ? '#ff3b5c' : '#ffe14a';
          ctx.fillRect(Math.round(bx) + 2, Math.round(by) - 7, 2, 3);
        }
        if (car.human) {
          const [hx, hy] = view(car.x, car.y, car.z * Z_SCALE + 54 + Math.sin(t * 5) * 2);
          ctx.fillStyle = '#000'; ctx.fillRect(Math.round(hx) - 4, Math.round(hy) - 1, 9, 6);
          ctx.fillStyle = car.color;
          ctx.fillRect(Math.round(hx) - 3, Math.round(hy), 7, 1); ctx.fillRect(Math.round(hx) - 2, Math.round(hy) + 1, 5, 1);
          ctx.fillRect(Math.round(hx) - 1, Math.round(hy) + 2, 3, 1); ctx.fillRect(Math.round(hx), Math.round(hy) + 3, 1, 1);
        }
      });
    }
    if (rig.trailerPose && car.trailers) {
      car.trailers.forEach((tr, index) => {
        if (!onScreen(tr.x, tr.y, tr.z * Z_SCALE)) return;
        const g = race.track.groundAt(tr.x, tr.y);
        if (Number.isFinite(g)) { const [sx, sy] = view(tr.x, tr.y, g * Z_SCALE); castShadow(ctx, sx, sy, size, tr.heading, tr.z - g); }
        add(tr.x, tr.y, () => {
          const [x, y] = view(tr.x, tr.y, tr.z * Z_SCALE);
          vdraw.blit(ctx, baked, rig.trailerPose(anim, { ...tr, index }, car, anim.hulk ? anim.t : t), tr.heading, x, y, null, vdraw.lookFor(anim, rig));
        });
      });
    }
  }
  items.sort((a, b) => a.d - b.d);
  for (const it of items) it.draw();

  drawFx(ctx, fx, view, 'air', t);
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,244,214,${Math.min(0.6, fx.flash * 5)})`; ctx.fillRect(0, 0, s.viewW, s.viewH); }
  return view;
}
