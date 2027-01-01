import {
  BoltSegment,
  buildLightningBolt,
  drawBird,
  drawDiffractionStar,
  drawLightningBolt,
  drawSkyLantern,
  drawVolumetricCloud,
} from './drawHelpers';

export type ScenicCanvasMode =
  | 'eclipse'
  | 'galaxy'
  | 'lightning'
  | 'rain_glass'
  | 'embers'
  | 'lanterns'
  | 'aurora_curtain'
  | 'dandelion'
  | 'birds'
  | 'caustics'
  | 'waterfall'
  | 'mountains'
  | 'lake'
  | 'fireworks'
  | 'bokeh'
  | 'clouds'
  | 'waves';

export const SCENIC_CANVAS_IDS = new Set<string>([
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
  'clouds',
  'waves',
]);

interface GenericObj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  color: string;
  extra: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface GlassDrop {
  x: number;
  y: number;
  r: number;
  vy: number;
  moving: boolean;
  wait: number;
  trail: Array<{ x: number; y: number; r: number }>;
}

/**
 * Sets up and runs a dedicated high-craft 60fps scenic Canvas 2D renderer.
 * Returns a cleanup callback to stop animation cleanly.
 */
export function startScenicLoop(
  canvas: HTMLCanvasElement,
  mode: ScenicCanvasMode,
  theme: 'light' | 'dark' | 'fazo'
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;

  const isLight = theme === 'light';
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

  const objs: GenericObj[] = [];
  const sparks: FireworkSpark[] = [];
  const drops: GlassDrop[] = [];
  let bolt: BoltSegment[] = [];
  let boltAlpha = 0;
  let boltTimer = 1.4;
  let fwTimer = 0.7;

  // Initialize deterministic-feeling rich scenes
  if (mode === 'galaxy') {
    const arms = 3;
    for (let i = 0; i < 320; i++) {
      const arm = i % arms;
      const dist = Math.pow(Math.random(), 0.78) * Math.min(w, h) * 0.52;
      const baseAngle = (arm * Math.PI * 2) / arms + dist * 0.0085 + (Math.random() - 0.5) * 0.68;
      const palette =
        dist < 75
          ? '254,240,138'
          : Math.random() > 0.55
            ? '186,230,253'
            : Math.random() > 0.5
              ? '244,114,182'
              : '196,181,253';
      objs.push({
        x: dist,
        y: baseAngle,
        vx: 0.0005 + (1 - dist / Math.max(w, h)) * 0.0012,
        vy: 0,
        size: dist < 80 ? 1.8 + Math.random() * 2.2 : 0.9 + Math.random() * 1.9,
        alpha: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        freq: 1.2 + Math.random() * 2.2,
        color: palette,
        extra: Math.random() * 0.8 + 0.2,
      });
    }
  } else if (mode === 'eclipse') {
    for (let i = 0; i < 95; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0,
        vy: 0,
        size: 0.8 + Math.random() * 1.8,
        alpha: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        freq: 1.0 + Math.random() * 2,
        color: '255,255,255',
        extra: 0,
      });
    }
  } else if (mode === 'embers') {
    for (let i = 0; i < 88; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -0.9 - Math.random() * 2.6,
        size: 1.4 + Math.random() * 3.8,
        alpha: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        freq: 1.5 + Math.random() * 2.5,
        color: Math.random() > 0.35 ? '251,146,60' : Math.random() > 0.5 ? '254,240,138' : '239,68,68',
        extra: Math.random(),
      });
    }
  } else if (mode === 'lanterns') {
    for (let i = 0; i < 24; i++) {
      const depth = 0.42 + Math.random() * 0.95;
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.38 - depth * 0.45,
        size: 9 + depth * 15,
        alpha: 0.52 + depth * 0.4,
        phase: Math.random() * Math.PI * 2,
        freq: 0.7 + Math.random() * 1.1,
        color: '251,191,36',
        extra: depth,
      });
    }
  } else if (mode === 'dandelion') {
    for (let i = 0; i < 38; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0.55 + Math.random() * 0.95,
        vy: -0.15 + Math.random() * 0.45,
        size: 7 + Math.random() * 9,
        alpha: isLight ? 0.65 + Math.random() * 0.3 : 0.55 + Math.random() * 0.38,
        phase: Math.random() * Math.PI * 2,
        freq: 0.9 + Math.random() * 1.4,
        color: isLight ? '255,255,255' : '224,242,254',
        extra: Math.random() * Math.PI * 2,
      });
    }
  } else if (mode === 'birds') {
    for (let i = 0; i < 22; i++) {
      const depth = 0.45 + Math.random() * 0.95;
      objs.push({
        x: Math.random() * w,
        y: h * (0.14 + Math.random() * 0.46),
        vx: (0.7 + depth * 1.05) * (Math.random() > 0.12 ? 1 : 0.8),
        vy: (Math.random() - 0.5) * 0.18,
        size: 6 + depth * 9,
        alpha: isLight ? 0.48 + depth * 0.35 : 0.45 + depth * 0.4,
        phase: Math.random() * Math.PI * 2,
        freq: 3.4 + Math.random() * 2.4,
        color: isLight ? '30,41,59' : '226,232,240',
        extra: depth,
      });
    }
  } else if (mode === 'bokeh') {
    const pal = isLight
      ? ['56,189,248', '251,191,36', '244,114,182', '167,139,250', '52,211,153']
      : ['251,191,36', '56,189,248', '244,114,182', '167,139,250', '251,146,60'];
    for (let i = 0; i < 34; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.38,
        vy: -0.18 + (Math.random() - 0.5) * 0.32,
        size: 26 + Math.random() * 68,
        alpha: isLight ? 0.14 + Math.random() * 0.16 : 0.14 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
        freq: 0.6 + Math.random() * 1.1,
        color: pal[i % pal.length],
        extra: i % 3 === 0 ? 1 : 0, // hexagonal lens aperture bokeh mix
      });
    }
  } else if (mode === 'clouds') {
    for (let i = 0; i < 11; i++) {
      const layer = i % 3;
      objs.push({
        x: (i / 11) * (w + 460) - 230,
        y: h * (0.1 + Math.random() * 0.68),
        vx: 0.18 + layer * 0.18,
        vy: 0,
        size: 1.0 + layer * 0.58 + Math.random() * 0.32,
        alpha: isLight ? 0.44 + layer * 0.14 : 0.18 + layer * 0.08,
        phase: Math.random() * Math.PI * 2,
        freq: 0.4,
        color: '',
        extra: layer,
      });
    }
  } else if (mode === 'rain_glass') {
    // Background city bokeh lights + foreground window raindrops with trails
    const bokehPal = ['251,191,36', '56,189,248', '244,114,182', '125,211,252'];
    for (let i = 0; i < 18; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0,
        vy: 0,
        size: 36 + Math.random() * 72,
        alpha: isLight ? 0.14 : 0.18,
        phase: Math.random() * Math.PI * 2,
        freq: 0.5 + Math.random() * 0.5,
        color: bokehPal[i % bokehPal.length],
        extra: 0,
      });
    }
    for (let i = 0; i < 72; i++) {
      drops.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 2.2 + Math.random() * 5.2,
        vy: 0.45 + Math.random() * 2.1,
        moving: Math.random() > 0.55,
        wait: 0.5 + Math.random() * 4.5,
        trail: [],
      });
    }
  } else if (mode === 'waterfall') {
    for (let i = 0; i < 95; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0,
        vy: 6.5 + Math.random() * 8.5,
        size: 55 + Math.random() * 140,
        alpha: isLight ? 0.18 + Math.random() * 0.22 : 0.15 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        freq: 1.5,
        color: isLight ? '255,255,255' : '186,230,253',
        extra: 1.6 + Math.random() * 3.8,
      });
    }
  } else if (mode === 'mountains') {
    for (let i = 0; i < 55; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.55,
        vx: 0.08 + Math.random() * 0.18,
        vy: 0,
        size: 0.9 + Math.random() * 1.5,
        alpha: 0.4 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        freq: 1.2 + Math.random() * 2,
        color: '255,255,255',
        extra: 0,
      });
    }
  } else if (mode === 'lake') {
    for (let i = 0; i < 65; i++) {
      objs.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.46,
        vx: 0,
        vy: 0,
        size: 0.8 + Math.random() * 1.7,
        alpha: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        freq: 1.1 + Math.random() * 1.8,
        color: '255,255,255',
        extra: 0,
      });
    }
  } else if (mode === 'lightning') {
    for (let i = 0; i < 8; i++) {
      objs.push({
        x: (i / 8) * (w + 360) - 180,
        y: h * (0.06 + Math.random() * 0.24),
        vx: 0.2 + Math.random() * 0.25,
        vy: 0,
        size: 1.5 + Math.random() * 0.9,
        alpha: 0.28 + Math.random() * 0.18,
        phase: 0,
        freq: 0,
        color: '',
        extra: 0,
      });
    }
  }

  const spawnFirework = () => {
    const cx = w * (0.14 + Math.random() * 0.72);
    const cy = h * (0.12 + Math.random() * 0.38);
    const pal = ['254,240,138', '244,114,182', '56,189,248', '167,139,250', '52,211,153', '251,146,60'];
    const c1 = pal[Math.floor(Math.random() * pal.length)];
    const c2 = pal[Math.floor(Math.random() * pal.length)];
    const count = 48 + Math.floor(Math.random() * 24);
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + (Math.random() - 0.5) * 0.14;
      const spd = 1.6 + Math.random() * 3.8;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 62 + Math.random() * 44,
        color: i % 2 === 0 ? c1 : c2,
        size: 1.6 + Math.random() * 1.9,
      });
    }
  };
  if (mode === 'fireworks') {
    spawnFirework();
    spawnFirework();
  }

  let raf = 0;
  let lastTs = performance.now();
  let t = 0;

  const frame = (ts: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    t += dt;
    const step = dt * 60;

    ctx.clearRect(0, 0, w, h);

    if (mode === 'galaxy') {
      const cx = w * 0.52;
      const cy = h * 0.48;
      // Soft galactic glow disk
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.24);
      ctx.scale(1.25, 0.62);
      const neb = ctx.createRadialGradient(0, 0, 12, 0, 0, Math.min(w, h) * 0.58);
      neb.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
      neb.addColorStop(0.22, 'rgba(244, 114, 182, 0.24)');
      neb.addColorStop(0.52, 'rgba(99, 102, 241, 0.20)');
      neb.addColorStop(0.8, 'rgba(14, 165, 233, 0.08)');
      neb.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = neb;
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.58, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < objs.length; i++) {
        const p = objs[i];
        p.y += p.vx * step * 1.4;
        const px = Math.cos(p.y) * p.x;
        const py = Math.sin(p.y) * p.x;
        const tw = 0.55 + 0.45 * Math.sin(t * p.freq + p.phase);
        if (p.size >= 2.2) {
          drawDiffractionStar(ctx, px, py, p.size, p.color, p.alpha * tw);
        } else {
          ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (mode === 'eclipse') {
      const cx = w * 0.54;
      const cy = h * 0.46;
      const r = Math.min(w, h) * 0.16;

      for (const s of objs) {
        const tw = 0.4 + 0.6 * Math.sin(t * s.freq + s.phase);
        ctx.fillStyle = `rgba(255,255,255,${(s.alpha * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer pulsing solar corona halo
      const pulse = 1 + Math.sin(t * 1.1) * 0.05;
      const corona = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 3.1 * pulse);
      corona.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
      corona.addColorStop(0.16, 'rgba(251, 191, 36, 0.58)');
      corona.addColorStop(0.42, 'rgba(249, 115, 22, 0.24)');
      corona.addColorStop(0.75, 'rgba(139, 92, 246, 0.08)');
      corona.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 3.1 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rotating corona plasma flares
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.08);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const flareLen = r * (1.28 + 0.26 * Math.sin(t * 1.7 + i * 1.9));
        const grad = ctx.createLinearGradient(0, 0, Math.cos(a) * flareLen, Math.sin(a) * flareLen);
        grad.addColorStop(0, 'rgba(254,240,138,0.55)');
        grad.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 10 + (i % 3) * 5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
        ctx.lineTo(Math.cos(a) * flareLen, Math.sin(a) * flareLen);
        ctx.stroke();
      }
      ctx.restore();

      // Dark lunar disk
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
      ctx.fill();

      // Bright diamond-ring glint orbiting slowly on upper right edge
      const ga = -Math.PI * 0.28 + Math.sin(t * 0.35) * 0.22;
      drawDiffractionStar(ctx, cx + Math.cos(ga) * r, cy + Math.sin(ga) * r, 4.6, '255,255,240', 0.95);
    } else if (mode === 'lightning') {
      const topBg = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      topBg.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
      topBg.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = topBg;
      ctx.fillRect(0, 0, w, h * 0.55);

      boltTimer -= dt;
      if (boltTimer <= 0) {
        bolt = buildLightningBolt(w * (0.18 + Math.random() * 0.64), 0, h * (0.58 + Math.random() * 0.28), 38);
        boltAlpha = 1;
        boltTimer = 2.4 + Math.random() * 3.8;
      }
      if (boltAlpha > 0.01) {
        ctx.fillStyle = `rgba(186,230,253,${(boltAlpha * 0.22).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        drawLightningBolt(ctx, bolt, boltAlpha);
        boltAlpha *= Math.pow(0.84, step);
      }

      for (const c of objs) {
        c.x += c.vx * step;
        if (c.x > w + 260) c.x = -260;
        drawVolumetricCloud(ctx, c.x, c.y, c.size, '100,116,139', '15,23,42', c.alpha + boltAlpha * 0.22);
      }
    } else if (mode === 'rain_glass') {
      for (const b of objs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size);
        g.addColorStop(0, `rgba(${b.color}, ${b.alpha.toFixed(3)})`);
        g.addColorStop(0.7, `rgba(${b.color}, ${(b.alpha * 0.4).toFixed(3)})`);
        g.addColorStop(1, `rgba(${b.color}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const d of drops) {
        if (!d.moving) {
          d.wait -= dt;
          if (d.wait <= 0) d.moving = true;
        } else {
          d.y += d.vy * step;
          d.x += Math.sin(d.y * 0.04) * 0.22;
          if (Math.random() < 0.35) {
            d.trail.push({ x: d.x, y: d.y - d.r * 1.1, r: Math.max(0.8, d.r * 0.32) });
            if (d.trail.length > 20) d.trail.shift();
          }
          if (d.y > h + 20) {
            d.y = -12;
            d.x = Math.random() * w;
            d.trail = [];
            d.moving = Math.random() > 0.4;
            d.wait = 0.6 + Math.random() * 3.5;
          }
        }
        // Wet trail droplets
        for (const tr of d.trail) {
          ctx.fillStyle = isLight ? 'rgba(255,255,255,0.46)' : 'rgba(186,230,253,0.34)';
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Main glass droplet with bottom specular rim
        const dg = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.1, d.x, d.y, d.r);
        dg.addColorStop(0, isLight ? 'rgba(255,255,255,0.9)' : 'rgba(224,242,254,0.82)');
        dg.addColorStop(0.6, isLight ? 'rgba(148,163,184,0.32)' : 'rgba(56,189,248,0.28)');
        dg.addColorStop(1, isLight ? 'rgba(15,23,42,0.24)' : 'rgba(15,23,42,0.42)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * 0.85, d.r * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'embers') {
      const heat = ctx.createLinearGradient(0, h, 0, h * 0.58);
      heat.addColorStop(0, 'rgba(234, 88, 12, 0.36)');
      heat.addColorStop(0.5, 'rgba(180, 83, 9, 0.14)');
      heat.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = heat;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);

      for (const e of objs) {
        e.x += (e.vx + Math.sin(t * e.freq + e.phase) * 0.95) * step;
        e.y += e.vy * step;
        if (e.y < -16) {
          e.y = h + 16;
          e.x = Math.random() * w;
        }
        if (e.x < -20) e.x = w + 20;
        if (e.x > w + 20) e.x = -20;
        const flicker = 0.55 + 0.45 * Math.sin(t * 6 + e.phase);
        const rad = e.size * 3.8;
        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, rad);
        g.addColorStop(0, `rgba(255,251,235,${(e.alpha * flicker).toFixed(3)})`);
        g.addColorStop(0.32, `rgba(${e.color},${(e.alpha * 0.65 * flicker).toFixed(3)})`);
        g.addColorStop(1, `rgba(${e.color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'lanterns') {
      const sky = ctx.createLinearGradient(0, h, 0, 0);
      sky.addColorStop(0, 'rgba(124, 45, 18, 0.28)');
      sky.addColorStop(0.55, 'rgba(30, 27, 75, 0.16)');
      sky.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const l of objs) {
        l.x += (l.vx + Math.sin(t * l.freq + l.phase) * 0.35) * step;
        l.y += l.vy * step;
        if (l.y < -l.size * 2.5) {
          l.y = h + l.size * 2.5;
          l.x = Math.random() * w;
        }
        const flicker = 0.88 + 0.12 * Math.sin(t * 5.2 + l.phase);
        drawSkyLantern(ctx, l.x, l.y, l.size, Math.sin(t * l.freq + l.phase), flicker, l.alpha);
      }
    } else if (mode === 'aurora_curtain') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rays = 32;
      for (let i = 0; i < rays; i++) {
        const bx = (i / rays) * w * 1.12 - w * 0.06;
        const wave = Math.sin(t * 0.55 + i * 0.28) * 52;
        const x = bx + wave;
        const ry = h * (0.34 + 0.16 * Math.sin(t * 0.38 + i * 0.35));
        const rx = (w / rays) * 1.8;
        const shift = 0.5 + 0.5 * Math.sin(t * 0.7 + i * 0.22);
        const col = shift > 0.6 ? '56,189,248' : shift > 0.3 ? '16,185,129' : '167,139,250';
        const alpha = (0.14 + 0.18 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.05 + i * 0.48), 2)) * (isLight ? 0.55 : 1);
        ctx.save();
        ctx.translate(x, ry * 0.58);
        ctx.scale(1, ry / Math.max(1, rx));
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        grad.addColorStop(0, `rgba(${col}, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(139,92,246, ${(alpha * 0.42).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(139,92,246, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (mode === 'dandelion') {
      for (const s of objs) {
        s.x += (s.vx + Math.sin(t * s.freq + s.phase) * 0.55) * step;
        s.y += (s.vy + Math.cos(t * 0.9 + s.phase) * 0.35) * step;
        if (s.x > w + 40) s.x = -40;
        if (s.y < -40) s.y = h + 40;
        if (s.y > h + 40) s.y = -40;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.extra + Math.sin(t * 0.9 + s.phase) * 0.35);
        // Stem
        ctx.strokeStyle = `rgba(${s.color}, ${(s.alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, s.size * 1.5);
        ctx.stroke();
        // Seed dot
        ctx.fillStyle = isLight ? 'rgba(120,53,15,0.65)' : `rgba(${s.color}, ${s.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, s.size * 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        // Delicate radial parachute filaments
        ctx.strokeStyle = `rgba(${s.color}, ${(s.alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 0.75;
        for (let k = -5; k <= 5; k++) {
          const ang = -Math.PI / 2 + k * 0.22;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * s.size, Math.sin(ang) * s.size);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (mode === 'birds') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (isLight) {
        sky.addColorStop(0, 'rgba(56,189,248,0.22)');
        sky.addColorStop(0.65, 'rgba(254,215,170,0.24)');
        sky.addColorStop(1, 'rgba(251,146,60,0.18)');
      } else {
        sky.addColorStop(0, 'rgba(15,23,42,0.18)');
        sky.addColorStop(0.7, 'rgba(88,28,135,0.18)');
        sky.addColorStop(1, 'rgba(234,88,12,0.16)');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const b of objs) {
        b.x += b.vx * step;
        b.y += (b.vy + Math.sin(t * 0.6 + b.phase) * 0.22) * step;
        if (b.x > w + 40) {
          b.x = -40;
          b.y = h * (0.14 + Math.random() * 0.45);
        }
        drawBird(ctx, b.x, b.y, b.size, t * b.freq + b.phase, b.color, b.alpha);
      }
    } else if (mode === 'caustics') {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, isLight ? 'rgba(14,165,233,0.22)' : 'rgba(8,145,178,0.34)');
      bg.addColorStop(1, isLight ? 'rgba(2,132,199,0.12)' : 'rgba(8,51,68,0.36)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Layered drifting water caustic ribbons
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.32)' : 'rgba(165,243,252,0.24)';
      ctx.lineWidth = 2.2;
      for (let row = 0; row < 10; row++) {
        ctx.beginPath();
        const baseY = (row / 9) * h;
        for (let x = 0; x <= w; x += 28) {
          const y =
            baseY +
            Math.sin(x * 0.01 + t * 1.1 + row * 1.3) * 26 +
            Math.cos(x * 0.018 - t * 0.8 + row * 0.9) * 16;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (mode === 'waterfall') {
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of objs) {
        s.y += s.vy * step;
        if (s.y - s.size > h) {
          s.y = -s.size;
          s.x = Math.random() * w;
        }
        const grad = ctx.createLinearGradient(s.x, s.y - s.size, s.x, s.y);
        grad.addColorStop(0, `rgba(${s.color}, 0)`);
        grad.addColorStop(0.5, `rgba(${s.color}, ${s.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${s.color}, 0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = s.extra;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - s.size);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.restore();
      // Rising mist spray along bottom
      const mist = ctx.createLinearGradient(0, h, 0, h - 160);
      mist.addColorStop(0, isLight ? 'rgba(255,255,255,0.52)' : 'rgba(186,230,253,0.22)');
      mist.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, h - 160, w, 160);
    } else if (mode === 'mountains') {
      // Atmospheric sky + sun/moon + twinkling high stars + 3 parallax mountain ridges
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (isLight) {
        sky.addColorStop(0, 'rgba(56,189,248,0.28)');
        sky.addColorStop(0.55, 'rgba(224,242,254,0.28)');
        sky.addColorStop(1, 'rgba(254,215,170,0.34)');
      } else {
        sky.addColorStop(0, 'rgba(2,6,23,0.38)');
        sky.addColorStop(0.55, 'rgba(30,58,138,0.28)');
        sky.addColorStop(1, 'rgba(14,116,144,0.22)');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      if (!isLight) {
        for (const st of objs) {
          const tw = 0.4 + 0.6 * Math.sin(t * st.freq + st.phase);
          ctx.fillStyle = `rgba(255,255,255,${(st.alpha * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sun / Moon orb
      const ox = w * 0.72;
      const oy = h * 0.28 + Math.sin(t * 0.25) * 6;
      const orbG = ctx.createRadialGradient(ox, oy, 8, ox, oy, 130);
      if (isLight) {
        orbG.addColorStop(0, 'rgba(255,251,235,0.92)');
        orbG.addColorStop(0.28, 'rgba(253,224,71,0.52)');
        orbG.addColorStop(1, 'rgba(253,224,71,0)');
      } else {
        orbG.addColorStop(0, 'rgba(241,245,249,0.88)');
        orbG.addColorStop(0.25, 'rgba(186,230,253,0.4)');
        orbG.addColorStop(1, 'rgba(186,230,253,0)');
      }
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(ox, oy, 130, 0, Math.PI * 2);
      ctx.fill();

      // 3 layered ridges gently gliding
      const ridges = isLight
        ? [
            { y: h * 0.62, amp: 82, spd: 8, freq: 0.0042, col: 'rgba(100,116,139,0.34)' },
            { y: h * 0.73, amp: 64, spd: 14, freq: 0.0055, col: 'rgba(51,65,85,0.38)' },
            { y: h * 0.84, amp: 48, spd: 22, freq: 0.007, col: 'rgba(15,23,42,0.42)' },
          ]
        : [
            { y: h * 0.62, amp: 84, spd: 8, freq: 0.0042, col: 'rgba(51,65,85,0.48)' },
            { y: h * 0.73, amp: 64, spd: 14, freq: 0.0055, col: 'rgba(30,41,59,0.62)' },
            { y: h * 0.84, amp: 48, spd: 22, freq: 0.007, col: 'rgba(15,23,42,0.78)' },
          ];
      for (let ri = 0; ri < ridges.length; ri++) {
        const rd = ridges[ri];
        ctx.fillStyle = rd.col;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const px = x + t * rd.spd;
          const ry =
            rd.y -
            Math.abs(Math.sin(px * rd.freq)) * rd.amp -
            Math.sin(px * rd.freq * 2.3) * (rd.amp * 0.3);
          ctx.lineTo(x, ry);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // Crisp rim highlight catching sunlight/moonlight along peak ridge
        ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.42)' : 'rgba(186,230,253,0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const px = x + t * rd.spd;
          const ry =
            rd.y -
            Math.abs(Math.sin(px * rd.freq)) * rd.amp -
            Math.sin(px * rd.freq * 2.3) * (rd.amp * 0.3);
          if (x === 0) ctx.moveTo(x, ry);
          else ctx.lineTo(x, ry);
        }
        ctx.stroke();

        // Valley atmospheric mist veil between ridges
        if (ri < 2) {
          const mist = ctx.createLinearGradient(0, rd.y - 10, 0, rd.y + 95);
          mist.addColorStop(0, 'rgba(255,255,255,0)');
          mist.addColorStop(0.6, isLight ? 'rgba(241,245,249,0.24)' : 'rgba(148,163,184,0.10)');
          mist.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = mist;
          ctx.fillRect(0, rd.y - 10, w, 105);
        }
      }
    } else if (mode === 'lake') {
      const horizonY = h * 0.56;
      // Stars above horizon in dark/fazo
      if (!isLight) {
        for (const st of objs) {
          const tw = 0.35 + 0.65 * Math.sin(t * st.freq + st.phase);
          ctx.fillStyle = `rgba(255,255,255,${(st.alpha * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Orb on horizon
      const ox = w * 0.52;
      const orbG = ctx.createRadialGradient(ox, horizonY - 24, 6, ox, horizonY - 24, 150);
      orbG.addColorStop(0, isLight ? 'rgba(255,251,235,0.95)' : 'rgba(241,245,249,0.92)');
      orbG.addColorStop(0.26, isLight ? 'rgba(251,191,36,0.5)' : 'rgba(186,230,253,0.42)');
      orbG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(ox, horizonY - 24, 150, 0, Math.PI * 2);
      ctx.fill();

      // Distant mountain range silhouette + mirrored lake reflection
      ctx.fillStyle = isLight ? 'rgba(51,65,85,0.34)' : 'rgba(15,23,42,0.72)';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= w; x += 28) {
        const mh = Math.abs(Math.sin(x * 0.0048)) * 58 + Math.cos(x * 0.011) * 18;
        ctx.lineTo(x, horizonY - mh);
      }
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // Water surface
      const water = ctx.createLinearGradient(0, horizonY, 0, h);
      water.addColorStop(0, isLight ? 'rgba(14,165,233,0.32)' : 'rgba(30,58,138,0.46)');
      water.addColorStop(1, isLight ? 'rgba(2,132,199,0.38)' : 'rgba(2,6,23,0.76)');
      ctx.fillStyle = water;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Soft mirrored silhouette reflection
      ctx.fillStyle = isLight ? 'rgba(51,65,85,0.16)' : 'rgba(15,23,42,0.36)';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= w; x += 28) {
        const mh = Math.abs(Math.sin(x * 0.0048)) * 46 + Math.cos(x * 0.011) * 14;
        ctx.lineTo(x, horizonY + mh + Math.sin(t * 2 + x * 0.04) * 3);
      }
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // Soft atmospheric horizon seam
      const lakeSeam = ctx.createLinearGradient(0, horizonY - 22, 0, horizonY + 24);
      lakeSeam.addColorStop(0, 'rgba(224,242,254,0)');
      lakeSeam.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.26)' : 'rgba(186,230,253,0.16)');
      lakeSeam.addColorStop(1, 'rgba(224,242,254,0)');
      ctx.fillStyle = lakeSeam;
      ctx.fillRect(0, horizonY - 22, w, 46);

      // Smooth rippling elliptical reflection glints (ZERO blocky bars!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 34; i++) {
        const frac = Math.pow(i / 33, 1.3);
        const y = horizonY + 6 + frac * (h - horizonY - 12);
        const sway = Math.sin(t * 1.45 + i * 1.3) * (12 + frac * 42);
        const rx = (16 + frac * 76) * (0.68 + 0.32 * Math.sin(t * 2.1 + i * 1.1));
        const ry = 1.5 + frac * 3.8;
        const alpha = (0.34 - frac * 0.22) * (0.68 + 0.32 * Math.sin(t * 2.8 + i * 0.9));
        ctx.save();
        ctx.translate(ox + sway, y);
        ctx.scale(1, ry / Math.max(1, rx));
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        if (isLight) {
          rg.addColorStop(0, `rgba(255,251,235,${alpha.toFixed(3)})`);
          rg.addColorStop(0.5, `rgba(253,224,71,${(alpha * 0.55).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(253,224,71,0)');
        } else {
          rg.addColorStop(0, `rgba(240,249,255,${alpha.toFixed(3)})`);
          rg.addColorStop(0.5, `rgba(186,230,253,${(alpha * 0.55).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(186,230,253,0)');
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (mode === 'fireworks') {
      fwTimer -= dt;
      if (fwTimer <= 0) {
        spawnFirework();
        fwTimer = 1.2 + Math.random() * 1.6;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * step;
        sp.y += sp.vy * step;
        sp.vy += 0.045 * step; // soft gravity arc
        sp.vx *= Math.pow(0.975, step);
        sp.life += step;
        const frac = sp.life / sp.maxLife;
        if (frac >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const a = Math.pow(1 - frac, 1.35);
        ctx.fillStyle = `rgba(${sp.color}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - frac * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${sp.color}, ${(a * 0.42).toFixed(3)})`;
        ctx.lineWidth = sp.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 3.2, sp.y - sp.vy * 3.2);
        ctx.stroke();
      }
    } else if (mode === 'bokeh') {
      for (const b of objs) {
        b.x += b.vx * step;
        b.y += b.vy * step;
        if (b.x < -b.size) b.x = w + b.size;
        if (b.x > w + b.size) b.x = -b.size;
        if (b.y < -b.size) b.y = h + b.size;
        if (b.y > h + b.size) b.y = -b.size;
        const pulse = 0.75 + 0.25 * Math.sin(t * b.freq + b.phase);
        const a = b.alpha * pulse;
        ctx.save();
        ctx.translate(b.x, b.y);
        if (b.extra === 1) {
          // Soft hexagonal lens aperture bokeh
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3 + 0.2;
            const px = Math.cos(ang) * b.size;
            const py = Math.sin(ang) * b.size;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = `rgba(${b.color}, ${a.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${b.color}, ${(a * 1.45).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          const g = ctx.createRadialGradient(0, 0, b.size * 0.12, 0, 0, b.size);
          g.addColorStop(0, `rgba(${b.color}, ${(a * 0.45).toFixed(3)})`);
          g.addColorStop(0.75, `rgba(${b.color}, ${(a * 1.05).toFixed(3)})`);
          g.addColorStop(1, `rgba(${b.color}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, b.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (mode === 'clouds') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (isLight) {
        sky.addColorStop(0, 'rgba(14,165,233,0.3)');
        sky.addColorStop(0.65, 'rgba(186,230,253,0.22)');
        sky.addColorStop(1, 'rgba(240,249,255,0.08)');
      } else {
        sky.addColorStop(0, 'rgba(15,23,42,0.34)');
        sky.addColorStop(1, 'rgba(30,58,138,0.08)');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const c of objs) {
        c.x += c.vx * step;
        if (c.x > w + 260) c.x = -260;
        drawVolumetricCloud(
          ctx,
          c.x,
          c.y,
          c.size,
          isLight ? '255,255,255' : '186,230,253',
          isLight ? '186,230,253' : '51,65,85',
          c.alpha
        );
      }
    } else if (mode === 'waves') {
      const layers = isLight
        ? [
            { y: h * 0.72, amp: 20, freq: 0.006, spd: 0.9, fill: 'rgba(14,165,233,0.20)', crest: 'rgba(255,255,255,0.58)' },
            { y: h * 0.79, amp: 24, freq: 0.0075, spd: -1.15, fill: 'rgba(2,132,199,0.22)', crest: 'rgba(224,242,254,0.62)' },
            { y: h * 0.87, amp: 26, freq: 0.0088, spd: 1.4, fill: 'rgba(3,105,161,0.26)', crest: 'rgba(255,255,255,0.72)' },
          ]
        : [
            { y: h * 0.72, amp: 20, freq: 0.006, spd: 0.9, fill: 'rgba(14,165,233,0.22)', crest: 'rgba(125,211,252,0.52)' },
            { y: h * 0.79, amp: 24, freq: 0.0075, spd: -1.15, fill: 'rgba(2,132,199,0.26)', crest: 'rgba(186,230,253,0.55)' },
            { y: h * 0.87, amp: 26, freq: 0.0088, spd: 1.4, fill: 'rgba(3,105,161,0.32)', crest: 'rgba(224,242,254,0.68)' },
          ];
      for (const l of layers) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 18) {
          const y = l.y + Math.sin(x * l.freq + t * l.spd) * l.amp + Math.cos(x * l.freq * 1.9 - t * l.spd * 0.6) * (l.amp * 0.35);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = l.fill;
        ctx.fill();

        // Luminous foam crest line
        ctx.beginPath();
        for (let x = 0; x <= w; x += 18) {
          const y = l.y + Math.sin(x * l.freq + t * l.spd) * l.amp + Math.cos(x * l.freq * 1.9 - t * l.spd * 0.6) * (l.amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = l.crest;
        ctx.lineWidth = 2.1;
        ctx.stroke();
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
}
