# Pitch Detector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a minimal, elegant single-page web app that detects voice pitch in real-time via microphone and displays the musical note + frequency, deployable to GitHub Pages.

**Architecture:** Three static files (index.html, style.css, app.js) with no build step or dependencies. Web Audio API provides raw PCM samples; autocorrelation finds the fundamental frequency; a requestAnimationFrame loop updates the DOM at ~60fps.

**Tech Stack:** Vanilla HTML/CSS/JS, Web Audio API (getUserMedia + AnalyserNode), GitHub Pages

---

## File Map

| File | Responsibility |
|------|----------------|
| `index.html` | App shell: canvas, note display, Hz display, start button |
| `style.css` | Full-screen dark layout, typography, animations |
| `app.js` | Audio pipeline, autocorrelation, note mapping, canvas draw loop |
| `test.html` | In-browser tests for pure functions (autocorrelation, note mapping) |

---

### Task 1: Project scaffold + note mapping

**Files:**
- Create: `index.html`
- Create: `app.js`
- Create: `test.html`

- [ ] **Step 1: Create index.html**

```html
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pitch</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <canvas id="oscilloscope"></canvas>
  <main>
    <div id="note">—</div>
    <div id="freq">— Hz</div>
  </main>
  <button id="startBtn">Начать</button>
  <script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create app.js with noteFromFreq only**

```js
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
```

- [ ] **Step 3: Write tests for noteFromFreq in test.html**

```html
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Tests</title></head>
<body>
<pre id="out"></pre>
<script src="app.js"></script>
<script>
const results = [];

function assert(label, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  results.push((pass ? '✓' : '✗') + ' ' + label +
    (pass ? '' : '\n  expected: ' + JSON.stringify(expected) + '\n  got:      ' + JSON.stringify(actual)));
}

// A4 = 440 Hz
assert('A4 = 440 Hz', noteFromFreq(440), { name: 'A', octave: 4 });
// C4 (middle C) ≈ 261.63 Hz
assert('C4 ≈ 261.63 Hz', noteFromFreq(261.63), { name: 'C', octave: 4 });
// E3 ≈ 164.81 Hz
assert('E3 ≈ 164.81 Hz', noteFromFreq(164.81), { name: 'E', octave: 3 });
// out of range — low
assert('below range returns null', noteFromFreq(50), null);
// out of range — high
assert('above range returns null', noteFromFreq(2000), null);

document.getElementById('out').textContent = results.join('\n');
</script>
</body>
</html>
```

- [ ] **Step 4: Open test.html in browser**

Open `test.html` directly (double-click or `open test.html`).
Expected: all 5 tests show ✓

- [ ] **Step 5: Commit**

```bash
git init
git add index.html app.js test.html
git commit -m "feat: scaffold + noteFromFreq with passing tests"
```

---

### Task 2: Autocorrelation pitch detection

**Files:**
- Modify: `app.js`
- Modify: `test.html`

- [ ] **Step 1: Add detectPitch to app.js**

Append after `noteFromFreq`:

```js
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
```

- [ ] **Step 2: Add detectPitch tests to test.html**

Replace the `<script>` test block with:

```html
<script src="app.js"></script>
<script>
const results = [];

function assert(label, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  results.push((pass ? '✓' : '✗') + ' ' + label +
    (pass ? '' : '\n  expected: ' + JSON.stringify(expected) + '\n  got:      ' + JSON.stringify(actual)));
}

function assertClose(label, actual, expected, tolerance) {
  const pass = actual !== null && Math.abs(actual - expected) <= tolerance;
  results.push((pass ? '✓' : '✗') + ' ' + label +
    (pass ? '' : '\n  expected ~' + expected + ' ±' + tolerance + ', got ' + actual));
}

// noteFromFreq tests
assert('A4 = 440 Hz', noteFromFreq(440), { name: 'A', octave: 4 });
assert('C4 ≈ 261.63 Hz', noteFromFreq(261.63), { name: 'C', octave: 4 });
assert('E3 ≈ 164.81 Hz', noteFromFreq(164.81), { name: 'E', octave: 3 });
assert('below range returns null', noteFromFreq(50), null);
assert('above range returns null', noteFromFreq(2000), null);

// detectPitch tests — synthesize a 440 Hz sine at 44100 Hz sample rate
const SR = 44100;
const BUFSIZE = 2048;
const sine440 = new Float32Array(BUFSIZE);
for (let i = 0; i < BUFSIZE; i++) sine440[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / SR);
const result440 = detectPitch(sine440, SR);
assertClose('detects 440 Hz sine', result440 && result440.freq, 440, 5);

