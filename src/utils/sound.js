/**
 * Ingebouwde feestelijke geluidseffecten via de Web Audio API.
 * Werkt zonder externe audiobestanden, direct op GitHub Pages en Safari/Chrome.
 */

class ChristmasSoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  isMuted() {
    return this.muted;
  }

  playTone(freq, { start = 0, duration = 0.25, type = 'triangle', gain = 0.14 } = {}) {
    if (this.muted) return;
    const ctx = this.init();
    if (!ctx) return;

    const now = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  playJoin() {
    this.playTone(523.25, { start: 0, duration: 0.16, type: 'sine', gain: 0.11 });
    this.playTone(659.25, { start: 0.08, duration: 0.18, type: 'sine', gain: 0.12 });
    this.playTone(783.99, { start: 0.16, duration: 0.28, type: 'triangle', gain: 0.12 });
  }

  playCountdownBeat(isGo = false) {
    if (isGo) {
      this.playTone(783.99, { start: 0, duration: 0.22, type: 'triangle', gain: 0.14 });
      this.playTone(1046.5, { start: 0.06, duration: 0.3, type: 'sine', gain: 0.13 });
    } else {
      this.playTone(440, { start: 0, duration: 0.12, type: 'triangle', gain: 0.11 });
    }
  }

  playQuestionStart() {
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, { start: idx * 0.07, duration: 0.28, type: 'triangle', gain: 0.12 });
    });
  }

  playTick(urgent = false) {
    this.playTone(urgent ? 880 : 620, {
      start: 0,
      duration: urgent ? 0.07 : 0.045,
      type: 'sine',
      gain: urgent ? 0.09 : 0.05,
    });
  }

  playAnswerLock() {
    this.playTone(587.33, { start: 0, duration: 0.08, type: 'sine', gain: 0.07 });
    this.playTone(880, { start: 0.05, duration: 0.12, type: 'sine', gain: 0.07 });
  }

  playReveal() {
    this.playTone(523.25, { start: 0, duration: 0.55, type: 'triangle', gain: 0.13 });
    this.playTone(659.25, { start: 0.06, duration: 0.55, type: 'triangle', gain: 0.12 });
    this.playTone(783.99, { start: 0.12, duration: 0.65, type: 'sine', gain: 0.13 });
    this.playTone(1046.5, { start: 0.18, duration: 0.75, type: 'sine', gain: 0.1 });
  }

  playStar() {
    const sparkle = [659.25, 783.99, 987.77, 1318.5, 1567.98];
    sparkle.forEach((n, i) => {
      this.playTone(n, { start: i * 0.05, duration: 0.25, type: 'sine', gain: 0.09 });
    });
  }

  playShieldReflect() {
    this.playTone(587.33, { start: 0, duration: 0.14, type: 'sine', gain: 0.12 });
    this.playTone(880, { start: 0.08, duration: 0.18, type: 'triangle', gain: 0.13 });
    this.playTone(1174.66, { start: 0.16, duration: 0.35, type: 'sine', gain: 0.12 });
  }

  playMysteryOpen() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, idx) => {
      this.playTone(n, { start: idx * 0.06, duration: 0.32, type: 'triangle', gain: 0.12 });
    });
  }

  playBlackout() {
    this.playTone(310, { start: 0, duration: 0.18, type: 'sawtooth', gain: 0.07 });
    this.playTone(185, { start: 0.12, duration: 0.32, type: 'sine', gain: 0.11 });
  }

  playSnowball() {
    if (this.muted) return;
    const ctx = this.init();
    if (!ctx) return;

    const duration = 0.35;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + duration);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.playTone(150, { start: 0.12, duration: 0.14, type: 'sine', gain: 0.13 });
  }

  playEmojiPop() {
    this.playTone(740, { start: 0, duration: 0.07, type: 'sine', gain: 0.045 });
  }

  playPodium() {
    const melody = [
      { f: 659.25, t: 0.0, d: 0.16 },
      { f: 659.25, t: 0.18, d: 0.16 },
      { f: 659.25, t: 0.36, d: 0.32 },
      { f: 659.25, t: 0.72, d: 0.16 },
      { f: 659.25, t: 0.9, d: 0.16 },
      { f: 659.25, t: 1.08, d: 0.32 },
      { f: 659.25, t: 1.44, d: 0.16 },
      { f: 783.99, t: 1.62, d: 0.16 },
      { f: 523.25, t: 1.8, d: 0.24 },
      { f: 587.33, t: 2.04, d: 0.16 },
      { f: 659.25, t: 2.22, d: 0.75 },
    ];
    melody.forEach((m) => {
      this.playTone(m.f, { start: m.t, duration: m.d, type: 'triangle', gain: 0.13 });
    });
    this.playTone(523.25, { start: 2.22, duration: 0.85, type: 'sine', gain: 0.1 });
    this.playTone(783.99, { start: 2.22, duration: 0.85, type: 'sine', gain: 0.1 });
    this.playTone(1046.5, { start: 2.22, duration: 0.9, type: 'sine', gain: 0.09 });
  }
}

export const soundEngine = new ChristmasSoundEngine();
