import { Z_SCALE } from '../core/iso.js';
import { HAZARD, HAZARDS_LIVE, hazardPhase } from '../track/hazards.js';

// Draws a course's track hazards (src/track/hazards.js) on the road, under everything standing on it: the data bus's
// lane with its light pulses, silver solder pools, the hot CPU strip, the capacitor arc across the straight.
// Painted hazards draw their always-on look; live ones (race.hazardsLive or HAZARDS_LIVE) show their beat, so you
// can see a pool going molten or the arc about to fire. Browser only; plain canvas paths, nothing baked.
// PLACEHOLDER ART: first-pass looks in the plan's colours, replace freely.

// a point on the road at s, off tiles to the driver's left, in screen px
function at(track, view, s, off) {
  const p = track.pointAt(s), ux = Math.cos(p.dir), uy = Math.sin(p.dir);
  return view(p.x - uy * off, p.y + ux * off, p.h * Z_SCALE);
}
const lenOf = (track, h) => (h.s1 >= h.s0 ? h.s1 - h.s0 : h.s1 + track.length - h.s0);

// the strip's outline as a closed path (both edges sampled every half tile)
function stripPath(ctx, track, view, h, s0 = h.s0, len = lenOf(track, h), off0 = h.off0, off1 = h.off1) {
  const n = Math.max(2, Math.ceil(len * 2));
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = at(track, view, s0 + (len * i) / n, off0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const [x, y] = at(track, view, s0 + (len * i) / n, off1); ctx.lineTo(x, y); }
  ctx.closePath();
}

// a round blob, flattened by the iso view
function blobPath(ctx, track, view, h, grow = 1) {
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = h.r * grow * (1 + 0.08 * Math.sin(a * 3 + h.s));
    const [x, y] = at(track, view, h.s + Math.cos(a) * r, h.off + Math.sin(a) * r);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

const DRAW = {
  dataBus(ctx, track, view, h, t, ph) {
    stripPath(ctx, track, view, h);
    ctx.fillStyle = 'rgba(42,122,192,0.22)'; ctx.fill();
    ctx.strokeStyle = 'rgba(122,224,255,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    const q = HAZARD.dataBus.pulse, len = lenOf(track, h);
    const head = ph.painted ? (t * 6) % q.gap : ph.pulse; // painted: a slow drift so the lane reads as moving
    ctx.globalCompositeOperation = 'lighter';
    for (let u = head; u < len; u += q.gap) {
      const s0 = h.s0 + Math.max(0, u - q.len), l = Math.min(u, len) - Math.max(0, u - q.len);
      if (l <= 0) continue;
      stripPath(ctx, track, view, h, s0, l);
      ctx.fillStyle = ph.painted ? 'rgba(122,224,255,0.22)' : 'rgba(122,224,255,0.45)'; ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  },
  solder(ctx, track, view, h, t, ph) {
    blobPath(ctx, track, view, h);
    ctx.fillStyle = ph.molten ? '#e8a040' : '#9aa0aa'; ctx.fill();
    blobPath(ctx, track, view, h, 0.6);
    ctx.fillStyle = ph.molten ? '#fff0b0' : '#d8dce2'; ctx.fill(); // the bright bead in the middle
    if (ph.molten) { ctx.globalCompositeOperation = 'lighter'; blobPath(ctx, track, view, h, 1.3); ctx.fillStyle = 'rgba(255,140,40,0.25)'; ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  },
  heat(ctx, track, view, h, t, ph) {
    const c = ph.level === 'red' ? [255, 60, 40] : ph.level === 'amber' ? [255, 170, 40] : ph.level === 'green' ? [60, 255, 120] : [255, 120, 40];
    const a = ph.painted ? 0.1 + 0.05 * Math.sin(t * 5) : ph.level === 'red' ? 0.3 + 0.1 * Math.sin(t * 14) : 0.16;
    ctx.globalCompositeOperation = 'lighter';
    stripPath(ctx, track, view, h);
    ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`; ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  },
  arc(ctx, track, view, h, t, ph) {
    const len = lenOf(track, h), mid = h.s0 + len / 2;
    const glow = ph.painted ? 0.5 + 0.5 * Math.sin(t * 9) : ph.glow, firing = ph.painted ? (t * 2.7) % 1 < 0.18 : ph.firing;
    ctx.globalCompositeOperation = 'lighter';
    for (const off of [h.off0, h.off1]) { // the capacitor bank's terminals on both sides
      const [x, y] = at(track, view, mid, off * 1.15);
      ctx.fillStyle = `rgba(120,200,255,${(0.15 + 0.5 * glow).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (firing) { // a jagged bolt from one side to the other
      ctx.strokeStyle = '#e0f4ff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const off = h.off0 + ((h.off1 - h.off0) * i) / 8, j = i && i < 8 ? Math.sin(t * 60 + i * 2.3) * len * 0.35 : 0;
        const [x, y] = at(track, view, mid + j, off);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke(); ctx.lineWidth = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  },
};

export function drawHazards(ctx, race, view, t) {
  const list = race.track.def.hazards;
  if (!list?.length) return;
  const live = race.hazardsLive ?? HAZARDS_LIVE;
  ctx.save();
  for (const h of list) DRAW[h.kind]?.(ctx, race.track, view, h, t, hazardPhase(h, race.time ?? t, live));
  ctx.restore();
}