// silent buffer → null
const silence = new Float32Array(BUFSIZE);
assert('silence returns null', detectPitch(silence, SR), null);

document.getElementById('out').textContent = results.join('\n');
</script>
```

- [ ] **Step 3: Open test.html in browser**

Expected: all 7 tests show ✓

- [ ] **Step 4: Commit**

```bash
git add app.js test.html
git commit -m "feat: autocorrelation pitch detection with passing tests"
```

---

### Task 3: CSS — dark minimal design

**Files:**
- Create: `style.css`

- [ ] **Step 1: Create style.css**

```css
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:root {
  --bg: #0a0a0a;
  --fg: #f0f0f0;
  --muted: #444;
  --wave: rgba(240, 240, 240, 0.6);
}

html, body {
  height: 100%;
  background: var(--bg);
  color: var(--fg);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  overflow: hidden;
}

body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 2rem 1rem;
  height: 100dvh;
}

#oscilloscope {
  width: 100%;
  height: 120px;
  display: block;
  opacity: 0.6;
}

main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  justify-content: center;
}

#note {
  font-size: clamp(80px, 20vw, 140px);
  font-weight: 200;
  letter-spacing: -0.02em;
  line-height: 1;
  transition: opacity 0.1s ease;
}

#freq {
  font-size: clamp(14px, 3vw, 18px);
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--muted);
  letter-spacing: 0.05em;
  min-height: 1.4em;
}

#startBtn {
  background: none;
  border: 1px solid var(--muted);
  color: var(--fg);
  padding: 0.75rem 2.5rem;
  font-size: 1rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  border-radius: 2px;
  min-height: 48px;
  min-width: 120px;
  transition: border-color 0.2s ease, color 0.2s ease;
}

#startBtn:hover {
  border-color: var(--fg);
}

#startBtn.active {
  border-color: var(--fg);
  color: var(--fg);
}
```

- [ ] **Step 2: Open index.html in browser**

Verify: dark background, large `—` centered, muted `— Hz` below it, minimal button at bottom.

- [ ] **Step 3: Commit**

```bash
git add style.css
git commit -m "feat: dark minimal CSS layout"
```

---

### Task 4: Wire up Web Audio API and animation loop

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Append audio setup and animation loop to app.js**

```js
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
    freqEl.textContent = 'Микрофон недоступен. Разрешите доступ в браузере.';
    freqEl.style.color = '#c0392b';
  }
}

function stop() {
  running = false;
  cancelAnimationFrame(rafId);
  audioCtx.close();
  startBtn.textContent = 'Начать';
  startBtn.classList.remove('active');
  noteEl.textContent = '—';
  freqEl.textContent = '— Hz';
  noteEl.style.opacity = '1';
}

// ── Animation loop ────────────────────────────────────────────────────────────
function loop() {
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
```

- [ ] **Step 2: Check browser doesn't support Web Audio API**

Append at the very bottom of app.js (outside all functions):

```js
// ── Compatibility guard ───────────────────────────────────────────────────────
if (!navigator.mediaDevices || !window.AudioContext) {
  startBtn.disabled = true;
  freqEl.textContent = 'Используйте современный браузер (Chrome, Safari, Firefox)';
}
```

- [ ] **Step 3: Manual test in browser**

Open `index.html` locally:
1. Click "Начать" — browser prompts for mic permission
2. Speak or hum — note name and Hz update in real-time
3. Stop speaking — display shows `—` and note dims to 20% opacity
4. Oscilloscope draws live waveform
5. Click "Стоп" — everything resets

- [ ] **Step 4: Manual test on mobile (same WiFi)**

```bash
python3 -m http.server 8080
```
Open `http://<your-local-ip>:8080` on phone.
Verify: mic prompt appears, touch button works, display is readable.

- [ ] **Step 5: Commit**

```bash
git add app.js
git commit -m "feat: wire up Web Audio API, animation loop, oscilloscope"
```

---

### Task 5: Deploy to GitHub Pages

**Files:** None (git + GitHub config)

- [ ] **Step 1: Create GitHub repository**

Go to github.com → New repository → name it `pitch` (or anything) → Public → no README → Create.

- [ ] **Step 2: Push to GitHub**

```bash
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git branch -M main
git push -u origin main
```

- [ ] **Step 3: Enable GitHub Pages**

Repository → Settings → Pages → Source: Deploy from branch → Branch: `main` / `/ (root)` → Save.

- [ ] **Step 4: Verify deployment**

Wait ~1 minute, then open:
```
https://<YOUR_USERNAME>.github.io/<YOUR_REPO>/
```
Expected: app loads, mic prompt appears, pitch detection works from phone.
