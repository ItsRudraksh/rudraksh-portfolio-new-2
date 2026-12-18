// src/sound.js
// Procedural Web Audio API sound design & score for "The Machine Behind the Click"
// Rooms: 0=Intro (silent), 1=Cadence, 2=VinylDeck, 3=Kinema, 4=Voxa, 5=Daylight City
import cocoaMap from './cadence-cocoa.json';

const CADENCE_AUDIO_URL = './cadence-cocoa.mp3';
const VINYL_AUDIO_URL = './vinyl-track.mp3';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const mtof = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Deterministic pseudo-random helper for buffer synthesis
function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Create a soft saturation waveshaper curve for analog warmth
function makeWarmCurve(drive = 1.4, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// Create mono pink-ish noise buffer
function createPinkNoiseBuffer(ctx, seconds = 4) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const rand = makeRng(4201);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = rand() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
    b6 = white * 0.115926;
  }
  // Crossfade seam for seamless loop
  const fade = Math.min(2048, Math.floor(len * 0.05));
  for (let i = 0; i < fade; i++) {
    const a = i / fade;
    out[i] = out[i] * a + out[len - fade + i] * (1 - a);
  }
  return buf;
}

// Create warm stereo vinyl surface noise + gentle dust crackle buffer
function createVinylSurfaceBuffer(ctx, seconds = 6) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const rand = makeRng(9187);

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    let crackleEnv = 0;
    let crackleSign = 1;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      // Warm brown/pink groove floor
      lp1 = lp1 * 0.965 + w * 0.035;
      lp2 = lp2 * 0.82 + w * 0.18;

      // Occasional soft micro dust tick
      if (rand() < 0.00055) {
        crackleEnv = 0.18 + rand() * 0.32;
        crackleSign = rand() < 0.5 ? 1 : -1;
      }
      const tick = crackleEnv * crackleSign * (0.6 + 0.4 * w);
      crackleEnv *= 0.86;

      out[i] = clamp(lp1 * 0.9 + lp2 * 0.18 + tick * 0.45, -0.8, 0.8);
    }
    const fade = Math.min(2048, Math.floor(len * 0.04));
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      out[i] = out[i] * a + out[len - fade + i] * (1 - a);
    }
  }
  return buf;
}

// Create precision 24fps cinema projector gate cadence buffer (2.0s seamless stereo)
function createProjectorGateBuffer(ctx) {
  const sr = ctx.sampleRate;
  const seconds = 2.0; // exact 48 frames at 24fps
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rand = makeRng(3524);

  const frameSamples = len / 48;
  for (let f = 0; f < 48; f++) {
    const start = Math.floor(f * frameSamples);
    const amp = 0.78 + rand() * 0.32;
    const isReelTick = (f % 4) === 0;
    const tickLen = Math.floor(sr * 0.022);

    for (let i = 0; i < tickLen; i++) {
      const idx = (start + i) % len;
      const t = i / sr;
      // Damped mechanical claw pull + rotary shutter air pulse
      const claw = Math.sin(2 * Math.PI * 175 * t) * Math.exp(-t * 210);
      const shutter = Math.sin(2 * Math.PI * 640 * t) * Math.exp(-t * 360) * 0.35;
      const air = (rand() * 2 - 1) * Math.exp(-t * 280) * 0.25;
      const sprocket = isReelTick
        ? Math.sin(2 * Math.PI * 110 * t) * Math.exp(-t * 140) * 0.4
        : 0;

      const s = (claw + shutter + air + sprocket) * amp * 0.38;
      L[idx] += s * 0.94;
      R[idx] += s * 1.02;
    }

    // Double-blade shutter secondary air flutter halfway through frame
    const mid = Math.floor(start + frameSamples * 0.5);
    const bladeLen = Math.floor(sr * 0.012);
    for (let i = 0; i < bladeLen; i++) {
      const idx = (mid + i) % len;
      const t = i / sr;
      const blade = (Math.sin(2 * Math.PI * 420 * t) * 0.22 + (rand() * 2 - 1) * 0.14) * Math.exp(-t * 320);
      L[idx] += blade * 0.24;
      R[idx] += blade * 0.21;
    }
  }

  // Subtle steady motor bearing hum (very soft)
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const hum = Math.sin(2 * Math.PI * 96 * t) * 0.018 + Math.sin(2 * Math.PI * 144 * t) * 0.01;
    L[i] = clamp(L[i] + hum, -0.9, 0.9);
    R[i] = clamp(R[i] + hum, -0.9, 0.9);
  }
  return buf;
}

