// Emberfall Vale — every sound is synthesized with WebAudio at play time.
// No audio files are shipped, nothing is fetched, and the whole soundscape
// (pickups, chops, growls, fire crackle, wind, win and lose stingers) is a
// handful of oscillators and filtered noise.
export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.fireTimer = null;
    this.windNodes = null;
  }

  /** Create the audio context on the first user gesture; browsers block it before then. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  now() {
    return this.context ? this.context.currentTime : 0;
  }

  /** A short oscillator blip that slides from one frequency to another. */
  tone({ from = 440, to = null, duration = 0.12, type = 'sine', volume = 0.25, delay = 0 }) {
    if (!this.context || this.muted) return;
    const t0 = this.now() + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /** A burst of filtered noise — the base of chops, thuds, crackles and rain. */
  noise({ duration = 0.15, volume = 0.3, filterFrom = 1200, filterTo = null, type = 'bandpass', delay = 0 }) {
    if (!this.context || this.muted) return;
    const t0 = this.now() + delay;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFrom, t0);
    if (filterTo !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(20, filterTo), t0 + duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  }

  chop() {
    this.noise({ duration: 0.09, volume: 0.4, filterFrom: 900, filterTo: 300 });
    this.tone({ from: 160, to: 70, duration: 0.1, type: 'triangle', volume: 0.25 });
  }

  pickup() {
    this.tone({ from: 660, to: 990, duration: 0.1, type: 'sine', volume: 0.22 });
    this.tone({ from: 990, to: 1320, duration: 0.09, type: 'sine', volume: 0.15, delay: 0.07 });
  }

  eat() {
    this.noise({ duration: 0.12, volume: 0.25, filterFrom: 500, filterTo: 200 });
    this.tone({ from: 300, to: 520, duration: 0.14, type: 'sine', volume: 0.18, delay: 0.05 });
  }

  build() {
    this.noise({ duration: 0.16, volume: 0.35, filterFrom: 700, filterTo: 250 });
    this.tone({ from: 220, to: 330, duration: 0.16, type: 'triangle', volume: 0.22, delay: 0.05 });
  }

  hurt() {
    this.tone({ from: 220, to: 90, duration: 0.22, type: 'sawtooth', volume: 0.28 });
    this.noise({ duration: 0.12, volume: 0.2, filterFrom: 400, filterTo: 150 });
  }

  growl() {
    this.tone({ from: 95, to: 65, duration: 0.7, type: 'sawtooth', volume: 0.16 });
    this.tone({ from: 140, to: 100, duration: 0.5, type: 'square', volume: 0.05, delay: 0.08 });
  }

  dawn() {
    [523, 659, 784].forEach((freq, i) => {
      this.tone({ from: freq, duration: 0.35, type: 'sine', volume: 0.16, delay: i * 0.12 });
    });
  }

  nightfall() {
    this.tone({ from: 392, to: 196, duration: 0.6, type: 'sine', volume: 0.14 });
    this.tone({ from: 311, to: 155, duration: 0.6, type: 'sine', volume: 0.1, delay: 0.15 });
  }

  win() {
    [523, 659, 784, 1047, 1319].forEach((freq, i) => {
      this.tone({ from: freq, duration: 0.4, type: 'triangle', volume: 0.2, delay: i * 0.14 });
    });
  }

  lose() {
    [392, 330, 262, 196].forEach((freq, i) => {
      this.tone({ from: freq, duration: 0.5, type: 'sine', volume: 0.18, delay: i * 0.2 });
    });
  }

  thunder() {
    this.noise({ duration: 1.4, volume: 0.22, filterFrom: 220, filterTo: 60, type: 'lowpass' });
  }

  /** A looping fire crackle while a campfire burns nearby; call stopFire() to end it. */
  startFire() {
    if (!this.context || this.fireTimer !== null) return;
    const crackle = () => {
      if (this.muted || !this.context) return;
      if (Math.random() < 0.7) this.noise({ duration: 0.05, volume: 0.08 + Math.random() * 0.1, filterFrom: 1800, filterTo: 900 });
    };
    this.fireTimer = window.setInterval(crackle, 140);
  }

  stopFire() {
    if (this.fireTimer !== null) {
      window.clearInterval(this.fireTimer);
      this.fireTimer = null;
    }
  }

  /** A soft looping wind bed that follows the storm; call stopWind() to end it. */
  startWind() {
    if (!this.context || this.windNodes) return;
    const length = this.context.sampleRate * 2;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.context.createGain();
    gain.gain.value = 0.05;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    this.windNodes = { source, gain };
  }

  stopWind() {
    if (!this.windNodes) return;
    try {
      this.windNodes.source.stop();
    } catch {
      // Already stopped.
    }
    this.windNodes = null;
  }
}
