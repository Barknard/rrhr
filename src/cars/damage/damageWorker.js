import { RIGS } from '../rigs/index.js';
import { bakeDamageNow } from './bake.js';

// Bakes one rig's built damage (cars/damage/bake.js) off the main thread. In: { key, headings }.
// Out: { centre, lift, sets: { name: frames | [frames per swing angle] } }, pixel buffers transferred.
self.onmessage = ({ data }) => {
  const rig = RIGS[data.key];
  if (!rig) { self.postMessage({}); return; }
  const baked = bakeDamageNow(rig, { headings: data.headings ?? 32, sets: {} });
  const D = baked.damage;
  if (!D) { self.postMessage({}); return; }
  const sets = {}, transfer = [];
  const take = frames => { for (const f of frames) transfer.push(f.px.buffer, f.zb.buffer, ...(f.dm ? [f.dm.buffer] : [])); };
  for (const name of Object.keys(D.ready)) {
    const v = baked.sets[name];
    if (/~hang$/.test(name) || v.length > 1) { sets[name] = v; v.forEach(take); } else { sets[name] = v[0]; take(v[0]); } // several variants: all of them
  }
  self.postMessage({ centre: D.centre, lift: D.lift, sets }, transfer);
};
