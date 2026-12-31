import React, { useEffect, useRef } from 'react';
import { BackgroundLayerId } from '../shared/theme';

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

function seededRand(seedRef: { s: number }): number {
  seedRef.s = (seedRef.s * 16807) % 2147483647;
  return (seedRef.s - 1) / 2147483646;
}

function countForMode(mode: ParticleMode): number {
  switch (mode) {
    case 'cosmos':
      return 150;
    case 'snow':
      return 92;
    case 'rain':
      return 115;
    case 'storm':
      return 140;
    case 'spring':
      return 48;
    case 'summer':
      return 56;
    case 'autumn':
      return 42;
    case 'wind':
      return 28;
    case 'bubbles':
      return 34;
    case 'fireflies':
      return 42;
    case 'meteors':
      return 64;
    case 'frost':
      return 70;
    case 'ripples':
      return 0;
    case 'leaves':
      return 38;
  }
}

function paletteFor(mode: ParticleMode, isLight: boolean): string[] {
  if (mode === 'cosmos' || mode === 'meteors') {
    return isLight
      ? ['15,23,42', '30,64,175', '3,105,161', '109,40,217']
      : ['255,255,255', '186,230,253', '224,242,254', '254,240,138', '196,181,253'];
  }
  if (mode === 'snow' || mode === 'frost') {
    return isLight
      ? ['59,130,246', '14,165,233', '100,116,139', '30,64,175']
      : ['255,255,255', '224,242,254', '186,230,253'];
  }
  if (mode === 'rain' || mode === 'storm') {
    return isLight
      ? ['2,132,199', '30,64,175', '71,85,105']
      : ['186,230,253', '125,211,252', '224,242,254'];
  }
  if (mode === 'spring') {
    return isLight
      ? ['244,114,182', '236,72,153', '251,146,160', '253,186,116']
      : ['251,207,232', '249,168,212', '253,186,116', '255,255,255'];
  }
  if (mode === 'summer') {
    return isLight
      ? ['217,119,6', '245,158,11', '234,179,8']
      : ['254,240,138', '253,224,71', '251,191,36'];
  }
  if (mode === 'autumn') {
    return isLight
      ? ['194,65,12', '217,119,6', '185,28,28', '161,98,7']
      : ['251,146,60', '249,115,22', '234,179,8', '239,68,68'];
  }
  if (mode === 'leaves') {
    return isLight
      ? ['21,128,61', '16,185,129', '5,150,105', '101,163,13']
      : ['74,222,128', '52,211,153', '163,230,53', '16,185,129'];
  }
  if (mode === 'fireflies') {
    return isLight
      ? ['202,138,4', '16,185,129', '234,88,12']
      : ['254,240,138', '163,230,53', '110,231,183'];
  }
  if (mode === 'bubbles') {
    return isLight
      ? ['2,132,199', '14,165,233', '99,102,241', '20,184,166']
      : ['186,230,253', '125,211,252', '196,181,253', '153,246,228'];
  }
  if (mode === 'wind') {
    return isLight
      ? ['14,116,144', '2,132,199', '100,116,139']
      : ['224,242,254', '186,230,253', '148,163,184'];
  }
  return ['255,255,255'];
}

