import type { StageId } from '../art/stageRenderer';

export type AnnouncerCueId =
  | 'round'
  | 'fight'
  | 'ko'
  | 'victory'
  | 'super'
  | 'assist';

export type ProjectileSoundKind =
  | 'beam'
  | 'fire'
  | 'construct'
  | 'electric'
  | 'blade';

interface StageMusicTheme {
  bpm: number;
  bassNotesHz: number[];
  leadNotesHz: number[];
  wave: OscillatorType;
}

const STAGE_THEMES: Record<StageId, StageMusicTheme> = {
  'battleworld-citadel': {
    // Menacing Latverian D-Phrygian industrial synth-rock
    bpm: 136,
    bassNotesHz: [73.42, 73.42, 77.78, 73.42, 87.31, 82.41, 77.78, 65.41],
    leadNotesHz: [293.66, 311.13, 349.23, 440.0, 392.0, 349.23, 311.13, 293.66],
    wave: 'sawtooth',
  },
  'metropolis-rooftop': {
    // Heroic Golden-Hour F-Lydian comic brass-synth
    bpm: 140,
    bassNotesHz: [87.31, 87.31, 110.0, 130.81, 116.54, 110.0, 98.0, 130.81],
    leadNotesHz: [349.23, 440.0, 523.25, 493.88, 440.0, 523.25, 587.33, 523.25],
    wave: 'triangle',
  },
  'xmansion-rift': {
    // Urgent 90s X-Men E-Minor arcade action riff
    bpm: 144,
    bassNotesHz: [82.41, 82.41, 98.0, 110.0, 123.47, 110.0, 98.0, 92.5],
    leadNotesHz: [329.63, 392.0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0],
    wave: 'sawtooth',
  },
  'emerald-citadel-oa': {
    // Cosmic G-Dorian hard-light arpeggio drive
    bpm: 138,
    bassNotesHz: [98.0, 98.0, 116.54, 130.81, 146.83, 130.81, 116.54, 110.0],
    leadNotesHz: [392.0, 466.16, 587.33, 659.25, 587.33, 523.25, 466.16, 392.0],
    wave: 'square',
  },
};

