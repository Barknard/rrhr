// Layered indexed-colour pixel sprites for the select-screen characters (16-bit style idle loops).
//
// A character is data (see vinnie.js): materials with hue-shifted ramps, PARTS (masses built from a few
// primitives and shaded from one light into 4-5 flat tones, with an optional checker dither on soft turns),
// hand-placed OVERLAYS (rows of palette characters for the face, cigar, chain and smoke), and FRAMES that name
// a layer offset (a 1 px breath) and which variants show (eyes shut, ember hot, smoke curl 2...). Each frame is
// composed once, then a post pass adds the tinted outlines, cast shadows, the rim light and cleans single pixels.
// Treatments (bold A / rendered B) are the same drawing through a different ramp and outline pass.
//
// Tones: 0 outline (darkest, tinted), 1 shadow, 2 mid, 3 light, 4 highlight, 'r' the rim light.

const L0 = [-0.55, -0.72, 0.6];
const LN = Math.hypot(...L0), LIGHT = L0.map(v => v / LN);

// ---- primitives --------------------------------------------------------------------------------------
// ['e', cx, cy, rx, ry]            ellipse
// ['c', x1, y1, x2, y2, r1, r2?]   capsule (tapered from r1 to r2)
// ['p', x1, y1, x2, y2, ...]       polygon
// ['r', x, y, w, h]                rectangle
// a leading '-' on the kind ('-e', '-p'...) subtracts.
function inside(pr, x, y) {
  const k = pr[0].replace('-', '');
  if (k === 'e') return ((x - pr[1]) / pr[3]) ** 2 + ((y - pr[2]) / pr[4]) ** 2 <= 1;
  if (k === 'r') return x >= pr[1] && x < pr[1] + pr[3] && y >= pr[2] && y < pr[2] + pr[4];
  if (k === 'c') {
    const [, x1, y1, x2, y2, r1, r2 = r1] = pr, dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) <= r1 + (r2 - r1) * t;
  }
  if (k === 'p') {
    let c = false;
    for (let i = 1, j = pr.length - 2; i < pr.length; j = i, i += 2) {
      const xi = pr[i], yi = pr[i + 1], xj = pr[j], yj = pr[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  throw new Error(`unknown primitive ${pr[0]}`);
}

// Signed distance to a primitive's edge (negative inside), so shading follows the true curve, not the pixel steps.
function sdf(pr, x, y) {
  const k = pr[0].replace('-', '');
  if (k === 'e') {
    const px = (x - pr[1]) / pr[3], py = (y - pr[2]) / pr[4], k0 = Math.hypot(px, py), k1 = Math.hypot(px / pr[3], py / pr[4]);
    return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(pr[3], pr[4]);
  }
  if (k === 'r') {
    const cx = pr[1] + pr[3] / 2, cy = pr[2] + pr[4] / 2, qx = Math.abs(x - cx) - pr[3] / 2, qy = Math.abs(y - cy) - pr[4] / 2;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
  }
  if (k === 'c') {
    const [, x1, y1, x2, y2, r1, r2 = r1] = pr, dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) - (r1 + (r2 - r1) * t);
  }
  let d = Infinity; // polygon: distance to the nearest edge, signed by inside()
  for (let i = 1, j = pr.length - 2; i < pr.length; j = i, i += 2) {
    const ax = pr[j], ay = pr[j + 1], ex = pr[i] - ax, ey = pr[i + 1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return inside(pr, x, y) ? -d : d;
}
// how deep a point sits inside a union of primitives minus the cut-outs
function depth(prims, x, y) {
  let d = 0;
  for (const pr of prims) if (pr[0][0] !== '-') d = Math.max(d, -sdf(pr, x, y));
  for (const pr of prims) if (pr[0][0] === '-') d = Math.min(d, sdf(pr, x, y));
  return d;
}

export const mirrorPrim = (pr, ax) => {
  const k = pr[0].replace('-', '');
  if (k === 'e') return [pr[0], 2 * ax - pr[1], ...pr.slice(2)];
  if (k === 'r') return [pr[0], 2 * ax - pr[1] - pr[3], ...pr.slice(2)];
  if (k === 'c') return [pr[0], 2 * ax - pr[1], pr[2], 2 * ax - pr[3], ...pr.slice(4)];
  return [pr[0], ...pr.slice(1).map((v, i) => (i % 2 ? v : 2 * ax - v))];
};

// the pixel box a primitive can touch: [x0, y0, x1, y1]
function primBox(pr) {
  const k = pr[0].replace('-', '');
  if (k === 'e') return [pr[1] - pr[3], pr[2] - pr[4], pr[1] + pr[3], pr[2] + pr[4]];
  if (k === 'r') return [pr[1], pr[2], pr[1] + pr[3], pr[2] + pr[4]];
  if (k === 'c') { const r = Math.max(pr[5], pr[6] ?? pr[5]); return [Math.min(pr[1], pr[3]) - r, Math.min(pr[2], pr[4]) - r, Math.max(pr[1], pr[3]) + r, Math.max(pr[2], pr[4]) + r]; }
  const xs = pr.slice(1).filter((_, i) => !(i % 2)), ys = pr.slice(1).filter((_, i) => i % 2);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function rasterMask(prims, W, H, fuzz = 0) {
  const m = new Uint8Array(W * H);
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0; // only the added primitives' box can be on
  for (const pr of prims) if (pr[0][0] !== '-') { const [a, b, c, d] = primBox(pr); bx0 = Math.min(bx0, a); by0 = Math.min(by0, b); bx1 = Math.max(bx1, c); by1 = Math.max(by1, d); }
  const ys = Math.max(0, Math.floor(by0) - 1), ye = Math.min(H, Math.ceil(by1) + 1), xs = Math.max(0, Math.floor(bx0) - 1), xe = Math.min(W, Math.ceil(bx1) + 1);
  for (let y = ys; y < ye; y++) for (let x = xs; x < xe; x++) {
    let on = false;
    for (const pr of prims) {
      if (pr[0][0] === '-') { if (on && inside(pr, x + 0.5, y + 0.5)) on = false; }
      else if (!on && inside(pr, x + 0.5, y + 0.5)) on = true;
    }
    if (on) m[y * W + x] = 1;
  }
  if (fuzz) { // a dithered edge (stubble, a shadow's soft end): drop every other pixel within fuzz of the edge
    const edge = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!m[y * W + x] || (x + y) & 1) continue;
      let near = false;
      for (let dy = -fuzz; dy <= fuzz && !near; dy++) for (let dx = -fuzz; dx <= fuzz; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < W && Y < H && !m[Y * W + X]) { near = true; break; }
      }
      if (near) edge.push(y * W + x);
    }
    for (const i of edge) m[i] = 0;
  }
  return m;
}

// ---- shading: inflate the mask into a height field and light it ---------------------------------------
function shadeMask(m, W, H, part) {
  const R = part.round ?? 6, v = new Float32Array(W * H).fill(NaN);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const [bcx, bcy, brx, bry] = part.dome ?? [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2];
  const bulge = part.bulge ?? 0.6;
  // the height at any point: a rounded edge R deep (a quarter circle in section), plus a dome over the whole part
  const hf = (x, y) => {
    const d = Math.max(0, depth(part.prims, x, y)), e = Math.min(d, R) / R;
    const u = 1 - ((x - bcx) / brx) ** 2 - ((y - bcy) / bry) ** 2;
    return R * Math.sqrt(Math.max(0, 1 - (1 - e) ** 2)) + bulge * Math.min(brx, bry) * Math.sqrt(Math.max(0, u));
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (!m[i]) continue;
    const X = x + 0.5, Y = y + 0.5, s = 0.5;
    const k = part.soften ?? 1; // < 1 flattens the form (a face plane that stays lit)
    let nx = -(hf(X + s, Y) - hf(X - s, Y)) * k, ny = -(hf(X, Y + s) - hf(X, Y - s)) * k, nz = 1;
    if (part.tilt) { nx += part.tilt[0]; ny += part.tilt[1]; }
    const n = Math.hypot(nx, ny, nz);
    nx /= n; ny /= n; nz /= n;
    v[i] = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] + (part.bias ?? 0);
  }
  return { v, box: [x0, y0, x1, y1] };
}

