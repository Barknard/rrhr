import { SERIES } from '../track/tracks.js';
import { BOSSES } from './bosses.js';
import { SERIES_CARS } from './seriesCars.js';

// THE LOCK (Eddie 2026-12-01, pick 1a): a new series merges onto the trunk the same day it is built, but LOCKED, so
// no player on the published site can reach it; he is shown it first and releases it by one flag, its SERIES entry's
// `released` (its pack's manifest, packs/<key>/pack.js). A series whose entry does not say `released: true` is locked.
// A locked series is reachable only by the owner on his own machine: the page served from localhost or 127.0.0.1
// AND the dev switch ?packs=all in the address (the name the series kit's design gives it). Anywhere else the switch
// is ignored, whatever the page's storage holds.
// Pure: the page passes its hostname and search in (main.js, once, at load); nothing here reads a global.

// Only these two names: not 'localhost.example.com', not '[::1]', not a LAN address, not the published host.
export const isLocalHost = hostname => hostname === 'localhost' || hostname === '127.0.0.1';
export const PREVIEW_SWITCH = ['packs', 'all']; // ?packs=all
// Does this page show the locked series? Only a local page with the switch.
export function previewUnreleased(hostname, search) {
  if (!isLocalHost(hostname)) return false;
  try { return new URLSearchParams(search ?? '').get(PREVIEW_SWITCH[0]) === PREVIEW_SWITCH[1]; } catch { return false; }
}

export const isReleased = def => def?.released === true;
// Can this page open this series at all (its unlock aside)? preview: previewUnreleased's answer.
export const seriesOpen = (def, preview = false) => !!def && (isReleased(def) || preview === true);
// The series a page can open, in order.
export const openSeries = (preview = false) => SERIES.filter(d => seriesOpen(d, preview));

// Everything that belongs to a series this page cannot open: its courses, its boss (driver and car) and its own cars.
// Whatever starts a race checks the course and every car on the grid against this (main.js), so nothing reaches a
// locked series' content by a path the screens do not offer (a hand-edited unlock, the debug handle).
export function lockedContent(preview = false) {
  const shut = SERIES.filter(d => !seriesOpen(d, preview));
  const keys = new Set(shut.map(d => d.key));
  return {
    series: keys,
    tracks: new Set(shut.flatMap(d => d.tracks)),
    drivers: new Set(shut.map(d => BOSSES[d.boss]?.driver).filter(Boolean)),
    vehicles: new Set([...shut.map(d => BOSSES[d.boss]?.vehicle).filter(Boolean), ...Object.keys(SERIES_CARS).filter(k => keys.has(SERIES_CARS[k].series))]),
  };
}
// The series a boss (BOSSES row) belongs to, or null.
export const seriesOfBoss = boss => SERIES.find(d => BOSSES[d.boss] === boss) ?? null;
