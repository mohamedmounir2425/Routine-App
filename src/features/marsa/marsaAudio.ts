// Optional lightweight Web Audio API synthesizer for «مِرسى».
// Strictly zero external mp3 files or libraries. Muted by default.
// Safely no-ops when muted or when AudioContext is unavailable/blocked.

export type MarsaSoundCue =
  | 'ticketTear'
  | 'duelPick'
  | 'stampPress'
  | 'envelopeOpen'
  | 'beadTap'
  | 'quoteDraw'
  | 'bookmarkToggle'
  | 'restEnd';

export type MarsaSoundHandler = (cue: MarsaSoundCue) => void;

let activeHandler: MarsaSoundHandler | null = null;
let sharedCtx: AudioContext | null = null;

export function registerMarsaSoundHandler(handler: MarsaSoundHandler | null): void {
  activeHandler = handler;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playFilteredNoise(
  ctx: AudioContext,
  durationSec: number,
  startFreq: number,
  endFreq: number,
  peakGain: number
): void {
  const sampleRate = ctx.sampleRate || 44100;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channel[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.4, ctx.currentTime);
  filter.frequency.setValueAtTime(startFreq, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(120, endFreq),
    ctx.currentTime + durationSec
  );

  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + durationSec + 0.01);
}

function playTone(
  ctx: AudioContext,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  durationSec: number,
  peakGain: number,
  delaySec = 0
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime + delaySec;

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, now);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

function synthesizeCue(ctx: AudioContext, cue: MarsaSoundCue): void {
  switch (cue) {
    case 'ticketTear':
      playFilteredNoise(ctx, 0.13, 1800, 700, 0.045);
      break;
    case 'duelPick':
      playTone(ctx, 'triangle', 360, 260, 0.085, 0.05);
      break;
    case 'stampPress':
      playTone(ctx, 'sine', 155, 72, 0.095, 0.075);
      break;
    case 'envelopeOpen':
      playFilteredNoise(ctx, 0.21, 950, 2100, 0.032);
      break;
    case 'beadTap':
      playTone(ctx, 'sine', 420, 240, 0.045, 0.03);
      break;
    case 'quoteDraw':
      playFilteredNoise(ctx, 0.14, 1200, 1900, 0.022);
      break;
    case 'bookmarkToggle':
      playTone(ctx, 'sine', 520, 620, 0.11, 0.028);
      break;
    case 'restEnd':
      playTone(ctx, 'sine', 440, 440, 0.72, 0.048, 0);
      playTone(ctx, 'sine', 659.25, 659.25, 0.85, 0.038, 0.14);
      break;
  }
}

export function playMarsaCue(cue: MarsaSoundCue, soundEnabled: boolean): boolean {
  if (!soundEnabled) return false;
  try {
    if (activeHandler) {
      activeHandler(cue);
      return true;
    }
    const ctx = getAudioContext();
    if (!ctx) return false;
    synthesizeCue(ctx, cue);
    return true;
  } catch {
    return false;
  }
}
