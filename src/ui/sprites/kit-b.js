// Generators shared by the Professor, Mama and Juice sprites (treatment B): spiky hair clouds, an electric arc,
// a four-point sparkle, a puff of smoke or steam, a rising curl and a thin wisp. Each returns either a primitive
// for a part or a pixel list [[x, y, 'material', tone]] for an overlay, in the same light as sprite.js
// (upper left), so effects read as lit from the same side as the bodies.

// a small deterministic random (the same pixels on every build)
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
}

// A spiky cloud (wild hair, a burst of steam): a polygon of n tufts round an ellipse, the tips out by amp,
// optionally only over an arc a0..a1 (radians, 0 = screen right, PI/2 = down), closed through the centre.
export function spiky(cx, cy, rx, ry, n, amp, seed, a0 = 0, a1 = Math.PI * 2, lean = 0) {
  const r = rng(seed), pts = [], full = a1 - a0 >= Math.PI * 2 - 1e-6;
  for (let i = 0; i <= (full ? 2 * n - 1 : 2 * n); i++) {
    const a = a0 + ((a1 - a0) * i) / (2 * n), tip = i % 2 === 0, k = tip ? 1 + amp * (0.55 + 0.45 * r()) : 1 - amp * 0.25 * r();
    const ta = tip ? a + lean : a; // tips swept round a little (hair blown back)
    pts.push(cx + Math.cos(ta) * rx * k, cy + Math.sin(ta) * ry * k);
  }
  if (!full) pts.push(cx, cy);
  return ['p', ...pts.map(v => Math.round(v * 2) / 2)];
}

// An electric arc from (x0, y0) to (x1, y1): a jagged 1 px line, a hot core (tone 4) edged all round in a
// cooler tone (halo, default 2) so it reads on a light coat as well as on the dark; seed picks the jags.
export function arc(x0, y0, x1, y1, seed, mat = 'spark', amp = 2.2, halo = 2) {
  const r = rng(seed), n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3)), pts = [[x0, y0]];
  const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < n; i++) {
    const t = i / n, o = (r() * 2 - 1) * amp;
    pts.push([x0 + (x1 - x0) * t + (nx / nl) * o, y0 + (y1 - y0) * t + (ny / nl) * o]);
  }
  pts.push([x1, y1]);
  const core = new Set(), px = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], m = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)));
    for (let s = 0; s <= m; s++) core.add(`${Math.round(ax + ((bx - ax) * s) / (m || 1))},${Math.round(ay + ((by - ay) * s) / (m || 1))}`);
  }
  const edge = new Set();
  for (const key of core) {
    const [x, y] = key.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = `${x + dx},${y + dy}`; if (!core.has(h)) edge.add(h); }
  }
  for (const key of edge) { const [x, y] = key.split(',').map(Number); px.push([x, y, mat, halo]); }

  for (const key of core) { const [x, y] = key.split(',').map(Number); px.push([x, y, mat, 4]); }
  return px;
}

// A four-point sparkle centred on (x, y): arms of length r, a hot centre; small (r 1-2) reads as a glint at 1x.
export function sparkle(x, y, r, mat, hot = 4, arm = 3) {
  const px = [[x, y, mat, hot]];
  for (let d = 1; d <= r; d++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px.push([x + dx * d, y + dy * d, mat, d === 1 ? hot : arm]);
  return px;
}

// A puff of smoke or steam: a disc lit from the upper left; fade thins it to a checker of its lit core.
export function puff(cx, cy, r, mat, fade = 0) {
  const px = [];
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > r) continue;
    const lit = (-dx * 0.55 - dy * 0.75) / r;
    let t = d > r - 1 ? (lit > 0.3 ? 2 : 1) : lit > 0.25 ? 3 : 2;
    if (fade) { if ((x + y) & 1 || t === 1) continue; t--; }
    px.push([x, y, mat, t]);
  }
  return px;
}

// A cloud of a few puffs (a bigger puff with bumps), used for steam or a smoke ring rising: stage 1..4 rises,
// spreads and thins (4 is a checker of the lit core).
export function cloud(x0, y0, stage, mat, dx = 6, rise = 34) {
  const s = 0.12 + 0.22 * (stage - 1), cx = x0 + dx * s + 2 * Math.sin(s * 6), cy = y0 - rise * s, r = 2 + s * 7;
  const tone = new Map();
  for (const [ox, oy, k] of [[0, 0, 1], [-r * 0.55, r * 0.35, 0.7], [r * 0.6, r * 0.3, 0.65], [r * 0.1, -r * 0.5, 0.6]]) {
    const R = r * k;
    for (let y = Math.floor(cy + oy - R); y <= cy + oy + R; y++) for (let x = Math.floor(cx + ox - R); x <= cx + ox + R; x++) {
      const ddx = x + 0.5 - cx - ox, ddy = y + 0.5 - cy - oy, d = Math.hypot(ddx, ddy);
      if (d > R) continue;
      const lit = (-ddx * 0.55 - ddy * 0.75) / R;
      let t = lit > 0.3 ? 3 : lit > -0.35 ? 2 : 1;
      if (d > R - 1 && t > 1) t--;
      const key = `${x},${y}`;
      tone.set(key, Math.max(tone.get(key) ?? 0, t));
    }
  }
  const px = [];
  for (const [key, t] of tone) {
    const [x, y] = key.split(',').map(Number);
    if (stage === 4 && (t === 1 || (x + y) & 1)) continue;
    if (stage === 3 && t === 1 && (x + y) & 1) continue;
    px.push([x, y, mat, stage === 4 ? t - 1 : t]);
  }
  return px;
}

// A thin wisp rising from (x0, y0): a 1 px wavering line, thinning out at the top; phase shifts the waver.
export function wisp(x0, y0, phase, n, mat, drift = 0.2) {
  const px = [];
  for (let k = 0; k < n; k++) {
    if (k > n - 4 && (k + phase) % 2) continue;
    px.push([x0 + Math.round(Math.sin(k * 0.6 + phase * 2.2) * 1.3 + k * drift), y0 - k, mat, k < 3 ? 2 : 1]);
  }
  return px;
}

// pixels of a filled disc (an overlay helper: a bubble, a stud, a pearl), lit from the upper left
export function bead(cx, cy, r, mat, tones = [1, 2, 3, 4]) {
  const px = [];
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (Math.hypot(dx, dy) > r) continue;
    const lit = (-dx * 0.55 - dy * 0.75) / (r || 1);
    px.push([x, y, mat, lit > 0.45 ? tones[3] : lit > 0 ? tones[2] : lit > -0.45 ? tones[1] : tones[0]]);
  }
  return px;
}