// ---- overlays ----------------------------------------------------------------------------------------
// rows of characters; '.' and ' ' are see-through; '<' darkens and '>' lightens what is under by one tone;
// any other character is looked up in the legend as 'material:tone' (tone 0..4 or r).
// Overlay options: on: [part names] paints only over those parts; under: stays behind nearer parts; follow: a print
// on a form (its material, but the tone of the shaded part under it, plus its own tone - 2).
function parseOverlay(ov, legend) {
  const rows = ov.rows, px = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.' || ch === ' ') return;
    if (ch === '<' || ch === '>') { px.push([x, y, ch]); return; }
    const spec = ov.legend?.[ch] ?? legend[ch];
    if (!spec) throw new Error(`overlay ${ov.name}: no legend entry for '${ch}'`);
    const [mat, tone] = spec.split(':');
    px.push([x, y, mat, tone === 'r' ? 'r' : Number(tone)]);
  }));
  return px;
}

// ---- building ----------------------------------------------------------------------------------------
const visible = (item, show) => !item.variant || (show[item.variant[0]] ?? null) === item.variant[1];

export function prepare(def) {
  const { w: W, h: H } = def;
  const parts = def.parts.map((p, id) => {
    const m = rasterMask(p.prims, W, H, p.fuzz), s = shadeMask(m, W, H, p);
    return { ...p, id, m, v: s.v, box: s.box };
  });
  // an overlay is rows of characters, or a generated pixel list [[x, y, 'material', tone]] (a cigar, a chain, smoke)
  const overlays = def.overlays.map((o, k) => ({ x: 0, y: 0, ...o, id: 1000 + k, px: o.px ?? parseOverlay(o, def.legend) }));
  return { def, parts, overlays, W, H };
}

