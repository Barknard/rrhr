import { tourStops, tourFocus, homeFocus, TOUR_HOME_SECS } from './camera.js';

// The offline race start: the countdown waits while Mel reads the intro, and meanwhile the camera tours the course
// (camera.js tourFocus). Pure: main.js feeds in the line's start and end, a skip, and game time, and snaps the
// camera to what each step returns. Phases:
//   wait  the line is loading (the tour already runs)      talk  he is speaking
//   read  no voice, but his caption is up: its reading time    home  he is done: the glide to the countdown sweep
//   done  the countdown runs
// Time only passes in steps, so a pause (no steps; the audio is suspended with it) holds everything where it is.
export const INTRO_HOLD_MAX = 25; // s: a safety net for a line that never reports its end; the longest is ~11 s

// readSecs: how long the intro's caption needs on screen (0 with captions off).
export function createIntroHold({ track, car, readSecs = 0, cap = INTRO_HOLD_MAX }) {
  return { phase: 'wait', t: 0, homeT: 0, readSecs, cap, track, car, stops: tourStops(track, car) };
}

export const holding = hold => !!hold && hold.phase !== 'done';

// talk(onStart) -> a promise that resolves when the line is over (frontEnd's talk). onStart is called once the voice
// is actually playing; a line that resolves without starting had no voice (off, no clip, no audio).
export function hearIntro(hold, talk) {
  const over = () => {
    if (hold.phase === 'talk') hold.phase = 'home';
    else if (hold.phase === 'wait') hold.phase = hold.t < hold.readSecs ? 'read' : 'done';
  };
  talk(() => { if (hold.phase === 'wait') hold.phase = 'talk'; }).then(over, over); // (a failed line is over too)
}

// A press during the tour: straight to the countdown. true when it skipped something.
export function skipIntro(hold) {
  if (!holding(hold)) return false;
  hold.phase = 'done';
  return true;
}

// One game step of the hold -> what the camera shows (the top of the countdown sweep once it is done).
export function stepIntroHold(hold, dt) {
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
