import { RIGS } from './index.js';
import { KINDS } from './baker.js';
import './tilt.js'; // (each registers its kind with the baker)
import '../damage/bake.js';

// The one background baker's worker (baker.js): one per page, for every rig. In: { kind: 'base' | 'tilt' | 'damage',
// key, headings, skip? }. Out: { ok, out }, every frame's pixel buffers transferred; { ok: false } when it cannot.
self.onmessage = ({ data }) => {
  try {
    const rig = RIGS[data.key], kind = KINDS[data.kind];
    if (!rig || !kind?.bake) { self.postMessage({ ok: false }); return; }
    const { out, transfer } = kind.bake(rig, data.headings ?? 32, data);
    self.postMessage({ ok: true, out }, transfer);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err?.message ?? err) });
  }
};
