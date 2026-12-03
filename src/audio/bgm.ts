/**
 * Procedural Web Audio arcade background music sequencer.
 * Supports low-volume driving combat groove ('fight') with KO ducking,
 * and a funky 120-BPM Roastality celebration beat ('victory').
 */
export type BgmTrack = 'none' | 'fight' | 'victory';

const VICTORY_BASS_NOTES = [
  110.0, 0, 110.0, 130.81, 146.83, 0, 164.81, 146.83,
  110.0, 130.81, 0, 146.83, 196.0, 0, 164.81, 130.81,
];

const VICTORY_LEAD_NOTES = [
  440.0, 0, 523.25, 0, 587.33, 659.25, 0, 523.25,
  0, 587.33, 659.25, 0, 783.99, 0, 659.25, 523.25,
];

class ArcadeBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private track: BgmTrack = 'none';
  private muted = false;
  private ducked = false;
  private stepIndex = 0;
  private timerId: number | null = null;

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.targetGain();
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx.state === 'running';
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private targetGain(): number {
    if (this.muted) return 0;
    if (this.track === 'victory') return this.ducked ? 0.28 * 0.22 : 0.28;
    return this.ducked ? 0.08 : 0.22;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.targetGain(), now, 0.06);
  }

  unlock(): void {
    this.ensureContext();
    this.syncMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    this.syncMasterGain();
  }

  setTrack(nextTrack: BgmTrack): void {
    // Keep fight arena silent of procedural BGM so combat SFX & Odia roasts stay loud and crisp
    const resolvedTrack: BgmTrack = nextTrack === 'fight' ? 'none' : nextTrack;
    if (this.track === resolvedTrack && (this.timerId !== null || resolvedTrack === 'none')) {
      this.syncMasterGain();
      return;
    }

    this.track = resolvedTrack;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    if (resolvedTrack === 'none') {
      this.syncMasterGain();
      return;
    }

    this.stepIndex = 0;
    this.ensureContext();
    this.syncMasterGain();

    // 120 BPM 16th note (125ms victory funk step)
    this.timerId = window.setInterval(() => this.tickStep(), 125);
  }

  private tickStep(): void {
    if (this.muted || this.track === 'none') return;
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return;

    const step = this.stepIndex % 16;
    this.stepIndex++;
    const now = this.ctx.currentTime;

    if (this.track === 'victory') {
      const bassHz = VICTORY_BASS_NOTES[step];
      if (bassHz > 0) {
        this.playFilteredSynth(bassHz, 0.11, 'sawtooth', 0.24, 680, now);
      }
      const leadHz = VICTORY_LEAD_NOTES[step];
      if (leadHz > 0) {
        this.playTone(leadHz, leadHz * 1.005, 0.1, 'square', 0.085, now);
      }
      if (step % 4 === 0) {
        this.playKick(0.26, now);
      }
      if (step === 4 || step === 12) {
        this.playSnare(0.14, now);
      }
      if (step % 2 === 1) {
        this.playHat(0.065, now);
      }
    }
  }

  private playFilteredSynth(
    freq: number,
    duration: number,
    type: OscillatorType,
    peak: number,
    cutoffHz: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(160, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peak: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playKick(peak: number, startTime: number): void {
    this.playTone(125, 36, 0.11, 'sine', peak, startTime);
  }

  private playSnare(peak: number, startTime: number): void {
    this.playTone(195, 110, 0.07, 'triangle', peak * 0.65, startTime);
    this.playNoise(0.09, 1400, 'bandpass', peak, startTime);
  }

  private playHat(peak: number, startTime: number): void {
    this.playNoise(0.04, 6500, 'highpass', peak, startTime);
  }

  private playNoise(
    duration: number,
    filterHz: number,
    filterType: BiquadFilterType,
    peak: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration);
  }
}

export const arcadeBgm = new ArcadeBgmEngine();
