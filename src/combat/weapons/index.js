// Every weapon in the game, in the order crates roll them and the pickers cycle them. Adding a weapon is one
// import and one register() line here, each appended at the end of its block (two lanes adding weapons at once
// both append: keep both lines). Import the registry from this file only, never a weapon module's tables.
import { register } from './registry.js';
import arc from './arc.js';
import saw from './saw.js';
import harpoon from './harpoon.js';
import mine from './mine.js';
import napalm from './napalm.js';
import scattergun from './scattergun.js';
import flamethrower from './flamethrower.js';
import oilSlick from './oilSlick.js';
import spikeStrip from './spikeStrip.js';
import decoyCrate from './decoyCrate.js';
import shieldBubble from './shieldBubble.js';
import heatSeeker from './heatSeeker.js';
import railgun from './railgun.js';
import mortar from './mortar.js';
import empPulse from './empPulse.js';
import virusMine from './virusMine.js';
import firewall from './firewall.js';
import zipBomb from './zipBomb.js';

register(arc);
register(saw);
register(harpoon);
register(mine);
register(napalm);
register(scattergun);
register(flamethrower);
register(oilSlick);
register(spikeStrip);
register(decoyCrate);
register(shieldBubble);
register(heatSeeker);
register(railgun);
register(mortar);
register(empPulse);
register(virusMine);
register(firewall);
register(zipBomb);

export * from './registry.js';