const TONE_RIM = 5;
// Compose one frame into flat buffers: part id, z, material index, tone, light, flags (1 locked, 2 dithered).
function compose(prep, frame, tr) {
  const { def, parts, overlays, W, H } = prep, N = W * H;
  const show = { ...def.defaults, ...frame.show }, offs = frame.layers ?? {};
  const part = new Int16Array(N).fill(-1), z = new Float32Array(N).fill(-1e9), mat = new Uint8Array(N), tone = new Int8Array(N), v = new Float32Array(N), flag = new Uint8Array(N);
  const matIx = name => { const i = def.matOrder.indexOf(name); if (i < 0) throw new Error(`unknown material ${name}`); return i; };
  const items = [...parts.filter(p => visible(p, show)).map(p => ({ kind: 'p', z: p.z, it: p })), ...overlays.filter(o => visible(o, show)).map(o => ({ kind: 'o', z: o.z, it: o }))];
  items.sort((a, b) => a.z - b.z);
  for (const { kind, it } of items) {
    const [ox, oy] = offs[it.layer] ?? [0, 0];
    if (kind === 'p') {
      const [x0, y0, x1, y1] = it.box, mi = matIx(it.mat), th = (tr.thresholds?.[it.mat] ?? tr.thresholds?.default ?? [0.34, 0.6, 0.84]).map(t => t + (it.toneShift ?? 0));
      // a part cut by the frame's bottom ('b' in open) that moves up keeps reaching the bottom: its last row repeats
      const fill = oy < 0 && (it.open ?? '').includes('b') ? -oy : 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let rep = 0; rep <= (y === H - 1 ? fill : 0); rep++) {
        const i = y * W + x;
        if (!it.m[i]) continue;
        const X = x + ox, Y = y + oy + rep;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X;
        if (it.z < z[j]) continue;
        let val = it.v[i], t = 1;
        while (t < 4 && val >= th[t - 1]) t++;
        let fl = 0;
        if (tr.dither && it.soft) { // a 2 px checker band across a soft turn
          for (let k = 0; k < 3; k++) {
            const d = val - th[k];
            if (Math.abs(d) < (tr.ditherBand ?? 0.035)) { t = ((X + Y) & 1) ? k + 2 : k + 1; fl = 2; }
          }
        }
        part[j] = it.id; z[j] = it.z; mat[j] = mi; tone[j] = Math.min(t, it.maxTone ?? 4); v[j] = val; flag[j] = fl;
      }
    } else {
      for (const p of it.px) {
        const X = p[0] + it.x + ox, Y = p[1] + it.y + oy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X;
        if (it.on && !(part[j] >= 0 && it.on.includes(byId(prep, part[j]).name))) continue; // paint only over these parts
        if (p[2] === '<' || p[2] === '>') {
          if (part[j] < 0) continue;
          tone[j] = Math.max(0, Math.min(4, tone[j] + (p[2] === '<' ? -1 : 1))); flag[j] |= 1;
          continue;
        }
        if (it.under && part[j] >= 0 && z[j] > it.z) continue;
        if (it.follow) { // a print on a shaded part (polka dots): its own material, the tone of the form under it, shifted
          if (part[j] < 0) continue;
          mat[j] = matIx(p[2]); tone[j] = Math.max(1, Math.min(4, tone[j] + p[3] - 2)); flag[j] |= 1;
          continue;
        }
        part[j] = it.part != null ? it.id : part[j] >= 0 ? part[j] : it.id; z[j] = Math.max(z[j], it.z);
        mat[j] = matIx(p[2]); tone[j] = p[3] === 'r' ? TONE_RIM : p[3]; flag[j] = 1;
        if (!Number.isFinite(v[j])) v[j] = 0.5;
      }
    }
  }
  return { part, z, mat, tone, v, flag, W, H };
}

