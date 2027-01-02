import React, { useMemo } from 'react';
import { BackgroundLayerId } from '../shared/theme';
import { getRealScenePhoto } from './canvas/realPhotos';

const thumbCache = new Map<BackgroundLayerId, string>();

const W = 320;
const H = 128;

// Reusable cached grain pattern so every thumbnail gets subtle photographic texture fast
let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const img = gctx.createImageData(W, H);
  const d = img.data;
  let s = 48271;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const v = (s & 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 14;
  }
  gctx.putImageData(img, 0, 0);
  cachedGrainCanvas = c;
  return c;
}

function prng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function vnoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i + seed * 57.3) * (1 - u) + hash1(i + 1 + seed * 57.3) * u;
}

function fbm1(x: number, seed: number, octaves = 5): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * vnoise(x * freq, seed + i * 19.7);
    freq *= 2.08;
    amp *= 0.48;
  }
  return v;
}

function radialBloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rInner: number,
  rOuter: number,
  stops: Array<[number, string]>,
  composite: GlobalCompositeOperation = 'source-over'
) {
  ctx.save();
  ctx.globalCompositeOperation = composite;
  const g = ctx.createRadialGradient(x, y, rInner, x, y, rOuter);
  for (const [p, col] of stops) g.addColorStop(p, col);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function softCloudBank(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  topRgb: string,
  botRgb: string,
  alpha: number,
  rand: () => number,
  puffs = 16
) {
  ctx.save();
  for (let i = 0; i < puffs; i++) {
    const t = i / Math.max(1, puffs - 1) - 0.5;
    const px = cx + t * rx * 1.9 + (rand() - 0.5) * rx * 0.45;
    const py = cy + Math.abs(t) * ry * 0.55 + (rand() - 0.5) * ry * 0.45;
    const pr = ry * (0.62 + (1 - Math.abs(t) * 1.4) * 0.58) * (0.7 + rand() * 0.5);
    const g = ctx.createRadialGradient(px, py - pr * 0.28, pr * 0.08, px, py + pr * 0.12, pr * 1.35);
    g.addColorStop(0, `rgba(${topRgb},${(alpha * (0.55 + rand() * 0.35)).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(${botRgb},${(alpha * 0.28).toFixed(3)})`);
    g.addColorStop(1, `rgba(${botRgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.45, pr * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function fbmRidge(
  ctx: CanvasRenderingContext2D,
  baseY: number,
  amp: number,
  freq: number,
  seed: number,
  topColor: string,
  botColor: string,
  hazeColor?: string,
  octaves = 5
): number[] {
  const ys: number[] = [];
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 2) {
    const n = fbm1(x * freq, seed, octaves);
    const y = baseY - (n - 0.35) * amp;
    ys.push(y);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, baseY - amp * 0.7, 0, H);
  g.addColorStop(0, topColor);
  g.addColorStop(1, botColor);
  ctx.fillStyle = g;
  ctx.fill();

  if (hazeColor) {
    const hg = ctx.createLinearGradient(0, baseY - amp * 0.1, 0, baseY + amp * 0.45);
    hg.addColorStop(0, hazeColor);
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, baseY - amp * 0.1, W, amp * 0.55);
  }
  return ys;
}

function drawWaterShimmer(
  ctx: CanvasRenderingContext2D,
  horizonY: number,
  sunX: number,
  rgb: string,
  rand: () => number,
  strength = 0.85
) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const height = H - horizonY;
  // Soft reflective cone glow under sun/moon
  const cone = ctx.createRadialGradient(sunX, horizonY + height * 0.18, 2, sunX, horizonY + height * 0.45, Math.max(40, height * 1.15));
  cone.addColorStop(0, `rgba(${rgb},${(strength * 0.42).toFixed(3)})`);
  cone.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.ellipse(sunX, horizonY + height * 0.45, 72, height * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 48; i++) {
    const t = Math.pow(rand(), 1.35);
    const y = horizonY + 1 + t * (height - 2);
    const spread = 8 + t * 92;
    const x = sunX + (rand() - 0.5) * spread * 2;
    const dist = Math.abs(x - sunX) / Math.max(1, spread);
    const rx = (5 + rand() * 18) * (0.45 + t * 0.9);
    const ry = 0.7 + t * 1.15;
    const a = strength * (1 - dist * 0.72) * (0.28 + rand() * 0.62) * (0.5 + t * 0.5);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / Math.max(1, rx));
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawStarfield(ctx: CanvasRenderingContext2D, count: number, rand: () => number, maxY = H, warmBias = 0.18) {
  for (let i = 0; i < count; i++) {
    const x = rand() * W;
    const y = rand() * maxY;
    const bright = Math.pow(rand(), 3.2);
    const r = 0.35 + bright * 1.45;
    const col =
      rand() < warmBias
        ? '255,235,205'
        : rand() < 0.35
        ? '196,225,255'
        : '255,255,255';
    const a = 0.25 + bright * 0.75;
    if (bright > 0.62) {
      radialBloom(ctx, x, y, 0.1, r * 3.8, [
        [0, `rgba(${col},${a.toFixed(2)})`],
        [0.25, `rgba(${col},${(a * 0.4).toFixed(2)})`],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
    } else {
      ctx.fillStyle = `rgba(${col},${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRealisticBolt(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rand: () => number,
  mainWidth = 2.0,
  branches = 3
) {
  const segs: Array<[number, number, number, number, number]> = [];
  const steps = 14;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const nx = x0 + (x1 - x0) * t + (i === steps ? 0 : (rand() - 0.5) * 28);
    const ny = y0 + (y1 - y0) * t;
    segs.push([px, py, nx, ny, mainWidth * (1 - t * 0.45)]);
    if (branches > 0 && i > 2 && i < steps - 2 && rand() < 0.48) {
      branches -= 1;
      let bx = nx;
      let by = ny;
      const dir = rand() < 0.5 ? -1 : 1;
      for (let b = 0; b < 5; b++) {
        const bnx = bx + dir * (6 + rand() * 14);
        const bny = by + 6 + rand() * 12;
        segs.push([bx, by, bnx, bny, mainWidth * 0.35 * (1 - b / 5)]);
        bx = bnx;
        by = bny;
      }
    }
    px = nx;
    py = ny;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'screen';
  // Outer atmospheric glow
  for (const [ax, ay, bx, by, lw] of segs) {
    ctx.strokeStyle = 'rgba(147,197,253,0.22)';
    ctx.lineWidth = lw * 6.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Mid electric glow
  for (const [ax, ay, bx, by, lw] of segs) {
    ctx.strokeStyle = 'rgba(186,230,253,0.58)';
    ctx.lineWidth = lw * 2.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Hot white core
  for (const [ax, ay, bx, by, lw] of segs) {
    ctx.strokeStyle = 'rgba(255,255,255,0.98)';
    ctx.lineWidth = Math.max(0.6, lw * 0.78);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.restore();
}

function drawOpticalBokeh(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(x, y, r * 0.05, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${(alpha * 0.38).toFixed(3)})`);
  g.addColorStop(0.38, `rgba(${rgb},${(alpha * 0.44).toFixed(3)})`);
  g.addColorStop(0.76, `rgba(${rgb},${(alpha * 0.24).toFixed(3)})`);
  g.addColorStop(0.9, `rgba(${rgb},${(alpha * 0.30).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRealisticConiferBand(
  ctx: CanvasRenderingContext2D,
  baseY: number,
  density: number,
  minH: number,
  maxH: number,
  color: string,
  rand: () => number
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i <= density; i++) {
    const x = (i / density) * W;
    const h = minH + Math.pow(rand(), 1.2) * (maxH - minH);
    const tipY = baseY - h;
    const jitter = (rand() - 0.5) * 3.5;
    ctx.lineTo(x + jitter, tipY);
    ctx.lineTo(x + (W / density) * 0.5, baseY - h * (0.28 + rand() * 0.28));
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function applyCinematicFinish(ctx: CanvasRenderingContext2D, vignetteAlpha = 0.34) {
  // Subtle film grain
  const grain = getGrainCanvas();
  if (grain) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(grain, 0, 0);
    ctx.restore();
  }
  // Gentle optical vignette
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, W * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(2,6,16,${vignetteAlpha})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

function renderThumbnailDataUrl(id: BackgroundLayerId): string {
  if (typeof document === 'undefined') return '';
  const cached = thumbCache.get(id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const seed = id.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 11), 277);
  const rand = prng(seed);

  const fillGrad = (stops: Array<[number, string]>, horiz = false) => {
    const g = horiz ? ctx.createLinearGradient(0, 0, W, H) : ctx.createLinearGradient(0, 0, 0, H);
    for (const [p, c] of stops) g.addColorStop(p, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };

  switch (id) {
    case 'none':
      fillGrad([[0, '#0b1220'], [0.5, '#131d31'], [1, '#0c1322']], true);
      radialBloom(ctx, W * 0.5, H * 0.4, 2, 140, [
        [0, 'rgba(148,163,184,0.12)'],
        [1, 'rgba(0,0,0,0)'],
      ]);
      break;

    case 'live_weather':
      // Day-to-night live split preview with sun, moon, stars & drifting cloud
      fillGrad([[0, '#0369a1'], [0.48, '#38bdf8'], [0.68, '#1e293b'], [1, '#060c1a']], true);
      radialBloom(ctx, W * 0.28, H * 0.34, 4, 82, [
        [0, 'rgba(255,253,220,0.95)'],
        [0.24, 'rgba(251,191,36,0.58)'],
        [0.65, 'rgba(56,189,248,0.16)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      drawStarfield(ctx, 28, rand, H * 0.65);
      // Small crescent moon on night side
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(W * 0.78, H * 0.32, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f2038';
      ctx.beginPath();
      ctx.arc(W * 0.78 + 5, H * 0.32 - 3, 10, 0, Math.PI * 2);
      ctx.fill();
      softCloudBank(ctx, W * 0.48, H * 0.62, 110, 22, '255,255,255', '148,163,184', 0.75, rand, 18);
      // Horizon ridge
      fbmRidge(ctx, 114, 18, 0.015, seed, '#1e293b', '#050814');
      break;

    case 'cosmos':
      fillGrad([[0, '#02040d'], [0.55, '#07122a'], [1, '#030816']], true);
      radialBloom(ctx, W * 0.28, H * 0.42, 4, 150, [
        [0, 'rgba(67,56,202,0.42)'],
        [0.45, 'rgba(14,116,144,0.18)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      radialBloom(ctx, W * 0.78, H * 0.58, 4, 130, [
        [0, 'rgba(190,24,93,0.24)'],
        [0.5, 'rgba(30,64,175,0.16)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.48, H * 0.52, 95, 22, '147,197,253', '67,56,202', 0.16, rand, 18);
      drawStarfield(ctx, 130, rand);
      break;

    case 'horizon':
      fillGrad([[0, '#030916'], [0.5, '#0b1d3a'], [0.85, '#1d3a5f'], [1, '#0a1324']]);
      radialBloom(ctx, W * 0.22, H * 0.26, 4, 145, [
        [0, 'rgba(16,185,129,0.52)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      radialBloom(ctx, W * 0.76, H * 0.34, 4, 155, [
        [0, 'rgba(139,92,246,0.52)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      radialBloom(ctx, W * 0.5, H * 0.92, 6, 160, [
        [0, 'rgba(56,189,248,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.5, H * 0.76, 140, 22, '186,230,253', '30,58,138', 0.18, rand, 20);
      break;

    case 'routes':
      fillGrad([[0, '#030a1a'], [0.55, '#071b3b'], [1, '#030e22']], true);
      radialBloom(ctx, W * 0.54, H * 0.48, 4, 130, [
        [0, 'rgba(1,70,209,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      // Subtle atmospheric globe curve
      ctx.save();
      ctx.strokeStyle = 'rgba(56,189,248,0.14)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(W * 0.5, H * 1.45, 220 - i * 32, 135 - i * 16, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      const hubs: Array<[number, number, string]> = [
        [44, 88, '56,189,248'],
        [118, 46, '125,211,252'],
        [176, 56, '251,191,36'],
        [270, 28, '56,189,248'],
        [242, 92, '52,211,153'],
      ];
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      for (let i = 0; i < hubs.length; i++) {
        if (i === 2) continue;
        const [sx, sy] = hubs[2];
        const [tx, ty] = hubs[i];
        const g = ctx.createLinearGradient(sx, sy, tx, ty);
        g.addColorStop(0, 'rgba(251,191,36,0.75)');
        g.addColorStop(1, 'rgba(56,189,248,0.55)');
        ctx.strokeStyle = g;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo((sx + tx) / 2, Math.min(sy, ty) - 24, tx, ty);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const [x, y, rgb] of hubs) {
        radialBloom(ctx, x, y, 0.5, 14, [
          [0, `rgba(${rgb},0.98)`],
          [0.25, `rgba(${rgb},0.48)`],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
      }
      ctx.restore();
      break;

    case 'grid':
      fillGrad([[0, '#050b18'], [0.48, '#0c1d3d'], [1, '#040914']]);
      radialBloom(ctx, W * 0.5, H * 0.44, 4, 150, [
        [0, 'rgba(56,189,248,0.28)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      const hy = H * 0.42;
      for (let i = -8; i <= 8; i++) {
        ctx.strokeStyle = `rgba(56,189,248,${(0.32 - Math.abs(i) * 0.025).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + i * 10, hy);
        ctx.lineTo(W * 0.5 + i * 48, H);
        ctx.stroke();
      }
      for (let r = 0; r < 10; r++) {
        const y = hy + Math.pow(r / 9, 1.8) * (H - hy);
        ctx.strokeStyle = `rgba(56,189,248,${(0.08 + (r / 9) * 0.28).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.restore();
      break;

    case 'snow':
      fillGrad([[0, '#102033'], [0.48, '#2c4c6b'], [0.78, '#7ca0bf'], [1, '#cfdce8']]);
      radialBloom(ctx, W * 0.35, H * 0.25, 2, 120, [
        [0, 'rgba(241,245,249,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 84, 34, 0.015, seed, '#64748b', '#1e293b', 'rgba(226,232,240,0.45)');
      drawRealisticConiferBand(ctx, 114, 46, 10, 32, '#1e3245', rand);
      // Depth-of-field snow bokeh
      for (let i = 0; i < 95; i++) {
        const d = rand();
        const x = rand() * W;
        const y = rand() * H;
        const r = 0.5 + d * 2.8;
        radialBloom(ctx, x, y, 0.1, r * 1.9, [
          [0, `rgba(255,255,255,${(0.35 + d * 0.55).toFixed(2)})`],
          [0.5, `rgba(224,242,254,${(0.18 + d * 0.28).toFixed(2)})`],
          [1, 'rgba(255,255,255,0)'],
        ]);
      }
      break;

    case 'rain':
      fillGrad([[0, '#070f1b'], [0.48, '#16283d'], [0.82, '#2a4159'], [1, '#0c1826']]);
      softCloudBank(ctx, W * 0.3, H * 0.18, 95, 26, '71,85,105', '15,23,42', 0.72, rand, 18);
      softCloudBank(ctx, W * 0.72, H * 0.16, 105, 28, '100,116,139', '15,23,42', 0.68, rand, 18);
      radialBloom(ctx, W * 0.52, H * 0.72, 2, 95, [
        [0, 'rgba(186,230,253,0.16)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      for (let i = 0; i < 120; i++) {
        const x = rand() * (W + 40) - 20;
        const y = rand() * H;
        const len = 10 + rand() * 28;
        const a = 0.12 + rand() * 0.34;
        const g = ctx.createLinearGradient(x, y, x - len * 0.18, y + len);
        g.addColorStop(0, 'rgba(186,230,253,0)');
        g.addColorStop(0.7, `rgba(224,242,254,${a.toFixed(2)})`);
        g.addColorStop(1, `rgba(255,255,255,${(a * 0.6).toFixed(2)})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 0.6 + rand() * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.18, y + len);
        ctx.stroke();
      }
      ctx.restore();
      break;

    case 'storm':
      fillGrad([[0, '#040710'], [0.42, '#131d30'], [0.76, '#26344a'], [1, '#09101c']]);
      radialBloom(ctx, W * 0.54, H * 0.28, 6, 130, [
        [0, 'rgba(186,230,253,0.42)'],
        [0.4, 'rgba(56,189,248,0.18)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.25, H * 0.2, 100, 32, '100,116,139', '15,23,42', 0.84, rand, 22);
      softCloudBank(ctx, W * 0.72, H * 0.16, 110, 30, '148,163,184', '15,23,42', 0.82, rand, 22);
      drawRealisticBolt(ctx, W * 0.55, 16, W * 0.49, 104, rand, 1.9, 3);
      fbmRidge(ctx, 112, 22, 0.014, seed, '#1e293b', '#05080f');
      break;

    case 'clouds':
      fillGrad([[0, '#0c4a82'], [0.42, '#3b82b8'], [0.78, '#93c5e8'], [1, '#dcebf7']]);
      radialBloom(ctx, W * 0.76, H * 0.2, 3, 110, [
        [0, 'rgba(255,251,235,0.72)'],
        [0.35, 'rgba(254,243,199,0.28)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.22, H * 0.48, 86, 26, '255,255,255', '186,214,242', 0.88, rand, 20);
      softCloudBank(ctx, W * 0.68, H * 0.4, 92, 28, '255,252,245', '175,208,238', 0.85, rand, 20);
      softCloudBank(ctx, W * 0.48, H * 0.82, 130, 32, '255,255,255', '203,225,245', 0.94, rand, 24);
      break;

    case 'spring':
      fillGrad([[0, '#1e6b9e'], [0.42, '#7db6db'], [0.72, '#e2c5d3'], [1, '#f4d9e4']]);
      radialBloom(ctx, W * 0.75, H * 0.24, 3, 120, [
        [0, 'rgba(255,250,240,0.72)'],
        [1, 'rgba(255,220,235,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.22, H * 0.28, 70, 20, '255,245,250', '244,195,215', 0.55, rand, 14);
      // Soft out-of-focus cherry blossom petals
      for (let i = 0; i < 36; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1.6 + rand() * 4.5;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        const g = ctx.createRadialGradient(0, 0, 0.2, 0, 0, r * 1.4);
        g.addColorStop(0, `rgba(255,241,245,${(0.45 + rand() * 0.5).toFixed(2)})`);
        g.addColorStop(0.55, `rgba(244,143,177,${(0.35 + rand() * 0.4).toFixed(2)})`);
        g.addColorStop(1, 'rgba(244,143,177,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.4, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;

    case 'summer':
      fillGrad([[0, '#075296'], [0.46, '#2688c9'], [0.8, '#87cbed'], [1, '#e8e2c5']]);
      radialBloom(ctx, W * 0.78, H * 0.2, 4, 150, [
        [0, 'rgba(255,253,240,0.98)'],
        [0.14, 'rgba(254,240,138,0.68)'],
        [0.45, 'rgba(251,191,36,0.22)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.24, H * 0.68, 90, 18, '255,255,255', '200,226,245', 0.45, rand, 16);
      // Warm lens flare specks
      for (let i = 0; i < 6; i++) {
        drawOpticalBokeh(ctx, W * (0.78 - i * 0.12), H * (0.2 + i * 0.11), 6 + i * 4, '254,240,138', 0.24 - i * 0.02);
      }
      break;

    case 'autumn':
      fillGrad([[0, '#2a150b'], [0.42, '#692d10'], [0.76, '#b85c1f'], [1, '#4a1d08']]);
      radialBloom(ctx, W * 0.62, H * 0.3, 4, 130, [
        [0, 'rgba(254,215,170,0.65)'],
        [0.5, 'rgba(234,88,12,0.25)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 94, 24, 0.014, seed, '#7c2d12', '#271005', 'rgba(251,146,60,0.28)');
      for (let i = 0; i < 34; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1.8 + rand() * 5.2;
        const col = i % 3 === 0 ? '234,88,12' : i % 3 === 1 ? '245,158,11' : '185,28,28';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        const g = ctx.createRadialGradient(0, 0, 0.2, 0, 0, r * 1.4);
        g.addColorStop(0, `rgba(254,240,138,0.62)`);
        g.addColorStop(0.55, `rgba(${col},0.72)`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.45, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;

    case 'fog':
      fillGrad([[0, '#1e293b'], [0.42, '#475569'], [0.74, '#94a3b8'], [1, '#cbd5e1']]);
      radialBloom(ctx, W * 0.45, H * 0.28, 4, 150, [
        [0, 'rgba(248,250,252,0.45)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 74, 24, 0.012, seed, '#64748b', '#334155', 'rgba(226,232,240,0.62)');
      softCloudBank(ctx, W * 0.3, H * 0.65, 110, 26, '241,245,249', '148,163,184', 0.65, rand, 18);
      fbmRidge(ctx, 102, 18, 0.018, seed + 5, '#475569', '#1e293b', 'rgba(241,245,249,0.5)');
      softCloudBank(ctx, W * 0.7, H * 0.88, 120, 24, '248,250,252', '203,213,225', 0.72, rand, 20);
      break;

    case 'wind':
      fillGrad([[0, '#07243b'], [0.5, '#0c4f7a'], [0.85, '#3b95c4'], [1, '#85c7e6']], true);
      softCloudBank(ctx, W * 0.4, H * 0.38, 120, 22, '224,242,254', '56,189,248', 0.26, rand, 18);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 24; i++) {
        const y = 8 + rand() * (H - 16);
        const sx = rand() * 80 - 20;
        const len = 100 + rand() * 200;
        const g = ctx.createLinearGradient(sx, y, sx + len, y);
        g.addColorStop(0, 'rgba(224,242,254,0)');
        g.addColorStop(0.5, `rgba(224,242,254,${(0.12 + rand() * 0.28).toFixed(2)})`);
        g.addColorStop(1, 'rgba(224,242,254,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 0.8 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.bezierCurveTo(sx + len * 0.35, y - 6 + rand() * 12, sx + len * 0.7, y - 6 + rand() * 12, sx + len, y - 2 + rand() * 4);
        ctx.stroke();
      }
      ctx.restore();
      break;

    case 'waves':
      fillGrad([[0, '#051e34'], [0.4, '#0c4f78'], [0.6, '#0d6f9e'], [1, '#041f30']]);
      radialBloom(ctx, W * 0.65, H * 0.28, 2, 110, [
        [0, 'rgba(224,242,254,0.45)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 64, 10, 0.025, seed, '#0ea5e9', '#0369a1', 'rgba(186,230,253,0.45)', 3);
      fbmRidge(ctx, 84, 14, 0.032, seed + 4, '#0284c7', '#075985', 'rgba(224,242,254,0.35)', 4);
      fbmRidge(ctx, 104, 16, 0.04, seed + 9, '#0369a1', '#04253a', 'rgba(255,255,255,0.28)', 4);
      drawWaterShimmer(ctx, 62, W * 0.65, '224,242,254', rand, 0.72);
      break;

    case 'bubbles':
      fillGrad([[0, '#06263d'], [0.5, '#0c4a6e'], [1, '#1e3a8a']], true);
      radialBloom(ctx, W * 0.5, H * 0.12, 4, 160, [
        [0, 'rgba(125,211,252,0.38)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let i = 0; i < 20; i++) {
        const x = 18 + rand() * (W - 36);
        const y = 14 + rand() * (H - 28);
        const r = 4 + rand() * 18;
        drawOpticalBokeh(ctx, x, y, r, i % 3 === 0 ? '165,243,252' : i % 3 === 1 ? '216,180,254' : '255,255,255', 0.48);
        // Tiny specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(x - r * 0.34, y - r * 0.34, Math.max(0.7, r * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
      break;

    case 'fireflies':
      fillGrad([[0, '#020b09'], [0.5, '#06241b'], [1, '#02120d']]);
      radialBloom(ctx, W * 0.48, H * 0.55, 6, 150, [
        [0, 'rgba(16,185,129,0.22)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      drawRealisticConiferBand(ctx, 118, 42, 16, 48, '#02140e', rand);
      for (let i = 0; i < 34; i++) {
        const x = 10 + rand() * (W - 20);
        const y = 16 + rand() * (H - 26);
        const r = 3 + rand() * 14;
        const rgb = i % 4 === 0 ? '110,231,183' : '254,240,138';
        radialBloom(ctx, x, y, 0.3, r, [
          [0, `rgba(255,255,255,0.95)`],
          [0.2, `rgba(${rgb},0.75)`],
          [0.55, `rgba(${rgb},0.18)`],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
      }
      break;

    case 'meteors':
      fillGrad([[0, '#02040a'], [0.55, '#0d1033'], [1, '#060a18']], true);
      drawStarfield(ctx, 120, rand, H * 0.9);
      for (const [x, y, len] of [[108, 38, 92], [238, 30, 108], [178, 82, 74]]) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createLinearGradient(x, y, x - len, y + len * 0.42);
        g.addColorStop(0, 'rgba(255,255,255,0.98)');
        g.addColorStop(0.22, 'rgba(125,211,252,0.58)');
        g.addColorStop(0.7, 'rgba(99,102,241,0.16)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len, y + len * 0.42);
        ctx.stroke();
        radialBloom(ctx, x, y, 0.4, 9, [
          [0, 'rgba(255,255,255,1)'],
          [0.4, 'rgba(186,230,253,0.48)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        ctx.restore();
      }
      fbmRidge(ctx, 118, 16, 0.014, seed, '#0b1224', '#020409');
      break;

    case 'dawn':
      fillGrad([[0, '#102a52'], [0.35, '#4c6fa3'], [0.64, '#e09a7e'], [0.85, '#fbd19b'], [1, '#261e29']]);
      radialBloom(ctx, W * 0.52, H * 0.86, 4, 150, [
        [0, 'rgba(255,250,232,0.96)'],
        [0.24, 'rgba(253,186,116,0.68)'],
        [0.62, 'rgba(244,114,182,0.22)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.3, H * 0.56, 85, 12, '255,228,196', '156,110,130', 0.42, rand, 14);
      fbmRidge(ctx, 110, 18, 0.012, seed, '#3d2a3d', '#140f1a');
      break;

    case 'dusk':
      fillGrad([[0, '#0f102e'], [0.36, '#3a1c5c'], [0.68, '#9b2c6c'], [0.9, '#ec7c45'], [1, '#24101e']]);
      drawStarfield(ctx, 45, rand, H * 0.46, 0.3);
      radialBloom(ctx, W * 0.65, H * 0.88, 6, 150, [
        [0, 'rgba(254,215,170,0.82)'],
        [0.35, 'rgba(249,115,22,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.44, H * 0.62, 105, 14, '251,146,60', '88,28,135', 0.42, rand, 16);
      fbmRidge(ctx, 112, 16, 0.014, seed, '#27132a', '#0c0612');
      break;

    case 'frost':
      fillGrad([[0, '#0a2d48'], [0.46, '#26698f'], [0.8, '#87c5e3'], [1, '#dceff8']], true);
      radialBloom(ctx, W * 0.2, H * 0.16, 2, 140, [
        [0, 'rgba(255,255,255,0.6)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let i = 0; i < 65; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1 + rand() * 8;
        radialBloom(ctx, x, y, 0.1, r, [
          [0, `rgba(255,255,255,${(0.18 + rand() * 0.35).toFixed(2)})`],
          [1, 'rgba(186,230,253,0)'],
        ], 'screen');
      }
      // Subtle frosted corner crystalline haze
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = 'rgba(240,249,255,0.34)';
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 28; i++) {
        const cx = rand() < 0.5 ? rand() * 70 : W - rand() * 70;
        const cy = rand() * H;
        const a = rand() * Math.PI * 2;
        const len = 8 + rand() * 18;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.stroke();
      }
      ctx.restore();
      break;

    case 'ripples':
      fillGrad([[0, '#041724'], [0.45, '#083a52'], [1, '#03131e']]);
      radialBloom(ctx, W * 0.42, H * 0.36, 4, 150, [
        [0, 'rgba(56,189,248,0.28)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const [cx, cy, maxR] of [[104, 62, 62], [228, 52, 48], [164, 98, 40]]) {
        for (let r = 6; r < maxR; r += 8.5) {
          const alpha = 0.52 * Math.pow(1 - r / maxR, 1.3);
          ctx.strokeStyle = `rgba(186,230,253,${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      break;

    case 'sunrays':
      fillGrad([[0, '#053a6e'], [0.55, '#1975b0'], [1, '#6fbde3']]);
      radialBloom(ctx, W * 0.9, H * 0.08, 4, 150, [
        [0, 'rgba(255,252,230,0.92)'],
        [0.4, 'rgba(253,224,71,0.34)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 8; i++) {
        const g = ctx.createLinearGradient(W * 0.92, -10, W * (0.05 + i * 0.14), H + 10);
        g.addColorStop(0, `rgba(254,249,195,${(0.16 + rand() * 0.22).toFixed(2)})`);
        g.addColorStop(0.6, `rgba(254,240,138,${(0.06 + rand() * 0.08).toFixed(2)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(W * 0.92, -10);
        ctx.lineTo(W * (0.1 + i * 0.13), H + 10);
        ctx.lineTo(W * (0.0 + i * 0.13), H + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      break;

    case 'spectrum':
      fillGrad([[0, '#0c1021'], [1, '#12182d']], true);
      for (const [cx, cy, rgb] of [
        [0.12, 0.4, '236,72,153'],
        [0.34, 0.55, '245,158,11'],
        [0.54, 0.42, '16,185,129'],
        [0.74, 0.56, '14,165,233'],
        [0.9, 0.36, '139,92,246'],
      ] as const) {
        radialBloom(ctx, W * cx, H * cy, 6, 125, [
          [0, `rgba(${rgb},0.56)`],
          [0.6, `rgba(${rgb},0.16)`],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
      }
      break;

    case 'leaves':
      fillGrad([[0, '#041f12'], [0.5, '#0d4a2b'], [1, '#19693d']], true);
      radialBloom(ctx, W * 0.72, H * 0.18, 4, 150, [
        [0, 'rgba(190,242,100,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let i = 0; i < 42; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 4 + rand() * 14;
        const col = i % 3 === 0 ? '34,197,94' : i % 3 === 1 ? '16,185,129' : '163,230,53';
        drawOpticalBokeh(ctx, x, y, r, col, 0.38);
      }
      break;

    case 'eclipse':
      fillGrad([[0, '#01030a'], [0.55, '#070b18'], [1, '#02040a']]);
      drawStarfield(ctx, 90, rand);
      {
        const cx = W * 0.5, cy = H * 0.5, r = 27;
        radialBloom(ctx, cx, cy, r * 0.85, r * 3.1, [
          [0, 'rgba(255,253,240,0.96)'],
          [0.16, 'rgba(253,224,71,0.58)'],
          [0.42, 'rgba(234,88,12,0.18)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        // Subtle equatorial corona streaks
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.18);
        radialBloom(ctx, 0, 0, r * 0.6, r * 3.8, [
          [0, 'rgba(255,255,255,0.42)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        ctx.restore();
        ctx.fillStyle = '#02040a';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        // Diamond ring glint
        radialBloom(ctx, cx + r * 0.72, cy - r * 0.68, 0.4, 15, [
          [0, 'rgba(255,255,255,1)'],
          [0.25, 'rgba(254,240,138,0.8)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
      }
      break;

    case 'galaxy':
      fillGrad([[0, '#010309'], [0.5, '#090e26'], [1, '#02040a']], true);
      drawStarfield(ctx, 130, rand);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.3);
      ctx.scale(1, 0.42);
      radialBloom(ctx, 0, 0, 2, 130, [
        [0, 'rgba(255,251,235,0.98)'],
        [0.16, 'rgba(244,114,182,0.52)'],
        [0.4, 'rgba(99,102,241,0.34)'],
        [0.72, 'rgba(14,165,233,0.16)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let arm = 0; arm < 3; arm++) {
        for (let i = 0; i < 85; i++) {
          const frac = i / 85;
          const ang = frac * 5.2 + (arm * Math.PI * 2) / 3 + (rand() - 0.5) * 0.45;
          const rad = frac * 118 + (rand() - 0.5) * 14;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          ctx.fillStyle =
            i % 4 === 0
              ? 'rgba(125,211,252,0.75)'
              : i % 3 === 0
              ? 'rgba(244,114,182,0.7)'
              : 'rgba(255,248,230,0.85)';
          ctx.beginPath();
          ctx.arc(px, py, 0.6 + rand() * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      break;

    case 'lightning':
      fillGrad([[0, '#040610'], [0.48, '#0f1a30'], [0.85, '#1d2d4a'], [1, '#080e1c']]);
      radialBloom(ctx, W * 0.44, H * 0.18, 4, 130, [
        [0, 'rgba(224,242,254,0.62)'],
        [0.45, 'rgba(56,189,248,0.22)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.44, H * 0.12, 130, 26, '148,163,184', '15,23,42', 0.8, rand, 24);
      drawRealisticBolt(ctx, W * 0.42, 0, W * 0.48, H, rand, 2.3, 4);
      drawRealisticBolt(ctx, W * 0.42, 18, W * 0.25, 92, rand, 1.1, 1);
      break;

    case 'rain_glass':
      fillGrad([[0, '#081021'], [0.5, '#16243d'], [1, '#0b1526']]);
      // Soft out-of-focus city street lights behind glass
      for (const [x, y, r, rgb] of [
        [46, 48, 30, '251,191,36'],
        [114, 72, 26, '249,115,22'],
        [168, 44, 34, '56,189,248'],
        [226, 76, 28, '244,114,182'],
        [278, 38, 26, '253,224,71'],
      ] as const) {
        drawOpticalBokeh(ctx, x, y, r, rgb, 0.56);
      }
      // Realistic rain droplets with wet streaks
      for (let i = 0; i < 42; i++) {
        const x = 10 + rand() * (W - 20);
        const y = 8 + rand() * (H - 16);
        const r = 1.0 + rand() * 3.0;
        const streak = 6 + rand() * 26;
        const g = ctx.createLinearGradient(x, y - r, x, y - r - streak);
        g.addColorStop(0, 'rgba(224,242,254,0.38)');
        g.addColorStop(1, 'rgba(224,242,254,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = r * 0.7;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, y - r - streak); ctx.stroke();
        radialBloom(ctx, x, y, 0.1, r * 1.4, [
          [0, 'rgba(255,255,255,0.85)'],
          [0.45, 'rgba(186,230,253,0.45)'],
          [1, 'rgba(0,0,0,0)'],
        ]);
      }
      break;

    case 'embers':
      fillGrad([[0, '#070303'], [0.55, '#2b0904'], [0.85, '#6b1a07'], [1, '#c2410c']]);
      radialBloom(ctx, W * 0.5, H * 0.98, 10, 175, [
        [0, 'rgba(251,146,60,0.85)'],
        [0.45, 'rgba(234,88,12,0.38)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let i = 0; i < 65; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1 + rand() * 5.2;
        radialBloom(ctx, x, y, 0.2, r * 1.6, [
          [0, 'rgba(255,251,235,0.98)'],
          [0.25, 'rgba(251,146,60,0.75)'],
          [0.65, 'rgba(234,88,12,0.22)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
      }
      break;

    case 'lanterns':
      fillGrad([[0, '#050717'], [0.55, '#131336'], [0.88, '#2d1834'], [1, '#100c1f']]);
      drawStarfield(ctx, 50, rand, H * 0.6);
      // Warm distant glow on horizon
      radialBloom(ctx, W * 0.5, H * 0.96, 8, 150, [
        [0, 'rgba(249,115,22,0.28)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (const [x, y, s] of [
        [34, 86, 5], [76, 48, 8], [118, 82, 6], [158, 52, 11],
        [204, 34, 7.5], [244, 68, 9], [284, 42, 6], [136, 22, 4.5],
      ]) {
        radialBloom(ctx, x, y + s * 0.1, 0.5, s * 2.8, [
          [0, 'rgba(254,240,138,0.88)'],
          [0.3, 'rgba(249,115,22,0.34)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        const lg = ctx.createLinearGradient(x, y - s * 0.7, x, y + s * 0.65);
        lg.addColorStop(0, '#fb923c');
        lg.addColorStop(0.55, '#fde047');
        lg.addColorStop(1, '#fffbeb');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.56, s * 0.74, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;

    case 'aurora_curtain':
      fillGrad([[0, '#020916'], [0.55, '#051f33'], [1, '#020c18']]);
      drawStarfield(ctx, 75, rand, H * 0.7);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 42; i++) {
        const x = (i / 41) * W;
        const wave = Math.sin(i * 0.32) * 14 + Math.cos(i * 0.16) * 8;
        const cy = 50 + wave;
        const rx = 20 + Math.sin(i * 0.7) * 6;
        const ry = 42 + Math.cos(i * 0.5) * 8;
        ctx.save();
        ctx.translate(x, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
        g.addColorStop(0, 'rgba(52,211,153,0.42)');
        g.addColorStop(0.5, 'rgba(16,185,129,0.20)');
        g.addColorStop(0.82, 'rgba(139,92,246,0.10)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      fbmRidge(ctx, 108, 22, 0.014, seed, '#0b1829', '#02060d');
      drawRealisticConiferBand(ctx, 122, 44, 10, 26, '#02070e', rand);
      break;

    case 'dandelion':
      fillGrad([[0, '#0f4c75'], [0.42, '#3e84b8'], [0.76, '#b8d0d6'], [1, '#e8d7b5']], true);
      radialBloom(ctx, W * 0.82, H * 0.22, 6, 150, [
        [0, 'rgba(255,252,238,0.88)'],
        [0.35, 'rgba(254,240,138,0.34)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.26, H * 0.78, 120, 20, '255,250,240', '165,195,212', 0.38, rand, 18);
      for (let i = 0; i < 24; i++) {
        const cx = 14 + rand() * (W - 28);
        const cy = 12 + rand() * (H - 24);
        const sz = 2.5 + rand() * 8;
        const depth = Math.min(1, sz / 10);
        radialBloom(ctx, cx, cy, 0.2, sz * 1.4, [
          [0, `rgba(255,255,255,${(0.62 * depth + 0.22).toFixed(2)})`],
          [0.45, `rgba(254,249,235,${(0.26 * depth).toFixed(2)})`],
          [1, 'rgba(255,255,255,0)'],
        ], 'screen');
        if (depth > 0.45) {
          ctx.strokeStyle = `rgba(255,255,255,${(0.42 * depth).toFixed(2)})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - sz * 0.9, cy + sz * 0.85); ctx.stroke();
        }
      }
      break;

    case 'birds':
      fillGrad([[0, '#1d568c'], [0.44, '#5fa1cb'], [0.76, '#edb889'], [0.92, '#d97a4a'], [1, '#3b2420']]);
      radialBloom(ctx, W * 0.52, H * 0.86, 4, 130, [
        [0, 'rgba(255,244,214,0.88)'],
        [0.4, 'rgba(251,146,60,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.26, H * 0.58, 95, 14, '255,228,196', '160,120,110', 0.36, rand, 16);
      fbmRidge(ctx, 114, 16, 0.014, seed, '#2c1d22', '#0f0b0e');
      ctx.save();
      ctx.strokeStyle = 'rgba(28,25,35,0.82)';
      ctx.lineCap = 'round';
      for (const [x, y, s] of [[52, 44, 5.5], [88, 34, 6], [128, 48, 7], [168, 38, 6], [212, 52, 5.2], [250, 36, 4.5], [96, 62, 4.2]]) {
        ctx.lineWidth = Math.max(1.0, s * 0.22);
        ctx.beginPath();
        ctx.moveTo(x - s * 1.4, y + s * 0.2);
        ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x, y);
        ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.6, x + s * 1.4, y + s * 0.2);
        ctx.stroke();
      }
      ctx.restore();
      break;

    case 'caustics':
      fillGrad([[0, '#0992a8'], [0.46, '#0b5d78'], [1, '#042333']]);
      radialBloom(ctx, W * 0.45, 0, 10, 160, [
        [0, 'rgba(186,250,255,0.58)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 10; i++) {
        const rx = rand() * W;
        const g = ctx.createLinearGradient(rx, 0, rx + (rand() - 0.5) * 70, H);
        g.addColorStop(0, 'rgba(165,243,252,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(rx - 8, 0); ctx.lineTo(rx + 12, 0);
        ctx.lineTo(rx + 42, H); ctx.lineTo(rx - 22, H);
        ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 28; i++) {
        const x = rand() * W;
        const y = 20 + rand() * H;
        drawOpticalBokeh(ctx, x, y, 14 + rand() * 24, '103,232,249', 0.24);
      }
      ctx.restore();
      break;

    case 'waterfall':
      fillGrad([[0, '#0f2f2b'], [0.42, '#1d5669'], [0.76, '#5ca8c4'], [1, '#c6e8f2']]);
      fbmRidge(ctx, 48, 22, 0.022, seed, '#1f4037', '#0b2224');
      // Misty canyon sides
      ctx.fillStyle = '#0c2426';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(94, 0); ctx.lineTo(108, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 96, 0); ctx.lineTo(W - 112, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      // Multi-stream silky long-exposure waterfall
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 36; i++) {
        const x = 104 + rand() * 112;
        const g = ctx.createLinearGradient(x, 10, x, H);
        g.addColorStop(0, `rgba(240,249,255,${(0.24 + rand() * 0.36).toFixed(2)})`);
        g.addColorStop(0.7, `rgba(186,230,253,${(0.16 + rand() * 0.28).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,255,255,0.0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.0 + rand() * 4.5;
        ctx.beginPath();
        ctx.moveTo(x, 8);
        ctx.quadraticCurveTo(x + (rand() - 0.5) * 6, H * 0.55, x + (rand() - 0.5) * 8, H);
        ctx.stroke();
      }
      ctx.restore();
      softCloudBank(ctx, W * 0.5, H * 0.94, 95, 22, '255,255,255', '186,230,253', 0.85, rand, 18);
      break;

    case 'mountains':
      fillGrad([[0, '#1e4b7a'], [0.42, '#6ca0cc'], [0.7, '#e8c4a0'], [0.85, '#1e293b'], [1, '#0c1320']]);
      radialBloom(ctx, W * 0.72, H * 0.32, 3, 100, [
        [0, 'rgba(255,250,232,0.92)'],
        [0.35, 'rgba(251,191,36,0.34)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 64, 42, 0.016, seed, '#94a3b8', '#334155', 'rgba(226,232,240,0.48)', 6);
      fbmRidge(ctx, 84, 38, 0.02, seed + 7, '#475569', '#1e293b', 'rgba(251,191,150,0.22)', 6);
      fbmRidge(ctx, 108, 28, 0.026, seed + 13, '#1e293b', '#090e1a', undefined, 5);
      softCloudBank(ctx, W * 0.42, H * 0.76, 130, 14, '241,245,249', '100,116,139', 0.25, rand, 18);
      break;

    case 'lake':
      fillGrad([[0, '#0a162c'], [0.32, '#1d3c6e'], [0.48, '#5e81ab'], [0.5, '#0b2540'], [1, '#030d18']]);
      radialBloom(ctx, W * 0.5, H * 0.42, 2, 85, [
        [0, 'rgba(255,248,220,0.92)'],
        [0.3, 'rgba(253,224,71,0.35)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      // Horizon mountain ridge (upper)
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, 64); ctx.clip();
      fbmRidge(ctx, 56, 36, 0.018, seed, '#1e3a5f', '#071121', 'rgba(147,197,253,0.26)', 6);
      ctx.restore();
      // Mirror reflection below horizon
      ctx.save();
      ctx.translate(0, 128); ctx.scale(1, -1); ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.rect(0, 64, W, 64); ctx.clip();
      fbmRidge(ctx, 56, 36, 0.018, seed, '#1e3a5f', '#071121', undefined, 6);
      ctx.restore();
      drawWaterShimmer(ctx, 64, W * 0.5, '254,240,138', rand, 0.85);
      break;

    case 'fireworks':
      fillGrad([[0, '#02040d'], [0.65, '#0c1630'], [1, '#050a16']]);
      drawStarfield(ctx, 55, rand, H * 0.7);
      for (const [cx, cy, rgb, rMax] of [
        [86, 46, '244,114,182', 42],
        [218, 40, '56,189,248', 46],
        [152, 74, '251,191,36', 38],
      ] as const) {
        radialBloom(ctx, cx, cy, 1, rMax * 1.15, [
          [0, 'rgba(255,255,255,0.92)'],
          [0.2, `rgba(${rgb},0.48)`],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let k = 0; k < 34; k++) {
          const a = (k * Math.PI * 2) / 34 + (rand() - 0.5) * 0.14;
          const l = (0.35 + rand() * 0.65) * rMax;
          const ex = cx + Math.cos(a) * l;
          const ey = cy + Math.sin(a) * l + (l * l) * 0.008;
          const g = ctx.createLinearGradient(cx, cy, ex, ey);
          g.addColorStop(0, `rgba(${rgb},0)`);
          g.addColorStop(0.65, `rgba(${rgb},0.65)`);
          g.addColorStop(1, 'rgba(255,255,255,0.95)');
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.05;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
        }
        ctx.restore();
      }
      fbmRidge(ctx, 118, 12, 0.04, seed, '#091121', '#02040a');
      break;

    case 'bokeh':
      fillGrad([[0, '#04060f'], [0.52, '#100e26'], [1, '#050812']], true);
      radialBloom(ctx, W * 0.24, H * 0.45, 8, 130, [
        [0, 'rgba(251,146,60,0.22)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      radialBloom(ctx, W * 0.74, H * 0.52, 8, 130, [
        [0, 'rgba(56,189,248,0.24)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      for (let i = 0; i < 28; i++) {
        const bx = rand() * W;
        const by = rand() * H;
        const br = 8 + Math.pow(rand(), 1.5) * 34;
        const pal = ['251,191,36', '249,115,22', '56,189,248', '244,114,182', '167,139,250', '52,211,153', '254,240,138'];
        drawOpticalBokeh(ctx, bx, by, br, pal[i % pal.length], 0.26 + rand() * 0.34);
      }
      break;

    case 'forest':
      fillGrad([[0, '#0d2621'], [0.38, '#1e4d40'], [0.68, '#4a7c6d'], [1, '#061814']]);
      radialBloom(ctx, W * 0.52, H * 0.3, 4, 130, [
        [0, 'rgba(209,250,229,0.52)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      drawRealisticConiferBand(ctx, 76, 58, 12, 34, '#214d40', rand);
      softCloudBank(ctx, W * 0.45, H * 0.62, 130, 14, '209,250,229', '52,110,92', 0.36, rand, 18);
      drawRealisticConiferBand(ctx, 98, 52, 16, 42, '#103329', rand);
      softCloudBank(ctx, W * 0.6, H * 0.84, 120, 12, '167,243,208', '16,58,46', 0.25, rand, 16);
      drawRealisticConiferBand(ctx, 124, 46, 18, 48, '#041410', rand);
      break;

    case 'desert':
      fillGrad([[0, '#1f5c94'], [0.38, '#87b5d4'], [0.62, '#f2c18a'], [0.78, '#d98a42'], [1, '#5c2809']]);
      radialBloom(ctx, W * 0.68, H * 0.38, 3, 95, [
        [0, 'rgba(255,250,232,0.92)'],
        [0.32, 'rgba(251,191,36,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      // Layered sunlit wind-sculpted dunes
      fbmRidge(ctx, 78, 22, 0.009, seed, '#e8a256', '#9a4f16', 'rgba(254,215,170,0.35)', 3);
      fbmRidge(ctx, 96, 26, 0.011, seed + 5, '#c96f24', '#6e3009', undefined, 3);
      fbmRidge(ctx, 114, 20, 0.014, seed + 11, '#8c3f11', '#3b1804', undefined, 3);
      break;

    case 'moonlight':
      fillGrad([[0, '#02040a'], [0.55, '#0b1629'], [1, '#182840']]);
      drawStarfield(ctx, 90, rand, H * 0.85);
      {
        const cx = 216, cy = 44, r = 21;
        radialBloom(ctx, cx, cy, r * 0.8, r * 3.4, [
          [0, 'rgba(241,245,249,0.58)'],
          [0.35, 'rgba(148,163,184,0.22)'],
          [1, 'rgba(0,0,0,0)'],
        ], 'screen');
        const mg = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, r);
        mg.addColorStop(0, '#f8fafc');
        mg.addColorStop(0.7, '#cbd5e1');
        mg.addColorStop(1, '#64748b');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        // Realistic maria craters
        ctx.fillStyle = 'rgba(71,85,105,0.28)';
        for (const [dx, dy, cr] of [[-6, -4, 6.5], [4, 5, 5], [-2, 8, 3.5], [7, -6, 3.2]]) {
          ctx.beginPath(); ctx.arc(cx + dx, cy + dy, cr, 0, Math.PI * 2); ctx.fill();
        }
        softCloudBank(ctx, 118, 76, 86, 18, '148,163,184', '15,23,42', 0.44, rand, 18);
        fbmRidge(ctx, 112, 22, 0.015, seed, '#1e293b', '#040810');
      }
      break;

    case 'volcano':
      fillGrad([[0, '#07040a'], [0.46, '#2d0c0e'], [0.76, '#7c200f'], [1, '#1a0605']]);
      radialBloom(ctx, W * 0.48, 36, 4, 105, [
        [0, 'rgba(254,215,170,0.82)'],
        [0.35, 'rgba(234,88,12,0.52)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.48, 18, 86, 20, '120,75,65', '25,12,15', 0.65, rand, 18);
      // Natural volcanic cone silhouette
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) {
        const dx = Math.abs(x - 154);
        const cone = 112 - Math.max(0, 74 - Math.pow(dx, 1.04) * 0.72);
        const jag = (fbm1(x * 0.03, seed, 4) - 0.5) * 14;
        ctx.lineTo(x, Math.max(36, cone + jag));
      }
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = '#140809'; ctx.fill();
      // Glowing molten fissures
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const tx of [122, 146, 172, 194]) {
        const g = ctx.createLinearGradient(154, 42, tx, H);
        g.addColorStop(0, 'rgba(254,240,138,0.95)');
        g.addColorStop(0.45, 'rgba(249,115,22,0.72)');
        g.addColorStop(1, 'rgba(185,28,28,0.2)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(154 + (rand() - 0.5) * 8, 42);
        ctx.quadraticCurveTo((154 + tx) / 2 + (rand() - 0.5) * 14, 82, tx, H);
        ctx.stroke();
      }
      ctx.restore();
      break;

    case 'canyon':
      fillGrad([[0, '#145891'], [0.42, '#78aad0'], [0.64, '#efab78'], [0.85, '#c25b2a'], [1, '#4a1b0a']]);
      radialBloom(ctx, W * 0.52, H * 0.44, 4, 120, [
        [0, 'rgba(255,244,214,0.72)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      fbmRidge(ctx, 74, 30, 0.018, seed, '#c2410c', '#7c2d12', 'rgba(253,186,116,0.34)', 4);
      fbmRidge(ctx, 96, 26, 0.022, seed + 6, '#9a3412', '#431407', undefined, 4);
      fbmRidge(ctx, 114, 20, 0.028, seed + 12, '#5c1f0c', '#240b04', undefined, 4);
      break;

    case 'coral':
      fillGrad([[0, '#0faec2'], [0.36, '#0a6f8c'], [0.76, '#06334a'], [1, '#031724']]);
      radialBloom(ctx, W * 0.48, 0, 8, 160, [
        [0, 'rgba(207,250,254,0.68)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 6; i++) {
        const rx = 20 + i * 54;
        const g = ctx.createLinearGradient(rx, 0, rx + 24, H);
        g.addColorStop(0, 'rgba(165,243,252,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(rx - 8, 0); ctx.lineTo(rx + 14, 0);
        ctx.lineTo(rx + 46, H); ctx.lineTo(rx - 14, H);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      fbmRidge(ctx, 112, 22, 0.036, seed, '#0f5c5c', '#031e24', 'rgba(45,212,191,0.18)', 5);
      for (let i = 0; i < 24; i++) {
        drawOpticalBokeh(ctx, rand() * W, 18 + rand() * 84, 1.5 + rand() * 4.5, '207,250,254', 0.45);
      }
      break;

    case 'milkyway':
      fillGrad([[0, '#010308'], [0.46, '#070e22'], [0.85, '#0b1224'], [1, '#02040a']]);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.48);
      ctx.rotate(-0.32);
      ctx.scale(1, 0.28);
      radialBloom(ctx, 0, 0, 2, 185, [
        [0, 'rgba(255,240,200,0.68)'],
        [0.24, 'rgba(192,132,252,0.42)'],
        [0.52, 'rgba(99,102,241,0.28)'],
        [0.8, 'rgba(14,165,233,0.12)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      ctx.restore();
      drawStarfield(ctx, 220, rand, H, 0.26);
      fbmRidge(ctx, 112, 20, 0.014, seed, '#070d1c', '#010205');
      break;

    case 'bamboo':
      fillGrad([[0, '#0d3f31'], [0.48, '#17664c'], [0.85, '#092e22'], [1, '#03140e']]);
      radialBloom(ctx, W * 0.54, H * 0.14, 4, 150, [
        [0, 'rgba(217,249,157,0.42)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      // Depth-layered bamboo stalks
      for (const layer of [
        { count: 16, col: 'rgba(16,80,58,0.65)', lw: 3, hi: 'rgba(187,247,208,0.12)' },
        { count: 10, col: 'rgba(6,55,39,0.9)', lw: 5.5, hi: 'rgba(217,249,157,0.26)' },
      ]) {
        for (let i = 0; i < layer.count; i++) {
          const bx = (i / layer.count) * W + (rand() - 0.5) * 18;
          const lean = (rand() - 0.5) * 12;
          ctx.strokeStyle = layer.col;
          ctx.lineWidth = layer.lw + rand() * 2;
          ctx.beginPath(); ctx.moveTo(bx, H); ctx.lineTo(bx + lean, 0); ctx.stroke();
          ctx.strokeStyle = layer.hi;
          ctx.lineWidth = 1;
          for (let y = 18; y < H; y += 22 + rand() * 12) {
            const t = 1 - y / H;
            const nx = bx + lean * t;
            ctx.beginPath(); ctx.moveTo(nx - layer.lw * 0.6, y); ctx.lineTo(nx + layer.lw * 0.6, y); ctx.stroke();
          }
        }
      }
      break;

    case 'thundercloud':
      fillGrad([[0, '#090f1d'], [0.45, '#192438'], [0.78, '#2d3f58'], [1, '#0d1524']]);
      radialBloom(ctx, W * 0.5, H * 0.24, 6, 125, [
        [0, 'rgba(224,242,254,0.52)'],
        [0.45, 'rgba(56,189,248,0.18)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.26, H * 0.24, 110, 34, '100,116,139', '15,23,42', 0.88, rand, 24);
      softCloudBank(ctx, W * 0.72, H * 0.2, 115, 36, '148,163,184', '15,23,42', 0.86, rand, 24);
      softCloudBank(ctx, W * 0.5, H * 0.44, 130, 26, '71,85,105', '15,23,42', 0.72, rand, 22);
      ctx.save();
      for (let i = 0; i < 65; i++) {
        const x = rand() * W;
        const y = 38 + rand() * (H - 38);
        ctx.strokeStyle = `rgba(186,230,253,${(0.12 + rand() * 0.24).toFixed(2)})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); ctx.stroke();
      }
      ctx.restore();
      break;

    case 'sunrise_sea':
      fillGrad([[0, '#10203a'], [0.28, '#5e4369'], [0.46, '#ea7b3e'], [0.54, '#fde3a1'], [0.56, '#4d2a20'], [1, '#071b2d']]);
      radialBloom(ctx, W * 0.5, 68, 3, 115, [
        [0, 'rgba(255,253,240,0.98)'],
        [0.2, 'rgba(253,186,116,0.72)'],
        [0.52, 'rgba(249,115,22,0.28)'],
        [1, 'rgba(0,0,0,0)'],
      ], 'screen');
      softCloudBank(ctx, W * 0.24, H * 0.34, 88, 12, '255,214,170', '110,65,90', 0.42, rand, 16);
      softCloudBank(ctx, W * 0.78, H * 0.36, 82, 12, '255,214,170', '110,65,90', 0.38, rand, 16);
      drawWaterShimmer(ctx, 70, W * 0.5, '254,230,138', rand, 0.92);
      break;
  }

  applyCinematicFinish(ctx, id === 'none' ? 0.18 : 0.34);

  const url = canvas.toDataURL('image/png');
  thumbCache.set(id, url);
  return url;
}

export function PresetThumbnail({
  id,
  className = '',
}: {
  id: BackgroundLayerId;
  accent?: string;
  accent2?: string;
  className?: string;
}) {
  const realPhoto = getRealScenePhoto(id);
  const src = useMemo(() => (realPhoto ? '' : renderThumbnailDataUrl(id)), [id, realPhoto]);
  const finalSrc = realPhoto || src;
  if (!finalSrc) return <div className={className} />;
  return (
    <img
      src={finalSrc}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      className={`w-full h-full object-cover select-none transition-transform duration-300 group-hover:scale-110 ${className}`}
      style={realPhoto ? undefined : { filter: 'contrast(1.09) saturate(1.18)' }}
    />
  );
}
