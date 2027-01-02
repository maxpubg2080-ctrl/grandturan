import { AmbientSoundKind } from '../shared/ambient-audio';

const STORAGE_ENABLED = 'gt_ambient_sound_enabled';
const STORAGE_VOLUME = 'gt_ambient_sound_vol';

export function readAmbientEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_ENABLED) === '1';
  } catch {
    return false;
  }
}

export function writeAmbientEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_ENABLED, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function readAmbientVolume(): number {
  try {
    const s = localStorage.getItem(STORAGE_VOLUME);
    if (s === null || s.trim() === '') return 0.45;
    const raw = Number(s);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // ignore
  }
  return 0.45;
}

export function writeAmbientVolume(vol: number): void {
  try {
    const clamped = Math.max(0, Math.min(1, vol));
    localStorage.setItem(STORAGE_VOLUME, String(clamped));
  } catch {
    // ignore
  }
}

/**
 * Lightweight procedural Web Audio API soundscape generator.
 * Zero external MP3 files, zero network failures, safe against autoplay restrictions.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private currentKind: AmbientSoundKind = 'silent';
  private enabled = false;
  private volume = 0.45;
  private cleanupFns: Array<() => void> = [];
  private timers: number[] = [];
  private lightningBound = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (!this.lightningBound) {
      this.lightningBound = true;
      window.addEventListener('gt:lightning-flash', () => {
        if (this.enabled && this.currentKind === 'thunderstorm') {
          this.triggerThunder(0.95);
        }
      });
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white', seconds = 3): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (type === 'white') {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else if (type === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.02 * white) / 1.02;
        last = data[i];
        data[i] *= 3.2;
      }
    } else {
      // Pink noise approximation (Paul Kellet)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  private addLoopingNoise(
    ctx: AudioContext,
    dest: AudioNode,
    type: 'pink' | 'brown' | 'white',
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainVal: number
  ) {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, type, 4);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.value = gainVal;

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start();
    this.cleanupFns.push(() => {
      try { src.stop(); } catch { /* noop */ }
      try { src.disconnect(); filter.disconnect(); g.disconnect(); } catch { /* noop */ }
    });
    return { filter, gain: g };
  }

  private addLfo(ctx: AudioContext, param: AudioParam, rateHz: number, depth: number) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = rateHz;
    const g = ctx.createGain();
    g.gain.value = depth;
    osc.connect(g);
    g.connect(param);
    osc.start();
    this.cleanupFns.push(() => {
      try { osc.stop(); } catch { /* noop */ }
      try { osc.disconnect(); g.disconnect(); } catch { /* noop */ }
    });
  }

  private triggerThunder(intensity = 0.85) {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = 2.6 + Math.random() * 1.8;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 'brown', Math.ceil(dur) + 0.5);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(52, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    // Sharp crack followed by rolling rumble
    env.gain.linearRampToValueAtTime(0.95 * intensity, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.32 * intensity, now + 0.45);
    env.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.8);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp);
    lp.connect(env);
    env.connect(dest);
    src.start(now);
    src.stop(now + dur + 0.1);
  }

  private triggerBirdChirp() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const base = 1900 + Math.random() * 1100;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.19);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  private triggerEmberCrackle() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 'white', 0.06);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800 + Math.random() * 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08 * Math.random() + 0.02, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.035);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.05);
  }

  private stopNodes() {
    for (const id of this.timers) window.clearInterval(id);
    this.timers = [];
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
  }

  private buildScene(kind: AmbientSoundKind) {
    this.stopNodes();
    if (!this.enabled || kind === 'silent') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }

    const dest = this.masterGain;

    if (kind === 'thunderstorm') {
      this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 1450, 0.55, 0.48);
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 360, 0.7, 0.34);
      // Immediate gentle rumble so user confirms thunder sound works on toggle
      window.setTimeout(() => {
        if (this.enabled && this.currentKind === 'thunderstorm') this.triggerThunder(0.7);
      }, 280);
      const t = window.setInterval(() => {
        if (Math.random() < 0.7) this.triggerThunder(0.55 + Math.random() * 0.4);
      }, 7500);
      this.timers.push(t);
    } else if (kind === 'rain') {
      this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 1650, 0.65, 0.42);
      this.addLoopingNoise(ctx, dest, 'white', 'highpass', 3600, 0.7, 0.06);
    } else if (kind === 'ocean') {
      const { filter, gain } = this.addLoopingNoise(ctx, dest, 'pink', 'lowpass', 520, 0.8, 0.32);
      this.addLfo(ctx, filter.frequency, 0.14, 290);
      this.addLfo(ctx, gain.gain, 0.14, 0.18);
    } else if (kind === 'wind') {
      const { filter } = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 420, 2.2, 0.28);
      this.addLfo(ctx, filter.frequency, 0.11, 220);
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 180, 0.7, 0.22);
    } else if (kind === 'snow') {
      const { filter } = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 620, 1.4, 0.16);
      this.addLfo(ctx, filter.frequency, 0.08, 180);
    } else if (kind === 'forest') {
      const { filter } = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 950, 1.1, 0.15);
      this.addLfo(ctx, filter.frequency, 0.16, 260);
      const t = window.setInterval(() => {
        if (Math.random() < 0.65) this.triggerBirdChirp();
      }, 3200);
      this.timers.push(t);
    } else if (kind === 'fire') {
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 240, 0.7, 0.28);
      const t = window.setInterval(() => {
        if (Math.random() < 0.75) this.triggerEmberCrackle();
      }, 420);
      this.timers.push(t);
    } else if (kind === 'aviation') {
      // Soft high-altitude cabin breeze & distant turbine harmonic
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 290, 0.8, 0.26);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 110;
      const g = ctx.createGain();
      g.gain.value = 0.025;
      osc.connect(g);
      g.connect(dest);
      osc.start();
      this.cleanupFns.push(() => {
        try { osc.stop(); } catch { /* noop */ }
        try { osc.disconnect(); g.disconnect(); } catch { /* noop */ }
      });
    } else if (kind === 'space') {
      // Warm cosmic chord pad (very soft)
      const freqs = [110, 164.81, 220];
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.028;
        this.addLfo(ctx, g.gain, 0.07 + Math.random() * 0.06, 0.012);
        osc.connect(g);
        g.connect(dest);
        osc.start();
        this.cleanupFns.push(() => {
          try { osc.stop(); } catch { /* noop */ }
          try { osc.disconnect(); g.disconnect(); } catch { /* noop */ }
        });
      }
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 180, 0.7, 0.1);
    } else if (kind === 'night' || kind === 'city') {
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 260, 0.7, 0.14);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = kind === 'night' ? 196 : 146.83;
      const g = ctx.createGain();
      g.gain.value = 0.014;
      osc.connect(g);
      g.connect(dest);
      osc.start();
      this.cleanupFns.push(() => {
        try { osc.stop(); } catch { /* noop */ }
        try { osc.disconnect(); g.disconnect(); } catch { /* noop */ }
      });
    }
  }

  public setState(enabled: boolean, kind: AmbientSoundKind, volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume * 0.45 : 0.0001, this.ctx.currentTime, 0.08);
    }
    const needRebuild = enabled !== this.enabled || kind !== this.currentKind;
    this.enabled = enabled;
    this.currentKind = kind;
    if (needRebuild) {
      this.buildScene(kind);
    }
  }

  public dispose() {
    this.stopNodes();
  }
}

export const ambientAudio = new AmbientAudioEngine();