const byId = (prep, id) => (id >= 1000 ? prep.overlays[id - 1000] : prep.parts[id]);
const NB4 = [-1, 1, -1, 1];
// a fast id -> part/overlay lookup (null for -1), made once per prepared character
function infoOf(prep) {
  if (prep.info) return prep.info;
  const parts = prep.parts, ovs = prep.overlays;
  return (prep.info = id => (id < 0 ? null : id >= 1000 ? ovs[id - 1000] : parts[id]));
}

function postPass(prep, b, tr) {
  const { W, H, part, z, mat, tone, v, flag } = b, N = W * H;
  const info = infoOf(prep);
  const out = new Int8Array(tone);
  // 1. cast shadows: light from the upper left, so a caster darkens what lies below and right of it
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, p = info(part[i]);
    if (!p || flag[i] & 1 || p.noShadow) continue;
    for (let d = 1; d <= 4; d++) {
      const X = x - Math.round(d * 0.35), Y = y - d;
      if (X < 0 || Y < 0) break;
      const j = Y * W + X, q = info(part[j]);
      if (!q || part[j] === part[i] || !q.cast || z[j] <= z[i] || d > q.cast) continue;
      if (q.group && q.group === p.group) continue;
      out[i] = Math.max(1, out[i] - 1); break;
    }
  }
  // 2. clean single pixels (a tone none of its four neighbours share), never touching hand pixels or dither
  const nbs = new Int32Array(4);
  for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (part[i] < 0 || flag[i]) continue;
    let n = 0, same = false;
    for (let k = 0; k < 4; k++) {
      const j = i + NB4[k] * (k < 2 ? 1 : W);
      if (part[j] !== part[i] || flag[j] & 2) continue;
      nbs[n++] = j;
      if (out[j] === out[i]) same = true;
    }
    if (n < 3 || same) continue;
    // the most common neighbouring tone (ties: the darker)
    let best = -1, bestN = 0;
    for (let a = 0; a < n; a++) {
      let c = 0;
      for (let q = 0; q < n; q++) if (out[nbs[q]] === out[nbs[a]]) c++;
      if (c > bestN || (c === bestN && out[nbs[a]] < best)) { best = out[nbs[a]]; bestN = c; }
    }
    out[i] = best;
  }
  // 3. outlines: an outer edge against the background, an inner line where a part sits in front of another
  const edge = new Uint8Array(N); // 1 outer, 2 inner
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, p = info(part[i]);
    if (!p || flag[i] & 1 || p.noOutline) continue;
    let outer = false, inner = false, bgDir = 0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || X >= W || Y < 0) { if (Y < 0 || !(p.open ?? '').includes(X < 0 ? 'l' : 'r')) { outer = true; bgDir += dx + dy * 2; } continue; }
      if (Y >= H) continue; // the frame's bottom cuts the figure: no line
      const j = Y * W + X, q = info(part[j]);
      if (!q || q.noBlock) { outer = true; bgDir += dx + dy * 2; continue; }
      if (part[j] !== part[i] && z[j] < z[i] && !(p.group && p.group === q.group) && p.inner !== false) inner = true;
    }
    if (outer) edge[i] = 1; else if (inner) edge[i] = 2;
    if (outer) {
      const lit = v[i] > (tr.seloutAt ?? 9) && bgDir <= 0; // selective outline: a lit edge facing up/left
      out[i] = lit ? 1 : 0;
      b.bgDir = b.bgDir ?? new Int8Array(N); b.bgDir[i] = bgDir;
    } else if (inner) out[i] = p.inner != null && p.inner !== true ? Math.min(out[i], p.inner) : tr.innerTone ?? 0;
  }
  // 3b. thick-thin inking (the bold treatment): the line doubles on the shadow side (background right or below)
  if (tr.thick) {
    const add = [];
    for (let i = 0; i < N; i++) {
      if (!edge[i] || edge[i] === 3) continue;
      const x = i % W, y = (i / W) | 0;
      // an outer edge doubles away from the background; an inner line away from the part it sits in front of
      const bg = edge[i] === 1 ? (X, Y) => X >= W || (Y >= 0 && Y < H && X >= 0 && part[Y * W + X] < 0)
        : (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && part[Y * W + X] >= 0 && part[Y * W + X] !== part[i] && z[Y * W + X] < z[i];
      for (const [dx, dy] of [[1, 0], [0, 1]]) { // background to the right: thicken leftward; below: upward
        if (!bg(x + dx, y + dy) || x - dx < 0 || y - dy < 0) continue;
        const j = (y - dy) * W + x - dx;
        if (part[j] === part[i] && !edge[j] && !(flag[j] & 1)) add.push(j);
      }
    }
    for (const j of add) { out[j] = 0; edge[j] = 3; }
  }
  // 4. the lava rim: the pixel inside a shadow-side outer edge (facing right/down) takes the rim tone
  if (tr.rim) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, p = info(part[i]);
    if (!p || !p.rim || edge[i] || flag[i] & 1) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
      const j = i + dx + dy * W;
      if (edge[j] === 1 && part[j] === part[i] && (b.bgDir?.[j] ?? 0) > 0 && v[i] < (tr.rimBelow ?? 0.6)) { out[i] = TONE_RIM; break; }
    }
  }
  return { ...b, tone: out, edge };
}

