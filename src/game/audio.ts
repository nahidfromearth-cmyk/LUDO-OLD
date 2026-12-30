const AUDIO_GAIN = 2.6;
const MUSIC_GAIN_BASE = 0.24;

const MELODY_NOTES = [
  523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99,
  659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33, 659.25,
];
const BASS_NOTES = [
  130.81, 130.81, 196.0, 130.81, 146.83, 146.83, 196.0, 146.83,
  164.81, 164.81, 220.0, 164.81, 196.0, 196.0, 146.83, 196.0,
];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private enabled = true;
  private musicEnabled = false;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private inLobby = true;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -12;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = AUDIO_GAIN;
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value =
          this.musicEnabled && this.inLobby ? MUSIC_GAIN_BASE : 0.0001;
        this.masterGain.connect(this.compressor);
        this.musicGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx
          .resume()
          .then(() => {
            if (this.musicEnabled && this.enabled && this.inLobby) {
              this.startMusicLoop();
            }
          })
          .catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private syncMusicGain(): void {
    if (!this.musicGain || !this.ctx) return;
    const target =
      this.enabled && this.musicEnabled && this.inLobby ? MUSIC_GAIN_BASE : 0.0001;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  private clampVol(vol: number): number {
    return Math.min(0.85, Math.max(0.0001, vol));
  }

  private playMusicStep(): void {
    if (
      !this.enabled ||
      !this.musicEnabled ||
      !this.inLobby ||
      !this.ctx ||
      !this.musicGain ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    try {
      const i = this.stepIdx % MELODY_NOTES.length;
      this.stepIdx++;
      const now = this.ctx.currentTime;

      const lead = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(MELODY_NOTES[i], now);
      lg.gain.setValueAtTime(0.0001, now);
      lg.gain.linearRampToValueAtTime(0.32, now + 0.02);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      lead.connect(lg);
      lg.connect(this.musicGain);
      lead.start(now);
      lead.stop(now + 0.27);

      const bass = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(BASS_NOTES[i], now);
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.38, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      bass.connect(bg);
      bg.connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 0.3);
    } catch {
      // Ignore transient WebAudio errors
    }
  }

  private startMusicLoop(): void {
    if (!this.inLobby || !this.enabled || !this.musicEnabled || this.musicTimer !== null) {
      return;
    }
    this.syncMusicGain();
    this.musicTimer = window.setInterval(() => this.playMusicStep(), 280);
    this.playMusicStep();
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.syncMusicGain();
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.14,
    delay = 0
  ): void {
    const c = this.ensure();
    if (!c || !this.masterGain) return;
    try {
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(this.clampVol(vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      // Ignore
    }
  }

  private slide(
    startFreq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.12,
    delay = 0
  ): void {
    const c = this.ensure();
    if (!c || !this.masterGain) return;
    try {
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
      gain.gain.setValueAtTime(this.clampVol(vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      // Ignore
    }
  }

  private noiseBurst(dur: number, filterFreq = 1600, vol = 0.16, delay = 0): void {
    const c = this.ensure();
    if (!c || !this.masterGain) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, c.currentTime + delay);
      const gain = c.createGain();
      const t = c.currentTime + delay;
      gain.gain.setValueAtTime(this.clampVol(vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + dur);
    } catch {
      // Ignore
    }
  }

  toggleSound(): boolean {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopMusicLoop();
    } else {
      this.ensure();
      if (this.musicEnabled && this.inLobby) this.startMusicLoop();
      else this.syncMusicGain();
    }
    return this.enabled;
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled && this.enabled) {
      this.ensure();
      if (this.inLobby) this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
    return this.musicEnabled;
  }

  setLobbyMusic(active: boolean): void {
    this.inLobby = active;
    if (this.inLobby) {
      if (this.musicEnabled && this.enabled) {
        this.ensure();
        this.startMusicLoop();
      }
    } else {
      this.stopMusicLoop();
    }
  }

  unlockMusic(): void {
    if (this.enabled && this.musicEnabled && this.inLobby) {
      this.ensure();
      this.startMusicLoop();
    }
  }

  pause(): void {
    this.stopMusicLoop();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (!this.enabled) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.musicEnabled && this.enabled && this.inLobby) {
            this.startMusicLoop();
          }
        })
        .catch(() => {});
    } else if (this.musicEnabled && this.inLobby) {
      this.startMusicLoop();
    }
  }

  cleanup(): void {
    this.pause();
  }

  dice(): void {
    this.tone(260, 0.06, 'triangle', 0.12);
    this.tone(340, 0.06, 'triangle', 0.09, 0.05);
  }

  hop(): void {
    this.tone(520, 0.06, 'sine', 0.1);
  }

  exit(): void {
    this.tone(440, 0.09, 'triangle', 0.13);
    this.tone(660, 0.13, 'triangle', 0.13, 0.08);
  }

  capture(): void {
    this.tone(220, 0.11, 'sawtooth', 0.14);
    this.tone(150, 0.18, 'square', 0.11, 0.08);
  }

  captureGlide(): void {
    this.slide(640, 190, 0.38, 'sine', 0.1);
    this.noiseBurst(0.22, 900, 0.05, 0.04);
  }

  capturePlop(): void {
    this.slide(420, 140, 0.2, 'triangle', 0.12);
  }

  home(): void {
    this.tone(587, 0.1, 'triangle', 0.14);
    this.tone(880, 0.18, 'sine', 0.16, 0.09);
  }

  foul(): void {
    this.tone(180, 0.2, 'sawtooth', 0.13);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.22, 'triangle', 0.16, i * 0.11)
    );
  }

  fireworkLaunch(delay = 0): void {
    this.slide(280, 1100, 0.25, 'sine', 0.08, delay);
  }

  fireworkBurst(delay = 0): void {
    this.tone(120, 0.2, 'sine', 0.16, delay);
    this.noiseBurst(0.28, 3200, 0.1, delay + 0.04);
  }
}

export const AudioFX = new AudioEngine();
