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

/**
 * Detects fundamental frequency from a Float32Array of PCM samples.
 * Returns { freq, clarity } or null if no clear pitch found.
 * @param {Float32Array} buf  — time-domain samples from AnalyserNode
 * @param {number} sampleRate — AudioContext.sampleRate
 */
function detectPitch(buf, sampleRate) {
  const SIZE = buf.length;
  const MAX_LAG = Math.floor(SIZE / 2);
  const CLARITY_THRESHOLD = 0.9;

  // Compute RMS — if signal is near silent, bail early
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return null;

  // Autocorrelation
  const corr = new Float32Array(MAX_LAG);
  for (let lag = 0; lag < MAX_LAG; lag++) {
    let sum = 0;
    for (let i = 0; i < MAX_LAG; i++) sum += buf[i] * buf[i + lag];
    corr[lag] = sum;
  }

  // Normalize by corr[0] so clarity is in [0,1]
  const norm = corr[0] || 1;

  // Find first dip, then first peak after it
  let dip = false;
  for (let lag = 1; lag < MAX_LAG; lag++) {
    if (!dip) {
      if (corr[lag] < corr[lag - 1]) dip = true;
    } else {
      // Is this a local maximum above threshold?
      if (corr[lag] > corr[lag - 1] && corr[lag] / norm > CLARITY_THRESHOLD) {
        const freq = sampleRate / lag;
        return { freq, clarity: corr[lag] / norm };
      }
    }
  }
  return null;
}
