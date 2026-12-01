import { tourStops, tourFocus, homeFocus, TOUR_HOME_SECS } from './camera.js';

// The offline race start: the countdown waits while Mel reads the intro, and meanwhile the camera tours the course
// (camera.js tourFocus). Pure: main.js feeds in the line's start and end, a skip, and game time, and snaps the
// camera to what each step returns. Phases:
//   boss  the finale only: King Cinder has his say first, the camera on him in his Slaghog (bossIntro.js)
//   bossRead  his voice is off by choice, but his caption is up: its reading time
//   wait  the line is loading (the tour already runs)      talk  he is speaking
//   read  no voice, but his caption is up: its reading time    home  he is done: the glide to the countdown sweep
//   done  the countdown runs
// Time only passes in steps, so a pause (no steps; the audio is suspended with it) holds everything where it is.
export const INTRO_HOLD_MAX = 25; // s: a safety net for a line that never reports its end; the longest is ~11 s
export const BOSS_HOLD_MAX = 15; // s: the same for King Cinder's line (his longest is under 10 s): then on to Mel

// readSecs: how long the intro's caption needs on screen (0 with captions off). boss: King Cinder's car, when he
// speaks first (hearBoss).
export function createIntroHold({ track, car, readSecs = 0, cap = INTRO_HOLD_MAX, boss = null }) {
  return { phase: boss ? 'boss' : 'wait', t: 0, homeT: 0, readSecs, cap, track, car, stops: tourStops(track, car),
    boss, bossT: 0, bossRead: 0, bossTalking: false, afterBoss: null };
}

export const holding = hold => !!hold && hold.phase !== 'done';
export const bossSpeaking = hold => !!hold && (hold.phase === 'boss' || hold.phase === 'bossRead');

// talk(onStart) -> a promise that resolves when the line is over (frontEnd's talk). onStart is called once the voice
// is actually playing; a line that resolves without starting had no voice (off, no clip, no audio).
export function hearIntro(hold, talk) {
  const over = () => {
    if (hold.phase === 'talk') hold.phase = 'home';
    else if (hold.phase === 'wait') hold.phase = hold.t < hold.readSecs ? 'read' : 'done';
  };
  talk(() => { if (hold.phase === 'wait') hold.phase = 'talk'; }).then(over, over); // (a failed line is over too)
}

// King Cinder before Mel: talk(onStart) as for hearIntro, his line. When it is over, then() starts Mel's intro (and
// with it the tour) on this same hold, once; never after a skip. A line that never started goes straight on, unless
// hold.bossRead (set by talk: his caption's reading time, with the voice off by choice) still has time to run.
export function hearBoss(hold, talk, then) {
  hold.afterBoss = () => { if (!bossSpeaking(hold)) return; hold.phase = 'wait'; then(); };
  const over = () => {
    if (hold.phase !== 'boss') return;
    if (hold.bossTalking || hold.bossT >= hold.bossRead) hold.afterBoss(); else hold.phase = 'bossRead';
  };
  talk(() => { if (hold.phase === 'boss') hold.bossTalking = true; }).then(over, over);
}

// A press during the tour: straight to the countdown. true when it skipped something.
export function skipIntro(hold) {
  if (!holding(hold)) return false;
  hold.phase = 'done';
  return true;
}

// One game step of the hold -> what the camera shows (the top of the countdown sweep once it is done).
export function stepIntroHold(hold, dt) {
  if (bossSpeaking(hold)) { // the camera holds on him on the grid
    hold.bossT += dt;
    if (hold.bossT >= BOSS_HOLD_MAX || (hold.phase === 'bossRead' && hold.bossT >= hold.bossRead)) {
      if (hold.afterBoss) hold.afterBoss(); else hold.phase = 'wait';
    }
    if (bossSpeaking(hold)) { const b = hold.boss; return { x: b.x, y: b.y, z: b.z, vx: 0, vy: 0 }; }
  }
  if (holding(hold)) {
    hold.t += dt;
    if (hold.phase === 'read' && hold.t >= hold.readSecs) hold.phase = 'home';
    else if (hold.phase === 'home' && (hold.homeT += dt) >= TOUR_HOME_SECS) hold.phase = 'done';
    if (hold.t >= hold.cap) hold.phase = 'done';
  }
  const { track, car } = hold;
  if (hold.phase === 'done') return homeFocus(track, car, TOUR_HOME_SECS);
  if (hold.phase === 'home') return homeFocus(track, car, hold.homeT);
  return tourFocus(track, car, hold.t, hold.stops);
}
