import React, { useMemo } from 'react';
import { BackgroundLayerId } from '../shared/theme';
import {
  drawBird,
  drawDetailedLeaf,
  drawDiffractionStar,
  drawIridescentBubble,
  drawLightningBolt,
  drawSakuraPetal,
  drawSixArmSnowflake,
  drawSkyLantern,
  drawVolumetricCloud,
} from './canvas/drawHelpers';

const thumbCache = new Map<BackgroundLayerId, string>();

function prng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawPine(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, w: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x + w * 0.34, baseY - h * 0.56);
  ctx.lineTo(x + w * 0.16, baseY - h * 0.56);
  ctx.lineTo(x + w * 0.52, baseY);
  ctx.lineTo(x - w * 0.52, baseY);
  ctx.lineTo(x - w * 0.16, baseY - h * 0.56);
  ctx.lineTo(x - w * 0.34, baseY - h * 0.56);
  ctx.closePath();
  ctx.fill();
}

function renderThumbnailDataUrl(id: BackgroundLayerId): string {
  if (typeof document === 'undefined') return '';
  const cached = thumbCache.get(id);
  if (cached) return cached;

  const w = 280;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rand = prng(
    id.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 7), 131)
  );

  const fillGrad = (stops: Array<[number, string]>, horiz = false) => {
    const g = horiz ? ctx.createLinearGradient(0, 0, w, h) : ctx.createLinearGradient(0, 0, 0, h);
    for (const [p, c] of stops) g.addColorStop(p, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };

  switch (id) {
    case 'none':
      fillGrad([[0, '#0f172a'], [1, '#1e293b']], true);
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.3, h * 0.5);
      ctx.lineTo(w * 0.7, h * 0.5);
      ctx.stroke();
      break;

    case 'cosmos':
      fillGrad([[0, '#020617'], [0.6, '#091533'], [1, '#030b1c']], true);
      {
        const neb = ctx.createRadialGradient(w * 0.35, h * 0.5, 4, w * 0.35, h * 0.5, w * 0.6);
        neb.addColorStop(0, 'rgba(99,102,241,0.42)');
        neb.addColorStop(0.55, 'rgba(14,165,233,0.16)');
        neb.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 60; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 0.5 + rand() * 2.2;
          if (r > 1.7) drawDiffractionStar(ctx, x, y, r * 1.15, i % 3 === 0 ? '186,230,253' : '255,255,255', 0.9);
          else {
            ctx.fillStyle = `rgba(255,255,255,${(0.35 + rand() * 0.65).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      break;

    case 'horizon':
      fillGrad([[0, '#030c1f'], [1, '#0d1b3d']], true);
      for (const [cx, cy, rw, col] of [
        [0.24, 0.25, 0.45, 'rgba(16,185,129,0.72)'],
        [0.72, 0.4, 0.5, 'rgba(139,92,246,0.72)'],
        [0.5, 0.85, 0.55, 'rgba(56,189,248,0.48)'],
      ] as const) {
        const g = ctx.createRadialGradient(w * cx, h * cy, 4, w * cx, h * cy, w * rw);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      break;

    case 'routes':
      fillGrad([[0, '#051024'], [1, '#0f274c']], true);
      {
        const pts = [[40, 82], [115, 42], [160, 56], [238, 28], [210, 84]];
        ctx.strokeStyle = 'rgba(56,189,248,0.7)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.quadraticCurveTo(90, 12, pts[2][0], pts[2][1]);
        ctx.quadraticCurveTo(205, 18, pts[3][0], pts[3][1]);
        ctx.moveTo(pts[2][0], pts[2][1]);
        ctx.quadraticCurveTo(185, 86, pts[4][0], pts[4][1]);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const [i, [x, y]] of pts.entries()) {
          drawDiffractionStar(ctx, x, y, i === 2 ? 3.2 : 2.1, i === 2 ? '251,191,36' : '56,189,248', 0.95);
        }
      }
      break;

    case 'grid':
      fillGrad([[0, '#0a1428'], [1, '#162445']], true);
      ctx.strokeStyle = 'rgba(56,189,248,0.28)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 24) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += 22) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      {
        const sg = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.72);
        sg.addColorStop(0, 'rgba(56,189,248,0)');
        sg.addColorStop(0.5, 'rgba(56,189,248,0.42)');
        sg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, h * 0.25, w, h * 0.47);
      }
      break;

    case 'snow':
      fillGrad([[0, '#10253d'], [0.6, '#274d73'], [1, '#4f7ea8']]);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = `rgba(240,249,255,${(0.28 + rand() * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 1 + rand() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 9; i++) {
        drawSixArmSnowflake(ctx, 22 + rand() * (w - 44), 16 + rand() * (h - 32), 7 + rand() * 7, rand() * Math.PI, '255,255,255', 0.92);
      }
      break;

    case 'rain':
      fillGrad([[0, '#0a1c30'], [0.6, '#1f3e5c'], [1, '#31587a']]);
      for (let i = 0; i < 55; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 14 + rand() * 22;
        ctx.strokeStyle = `rgba(186,230,253,${(0.28 + rand() * 0.48).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.25, y + len); ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = 'rgba(224,242,254,0.55)';
        ctx.beginPath(); ctx.ellipse(25 + rand() * (w - 50), h - 10 - rand() * 14, 9 + rand() * 8, 2.5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      break;

    case 'storm':
      fillGrad([[0, '#070c1c'], [0.5, '#192238'], [1, '#2c3d59']]);
      drawVolumetricCloud(ctx, 80, 20, 0.9, '100,116,139', '15,23,42', 0.65);
      drawVolumetricCloud(ctx, 195, 16, 1.0, '148,163,184', '15,23,42', 0.72);
      drawLightningBolt(ctx, [
        { x1: 155, y1: 12, x2: 140, y2: 36, w: 2.6 },
        { x1: 140, y1: 36, x2: 162, y2: 60, w: 2.2 },
        { x1: 162, y1: 60, x2: 146, y2: 96, w: 1.8 },
        { x1: 140, y1: 36, x2: 118, y2: 58, w: 1.1 },
      ], 0.95);
      break;

    case 'clouds':
      fillGrad([[0, '#0284c7'], [0.58, '#7dd3fc'], [1, '#e0f2fe']]);
      drawVolumetricCloud(ctx, 64, 42, 0.62, '255,255,255', '186,230,253', 0.92);
      drawVolumetricCloud(ctx, 185, 34, 0.72, '255,255,255', '186,230,253', 0.9);
      drawVolumetricCloud(ctx, 128, 82, 0.85, '255,255,255', '224,242,254', 0.95);
      break;

    case 'spring':
      fillGrad([[0, '#0ea5e9'], [0.55, '#bae6fd'], [1, '#fbcfe8']], true);
      for (let i = 0; i < 12; i++) {
        drawSakuraPetal(ctx, 16 + rand() * (w - 32), 14 + rand() * (h - 28), 6 + rand() * 5, rand() * Math.PI, rand() * 1.4, '244,114,182', '255,241,242', 0.92);
      }
      break;

    case 'summer':
      fillGrad([[0, '#0284c7'], [0.6, '#38bdf8'], [1, '#fde68a']]);
      {
        const sg = ctx.createRadialGradient(w * 0.78, h * 0.22, 6, w * 0.78, h * 0.22, 92);
        sg.addColorStop(0, '#fef9c3');
        sg.addColorStop(0.26, 'rgba(251,191,36,0.72)');
        sg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = `rgba(254,249,195,${(0.4 + rand() * 0.5).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(rand() * w, rand() * h, 1 + rand() * 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;

    case 'autumn':
      fillGrad([[0, '#3b1206'], [0.55, '#9a3412'], [1, '#d97706']], true);
      for (let i = 0; i < 11; i++) {
        const pal = i % 3 === 0 ? ['220,38,38', '251,146,60'] : i % 3 === 1 ? ['234,88,12', '254,240,138'] : ['217,119,6', '254,215,170'];
        drawDetailedLeaf(ctx, 18 + rand() * (w - 36), 14 + rand() * (h - 28), 7 + rand() * 5, rand() * Math.PI, rand() * 1.1, pal[0], pal[1], 0.94, true);
      }
      break;

    case 'fog':
      fillGrad([[0, '#334155'], [0.55, '#64748b'], [1, '#cbd5e1']]);
      drawVolumetricCloud(ctx, 70, 56, 1.15, '241,245,249', '148,163,184', 0.65);
      drawVolumetricCloud(ctx, 210, 42, 1.05, '226,232,240', '148,163,184', 0.62);
      drawVolumetricCloud(ctx, 145, 92, 1.25, '248,250,252', '203,213,225', 0.72);
      break;

    case 'wind':
      fillGrad([[0, '#083354'], [0.6, '#0369a1'], [1, '#38bdf8']], true);
      ctx.strokeStyle = 'rgba(224,242,254,0.68)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const y = 14 + i * 11;
        ctx.lineWidth = 1 + (i % 2) * 0.9;
        ctx.beginPath();
        ctx.moveTo(rand() * 40, y);
        ctx.bezierCurveTo(95, y - 8, 180, y + 8, w - rand() * 25, y - 2);
        ctx.stroke();
      }
      break;

    case 'waves':
      fillGrad([[0, '#06263d'], [0.55, '#0369a1'], [1, '#0ea5e9']]);
      for (const [y0, c, cr] of [
        [52, '#0284c7', '#bae6fd'],
        [72, '#0369a1', '#e0f2fe'],
        [92, '#075985', '#ffffff'],
      ] as const) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y0 + Math.sin(x * 0.045 + y0) * 7);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = cr; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = y0 + Math.sin(x * 0.045 + y0) * 7;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;

    case 'bubbles':
      fillGrad([[0, '#0c4a6e'], [0.5, '#0284c7'], [1, '#4f46e5']], true);
      for (const [x, y, r] of [[52, 68, 22], [116, 40, 14], [164, 72, 26], [228, 38, 18], [92, 86, 10], [202, 84, 12]]) {
        drawIridescentBubble(ctx, x, y, r, x * 0.1, false, 0.92);
      }
      break;

    case 'fireflies':
      fillGrad([[0, '#031510'], [0.6, '#0a3327'], [1, '#042119']]);
      for (let i = 0; i < 16; i++) {
        const x = 18 + rand() * (w - 36);
        const y = 14 + rand() * (h - 28);
        const r = 6 + rand() * 14;
        const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
        const rgb = i % 3 === 0 ? '110,231,183' : '254,240,138';
        g.addColorStop(0, `rgba(${rgb},0.98)`);
        g.addColorStop(0.35, `rgba(${rgb},0.42)`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'meteors':
      fillGrad([[0, '#020617'], [0.65, '#171547'], [1, '#0f172a']], true);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.arc(rand() * w, rand() * h, 0.5 + rand() * 1.1, 0, Math.PI * 2); ctx.fill();
      }
      for (const [x, y, len] of [[95, 42, 72], [202, 32, 86], [156, 78, 56]]) {
        const mg = ctx.createLinearGradient(x, y, x - len, y + len * 0.52);
        mg.addColorStop(0, 'rgba(255,255,255,0.98)');
        mg.addColorStop(0.3, 'rgba(56,189,248,0.68)');
        mg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.strokeStyle = mg; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y + len * 0.52); ctx.stroke();
        drawDiffractionStar(ctx, x, y, 2.5, '255,255,255', 0.95);
      }
      break;

    case 'dawn':
      fillGrad([[0, '#0284c7'], [0.48, '#bae6fd'], [0.78, '#fdba74'], [1, '#fef08a']]);
      {
        const sg = ctx.createRadialGradient(w * 0.5, h * 0.9, 6, w * 0.5, h * 0.9, 98);
        sg.addColorStop(0, 'rgba(255,251,235,0.98)');
        sg.addColorStop(0.35, 'rgba(251,146,60,0.65)');
        sg.addColorStop(1, 'rgba(244,114,182,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
      }
      break;

    case 'dusk':
      fillGrad([[0, '#1e1b4b'], [0.48, '#6b21a8'], [0.8, '#db2777'], [1, '#fb923c']]);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath(); ctx.arc(rand() * w, rand() * h * 0.45, 0.7 + rand() * 1.2, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'frost':
      fillGrad([[0, '#0c4a6e'], [0.55, '#38bdf8'], [1, '#e0f2fe']], true);
      for (let i = 0; i < 12; i++) {
        drawSixArmSnowflake(ctx, rand() * w, rand() * h, 10 + rand() * 10, rand() * Math.PI, '255,255,255', 0.45 + rand() * 0.35);
      }
      break;

    case 'ripples':
      fillGrad([[0, '#06263d'], [0.5, '#0e7490'], [1, '#082f49']], true);
      for (const [cx, cy, maxR] of [[96, 56, 46], [198, 46, 36], [148, 86, 26]]) {
        for (let r = 8; r < maxR; r += 11) {
          ctx.strokeStyle = `rgba(165,243,252,${(0.72 * (1 - r / maxR)).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      break;

    case 'sunrays':
      fillGrad([[0, '#0284c7'], [1, '#38bdf8']]);
      for (let i = 0; i < 5; i++) {
        const g = ctx.createLinearGradient(w, 0, w * 0.15 + i * 38, h);
        g.addColorStop(0, 'rgba(254,249,195,0.72)');
        g.addColorStop(1, 'rgba(254,240,138,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w, 0);
        ctx.lineTo(w * 0.25 + i * 48, h);
        ctx.lineTo(w * 0.08 + i * 48, h);
        ctx.closePath();
        ctx.fill();
      }
      break;

    case 'spectrum':
      fillGrad([[0, '#ec4899'], [0.25, '#f59e0b'], [0.5, '#10b981'], [0.75, '#0ea5e9'], [1, '#8b5cf6']], true);
      break;

    case 'leaves':
      fillGrad([[0, '#052e16'], [0.55, '#166534'], [1, '#15803d']], true);
      for (let i = 0; i < 11; i++) {
        const pal = i % 2 === 0 ? ['22,163,74', '187,247,208'] : ['16,185,129', '254,249,195'];
        drawDetailedLeaf(ctx, 18 + rand() * (w - 36), 14 + rand() * (h - 28), 7 + rand() * 5, rand() * Math.PI, rand(), pal[0], pal[1], 0.92, false);
      }
      break;

    case 'eclipse':
      fillGrad([[0, '#020617'], [1, '#111827']]);
      {
        const cx = w * 0.5, cy = h * 0.5, r = 28;
        const corona = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 2.5);
        corona.addColorStop(0, 'rgba(255,251,235,0.95)');
        corona.addColorStop(0.28, 'rgba(251,191,36,0.68)');
        corona.addColorStop(0.65, 'rgba(234,88,12,0.22)');
        corona.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = corona;
        ctx.beginPath(); ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        drawDiffractionStar(ctx, cx + r * 0.72, cy - r * 0.68, 3.2, '255,255,255', 0.95);
      }
      break;

    case 'galaxy':
      fillGrad([[0, '#020617'], [1, '#0d1330']], true);
      ctx.save(); ctx.translate(w * 0.5, h * 0.5); ctx.rotate(-0.32);
      {
        const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 72);
        core.addColorStop(0, 'rgba(255,251,235,0.95)');
        core.addColorStop(0.2, 'rgba(244,114,182,0.68)');
        core.addColorStop(0.5, 'rgba(99,102,241,0.38)');
        core.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.ellipse(0, 0, 96, 36, 0, 0, Math.PI * 2); ctx.fill();
        for (let arm = 0; arm < 2; arm++) {
          for (let i = 0; i < 48; i++) {
            const frac = i / 48;
            const ang = frac * 4.4 + arm * Math.PI;
            const rad = frac * 86;
            ctx.fillStyle = i % 3 === 0 ? 'rgba(125,211,252,0.85)' : i % 2 === 0 ? 'rgba(244,114,182,0.82)' : 'rgba(255,255,255,0.9)';
            ctx.beginPath(); ctx.arc(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.44, 0.8 + rand() * 1.4, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.restore();
      break;

    case 'lightning':
      fillGrad([[0, '#060916'], [0.6, '#141e35'], [1, '#223254']]);
      drawLightningBolt(ctx, [
        { x1: 112, y1: 0, x2: 126, y2: 24, w: 3 },
        { x1: 126, y1: 24, x2: 108, y2: 52, w: 2.5 },
        { x1: 108, y1: 52, x2: 142, y2: 78, w: 2.1 },
        { x1: 142, y1: 78, x2: 128, y2: 112, w: 1.6 },
        { x1: 108, y1: 52, x2: 76, y2: 86, w: 1.2 },
        { x1: 126, y1: 24, x2: 168, y2: 46, w: 1.2 },
      ], 1);
      break;

    case 'rain_glass':
      fillGrad([[0, '#0b132b'], [0.6, '#1c2541'], [1, '#3a506b']]);
      for (const [x, y, r, c] of [[52, 42, 26, '251,191,36'], [134, 62, 32, '56,189,248'], [216, 48, 28, '244,114,182']] as const) {
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, `rgba(${c},0.62)`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 24; i++) {
        const x = 14 + rand() * (w - 28), y = 10 + rand() * (h - 20), r = 1.6 + rand() * 3.2;
        ctx.fillStyle = 'rgba(224,242,254,0.68)';
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(224,242,254,0.34)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, y - r - rand() * 22); ctx.stroke();
      }
      break;

    case 'embers':
      fillGrad([[0, '#0a0404'], [0.65, '#3b0e06'], [1, '#9a3412']]);
      for (let i = 0; i < 34; i++) {
        const x = rand() * w, y = rand() * h, r = 2 + rand() * 5.5;
        const g = ctx.createRadialGradient(x, y, 0.3, x, y, r);
        g.addColorStop(0, 'rgba(254,240,138,0.95)');
        g.addColorStop(0.4, 'rgba(249,115,22,0.72)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'lanterns':
      fillGrad([[0, '#080b24'], [0.65, '#1e1b4b'], [1, '#3b1d3d']]);
      for (const [x, y, s] of [[42, 72, 9], [92, 42, 12], [148, 66, 15], [202, 34, 11], [244, 70, 10], [126, 22, 7]]) {
        drawSkyLantern(ctx, x, y, s, 0.15, 0.96, 0.96);
      }
      break;

    case 'aurora_curtain':
      fillGrad([[0, '#020b1a'], [1, '#06283d']]);
      for (let i = 0; i < 36; i++) {
        const x = i * (w / 36);
        const top = 12 + Math.sin(i * 0.35) * 14;
        const g = ctx.createLinearGradient(x, top, x, h * 0.85);
        g.addColorStop(0, i % 3 === 0 ? 'rgba(139,92,246,0)' : 'rgba(16,185,129,0)');
        g.addColorStop(0.45, i % 3 === 0 ? 'rgba(139,92,246,0.58)' : 'rgba(52,211,153,0.68)');
        g.addColorStop(0.85, 'rgba(56,189,248,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, top, 9, h);
      }
      break;

    case 'dandelion':
      fillGrad([[0, '#0ea5e9'], [0.6, '#7dd3fc'], [1, '#fef3c7']], true);
      for (let i = 0; i < 12; i++) {
        const cx = 24 + rand() * (w - 48), cy = 16 + rand() * (h - 32);
        ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 10, cy + 8); ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8); ctx.stroke();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 1.5, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'birds':
      fillGrad([[0, '#0ea5e9'], [0.55, '#7dd3fc'], [0.85, '#fed7aa'], [1, '#fb923c']]);
      for (const [x, y, s, p] of [[48, 34, 6, 0.4], [86, 26, 7, 1.1], [122, 42, 8, 2.0], [164, 30, 6.5, 0.2], [206, 48, 7.5, 1.8], [238, 28, 5.5, 0.8]]) {
        drawBird(ctx, x, y, s, p, '30,41,59', 0.85);
      }
      break;

    case 'caustics':
      fillGrad([[0, '#0891b2'], [0.6, '#0e7490'], [1, '#083344']]);
      ctx.strokeStyle = 'rgba(165,243,252,0.55)'; ctx.lineWidth = 2.2;
      for (let i = 0; i < 12; i++) {
        const x = rand() * w, y = rand() * h;
        ctx.beginPath(); ctx.ellipse(x, y, 22 + rand() * 24, 10 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2); ctx.stroke();
      }
      break;

    case 'waterfall':
      fillGrad([[0, '#0e7490'], [0.65, '#0284c7'], [1, '#bae6fd']]);
      for (let i = 0; i < 24; i++) {
        const x = 60 + rand() * 160;
        const g = ctx.createLinearGradient(x, 0, x, h);
        g.addColorStop(0, 'rgba(224,242,254,0.68)');
        g.addColorStop(1, 'rgba(255,255,255,0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 2 + rand() * 4, h);
      }
      drawVolumetricCloud(ctx, 140, 102, 0.9, '255,255,255', '186,230,253', 0.85);
      break;

    case 'mountains':
      fillGrad([[0, '#38bdf8'], [0.55, '#bae6fd'], [0.82, '#fed7aa'], [1, '#0f172a']]);
      {
        const sg = ctx.createRadialGradient(w * 0.72, h * 0.28, 4, w * 0.72, h * 0.28, 52);
        sg.addColorStop(0, '#fef9c3'); sg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
      }
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(54, 48); ctx.lineTo(106, 76); ctx.lineTo(176, 36); ctx.lineTo(246, 72); ctx.lineTo(w, 52); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      // Snow caps
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.moveTo(176, 36); ctx.lineTo(158, 50); ctx.lineTo(174, 46); ctx.lineTo(196, 52); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(54, 48); ctx.lineTo(40, 62); ctx.lineTo(56, 58); ctx.lineTo(68, 62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(36, 76); ctx.lineTo(108, 66); ctx.lineTo(172, 86); ctx.lineTo(234, 62); ctx.lineTo(w, 84); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      break;

    case 'lake':
      fillGrad([[0, '#0f172a'], [0.46, '#1e3a8a'], [0.52, '#0284c7'], [1, '#082f49']]);
      {
        const mg = ctx.createRadialGradient(w * 0.5, h * 0.44, 4, w * 0.5, h * 0.44, 46);
        mg.addColorStop(0, '#fef9c3'); mg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.44, 46, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.moveTo(0, 56); ctx.lineTo(62, 34); ctx.lineTo(118, 56); ctx.lineTo(188, 30); ctx.lineTo(240, 56); ctx.lineTo(w, 56); ctx.closePath(); ctx.fill();
        for (let i = 0; i < 12; i++) {
          const y = 60 + i * 4;
          const hw = 10 + i * 3.8;
          ctx.fillStyle = `rgba(254,240,138,${(0.72 - i * 0.045).toFixed(2)})`;
          ctx.fillRect(w * 0.5 - hw, y, hw * 2, 2);
        }
      }
      break;

    case 'fireworks':
      fillGrad([[0, '#020617'], [1, '#172554']]);
      for (const [cx, cy, c] of [[86, 44, '244,114,182'], [196, 38, '56,189,248'], [142, 74, '251,191,36']] as const) {
        for (let k = 0; k < 20; k++) {
          const a = (k * Math.PI * 2) / 20;
          const l = 18 + rand() * 14;
          ctx.strokeStyle = `rgba(${c},0.88)`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); ctx.stroke();
        }
      }
      break;

    case 'bokeh':
      fillGrad([[0, '#090d1f'], [1, '#1e1b4b']], true);
      for (const [x, y, r, c] of [[54, 48, 26, '251,191,36'], [124, 34, 22, '56,189,248'], [172, 68, 30, '244,114,182'], [232, 42, 24, '167,139,250'], [96, 82, 18, '52,211,153']] as const) {
        ctx.fillStyle = `rgba(${c},0.34)`; ctx.strokeStyle = `rgba(${c},0.72)`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      break;

    // --- 10 NEW SCENIC PRESETS ---
    case 'forest':
      fillGrad([[0, '#062c24'], [0.55, '#0f4c3f'], [1, '#041f19']]);
      for (let i = 0; i < 14; i++) drawPine(ctx, i * 22, 92, 34 + rand() * 24, 18, '#0b3d33');
      for (let i = 0; i < 12; i++) drawPine(ctx, i * 26, 112, 42 + rand() * 28, 24, '#031914');
      break;

    case 'desert':
      fillGrad([[0, '#38bdf8'], [0.48, '#fed7aa'], [0.75, '#f59e0b'], [1, '#78350f']]);
      {
        const sg = ctx.createRadialGradient(w * 0.68, h * 0.34, 4, w * 0.68, h * 0.34, 42);
        sg.addColorStop(0, '#fef9c3'); sg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#d97706';
        ctx.beginPath(); ctx.moveTo(0, h); ctx.quadraticCurveTo(95, 42, 200, 74); ctx.quadraticCurveTo(250, 62, w, 72); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#92400e';
        ctx.beginPath(); ctx.moveTo(0, 80); ctx.quadraticCurveTo(85, 62, 165, 90); ctx.quadraticCurveTo(235, 70, w, 92); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      }
      break;

    case 'moonlight':
      fillGrad([[0, '#020617'], [0.65, '#0f172a'], [1, '#1e293b']]);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.arc(rand() * w, rand() * h * 0.8, 0.7 + rand() * 1.1, 0, Math.PI * 2); ctx.fill();
      }
      {
        const cx = 196, cy = 44, r = 24;
        const mg = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.5);
        mg.addColorStop(0, 'rgba(241,245,249,0.5)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(100,116,139,0.22)'; ctx.beginPath(); ctx.arc(cx - 6, cy - 4, 6, 0, Math.PI * 2); ctx.fill();
        drawVolumetricCloud(ctx, 110, 74, 0.7, '148,163,184', '30,41,59', 0.45);
      }
      break;

    case 'volcano':
      fillGrad([[0, '#09050a'], [0.58, '#450a0a'], [1, '#ea580c']]);
      ctx.fillStyle = '#180d0e';
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(88, 52); ctx.lineTo(136, 36); ctx.lineTo(162, 42); ctx.lineTo(222, 82); ctx.lineTo(w, 68); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(140, 38); ctx.lineTo(126, 72); ctx.lineTo(106, h); ctx.moveTo(152, 40); ctx.lineTo(168, 76); ctx.lineTo(188, h); ctx.stroke();
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(105 + rand() * 80, 10 + rand() * 50, 1 + rand() * 1.8, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'canyon':
      fillGrad([[0, '#0ea5e9'], [0.46, '#fb923c'], [1, '#fed7aa']]);
      ctx.fillStyle = '#c2410c';
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, 56); ctx.lineTo(74, 56); ctx.lineTo(84, 72); ctx.lineTo(186, 72); ctx.lineTo(196, 48); ctx.lineTo(w, 48); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, 82); ctx.lineTo(118, 82); ctx.lineTo(136, 94); ctx.lineTo(230, 68); ctx.lineTo(w, 68); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      break;

    case 'coral':
      fillGrad([[0, '#06b6d4'], [0.55, '#0e7490'], [1, '#082f49']]);
      for (let i = 0; i < 4; i++) {
        const g = ctx.createLinearGradient(40 + i * 64, 0, 70 + i * 64, h);
        g.addColorStop(0, 'rgba(165,243,252,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(40 + i * 64, 0); ctx.lineTo(70 + i * 64, 0); ctx.lineTo(100 + i * 64, h); ctx.lineTo(50 + i * 64, h); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const kx = i * 30 + 10;
        ctx.beginPath(); ctx.moveTo(kx, h); ctx.quadraticCurveTo(kx + 12, h - 22, kx - 4, h - 38); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(224,242,254,0.75)';
      for (const [fx, fy] of [[78, 48], [156, 36], [204, 62]]) {
        ctx.beginPath(); ctx.ellipse(fx, fy, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'milkyway':
      fillGrad([[0, '#020617'], [0.5, '#0f172a'], [1, '#020617']]);
      ctx.save(); ctx.translate(w * 0.5, h * 0.5); ctx.rotate(-0.36); ctx.scale(1, 0.26);
      {
        const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, 150);
        mg.addColorStop(0, 'rgba(251,191,36,0.62)');
        mg.addColorStop(0.35, 'rgba(129,140,248,0.52)');
        mg.addColorStop(0.7, 'rgba(56,189,248,0.24)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = i % 5 === 0 ? '#fef08a' : '#ffffff';
        ctx.beginPath(); ctx.arc(rand() * w, rand() * h, 0.5 + rand() * 1.4, 0, Math.PI * 2); ctx.fill();
      }
      break;

    case 'bamboo':
      fillGrad([[0, '#065f46'], [0.55, '#047857'], [1, '#022c22']]);
      for (let i = 0; i < 12; i++) {
        const bx = i * 24 + 8;
        ctx.strokeStyle = i % 2 === 0 ? '#10b981' : '#059669';
        ctx.lineWidth = 4 + (i % 3) * 2.5;
        ctx.beginPath(); ctx.moveTo(bx, h); ctx.lineTo(bx + (i % 2 === 0 ? 6 : -4), 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(209,250,229,0.48)'; ctx.lineWidth = 1.4;
        for (let y = 20; y < h; y += 26) {
          ctx.beginPath(); ctx.moveTo(bx - 5, y); ctx.lineTo(bx + 7, y); ctx.stroke();
        }
      }
      break;

    case 'thundercloud':
      fillGrad([[0, '#0f172a'], [0.55, '#1e293b'], [1, '#334155']]);
      {
        const fg = ctx.createRadialGradient(148, 22, 4, 148, 22, 95);
        fg.addColorStop(0, 'rgba(224,242,254,0.85)'); fg.addColorStop(0.5, 'rgba(56,189,248,0.28)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg; ctx.fillRect(0, 0, w, 80);
      }
      drawVolumetricCloud(ctx, 76, 22, 0.9, '100,116,139', '15,23,42', 0.85);
      drawVolumetricCloud(ctx, 196, 18, 0.95, '148,163,184', '15,23,42', 0.88);
      ctx.strokeStyle = 'rgba(186,230,253,0.45)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < 42; i++) {
        const x = rand() * w, y = 36 + rand() * 76;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); ctx.stroke();
      }
      break;

    case 'sunrise_sea':
      fillGrad([[0, '#1e293b'], [0.35, '#f97316'], [0.54, '#fef08a'], [0.56, '#7c2d12'], [1, '#082f49']]);
      {
        const sg = ctx.createRadialGradient(w * 0.5, 58, 4, w * 0.5, 58, 66);
        sg.addColorStop(0, '#fffbeb'); sg.addColorStop(0.32, 'rgba(251,191,36,0.72)'); sg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, 80);
        for (let i = 0; i < 14; i++) {
          const y = 64 + i * 3.4;
          const hw = 14 + i * 4.4;
          ctx.fillStyle = `rgba(254,240,138,${(0.84 - i * 0.048).toFixed(2)})`;
          ctx.fillRect(w * 0.5 - hw, y, hw * 2, 1.8);
        }
      }
      break;
  }

  const url = canvas.toDataURL('image/png');
  thumbCache.set(id, url);
  return url;
}

export function PresetThumbnail({ id, className = '' }: { id: BackgroundLayerId; className?: string }) {
  const src = useMemo(() => renderThumbnailDataUrl(id), [id]);
  if (!src) return <div className={className} />;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`w-full h-full object-cover select-none ${className}`}
    />
  );
}
