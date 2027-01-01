import { drawDiffractionStar, drawVolumetricCloud } from './drawHelpers';

export type ExtraScenicMode =
  | 'forest'
  | 'desert'
  | 'moonlight'
  | 'volcano'
  | 'canyon'
  | 'coral'
  | 'milkyway'
  | 'bamboo'
  | 'thundercloud'
  | 'sunrise_sea';

export const EXTRA_SCENIC_IDS = new Set<string>([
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

interface TreeItem {
  xFrac: number;
  hFrac: number;
  wFrac: number;
  layer: number;
}

interface DustItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  color: string;
}

interface FishItem {
  x: number;
  y: number;
  vx: number;
  size: number;
  phase: number;
  layer: number;
}

interface StalkItem {
  xFrac: number;
  width: number;
  layer: number;
  phase: number;
  nodes: number;
}

function drawPineTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, w: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x + w * 0.28, baseY - h * 0.62);
  ctx.lineTo(x + w * 0.14, baseY - h * 0.62);
  ctx.lineTo(x + w * 0.44, baseY - h * 0.34);
  ctx.lineTo(x + w * 0.24, baseY - h * 0.34);
  ctx.lineTo(x + w * 0.54, baseY);
  ctx.lineTo(x - w * 0.54, baseY);
  ctx.lineTo(x - w * 0.24, baseY - h * 0.34);
  ctx.lineTo(x - w * 0.44, baseY - h * 0.34);
  ctx.lineTo(x - w * 0.14, baseY - h * 0.62);
  ctx.lineTo(x - w * 0.28, baseY - h * 0.62);
  ctx.closePath();
  ctx.fill();
}

