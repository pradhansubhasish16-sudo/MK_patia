import type { SpellKind } from '../data/fighters';

export const ROAST_KEYS_BY_FIGHTER_ID: Record<string, string> = {
  sidhant: 'hondu',
  arijit: 'pig',
  aswini: 'chatta',
  padhy: 'padhy',
  pullock: 'pullock',
};

export type Mp3BgmKey = 'menu' | 'fight' | 'boss' | 'victory';

interface Mp3BgmSpec {
  filename: string;
  defaultVolume: number;
}

const MP3_BGM_SPECS: Record<Mp3BgmKey, Mp3BgmSpec> = {
  menu: { filename: 'menu_theme.mp3', defaultVolume: 0.5 },
  fight: { filename: 'fight_theme.mp3', defaultVolume: 0.35 },
  boss: { filename: 'boss_theme.mp3', defaultVolume: 0.4 },
  victory: { filename: 'victory_theme.mp3', defaultVolume: 0.42 },
};

export function getRoastKey(fighterId: string): string {
  return ROAST_KEYS_BY_FIGHTER_ID[fighterId] ?? fighterId;
}

export function resolveRoastPairKey(
  winnerId: string,
  loserId: string,
): string | null {
  if (winnerId === loserId) {
    return null;
  }

  const winnerKey = getRoastKey(winnerId);
  const loserKey = getRoastKey(loserId);
  return `${winnerKey}_vs_${loserKey}`;
}

export class SoundFX {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private roastAudio: HTMLAudioElement | null = null;
  private roastToken = 0;
  private onRoastDuckChange: ((ducked: boolean) => void) | null = null;

  private readonly bgmCache = new Map<Mp3BgmKey, HTMLAudioElement>();
  private readonly unavailableBgm = new Set<Mp3BgmKey>();
  private readonly unavailableRoasts = new Set<string>();
  private activeBgmKey: Mp3BgmKey | null = null;
  private desiredBgmKey: Mp3BgmKey | null = null;
  private desiredBgmFallback: (() => void) | null = null;
  private bgmNeedsGesture = false;
  private bgmDucked = false;
  private bgmFadeRaf = 0;
  private bgmTransitionToken = 0;

  setRoastDuckHandler(handler: (ducked: boolean) => void): void {
    this.onRoastDuckChange = handler;
  }

  isRoastPlaying(): boolean {
    return this.roastAudio !== null && !this.roastAudio.paused && !this.roastAudio.ended;
  }

  isBgmPlaying(key?: Mp3BgmKey): boolean {
    const targetKey = key ?? this.activeBgmKey;
    if (!targetKey) return false;
    const audio = this.bgmCache.get(targetKey);
    return audio !== undefined && !audio.paused && !audio.ended;
  }

  getActiveBgmKey(): Mp3BgmKey | null {
    return this.activeBgmKey;
  }

  private getBgmTargetVolume(key: Mp3BgmKey): number {
    if (this.muted) return 0;
    const base = MP3_BGM_SPECS[key].defaultVolume;
    return this.bgmDucked && key === 'victory' ? base * 0.22 : base;
  }

  private cancelBgmFade(): void {
    if (this.bgmFadeRaf) {
      cancelAnimationFrame(this.bgmFadeRaf);
      this.bgmFadeRaf = 0;
    }
  }

