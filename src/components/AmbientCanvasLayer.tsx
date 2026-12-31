import React, { useEffect, useRef } from 'react';
import { BackgroundLayerId } from '../shared/theme';
import {
  BoltSegment,
  buildLightningBolt,
  drawDetailedLeaf,
  drawDiffractionStar,
  drawIridescentBubble,
  drawLightningBolt,
  drawSakuraPetal,
  drawSixArmSnowflake,
} from './canvas/drawHelpers';
import { SCENIC_CANVAS_IDS, ScenicCanvasMode, startScenicLoop } from './canvas/drawScenic';
import { EXTRA_SCENIC_IDS, ExtraScenicMode, startExtraScenicLoop } from './canvas/drawScenicExtra';

type ParticleMode =
  | 'cosmos'
  | 'snow'
  | 'rain'
  | 'storm'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'wind'
  | 'bubbles'
  | 'fireflies'
  | 'meteors'
  | 'frost'
  | 'ripples'
  | 'leaves';

export type AnyCanvasMode = ParticleMode | ScenicCanvasMode | ExtraScenicMode;

export const CANVAS_LAYER_IDS = new Set<BackgroundLayerId>([
  'cosmos',
  'snow',
  'rain',
  'storm',
  'spring',
  'summer',
  'autumn',
  'wind',
  'bubbles',
  'fireflies',
  'meteors',
  'frost',
  'ripples',
  'leaves',
  // Upgraded clouds & waves + 15 new scenic modes
  'clouds',
  'waves',
  'eclipse',
  'galaxy',
  'lightning',
  'rain_glass',
  'embers',
  'lanterns',
  'aurora_curtain',
  'dandelion',
  'birds',
  'caustics',
  'waterfall',
  'mountains',
  'lake',
  'fireworks',
  'bokeh',
  // 10 extra realistic scenic modes (50 total catalog)
  'forest',
  'desert',
  'moonlight',
  'volcano',
  'canyon',
  'coral',
  'milkyway',
  'bamboo',
  'thundercloud',
  'sunrise_sea',
]);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  rot: number;
  vrot: number;
  flip: number;
  vflip: number;
  colorIdx: number;
  depth: number;
}

interface Streak {
  x: number;
  y: number;
  len: number;
  speed: number;
  angle: number;
  life: number;
  maxLife: number;
  width: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  speed: number;
  alpha: number;
}