export class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public sfxEnabled = true;
  public bgmEnabled = false;
  public volume = 0.52;

  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private activeStage: StageId = 'battleworld-citadel';
  private synthesizedEventCount = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx, 0.5);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore autoplay gesture restrictions until user interacts
      });
    }
    return this.ctx;
  }

  private createWhiteNoiseBuffer(
    ctx: AudioContext,
    durationSec: number,
  ): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public getSynthesizedEventCount(): number {
    return this.synthesizedEventCount;
  }

  public setVolume(nextVol: number): void {
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (enabled) {
      this.playUiTick();
    }
  }

  public setBgmEnabled(enabled: boolean, stageId?: StageId): void {
    if (stageId) {
      this.activeStage = stageId;
    }
    this.bgmEnabled = enabled;
    if (enabled) {
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
    }
  }

  public setStageTheme(stageId: StageId): void {
    this.activeStage = stageId;
  }

  private playNoiseBurst(
    durationSec: number,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    gainPeak: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, now);
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + durationSec + 0.01);
    this.synthesizedEventCount += 1;
  }

  private playToneSweep(
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    gainPeak: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startHz), t0);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endHz),
      t0 + durationSec,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t0);
    osc.stop(t0 + durationSec + 0.015);
    this.synthesizedEventCount += 1;
  }

  public playUiTick(): void {
    if (!this.sfxEnabled) return;
    this.playToneSweep('triangle', 740, 1120, 0.045, 0.16);
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    this.playToneSweep('sine', 190, 460, 0.11, 0.18);
  }

  public playDash(): void {
    if (!this.sfxEnabled) return;
    this.playNoiseBurst(0.09, 'bandpass', 1100, 1.4, 0.22);
    this.playToneSweep('triangle', 280, 140, 0.08, 0.15);
  }

  public playHitImpact(severity: 'light' | 'heavy' | 'super'): void {
    if (!this.sfxEnabled) return;
    if (severity === 'light') {
      this.playToneSweep('triangle', 230, 68, 0.075, 0.34);
      this.playNoiseBurst(0.055, 'highpass', 1400, 1.0, 0.26);
    } else if (severity === 'heavy') {
      this.playToneSweep('sine', 155, 38, 0.16, 0.5);
      this.playToneSweep('sawtooth', 260, 62, 0.12, 0.24);
      this.playNoiseBurst(0.11, 'bandpass', 820, 1.2, 0.38);
    } else {
      // Thunderous Level-3 Super impact detonation!
      this.playToneSweep('sine', 120, 26, 0.34, 0.62);
      this.playToneSweep('sawtooth', 320, 48, 0.28, 0.32);
      this.playNoiseBurst(0.28, 'lowpass', 1250, 0.9, 0.52);
    }
  }

  public playBlockClank(): void {
    if (!this.sfxEnabled) return;
    // Metallic dual-inharmonic guard clank chime
    this.playToneSweep('square', 920, 780, 0.08, 0.2);
    this.playToneSweep('triangle', 1480, 1260, 0.1, 0.22);
    this.playNoiseBurst(0.05, 'bandpass', 2400, 3.0, 0.2);
  }

  public playProjectileCue(kind: ProjectileSoundKind): void {
    if (!this.sfxEnabled) return;
    if (kind === 'beam') {
      this.playToneSweep('sawtooth', 640, 410, 0.24, 0.24);
      this.playToneSweep('square', 320, 205, 0.24, 0.16);
    } else if (kind === 'construct') {
      // Crystalline Oa hard-light willpower chime!
      this.playToneSweep('sine', 1046.5, 1567.98, 0.16, 0.22, 0);
      this.playToneSweep('triangle', 1318.5, 2093.0, 0.18, 0.18, 0.03);
    } else if (kind === 'fire') {
      this.playNoiseBurst(0.22, 'bandpass', 480, 0.85, 0.34);
      this.playToneSweep('sawtooth', 220, 110, 0.18, 0.18);
    } else if (kind === 'electric') {
      this.playToneSweep('square', 1520, 480, 0.12, 0.2);
      this.playToneSweep('sawtooth', 980, 1760, 0.09, 0.16, 0.03);
    } else {
      this.playToneSweep('triangle', 1200, 560, 0.09, 0.2);
    }
  }

  public playAnnouncerCue(cue: AnnouncerCueId): void {
    if (!this.sfxEnabled) return;
    if (cue === 'round') {
      this.playToneSweep('sawtooth', 293.66, 293.66, 0.11, 0.22, 0);
      this.playToneSweep('sawtooth', 369.99, 369.99, 0.14, 0.24, 0.11);
    } else if (cue === 'fight') {
      // Explosive arcade "FIGHT!" brass chord stinger
      this.playToneSweep('sawtooth', 293.66, 587.33, 0.24, 0.28, 0);
      this.playToneSweep('square', 440.0, 880.0, 0.26, 0.22, 0.02);
      this.playNoiseBurst(0.12, 'bandpass', 1600, 1.5, 0.25);
    } else if (cue === 'super') {
      // Level-3 Super Cut-In Time-Freeze Flash Sweep!
      this.playToneSweep('sawtooth', 180, 1180, 0.28, 0.34, 0);
      this.playToneSweep('triangle', 360, 1480, 0.3, 0.26, 0.04);
    } else if (cue === 'assist') {
      this.playToneSweep('triangle', 523.25, 783.99, 0.12, 0.24, 0);
      this.playToneSweep('triangle', 659.25, 1046.5, 0.14, 0.24, 0.06);
    } else if (cue === 'ko') {
      // Dramatic "K.O.!!" shatter brass drop
      this.playToneSweep('sawtooth', 440, 110, 0.42, 0.42, 0);
      this.playToneSweep('sine', 160, 32, 0.46, 0.52, 0);
      this.playNoiseBurst(0.35, 'lowpass', 950, 0.8, 0.46);
    } else if (cue === 'victory') {
      const notes = [293.66, 369.99, 440.0, 587.33];
      notes.forEach((hz, idx) => {
        this.playToneSweep('triangle', hz, hz * 1.005, 0.24, 0.24, idx * 0.09);
      });
    }
  }

  private startBgmLoop(): void {
    this.stopBgmLoop();
    if (typeof window === 'undefined') return;
    this.ensureContext();
    this.bgmStep = 0;

    const stepTick = () => {
      if (!this.bgmEnabled) return;
      const theme = STAGE_THEMES[this.activeStage] ?? STAGE_THEMES['battleworld-citadel'];
      const stepIdx = this.bgmStep % 16;
      const noteIdx = Math.floor(stepIdx / 2) % theme.bassNotesHz.length;

      // Driving 8th-note synth-rock bassline
      if (stepIdx % 2 === 0) {
        const bassHz = theme.bassNotesHz[noteIdx]!;
        this.playToneSweep('sawtooth', bassHz, bassHz * 0.99, 0.13, 0.12);
      }

      // Kick on 0, 4, 8, 12; Snare on 4, 12
      if (stepIdx % 4 === 0) {
        this.playToneSweep('sine', 115, 36, 0.09, 0.18);
      }
      if (stepIdx === 4 || stepIdx === 12) {
        this.playNoiseBurst(0.07, 'bandpass', 1500, 1.4, 0.11);
      }

      // Heroic comic synth lead motif on main beats
      if (stepIdx % 2 === 0 && (stepIdx < 12 || stepIdx === 14)) {
        const leadHz = theme.leadNotesHz[noteIdx]!;
        this.playToneSweep(theme.wave, leadHz, leadHz * 1.002, 0.15, 0.085);
      }

      this.bgmStep += 1;
    };

    const theme = STAGE_THEMES[this.activeStage] ?? STAGE_THEMES['battleworld-citadel'];
    const sixteenthMs = Math.round((60 / theme.bpm / 4) * 1000);
    this.bgmTimer = window.setInterval(stepTick, sixteenthMs);
  }

  public stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const arcadeAudio = new ArcadeAudioEngine();