function drawCrateredMoon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, t: number) {
  // Atmospheric outer halo
  const halo = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 4.2);
  halo.addColorStop(0, 'rgba(226, 232, 240, 0.38)');
  halo.addColorStop(0.32, 'rgba(186, 230, 253, 0.16)');
  halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Moon disc with realistic shaded limb
  const disc = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.1, cx, cy, r);
  disc.addColorStop(0, '#f8fafc');
  disc.addColorStop(0.68, '#e2e8f0');
  disc.addColorStop(1, '#94a3b8');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle maria & crater basins clipped to disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const craters = [
    { ox: -0.25, oy: -0.18, cr: 0.24, a: 0.13 },
    { ox: 0.22, oy: -0.05, cr: 0.18, a: 0.1 },
    { ox: -0.08, oy: 0.26, cr: 0.22, a: 0.11 },
    { ox: 0.3, oy: 0.28, cr: 0.12, a: 0.09 },
    { ox: -0.44, oy: 0.12, cr: 0.1, a: 0.08 },
    { ox: 0.04, oy: -0.38, cr: 0.11, a: 0.08 },
  ];
  for (const c of craters) {
    ctx.fillStyle = `rgba(100, 116, 139, ${c.a})`;
    ctx.beginPath();
    ctx.arc(cx + c.ox * r, cy + c.oy * r, c.cr * r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint shimmer sheen
  ctx.fillStyle = `rgba(255,255,255,${(0.05 + Math.sin(t * 0.6) * 0.02).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(cx - r * 0.32, cy - r * 0.32, r * 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function startExtraScenicLoop(canvas: HTMLCanvasElement, mode: ExtraScenicMode, themeMode: 'light' | 'dark' | 'fazo') {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const isLight = themeMode === 'light';
  let raf = 0;
  let w = 0;
  let h = 0;

  const dust: DustItem[] = [];
  const trees: TreeItem[] = [];
  const fish: FishItem[] = [];
  const stalks: StalkItem[] = [];

  const seed = () => {
    dust.length = 0;
    trees.length = 0;
    fish.length = 0;
    stalks.length = 0;

    if (mode === 'forest') {
      for (let layer = 0; layer < 3; layer++) {
        const count = 18 + layer * 8;
        for (let i = 0; i < count; i++) {
          trees.push({
            xFrac: i / count + (Math.random() - 0.5) * 0.04,
            hFrac: 0.16 + layer * 0.08 + Math.random() * 0.12,
            wFrac: 0.045 + layer * 0.02 + Math.random() * 0.025,
            layer,
          });
        }
      }
      for (let i = 0; i < 48; i++) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: 0.15 + Math.random() * 0.28,
          vy: -0.15 + Math.random() * 0.32,
          size: 1.2 + Math.random() * 2.2,
          alpha: 0.35 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          freq: 1.1 + Math.random() * 1.4,
          color: isLight ? '254,240,138' : '167,243,208',
        });
      }
    } else if (mode === 'desert') {
      for (let i = 0; i < 95; i++) {
        dust.push({
          x: Math.random() * w,
          y: h * (0.35 + Math.random() * 0.65),
          vx: 1.6 + Math.random() * 2.6,
          vy: -0.15 + Math.random() * 0.35,
          size: 0.9 + Math.random() * 2.0,
          alpha: 0.28 + Math.random() * 0.42,
          phase: Math.random() * Math.PI * 2,
          freq: 1.4 + Math.random(),
          color: isLight ? '254,243,199' : '251,191,36',
        });
      }
    } else if (mode === 'moonlight') {
      for (let i = 0; i < 110; i++) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h * 0.78,
          vx: 0,
          vy: 0,
          size: 0.6 + Math.random() * 2.1,
          alpha: 0.3 + Math.random() * 0.68,
          phase: Math.random() * Math.PI * 2,
          freq: 0.8 + Math.random() * 2.0,
          color: i % 5 === 0 ? '186,230,253' : '255,255,255',
        });
      }
      // Drifting cloud wisps
      for (let i = 0; i < 5; i++) {
        fish.push({
          x: (i / 5) * (w + 420) - 210,
          y: h * (0.14 + Math.random() * 0.36),
          vx: 0.16 + Math.random() * 0.22,
          size: 0.8 + Math.random() * 0.85,
          phase: i,
          layer: i % 2,
        });
      }
    } else if (mode === 'volcano') {
      for (let i = 0; i < 92; i++) {
        dust.push({
          x: Math.random() * w,
          y: h * (0.35 + Math.random() * 0.65),
          vx: (Math.random() - 0.5) * 0.9,
          vy: -0.9 - Math.random() * 2.6,
          size: 1.4 + Math.random() * 3.6,
          alpha: 0.5 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          freq: 1.6 + Math.random() * 2.2,
          color: Math.random() > 0.35 ? '251,146,60' : '254,240,138',
        });
      }
    } else if (mode === 'canyon') {
      for (let i = 0; i < 42; i++) {
        dust.push({
          x: Math.random() * w,
          y: h * (0.2 + Math.random() * 0.7),
          vx: 0.22 + Math.random() * 0.55,
          vy: (Math.random() - 0.5) * 0.15,
          size: 1.2 + Math.random() * 2.4,
          alpha: 0.22 + Math.random() * 0.35,
          phase: Math.random() * Math.PI * 2,
          freq: 1 + Math.random(),
          color: '254,215,170',
        });
      }
    } else if (mode === 'coral') {
      for (let i = 0; i < 16; i++) {
        const layer = i % 2;
        fish.push({
          x: Math.random() * w,
          y: h * (0.28 + Math.random() * 0.55),
          vx: (layer === 0 ? 0.55 : 0.95) * (Math.random() > 0.5 ? 1 : -1),
          size: 6 + layer * 4 + Math.random() * 4,
          phase: Math.random() * Math.PI * 2,
          layer,
        });
      }
      for (let i = 0; i < 46; i++) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.2,
          vy: -0.4 - Math.random() * 0.8,
          size: 1.6 + Math.random() * 3.8,
          alpha: 0.25 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          freq: 1.8 + Math.random(),
          color: '186,230,253',
        });
      }
    } else if (mode === 'milkyway') {
      for (let i = 0; i < 220; i++) {
        // 65% clustered along diagonal galactic dust lane
        const inBand = Math.random() < 0.65;
        const u = Math.random();
        const x = u * w;
        const bandY = h * (0.86 - u * 0.72);
        const spread = inBand ? (Math.random() + Math.random() - 1) * h * 0.19 : (Math.random() - 0.5) * h;
        const y = inBand ? bandY + spread : Math.random() * h;
        dust.push({
          x,
          y,
          vx: 0,
          vy: 0,
          size: inBand ? 0.6 + Math.random() * 2.1 : 0.5 + Math.random() * 1.4,
          alpha: 0.26 + Math.random() * 0.72,
          phase: Math.random() * Math.PI * 2,
          freq: 0.7 + Math.random() * 2.4,
          color: Math.random() > 0.72 ? '254,240,138' : Math.random() > 0.45 ? '186,230,253' : '255,255,255',
        });
      }
    } else if (mode === 'bamboo') {
      for (let layer = 0; layer < 3; layer++) {
        const count = 8 + layer * 4;
        for (let i = 0; i < count; i++) {
          stalks.push({
            xFrac: (i + Math.random() * 0.7) / count,
            width: 4 + layer * 4.5 + Math.random() * 3,
            layer,
            phase: Math.random() * Math.PI * 2,
            nodes: 6 + Math.floor(Math.random() * 4),
          });
        }
      }
      for (let i = 0; i < 28; i++) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: 0.3 + Math.random() * 0.45,
          vy: 0.5 + Math.random() * 0.8,
          size: 4 + Math.random() * 4,
          alpha: 0.45 + Math.random() * 0.38,
          phase: Math.random() * Math.PI * 2,
          freq: 1.5 + Math.random() * 1.5,
          color: '134,239,172',
        });
      }
    } else if (mode === 'thundercloud') {
      for (let i = 0; i < 140; i++) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -3.2,
          vy: 14 + Math.random() * 7,
          size: 14 + Math.random() * 18,
          alpha: 0.16 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2,
          freq: 1,
          color: '186,230,253',
        });
      }
    } else if (mode === 'sunrise_sea') {
      for (let i = 0; i < 10; i++) {
        fish.push({
          x: (i / 10) * w,
          y: h * (0.15 + Math.random() * 0.25),
          vx: 0.12 + Math.random() * 0.18,
          size: 0.7 + Math.random() * 0.65,
          phase: i,
          layer: i % 2,
        });
      }
    }
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  };

  resize();
  let last = performance.now();
  let t = 0;
  let flashAlpha = 0;
  let flashX = 0.5;
  let flashTimer = 2.8;

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const step = dt * 60;
    t += dt;
    ctx.clearRect(0, 0, w, h);

    if (mode === 'forest') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (isLight) {
        sky.addColorStop(0, 'rgba(186,230,253,0.42)');
        sky.addColorStop(0.55, 'rgba(209,250,229,0.34)');
        sky.addColorStop(1, 'rgba(16,185,129,0.18)');
      } else {
        sky.addColorStop(0, 'rgba(2,26,20,0.42)');
        sky.addColorStop(0.55, 'rgba(6,48,37,0.34)');
        sky.addColorStop(1, 'rgba(4,20,16,0.55)');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Diagonal golden god-rays filtering through mist
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const bx = w * (0.18 + i * 0.22) + Math.sin(t * 0.25 + i) * 30;
        const rayG = ctx.createLinearGradient(bx, 0, bx - 120, h * 0.85);
        rayG.addColorStop(0, isLight ? 'rgba(254,249,195,0.28)' : 'rgba(110,231,183,0.14)');
        rayG.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rayG;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 90, 0);
        ctx.lineTo(bx - 60, h);
        ctx.lineTo(bx - 180, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const colors = isLight
        ? ['rgba(52,110,96,0.26)', 'rgba(20,83,65,0.42)', 'rgba(6,48,38,0.62)']
        : ['rgba(17,58,52,0.42)', 'rgba(9,40,36,0.62)', 'rgba(2,18,16,0.82)'];
      for (let layer = 0; layer < 3; layer++) {
        const baseY = h * (0.86 + layer * 0.07);
        for (const tr of trees) {
          if (tr.layer !== layer) continue;
          drawPineTree(ctx, tr.xFrac * w, baseY, tr.hFrac * h, tr.wFrac * w, colors[layer]);
        }
        // Misty depth veil between tree layers
        const mist = ctx.createLinearGradient(0, baseY - h * 0.2, 0, h);
        mist.addColorStop(0, 'rgba(0,0,0,0)');
        mist.addColorStop(1, isLight ? 'rgba(236,253,245,0.22)' : 'rgba(16,185,129,0.06)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, baseY - h * 0.2, w, h);
      }

      for (const p of dust) {
        p.x += p.vx * step;
        p.y += (p.vy + Math.sin(t * p.freq + p.phase) * 0.18) * step;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;
        const a = p.alpha * (0.55 + 0.45 * Math.sin(t * p.freq + p.phase));
        ctx.fillStyle = `rgba(${p.color},${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'desert') {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      if (isLight) {
        sky.addColorStop(0, 'rgba(56,189,248,0.42)');
        sky.addColorStop(0.58, 'rgba(254,215,170,0.42)');
        sky.addColorStop(1, 'rgba(251,146,60,0.34)');
      } else {
        sky.addColorStop(0, 'rgba(23,14,40,0.48)');
        sky.addColorStop(0.62, 'rgba(124,45,18,0.38)');
        sky.addColorStop(1, 'rgba(217,119,6,0.32)');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Warm low desert sun
      const sunX = w * 0.68;
      const sunY = h * 0.34;
      const sg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 170);
      sg.addColorStop(0, 'rgba(255,251,235,0.92)');
      sg.addColorStop(0.28, 'rgba(251,191,36,0.52)');
      sg.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 170, 0, Math.PI * 2);
      ctx.fill();

      const dunes = isLight
        ? [
            { y: 0.56, amp: 38, freq: 0.0022, off: 0.4, c1: 'rgba(251,191,36,0.42)', c2: 'rgba(217,119,6,0.35)' },
            { y: 0.68, amp: 46, freq: 0.0028, off: 2.1, c1: 'rgba(245,158,11,0.52)', c2: 'rgba(180,83,9,0.45)' },
            { y: 0.82, amp: 34, freq: 0.0036, off: 4.0, c1: 'rgba(217,119,6,0.62)', c2: 'rgba(120,53,15,0.55)' },
          ]
        : [
            { y: 0.56, amp: 38, freq: 0.0022, off: 0.4, c1: 'rgba(180,83,9,0.45)', c2: 'rgba(67,20,7,0.68)' },
            { y: 0.68, amp: 46, freq: 0.0028, off: 2.1, c1: 'rgba(146,64,14,0.58)', c2: 'rgba(42,15,5,0.78)' },
            { y: 0.82, amp: 34, freq: 0.0036, off: 4.0, c1: 'rgba(120,53,15,0.68)', c2: 'rgba(20,9,4,0.88)' },
          ];
      for (const d of dunes) {
        const g = ctx.createLinearGradient(0, h * d.y - d.amp, 0, h);
        g.addColorStop(0, d.c1);
        g.addColorStop(1, d.c2);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 22) {
          const y = h * d.y + Math.sin(x * d.freq + d.off + t * 0.04) * d.amp + Math.cos(x * d.freq * 0.6 + d.off) * d.amp * 0.4;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      // Blowing sand wisps (soft tapered streaks, zero rectangles)
      for (const p of dust) {
        p.x += p.vx * step;
        p.y += p.vy * step;
        if (p.x > w + 20) p.x = -20;
        const a = p.alpha * (0.45 + 0.55 * Math.sin(t * p.freq + p.phase));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3.8);
        g.addColorStop(0, `rgba(${p.color},${a.toFixed(3)})`);
        g.addColorStop(1, `rgba(${p.color},0)`);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, 0.28);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (mode === 'moonlight') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, isLight ? 'rgba(15,23,42,0.52)' : 'rgba(2,6,23,0.48)');
      sky.addColorStop(0.65, isLight ? 'rgba(30,58,138,0.34)' : 'rgba(15,23,42,0.36)');
      sky.addColorStop(1, 'rgba(30,41,59,0.22)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const s of dust) {
        const a = s.alpha * (0.42 + 0.58 * Math.sin(t * s.freq + s.phase));
        if (s.size >= 1.7) drawDiffractionStar(ctx, s.x, s.y, s.size, s.color, a);
        else {
          ctx.fillStyle = `rgba(${s.color},${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      drawCrateredMoon(ctx, w * 0.72, h * 0.24, Math.min(w, h) * 0.085, t);

      for (const cl of fish) {
        cl.x += cl.vx * step;
        if (cl.x > w + 260) cl.x = -260;
        drawVolumetricCloud(ctx, cl.x, cl.y, cl.size, '148,163,184', '30,41,59', 0.16);
      }
    } else if (mode === 'volcano') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, 'rgba(9,6,14,0.56)');
      sky.addColorStop(0.62, 'rgba(69,10,10,0.42)');
      sky.addColorStop(1, 'rgba(234,88,12,0.38)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Molten crater glow rising from bottom
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.96, 20, w * 0.5, h * 0.9, w * 0.55);
      glow.addColorStop(0, `rgba(254,215,170,${(0.45 + 0.1 * Math.sin(t * 2.1)).toFixed(3)})`);
      glow.addColorStop(0.28, 'rgba(234,88,12,0.36)');
      glow.addColorStop(1, 'rgba(15,6,6,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, h * 0.35, w, h * 0.65);

      // Basalt volcano silhouette
      ctx.fillStyle = 'rgba(18,12,14,0.88)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.16, h * 0.72);
      ctx.lineTo(w * 0.39, h * 0.52);
      ctx.lineTo(w * 0.46, h * 0.56);
      ctx.lineTo(w * 0.54, h * 0.54);
      ctx.lineTo(w * 0.64, h * 0.58);
      ctx.lineTo(w * 0.85, h * 0.76);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Glowing lava vein fissures
      ctx.strokeStyle = `rgba(251,146,60,${(0.65 + 0.25 * Math.sin(t * 3)).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(w * 0.47, h * 0.55);
      ctx.lineTo(w * 0.44, h * 0.72);
      ctx.lineTo(w * 0.38, h * 0.86);
      ctx.moveTo(w * 0.52, h * 0.55);
      ctx.lineTo(w * 0.56, h * 0.74);
      ctx.lineTo(w * 0.62, h * 0.92);
      ctx.stroke();

      for (const e of dust) {
        e.x += (e.vx + Math.sin(t * e.freq + e.phase) * 0.5) * step;
        e.y += e.vy * step;
        if (e.y < -20) {
          e.y = h * (0.56 + Math.random() * 0.42);
          e.x = w * (0.3 + Math.random() * 0.4);
        }
        const a = e.alpha * (0.55 + 0.45 * Math.sin(t * 4 + e.phase));
        ctx.fillStyle = `rgba(234,88,12,${(a * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${e.color},${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'canyon') {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
      sky.addColorStop(0, isLight ? 'rgba(14,165,233,0.42)' : 'rgba(49,46,129,0.48)');
      sky.addColorStop(0.55, 'rgba(251,146,60,0.44)');
      sky.addColorStop(1, 'rgba(254,215,170,0.34)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Stepped sandstone canyon strata
      const strata = [
        { y: 0.54, c: isLight ? 'rgba(194,65,12,0.36)' : 'rgba(154,52,18,0.48)', pts: [0, 0.22, 0.28, 0.44, 0.5, 0.72, 0.76, 1] },
        { y: 0.68, c: isLight ? 'rgba(154,52,18,0.5)' : 'rgba(124,45,18,0.62)', pts: [0, 0.14, 0.18, 0.36, 0.46, 0.68, 0.84, 1] },
        { y: 0.82, c: isLight ? 'rgba(124,45,18,0.64)' : 'rgba(67,20,7,0.78)', pts: [0, 0.18, 0.3, 0.52, 0.66, 0.8, 0.9, 1] },
      ];
      for (let i = 0; i < strata.length; i++) {
        const s = strata[i];
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let k = 0; k < s.pts.length; k++) {
          const px = s.pts[k] * w;
          const stepH = k % 2 === 0 ? -h * 0.06 : h * 0.025;
          ctx.lineTo(px, h * s.y + stepH + Math.sin(k * 2 + i) * 14);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      for (const p of dust) {
        p.x += p.vx * step;
        if (p.x > w + 10) p.x = -10;
        ctx.fillStyle = `rgba(${p.color},${p.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'coral') {
      const sea = ctx.createLinearGradient(0, 0, 0, h);
      sea.addColorStop(0, isLight ? 'rgba(6,182,212,0.44)' : 'rgba(8,145,178,0.38)');
      sea.addColorStop(0.6, isLight ? 'rgba(14,116,144,0.42)' : 'rgba(12,74,110,0.46)');
      sea.addColorStop(1, 'rgba(8,47,73,0.68)');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, w, h);

      // Underwater sunlight shafts
      for (let i = 0; i < 6; i++) {
        const sx = w * (0.12 + i * 0.16) + Math.sin(t * 0.4 + i) * 28;
        const rg = ctx.createLinearGradient(sx, 0, sx + 60, h * 0.78);
        rg.addColorStop(0, 'rgba(165,243,252,0.22)');
        rg.addColorStop(1, 'rgba(165,243,252,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 68, 0);
        ctx.lineTo(sx + 140, h * 0.85);
        ctx.lineTo(sx + 30, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // Swaying kelp silhouettes along floor
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.52)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const kx = (i / 15) * w;
        const kh = h * (0.12 + (i % 3) * 0.06);
        const sway = Math.sin(t * 1.4 + i * 0.9) * 18;
        ctx.lineWidth = 4 + (i % 3) * 2;
        ctx.beginPath();
        ctx.moveTo(kx, h);
        ctx.quadraticCurveTo(kx + sway, h - kh * 0.55, kx + sway * 1.4, h - kh);
        ctx.stroke();
      }

      // Tiny swimming fish silhouettes
      for (const f of fish) {
        f.x += f.vx * step;
        if (f.x > w + 30) f.x = -30;
        if (f.x < -30) f.x = w + 30;
        const fy = f.y + Math.sin(t * 2 + f.phase) * 8;
        const dir = f.vx >= 0 ? 1 : -1;
        ctx.save();
        ctx.translate(f.x, fy);
        ctx.scale(dir, 1);
        ctx.fillStyle = f.layer === 0 ? 'rgba(165,243,252,0.34)' : 'rgba(224,242,254,0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 0, f.size, f.size * 0.45, 0, 0, Math.PI * 2);
        ctx.moveTo(-f.size * 0.85, 0);
        ctx.lineTo(-f.size * 1.55, -f.size * 0.48);
        ctx.lineTo(-f.size * 1.55, f.size * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Rising micro-bubbles
      for (const b of dust) {
        b.y += b.vy * step;
        b.x += Math.sin(t * b.freq + b.phase) * 0.35;
        if (b.y < -12) {
          b.y = h + 12;
          b.x = Math.random() * w;
        }
        ctx.strokeStyle = `rgba(${b.color},${b.alpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (mode === 'milkyway') {
      // Rich diagonal galactic dust lane clouds with TRUE elliptical soft fade (zero hard edges!)
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(-0.46);
      const bands = [
        { oy: 0, rw: w * 0.78, rh: h * 0.28, c: '99, 102, 241', a: 0.26 },
        { oy: -22, rw: w * 0.68, rh: h * 0.18, c: '56, 189, 248', a: 0.22 },
        { oy: 14, rw: w * 0.54, rh: h * 0.14, c: '251, 191, 36', a: 0.22 },
        { oy: 0, rw: w * 0.42, rh: h * 0.10, c: '244, 114, 182', a: 0.18 },
      ];
      for (const b of bands) {
        ctx.save();
        ctx.translate(0, b.oy);
        ctx.scale(1, b.rh / b.rw);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, b.rw);
        g.addColorStop(0, `rgba(${b.c}, ${b.a})`);
        g.addColorStop(0.45, `rgba(${b.c}, ${(b.a * 0.48).toFixed(3)})`);
        g.addColorStop(1, `rgba(${b.c}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.rw, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      for (const s of dust) {
        const a = s.alpha * (0.45 + 0.55 * Math.sin(t * s.freq + s.phase));
        if (s.size >= 1.85) drawDiffractionStar(ctx, s.x, s.y, s.size * 1.1, s.color, a);
        else {
          ctx.fillStyle = `rgba(${s.color},${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (mode === 'bamboo') {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, isLight ? 'rgba(187,247,208,0.42)' : 'rgba(6,78,59,0.42)');
      bg.addColorStop(1, isLight ? 'rgba(16,185,129,0.22)' : 'rgba(2,26,20,0.62)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const colors = isLight
        ? ['rgba(22,101,52,0.2)', 'rgba(21,128,61,0.34)', 'rgba(20,83,45,0.52)']
        : ['rgba(16,185,129,0.16)', 'rgba(5,150,105,0.28)', 'rgba(4,47,36,0.68)'];
      for (let layer = 0; layer < 3; layer++) {
        for (const st of stalks) {
          if (st.layer !== layer) continue;
          const x = st.xFrac * w;
          const sway = Math.sin(t * 0.9 + st.phase) * (8 + layer * 4);
          ctx.strokeStyle = colors[layer];
          ctx.lineWidth = st.width;
          ctx.beginPath();
          ctx.moveTo(x, h + 10);
          ctx.quadraticCurveTo(x + sway * 0.5, h * 0.5, x + sway, -10);
          ctx.stroke();

          // Bamboo segment nodes
          ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.35)' : 'rgba(167,243,208,0.22)';
          ctx.lineWidth = 1.6;
          for (let n = 1; n < st.nodes; n++) {
            const f = n / st.nodes;
            const nx = x + sway * f * f;
            const ny = h * (1 - f);
            ctx.beginPath();
            ctx.moveTo(nx - st.width * 0.65, ny);
            ctx.lineTo(nx + st.width * 0.65, ny);
            ctx.stroke();
          }
        }
      }
      for (const l of dust) {
        l.x += l.vx * step;
        l.y += l.vy * step;
        if (l.y > h + 14) {
          l.y = -14;
          l.x = Math.random() * w;
        }
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(t + l.phase);
        ctx.fillStyle = `rgba(${l.color},${l.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, l.size * 1.4, l.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (mode === 'thundercloud') {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        flashAlpha = 0.85;
        flashX = 0.2 + Math.random() * 0.6;
        flashTimer = 2.6 + Math.random() * 3.8;
      }
      flashAlpha = Math.max(0, flashAlpha - dt * 2.4);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, 'rgba(15,23,42,0.72)');
      sky.addColorStop(0.55, 'rgba(30,41,59,0.52)');
      sky.addColorStop(1, 'rgba(15,23,42,0.34)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Sheet lightning inside clouds
      if (flashAlpha > 0.02) {
        const fg = ctx.createRadialGradient(w * flashX, h * 0.16, 15, w * flashX, h * 0.22, w * 0.48);
        fg.addColorStop(0, `rgba(224,242,254,${(flashAlpha * 0.72).toFixed(3)})`);
        fg.addColorStop(0.45, `rgba(56,189,248,${(flashAlpha * 0.28).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(15,23,42,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h * 0.72);
      }

      // Sculpted rolling dark cloud bank across top
      for (let i = 0; i < 8; i++) {
        const cx = ((i * w) / 6 + t * 14) % (w + 300) - 150;
        drawVolumetricCloud(ctx, cx, h * (0.08 + (i % 2) * 0.08), 1.4 + (i % 3) * 0.35, '100,116,139', '15,23,42', 0.45);
      }

      // Heavy slanted rain curtains
      ctx.lineCap = 'round';
      for (const r of dust) {
        r.x += r.vx * step;
        r.y += r.vy * step;
        if (r.y > h + 20) {
          r.y = -20;
          r.x = Math.random() * (w + 180);
        }
        ctx.strokeStyle = `rgba(${r.color},${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.size * 0.24, r.y + r.size);
        ctx.stroke();
      }
    } else if (mode === 'sunrise_sea') {
      const hy = h * 0.56;
      const sky = ctx.createLinearGradient(0, 0, 0, hy + 48);
      sky.addColorStop(0, isLight ? 'rgba(14,165,233,0.46)' : 'rgba(15,23,42,0.72)');
      sky.addColorStop(0.38, isLight ? 'rgba(56,189,248,0.34)' : 'rgba(49,46,129,0.42)');
      sky.addColorStop(0.72, 'rgba(234,88,12,0.34)');
      sky.addColorStop(0.92, 'rgba(251,191,36,0.44)');
      sky.addColorStop(1, 'rgba(254,240,138,0.0)');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, hy + 48);

      const sx = w * 0.5;
      // Wide atmospheric sunrise scattering dome
      const wideGlow = ctx.createRadialGradient(sx, hy, 12, sx, hy, Math.max(w * 0.55, 360));
      wideGlow.addColorStop(0, 'rgba(255,251,235,0.88)');
      wideGlow.addColorStop(0.14, 'rgba(253,224,71,0.52)');
      wideGlow.addColorStop(0.36, 'rgba(249,115,22,0.24)');
      wideGlow.addColorStop(0.7, 'rgba(124,45,18,0.08)');
      wideGlow.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = wideGlow;
      ctx.beginPath();
      ctx.arc(sx, hy, Math.max(w * 0.55, 360), 0, Math.PI * 2);
      ctx.fill();

      // Soft cirrus/stratus dawn wisps lit from below
      for (const cl of fish) {
        cl.x += cl.vx * step;
        if (cl.x > w + 280) cl.x = -280;
        drawVolumetricCloud(ctx, cl.x, cl.y, cl.size * 1.15, '255,237,213', '194,65,12', 0.28);
      }

      // Deep reflective ocean gradient starting smoothly from horizon
      const water = ctx.createLinearGradient(0, hy, 0, h);
      water.addColorStop(0, 'rgba(124,45,18,0.36)');
      water.addColorStop(0.16, 'rgba(30,41,82,0.56)');
      water.addColorStop(0.55, 'rgba(15,23,42,0.72)');
      water.addColorStop(1, 'rgba(2,6,23,0.86)');
      ctx.fillStyle = water;
      ctx.fillRect(0, hy, w, h - hy);

      // Soft atmospheric horizon mist seam (eliminates harsh cut line)
      const seam = ctx.createLinearGradient(0, hy - 26, 0, hy + 28);
      seam.addColorStop(0, 'rgba(254,215,170,0)');
      seam.addColorStop(0.5, 'rgba(254,215,170,0.28)');
      seam.addColorStop(1, 'rgba(254,215,170,0)');
      ctx.fillStyle = seam;
      ctx.fillRect(0, hy - 26, w, 54);

      // Smooth perspective sun reflection cone (layered soft ellipses — ZERO rectangular bars!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const coneG = ctx.createRadialGradient(sx, hy + 8, 6, sx, hy + (h - hy) * 0.42, (h - hy) * 0.72);
      coneG.addColorStop(0, 'rgba(254,240,138,0.52)');
      coneG.addColorStop(0.32, 'rgba(251,146,60,0.22)');
      coneG.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = coneG;
      ctx.beginPath();
      ctx.ellipse(sx, hy + (h - hy) * 0.42, 220, (h - hy) * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 42; i++) {
        const frac = Math.pow(i / 41, 1.35);
        const y = hy + 6 + frac * (h - hy - 14);
        const spread = 18 + frac * 175;
        const sway = Math.sin(t * 1.45 + i * 1.37) * spread * 0.34;
        const rx = (18 + frac * 78) * (0.65 + 0.35 * Math.sin(t * 2.1 + i * 0.9));
        const ry = 1.6 + frac * 4.2;
        const a = (0.34 - frac * 0.22) * (0.68 + 0.32 * Math.sin(t * 2.7 + i * 1.7));
        ctx.save();
        ctx.translate(sx + sway, y);
        ctx.scale(1, ry / Math.max(1, rx));
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        rg.addColorStop(0, `rgba(255,251,235,${(a * 1.15).toFixed(3)})`);
        rg.addColorStop(0.45, `rgba(253,224,71,${(a * 0.65).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Subtle rolling dark wave silhouettes for real 3D ocean depth
      ctx.save();
      for (let wv = 0; wv < 4; wv++) {
        const baseY = hy + (h - hy) * (0.28 + wv * 0.2);
        ctx.strokeStyle = `rgba(255,237,213,${(0.06 + wv * 0.015).toFixed(3)})`;
        ctx.lineWidth = 1.2 + wv * 0.35;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const wy = baseY + Math.sin(x * (0.008 - wv * 0.001) + t * (0.7 + wv * 0.15) + wv * 2) * (3 + wv * 2);
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      ctx.restore();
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