interface Splash {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

function seededRand(seedRef: { s: number }): number {
  seedRef.s = (seedRef.s * 16807) % 2147483647;
  return (seedRef.s - 1) / 2147483646;
}

function countForMode(mode: ParticleMode): number {
  switch (mode) {
    case 'cosmos':
      return 190;
    case 'snow':
      return 84;
    case 'rain':
      return 135;
    case 'storm':
      return 165;
    case 'spring':
      return 52;
    case 'summer':
      return 62;
    case 'autumn':
      return 44;
    case 'wind':
      return 32;
    case 'bubbles':
      return 34;
    case 'fireflies':
      return 48;
    case 'meteors':
      return 85;
    case 'frost':
      return 64;
    case 'ripples':
      return 0;
    case 'leaves':
      return 40;
  }
}

function paletteFor(mode: ParticleMode, isLight: boolean): Array<[string, string]> {
  if (mode === 'cosmos' || mode === 'meteors') {
    return isLight
      ? [['15,23,42', '30,64,175'], ['3,105,161', '14,165,233'], ['109,40,217', '139,92,246']]
      : [['255,255,255', '224,242,254'], ['186,230,253', '125,211,252'], ['254,240,138', '253,224,71'], ['196,181,253', '167,139,250']];
  }
  if (mode === 'snow' || mode === 'frost') {
    return isLight
      ? [['59,130,246', '147,197,253'], ['14,165,233', '125,211,252'], ['71,85,105', '148,163,184']]
      : [['255,255,255', '224,242,254'], ['224,242,254', '186,230,253'], ['186,230,253', '125,211,252']];
  }
  if (mode === 'rain' || mode === 'storm') {
    return isLight
      ? [['2,132,199', '56,189,248'], ['30,64,175', '96,165,250'], ['51,65,85', '100,116,139']]
      : [['186,230,253', '224,242,254'], ['125,211,252', '186,230,253'], ['224,242,254', '255,255,255']];
  }
  if (mode === 'spring') {
    return isLight
      ? [['244,114,182', '252,231,243'], ['236,72,153', '251,207,232'], ['251,146,160', '255,241,242'], ['249,168,212', '255,255,255']]
      : [['251,207,232', '255,255,255'], ['249,168,212', '252,231,243'], ['253,186,116', '254,243,199']];
  }
  if (mode === 'summer') {
    return isLight
      ? [['217,119,6', '253,224,71'], ['245,158,11', '254,240,138'], ['234,179,8', '255,251,235']]
      : [['254,240,138', '255,255,255'], ['253,224,71', '254,249,195'], ['251,191,36', '253,230,138']];
  }
  if (mode === 'autumn') {
    return isLight
      ? [['154,52,18', '249,115,22'], ['180,83,9', '251,191,36'], ['153,27,27', '239,68,68'], ['161,98,7', '250,204,21']]
      : [['234,88,12', '254,215,170'], ['217,119,6', '254,240,138'], ['220,38,38', '252,165,165']];
  }
  if (mode === 'leaves') {
    return isLight
      ? [['21,128,61', '134,239,172'], ['5,150,105', '110,231,183'], ['77,124,15', '190,242,100']]
      : [['16,185,129', '167,243,208'], ['22,163,74', '187,247,208'], ['101,163,13', '217,249,157']];
  }
  if (mode === 'fireflies') {
    return isLight
      ? [['202,138,4', '254,240,138'], ['16,185,129', '167,243,208'], ['234,88,12', '253,186,116']]
      : [['254,240,138', '255,255,255'], ['163,230,53', '236,252,203'], ['110,231,183', '209,250,229']];
  }
  if (mode === 'wind') {
    return isLight
      ? [['14,116,144', '56,189,248'], ['2,132,199', '125,211,252'], ['71,85,105', '148,163,184']]
      : [['224,242,254', '255,255,255'], ['186,230,253', '224,242,254'], ['125,211,252', '186,230,253']];
  }
  return [['255,255,255', '255,255,255']];
}

/**
 * High-craft, filter-free single-canvas 60fps ambient animation engine.
 * Dispatches 14 upgraded realistic particle/weather/season modes AND 17 scenic/atmospheric modes.
 */
export function AmbientCanvasLayer({
  mode,
  theme,
}: {
  mode: AnyCanvasMode;
  theme: 'light' | 'dark' | 'fazo';
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Delegate the 17 scenic / volumetric cloud / foam wave modes cleanly
    if (SCENIC_CANVAS_IDS.has(mode)) {
      return startScenicLoop(canvas, mode as ScenicCanvasMode, theme);
    }
    if (EXTRA_SCENIC_IDS.has(mode)) {
      return startExtraScenicLoop(canvas, mode as ExtraScenicMode, theme);
    }

    const pMode = mode as ParticleMode;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLight = theme === 'light';
    const colors = paletteFor(pMode, isLight);
    const seed = { s: (pMode.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17) % 100000) + 7919 };

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: Particle[] = [];
    const total = countForMode(pMode);
    for (let i = 0; i < total; i++) {
      const r1 = seededRand(seed);
      const r2 = seededRand(seed);
      const r3 = seededRand(seed);
      const depth = 0.35 + seededRand(seed) * 0.95;
      let vx = 0;
      let vy = 0;
      let size = 2;
      let alpha = 0.6;

      switch (pMode) {
        case 'cosmos':
          vx = (0.04 + r3 * 0.14) * depth * (r1 > 0.5 ? 1 : -0.35);
          vy = (-0.06 - r3 * 0.18) * depth;
          size = depth > 1.08 ? 2.2 + r3 * 1.65 : 0.8 + r3 * 1.5;
          alpha = isLight ? 0.38 + r3 * 0.38 : 0.48 + r3 * 0.52;
          break;
        case 'meteors':
          vx = 0;
          vy = 0;
          size = 0.8 + r3 * 1.6;
          alpha = isLight ? 0.34 + r3 * 0.32 : 0.4 + r3 * 0.52;
          break;
        case 'snow':
          vx = -0.3 + r3 * 0.6;
          vy = (0.65 + r3 * 1.35) * depth;
          size = depth > 0.92 ? 5.2 + r3 * 4.8 : 1.8 + r3 * 2.8;
          alpha = isLight ? 0.56 + r3 * 0.36 : 0.58 + r3 * 0.38;
          break;
        case 'frost':
          vx = -0.16 + r3 * 0.32;
          vy = 0.22 + r3 * 0.52;
          size = 4.6 + r3 * 6.8;
          alpha = isLight ? 0.44 + r3 * 0.34 : 0.48 + r3 * 0.42;
          break;
        case 'rain':
          vx = -1.7 - r3 * 1.0;
          vy = (9.5 + r3 * 7.5) * depth;
          size = (12 + r3 * 16) * depth;
          alpha = isLight ? 0.34 + r3 * 0.34 : 0.34 + r3 * 0.42;
          break;
        case 'storm':
          vx = -3.8 - r3 * 1.8;
          vy = (13.5 + r3 * 8.5) * depth;
          size = (16 + r3 * 19) * depth;
          alpha = isLight ? 0.42 + r3 * 0.34 : 0.4 + r3 * 0.44;
          break;
        case 'spring':
          vx = 0.65 + r3 * 1.15;
          vy = 0.72 + r3 * 0.95;
          size = 5.4 + r3 * 5.2;
          alpha = isLight ? 0.72 + r3 * 0.24 : 0.65 + r3 * 0.3;
          break;
        case 'autumn':
          vx = 0.55 + r3 * 1.05;
          vy = 0.85 + r3 * 1.2;
          size = 6.5 + r3 * 6.2;
          alpha = isLight ? 0.72 + r3 * 0.24 : 0.68 + r3 * 0.28;
          break;
        case 'leaves':
          vx = 0.45 + r3 * 0.92;
          vy = 0.68 + r3 * 1.0;
          size = 6.2 + r3 * 6.0;
          alpha = isLight ? 0.64 + r3 * 0.28 : 0.6 + r3 * 0.3;
          break;
        case 'summer':
          vx = -0.18 + r3 * 0.45;
          vy = -0.18 - r3 * 0.42;
          size = 2.0 + r3 * 4.8;
          alpha = isLight ? 0.48 + r3 * 0.38 : 0.44 + r3 * 0.42;
          break;
        case 'fireflies':
          vx = (seededRand(seed) - 0.5) * 0.85;
          vy = (seededRand(seed) - 0.5) * 0.75;
          size = 2.5 + r3 * 3.4;
          alpha = 0.68 + r3 * 0.32;
          break;
        case 'bubbles':
          vx = (r3 - 0.5) * 0.42;
          vy = -0.5 - r3 * 1.05;
          size = 10 + r3 * 24;
          alpha = isLight ? 0.54 + r3 * 0.32 : 0.48 + r3 * 0.36;
          break;
        case 'wind':
          vx = 3.4 + r3 * 4.2;
          vy = -0.22 + r3 * 0.44;
          size = 95 + r3 * 155;
          alpha = isLight ? 0.28 + r3 * 0.24 : 0.28 + r3 * 0.32;
          break;
        default:
          break;
      }

      particles.push({
        x: r1 * w,
        y: r2 * h,
        vx,
        vy,
        size,
        alpha,
        phase: seededRand(seed) * Math.PI * 2,
        freq: 0.7 + seededRand(seed) * 1.9,
        rot: seededRand(seed) * Math.PI * 2,
        vrot: (seededRand(seed) - 0.5) * 0.036,
        flip: seededRand(seed) * Math.PI * 2,
        vflip: 0.015 + seededRand(seed) * 0.035,
        colorIdx: Math.floor(seededRand(seed) * colors.length),
        depth,
      });
    }

    const streaks: Streak[] = [];
    const spawnStreak = (initial = false) => {
      const startX = initial ? Math.random() * w : Math.random() * w * 0.85 + w * 0.1;
      const startY = initial ? Math.random() * h * 0.52 : -20 - Math.random() * 80;
      const isMeteor = pMode === 'meteors';
      streaks.push({
        x: startX,
        y: startY,
        len: isMeteor ? 120 + Math.random() * 115 : 92 + Math.random() * 82,
        speed: isMeteor ? 10 + Math.random() * 7 : 7.5 + Math.random() * 4.5,
        angle: isMeteor ? Math.PI * 0.74 + Math.random() * 0.14 : Math.PI * 0.78 + Math.random() * 0.1,
        life: 0,
        maxLife: isMeteor ? 56 + Math.random() * 34 : 58 + Math.random() * 28,
        width: isMeteor ? 2.2 + Math.random() * 1.4 : 1.7,
      });
    };

    if (pMode === 'cosmos') spawnStreak(true);
    if (pMode === 'meteors') {
      spawnStreak(true);
      spawnStreak(true);
      spawnStreak(true);
    }

    const ripples: Ripple[] = [];
    const splashes: Splash[] = [];
    const spawnRipple = () => {
      ripples.push({
        x: w * (0.14 + Math.random() * 0.72),
        y: h * (0.14 + Math.random() * 0.72),
        r: 6,
        maxR: 135 + Math.random() * 175,
        speed: 0.65 + Math.random() * 0.75,
        alpha: isLight ? 0.42 : 0.48,
      });
    };
    if (pMode === 'ripples') {
      spawnRipple();
      spawnRipple();
      spawnRipple();
    }

    let bolt: BoltSegment[] = [];
    let boltAlpha = 0;
    let boltTimer = 2.4;

    let raf = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let streakTimer = pMode === 'meteors' ? 0.55 : 2.1;
    let rippleTimer = 0.8;

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsed += dt;
      const step = dt * 60;

      ctx.clearRect(0, 0, w, h);

      // Subtle diagonal Milky Way nebula band on Cosmos
      if (pMode === 'cosmos' && !isLight) {
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate(-0.42);
        const mw = ctx.createLinearGradient(0, -h * 0.24, 0, h * 0.24);
        mw.addColorStop(0, 'rgba(99,102,241,0)');
        mw.addColorStop(0.5, 'rgba(99,102,241,0.10)');
        mw.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = mw;
        ctx.fillRect(-w, -h * 0.24, w * 2, h * 0.48);
        ctx.restore();
      }

      // Realistic branching lightning bolt inside Storm mode
      if (pMode === 'storm') {
        boltTimer -= dt;
        if (boltTimer <= 0) {
          bolt = buildLightningBolt(w * (0.18 + Math.random() * 0.64), 0, h * 0.65, 36);
          boltAlpha = 0.92;
          boltTimer = 3.8 + Math.random() * 4.8;
        }
        if (boltAlpha > 0.01) {
          ctx.fillStyle = `rgba(224,242,254,${(boltAlpha * 0.2).toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
          drawLightningBolt(ctx, bolt, boltAlpha);
          boltAlpha *= Math.pow(0.84, step);
        }
      }

      // Soft twilight ground horizon glow on Fireflies
      if (pMode === 'fireflies' && !isLight) {
        const g = ctx.createLinearGradient(0, h, 0, h * 0.68);
        g.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const [col, tipCol] = colors[p.colorIdx % colors.length];

        if (pMode === 'cosmos') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.x > w + 4) p.x = -4;
          if (p.x < -4) p.x = w + 4;
          if (p.y < -4) p.y = h + 4;
          const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.65 + p.phase));
          const a = Math.min(1, p.alpha * tw);
          if (p.size >= 2.0) {
            drawDiffractionStar(ctx, p.x, p.y, p.size, col, a);
          } else {
            ctx.fillStyle = `rgba(${col}, ${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        if (pMode === 'meteors') {
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * p.freq + p.phase));
          if (p.size >= 2.0) drawDiffractionStar(ctx, p.x, p.y, p.size, col, p.alpha * tw);
          else {
            ctx.fillStyle = `rgba(${col}, ${(p.alpha * tw).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        if (pMode === 'snow') {
          p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * 0.48) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          if (p.y > h + 16) {
            p.y = -16;
            p.x = Math.random() * w;
          }
          if (p.x > w + 16) p.x = -16;
          if (p.x < -16) p.x = w + 16;

          if (p.depth > 0.92) {
            // Foreground true 6-arm branched crystalline snowflake!
            drawSixArmSnowflake(ctx, p.x, p.y, p.size, p.rot, col, p.alpha);
          } else {
            // Background soft out-of-focus bokeh flake
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 1.9);
            g.addColorStop(0, `rgba(${col}, ${p.alpha.toFixed(3)})`);
            g.addColorStop(1, `rgba(${col}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        if (pMode === 'frost') {
          p.x += (p.vx + Math.sin(elapsed * 0.8 + p.phase) * 0.25) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          if (p.y > h + 18) {
            p.y = -18;
            p.x = Math.random() * w;
          }
          if (p.x > w + 18) p.x = -18;
          if (p.x < -18) p.x = w + 18;
          const shimmer = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.5 + p.phase));
          drawSixArmSnowflake(ctx, p.x, p.y, p.size, p.rot, col, p.alpha * shimmer);
          continue;
        }

        if (pMode === 'rain' || pMode === 'storm') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.y > h + 16 || p.x < -30) {
            if (p.depth > 0.95 && splashes.length < 28 && p.x > 0 && p.x < w) {
              splashes.push({ x: p.x, y: h - 4, r: 2, maxR: 16 + Math.random() * 14, alpha: isLight ? 0.42 : 0.46 });
            }
            p.y = -24 - Math.random() * 90;
            p.x = Math.random() * (w + 190);
          }
          ctx.strokeStyle = `rgba(${col}, ${p.alpha.toFixed(3)})`;
          ctx.lineWidth = (pMode === 'storm' ? 1.45 : 1.15) * p.depth;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * (pMode === 'storm' ? 1.65 : 1.4), p.y - p.size);
          ctx.stroke();
          continue;
        }

        if (pMode === 'spring') {
          p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * 0.72) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          p.flip += p.vflip * step;
          if (p.y > h + 22) {
            p.y = -22;
            p.x = Math.random() * w;
          }
          if (p.x > w + 24) p.x = -24;
          drawSakuraPetal(ctx, p.x, p.y, p.size, p.rot, p.flip, col, tipCol, p.alpha);
          continue;
        }

