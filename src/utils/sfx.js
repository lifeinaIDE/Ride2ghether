import { getSoundPreference } from './rideStorage';

let sharedCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function canPlay(forceEnabled) {
  if (typeof forceEnabled === 'boolean') return forceEnabled;
  return getSoundPreference();
}

function playTone({
  freq = 440,
  endFreq = null,
  duration = 0.08,
  delay = 0,
  volume = 0.04,
  type = 'sine',
}) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        start + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.015);
  } catch {
    // Audio must never break UI interactions
  }
}

export function playToggleClick(forceEnabled) {
  if (!canPlay(forceEnabled)) return;
  playTone({
    freq: 540,
    endFreq: 380,
    duration: 0.045,
    volume: 0.035,
    type: 'triangle',
  });
}

export function playDoubleHorn() {
  if (!canPlay()) return;
  // Soft two-note highway horn ("beep-beep")
  playTone({ freq: 440, duration: 0.09, delay: 0, volume: 0.045, type: 'triangle' });
  playTone({ freq: 554, duration: 0.09, delay: 0, volume: 0.025, type: 'sine' });

  playTone({ freq: 440, duration: 0.13, delay: 0.13, volume: 0.045, type: 'triangle' });
  playTone({ freq: 554, duration: 0.13, delay: 0.13, volume: 0.025, type: 'sine' });
}

export function playEngineWhoosh() {
  if (!canPlay()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    // Gentle rising filtered noise + low hum
    const duration = 0.42;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, ctx.currentTime);
    filter.frequency.setValueAtTime(180, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(720, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + duration + 0.02);

    playTone({
      freq: 110,
      endFreq: 210,
      duration: 0.35,
      volume: 0.03,
      type: 'sine',
    });
  } catch {
    // Ignore audio errors
  }
}

export function playHoldTick(step = 1) {
  if (!canPlay()) return;
  const freq = Math.min(820, 320 + step * 70);
  playTone({
    freq,
    duration: 0.04,
    volume: 0.025,
    type: 'sine',
  });
}

export function playDeleteThud() {
  if (!canPlay()) return;
  playTone({
    freq: 170,
    endFreq: 68,
    duration: 0.14,
    volume: 0.06,
    type: 'sine',
  });
}
