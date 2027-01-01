/**
 * High-craft procedural Canvas 2D drawing primitives for realistic ambient backgrounds.
 * Zero heavy blur filters — relies on layered gradients, geometry, highlights, and depth.
 */

export function drawSixArmSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(0.9, radius * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ctx.moveTo(0, 0);
    ctx.lineTo(ca * radius, sa * radius);
    // Side crystalline branches
    const b1 = radius * 0.56;
    const bLen = radius * 0.34;
    const bx = ca * b1;
    const by = sa * b1;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.72) * bLen, by + Math.sin(a + 0.72) * bLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.72) * bLen, by + Math.sin(a - 0.72) * bLen);
    if (radius > 6.5) {
      const b2 = radius * 0.8;
      const b2Len = radius * 0.2;
      const b2x = ca * b2;
      const b2y = sa * b2;
      ctx.moveTo(b2x, b2y);
      ctx.lineTo(b2x + Math.cos(a + 0.72) * b2Len, b2y + Math.sin(a + 0.72) * b2Len);
      ctx.moveTo(b2x, b2y);
      ctx.lineTo(b2x + Math.cos(a - 0.72) * b2Len, b2y + Math.sin(a - 0.72) * b2Len);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function drawDiffractionStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rgb: string,
  alpha: number
) {
  const glowR = size * 4.4;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, glowR);
  grad.addColorStop(0, `rgba(${rgb}, ${Math.min(1, alpha).toFixed(3)})`);
  grad.addColorStop(0.28, `rgba(${rgb}, ${(alpha * 0.35).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, Math.PI * 2);
  ctx.fill();

  if (size >= 2.2) {
    const spike = size * 3.4;
    ctx.save();
    ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.78).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(x - spike, y);
    ctx.lineTo(x + spike, y);
    ctx.moveTo(x, y - spike);
    ctx.lineTo(x, y + spike);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, alpha * 1.1).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.85, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSakuraPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  flip: number,
  rgb: string,
  tipRgb: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(flip))));
  const grad = ctx.createRadialGradient(0, -size * 0.4, size * 0.1, 0, size * 0.2, size * 1.35);
  grad.addColorStop(0, `rgba(${tipRgb}, ${alpha.toFixed(3)})`);
  grad.addColorStop(0.65, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb}, ${(alpha * 0.65).toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, size * 1.1);
  ctx.bezierCurveTo(-size * 1.15, size * 0.4, -size * 1.0, -size * 0.9, -size * 0.25, -size * 1.05);
  ctx.lineTo(0, -size * 0.65); // classic notched sakura tip
  ctx.lineTo(size * 0.25, -size * 1.05);
  ctx.bezierCurveTo(size * 1.0, -size * 0.9, size * 1.15, size * 0.4, 0, size * 1.1);
  ctx.fill();
  ctx.restore();
}

export function drawDetailedLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  flip: number,
  rgb: string,
  accentRgb: string,
  alpha: number,
  maple: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(flip))));
  const grad = ctx.createLinearGradient(0, -size * 1.3, 0, size * 1.3);
  grad.addColorStop(0, `rgba(${accentRgb}, ${alpha.toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (maple) {
    // 5-pointed stylized autumn maple silhouette
    ctx.moveTo(0, -size * 1.45);
    ctx.lineTo(size * 0.32, -size * 0.55);
    ctx.lineTo(size * 1.25, -size * 0.68);
    ctx.lineTo(size * 0.72, size * 0.1);
    ctx.lineTo(size * 1.05, size * 0.65);
    ctx.lineTo(size * 0.28, size * 0.52);
    ctx.lineTo(0, size * 1.2);
    ctx.lineTo(-size * 0.28, size * 0.52);
    ctx.lineTo(-size * 1.05, size * 0.65);
    ctx.lineTo(-size * 0.72, size * 0.1);
    ctx.lineTo(-size * 1.25, -size * 0.68);
    ctx.lineTo(-size * 0.32, -size * 0.55);
    ctx.closePath();
  } else {
    ctx.moveTo(0, -size * 1.45);
    ctx.bezierCurveTo(size * 1.08, -size * 0.55, size * 0.92, size * 0.65, 0, size * 1.35);
    ctx.bezierCurveTo(-size * 0.92, size * 0.65, -size * 1.08, -size * 0.55, 0, -size * 1.45);
  }
  ctx.fill();

  // Central vein & stem + ribs
  ctx.strokeStyle = `rgba(255,255,255,${(alpha * 0.34).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.65, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.15);
  ctx.lineTo(0, size * 1.55);
  if (!maple) {
    ctx.moveTo(0, -size * 0.45);
    ctx.lineTo(size * 0.42, -size * 0.7);
    ctx.moveTo(0, -size * 0.45);
    ctx.lineTo(-size * 0.42, -size * 0.7);
    ctx.moveTo(0, size * 0.15);
    ctx.lineTo(size * 0.48, -size * 0.1);
    ctx.moveTo(0, size * 0.15);
    ctx.lineTo(-size * 0.48, -size * 0.1);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawIridescentBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  phase: number,
  isLight: boolean,
  alpha: number
) {
  ctx.save();
  // Thin-film rainbow rim gradient
  const grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  grad.addColorStop(0, `rgba(125,211,252,${(alpha * 0.95).toFixed(3)})`);
  grad.addColorStop(0.35, `rgba(244,114,182,${(alpha * 0.65).toFixed(3)})`);
  grad.addColorStop(0.7, `rgba(167,139,250,${(alpha * 0.72).toFixed(3)})`);
  grad.addColorStop(1, `rgba(52,211,153,${(alpha * 0.85).toFixed(3)})`);

  // Subtle glassy body fill
  const fill = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  fill.addColorStop(0, isLight ? `rgba(255,255,255,${(alpha * 0.35).toFixed(3)})` : `rgba(255,255,255,${(alpha * 0.14).toFixed(3)})`);
  fill.addColorStop(0.72, `rgba(56,189,248,${(alpha * 0.06).toFixed(3)})`);
  fill.addColorStop(1, `rgba(167,139,250,${(alpha * 0.24).toFixed(3)})`);

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, r * (1 + Math.sin(phase) * 0.03), r * (1 - Math.sin(phase) * 0.03), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = grad;
  ctx.lineWidth = Math.max(1.2, r * 0.08);
  ctx.stroke();

  // Primary curved window highlight
  ctx.strokeStyle = `rgba(255,255,255,${(alpha * 0.88).toFixed(3)})`;
  ctx.lineWidth = Math.max(1.4, r * 0.11);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, Math.PI * 1.12, Math.PI * 1.46);
  ctx.stroke();

  // Secondary bottom bounce dot
  ctx.fillStyle = `rgba(224,242,254,${(alpha * 0.7).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x + r * 0.42, y + r * 0.46, Math.max(1.2, r * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawVolumetricCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  topRgb: string,
  bottomRgb: string,
  alpha: number
) {
  // Soft feathered multi-layer atmospheric cloud strata (zero cartoon blobs or hard edges)
  const wisps = [
    { ox: -78, oy: 6, rx: 118, ry: 18, a: 0.36 },
    { ox: 64, oy: 9, rx: 126, ry: 16, a: 0.32 },
    { ox: -24, oy: -4, rx: 94, ry: 22, a: 0.44 },
    { ox: 28, oy: -2, rx: 88, ry: 20, a: 0.40 },
    { ox: 0, oy: 12, rx: 158, ry: 17, a: 0.38 },
  ];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (let i = 0; i < wisps.length; i++) {
    const p = wisps[i];
    ctx.save();
    ctx.translate(p.ox, p.oy);
    ctx.scale(1, p.ry / p.rx);
    const g = ctx.createRadialGradient(0, -p.rx * 0.12, p.rx * 0.04, 0, 0, p.rx);
    g.addColorStop(0, `rgba(${topRgb}, ${(alpha * p.a).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(${bottomRgb}, ${(alpha * p.a * 0.48).toFixed(3)})`);
    g.addColorStop(1, `rgba(${bottomRgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawSkyLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sway: number,
  flicker: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway * 0.14);

  // Soft surrounding warm halo
  const halo = ctx.createRadialGradient(0, 0, size * 0.2, 0, 0, size * 3.8);
  halo.addColorStop(0, `rgba(254, 240, 138, ${(alpha * 0.42 * flicker).toFixed(3)})`);
  halo.addColorStop(0.42, `rgba(249, 115, 22, ${(alpha * 0.18 * flicker).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, size * 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Paper body with inner glowing core
  const body = ctx.createRadialGradient(0, size * 0.35, size * 0.08, 0, -size * 0.1, size * 1.15);
  body.addColorStop(0, `rgba(255, 251, 235, ${Math.min(1, alpha * flicker).toFixed(3)})`);
  body.addColorStop(0.48, `rgba(251, 191, 36, ${(alpha * 0.94).toFixed(3)})`);
  body.addColorStop(0.88, `rgba(234, 88, 12, ${(alpha * 0.85).toFixed(3)})`);
  body.addColorStop(1, `rgba(154, 52, 18, ${(alpha * 0.72).toFixed(3)})`);

  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-size * 0.46, size * 0.78);
  ctx.bezierCurveTo(-size * 0.95, size * 0.18, -size * 0.82, -size * 0.88, 0, -size * 0.98);
  ctx.bezierCurveTo(size * 0.82, -size * 0.88, size * 0.95, size * 0.18, size * 0.46, size * 0.78);
  ctx.closePath();
  ctx.fill();

  // Dark bottom rim
  ctx.strokeStyle = `rgba(120, 53, 15, ${(alpha * 0.78).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.8, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, size * 0.78);
  ctx.lineTo(size * 0.42, size * 0.78);
  ctx.stroke();
  ctx.restore();
}

export function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  flapPhase: number,
  color: string,
  alpha: number
) {
  const wingY = Math.sin(flapPhase) * size * 0.78;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(1.2, size * 0.17);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 1.3, -wingY * 0.65);
  ctx.quadraticCurveTo(-size * 0.55, -size * 0.5 - wingY * 0.4, 0, 0);
  ctx.quadraticCurveTo(size * 0.55, -size * 0.5 - wingY * 0.4, size * 1.3, -wingY * 0.65);
  ctx.stroke();
  ctx.restore();
}

export interface BoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
}

export function buildLightningBolt(startX: number, startY: number, endY: number, spread = 42): BoltSegment[] {
  const segs: BoltSegment[] = [];
  const steps = 16;
  let cx = startX;
  let cy = startY;
  const dy = (endY - startY) / steps;
  for (let i = 0; i < steps; i++) {
    const nx = cx + (Math.random() - 0.5) * spread * 2;
    const ny = cy + dy * (0.85 + Math.random() * 0.3);
    segs.push({ x1: cx, y1: cy, x2: nx, y2: ny, w: 2.8 - (i / steps) * 1.4 });
    // Forked secondary branch
    if (i > 1 && i < steps - 3 && Math.random() < 0.36) {
      let bx = nx;
      let by = ny;
      const dir = Math.random() > 0.5 ? 1 : -1;
      for (let b = 0; b < 5; b++) {
        const bnx = bx + dir * (14 + Math.random() * 28);
        const bny = by + dy * (0.7 + Math.random() * 0.4);
        segs.push({ x1: bx, y1: by, x2: bnx, y2: bny, w: 1.3 - b * 0.2 });
        bx = bnx;
        by = bny;
      }
    }
    cx = nx;
    cy = ny;
  }
  return segs;
}

export function drawLightningBolt(ctx: CanvasRenderingContext2D, segs: BoltSegment[], alpha: number) {
  if (segs.length === 0 || alpha <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Wide atmospheric blue glow pass (filter-free!)
  ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.32).toFixed(3)})`;
  for (const s of segs) {
    ctx.lineWidth = s.w * 4.2;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  // White-hot core pass
  ctx.strokeStyle = `rgba(240, 249, 255, ${Math.min(1, alpha).toFixed(3)})`;
  for (const s of segs) {
    ctx.lineWidth = s.w;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}
