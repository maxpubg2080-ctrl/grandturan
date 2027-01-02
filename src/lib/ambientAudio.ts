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
 * Distinct procedural Web Audio API soundscapes matched to each scene category.
 * Every category uses a genuinely different synthesis strategy (droplets, surf LFOs,
 * rolling thunder, whistling gusts, songbird phrases, wood pops, crickets, jet turbines,
 * crystalline aurora chimes, evolving cosmic harmonics).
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
      this.masterGain.gain.value = this.volume * 0.55;
      this.masterGain.connect(this.ctx.destination);
    }
    if (!this.lightningBound) {
      this.lightningBound = true;
      window.addEventListener('gt:lightning-flash', () => {
        if (this.enabled && this.currentKind === 'thunderstorm') {
          this.triggerThunder(1.0);
        }
      });
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white', seconds = 4): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (type === 'white') {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else if (type === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (last + 0.02 * w) / 1.02;
        last = data[i];
        data[i] *= 3.4;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.085;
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

  private addTone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    gainVal: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gainVal;
    osc.connect(g);
    g.connect(dest);
    osc.start();
    this.cleanupFns.push(() => {
      try { osc.stop(); } catch { /* noop */ }
      try { osc.disconnect(); g.disconnect(); } catch { /* noop */ }
    });
    return { osc, gain: g };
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

  private triggerThunder(intensity = 0.9) {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = 2.8 + Math.random() * 1.9;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 'brown', Math.ceil(dur) + 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(1.15 * intensity, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.36 * intensity, now + 0.42);
    env.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.85);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(env);
    env.connect(dest);
    src.start(now);
    src.stop(now + dur + 0.1);
  }

  private triggerRaindrop() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const base = 950 + Math.random() * 1200;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.48, now + 0.075);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.04 + Math.random() * 0.035, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private triggerBirdPhrase() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    const startFreq = 2100 + Math.random() * 900;
    for (let i = 0; i < notes; i++) {
      const t0 = now + i * 0.18;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = startFreq * (1 + i * 0.16);
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.42, t0 + 0.07);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, t0 + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    }
  }

  private triggerEmberCrackle() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 'white', 0.06);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 2600;
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14 * Math.random() + 0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.03);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.05);
  }

  private triggerCricketChirp() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const base = 4200 + Math.random() * 350;
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = base;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.018, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.052);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.055);
    }
  }

  private triggerAuroraChime() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const pentatonic = [523.25, 659.25, 783.99, 987.77, 1174.66];
    const freq = pentatonic[Math.floor(Math.random() * pentatonic.length)];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.04, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 3.3);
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
      this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 1350, 0.5, 0.55);
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 280, 0.8, 0.42);
      window.setTimeout(() => {
        if (this.enabled && this.currentKind === 'thunderstorm') this.triggerThunder(0.85);
      }, 240);
      this.timers.push(window.setInterval(() => {
        if (Math.random() < 0.72) this.triggerThunder(0.6 + Math.random() * 0.4);
      }, 7200));
    } else if (kind === 'rain') {
      // Crisp bright window drizzle + distinct droplet plinks
      this.addLoopingNoise(ctx, dest, 'white', 'bandpass', 2400, 0.6, 0.14);
      this.addLoopingNoise(ctx, dest, 'pink', 'highpass', 1100, 0.6, 0.18);
      this.timers.push(window.setInterval(() => {
        this.triggerRaindrop();
      }, 240));
    } else if (kind === 'ocean') {
      // Slow surging waves across two staggered LFO rhythms
      const wave1 = this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 420, 0.7, 0.36);
      this.addLfo(ctx, wave1.filter.frequency, 0.11, 290);
      this.addLfo(ctx, wave1.gain.gain, 0.11, 0.24);
      const foam = this.addLoopingNoise(ctx, dest, 'white', 'highpass', 2200, 0.6, 0.055);
      this.addLfo(ctx, foam.gain.gain, 0.11, 0.045);
    } else if (kind === 'waterfall') {
      // Continuous dense cascading rush + sparkling mist spray
      this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 780, 0.45, 0.48);
      this.addLoopingNoise(ctx, dest, 'white', 'highpass', 2600, 0.5, 0.13);
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 200, 0.8, 0.32);
    } else if (kind === 'wind') {
      // Whistling alpine gusts sweeping through dual resonant bands
      const g1 = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 480, 4.2, 0.24);
      this.addLfo(ctx, g1.filter.frequency, 0.13, 280);
      const g2 = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 820, 5.0, 0.12);
      this.addLfo(ctx, g2.filter.frequency, 0.09, 340);
    } else if (kind === 'snow') {
      // Hushed muffled winter air + rare delicate crystalline ping
      const s = this.addLoopingNoise(ctx, dest, 'pink', 'lowpass', 360, 0.9, 0.14);
      this.addLfo(ctx, s.filter.frequency, 0.07, 130);
      this.timers.push(window.setInterval(() => {
        if (Math.random() < 0.45) this.triggerAuroraChime();
      }, 4600));
    } else if (kind === 'forest') {
      // Light rustling leaves + clear melodic songbird phrases
      const leaf = this.addLoopingNoise(ctx, dest, 'pink', 'bandpass', 1400, 0.9, 0.11);
      this.addLfo(ctx, leaf.gain.gain, 0.17, 0.055);
      window.setTimeout(() => {
        if (this.enabled && this.currentKind === 'forest') this.triggerBirdPhrase();
      }, 300);
      this.timers.push(window.setInterval(() => {
        if (Math.random() < 0.78) this.triggerBirdPhrase();
      }, 2800));
    } else if (kind === 'fire') {
      // Warm hearth low hum + lively wood crackle pops
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 190, 0.9, 0.34);
      this.timers.push(window.setInterval(() => {
        if (Math.random() < 0.85) this.triggerEmberCrackle();
      }, 280));
    } else if (kind === 'aviation') {
      // Smooth high-altitude cabin air + distant dual-harmonic jet turbine fifth
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 260, 0.7, 0.28);
      this.addTone(ctx, dest, 98, 'sine', 0.048);
      this.addTone(ctx, dest, 146.83, 'triangle', 0.018);
    } else if (kind === 'space') {
      // Dreamy deep-space evolving chord pad (pure harmonic synthesis, minimal noise)
      const c1 = this.addTone(ctx, dest, 82.41, 'sine', 0.06);
      const c2 = this.addTone(ctx, dest, 123.47, 'sine', 0.04);
      const c3 = this.addTone(ctx, dest, 164.81, 'triangle', 0.022);
      const c4 = this.addTone(ctx, dest, 246.94, 'sine', 0.018);
      this.addLfo(ctx, c1.gain.gain, 0.06, 0.025);
      this.addLfo(ctx, c2.gain.gain, 0.085, 0.018);
      this.addLfo(ctx, c3.gain.gain, 0.05, 0.012);
      this.addLfo(ctx, c4.osc.frequency, 0.09, 2.5);
    } else if (kind === 'aurora') {
      // Crystalline polar shimmer bells + airy ethereal fifth
      this.addTone(ctx, dest, 174.61, 'sine', 0.028);
      this.addTone(ctx, dest, 261.63, 'sine', 0.022);
      window.setTimeout(() => {
        if (this.enabled && this.currentKind === 'aurora') this.triggerAuroraChime();
      }, 220);
      this.timers.push(window.setInterval(() => {
        this.triggerAuroraChime();
      }, 2300));
    } else if (kind === 'night') {
      // Summer evening crickets + soft hushed breeze
      this.addLoopingNoise(ctx, dest, 'brown', 'lowpass', 180, 0.7, 0.08);
      window.setTimeout(() => {
        if (this.enabled && this.currentKind === 'night') this.triggerCricketChirp();
      }, 260);
      this.timers.push(window.setInterval(() => {
        if (Math.random() < 0.8) this.triggerCricketChirp();
      }, 1500));
    } else if (kind === 'city') {
      // Distant smooth boulevard traffic swell + warm low resonance
      const tr = this.addLoopingNoise(ctx, dest, 'brown', 'bandpass', 220, 0.9, 0.24);
      this.addLfo(ctx, tr.gain.gain, 0.12, 0.1);
      this.addTone(ctx, dest, 65.41, 'sine', 0.024);
    }
  }

  public setState(enabled: boolean, kind: AmbientSoundKind, volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume * 0.55 : 0.0001, this.ctx.currentTime, 0.08);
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