        if (pMode === 'autumn' || pMode === 'leaves') {
          p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * 0.76) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          p.flip += p.vflip * step;
          if (p.y > h + 24) {
            p.y = -24;
            p.x = Math.random() * w;
          }
          if (p.x > w + 24) p.x = -24;
          drawDetailedLeaf(ctx, p.x, p.y, p.size, p.rot, p.flip, col, tipCol, p.alpha, pMode === 'autumn');
          continue;
        }

        if (pMode === 'summer') {
          p.x += (p.vx + Math.sin(elapsed * 0.65 + p.phase) * 0.28) * step;
          p.y += p.vy * step;
          if (p.y < -16) {
            p.y = h + 16;
            p.x = Math.random() * w;
          }
          if (p.x < -16) p.x = w + 16;
          if (p.x > w + 16) p.x = -16;
          const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * p.freq + p.phase));
          const r = p.size * 3.4;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          grad.addColorStop(0, `rgba(${tipCol}, ${(p.alpha * pulse).toFixed(3)})`);
          grad.addColorStop(0.42, `rgba(${col}, ${(p.alpha * 0.45 * pulse).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (pMode === 'fireflies') {
          p.x += (p.vx + Math.sin(elapsed * 0.78 + p.phase) * 0.4) * step;
          p.y += (p.vy + Math.cos(elapsed * 0.64 + p.phase) * 0.35) * step;
          if (p.x < -20) p.x = w + 20;
          if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20;
          if (p.y > h + 20) p.y = -20;
          const glow = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.4 + p.phase), 2);
          const rad = p.size * 5.8;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
          grad.addColorStop(0, `rgba(${tipCol}, ${(p.alpha * glow).toFixed(3)})`);
          grad.addColorStop(0.28, `rgba(${col}, ${(p.alpha * glow * 0.46).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (pMode === 'bubbles') {
          p.x += (p.vx + Math.sin(elapsed * p.freq * 0.72 + p.phase) * 0.5) * step;
          p.y += p.vy * step;
          if (p.y < -p.size * 2) {
            p.y = h + p.size * 2;
            p.x = Math.random() * w;
          }
          drawIridescentBubble(ctx, p.x, p.y, p.size, elapsed * p.freq + p.phase, isLight, p.alpha);
          continue;
        }

        if (pMode === 'wind') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.x - p.size > w + 30) {
            p.x = -p.size - Math.random() * 140;
            p.y = Math.random() * h;
          }
          const grad = ctx.createLinearGradient(p.x - p.size, p.y, p.x + p.size * 0.25, p.y);
          grad.addColorStop(0, `rgba(${col}, 0)`);
          grad.addColorStop(0.55, `rgba(${tipCol}, ${p.alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(p.x - p.size, p.y + Math.sin(elapsed * 1.4 + p.phase) * 16);
          ctx.quadraticCurveTo(
            p.x - p.size * 0.45,
            p.y - Math.cos(elapsed * 1.2 + p.phase) * 20,
            p.x + p.size * 0.2,
            p.y + Math.sin(elapsed * 1.6 + p.phase) * 12
          );
          ctx.stroke();
        }
      }

      // Rain / Storm bottom splash crowns
      if (pMode === 'rain' || pMode === 'storm') {
        const rgb = isLight ? '14,165,233' : '186,230,253';
        for (let i = splashes.length - 1; i >= 0; i--) {
          const sp = splashes[i];
          sp.r += 0.9 * step;
          const frac = sp.r / sp.maxR;
          if (frac >= 1) {
            splashes.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(${rgb}, ${(sp.alpha * (1 - frac)).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Shooting stars & rich comet meteors
      if (pMode === 'cosmos' || pMode === 'meteors') {
        streakTimer -= dt;
        if (streakTimer <= 0) {
          spawnStreak(false);
          streakTimer = pMode === 'meteors' ? 0.55 + Math.random() * 0.65 : 2.6 + Math.random() * 2.2;
        }
        for (let i = streaks.length - 1; i >= 0; i--) {
          const s = streaks[i];
          s.x += Math.cos(s.angle) * s.speed * step;
          s.y += Math.sin(s.angle) * s.speed * step;
          s.life += step;
          const progress = s.life / s.maxLife;
          if (progress >= 1 || s.x < -220 || s.y > h + 220) {
            streaks.splice(i, 1);
            continue;
          }
          const fade = Math.sin(progress * Math.PI);
          const tailX = s.x - Math.cos(s.angle) * s.len;
          const tailY = s.y - Math.sin(s.angle) * s.len;
          const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
          if (isLight) {
            grad.addColorStop(0, 'rgba(2,132,199,0)');
            grad.addColorStop(1, `rgba(15,23,42,${(0.72 * fade).toFixed(3)})`);
          } else {
            grad.addColorStop(0, 'rgba(99,102,241,0)');
            grad.addColorStop(0.55, `rgba(56,189,248,${(0.55 * fade).toFixed(3)})`);
            grad.addColorStop(0.9, `rgba(224,242,254,${(0.88 * fade).toFixed(3)})`);
            grad.addColorStop(1, `rgba(255,255,255,${(1.0 * fade).toFixed(3)})`);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = s.width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();

          if (!isLight) {
            drawDiffractionStar(ctx, s.x, s.y, 2.3, '255,255,255', fade);
          }
        }
      }

      // Multi-ring water ripples
      if (pMode === 'ripples') {
        rippleTimer -= dt;
        if (rippleTimer <= 0 && ripples.length < 9) {
          spawnRipple();
          rippleTimer = 0.85 + Math.random() * 0.85;
        }
        const strokeRgb = isLight ? '2,132,199' : '125,211,252';
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.r += rp.speed * step;
          const frac = rp.r / rp.maxR;
          if (frac >= 1) {
            ripples.splice(i, 1);
            continue;
          }
          const a = rp.alpha * (1 - frac);
          ctx.strokeStyle = `rgba(${strokeRgb}, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.9 * (1 - frac * 0.45);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
          if (rp.r > 22) {
            ctx.strokeStyle = `rgba(${strokeRgb}, ${(a * 0.52).toFixed(3)})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r - 18, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (rp.r > 44) {
            ctx.strokeStyle = `rgba(${strokeRgb}, ${(a * 0.28).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r - 36, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      raf = window.requestAnimationFrame(frame);
    };

    window.addEventListener('resize', resize);
    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [mode, theme]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={`ambient-canvas-${mode}`}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 w-full h-full"
    />
  );
}
