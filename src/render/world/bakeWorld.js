import { hash } from '../../core/iso.js';
import { NOISE, sample } from './noise.js';
import { abgr, rgbOf } from '../voxel/color.js';
import { KIND } from './kinds.js';
import { packLayers } from './packed.js';
import { themeOf } from '../../kit/packs.js';

// Pre-renders a track into an HD per-pixel layer (pure: no DOM). Every pixel gets a base colour and a
// kind; sea pixels are coloured per frame by composite.js, and "hot" pixels (ground lit by the sea, glowing
// fissures, cliff faces; Series 2's copper traces) flicker between their base and hot colours.
//   layer pixel of a grid point = origin + (gx - gy) * 28, (gx + gy) * 14 - gz * 1.75
// ONE baker for every series: what a world looks like is its THEME (its series pack's theme/theme.js, found by the key
// the course names, src/kit/packs.js themeOf; src/kit/api.js says what a theme holds), which paints the ground, the
// deck walls and the sea's edge; this file lays the tiles, finds the edges and packs the result, so every theme gets
// every speed-up and the packed format.
// The world keeps its layers packed (packed.js, audit G7):
//   { W, H, origin, spanL, spanR, spanAt, spanBase, spanKind, hotRow, hotBlock, hotColor, heat, props, toLayer,
//     ...the theme's own fields (its painter's extra: theme, and whatever the scene needs) }
// Read and write them through kindAt, baseAt, setBase, hotIndex, readRow, writeRow and setHot (packed.js, re-exported
// here); unpackLayers gives the plain per-pixel layers (base, hot, kind, heat) back, for tests and tools.
export { KIND, OWN_KIND } from './kinds.js';
export { packLayers, unpackLayers, kindAt, baseAt, rockBase, setBase, hotIndex, setHot, readRow, writeRow } from './packed.js';
const HX = 28, HY = 14, ZS = 1.75;
// raised-road side walls: the first series' deck-wall colours (its theme's wallColours), which the mark writers keep off
export const WALL = (themeOf().wallColours ?? []).map(abgr);

// Terrain rules shared by the baker, every theme and the tests: where the sea may go, and where the props stand.
export function makeTerrain(track) {
  const hw = track.halfWidth, def = track.def, N = track.size;
  const props = [];
  for (let x = 1; x < N - 1; x++) for (let y = 1; y < N - 1; y++) {
    if (hash(x, y, def.seed + 31) > 0.024) continue;
    const px = x + 0.5, py = y + 0.5;
    if (track.project(px, py).dist < hw + 2.5) continue;
    if (props.some(p => Math.hypot(p.x - px, p.y - py) < 4)) continue;
    props.push({ type: hash(x, y, def.seed + 32) < 0.6 ? 'stack' : 'beacon', x: px, y: py });
  }
  // props by map cell, so seaAt looks at the few props near a point instead of all of them
  const cells = Array.from({ length: N * N }, () => []);
  for (const q of props) cells[Math.floor(q.x) * N + Math.floor(q.y)].push(q);
  const nearProp = (gx, gy) => { // any prop within 1.3; the 2-cell window holds every such prop
    const x0 = Math.max(0, Math.floor(gx) - 2), x1 = Math.min(N - 1, Math.floor(gx) + 2);
    const y0 = Math.max(0, Math.floor(gy) - 2), y1 = Math.min(N - 1, Math.floor(gy) + 2);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      for (const q of cells[x * N + y]) if (Math.hypot(gx - q.x, gy - q.y) < 1.3) return true;
    }
    return false;
  };
  const rects = track.sea;
  const inRect = (gx, gy) => {
    for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (gx >= r[0] && gx < r[2] && gy >= r[1] && gy < r[3]) return true; }
    return false;
  };
  function seaAt(gx, gy, p = track.project(gx, gy)) {
    if (p.dist < hw + 1.5) return false;
    if (nearProp(gx, gy)) return false;
    if (inRect(gx, gy)) return true;
    const n = sample(NOISE, gx * 7, gy * 7);
    return n > 0.565 || Math.abs(n - 0.43) < 0.022; // lakes (about 30% of the open ground) and thin rivers
  }
  return { props, seaAt };
}

