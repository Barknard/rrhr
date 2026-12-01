// Mel's voice as the menus and screens use it: what she says goes out one line after another, and a newer call cuts
// the rest. Pure apart from the voice it is handed (src/audio/voice.js createVoice, or a fake in the tests).
//   voice:   { speak(u, { onStart }) -> Promise (resolves once the line ends or is cut), stop(), recorded(u) -> Promise<bool> }
//   voiceOn: () -> is ANNOUNCER VOICE on
//   show:    (text) -> the caption for a line (the front end's caption strip)
//   onStart: (secs) -> a line began playing and runs this long (the announcer counts as busy meanwhile)
export function createMelQueue({ voice = null, voiceOn = () => true, show = () => 0, onStart = () => {} } = {}) {
  let turn = 0, voicing = Promise.resolve(); // voicing: what Mel is saying now, resolved once she is done or cut

  // Speak these utterances in order, cutting whatever was queued before. Resolves when she is done (at once with the
  // voice off). started(secs): a line began playing and runs this long.
  function out(utterances, started = null) {
    const mine = ++turn;
    if (!voice || !voiceOn()) return Promise.resolve();
    return (voicing = utterances.filter(Boolean).reduce((p, u) => p.then(() => (mine === turn
      ? voice.speak(u, { onStart: secs => { onStart(secs); started?.(secs); } }) : null)), Promise.resolve()));
  }

  // Screen lines that let Mel finish the line she is on first, then play one after another, each one waiting for the
  // one before; each caption shows as its line starts. Anything said in the meantime takes the place of the rest.
  // lines: [{ u: utterance, onlyRecorded }]. A line marked onlyRecorded is left out, caption and all, unless every
  // piece of it has a recording (a name nobody recorded is never captioned without her voice, nor swapped for
  // another name). With the voice off the captions show together at once, as for her other screen lines.
  function after(lines) {
    let mine = turn;
    const asked = lines.filter(l => l?.u);
    return Promise.all(asked.map(l => (!l.onlyRecorded ? true : voice?.recorded ? voice.recorded(l.u) : false)))
      .then(ok => {
        const us = asked.filter((_, i) => ok[i]).map(l => l.u);
        if (mine !== turn) return null; // something newer was said while the recordings were checked
        if (!voice || !voiceOn()) { if (us.length) show(us.map(u => u.text).join(' ')); return null; }
        return us.reduce((p, u) => p.then(() => {
          if (mine !== turn) return null;
          show(u.text);
          const said = out([u]); mine = turn;
          return said;
        }), voicing);
      });
  }

  return {
    out, after,
    // Drop what is queued and stop the voice (the voice switched off, the intro skipped).
    cut() { turn++; voice?.stop(); },
  };
}