// Render 8-bar original stereo mellow jazz/lofi beat (84 BPM, Eb major / Fm9-Bb13-Ebmaj9-Cm9)
// Uses OfflineAudioContext for rich off-thread rendering + seamless tail wrap + reverse copy
async function renderVinylJazzLoops(sampleRate) {
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const bpm = 84;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = 8;
  const loopDur = bar * bars; // ~22.857s
  const tailDur = 2.4;
  const totalDur = loopDur + tailDur;
  const totalSamples = Math.ceil(totalDur * sampleRate);
  const loopSamples = Math.round(loopDur * sampleRate);

  const off = new OfflineCtx(2, totalSamples, sampleRate);
  const rand = makeRng(2026);

  // Master warm vinyl bus inside offline render
  const master = off.createGain();
  master.gain.value = 0.85;

  const lpf = off.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = 9200;
  lpf.Q.value = 0.55;

  const warmth = off.createWaveShaper();
  warmth.curve = makeWarmCurve(1.25, 512);

  master.connect(warmth);
  warmth.connect(lpf);
  lpf.connect(off.destination);

  // Stereo tape echo / warm room space
  const delayL = off.createDelay(1.0);
  const delayR = off.createDelay(1.0);
  delayL.delayTime.value = beat * 0.75; // dotted 8th
  delayR.delayTime.value = beat * 0.5;  // 8th

  const delayFilter = off.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1900;

  const fbL = off.createGain();
  const fbR = off.createGain();
  fbL.gain.value = 0.28;
  fbR.gain.value = 0.26;

  const panL = off.createStereoPanner();
  const panR = off.createStereoPanner();
  panL.pan.value = -0.55;
  panR.pan.value = 0.55;

  const fxSend = off.createGain();
  fxSend.gain.value = 0.24;

  fxSend.connect(delayFilter);
  delayFilter.connect(delayL);
  delayFilter.connect(delayR);
  delayL.connect(fbL);
  fbL.connect(delayR);
  delayR.connect(fbR);
  fbR.connect(delayL);
  delayL.connect(panL);
  delayR.connect(panR);
  panL.connect(master);
  panR.connect(master);

  // Short shared noise buffer for brushed drums
  const drumNoise = off.createBuffer(1, Math.floor(sampleRate * 0.6), sampleRate);
  {
    const d = drumNoise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  }

  // Rhodes Electric Piano helper (warm FM tine + body)
  function playRhodes(time, midi, dur, vel = 0.2, pan = 0, bright = 1) {
    const freq = mtof(midi);
    const g = off.createGain();
    const p = off.createStereoPanner();
    p.pan.value = clamp(pan, -0.8, 0.8);

    const body = off.createOscillator();
    body.type = 'sine';
    body.frequency.value = freq;

    const mod = off.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * 2.0;
    const modGain = off.createGain();
    modGain.gain.setValueAtTime(freq * 1.1 * bright, time);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.06), time + 0.28);

    // Delicate bell tine transient
    const tine = off.createOscillator();
    tine.type = 'triangle';
    tine.frequency.value = freq * 4.0;
    const tineGain = off.createGain();
    tineGain.gain.setValueAtTime(0.0001, time);
    tineGain.gain.linearRampToValueAtTime(0.08 * bright, time + 0.004);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);

    mod.connect(modGain);
    modGain.connect(body.frequency);
    body.connect(g);
    tine.connect(tineGain);
    tineGain.connect(g);

    const noteFilt = off.createBiquadFilter();
    noteFilt.type = 'lowpass';
    noteFilt.frequency.value = 1800 + bright * 1400;

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.012);
    g.gain.exponentialRampToValueAtTime(vel * 0.52, time + Math.min(0.45, dur * 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    g.connect(noteFilt);
    noteFilt.connect(p);
    p.connect(master);
    p.connect(fxSend);

    body.start(time);
    mod.start(time);
    tine.start(time);
    const stopT = time + dur + 0.18;
    body.stop(stopT);
    mod.stop(stopT);
    tine.stop(time + 0.08);
  }

  // Warm Upright / Sub Bass helper
  function playBass(time, midi, dur, vel = 0.28) {
    const freq = mtof(midi);
    const osc = off.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.015, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);

    const sub = off.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq;

    const filt = off.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(520, time);
    filt.frequency.exponentialRampToValueAtTime(210, time + Math.min(0.35, dur));
    filt.Q.value = 1.2;

    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.014);
    g.gain.exponentialRampToValueAtTime(vel * 0.65, time + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.05);

    osc.connect(filt);
    sub.connect(filt);
    filt.connect(g);
    g.connect(master);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.08);
    sub.stop(time + dur + 0.08);
  }

  // Warm Kick
  function playKick(time, vel = 0.42) {
    const osc = off.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.085);

    const filt = off.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 240;

    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(filt);
    filt.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  // Brushed Snare / Ghost Brush
  function playBrushSnare(time, vel = 0.14, open = 0.14) {
    const src = off.createBufferSource();
    src.buffer = drumNoise;

    const bp = off.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2300;
    bp.Q.value = 0.85;

    const body = off.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(185, time);
    body.frequency.exponentialRampToValueAtTime(125, time + 0.06);
    const bodyG = off.createGain();
    bodyG.gain.setValueAtTime(vel * 0.45, time);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);

    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + open);

    const pan = off.createStereoPanner();
    pan.pan.value = -0.14;

    src.connect(bp);
    bp.connect(g);
    body.connect(bodyG);
    bodyG.connect(pan);
    g.connect(pan);
    pan.connect(master);
    pan.connect(fxSend);

    src.start(time);
    body.start(time);
    src.stop(time + open + 0.03);
    body.stop(time + 0.09);
  }

  // Brushed Hats
  function playBrushHat(time, vel = 0.06, open = 0.055) {
    const src = off.createBufferSource();
    src.buffer = drumNoise;
    const hp = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5600;
    const lp = off.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 10500;

    const g = off.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + open);

    const pan = off.createStereoPanner();
    pan.pan.value = 0.2;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(pan);
    pan.connect(master);

    src.start(time);
    src.stop(time + open + 0.02);
  }

  // 8-bar Harmony (Fm9 -> Bb13 -> Ebmaj9 -> Cm9 -> Fm9 -> Bb13/b13 -> Gm7/C7alt -> Fm9/Bb13)
  const chordEvents = [
    // Bar 0: Fm9
    { b: 0.0, d: 2.4, notes: [53, 56, 60, 63, 67], v: 0.10 },
    { b: 2.66, d: 1.1, notes: [56, 60, 63, 67], v: 0.08 },
    // Bar 1: Bb13
    { b: 4.0, d: 2.3, notes: [56, 60, 62, 67], v: 0.10 },
    { b: 6.66, d: 1.1, notes: [56, 60, 62, 67], v: 0.075 },
    // Bar 2: Ebmaj9
    { b: 8.0, d: 2.6, notes: [55, 58, 62, 65], v: 0.105 },
    { b: 10.66, d: 1.1, notes: [55, 58, 62, 65], v: 0.075 },
    // Bar 3: Cm9
    { b: 12.0, d: 2.4, notes: [51, 58, 62, 67], v: 0.10 },
    { b: 14.66, d: 1.1, notes: [55, 58, 62, 67], v: 0.08 },
    // Bar 4: Fm9
    { b: 16.0, d: 2.4, notes: [53, 56, 60, 63, 67], v: 0.105 },
    { b: 18.66, d: 1.1, notes: [56, 60, 63, 67], v: 0.08 },
    // Bar 5: Bb13 -> Bb7b13
    { b: 20.0, d: 1.85, notes: [56, 60, 62, 67], v: 0.10 },
    { b: 22.0, d: 1.8, notes: [56, 62, 66], v: 0.095 },
    // Bar 6: Gm7 -> C7alt
    { b: 24.0, d: 1.85, notes: [55, 58, 62, 65], v: 0.10 },
    { b: 26.0, d: 1.8, notes: [52, 58, 61, 68], v: 0.095 },
    // Bar 7: Fm9 -> Bb13
    { b: 28.0, d: 1.85, notes: [53, 56, 60, 63, 67], v: 0.10 },
    { b: 30.0, d: 1.8, notes: [56, 60, 62, 67], v: 0.09 }
  ];

  for (const ch of chordEvents) {
    const baseT = ch.b * beat;
    ch.notes.forEach((m, idx) => {
      const roll = idx * 0.017 + (rand() - 0.5) * 0.005;
      const pan = -0.25 + (idx / Math.max(1, ch.notes.length - 1)) * 0.5;
      playRhodes(baseT + roll, m, ch.d * beat, ch.v * (0.9 + rand() * 0.18), pan, 0.85);
    });
  }

  // Memorable lyrical top motif across the 8 bars
  const melody = [
    // Bar 0
    [0.5, 72, 0.9, 0.125], [1.5, 70, 1.0, 0.11], [2.75, 67, 1.1, 0.115],
    // Bar 1
    [4.5, 65, 0.65, 0.10], [5.25, 67, 0.65, 0.11], [6.0, 68, 0.85, 0.12], [7.0, 67, 0.9, 0.105],
    // Bar 2
    [8.0, 65, 0.65, 0.105], [8.75, 67, 0.65, 0.11], [9.5, 70, 2.2, 0.13],
    // Bar 3
    [13.5, 74, 0.85, 0.125], [14.5, 72, 0.85, 0.115], [15.5, 70, 0.75, 0.105],
    // Bar 4
    [16.5, 72, 0.9, 0.125], [17.5, 75, 0.9, 0.13], [18.5, 72, 0.65, 0.115], [19.25, 68, 0.8, 0.11],
    // Bar 5
    [20.5, 67, 0.85, 0.11], [21.5, 68, 0.85, 0.115], [22.5, 66, 1.25, 0.12],
    // Bar 6
    [24.5, 65, 0.85, 0.11], [25.5, 70, 0.85, 0.12], [26.5, 68, 0.7, 0.115], [27.25, 64, 0.8, 0.11],
    // Bar 7
    [28.5, 67, 0.85, 0.115], [29.5, 65, 0.85, 0.11], [30.5, 62, 1.25, 0.105]
  ];

  for (const [b, m, d, v] of melody) {
    const jitter = (rand() - 0.5) * 0.012;
    playRhodes(b * beat + jitter, m, d * beat, v, 0.16, 1.25);
  }

  // Upright / Sub Bass walking pocket
  const bassLine = [
    [0.0, 41, 2.2, 0.28], [2.5, 48, 1.2, 0.22],
    [4.0, 34, 2.2, 0.28], [6.5, 41, 1.2, 0.22],
    [8.0, 39, 2.2, 0.28], [10.5, 46, 1.2, 0.22],
    [12.0, 36, 2.2, 0.28], [14.5, 43, 1.2, 0.22],
    [16.0, 41, 2.0, 0.28], [18.5, 44, 0.9, 0.22], [19.5, 43, 0.45, 0.20],
    [20.0, 34, 1.8, 0.28], [22.0, 38, 1.7, 0.25],
    [24.0, 43, 1.8, 0.28], [26.0, 36, 1.7, 0.26],
    [28.0, 41, 1.8, 0.28], [30.0, 34, 1.3, 0.26], [31.5, 40, 0.45, 0.21]
  ];
  for (const [b, m, d, v] of bassLine) {
    playBass(b * beat, m, d * beat, v);
  }

  // Swung lofi drums across all 8 bars
  const swing = 0.036; // laid-back 8th-note pocket
  for (let barIdx = 0; barIdx < bars; barIdx++) {
    const barT = barIdx * bar;
    // Kick: beat 1, syncopated 2-and (swung), beat 3-and (bars 2,4,6)
    playKick(barT + 0.004, 0.42);
    playKick(barT + beat * 1.5 + swing, 0.31);
    if (barIdx % 2 === 1) {
      playKick(barT + beat * 3.5 + swing, 0.25);
    } else {
      playKick(barT + beat * 2.5 + swing, 0.34);
    }

    // Brushed Snare on 2 and 4 + soft ghost brush
    playBrushSnare(barT + beat * 1.0 + 0.008, 0.145, 0.16);
    playBrushSnare(barT + beat * 3.0 + 0.010, 0.155, 0.17);
    if (barIdx % 2 === 0) {
      playBrushSnare(barT + beat * 2.75 + swing * 0.5, 0.045, 0.08);
    }

    // Swung brushed 8th-note hats
    for (let step = 0; step < 8; step++) {
      const isOff = step % 2 === 1;
      const t = barT + step * (beat * 0.5) + (isOff ? swing : 0) + (rand() - 0.5) * 0.006;
      const vel = isOff ? 0.038 + rand() * 0.015 : 0.062 + rand() * 0.016;
      const open = (step === 6 && barIdx % 2 === 1) ? 0.12 : 0.048;
      playBrushHat(t, vel, open);
    }
  }

  const rendered = await off.startRendering();

  // Wrap tail onto loop start so bar 8 -> bar 1 has zero cut-off
  const tailSamples = Math.min(loopSamples, totalSamples - loopSamples);
  const fwdBuf = new AudioBuffer({ length: loopSamples, numberOfChannels: 2, sampleRate });
  const revBuf = new AudioBuffer({ length: loopSamples, numberOfChannels: 2, sampleRate });

  let peak = 0;
  for (let ch = 0; ch < 2; ch++) {
    const src = rendered.getChannelData(ch);
    const dst = fwdBuf.getChannelData(ch);
    for (let i = 0; i < loopSamples; i++) {
      const v = i < tailSamples ? src[i] + src[loopSamples + i] : src[i];
      dst[i] = v;
      const av = v < 0 ? -v : v;
      if (av > peak) peak = av;
    }
  }

  // Gentle peak normalization & reversed buffer creation for scratching
  const normGain = peak > 0.01 ? 0.72 / peak : 1;
  for (let ch = 0; ch < 2; ch++) {
    const dst = fwdBuf.getChannelData(ch);
    const rev = revBuf.getChannelData(ch);
    for (let i = 0; i < loopSamples; i++) {
      const s = dst[i] * normGain;
      dst[i] = s;
      rev[loopSamples - 1 - i] = s;
    }
  }

  return { fwdBuf, revBuf, loopDur };
}

