import { grinder } from './grinder.js';
import { widowmaker } from './widowmaker.js';
import { boneshaker } from './boneshaker.js';
import { hellwheel } from './hellwheel.js';
import { skimmer } from './skimmer.js';
import { nullHalo } from './nullHalo.js';
import { hogHitch } from './hogHitch.js';
import { stomper } from './stomper.js';
import { gravedigger } from './gravedigger.js';
import { rattler } from './rattler.js';
import { lastRide } from './lastRide.js';
import { afterburner } from './afterburner.js';
import { demoDerrick } from './demoDerrick.js';
import { whirlybird } from './whirlybird.js';
import { slaghog } from './slaghog.js';
import { overclock } from './overclock.js'; // Series 2 (placeholder art)
import { floppy } from './floppy.js'; // Series 2 (placeholder art)
import { dialUp } from './dialUp.js'; // Series 2 (placeholder art)

// Every vehicle's rig, keyed by car key (see carStats.js), plus the series boss's ride (see series/bosses.js).
export const RIGS = {
  grinder, widowmaker, boneshaker, hellwheel, skimmer, nullHalo, hogHitch,
  stomper, gravedigger, rattler, lastRide, afterburner, demoDerrick, whirlybird,
  slaghog,
  overclock, floppy, dialUp, // Series 2: Charlie's ride and the two Series 2 cars (src/series/seriesCars.js)
};