function drawPetalOrLeaf(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  color: string,
  kind: 'petal' | 'leaf'
) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = `rgba(${color}, ${p.alpha.toFixed(3)})`;
  ctx.beginPath();
  if (kind === 'petal') {
    ctx.ellipse(0, 0, p.size * 1.15, p.size * 0.62, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(0, -p.size * 1.3);
    ctx.quadraticCurveTo(p.size * 1.15, -p.size * 0.2, 0, p.size * 1.3);
    ctx.quadraticCurveTo(-p.size * 1.15, -p.size * 0.2, 0, -p.size * 1.3);
  }
  ctx.fill();
  if (kind === 'leaf') {
    ctx.strokeStyle = `rgba(255,255,255,${(p.alpha * 0.3).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -p.size * 0.9);
    ctx.lineTo(0, p.size * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * High-speed, filter-free single-canvas 60fps ambient animation engine.
 * Renders twinkling/drifting cosmos stars, shooting stars, snow, rain, storm, spring petals,
 * autumn leaves, forest leaves, fireflies, bubbles, frost crystals, wind streaks, meteors, and ripples.
 * Automatically switches palette contrast for Kun (light), Tun (dark), and Fazo modes.
 */
export function AmbientCanvasLayer({
  mode,
  theme,
}: {
  mode: ParticleMode;
  theme: 'light' | 'dark' | 'fazo';
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLight = theme === 'light';
    const colors = paletteFor(mode, isLight);
    const seed = { s: mode.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17) % 100000 + 7919 };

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
    const total = countForMode(mode);
    for (let i = 0; i < total; i++) {
      const r1 = seededRand(seed);
      const r2 = seededRand(seed);
      const r3 = seededRand(seed);
      const depth = 0.35 + seededRand(seed) * 0.9;
      let vx = 0;
      let vy = 0;
      let size = 2;
      let alpha = 0.6;

      switch (mode) {
        case 'cosmos':
          vx = (0.04 + r3 * 0.14) * depth * (r1 > 0.5 ? 1 : -0.35);
          vy = (-0.06 - r3 * 0.18) * depth;
          size = depth > 1.05 ? 2.1 + r3 * 1.6 : 0.9 + r3 * 1.5;
          alpha = isLight ? 0.35 + r3 * 0.35 : 0.45 + r3 * 0.55;
          break;
        case 'meteors':
          vx = 0;
          vy = 0;
          size = 0.8 + r3 * 1.4;
          alpha = isLight ? 0.3 + r3 * 0.3 : 0.35 + r3 * 0.5;
          break;
        case 'snow':
          vx = -0.35 + r3 * 0.7;
          vy = (0.75 + r3 * 1.45) * depth;
          size = (1.8 + r3 * 3.8) * depth;
          alpha = isLight ? 0.52 + r3 * 0.36 : 0.55 + r3 * 0.42;
          break;
        case 'frost':
          vx = -0.18 + r3 * 0.36;
          vy = 0.25 + r3 * 0.55;
          size = 3.2 + r3 * 5.2;
          alpha = isLight ? 0.4 + r3 * 0.32 : 0.42 + r3 * 0.42;
          break;
        case 'rain':
          vx = -1.6 - r3 * 0.9;
          vy = 9.5 + r3 * 6.5;
          size = 11 + r3 * 15;
          alpha = isLight ? 0.34 + r3 * 0.32 : 0.32 + r3 * 0.4;
          break;
        case 'storm':
          vx = -3.4 - r3 * 1.6;
          vy = 13.5 + r3 * 8;
          size = 15 + r3 * 18;
          alpha = isLight ? 0.4 + r3 * 0.32 : 0.38 + r3 * 0.44;
          break;
        case 'spring':
          vx = 0.7 + r3 * 1.1;
          vy = 0.75 + r3 * 0.95;
          size = 4.2 + r3 * 4.4;
          alpha = isLight ? 0.68 + r3 * 0.28 : 0.58 + r3 * 0.34;
          break;
        case 'autumn':
          vx = 0.6 + r3 * 1.0;
          vy = 0.95 + r3 * 1.25;
          size = 5.4 + r3 * 5.4;
          alpha = isLight ? 0.66 + r3 * 0.28 : 0.6 + r3 * 0.32;
          break;
        case 'leaves':
          vx = 0.45 + r3 * 0.9;
          vy = 0.7 + r3 * 1.0;
          size = 5 + r3 * 5;
          alpha = isLight ? 0.56 + r3 * 0.3 : 0.52 + r3 * 0.34;
          break;
        case 'summer':
          vx = -0.18 + r3 * 0.45;
          vy = -0.15 - r3 * 0.38;
          size = 1.6 + r3 * 3.8;
          alpha = isLight ? 0.45 + r3 * 0.38 : 0.42 + r3 * 0.44;
          break;
        case 'fireflies':
          vx = (seededRand(seed) - 0.5) * 0.8;
          vy = (seededRand(seed) - 0.5) * 0.7;
          size = 2.4 + r3 * 3.2;
          alpha = 0.65 + r3 * 0.35;
          break;
        case 'bubbles':
          vx = (r3 - 0.5) * 0.45;
          vy = -0.55 - r3 * 1.1;
          size = 6 + r3 * 18;
          alpha = isLight ? 0.38 + r3 * 0.28 : 0.32 + r3 * 0.34;
          break;
        case 'wind':
          vx = 3.2 + r3 * 3.8;
          vy = -0.25 + r3 * 0.5;
          size = 70 + r3 * 130;
          alpha = isLight ? 0.26 + r3 * 0.22 : 0.26 + r3 * 0.32;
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
        vrot: (seededRand(seed) - 0.5) * 0.04,
        colorIdx: Math.floor(seededRand(seed) * colors.length),
        depth,
      });
    }

    const streaks: Streak[] = [];
    const spawnStreak = (initial = false) => {
      const startX = initial ? Math.random() * w : Math.random() * w * 0.85 + w * 0.1;
      const startY = initial ? Math.random() * h * 0.55 : -20 - Math.random() * 80;
      const isMeteor = mode === 'meteors';
      streaks.push({
        x: startX,
        y: startY,
        len: isMeteor ? 95 + Math.random() * 95 : 80 + Math.random() * 75,
        speed: isMeteor ? 9 + Math.random() * 7 : 7 + Math.random() * 4.5,
        angle: isMeteor ? Math.PI * 0.74 + Math.random() * 0.14 : Math.PI * 0.78 + Math.random() * 0.1,
        life: 0,
        maxLife: isMeteor ? 52 + Math.random() * 34 : 58 + Math.random() * 28,
        width: isMeteor ? 1.8 + Math.random() * 1.2 : 1.5,
      });
    };

    if (mode === 'cosmos') spawnStreak(true);
    if (mode === 'meteors') {
      spawnStreak(true);
      spawnStreak(true);
      spawnStreak(true);
    }

    const ripples: Ripple[] = [];
    const spawnRipple = () => {
      ripples.push({
        x: w * (0.15 + Math.random() * 0.7),
        y: h * (0.15 + Math.random() * 0.7),
        r: 8,
        maxR: 130 + Math.random() * 170,
        speed: 0.65 + Math.random() * 0.75,
        alpha: isLight ? 0.36 : 0.42,
      });
    };
    if (mode === 'ripples') {
      spawnRipple();
      spawnRipple();
      spawnRipple();
    }

    let raf = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let streakTimer = mode === 'meteors' ? 0.6 : 1.8;
    let rippleTimer = 0.8;
    let flashAlpha = 0;
    let flashTimer = 3.2;

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsed += dt;
      const step = dt * 60;

      ctx.clearRect(0, 0, w, h);

      // Periodic subtle lightning flash on storm mode
      if (mode === 'storm') {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          flashAlpha = 0.24 + Math.random() * 0.14;
          flashTimer = 4.5 + Math.random() * 5.5;
        }
        if (flashAlpha > 0.005) {
          ctx.fillStyle = `rgba(224,242,254,${flashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
          flashAlpha *= Math.pow(0.86, step);
        }
      }

      // Render particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const col = colors[p.colorIdx % colors.length];

        if (mode === 'cosmos') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.x > w + 4) p.x = -4;
          if (p.x < -4) p.x = w + 4;
          if (p.y < -4) p.y = h + 4;

          const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.65 + p.phase));
          const a = Math.min(1, p.alpha * tw);

          if (p.size >= 2.0) {
            // Soft outer halo (no expensive blur filter)
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3.8);
            grad.addColorStop(0, `rgba(${col}, ${(a * 0.72).toFixed(3)})`);
            grad.addColorStop(0.35, `rgba(${col}, ${(a * 0.26).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${col}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 3.8, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = `rgba(${col}, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (mode === 'meteors') {
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * p.freq + p.phase));
          ctx.fillStyle = `rgba(${col}, ${(p.alpha * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (mode === 'snow') {
          p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * 0.45) * step;
          p.y += p.vy * step;
          if (p.y > h + 10) {
            p.y = -10;
            p.x = Math.random() * w;
          }
          if (p.x > w + 10) p.x = -10;
          if (p.x < -10) p.x = w + 10;

          ctx.fillStyle = `rgba(${col}, ${p.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          if (p.size > 3.6) {
            ctx.fillStyle = `rgba(${col}, ${(p.alpha * 0.24).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        if (mode === 'frost') {
          p.x += (p.vx + Math.sin(elapsed * 0.8 + p.phase) * 0.25) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          if (p.y > h + 12) {
            p.y = -12;
            p.x = Math.random() * w;
          }
          if (p.x > w + 12) p.x = -12;
          if (p.x < -12) p.x = w + 12;
          const shimmer = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.4 + p.phase));
          drawCrystal(ctx, p.x, p.y, p.size, p.rot, col, p.alpha * shimmer);
          continue;
        }

        if (mode === 'rain' || mode === 'storm') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.y > h + 24 || p.x < -30) {
            p.y = -24 - Math.random() * 80;
            p.x = Math.random() * (w + 180);
          }
          ctx.strokeStyle = `rgba(${col}, ${p.alpha.toFixed(3)})`;
          ctx.lineWidth = mode === 'storm' ? 1.45 : 1.15;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * (mode === 'storm' ? 1.55 : 1.35), p.y - p.size);
          ctx.stroke();
          continue;
        }

        if (mode === 'spring' || mode === 'autumn' || mode === 'leaves') {
          p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * 0.7) * step;
          p.y += p.vy * step;
          p.rot += p.vrot * step;
          if (p.y > h + 20) {
            p.y = -20;
            p.x = Math.random() * w;
          }
          if (p.x > w + 24) p.x = -24;
          drawPetalOrLeaf(ctx, p, col, mode === 'spring' ? 'petal' : 'leaf');
          continue;
        }

        if (mode === 'summer') {
          p.x += (p.vx + Math.sin(elapsed * 0.65 + p.phase) * 0.28) * step;
          p.y += p.vy * step;
          if (p.y < -12) {
            p.y = h + 12;
            p.x = Math.random() * w;
          }
          if (p.x < -12) p.x = w + 12;
          if (p.x > w + 12) p.x = -12;
          const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(elapsed * p.freq + p.phase));
          const r = p.size * 2.8;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          grad.addColorStop(0, `rgba(${col}, ${(p.alpha * pulse).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (mode === 'fireflies') {
          p.x += (p.vx + Math.sin(elapsed * 0.75 + p.phase) * 0.35) * step;
          p.y += (p.vy + Math.cos(elapsed * 0.62 + p.phase) * 0.32) * step;
          if (p.x < -20) p.x = w + 20;
          if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20;
          if (p.y > h + 20) p.y = -20;
          const glow = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * p.freq * 1.4 + p.phase), 2);
          const rad = p.size * 5.2;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
          grad.addColorStop(0, `rgba(${col}, ${(p.alpha * glow).toFixed(3)})`);
          grad.addColorStop(0.28, `rgba(${col}, ${(p.alpha * glow * 0.4).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (mode === 'bubbles') {
          p.x += (p.vx + Math.sin(elapsed * p.freq * 0.7 + p.phase) * 0.45) * step;
          p.y += p.vy * step;
          if (p.y < -p.size * 2) {
            p.y = h + p.size * 2;
            p.x = Math.random() * w;
          }
          ctx.strokeStyle = `rgba(${col}, ${p.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
          // Tiny glass specular dot
          ctx.fillStyle = `rgba(255,255,255,${(p.alpha * (isLight ? 0.65 : 0.72)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.34, p.y - p.size * 0.34, Math.max(1.2, p.size * 0.16), 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (mode === 'wind') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.x - p.size > w + 30) {
            p.x = -p.size - Math.random() * 140;
            p.y = Math.random() * h;
          }
          const grad = ctx.createLinearGradient(p.x - p.size, p.y, p.x + p.size * 0.25, p.y);
          grad.addColorStop(0, `rgba(${col}, 0)`);
          grad.addColorStop(0.55, `rgba(${col}, ${p.alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${col}, 0)`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x - p.size, p.y + Math.sin(elapsed * 1.4 + p.phase) * 14);
          ctx.quadraticCurveTo(
            p.x - p.size * 0.45,
            p.y - Math.cos(elapsed * 1.2 + p.phase) * 18,
            p.x + p.size * 0.2,
            p.y + Math.sin(elapsed * 1.6 + p.phase) * 10
          );
          ctx.stroke();
        }
      }

      // Shooting stars (cosmos) and meteors shower
      if (mode === 'cosmos' || mode === 'meteors') {
        streakTimer -= dt;
        if (streakTimer <= 0) {
          spawnStreak(false);
          streakTimer = mode === 'meteors' ? 0.55 + Math.random() * 0.7 : 2.6 + Math.random() * 2.4;
        }
        for (let i = streaks.length - 1; i >= 0; i--) {
          const s = streaks[i];
          s.x += Math.cos(s.angle) * s.speed * step;
          s.y += Math.sin(s.angle) * s.speed * step;
          s.life += step;
          const progress = s.life / s.maxLife;
          if (progress >= 1 || s.x < -200 || s.y > h + 200) {
            streaks.splice(i, 1);
            continue;
          }
          const fade = Math.sin(progress * Math.PI);
          const tailX = s.x - Math.cos(s.angle) * s.len;
          const tailY = s.y - Math.sin(s.angle) * s.len;
          const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
          if (isLight) {
            grad.addColorStop(0, 'rgba(2,132,199,0)');
            grad.addColorStop(1, `rgba(15,23,42,${(0.65 * fade).toFixed(3)})`);
          } else {
            grad.addColorStop(0, 'rgba(56,189,248,0)');
            grad.addColorStop(0.65, `rgba(186,230,253,${(0.55 * fade).toFixed(3)})`);
            grad.addColorStop(1, `rgba(255,255,255,${(0.95 * fade).toFixed(3)})`);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = s.width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }
      }

      // Ripples mode
      if (mode === 'ripples') {
        rippleTimer -= dt;
        if (rippleTimer <= 0 && ripples.length < 8) {
          spawnRipple();
          rippleTimer = 0.9 + Math.random() * 0.9;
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
          ctx.lineWidth = 1.6 * (1 - frac * 0.5);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
          if (rp.r > 24) {
            ctx.strokeStyle = `rgba(${strokeRgb}, ${(a * 0.45).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r - 18, 0, Math.PI * 2);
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