// theme: the world theme, by default the one the course names (src/kit/packs.js themeOf).
export function bakeWorld(track, theme = themeOf(track.def.theme)) {
  const N = track.size, terrain = makeTerrain(track);
  const padX = 64, padTop = 120, padBot = 40;
  const W = N * 2 * HX + 2 * padX, H = N * 2 * HY + padTop + padBot;
  const origin = { x: N * HX + padX, y: padTop };
  const base = new Uint32Array(W * H), hot = new Uint32Array(W * H), kind = new Uint8Array(W * H), heat = new Uint8Array(W * H);
  const put = (x, y, c, k, hc = 0, ht = 0) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    base[i] = abgr(c); kind[i] = k; hot[i] = hc ? abgr(hc) : 0; heat[i] = ht;
  };
  // the theme's painters for this track: ground(gx, gy, px, py, h, pitTile) paints one pixel through put; wall(left,
  // i, k, wallH, cx) -> the colour of a raised deck's side wall; edge: the sea's edge (below); props; extra fields
  const paint = theme.painter({ track, terrain, put, origin, W, H });
  const { ground, wall } = paint;

  const heightOf = (tx, ty) => { const t = track.tiles[tx]?.[ty]; return t && t.type === 'road' ? t.h : 0; };
  function drawTile(tx, ty) {
    const t = track.tiles[tx][ty];
    const raised = t.type === 'road' && t.h > 0, h = raised ? t.h : 0;
    const cx = origin.x + (tx - ty) * HX, top = Math.round(origin.y + (tx + ty) * HY - h * ZS);
    if (raised) { // side walls down to whatever is in front: the left face looks toward +y, the right face toward +x
      const drop = [Math.round(Math.max(0, h - heightOf(tx, ty + 1)) * ZS), Math.round(Math.max(0, h - heightOf(tx + 1, ty)) * ZS)];
      for (let i = 0; i < 2 * HX; i++) {
        const left = i < HX, y0 = left ? top + HY + (i >> 1) : top + 2 * HY - ((i - HX) >> 1), wallH = drop[left ? 0 : 1];
        for (let k = 0; k < wallH; k++) put(cx - HX + i, y0 + k, wall(left, i, k, wallH, cx), KIND.SOLID);
      }
    }
    for (let r = 0; r < 2 * HY; r++) {
      const half = r < HY ? (r + 1) * 2 : (2 * HY - r) * 2, py = top + r;
      for (let px = cx - half; px < cx + half; px++) {
        const a = (px - origin.x) / HX, b = (py - origin.y + h * ZS) / HY;
        ground((a + b) / 2, (b - a) / 2, px, py, h, t.type === 'pit');
      }
    }
  }
  for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) { const y = s - x; if (y >= 0 && y < N) drawTile(x, y); }

  // the map is an island in the sea: everything outside it is sea too. (Nothing painted it, so it is still BG here:
  // this pass reads BG as sea, and packLayers stores it as sea. BG is 0 and LAVA 2, so v | 2 is 2 for both.)
  if (KIND.BG !== 0 || KIND.LAVA !== 2 || KIND.SOLID !== 1 || KIND.HOT !== 3) throw new Error('bakeWorld expects KIND BG 0, SOLID 1, LAVA 2, HOT 3');

  // the sea sits below the ground: cliffs drop into it (the theme's edge.cliffRows), and ground right next to it
  // glows (edge.glowRows). Decided from a snapshot of the kinds, so converting one row never makes the next row look
  // like it is under rock. (A sea pixel's cliff is the ground nearest above it, within cliffRows rows with only sea
  // between: kept per column as the rows go down. Ground is the odd kinds, SOLID 1 and HOT 3; a theme's own pixel,
  // OWN_KIND 4, is neither, and breaks a cliff as the sea's edge.)
  const E = paint.edge, CLIFF = E.cliffRows, GLOW = E.glowRows;
  const was = kind.slice();
  const rockAt = new Int32Array(W).fill(-1e9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if ((was[i] | 2) === 2) { // sea (or still BG)
      const k = y - rockAt[x];
      if (k > CLIFF) continue;
      const c = E.cliff(k, x);
      base[i] = abgr(c); kind[i] = KIND.HOT; hot[i] = abgr(E.cliffHot(c, k)); heat[i] = E.cliffHeat(k);
    } else {
      if (!(was[i] & 1)) { rockAt[x] = -1e9; continue; } // a theme's own pixel
      rockAt[x] = y; // solid or hot ground
      if (was[i] !== KIND.SOLID) continue;
      for (let j = 1; j <= GLOW; j++) {
        if ((x + j < W && (was[i + j] | 2) === 2) || (x - j >= 0 && (was[i - j] | 2) === 2) || (y + j < H && (was[i + j * W] | 2) === 2)) {
          kind[i] = KIND.HOT; heat[i] = E.glowHeat(j); hot[i] = abgr(E.glowHot(rgbOf(base[i]), j));
          break;
        }
      }
    }
  }

  return withToLayer({ W, H, origin, ...packLayers(base, hot, kind, heat, W, H), props: paint.props, ...paint.extra });
}

// Gives a world (fresh, or cloned back from the bake worker, where functions can't travel) its grid-to-layer mapping.
export function withToLayer(world) {
  const { origin } = world;
  world.toLayer = (gx, gy, gz = 0) => [origin.x + (gx - gy) * HX, origin.y + (gx + gy) * HY - gz * ZS];
  return world;
}
