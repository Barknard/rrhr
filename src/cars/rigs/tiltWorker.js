import { RIGS } from './index.js';
import { bakeTilts } from './tilt.js';

// Bakes one rig's pitched body sprites off the main thread (see tilt.js ensureTilts), so they never lengthen the
// race-start freeze. In: { key, headings }. Out: { lift, sets: { name: frames } }, pixel buffers transferred.
self.onmessage = ({ data }) => {
  const rig = RIGS[data.key];
  if (!rig?.tilt) { self.postMessage({}); return; }
  const baked = bakeTilts(rig, { headings: data.headings ?? 32, sets: {} });
  const sets = {}, transfer = [];
  for (const [name, [frames]] of Object.entries(baked.sets)) {
    sets[name] = frames;
    for (const f of frames) transfer.push(f.px.buffer, f.zb.buffer, ...(f.dm ? [f.dm.buffer] : []));
  }
  self.postMessage({ lift: baked.tilt.lift, sets }, transfer);
};
