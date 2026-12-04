// Every weapon's look (how it is drawn, its effects, icon and sounds), keyed by the weapon's key. Adding one is
// one import and one present() line here, each appended at the end of its block (two lanes adding weapons at once
// both append: keep both lines). Import the looks from this file only.
import { present } from './registry.js';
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

present(arc);
present(saw);
present(harpoon);
present(mine);
present(napalm);
present(scattergun);
present(flamethrower);
present(oilSlick);
present(spikeStrip);
present(decoyCrate);
present(shieldBubble);
present(heatSeeker);
present(railgun);
present(mortar);
present(empPulse);
present(virusMine);
present(firewall);
present(zipBomb);

export * from './registry.js';
