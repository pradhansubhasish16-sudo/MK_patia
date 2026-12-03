/**
 * Procedural retro arcade UI sound effects using the Web Audio API.
 * Requires no external audio files and unlocks on first user gesture.
 */
class UISfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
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
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), start + duration);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.01);
  }

  playHover(): void {
    this.unlock();
    this.playTone(540, 760, 0.055, 'triangle', 0.055);
  }

  playConfirm(): void {
    this.unlock();
    this.playTone(150, 52, 0.16, 'sawtooth', 0.14);
    this.playTone(440, 880, 0.12, 'square', 0.06, 0.02);
  }

  playVsClash(): void {
    this.unlock();
    this.playTone(135, 55, 0.72, 'sawtooth', 0.2);
    this.playTone(220, 110, 0.65, 'triangle', 0.14, 0.02);
    this.playTone(440, 330, 0.35, 'square', 0.07, 0.04);
  }

  playBack(): void {
    this.unlock();
    this.playTone(420, 210, 0.11, 'triangle', 0.07);
  }
}

export const uiSfx = new UISfxEngine();
