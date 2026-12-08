// Synthesized Web Audio API Sound Effects & Original Malay-Pentatonic Instrumental Arena Soundtrack

class ArenaAudioEngine {
  private ctx: AudioContext | null = null;
  private musicEnabled = false;
  private sfxEnabled = true;
  private musicTimer: number | null = null;
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) {
      this.startEpicMalayLoop();
    } else {
      this.stopMusic();
    }
    return this.musicEnabled;
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private startEpicMalayLoop(): void {
    this.stopMusic();
    this.ensureContext();

    // Traditional Malay Gamelan / Pelog-inspired epic pentatonic scale (D, E, F, A, Bb, D5)
    const melody = [293.66, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66, 293.66, 440.0, 587.33, 523.25, 466.16, 440.0, 349.23, 329.63];
    const bassGong = [146.83, 0, 146.83, 0, 116.54, 0, 110.0, 0, 146.83, 0, 174.61, 0, 164.81, 0, 146.83, 0];

    const playStep = () => {
      if (!this.musicEnabled) return;
      const idx = this.step % melody.length;
      // Bonang/gamelan shimmer note
      this.playTone(melody[idx], 0.45, 'triangle', 0.045);
      this.playTone(melody[idx] * 2, 0.25, 'sine', 0.015);
      // Deep gong / gendang pulse
      if (bassGong[idx] > 0) {
        this.playTone(bassGong[idx], 0.7, 'sine', 0.06);
      }
      this.step += 1;
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, 420);
  }

  public playClick(): void {
    if (!this.sfxEnabled) return;
    this.playTone(620, 0.07, 'sine', 0.06);
  }

  public playJoin(): void {
    if (!this.sfxEnabled) return;
    this.playTone(440, 0.12, 'triangle', 0.08, 0);
    this.playTone(587.33, 0.18, 'triangle', 0.08, 0.08);
  }

  public playCountdownTick(): void {
    if (!this.sfxEnabled) return;
    this.playTone(523.25, 0.14, 'square', 0.05);
  }

  public playBattleStart(): void {
    if (!this.sfxEnabled) return;
    this.playTone(293.66, 0.2, 'sawtooth', 0.06, 0);
    this.playTone(440.0, 0.2, 'sawtooth', 0.06, 0.1);
    this.playTone(587.33, 0.45, 'triangle', 0.1, 0.2);
  }

  public playCorrect(): void {
    if (!this.sfxEnabled) return;
    this.playTone(523.25, 0.14, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.09, 0.09);
    this.playTone(783.99, 0.3, 'triangle', 0.1, 0.18);
  }

  public playWrong(): void {
    if (!this.sfxEnabled) return;
    this.playTone(220, 0.2, 'sawtooth', 0.06, 0);
    this.playTone(174.61, 0.3, 'sawtooth', 0.06, 0.15);
  }

  public playPowerUp(): void {
    if (!this.sfxEnabled) return;
    [392, 523.25, 659.25, 783.99].forEach((freq, i) => {
      this.playTone(freq, 0.16, 'sine', 0.07, i * 0.06);
    });
  }

  public playVictory(): void {
    if (!this.sfxEnabled) return;
    const fanfare = [
      { f: 440, d: 0.18, t: 0 },
      { f: 554.37, d: 0.18, t: 0.15 },
      { f: 659.25, d: 0.18, t: 0.3 },
      { f: 880, d: 0.65, t: 0.45 },
    ];
    fanfare.forEach((n) => this.playTone(n.f, n.d, 'triangle', 0.11, n.t));
  }
}

export const arenaAudio = new ArenaAudioEngine();
