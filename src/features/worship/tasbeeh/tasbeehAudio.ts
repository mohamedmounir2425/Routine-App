// Natural Acoustic Tasbeeh Sound Synthesizer (Offline Web Audio API)
// Replaces harsh electronic countdown beeps with warm, organic wooden bead clicks & gentle chimes.

export type TasbeehSoundProfile = 'wood' | 'soft' | 'drop';

const SOUND_PROFILE_KEY = 'worship_tasbeeh_sound_profile_v1';

export const TASBEEH_SOUND_PROFILES: ReadonlyArray<{
  id: TasbeehSoundProfile;
  label: string;
}> = [
  { id: 'wood', label: 'خرز خشبي دافئ' },
  { id: 'soft', label: 'نقرة لمس هادئة' },
  { id: 'drop', label: 'قطرة سكينة' },
];

export function getTasbeehSoundProfile(): TasbeehSoundProfile {
  try {
    const raw = localStorage.getItem(SOUND_PROFILE_KEY);
    if (raw === 'wood' || raw === 'soft' || raw === 'drop') return raw;
  } catch {
    // ignore
  }
  return 'wood';
}

export function setTasbeehSoundProfile(profile: TasbeehSoundProfile): void {
  try {
    localStorage.setItem(SOUND_PROFILE_KEY, profile);
  } catch {
    // ignore
  }
}

class TasbeehAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getShortNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.025));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Fast exponential decay noise burst for realistic wooden bead contact transient
      const env = Math.exp(-i / (length * 0.22));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Plays a natural, non-fatiguing tactile bead tap sound.
   */
  playBeadTap(overrideProfile?: TasbeehSoundProfile): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const profile = overrideProfile ?? getTasbeehSoundProfile();

    try {
      const now = ctx.currentTime;
      // Subtle ±2.5% micro-variation so repeated taps feel alive and organic like real beads
      const jitter = 0.975 + Math.random() * 0.05;

      if (profile === 'wood') {
        // 1. Warm olive-wood hollow body resonance (short damped low-mid knock)
        const bodyOsc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        bodyOsc.type = 'sine';
        bodyOsc.frequency.setValueAtTime(315 * jitter, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(175 * jitter, now + 0.028);

        bodyGain.gain.setValueAtTime(0.19, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

        bodyOsc.connect(bodyGain);
        bodyGain.connect(ctx.destination);
        bodyOsc.start(now);
        bodyOsc.stop(now + 0.034);

        // 2. Soft filtered wood-on-wood click transient
        const noise = ctx.createBufferSource();
        noise.buffer = this.getShortNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(980 * jitter, now);
        filter.Q.setValueAtTime(2.4, now);

        const clickGain = ctx.createGain();
        clickGain.gain.setValueAtTime(0.14, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

        noise.connect(filter);
        filter.connect(clickGain);
        clickGain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.02);
        return;
      }

      if (profile === 'soft') {
        // Ultra-gentle low Taptic thump (zero high frequencies, ideal for night/quiet rooms)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(195 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(88, now + 0.024);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.028);
        return;
      }

      // 'drop': Serene soft water droplet
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(410 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(670 * jitter, now + 0.045);

      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.058);
    } catch {
      // AudioContext blocked prior to user gesture
    }
  }

  /**
   * Plays a gentle 33-bead witness divider resonance (slightly deeper & richer double-wood tap).
   */
  playWitnessMilestone(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [330, 440]; // Warm fourth interval (E4 -> A4), very soft sine
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    } catch {
      // ignore
    }
  }

  /**
   * Plays a calm, spiritual completion harmony when finishing a dhikr or target round.
   */
  playCompletionHarmony(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Warm gentle fifth + octave (D4, A4, D5) with soft bell envelope
      const freqs = [293.66, 440, 587.33];
      freqs.forEach((freq, idx) => {
        const t = now + idx * 0.075;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } catch {
      // ignore
    }
  }
}

export const tasbeehAudio = new TasbeehAudioEngine();
