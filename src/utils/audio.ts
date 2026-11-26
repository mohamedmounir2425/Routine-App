// High-Quality Athletic Web Audio Synthesizer & Natural Speech Coach
// Inspired by Leap Fitness / Home Workout audio profile

class SoundManager {
  private ctx: AudioContext | null = null;
  private cachedVoices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.cachedVoices = window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        this.cachedVoices = window.speechSynthesis.getVoices();
      };
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // Crisp digital watch / gym countdown beeps (3, 2, 1)
  playReadyTick(count: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // High pitch digital workout beep with harmonics
      const freq = count === 1 ? 1400 : count === 2 ? 1150 : 950;
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Add a slight harmonic for crispness
      const harmonic = ctx.createOscillator();
      const hGain = ctx.createGain();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 1.5, now);

      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      hGain.gain.setValueAtTime(0.08, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      harmonic.connect(hGain);
      gain.connect(ctx.destination);
      hGain.connect(ctx.destination);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 0.15);
      harmonic.stop(now + 0.15);
    } catch {
      // Audio context might be restricted before first gesture
    }
  }

  // Countdown short tick
  playCountdownTick() {
    this.playReadyTick(3);
  }

  // Referee whistle / Start double beep (crisp athletic go)
  playGoChime() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Double bright burst (Home Workout style whistle / chime)
      [0, 0.12].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const f = i === 0 ? 1200 : 1600;
        osc.frequency.setValueAtTime(f, now + offset);
        gain.gain.setValueAtTime(0.32, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.22);
      });
    } catch {
      // silent
    }
  }

  // Boxing bell / Chime for entering rest
  playRestChime() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Resonant metallic bell chime (E5 + harmonics)
      const fundamental = 659.25;
      [1, 2.02, 3.01].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fundamental * mult, now);
        const amp = 0.25 / (idx + 1);
        gain.gain.setValueAtTime(amp, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.85);
      });
    } catch {
      // silent
    }
  }

  // +20s added click
  playPlusSecondsChime() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.08);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {}
  }

  // Workout complete celebratory fanfare
  playVictoryFanfare() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const chords = [
        { freq: 523.25, time: 0 },    // C5
        { freq: 659.25, time: 0.12 }, // E5
        { freq: 783.99, time: 0.24 }, // G5
        { freq: 1046.5, time: 0.38 }, // C6
        { freq: 1318.5, time: 0.52 }, // E6
      ];
      const now = ctx.currentTime;
      chords.forEach(({ freq, time }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + time);
        gain.gain.setValueAtTime(0.28, now + time);
        gain.gain.exponentialRampToValueAtTime(0.001, now + time + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + time);
        osc.stop(now + time + 0.45);
      });
    } catch {
      // silent
    }
  }

  // Warning beep
  playWarningBeep() {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {}
  }

  // High Quality Voice Coach (Arabic & English Natural)
  speak(text: string, lang: 'ar' | 'en' = 'ar') {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05; // energetic athletic pace
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';

      const voices = this.cachedVoices.length > 0 ? this.cachedVoices : window.speechSynthesis.getVoices();
      if (lang === 'ar') {
        const arVoice = voices.find(v => v.lang.startsWith('ar') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Salma') || v.name.includes('Naayf') || v.name.includes('Maged') || v.name.includes('Tariq')))
          || voices.find(v => v.lang.startsWith('ar'));
        if (arVoice) utterance.voice = arVoice;
      } else {
        const enVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Jenny') || v.name.includes('Guy')))
          || voices.find(v => v.lang.startsWith('en'));
        if (enVoice) utterance.voice = enVoice;
      }

      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis error
    }
  }

  // Athletic Coach Specialized Phrases
  speakReadyToGo(exerciseName?: string, lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar'
      ? (exerciseName ? `استعد! التمرين التالي: ${exerciseName}` : 'استعد للبدء!')
      : (exerciseName ? `Ready to go! Next: ${exerciseName}` : 'Ready to go!');
    this.speak(text, lang);
  }

  speakStart(lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar' ? 'ابدأ!' : 'Start!';
    this.speak(text, lang);
  }

  speakHalfTime(lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar' ? 'انتصف الوقت!' : 'Half time!';
    this.speak(text, lang);
  }

  speakTenSecondsRemaining(lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar' ? 'متبقي عشر ثوانٍ' : '10 seconds remaining';
    this.speak(text, lang);
  }

  speakTakeRest(nextExerciseName?: string, lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar'
      ? (nextExerciseName ? `استراحة! التمرين القادم: ${nextExerciseName}` : 'استراحة!')
      : (nextExerciseName ? `Take a rest! Next: ${nextExerciseName}` : 'Take a rest!');
    this.speak(text, lang);
  }

  speakVictory(lang: 'ar' | 'en' = 'ar') {
    const text = lang === 'ar' ? 'أحسنت صنعاً! انتهى التمرين بنجاح!' : 'Great job! Workout completed!';
    this.speak(text, lang);
  }
}

export const sounds = new SoundManager();
