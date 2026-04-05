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

  // Find the fundamental period: skip until corr drops below 50% of corr[0],
  // then find the first peak above CLARITY_THRESHOLD
  const MIN_DIP = norm * 0.5;
  let pastDip = false;
  for (let lag = 1; lag < MAX_LAG - 1; lag++) {
    if (!pastDip) {
      if (corr[lag] < MIN_DIP) pastDip = true;
    } else {
      if (corr[lag] > corr[lag - 1] &&
          corr[lag] >= corr[lag + 1] &&
          corr[lag] / norm > CLARITY_THRESHOLD) {
        const freq = sampleRate / lag;
        return { freq, clarity: corr[lag] / norm };
      }
    }
  }
  return null;
}

// ── DOM refs ─────────────────────────────────────────────────────────────────
const noteEl   = document.getElementById('note');
const freqEl   = document.getElementById('freq');
const startBtn = document.getElementById('startBtn');
const canvas   = document.getElementById('oscilloscope');
const ctx2d    = canvas.getContext('2d');

// ── State ────────────────────────────────────────────────────────────────────
let audioCtx   = null;
let analyser   = null;
let timeBuf    = null;
let rafId      = null;
let running    = false;

// ── Start / Stop ─────────────────────────────────────────────────────────────
startBtn.addEventListener('click', async () => {
  if (running) {
    stop();
  } else {
    await start();
  }
});

async function start() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    audioCtx = new AudioContext();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    timeBuf = new Float32Array(analyser.fftSize);

    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);

    running = true;
    startBtn.textContent = 'Стоп';
    startBtn.classList.add('active');
    loop();
  } catch (err) {
    noteEl.textContent = '!';
    noteEl.style.opacity = '1';
    freqEl.textContent = 'Микрофон недоступен. Разрешите доступ в браузере.';
    freqEl.style.color = '#c0392b';
  }
}

function stop() {
  running = false;
  cancelAnimationFrame(rafId);
  audioCtx.close();
  audioCtx = null;
  analyser = null;
  timeBuf = null;
  rafId = null;
  startBtn.textContent = 'Начать';
  startBtn.classList.remove('active');
  noteEl.textContent = '—';
  freqEl.textContent = '— Hz';
  freqEl.style.color = '';
  noteEl.style.opacity = '1';
}

// ── Animation loop ────────────────────────────────────────────────────────────
function loop() {
  if (!running) return;
  rafId = requestAnimationFrame(loop);

  analyser.getFloatTimeDomainData(timeBuf);
  drawOscilloscope(timeBuf);

  const result = detectPitch(timeBuf, audioCtx.sampleRate);

  if (result) {
    const note = noteFromFreq(result.freq);
    if (note) {
      noteEl.textContent = note.name + note.octave;
    } else {
      noteEl.textContent = '—';
    }
    freqEl.textContent = Math.round(result.freq) + ' Hz';
    noteEl.style.opacity = '1';
  } else {
    noteEl.textContent = '—';
    freqEl.textContent = '— Hz';
    noteEl.style.opacity = '0.2';
  }
}

// ── Oscilloscope ──────────────────────────────────────────────────────────────
function drawOscilloscope(buf) {
  const W = canvas.width  = canvas.offsetWidth;
  const H = canvas.height = canvas.offsetHeight;
  const mid = H / 2;

  ctx2d.clearRect(0, 0, W, H);
  ctx2d.beginPath();
  ctx2d.strokeStyle = 'rgba(240,240,240,0.55)';
  ctx2d.lineWidth = 1.5;

  const step = W / buf.length;
  for (let i = 0; i < buf.length; i++) {
    const x = i * step;
    const y = mid + buf[i] * mid * 0.85;
    i === 0 ? ctx2d.moveTo(x, y) : ctx2d.lineTo(x, y);
  }
  ctx2d.stroke();
}

// ── Compatibility guard ───────────────────────────────────────────────────────
if (!navigator.mediaDevices || !window.AudioContext) {
  startBtn.disabled = true;
  freqEl.textContent = 'Используйте современный браузер (Chrome, Safari, Firefox)';
}
