// app.js

const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

/**
 * Returns { name, octave } for a given frequency in Hz.
 * Returns null if freq is outside 60–1200 Hz (vocal range guard).
 */
function noteFromFreq(freq) {
  if (freq < 60 || freq > 1200) return null;
  const midi = Math.round(12 * Math.log2(freq / 440)) + 69;
  const octave = Math.floor(midi / 12) - 1;
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  return { name, octave };
}