  private fadeAudioVolume(
    audio: HTMLAudioElement,
    targetVol: number,
    durationMs: number,
    onComplete?: () => void,
  ): void {
    this.cancelBgmFade();
    const token = ++this.bgmTransitionToken;
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    const startVol = audio.volume;

    if (durationMs <= 0 || Math.abs(startVol - clampedTarget) < 0.005) {
      audio.volume = clampedTarget;
      onComplete?.();
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      if (token !== this.bgmTransitionToken) return;
      const t = Math.min(1, (now - startTime) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * t));
      if (t < 1) {
        this.bgmFadeRaf = requestAnimationFrame(tick);
      } else {
        this.bgmFadeRaf = 0;
        onComplete?.();
      }
    };
    this.bgmFadeRaf = requestAnimationFrame(tick);
  }

  stopBgmImmediate(resetTime = false): void {
    this.desiredBgmKey = null;
    this.desiredBgmFallback = null;
    this.bgmNeedsGesture = false;
    this.pauseBgmImmediate(resetTime);
  }

  private pauseBgmImmediate(resetTime = false): void {
    this.cancelBgmFade();
    this.bgmTransitionToken++;
    if (this.activeBgmKey) {
      const prev = this.bgmCache.get(this.activeBgmKey);
      if (prev) {
        try {
          prev.pause();
          if (resetTime) {
            prev.currentTime = 0;
          }
          prev.volume = 0;
        } catch {
          // Ignore pause errors on unready audio elements
        }
      }
      this.activeBgmKey = null;
    }
  }

  private handleBgmLoadError(key: Mp3BgmKey): void {
    this.unavailableBgm.add(key);
    this.bgmCache.delete(key);
    if (this.desiredBgmKey === key) {
      this.activeBgmKey = null;
      this.bgmNeedsGesture = false;
      this.desiredBgmFallback?.();
    }
  }

  private tryStartBgmPlayback(
    audio: HTMLAudioElement,
    key: Mp3BgmKey,
    fadeInMs: number,
  ): void {
    if (this.muted) {
      audio.muted = true;
      audio.volume = 0;
      this.bgmNeedsGesture = false;
      return;
    }

    audio.muted = false;
    const token = this.bgmTransitionToken;
    const targetVol = this.getBgmTargetVolume(key);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (token !== this.bgmTransitionToken || this.desiredBgmKey !== key || this.muted) {
              return;
            }
            this.bgmNeedsGesture = false;
            this.fadeAudioVolume(audio, targetVol, fadeInMs);
          })
          .catch(() => {
            if (token !== this.bgmTransitionToken || this.desiredBgmKey !== key) {
              return;
            }
            if (audio.error) {
              this.handleBgmLoadError(key);
            } else {
              // Browser autoplay policy blocked playback until first user gesture
              this.bgmNeedsGesture = true;
            }
          });
      } else {
        this.bgmNeedsGesture = false;
        this.fadeAudioVolume(audio, targetVol, fadeInMs);
      }
    } catch {
      this.bgmNeedsGesture = true;
    }
  }

  /**
   * Plays an MP3 BGM track from `${BASE_URL}assets/audio/bgm/` with seamless
   * continuity if already active, or invokes `onFallback` silently if unavailable.
   */
  playBgm(key: Mp3BgmKey, onFallback?: () => void, fadeInMs = 350): void {
    this.desiredBgmKey = key;
    this.desiredBgmFallback = onFallback ?? null;

    if (typeof Audio === 'undefined') {
      onFallback?.();
      return;
    }

    if (this.unavailableBgm.has(key)) {
      this.fadeOutBgm(250, false);
      onFallback?.();
      return;
    }

    // Keep current track playing seamlessly without resetting position if already active
    if (this.activeBgmKey === key) {
      const existing = this.bgmCache.get(key);
      if (existing) {
        existing.muted = this.muted;
        if (!this.muted) {
          if (existing.paused) {
            this.bgmTransitionToken++;
            this.tryStartBgmPlayback(existing, key, fadeInMs);
          } else {
            this.fadeAudioVolume(existing, this.getBgmTargetVolume(key), fadeInMs);
          }
        }
        return;
      }
    }

    this.pauseBgmImmediate();

    let audio = this.bgmCache.get(key);
    if (!audio) {
      const url = `${import.meta.env.BASE_URL}assets/audio/bgm/${MP3_BGM_SPECS[key].filename}`;
      audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      audio.addEventListener('error', () => {
        this.handleBgmLoadError(key);
      });
      this.bgmCache.set(key, audio);
    }

    this.activeBgmKey = key;
    audio.volume = 0;
    this.tryStartBgmPlayback(audio, key, fadeInMs);
  }

  fadeOutBgm(durationMs = 350, clearDesired = true): void {
    if (clearDesired) {
      this.desiredBgmKey = null;
      this.desiredBgmFallback = null;
      this.bgmNeedsGesture = false;
    }

    const key = this.activeBgmKey;
    if (!key) {
      this.cancelBgmFade();
      return;
    }

    const audio = this.bgmCache.get(key);
    if (!audio || audio.paused) {
      this.cancelBgmFade();
      this.activeBgmKey = null;
      return;
    }

    const baseVol = Math.max(0.01, MP3_BGM_SPECS[key].defaultVolume);
    const remainingMs = Math.max(40, Math.round(durationMs * Math.min(1, audio.volume / baseVol)));

    this.fadeAudioVolume(audio, 0, remainingMs, () => {
      try {
        audio.pause();
        if (this.desiredBgmKey !== key) {
          audio.currentTime = 0;
        }
      } catch {
        // Ignore pause errors
      }
      if (this.activeBgmKey === key) {
        this.activeBgmKey = null;
      }
    });
  }

  setBgmDucked(ducked: boolean): void {
    this.bgmDucked = ducked;
    if (this.activeBgmKey && !this.muted) {
      const audio = this.bgmCache.get(this.activeBgmKey);
      if (audio && !audio.paused) {
        this.fadeAudioVolume(audio, this.getBgmTargetVolume(this.activeBgmKey), 180);
      }
    }
  }

  disposeBgm(): void {
    this.desiredBgmKey = null;
    this.desiredBgmFallback = null;
    this.bgmNeedsGesture = false;
    this.cancelBgmFade();
    this.bgmTransitionToken++;
    for (const audio of this.bgmCache.values()) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
    }
    this.bgmCache.clear();
    this.activeBgmKey = null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.roastAudio) {
      this.roastAudio.muted = muted;
      this.onRoastDuckChange?.(!muted && this.isRoastPlaying());
    }

    if (this.activeBgmKey) {
      const audio = this.bgmCache.get(this.activeBgmKey);
      if (audio) {
        audio.muted = muted;
        if (muted) {
          this.cancelBgmFade();
          this.bgmTransitionToken++;
          audio.volume = 0;
        } else if (this.desiredBgmKey === this.activeBgmKey) {
          if (audio.paused) {
            this.bgmTransitionToken++;
            this.tryStartBgmPlayback(audio, this.activeBgmKey, 200);
          } else {
            this.fadeAudioVolume(audio, this.getBgmTargetVolume(this.activeBgmKey), 200);
          }
        }
      }
    }
  }

  playRoast(roastPairKey: string): void {
    this.stopRoast();

    if (this.muted || typeof Audio === 'undefined') {
      this.onRoastDuckChange?.(false);
      return;
    }

    if (this.unavailableRoasts.has(roastPairKey)) {
      this.onRoastDuckChange?.(false);
      this.playVictoryStinger();
      return;
    }

    const token = ++this.roastToken;
    const url = `${import.meta.env.BASE_URL}assets/audio/roasts/${roastPairKey}.wav`;

    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = 1;
      audio.muted = this.muted;
      this.roastAudio = audio;

      const finish = (failed = false) => {
        if (this.roastToken !== token) return;
        if (failed) {
          this.unavailableRoasts.add(roastPairKey);
        }
        if (this.roastAudio === audio) {
          this.roastAudio = null;
        }
        this.onRoastDuckChange?.(false);
        if (failed) {
          this.playVictoryStinger();
        }
      };

      audio.addEventListener('ended', () => finish(false), { once: true });
      audio.addEventListener('error', () => finish(true), { once: true });

      this.onRoastDuckChange?.(true);
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          finish(Boolean(audio.error));
        });
      }
    } catch {
      this.unavailableRoasts.add(roastPairKey);
      this.roastAudio = null;
      this.onRoastDuckChange?.(false);
      this.playVictoryStinger();
    }
  }

  stopRoast(): void {
    this.roastToken++;
    if (this.roastAudio) {
      try {
        this.roastAudio.pause();
        this.roastAudio.currentTime = 0;
      } catch {
        // Ignore cleanup errors on uninitialized audio elements
      }
      this.roastAudio = null;
    }
    this.onRoastDuckChange?.(false);
  }

  unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.desiredBgmKey && !this.muted) {
      const audio = this.bgmCache.get(this.desiredBgmKey);
      if (audio && (audio.paused || this.bgmNeedsGesture)) {
        this.bgmTransitionToken++;
        this.tryStartBgmPlayback(audio, this.desiredBgmKey, 350);
      }
    }
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private playNoise(
    duration: number,
    filterHz: number,
    filterType: BiquadFilterType,
    gainPeak: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    const start = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, start);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(start);
    src.stop(start + duration);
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
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSwing(heavy: boolean): void {
    this.playNoise(heavy ? 0.14 : 0.08, heavy ? 950 : 1450, 'bandpass', heavy ? 0.12 : 0.08);
    this.playTone(heavy ? 185 : 280, heavy ? 68 : 115, heavy ? 0.14 : 0.08, 'sine', heavy ? 0.08 : 0.05);
  }

  playHit(heavy: boolean): void {
    if (heavy) {
      // Heavy / Special / Uppercut: deep sub-bass punch drop (120Hz -> 45Hz) + crunchy noise crack
      this.playTone(120, 45, 0.24, 'sine', 0.42);
      this.playTone(185, 52, 0.15, 'triangle', 0.24);
      this.playNoise(0.09, 1750, 'bandpass', 0.32);
      this.playNoise(0.045, 3400, 'highpass', 0.18);
    } else {
      // Light hit: crisp mid-high slap transient + tight 160Hz thump
      this.playNoise(0.055, 2600, 'bandpass', 0.26);
      this.playTone(160, 56, 0.11, 'sine', 0.28);
      this.playTone(310, 115, 0.045, 'triangle', 0.14);
    }
  }

  playBlock(): void {
    // Tight, dry percussive wood/leather thud
    this.playTone(215, 82, 0.075, 'triangle', 0.25);
    this.playTone(115, 54, 0.09, 'sine', 0.24);
    this.playNoise(0.045, 950, 'bandpass', 0.18);
  }

  playArmorClank(): void {
    this.playTone(440, 180, 0.16, 'triangle', 0.15);
  }

  playSpecialDash(): void {
    this.playTone(140, 420, 0.25, 'sawtooth', 0.12);
  }

  playSpellCast(kind: SpellKind): void {
    if (kind === 'court_paper') {
      this.playNoise(0.06, 3600, 'highpass', 0.16);
      this.playTone(680, 260, 0.16, 'triangle', 0.1);
    } else if (kind === 'sonic_scream') {
      this.playTone(280, 620, 0.36, 'sawtooth', 0.16);
      this.playTone(560, 880, 0.34, 'square', 0.08);
      this.playNoise(0.28, 1600, 'bandpass', 0.15);
    } else if (kind === 'piglets') {
      this.playTone(420, 640, 0.09, 'sawtooth', 0.1, 0);
      this.playTone(480, 720, 0.09, 'sawtooth', 0.1, 0.09);
      this.playTone(440, 680, 0.1, 'sawtooth', 0.1, 0.18);
    } else if (kind === 'belly_unleash') {
      this.playTone(130, 340, 0.24, 'sine', 0.22);
      this.playTone(220, 95, 0.28, 'triangle', 0.15, 0.08);
    } else {
      this.playTone(520, 260, 0.3, 'sine', 0.14);
      this.playTone(390, 780, 0.3, 'triangle', 0.1, 0.05);
    }
  }

  playFinishHimGong(): void {
    // Resonant low arcade KO / Finish Him boom with brief impact tail
    this.playTone(95, 28, 0.82, 'sine', 0.42);
    this.playTone(142, 44, 0.55, 'triangle', 0.22);
    this.playTone(58, 32, 0.88, 'sine', 0.24, 0.04);
    this.playNoise(0.28, 440, 'bandpass', 0.22);
  }

  playKO(): void {
    this.playFinishHimGong();
  }

  playVictoryStinger(): void {
    // Crisp arcade victory chord fallback when a roast .wav clip is missing
    this.playTone(220, 220, 0.24, 'triangle', 0.14, 0);
    this.playTone(277.18, 277.18, 0.24, 'triangle', 0.12, 0.06);
    this.playTone(329.63, 329.63, 0.34, 'triangle', 0.15, 0.12);
    this.playTone(440, 438, 0.42, 'sine', 0.18, 0.18);
  }

  playRoastalityImpact(): void {
    this.playTone(105, 28, 0.72, 'sine', 0.42);
    this.playTone(170, 42, 0.45, 'triangle', 0.24);
    this.playNoise(0.22, 680, 'bandpass', 0.26);
  }
}