// The keyline (bold treatment): a 1 px dark ring outside the whole silhouette.
function keyline(b, ink) {
  const { W, H, part } = b, k = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (part[i] >= 0) continue;
    const near = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < W && Y < H && part[Y * W + X] >= 0 && !b.noKey?.[Y * W + X]; });
    if (near) k[i] = ink;
  }
  return k;
}

// One character in one treatment, built a frame at a time on demand (the select screen builds frame 0 when a
// driver is first shown and the rest over the next screen frames). prep is made on the first frame() call.
// -> { w, h, palette (grows as frames are built; index 0 = clear), count, ms: [per frame], loopMs, frame(i), built(i), builds }
export function characterBuilder(def, trName, prep = null) {
  const tr = def.treatments[trName];
  if (!tr) throw new Error(`${def.key}: no treatment ${trName}`);
  const palette = [0], key = new Map(), frames = def.frames.map(() => null);
  const colour = c => { let k = key.get(c); if (k === undefined) { k = palette.length; key.set(c, k); palette.push(c); } return k; };
  const one = fr => {
    prep ??= prepare(def);
    const b = postPass(prep, compose(prep, fr, tr), tr);
    const px = new Uint8Array(b.W * b.H);
    b.noKey = new Uint8Array(b.W * b.H);
    const ramps = def.matOrder.map(mname => { // this frame's ramp per material (a palette swap: the ember's dim / warm / hot)
      const sw = fr.swap?.[mname];
      return (sw && tr.ramps[`${mname}:${sw}`]) || tr.ramps[mname];
    });
    const info = infoOf(prep);
    for (let i = 0; i < px.length; i++) {
      if (b.part[i] < 0) continue;
      if (info(b.part[i]).noKey) b.noKey[i] = 1;
      const ramp = ramps[b.mat[i]];
      if (!ramp) throw new Error(`treatment ${trName}: no ramp for ${def.matOrder[b.mat[i]]}`);
      const t = b.tone[i], c = t === TONE_RIM ? (ramp.rim ?? ramp.tones[3]) : ramp.tones[Math.max(0, Math.min(ramp.tones.length - 1, ramp.map ? ramp.map[t] : t))];
      px[i] = colour(c);
    }
    if (tr.keyline != null) { const ink = colour(tr.keyline), k = keyline(b, 1); for (let i = 0; i < px.length; i++) if (k[i]) px[i] = ink; }
    return { px, ms: fr.ms };
  };
  const ms = def.frames.map(f => f.ms);
  const self = {
    w: def.w, h: def.h, palette, count: frames.length, ms, loopMs: ms.reduce((a, b) => a + b, 0), builds: 0,
    built: i => !!frames[i],
    frame(i) { if (!frames[i]) { frames[i] = one(def.frames[i]); self.builds++; } return frames[i]; },
    // the prepared masses are only needed while frames are still to build: drop them once all are done
    get done() { return frames.every(Boolean); },
    release() { if (frames.every(Boolean)) prep = null; },
  };
  return self;
}

// Builds every frame of a character in one treatment: { w, h, palette: [0xRRGGBB...] (index 0 = clear), frames: [{ px, ms }] }
export function buildCharacter(def, trName, prep = prepare(def)) {
  const b = characterBuilder(def, trName, prep), frames = def.frames.map((_, i) => b.frame(i));
  return { w: def.w, h: def.h, palette: b.palette, frames, loopMs: b.loopMs };
}

// The index of the frame showing at time t (seconds) in a loop of frames lasting ms[i] each.
export function frameIndexAt(ms, t) {
  const loop = ms.reduce((a, b) => a + b, 0);
  let left = ((t * 1000) % loop + loop) % loop;
  for (let i = 0; i < ms.length; i++) { if (left < ms[i]) return i; left -= ms[i]; }
  return 0;
}

// The frame showing at time t (seconds) in a looping character.
export function frameAt(ch, t) {
  let ms = ((t * 1000) % ch.loopMs + ch.loopMs) % ch.loopMs;
  for (const f of ch.frames) { if (ms < f.ms) return f; ms -= f.ms; }
  return ch.frames[0];
}
