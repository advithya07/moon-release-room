import type { AudioProfile } from "../types/release";

export interface StemChannelState {
  enabled: boolean;
  volume: number; // 0 to 1
}

export interface StemMixState {
  chords: StemChannelState;
  melody: StemChannelState;
  texture: StemChannelState;
}

export const DEFAULT_STEM_MIX: StemMixState = {
  chords: { enabled: true, volume: 0.9 },
  melody: { enabled: true, volume: 0.85 },
  texture: { enabled: true, volume: 0.85 },
};

/**
 * Multi-stem Web Audio engine supporting both external audio URLs and a warm,
 * musical real-time Rhodes/bell/vinyl synthesizer for built-in studio previews.
 */
export class StudioStemEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private stemGains: Record<"chords" | "melody" | "texture", GainNode | null> = {
    chords: null,
    melody: null,
    texture: null,
  };

  private profile: AudioProfile;
  private mix: StemMixState = DEFAULT_STEM_MIX;
  private muted = false;
  private isPlaying = false;
  private currentTime = 0;
  private lastTickMs = 0;
  private stepIndex = 0;
  private schedulerId: number | null = null;
  private tickId: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private onTimeUpdate?: (timeSec: number) => void;
  private onEnded?: () => void;
  private onError?: (msg: string) => void;
  private onDurationChange?: (durationSec: number) => void;

  constructor(
    profile: AudioProfile,
    callbacks?: {
      onTimeUpdate?: (t: number) => void;
      onEnded?: () => void;
      onError?: (msg: string) => void;
      onDurationChange?: (durationSec: number) => void;
    }
  ) {
    this.profile = profile;
    this.onTimeUpdate = callbacks?.onTimeUpdate;
    this.onEnded = callbacks?.onEnded;
    this.onError = callbacks?.onError;
    this.onDurationChange = callbacks?.onDurationChange;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.74;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.stemGains.chords = this.ctx.createGain();
      this.stemGains.melody = this.ctx.createGain();
      this.stemGains.texture = this.ctx.createGain();

      this.stemGains.chords.connect(this.masterGain);
      this.stemGains.melody.connect(this.masterGain);
      this.stemGains.texture.connect(this.masterGain);

      this.applyMix();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      const pop = Math.random() > 0.9985 ? (Math.random() - 0.5) * 0.45 : 0;
      data[i] = white * 0.08 + pop;
    }
    return buffer;
  }

  private syncStepIndex(timeSec: number): void {
    const stepSec = 60 / Math.max(40, this.profile.bpm || 84) / 2;
    this.stepIndex = Math.max(0, Math.floor(timeSec / stepSec));
  }

  setProfile(nextProfile: AudioProfile, keepPosition = false): void {
    const prevUrl = this.profile.audioUrl || "";
    const nextUrl = nextProfile.audioUrl || "";
    const urlChanged = prevUrl !== nextUrl;

    if (!keepPosition) {
      this.pause();
      this.currentTime = 0;
      this.stepIndex = 0;
      this.cleanupAudioElement();
      this.profile = nextProfile;
      return;
    }

    this.profile = nextProfile;
    if (urlChanged) {
      const wasPlaying = this.isPlaying;
      this.pause();
      this.cleanupAudioElement();
      if (wasPlaying) {
        void this.play();
      }
    }
  }

  setMix(nextMix: StemMixState): void {
    this.mix = nextMix;
    this.applyMix();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.74, this.ctx.currentTime, 0.03);
    }
    if (this.audioEl) {
      this.audioEl.muted = muted;
    }
  }

  private applyMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    (["chords", "melody", "texture"] as const).forEach((key) => {
      const node = this.stemGains[key];
      const ch = this.mix[key];
      if (node) {
        const target = ch.enabled ? Math.max(0, Math.min(1, ch.volume)) : 0;
        node.gain.setTargetAtTime(target, now, 0.03);
      }
    });
  }

  private cleanupAudioElement(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = "";
      this.audioEl = null;
    }
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // Ignore disconnect error on already-closed nodes
      }
      this.mediaSource = null;
    }
  }

  async play(options?: { silent?: boolean }): Promise<void> {
    if (this.isPlaying) return;
    const silent = Boolean(options?.silent);
    const ctx = !silent || this.profile.audioUrl ? this.ensureContext() : null;
    this.isPlaying = true;
    this.lastTickMs = performance.now();
    this.syncStepIndex(this.currentTime);

    if (this.profile.audioUrl) {
      if (!this.audioEl) {
        this.attachAudioElement(this.profile.audioUrl, ctx, true);
      }
      const el = this.audioEl;
      if (!el) return;
      try {
        await el.play();
        if (!this.isPlaying || this.audioEl !== el) {
          el.pause();
          return;
        }
      } catch {
        // Retry once without crossOrigin in case the remote audio host omits CORS headers
        if (this.audioEl?.crossOrigin) {
          this.cleanupAudioElement();
          this.attachAudioElement(this.profile.audioUrl, ctx, false);
          const fallbackEl = this.audioEl;
          try {
            await fallbackEl?.play();
            if (!this.isPlaying || this.audioEl !== fallbackEl) {
              fallbackEl?.pause();
              return;
            }
          } catch {
            this.pause();
            this.onError?.("Browser blocked or could not play the audio URL.");
            this.onEnded?.();
            return;
          }
        } else {
          this.pause();
          this.onError?.("Browser blocked or could not play the audio URL.");
          this.onEnded?.();
          return;
        }
      }
    } else if (!silent && ctx && this.profile.chords.length > 0) {
      const beatMs = (60 / Math.max(40, this.profile.bpm || 84)) * 1000;
      const stepMs = beatMs / 2;
      this.triggerStep();
      this.schedulerId = window.setInterval(() => {
        if (this.isPlaying) {
          this.triggerStep();
        }
      }, stepMs);
    }

    this.tickId = window.setInterval(() => {
      if (!this.isPlaying) return;
      if (this.audioEl && !Number.isNaN(this.audioEl.currentTime)) {
        this.currentTime = this.audioEl.currentTime;
      } else {
        const nowMs = performance.now();
        const delta = Math.min(0.25, Math.max(0, (nowMs - this.lastTickMs) / 1000));
        this.lastTickMs = nowMs;
        this.currentTime += delta;
      }

      const maxDur =
        this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
          ? this.audioEl.duration
          : this.profile.durationSec;

      if (maxDur > 0 && this.currentTime >= maxDur) {
        this.currentTime = maxDur;
        this.onTimeUpdate?.(this.currentTime);
        this.pause();
        this.currentTime = 0;
        this.stepIndex = 0;
        this.onEnded?.();
        return;
      }
      this.onTimeUpdate?.(this.currentTime);
    }, 80);
  }

  pause(): void {
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.tickId !== null) {
      clearInterval(this.tickId);
      this.tickId = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private attachAudioElement(url: string, ctx: AudioContext | null, useCors: boolean): void {
    const el = new Audio();
    if (useCors) {
      el.crossOrigin = "anonymous";
    }
    el.preload = "metadata";
    el.src = url;
    el.currentTime = this.currentTime;
    el.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.onDurationChange?.(Math.max(1, Math.round(el.duration)));
      }
    });
    el.addEventListener("ended", () => {
      this.pause();
      this.currentTime = 0;
      this.stepIndex = 0;
      this.onEnded?.();
    });
    el.addEventListener("error", () => {
      if (useCors && this.audioEl === el && this.isPlaying) {
        // Fallback to native playback without CORS if the host blocks anonymous requests
        this.cleanupAudioElement();
        this.attachAudioElement(url, ctx, false);
        void this.audioEl?.play().catch(() => {
          this.pause();
          this.onError?.("Could not load that external audio URL. Check file format or link.");
          this.onEnded?.();
        });
        return;
      }
      this.pause();
      this.onError?.("Could not load that external audio URL. Check file format or link.");
      this.onEnded?.();
    });
    this.audioEl = el;
    if (useCors && ctx && this.masterGain) {
      try {
        this.mediaSource = ctx.createMediaElementSource(el);
        this.mediaSource.connect(this.masterGain);
      } catch {
        // Play natively if CORS blocks Web Audio graph
      }
    }
  }

  seek(timeSec: number): void {
    const maxDur =
      this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
        ? this.audioEl.duration
        : this.profile.durationSec;
    const clamped = maxDur > 0 ? Math.max(0, Math.min(maxDur, timeSec)) : Math.max(0, timeSec);
    this.currentTime = clamped;
    this.lastTickMs = performance.now();
    this.syncStepIndex(clamped);
    if (this.audioEl) {
      this.audioEl.currentTime = clamped;
    }
    this.onTimeUpdate?.(clamped);
  }

  getCurrentTime(): number {
    return this.currentTime;
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }

  getFrequencyBars(count: number, externalPlaying = false): number[] {
    if (!this.isPlaying && !externalPlaying) {
      return new Array(count).fill(0.12);
    }
    if (this.analyser && this.isPlaying) {
      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteFrequencyData(data);
      const result: number[] = [];
      const stride = Math.max(1, Math.floor(data.length / count));
      let energy = 0;
      for (let i = 0; i < count; i++) {
        const val = data[Math.min(data.length - 1, i * stride)] / 255;
        energy += val;
        result.push(Math.max(0.1, Math.min(1, val * 1.35)));
      }
      if (energy >= 0.02) {
        return result;
      }
    }
    const t = performance.now() / 320;
    return Array.from({ length: count }, (_, i) =>
      Math.max(0.14, 0.25 + 0.35 * Math.abs(Math.sin(t + i * 0.45)))
    );
  }

  private triggerStep(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const step = this.stepIndex;
    const beatSec = 60 / Math.max(40, this.profile.bpm || 84);
    this.stepIndex += 1;

    // 1. Warm Rhodes chords every 8 eighth-notes (1 bar)
    if (step % 8 === 0 && this.stemGains.chords && this.profile.chords.length > 0) {
      const chordIdx = Math.floor(step / 8) % this.profile.chords.length;
      const chord = this.profile.chords[chordIdx];
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1050, now);
      filter.frequency.exponentialRampToValueAtTime(480, now + beatSec * 3.8);
      filter.connect(this.stemGains.chords);

      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.015);
        env.gain.setValueAtTime(0.0001, now + idx * 0.015);
        env.gain.linearRampToValueAtTime(0.065, now + idx * 0.015 + 0.06);
        env.gain.exponentialRampToValueAtTime(0.0008, now + beatSec * 3.9);
        osc.connect(env);
        env.connect(filter);
        osc.start(now + idx * 0.015);
        osc.stop(now + beatSec * 4.0);
      });
    }

    // 2. Cozy tape bell melody on selected eighth notes
    if ((step % 2 === 0 || step % 7 === 0) && this.stemGains.melody && this.profile.melody.length > 0) {
      const melIdx = step % this.profile.melody.length;
      const freq = this.profile.melody[melIdx];
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.048, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0005, now + beatSec * 1.15);
      osc.connect(env);
      env.connect(this.stemGains.melody);
      osc.start(now);
      osc.stop(now + beatSec * 1.2);
    }

    // 3. Soft room vinyl warmth + gentle brushed pulse
    if (this.stemGains.texture) {
      if (step % 4 === 0) {
        const kick = ctx.createOscillator();
        const kickGain = ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(110, now);
        kick.frequency.exponentialRampToValueAtTime(44, now + 0.11);
        kickGain.gain.setValueAtTime(0.14, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kickGain);
        kickGain.connect(this.stemGains.texture);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      if (this.noiseBuffer && step % 2 === 1) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = "bandpass";
        hp.frequency.value = 3200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.06, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.stemGains.texture);
        src.start(now, Math.random() * 0.4, 0.1);
      }
    }
  }

  dispose(): void {
    this.pause();
    this.cleanupAudioElement();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
