# Pitch Detector — Design Spec

**Date:** 2026-04-05

## Overview

A minimal, elegant single-page web app that detects the pitch of the user's voice in real-time via microphone. Deployable to GitHub Pages for access from any device including mobile.

## Goals

- Show the current musical note (e.g. `E3`) and frequency in Hz in real-time
- Visualize the live audio waveform (oscilloscope)
- Work on mobile browsers
- Accessible via a public URL (GitHub Pages)
- No dependencies, no build step — pure HTML/CSS/JS

## Non-Goals

- No pitch history or recording
- No login or user accounts
- No server-side processing

## Architecture

Three files, no build tooling:

```
index.html   — structure and entry point
style.css    — all styling
app.js       — Web Audio API, pitch detection, DOM updates
```

### Audio Pipeline

1. `navigator.mediaDevices.getUserMedia({ audio: true })` — request mic access
2. `AudioContext` + `AnalyserNode` — get raw PCM float samples
3. Autocorrelation algorithm — detect fundamental frequency from time-domain samples
4. Map frequency → musical note (A4 = 440 Hz, equal temperament)
5. `requestAnimationFrame` loop — update UI at ~60fps

### Pitch Detection

Autocorrelation on 2048-sample buffer:
- Compute correlation for each lag τ
- Find first peak above a clarity threshold (~0.9)
- Return frequency = sampleRate / τ
- If clarity < threshold, display `—` (no pitch detected)

### Note Mapping

```
note = round(12 * log2(freq / 440)) + 69   // MIDI note number
octave = floor(note / 12) - 1
noteName = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][note % 12]
```

## UI Design

**Color palette:**
- Background: `#0a0a0a`
- Text primary: `#f0f0f0`
- Text secondary: `#555`
- Accent (waveform): `#e0e0e0`

**Layout (vertical stack, centered):**

```
┌─────────────────────────┐
│   ~~~oscilloscope~~~    │  ← canvas, top ~30% of screen
│                         │
│          E3             │  ← large note name, ~120px font
│         164 Hz          │  ← frequency, small muted text
│                         │
│        [ Start ]        │  ← button, bottom
└─────────────────────────┘
```

**Typography:** System font stack, monospace for Hz value.

**Volume indicator:** Subtle opacity pulse on the note name driven by input amplitude — the note dims when silent.

**Mobile:** `100dvh` full screen, touch-friendly button (min 48px tap target).

## Deployment

Repository: one public GitHub repo with the three files at root level.
GitHub Pages: enabled on `main` branch, serving from root.
URL: `https://<username>.github.io/<repo-name>`

## Error Handling

- Mic permission denied → show message "Микрофон недоступен. Разрешите доступ в браузере."
- No pitch detected → display `—` for note, `— Hz` for frequency
- Browser doesn't support Web Audio API → show message with note to use a modern browser