export function makeSound() {
  let ctx = null;
  let unlocked = false;
  let muted = false;

  // Master & analysis nodes
  let muteGain = null;
  let analyser = null;
  let analyserData = null;
  let masterGain = null;
  let compressor = null;
  let cueBus = null;

  // Shared noise buffers
  let pinkBuf = null;
  let vinylSurfBuf = null;
  let projGateBuf = null;

  // Act buses
  const actGains = [null, null, null, null, null, null];

  // Act 1: Cadence real WOB Rainy 75 PRO (FR4 + Kailh Cocoa) audio engine
  let cadenceBuf = null;
  let cadenceLoading = false;
  let cadenceLowMid = null;
  let cadenceFoamNotch = null;
  let cadencePePop = null;
  let cadenceHighShelf = null;
  let cadenceLowPass = null;
  let cadenceGain = null;
  let cadenceUpNoise = null;
  const cocoaTimings = cocoaMap?.timing || {};
  const cocoaFallbackKeys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL'];

  // Act 1: Cadence amber servo
  let act1HumGain = null;
  let act1AirGain = null;
  let act1ServoGain = null;
  let act1ServoFilter = null;
  let act1ServoOsc = null;
  let prevSplit = 0;

  // Act 2: VinylDeck
  let vinylFwdBuf = null;
  let vinylRevBuf = null;
  let vinylLoopDur = 22.857;
  let vinylRendering = false;
  let vinylFwdSrc = null;
  let vinylRevSrc = null;
  let vinylFwdGain = null;
  let vinylRevGain = null;
  let vinylNeedleGain = null;
  let vinylMusicFilter = null;
  let vinylSurfGain = null;
  let vinylSurfSrc = null;
  let scratchNoiseGain = null;
  let scratchNoiseFilter = null;
  let playheadSec = 0;
  let prevNeedle = 0;
  let wasDragging = false;
  let scratchPhase = 0;
  let scratchDir = 1;
  let currentEffSpeed = 1;

  // Act 3: Kinema projector
  let projGateSrc = null;
  let projGateFilter = null;
  let projGateGain = null;
  let projSwellGain = null;
  let projSwellFilter = null;
  let prevShutter = 0;

  // Act 4: Voxa airy blue pads
  let voxaPadGain = null;
  let voxaDuckGain = null;
  let voxaFilter = null;
  let voxaShimmerGain = null;

  // Act 5: Daylight city
  let cityChordGain = null;
  let cityChordFilter = null;
  let cityHumGain = null;

  // Smoothed analyser output & cue guard
  let smoothLevel = 0;
  let activeCues = 0;
  const lastCueTime = Object.create(null);

  function initGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();

    // Master chain: [buses] -> compressor -> masterGain -> muteGain -> analyser -> destination
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.16;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.62;

    muteGain = ctx.createGain();
    muteGain.gain.value = muted ? 0 : 1;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    analyserData = new Uint8Array(analyser.frequencyBinCount);

    cueBus = ctx.createGain();
    cueBus.gain.value = 0.85;

    cueBus.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(muteGain);
    muteGain.connect(analyser);
    analyser.connect(ctx.destination);

    for (let i = 1; i <= 5; i++) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(compressor);
      actGains[i] = g;
    }

    pinkBuf = createPinkNoiseBuffer(ctx, 4);
    vinylSurfBuf = createVinylSurfaceBuffer(ctx, 6);
    projGateBuf = createProjectorGateBuffer(ctx);

    buildAct1();
    buildAct2();
    buildAct3();
    buildAct4();
    buildAct5();

    return true;
  }

  function buildAct1() {
    const bus = actGains[1];

    // Subtle warm amber fifth + 9th harmonic foundation
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 360;
    lpf.Q.value = 0.7;

    act1HumGain = ctx.createGain();
    act1HumGain.gain.value = 0.045;
    act1HumGain.connect(lpf);
    lpf.connect(bus);

    const freqs = [110, 164.81, 246.94];
    const types = ['sine', 'sine', 'triangle'];
    const gains = [0.55, 0.32, 0.14];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = gains[i];
      osc.connect(g);
      g.connect(act1HumGain);
      osc.start();
    });

    // Subtle split-reactive airy harmonic & electric servo movement layer
    act1AirGain = ctx.createGain();
    act1AirGain.gain.value = 0.008;
    const airOsc = ctx.createOscillator();
    airOsc.type = 'sine';
    airOsc.frequency.value = 659.25;
    airOsc.connect(act1AirGain);
    act1AirGain.connect(bus);
    airOsc.start();

    const servoSrc = ctx.createBufferSource();
    servoSrc.buffer = pinkBuf;
    servoSrc.loop = true;

    act1ServoFilter = ctx.createBiquadFilter();
    act1ServoFilter.type = 'bandpass';
    act1ServoFilter.frequency.value = 480;
    act1ServoFilter.Q.value = 3.2;

    act1ServoGain = ctx.createGain();
    act1ServoGain.gain.value = 0.004;

    act1ServoOsc = ctx.createOscillator();
    act1ServoOsc.type = 'triangle';
    act1ServoOsc.frequency.value = 220;
    const oscG = ctx.createGain();
    oscG.gain.value = 0.18;

    servoSrc.connect(act1ServoFilter);
    act1ServoOsc.connect(oscG);
    oscG.connect(act1ServoFilter);
    act1ServoFilter.connect(act1ServoGain);
    act1ServoGain.connect(bus);

    servoSrc.start();
    act1ServoOsc.start();

    // Cadence 5-band hardware acoustic chain (from ItsRudraksh/cadence switchAudio.ts)
    cadenceLowMid = ctx.createBiquadFilter();
    cadenceLowMid.type = 'peaking';
    cadenceLowMid.frequency.value = 310;
    cadenceLowMid.Q.value = 1.1;
    cadenceLowMid.gain.value = 1.2;

    cadenceFoamNotch = ctx.createBiquadFilter();
    cadenceFoamNotch.type = 'peaking';
    cadenceFoamNotch.frequency.value = 760;
    cadenceFoamNotch.Q.value = 1.6;
    cadenceFoamNotch.gain.value = -1.5;

    cadencePePop = ctx.createBiquadFilter();
    cadencePePop.type = 'peaking';
    cadencePePop.frequency.value = 1850;
    cadencePePop.Q.value = 1.4;
    cadencePePop.gain.value = 1.6;

    cadenceHighShelf = ctx.createBiquadFilter();
    cadenceHighShelf.type = 'highshelf';
    cadenceHighShelf.frequency.value = 3200;
    cadenceHighShelf.gain.value = 0.8;

    cadenceLowPass = ctx.createBiquadFilter();
    cadenceLowPass.type = 'lowpass';
    cadenceLowPass.frequency.value = 11000;
    cadenceLowPass.Q.value = 0.65;

    cadenceGain = ctx.createGain();
    cadenceGain.gain.value = 1.15;

    cadenceLowMid.connect(cadenceFoamNotch);
    cadenceFoamNotch.connect(cadencePePop);
    cadencePePop.connect(cadenceHighShelf);
    cadenceHighShelf.connect(cadenceLowPass);
    cadenceLowPass.connect(cadenceGain);
    cadenceGain.connect(cueBus);

    // Subtle key-up return noise buffer (Cadence playKeyUp)
    const upLen = Math.floor(ctx.sampleRate * 0.024);
    cadenceUpNoise = ctx.createBuffer(1, upLen, ctx.sampleRate);
    const upOut = cadenceUpNoise.getChannelData(0);
    const upRng = makeRng(7575);
    for (let i = 0; i < upLen; i++) {
      upOut[i] = (upRng() * 2 - 1) * Math.exp((-i / upLen) * 8.5);
    }

    if (!cadenceLoading) {
      cadenceLoading = true;
      fetch(CADENCE_AUDIO_URL)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
        .then((ab) => ctx.decodeAudioData(ab))
        .then((buf) => { cadenceBuf = buf; })
        .catch(() => {});
    }
  }

  function buildAct2() {
    const bus = actGains[2];

    vinylMusicFilter = ctx.createBiquadFilter();
    vinylMusicFilter.type = 'lowpass';
    vinylMusicFilter.frequency.value = 10500;
    vinylMusicFilter.Q.value = 0.5;

    vinylNeedleGain = ctx.createGain();
    vinylNeedleGain.gain.value = 0;

    vinylFwdGain = ctx.createGain();
    vinylFwdGain.gain.value = 1;

    vinylRevGain = ctx.createGain();
    vinylRevGain.gain.value = 0;

    vinylFwdGain.connect(vinylMusicFilter);
    vinylRevGain.connect(vinylMusicFilter);
    vinylMusicFilter.connect(vinylNeedleGain);
    vinylNeedleGain.connect(bus);

    // Warm vinyl surface crackle/hiss layer
    vinylSurfSrc = ctx.createBufferSource();
    vinylSurfSrc.buffer = vinylSurfBuf;
    vinylSurfSrc.loop = true;

    const surfHP = ctx.createBiquadFilter();
    surfHP.type = 'highpass';
    surfHP.frequency.value = 220;
    const surfLP = ctx.createBiquadFilter();
    surfLP.type = 'lowpass';
    surfLP.frequency.value = 5200;

    vinylSurfGain = ctx.createGain();
    vinylSurfGain.gain.value = 0;

    vinylSurfSrc.connect(surfHP);
    surfHP.connect(surfLP);
    surfLP.connect(vinylSurfGain);
    vinylSurfGain.connect(bus);
    vinylSurfSrc.start();

    // Persistent vinyl stylus friction noise for live scratching
    const scratchSrc = ctx.createBufferSource();
    scratchSrc.buffer = pinkBuf;
    scratchSrc.loop = true;

    scratchNoiseFilter = ctx.createBiquadFilter();
    scratchNoiseFilter.type = 'bandpass';
    scratchNoiseFilter.frequency.value = 1300;
    scratchNoiseFilter.Q.value = 2.6;

    scratchNoiseGain = ctx.createGain();
    scratchNoiseGain.gain.value = 0;

    scratchSrc.connect(scratchNoiseFilter);
    scratchNoiseFilter.connect(scratchNoiseGain);
    scratchNoiseGain.connect(bus);
    scratchSrc.start();

    // Load real VinylDeck track ("Midnight Pacific Drive") + build exact reversed buffer for live scratching
    if (!vinylRendering) {
      vinylRendering = true;
      const loadRealTrack = async () => {
        const res = await fetch(VINYL_AUDIO_URL);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const ab = await res.arrayBuffer();
        const fwdBuf = await ctx.decodeAudioData(ab);
        const chCount = fwdBuf.numberOfChannels;
        const len = fwdBuf.length;
        const revBuf = ctx.createBuffer(chCount, len, fwdBuf.sampleRate);
        for (let ch = 0; ch < chCount; ch++) {
          const srcData = fwdBuf.getChannelData(ch);
          const revData = revBuf.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            revData[len - 1 - i] = srcData[i];
          }
        }
        return { fwdBuf, revBuf, loopDur: fwdBuf.duration };
      };

      loadRealTrack()
        .catch(() => renderVinylJazzLoops(ctx.sampleRate))
        .then((res) => {
          if (!res || !ctx) return;
          vinylFwdBuf = res.fwdBuf;
          vinylRevBuf = res.revBuf;
          vinylLoopDur = res.loopDur;
          spawnVinylSources(0, 0);
        })
        .catch(() => {});
    }
  }

  function spawnVinylSources(fwdOffset, revOffset) {
    if (!ctx || !vinylFwdBuf || !vinylRevBuf) return;
    if (vinylFwdSrc) {
      try { vinylFwdSrc.stop(); vinylFwdSrc.disconnect(); } catch (_) {}
    }
    if (vinylRevSrc) {
      try { vinylRevSrc.stop(); vinylRevSrc.disconnect(); } catch (_) {}
    }

    const now = ctx.currentTime;
    vinylFwdSrc = ctx.createBufferSource();
    vinylFwdSrc.buffer = vinylFwdBuf;
    vinylFwdSrc.loop = true;
    vinylFwdSrc.playbackRate.value = currentEffSpeed;
    vinylFwdSrc.connect(vinylFwdGain);
    vinylFwdSrc.start(now, clamp(fwdOffset, 0, vinylLoopDur - 0.01));

    vinylRevSrc = ctx.createBufferSource();
    vinylRevSrc.buffer = vinylRevBuf;
    vinylRevSrc.loop = true;
    vinylRevSrc.playbackRate.value = currentEffSpeed;
    vinylRevSrc.connect(vinylRevGain);
    vinylRevSrc.start(now, clamp(revOffset, 0, vinylLoopDur - 0.01));
  }

  function swapVinylDirection(dir, posSec, rate) {
    if (!ctx || !vinylFwdBuf || !vinylRevBuf) return;
    const now = ctx.currentTime;
    const fwdOff = ((posSec % vinylLoopDur) + vinylLoopDur) % vinylLoopDur;
    const revOff = ((vinylLoopDur - fwdOff) % vinylLoopDur + vinylLoopDur) % vinylLoopDur;

    if (dir > 0) {
      if (vinylFwdSrc) {
        const old = vinylFwdSrc;
        try { old.stop(now); old.disconnect(); } catch (_) {}
      }
      const next = ctx.createBufferSource();
      next.buffer = vinylFwdBuf;
      next.loop = true;
      next.playbackRate.setValueAtTime(rate, now);
      next.connect(vinylFwdGain);
      next.start(now, fwdOff);
      vinylFwdSrc = next;
      vinylFwdGain.gain.setTargetAtTime(1, now, 0.008);
      vinylRevGain.gain.setTargetAtTime(0, now, 0.008);
    } else {
      if (vinylRevSrc) {
        const old = vinylRevSrc;
        try { old.stop(now); old.disconnect(); } catch (_) {}
      }
      const next = ctx.createBufferSource();
      next.buffer = vinylRevBuf;
      next.loop = true;
      next.playbackRate.setValueAtTime(rate, now);
      next.connect(vinylRevGain);
      next.start(now, revOff);
      vinylRevSrc = next;
      vinylFwdGain.gain.setTargetAtTime(0, now, 0.008);
      vinylRevGain.gain.setTargetAtTime(1, now, 0.008);
    }
  }

  function buildAct3() {
    const bus = actGains[3];

    // 24fps mechanical gate cadence
    projGateSrc = ctx.createBufferSource();
    projGateSrc.buffer = projGateBuf;
    projGateSrc.loop = true;

    projGateFilter = ctx.createBiquadFilter();
    projGateFilter.type = 'lowpass';
    projGateFilter.frequency.value = 1400;
    projGateFilter.Q.value = 0.8;

    projGateGain = ctx.createGain();
    projGateGain.gain.value = 0.16;

    projGateSrc.connect(projGateFilter);
    projGateFilter.connect(projGateGain);
    projGateGain.connect(bus);
    projGateSrc.start();

    // Warm cinematic optical swell (D3, A3, E4, F#4) responding to shutter aperture
    projSwellFilter = ctx.createBiquadFilter();
    projSwellFilter.type = 'lowpass';
    projSwellFilter.frequency.value = 420;
    projSwellFilter.Q.value = 0.7;

    projSwellGain = ctx.createGain();
    projSwellGain.gain.value = 0.015;

    projSwellFilter.connect(projSwellGain);
    projSwellGain.connect(bus);

    const swellNotes = [146.83, 220.0, 329.63, 369.99];
    const swellVols = [0.42, 0.30, 0.16, 0.12];
    swellNotes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = swellVols[i];
      osc.connect(g);
      g.connect(projSwellFilter);
      osc.start();
    });
  }

  function buildAct4() {
    const bus = actGains[4];

    // Airy blue resonant pads (cool Bmaj9/G#m11 voicing: B3, F#4, C#5, D#5)
    voxaDuckGain = ctx.createGain();
    voxaDuckGain.gain.value = 1;

    voxaPadGain = ctx.createGain();
    voxaPadGain.gain.value = 0.055;

    voxaFilter = ctx.createBiquadFilter();
    voxaFilter.type = 'bandpass';
    voxaFilter.frequency.value = 820;
    voxaFilter.Q.value = 0.65;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 2400;

    voxaPadGain.connect(voxaFilter);
    voxaFilter.connect(lpf);
    lpf.connect(voxaDuckGain);
    voxaDuckGain.connect(bus);

    const padFreqs = [246.94, 369.99, 554.37, 622.25];
    const padVols = [0.40, 0.28, 0.16, 0.10];
    padFreqs.forEach((f, i) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.value = f;
      o2.frequency.value = f * 1.003; // gentle airy chorusing
      const g = ctx.createGain();
      g.gain.value = padVols[i];
      o1.connect(g);
      o2.connect(g);
      g.connect(voxaPadGain);
      o1.start();
      o2.start();
    });

    // Subtle airy blue breath texture
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = pinkBuf;
    airSrc.loop = true;
    const airBP = ctx.createBiquadFilter();
    airBP.type = 'bandpass';
    airBP.frequency.value = 1450;
    airBP.Q.value = 2.4;
    const airG = ctx.createGain();
    airG.gain.value = 0.032;
    airSrc.connect(airBP);
    airBP.connect(airG);
    airG.connect(voxaDuckGain);
    airSrc.start();

    // Connect-reactive harmonic data shimmer
    voxaShimmerGain = ctx.createGain();
    voxaShimmerGain.gain.value = 0.002;
    const shimOsc = ctx.createOscillator();
    shimOsc.type = 'sine';
    shimOsc.frequency.value = 1108.73; // C#6 soft harmonic
    shimOsc.connect(voxaShimmerGain);
    voxaShimmerGain.connect(voxaDuckGain);
    shimOsc.start();
  }

  function buildAct5() {
    const bus = actGains[5];

    // Warm sunlit major9 resolution (F3, C4, G4, A4, E5)
    cityChordFilter = ctx.createBiquadFilter();
    cityChordFilter.type = 'lowpass';
    cityChordFilter.frequency.value = 950;
    cityChordFilter.Q.value = 0.5;

    cityChordGain = ctx.createGain();
    cityChordGain.gain.value = 0.062;

    cityChordFilter.connect(cityChordGain);
    cityChordGain.connect(bus);

    const majNotes = [174.61, 261.63, 392.0, 440.0, 659.25];
    const majVols = [0.38, 0.28, 0.16, 0.13, 0.06];
    majNotes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = majVols[i];
      osc.connect(g);
      g.connect(cityChordFilter);
      osc.start();
    });

    // Distant warm humming city / daylight breeze
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = pinkBuf;
    citySrc.loop = true;

    const cityBP = ctx.createBiquadFilter();
    cityBP.type = 'bandpass';
    cityBP.frequency.value = 230;
    cityBP.Q.value = 0.55;

    cityHumGain = ctx.createGain();
    cityHumGain.gain.value = 0.08;

    citySrc.connect(cityBP);
    cityBP.connect(cityHumGain);
    cityHumGain.connect(bus);
    citySrc.start();
  }

  function unlock() {
    if (!ctx) {
      if (!initGraph()) return;
    }
    unlocked = true;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // 1-sample silent trigger for reliable iOS/Safari hardware unlock
    try {
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
    if (muteGain) {
      muteGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.015);
    }
  }

  function setMuted(bool) {
    muted = Boolean(bool);
    if (ctx && muteGain) {
      muteGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    }
  }

  function canTriggerCue(name, cooldownMs) {
    if (!unlocked || !ctx || muted || ctx.state !== 'running') return false;
    if (activeCues >= 16) return false;
    const nowMs = performance.now();
    const prev = lastCueTime[name] || 0;
    if (nowMs - prev < cooldownMs) return false;
    lastCueTime[name] = nowMs;
    return true;
  }

  function cue(name, weight = 1) {
    const cooldown = (name === 'key' || name === 'release') ? 12 : 24;
    if (!canTriggerCue(name, cooldown)) return;

    const w = clamp(Number.isFinite(weight) ? weight : 1, 0.05, 1.4);
    const now = ctx.currentTime;
    activeCues++;
    let released = false;
    const done = () => {
      if (!released) {
        released = true;
        activeCues = Math.max(0, activeCues - 1);
      }
    };

    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.28;
    pan.connect(cueBus);

    if (name === 'key') {
      // Tactile mechanical switch thock with varied pitch
      const pitch = 0.9 + Math.random() * 0.22;
      const thock = ctx.createOscillator();
      thock.type = 'triangle';
      thock.frequency.setValueAtTime(195 * pitch, now);
      thock.frequency.exponentialRampToValueAtTime(78 * pitch, now + 0.048);

      const thockG = ctx.createGain();
      thockG.gain.setValueAtTime(0.0001, now);
      thockG.gain.linearRampToValueAtTime(0.28 * w, now + 0.002);
      thockG.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

      const tap = ctx.createBufferSource();
      tap.buffer = pinkBuf;
      const tapF = ctx.createBiquadFilter();
      tapF.type = 'bandpass';
      tapF.frequency.value = 2600 * pitch;
      tapF.Q.value = 2.0;
      const tapG = ctx.createGain();
      tapG.gain.setValueAtTime(0.14 * w, now);
      tapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

      thock.connect(thockG);
      thockG.connect(pan);
      tap.connect(tapF);
      tapF.connect(tapG);
      tapG.connect(pan);

      thock.onended = done;
      thock.start(now);
      tap.start(now, Math.random() * 2);
      thock.stop(now + 0.075);
      tap.stop(now + 0.024);
      return;
    }

    if (name === 'release') {
      const pitch = 0.94 + Math.random() * 0.14;
      const up = ctx.createOscillator();
      up.type = 'sine';
      up.frequency.setValueAtTime(520 * pitch, now);
      up.frequency.exponentialRampToValueAtTime(290 * pitch, now + 0.026);
      const upG = ctx.createGain();
      upG.gain.setValueAtTime(0.0001, now);
      upG.gain.linearRampToValueAtTime(0.10 * w, now + 0.002);
      upG.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      up.connect(upG);
      upG.connect(pan);
      up.onended = done;
      up.start(now);
      up.stop(now + 0.04);
      return;
    }

    if (name === 'click') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.018);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18 * w, now + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      osc.connect(g);
      g.connect(pan);
      osc.onended = done;
      osc.start(now);
      osc.stop(now + 0.028);
      return;
    }

    if (name === 'hover') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2100 + Math.random() * 250, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.035 * w, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      osc.connect(g);
      g.connect(pan);
      osc.onended = done;
      osc.start(now);
      osc.stop(now + 0.02);
      return;
    }

    if (name === 'lift') {
      // Smooth mechanism pull + soft metallic latch
      const air = ctx.createBufferSource();
      air.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(360, now);
      bp.frequency.exponentialRampToValueAtTime(1350, now + 0.16);
      bp.Q.value = 2.2;
      const airG = ctx.createGain();
      airG.gain.setValueAtTime(0.0001, now);
      airG.gain.linearRampToValueAtTime(0.14 * w, now + 0.045);
      airG.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      const latch = ctx.createOscillator();
      latch.type = 'triangle';
      latch.frequency.setValueAtTime(760, now + 0.13);
      latch.frequency.exponentialRampToValueAtTime(420, now + 0.165);
      const latchG = ctx.createGain();
      latchG.gain.setValueAtTime(0.0001, now + 0.125);
      latchG.gain.linearRampToValueAtTime(0.11 * w, now + 0.132);
      latchG.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);

      air.connect(bp);
      bp.connect(airG);
      airG.connect(pan);
      latch.connect(latchG);
      latchG.connect(pan);

      air.onended = done;
      air.start(now, Math.random() * 1.5);
      latch.start(now + 0.12);
      air.stop(now + 0.21);
      latch.stop(now + 0.19);
      return;
    }

    if (name === 'shutter') {
      const blade = ctx.createBufferSource();
      blade.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850, now);
      bp.frequency.exponentialRampToValueAtTime(920, now + 0.032);
      bp.Q.value = 2.8;
      const bG = ctx.createGain();
      bG.gain.setValueAtTime(0.0001, now);
      bG.gain.linearRampToValueAtTime(0.24 * w, now + 0.002);
      bG.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(240, now);
      body.frequency.exponentialRampToValueAtTime(95, now + 0.036);
      const bodyG = ctx.createGain();
      bodyG.gain.setValueAtTime(0.18 * w, now);
      bodyG.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      blade.connect(bp);
      bp.connect(bG);
      bG.connect(pan);
      body.connect(bodyG);
      bodyG.connect(pan);

      blade.onended = done;
      blade.start(now, Math.random() * 1.5);
      body.start(now);
      blade.stop(now + 0.045);
      body.stop(now + 0.045);
      return;
    }

    if (name === 'scratch') {
      const src = ctx.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850, now);
      bp.frequency.exponentialRampToValueAtTime(2350, now + 0.04);
      bp.frequency.exponentialRampToValueAtTime(680, now + 0.11);
      bp.Q.value = 3.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22 * w, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

      src.connect(bp);
      bp.connect(g);
      g.connect(pan);
      src.onended = done;
      src.start(now, Math.random() * 1.5);
      src.stop(now + 0.13);
      return;
    }

    if (name === 'node') {
      const notes = [659.25, 739.99, 880.0, 987.77, 1174.66];
      const f = notes[Math.floor(Math.random() * notes.length)];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const over = ctx.createOscillator();
      over.type = 'sine';
      over.frequency.value = f * 2;
      const overG = ctx.createGain();
      overG.gain.setValueAtTime(0.06 * w, now);
      overG.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11 * w, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(g);
      over.connect(overG);
      overG.connect(g);
      g.connect(pan);

      osc.onended = done;
      osc.start(now);
      over.start(now);
      osc.stop(now + 0.30);
      over.stop(now + 0.10);
      return;
    }

    if (name === 'connect') {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.value = 659.25; // E5
      o2.frequency.value = 987.77; // B5

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(0.12 * w, now + 0.006);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now + 0.045);
      g2.gain.linearRampToValueAtTime(0.13 * w, now + 0.052);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);

      o1.connect(g1);
      o2.connect(g2);
      g1.connect(pan);
      g2.connect(pan);

      o2.onended = done;
      o1.start(now);
      o2.start(now + 0.044);
      o1.stop(now + 0.20);
      o2.stop(now + 0.31);
      return;
    }

    if (name === 'zoom') {
      const src = ctx.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(760, now + 0.11);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.25);
      bp.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.13 * w, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      src.connect(bp);
      bp.connect(g);
      g.connect(cueBus);
      src.onended = done;
      src.start(now, Math.random() * 1.5);
      src.stop(now + 0.28);
      return;
    }

    if (name === 'transition') {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(98, now);
      sub.frequency.exponentialRampToValueAtTime(54, now + 0.26);
      const subG = ctx.createGain();
      subG.gain.setValueAtTime(0.0001, now);
      subG.gain.linearRampToValueAtTime(0.18 * w, now + 0.03);
      subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);

      const air = ctx.createBufferSource();
      air.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(380, now);
      bp.frequency.exponentialRampToValueAtTime(1450, now + 0.22);
      bp.Q.value = 1.1;
      const airG = ctx.createGain();
      airG.gain.setValueAtTime(0.0001, now);
      airG.gain.linearRampToValueAtTime(0.14 * w, now + 0.08);
      airG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      sub.connect(subG);
      subG.connect(cueBus);
      air.connect(bp);
      bp.connect(airG);
      airG.connect(cueBus);

      air.onended = done;
      sub.start(now);
      air.start(now, Math.random() * 1.5);
      sub.stop(now + 0.32);
      air.stop(now + 0.40);
      return;
    }

    // Unknown cue fallback release
    done();
  }

  function playKey(code = 'KeyA', opts = {}) {
    if (!unlocked || !ctx || muted || ctx.state !== 'running') return;
    if (!cadenceBuf || !cadenceLowMid) {
      cue('key', 0.72);
      return;
    }
    const timing = cocoaTimings[code]
      || (code === 'Space' ? cocoaTimings.Space : null)
      || (code === 'Enter' ? cocoaTimings.Enter : null)
      || (code === 'Backspace' ? cocoaTimings.Backspace : null)
      || cocoaTimings[cocoaFallbackKeys[Math.floor(Math.random() * cocoaFallbackKeys.length)]]
      || [0, 140];

    const startSec = Math.max(0, timing[0] / 1000);
    const endSec = Math.min(cadenceBuf.duration, timing[1] / 1000);
    const dur = Math.max(0.035, Math.min(0.24, endSec - startSec));
    const now = ctx.currentTime;

    // Couple Cadence's 5-band acoustic EQ subtly to the 3D layer-separation slider!
    const splitVal = clamp(opts.split ?? 0.62, 0, 1);
    cadenceLowMid.gain.setTargetAtTime(1.8 - splitVal * 2.4, now, 0.02);
    cadencePePop.gain.setTargetAtTime(1.2 + splitVal * 1.4, now, 0.02);
    cadenceHighShelf.gain.setTargetAtTime(0.4 + splitVal * 1.6, now, 0.02);

    const src = ctx.createBufferSource();
    src.buffer = cadenceBuf;
    const isMod = code === 'Space' || code === 'Enter' || code === 'Backspace' || code === 'ShiftLeft' || code === 'ShiftRight';
    src.playbackRate.value = (isMod ? 0.985 : 1.0) + (Math.random() - 0.5) * 0.032;

    const env = ctx.createGain();
    const vol = (isMod ? 0.96 : 0.88) * (0.94 + Math.random() * 0.12);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.002);
    env.gain.setValueAtTime(vol, now + Math.max(0.01, dur - 0.014));
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((opts.panX ?? 0) * 0.45, -0.5, 0.5);

    src.connect(env);
    env.connect(pan);
    pan.connect(cadenceLowMid);

    src.start(now, startSec, dur + 0.005);
    src.stop(now + dur + 0.008);
  }

  function playKeyUp(code = 'KeyA', opts = {}) {
    if (!unlocked || !ctx || muted || ctx.state !== 'running' || !cadenceUpNoise || !cadenceLowMid) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = cadenceUpNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = code === 'Space' ? 1850 : 2750 + (Math.random() - 0.5) * 320;
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((opts.panX ?? 0) * 0.45, -0.5, 0.5);

    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(cadenceLowMid);

    src.start(now);
    src.stop(now + 0.024);
  }

  function triggerNeedleDrop() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(g);
    g.connect(actGains[2]);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function tick(dt, act, u, s) {
    if (!unlocked || !ctx) return 0;

    const ddt = Number.isFinite(dt) ? clamp(dt, 0, 0.08) : 0.016;
    const curAct = clamp(Math.round(Number(act) || 0), 0, 5);
    const uu = clamp(Number.isFinite(u) ? u : 0, 0, 1);

    const speed = clamp(s?.speed ?? 1, 0, 2);
    const needle = clamp(s?.needle ?? 0, 0, 1);
    const shutter = clamp(s?.shutter ?? 0, 0, 1);
    const speaking = clamp(s?.speaking ?? 0, 0, 1);
    const connect = clamp(s?.connect ?? 0, 0, 1);
    const zoom = clamp(s?.zoom ?? 0, 0, 1);
    const split = clamp(s?.split ?? 0, 0, 1);
    const dragging = Boolean(s?.dragging);

    const now = ctx.currentTime;

    // Continuous position-aware room crossfade (act 0 = silent until crossing boundary into act 1)
    const posCont = curAct + uu;
    for (let i = 1; i <= 5; i++) {
      let target = 0;
      if (posCont >= i - 0.12 && posCont <= i + 1.12) {
        const fadeIn = smoothstep((posCont - (i - 0.12)) / 0.24);
        const fadeOut = i === 5 ? 1 : (1 - smoothstep((posCont - (i + 0.88)) / 0.24));
        target = fadeIn * fadeOut;
      }
      const tau = posCont < 0.88 ? 0.08 : 0.12;
      actGains[i].gain.setTargetAtTime(target, now, tau);
    }

    // --- Act 1: Cadence mechanical bench ---
    if (curAct === 1) {
      const splitVel = ddt > 0.0005 ? clamp(Math.abs(split - prevSplit) / ddt, 0, 4) : 0;
      const servoAct = smoothstep(splitVel * 0.45);
      act1HumGain.gain.setTargetAtTime(0.042 + 0.012 * (1 - zoom * 0.3), now, 0.08);
      act1AirGain.gain.setTargetAtTime(0.004 + split * 0.018, now, 0.08);
      act1ServoFilter.frequency.setTargetAtTime(380 + split * 260 + servoAct * 420, now, 0.04);
      act1ServoOsc.frequency.setTargetAtTime(190 + split * 95 + servoAct * 110, now, 0.04);
      act1ServoGain.gain.setTargetAtTime(0.002 + servoAct * 0.032, now, 0.035);
    }
    prevSplit = split;

    // --- Act 2: VinylDeck stereo lofi jazz + turntable pitch/speed + scratch ---
    if (curAct === 2) {
      // Needle contact threshold: music enters cleanly on contact
      const needleContact = needle >= 0.35 ? smoothstep((needle - 0.35) / 0.25) : 0;
      if (prevNeedle < 0.4 && needle >= 0.4) {
        triggerNeedleDrop();
      }
      prevNeedle = needle;

      const surfContact = needle >= 0.12 ? smoothstep((needle - 0.12) / 0.35) : 0;
      const speedAudible = clamp(speed / 0.25, 0, 1);

      vinylNeedleGain.gain.setTargetAtTime(needleContact * 0.62, now, 0.035);
      vinylSurfGain.gain.setTargetAtTime(
        surfContact * (dragging ? 0.045 : 0.022 * speedAudible),
        now,
        0.04
      );
      vinylMusicFilter.frequency.setTargetAtTime(11500 - zoom * 3800, now, 0.08);

      if (dragging && needleContact > 0.05 && vinylFwdBuf) {
        if (!wasDragging) {
          scratchPhase = 0;
          scratchDir = 1;
        }
        scratchPhase += ddt * 12.2;
        const vel = Math.cos(scratchPhase);
        const dir = vel >= 0 ? 1 : -1;
        const scratchRate = clamp(Math.abs(vel) * 1.55 + 0.18, 0.08, 2.2);

        if (dir !== scratchDir || !wasDragging) {
          scratchDir = dir;
          swapVinylDirection(dir, playheadSec, scratchRate);
        }

        if (dir > 0 && vinylFwdSrc) {
          vinylFwdSrc.playbackRate.setTargetAtTime(scratchRate, now, 0.012);
        } else if (dir < 0 && vinylRevSrc) {
          vinylRevSrc.playbackRate.setTargetAtTime(scratchRate, now, 0.012);
        }

        playheadSec = ((playheadSec + dir * scratchRate * ddt) % vinylLoopDur + vinylLoopDur) % vinylLoopDur;
        scratchNoiseFilter.frequency.setTargetAtTime(900 + Math.abs(vel) * 1400, now, 0.015);
        scratchNoiseGain.gain.setTargetAtTime(0.055 * needleContact * Math.abs(vel), now, 0.015);
        wasDragging = true;
      } else {
        if (wasDragging) {
          wasDragging = false;
          if (scratchDir !== 1) {
            scratchDir = 1;
            swapVinylDirection(1, playheadSec, Math.max(0.001, speed));
          }
        }
        scratchNoiseGain.gain.setTargetAtTime(0, now, 0.02);
        currentEffSpeed = speed < 0.015 ? 0 : speed;

        if (vinylFwdSrc) {
          vinylFwdSrc.playbackRate.setTargetAtTime(currentEffSpeed, now, 0.035);
        }
        if (vinylRevSrc) {
          vinylRevSrc.playbackRate.setTargetAtTime(currentEffSpeed, now, 0.035);
        }
        playheadSec = (playheadSec + currentEffSpeed * ddt) % vinylLoopDur;
      }
    } else {
      if (wasDragging) {
        wasDragging = false;
        scratchNoiseGain.gain.setTargetAtTime(0, now, 0.02);
      }
      prevNeedle = needle;
    }

    // --- Act 3: Kinema projector gate cadence + shutter swell ---
    if (curAct === 3) {
      const shutVel = ddt > 0.0005 ? clamp(Math.abs(shutter - prevShutter) / ddt, 0, 4) : 0;
      projGateFilter.frequency.setTargetAtTime(950 + shutter * 1550 + shutVel * 320, now, 0.04);
      projGateGain.gain.setTargetAtTime(0.11 + shutter * 0.13, now, 0.05);
      projSwellFilter.frequency.setTargetAtTime(340 + shutter * 980 + uu * 280, now, 0.08);
      projSwellGain.gain.setTargetAtTime(0.008 + shutter * 0.068 * (1 - zoom * 0.2), now, 0.07);
    }
    prevShutter = shutter;

    // --- Act 4: Voxa airy blue pads duck when speaking ---
    if (curAct === 4) {
      const duck = 1 - 0.80 * smoothstep(speaking);
      voxaDuckGain.gain.setTargetAtTime(duck, now, speaking > 0.15 ? 0.04 : 0.18);
      voxaFilter.frequency.setTargetAtTime(680 + uu * 420 + connect * 360, now, 0.09);
      voxaPadGain.gain.setTargetAtTime(0.048 + connect * 0.022, now, 0.09);
      voxaShimmerGain.gain.setTargetAtTime(0.001 + connect * 0.014, now, 0.08);
    }

    // --- Act 5: Daylight city warm major resolution + subtle city hum ---
    if (curAct === 5) {
      cityChordFilter.frequency.setTargetAtTime(760 + uu * 720 - zoom * 180, now, 0.1);
      cityChordGain.gain.setTargetAtTime(0.052 + uu * 0.02, now, 0.1);
      cityHumGain.gain.setTargetAtTime(0.065 + (1 - zoom) * 0.03, now, 0.1);
    }

    // Compute real smoothed level 0..1 from live AnalyserNode
    if (ctx.state !== 'running' || muted) {
      smoothLevel += (0 - smoothLevel) * (1 - Math.exp(-ddt * 14));
      if (smoothLevel < 0.001) smoothLevel = 0;
      return smoothLevel;
    }

    analyser.getByteTimeDomainData(analyserData);
    let sumSq = 0;
    for (let i = 0; i < analyserData.length; i++) {
      const norm = (analyserData[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / analyserData.length);
    const targetLevel = clamp(Math.pow(rms * 4.2, 0.78), 0, 1);
    const alpha = 1 - Math.exp(-ddt * (targetLevel > smoothLevel ? 22 : 10));
    smoothLevel += (targetLevel - smoothLevel) * alpha;
    if (smoothLevel < 0.001) smoothLevel = 0;
    return smoothLevel;
  }

  return { unlock, setMuted, cue, playKey, playKeyUp, tick };
}
