import React, { useEffect, useRef, useState } from 'react';
import { BackgroundLayerId } from '../shared/theme';
import { BG_MOTION_EVENT, BgMotionMode } from '../shared/live-weather';
import { readBgMotionMode } from '../lib/liveWeather';
import { getRealScenePhoto } from './canvas/realPhotos';

interface Props {
  id: BackgroundLayerId;
  blur?: number;
  blend?: boolean;
}

/**
 * Renders a flagship photorealistic background with:
 * - Real high-resolution photography
 * - Smooth Ken Burns slow-motion camera drift
 * - Subtle 3D mouse parallax perspective depth
 * - Crisp live atmospheric particle / shimmer overlay (stars, mist, sun glints, dust motes)
 */
export function RealScenePhotoLayer({ id, blur = 0, blend = false }: Props) {
  const photo = getRealScenePhoto(id);
  const photoRef = useRef<HTMLImageElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [motionMode, setMotionMode] = useState<BgMotionMode>(() => readBgMotionMode());

  useEffect(() => {
    setPhotoFailed(false);
  }, [photo]);

  useEffect(() => {
    const onMotion = (e: Event) => {
      const detail = (e as CustomEvent<BgMotionMode>).detail;
      if (detail) setMotionMode(detail);
    };
    window.addEventListener(BG_MOTION_EVENT, onMotion);
    return () => window.removeEventListener(BG_MOTION_EVENT, onMotion);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || motionMode === 'static') {
      if (photoRef.current) {
        photoRef.current.style.transform = 'scale(1.04)';
      }
      return;
    }

    // Smooth 3D pointer parallax & magnetic tilt on the photograph layer
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let rafP = 0;
    const strength = motionMode === 'mouse' ? 1.55 : 1.0;

    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * -30 * strength;
      ty = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * -20 * strength;
    };

    const tickP = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      if (photoRef.current) {
        const ry = (cx / -30) * 1.65;
        const rx = (cy / 20) * 1.25;
        photoRef.current.style.transform = `perspective(1200px) translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.1)`;
      }
      rafP = window.requestAnimationFrame(tickP);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    rafP = window.requestAnimationFrame(tickP);

    return () => {
      window.cancelAnimationFrame(rafP);
      window.removeEventListener('pointermove', onMove);
    };
  }, [motionMode]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || motionMode === 'static') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    type Mote = { x: number; y: number; r: number; vx: number; vy: number; a: number; ph: number };
    const isStar = id === 'galaxy' || id === 'aurora_curtain' || id === 'cosmos' || id === 'moonlight' || id === 'milkyway' || id === 'meteors' || id === 'eclipse' || id === 'dusk';
    const isSpark = id === 'sunrise_sea' || id === 'lake' || id === 'summer' || id === 'waves' || id === 'caustics' || id === 'ripples';
    const isWater = isSpark || id === 'waterfall' || id === 'coral' || id === 'bubbles';
    const isAurora = id === 'aurora_curtain' || id === 'spectrum';
    const isCloudDrift = id === 'mountains' || id === 'clouds' || id === 'fog' || id === 'dawn' || id === 'horizon';
    const isWindRibbon = id === 'wind' || id === 'desert' || id === 'canyon';
    const isEmber = id === 'volcano' || id === 'embers' || id === 'fireworks';
    const isBubble = id === 'coral' || id === 'bubbles';
    const isSnow = id === 'snow' || id === 'frost';
    const isRain = id === 'rain' || id === 'thundercloud' || id === 'storm';
    const isPetal = id === 'spring';
    const isLeaf = id === 'autumn';
    const isFirefly = id === 'fireflies' || id === 'lanterns';
    const isMist = id === 'waterfall' || id === 'fog';
    const isStormFlash = id === 'storm' || id === 'lightning' || id === 'thundercloud';
    const isRoutes = id === 'routes';
    const isRunway = id === 'grid';
    const isHorizon = id === 'horizon';
    const count = id === 'cosmos' || id === 'milkyway'
      ? 60
      : isRain
        ? 72
        : isSnow
          ? 56
          : isStar
            ? 46
            : isEmber
              ? 44
              : isBubble || isFirefly
                ? 36
                : isPetal || isLeaf
                  ? 28
                  : isMist
                    ? 26
                    : isRoutes
                      ? 24
                      : 26;
    const motes: Mote[] = Array.from({ length: count }, (_, i) => {
      const rnd = (s: number) => {
        const x = Math.sin((i + 1) * s * 12.9898) * 43758.5453;
        return x - Math.floor(x);
      };
      return {
        x: isSpark ? w * (0.22 + rnd(1.3) * 0.56) : rnd(1.7) * w,
        y: isSpark
          ? h * (0.5 + rnd(2.1) * 0.46)
          : isStar
            ? rnd(2.7) * h * (id === 'cosmos' || id === 'eclipse' ? 1.0 : 0.68)
            : isEmber
              ? h * (0.3 + rnd(2.9) * 0.7)
              : isRoutes
                ? rnd(2.5) * h * 0.55
                : rnd(3.1) * h,
        r: isStar
          ? 0.9 + rnd(4.1) * (id === 'cosmos' ? 2.5 : 2.1)
          : isRain
            ? 14 + rnd(4.2) * 20
            : isSnow
              ? 1.2 + rnd(4.4) * 3.0
              : isEmber
                ? 1.1 + rnd(4.3) * 2.6
                : isBubble
                  ? 2.2 + rnd(4.5) * 6.5
                  : isPetal || isLeaf
                    ? 2.8 + rnd(4.7) * 4.2
                    : isMist
                      ? 24 + rnd(5.3) * 52
                      : 1.4 + rnd(3.9) * 3.0,
        vx: isRain
          ? -(55 + rnd(6.0) * 35)
          : isSnow
            ? (rnd(6.2) - 0.5) * 24
            : isPetal || isLeaf
              ? 18 + rnd(6.3) * 28
              : id === 'desert' || id === 'canyon' || id === 'wind' || id === 'dandelion'
                ? 14 + rnd(6.1) * 22
                : isEmber
                  ? (rnd(6.3) - 0.35) * 18
                  : isBubble
                    ? (rnd(6.4) - 0.5) * 10
                    : isFirefly
                      ? (rnd(6.6) - 0.5) * 12
                      : 4 + rnd(6.5) * 9,
        vy: isRain
          ? 340 + rnd(7.0) * 220
          : isSnow
            ? 24 + rnd(7.2) * 42
            : isPetal || isLeaf
              ? 16 + rnd(7.3) * 26
              : isEmber
                ? -(22 + rnd(7.1) * 34)
                : isBubble
                  ? -(16 + rnd(7.2) * 26)
                  : isFirefly
                    ? -(6 + rnd(7.4) * 12)
                    : isMist
                      ? -(4 + rnd(7.3) * 10)
                      : -(1 + rnd(7.5) * 4),
        a: isRain
          ? 0.14 + rnd(8.1) * 0.22
          : isSnow
            ? 0.38 + rnd(8.2) * 0.48
            : isStar
              ? 0.45 + rnd(8.3) * 0.5
              : isEmber
                ? 0.55 + rnd(8.4) * 0.42
                : isBubble
                  ? 0.24 + rnd(8.5) * 0.34
                  : isSpark
                    ? 0.3 + rnd(8.7) * 0.48
                    : isMist
                      ? 0.04 + rnd(8.9) * 0.05
                      : 0.24 + rnd(9.1) * 0.34,
        ph: rnd(9.7) * Math.PI * 2,
      };
    });

    // Live aviation great-circle arcs over NASA night-Earth view for 'routes'
    const flightArcs = [
      { ax: 0.22, ay: 0.72, bx: 0.54, by: 0.52, cx: 0.37, cy: 0.36, sp: 0.14, off: 0.0, col: '251,191,36' },
      { ax: 0.54, ay: 0.52, bx: 0.84, by: 0.68, cx: 0.72, cy: 0.34, sp: 0.12, off: 0.35, col: '56,189,248' },
      { ax: 0.34, ay: 0.62, bx: 0.76, by: 0.60, cx: 0.55, cy: 0.28, sp: 0.11, off: 0.62, col: '254,240,138' },
      { ax: 0.16, ay: 0.66, bx: 0.46, by: 0.68, cx: 0.31, cy: 0.44, sp: 0.15, off: 0.18, col: '125,211,252' },
      { ax: 0.60, ay: 0.66, bx: 0.88, by: 0.54, cx: 0.76, cy: 0.42, sp: 0.13, off: 0.80, col: '52,211,153' },
    ];

    let raf = 0;
    let last = performance.now();
    let lastStrikeIdx = -1;
    let ptrX = w * 0.5;
    let ptrY = h * 0.5;
    let ptrVx = 0;
    let ptrEnergy = 0;
    const pointerRipples: Array<{ x: number; y: number; r: number; a: number; maxR: number }> = [];

    const onPtrMove = (e: PointerEvent) => {
      const dx = e.clientX - ptrX;
      const dy = e.clientY - ptrY;
      ptrX = e.clientX;
      ptrY = e.clientY;
      ptrVx = Math.max(-180, Math.min(180, dx * 6));
      const spd = Math.hypot(dx, dy);
      ptrEnergy = Math.min(1, ptrEnergy + spd * 0.02);
      // Spawn smooth interactive ripples when moving mouse over water or anywhere in mouse-reactive mode
      if (isWater || motionMode === 'mouse') {
        if (spd > 6 && pointerRipples.length < 12) {
          pointerRipples.push({
            x: e.clientX,
            y: e.clientY,
            r: 5,
            a: isWater ? 0.62 : 0.42,
            maxR: isWater ? 95 : 68,
          });
        }
      }
    };
    window.addEventListener('pointermove', onPtrMove, { passive: true });

    const frame = (ts: number) => {
      const rawDt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const dt = motionMode === 'mouse' ? rawDt * (0.14 + ptrEnergy * 2.1) : rawDt;
      const t = ts * 0.001;
      ptrEnergy *= 0.94;
      ptrVx *= 0.92;

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';

      // Subtle live meteors across deep-space & starry scenes
      if (id === 'cosmos' || id === 'milkyway' || id === 'meteors' || id === 'galaxy' || id === 'moonlight') {
        // Gentle drifting translucent cosmic nebula glow
        for (let n = 0; n < 2; n++) {
          const nx = w * (0.28 + n * 0.44) + Math.sin(t * 0.14 + n * 2.1) * 90;
          const ny = h * (0.3 + n * 0.25) + Math.cos(t * 0.11 + n * 1.7) * 45;
          const nr = Math.max(w, h) * 0.26;
          const ng = ctx.createRadialGradient(nx, ny, 10, nx, ny, nr);
          ng.addColorStop(0, n === 0 ? 'rgba(99,102,241,0.12)' : 'rgba(56,189,248,0.10)');
          ng.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = ng;
          ctx.beginPath();
          ctx.arc(nx, ny, nr, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let m = 0; m < 2; m++) {
          const cycle = (t * 0.18 + m * 0.52) % 1;
          if (cycle < 0.18) {
            const p = cycle / 0.18;
            const sx = w * (m === 0 ? 0.14 : 0.68) + p * w * 0.3;
            const sy = h * (m === 0 ? 0.14 : 0.2) + p * h * 0.18;
            const fade = Math.sin(p * Math.PI);
            const len = 125;
            const g = ctx.createLinearGradient(sx, sy, sx - len, sy - len * 0.56);
            g.addColorStop(0, `rgba(255,255,255,${(0.95 * fade).toFixed(3)})`);
            g.addColorStop(0.28, `rgba(125,211,252,${(0.6 * fade).toFixed(3)})`);
            g.addColorStop(1, 'rgba(56,189,248,0)');
            ctx.strokeStyle = g;
            ctx.lineWidth = 2.1;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx - len, sy - len * 0.56);
            ctx.stroke();
          }
        }
      }

      // Live shimmering water ripple / caustic wave bands for ocean, lake, waves, waterfall
      if (isWater) {
        const rows = 9;
        for (let r = 0; r < rows; r++) {
          const frac = (r + 0.5) / rows;
          const ry = h * (0.56 + frac * 0.42);
          const waveAlpha = 0.06 + frac * 0.11;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 28) {
            const y = ry + Math.sin(x * 0.014 + t * (1.2 + frac * 0.8) + r * 1.3) * (4 + frac * 7);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = id === 'sunrise_sea'
            ? `rgba(254,240,138,${waveAlpha.toFixed(3)})`
            : `rgba(186,230,253,${waveAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.2 + frac * 1.6;
          ctx.stroke();
        }
      }

      // Undulating emerald/cyan aurora ribbons
      if (isAurora) {
        for (let b = 0; b < 3; b++) {
          const by = h * (0.2 + b * 0.1);
          ctx.beginPath();
          for (let x = 0; x <= w; x += 32) {
            const y = by + Math.sin(x * 0.005 + t * (0.55 + b * 0.12) + b * 2) * 44;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          const ag = ctx.createLinearGradient(0, by - 50, 0, by + 110);
          ag.addColorStop(0, b === 1 ? 'rgba(56,189,248,0.16)' : 'rgba(52,211,153,0.18)');
          ag.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.strokeStyle = ag;
          ctx.lineWidth = 68;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Soft drifting cloud / mist wisps across sky, mountains, dawn, horizon
      if (isCloudDrift) {
        for (let c = 0; c < 4; c++) {
          const cx = ((t * (14 + c * 5) + c * (w * 0.34)) % (w + 360)) - 180;
          const cy = h * (0.18 + c * 0.14);
          const cg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 190);
          cg.addColorStop(0, 'rgba(255,255,255,0.09)');
          cg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 210, 56, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Flowing golden wind/sand ribbons for desert, canyon, wind
      if (isWindRibbon) {
        for (let r = 0; r < 5; r++) {
          const sy = h * (0.28 + r * 0.14);
          const sx = ((t * (95 + r * 24) + r * 260) % (w + 420)) - 220;
          const wg = ctx.createLinearGradient(sx, sy, sx + 220, sy);
          wg.addColorStop(0, 'rgba(254,243,199,0)');
          wg.addColorStop(0.5, 'rgba(254,243,199,0.22)');
          wg.addColorStop(1, 'rgba(254,243,199,0)');
          ctx.strokeStyle = wg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + 110, sy + Math.sin(t * 2 + r) * 18, sx + 220, sy);
          ctx.stroke();
        }
      }

      // Live glowing great-circle airline routes + traveling beacons over Earth-at-night
      if (isRoutes) {
        for (const arc of flightArcs) {
          const ax = arc.ax * w;
          const ay = arc.ay * h;
          const bx = arc.bx * w;
          const by = arc.by * h;
          const cx = arc.cx * w;
          const cy = arc.cy * h;

          // Subtle dashed route path
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = `rgba(${arc.col},0.28)`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.quadraticCurveTo(cx, cy, bx, by);
          ctx.stroke();
          ctx.restore();

          // Hub beacon dots
          for (const [hx, hy] of [[ax, ay], [bx, by]]) {
            const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + arc.off * 8);
            const hg = ctx.createRadialGradient(hx, hy, 0.5, hx, hy, 10);
            hg.addColorStop(0, `rgba(255,255,255,${(0.92 * pulse).toFixed(3)})`);
            hg.addColorStop(0.35, `rgba(${arc.col},${(0.45 * pulse).toFixed(3)})`);
            hg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = hg;
            ctx.beginPath();
            ctx.arc(hx, hy, 10, 0, Math.PI * 2);
            ctx.fill();
          }

          // Animated luminous flight trail + aircraft beacon
          const u = (t * arc.sp + arc.off) % 1;
          const tail = Math.max(0, u - 0.16);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineWidth = 2.4;
          const segs = 12;
          for (let s = 0; s < segs; s++) {
            const t0 = tail + ((u - tail) * s) / segs;
            const t1 = tail + ((u - tail) * (s + 1)) / segs;
            const p0x = (1 - t0) * (1 - t0) * ax + 2 * (1 - t0) * t0 * cx + t0 * t0 * bx;
            const p0y = (1 - t0) * (1 - t0) * ay + 2 * (1 - t0) * t0 * cy + t0 * t0 * by;
            const p1x = (1 - t1) * (1 - t1) * ax + 2 * (1 - t1) * t1 * cx + t1 * t1 * bx;
            const p1y = (1 - t1) * (1 - t1) * ay + 2 * (1 - t1) * t1 * cy + t1 * t1 * by;
            const a = ((s + 1) / segs) * 0.85;
            ctx.strokeStyle = `rgba(${arc.col},${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(p0x, p0y);
            ctx.lineTo(p1x, p1y);
            ctx.stroke();
          }
          const px = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * bx;
          const py = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * by;
          const bg = ctx.createRadialGradient(px, py, 0.4, px, py, 14);
          bg.addColorStop(0, 'rgba(255,255,255,1)');
          bg.addColorStop(0.28, `rgba(${arc.col},0.78)`);
          bg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Sequential glowing centerline runway approach chase lights for 'grid'
      if (isRunway) {
        const vx = w * 0.5;
        const vy = h * 0.445;
        const lights = 9;
        for (let i = 0; i < lights; i++) {
          const depth = Math.pow((i + 1) / lights, 1.9);
          const lx = vx;
          const ly = vy + depth * (h - vy) * 0.94;
          const wave = Math.sin(t * 7.0 - i * 0.95);
          if (wave > 0.35) {
            const strength = (wave - 0.35) / 0.65;
            const r = 6 + depth * 28;
            const lg = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, r);
            lg.addColorStop(0, `rgba(255,252,235,${(0.95 * strength).toFixed(3)})`);
            lg.addColorStop(0.35, `rgba(251,191,36,${(0.55 * strength).toFixed(3)})`);
            lg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.ellipse(lx, ly, r * 1.4, r * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Subtle pulsing navigation strobe on distant winglet for 'horizon'
      if (isHorizon) {
        const beat = Math.pow(Math.max(0, Math.sin(t * 4.2)), 14);
        if (beat > 0.05) {
          const wx = w * 0.141;
          const wy = h * 0.432;
          const wg = ctx.createRadialGradient(wx, wy, 0.5, wx, wy, 36);
          wg.addColorStop(0, `rgba(255,255,255,${(0.9 * beat).toFixed(3)})`);
          wg.addColorStop(0.3, `rgba(186,230,253,${(0.45 * beat).toFixed(3)})`);
          wg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.arc(wx, wy, 36, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Enhanced lightning flash + subtle bolt glow for storm/lightning/thundercloud (synced with thunder audio)
      if (isStormFlash) {
        const cyc = (t * 0.16) % 1;
        if (cyc < 0.055) {
          const flash = Math.sin((cyc / 0.055) * Math.PI) * 0.34;
          ctx.fillStyle = `rgba(186,230,253,${flash.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
          // Subtle jagged bolt silhouette on peak flash
          if (cyc > 0.01 && cyc < 0.042) {
            const bx = w * (0.28 + 0.48 * Math.abs(Math.sin(Math.floor(t * 0.16) * 2.3)));
            ctx.save();
            ctx.strokeStyle = `rgba(224,242,254,${Math.min(0.85, flash * 2.4).toFixed(3)})`;
            ctx.lineWidth = 2.2;
            ctx.shadowColor = 'rgba(125,211,252,0.9)';
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.moveTo(bx, 0);
            ctx.lineTo(bx - 18, h * 0.14);
            ctx.lineTo(bx + 12, h * 0.24);
            ctx.lineTo(bx - 24, h * 0.42);
            ctx.lineTo(bx + 6, h * 0.56);
            ctx.stroke();
            ctx.restore();
          }
          const strikeIdx = Math.floor(t * 0.16);
          if (strikeIdx !== lastStrikeIdx) {
            lastStrikeIdx = strikeIdx;
            window.dispatchEvent(new CustomEvent('gt:lightning-flash'));
          }
        }
      }

      for (const m of motes) {
        // Gentle magnetic pointer push/swirl for interactive water, stars, snow, petals, embers
        const mdx = m.x - ptrX;
        const mdy = m.y - ptrY;
        const mdist = Math.hypot(mdx, mdy);
        let pushX = 0;
        let pushY = 0;
        if (mdist > 1 && mdist < 160 && ptrEnergy > 0.04) {
          const force = (1 - mdist / 160) * 68 * ptrEnergy;
          pushX = (mdx / mdist) * force + ptrVx * 0.28 * (1 - mdist / 160);
          pushY = (mdy / mdist) * force;
        }
        m.x += (m.vx + pushX) * dt;
        m.y += (m.vy + pushY) * dt;
        if (isBubble || isSnow || isPetal || isLeaf) m.x += Math.sin(t * 2.0 + m.ph) * 0.35;
        if (m.x > w + 60) m.x = -50;
        if (m.x < -60) m.x = w + 50;
        if (m.y < -60) m.y = h + 40;
        if (m.y > h + 60) m.y = -40;

        if (isRunway) continue; // runway photo stays ultra-clean with only chase lights

        const twinkle = 0.55 + 0.45 * Math.sin(t * (isSpark ? 3.2 : isEmber ? 4.4 : 1.8) + m.ph);
        const alpha = m.a * twinkle;

        if (isMist) {
          const g = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, m.r);
          g.addColorStop(0, `rgba(224,242,254,${alpha.toFixed(3)})`);
          g.addColorStop(1, 'rgba(224,242,254,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (isRain) {
          ctx.strokeStyle = `rgba(224,242,254,${(m.a * 0.95).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - m.r * 0.16, m.y + m.r);
          ctx.stroke();
        } else if (isSnow) {
          const g = ctx.createRadialGradient(m.x, m.y, 0.2, m.x, m.y, m.r * 1.9);
          g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
          g.addColorStop(1, 'rgba(224,242,254,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 1.9, 0, Math.PI * 2);
          ctx.fill();
        } else if (isPetal || isLeaf) {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(t * 1.1 + m.ph);
          ctx.fillStyle = isPetal
            ? `rgba(251,207,232,${(m.a * 1.4).toFixed(3)})`
            : `rgba(249,115,22,${(m.a * 1.35).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, m.r * 1.3, m.r * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (isBubble) {
          ctx.strokeStyle = `rgba(207,250,254,${(alpha * 0.8).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x - m.r * 0.32, m.y - m.r * 0.32, Math.max(0.8, m.r * 0.2), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rgb =
            id === 'sunrise_sea' || id === 'canyon' || id === 'dawn' || id === 'sunrays' || id === 'birds'
              ? '255,224,150'
              : id === 'volcano' || id === 'embers' || id === 'lanterns'
                ? '251,146,60'
                : id === 'fireflies'
                  ? '190,242,100'
                  : id === 'forest' || id === 'bamboo' || id === 'clouds' || id === 'dandelion' || id === 'leaves'
                    ? '254,249,195'
                    : id === 'cosmos' || id === 'milkyway' || id === 'meteors' || id === 'caustics'
                      ? '186,230,253'
                      : id === 'lake' || id === 'dusk' || id === 'desert'
                        ? '254,215,170'
                        : id === 'aurora_curtain'
                          ? '167,243,208'
                          : '255,250,240';
          const rad = m.r * (isSpark ? 3.2 : isEmber || isFirefly ? 2.8 : 2.6);
          const g = ctx.createRadialGradient(m.x, m.y, 0.2, m.x, m.y, rad);
          g.addColorStop(0, `rgba(255,255,255,${Math.min(1, alpha * 1.15).toFixed(3)})`);
          g.addColorStop(0.35, `rgba(${rgb},${(alpha * 0.65).toFixed(3)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(m.x, m.y, isSpark ? rad * 2.4 : rad, isSpark ? rad * 0.45 : rad, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Render interactive pointer water ripple rings / mouse glow rings
      for (let i = pointerRipples.length - 1; i >= 0; i--) {
        const rp = pointerRipples[i];
        rp.r += 58 * rawDt;
        rp.a -= 0.72 * rawDt;
        if (rp.a <= 0 || rp.r >= rp.maxR) {
          pointerRipples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = isWater
          ? `rgba(186,230,253,${rp.a.toFixed(3)})`
          : `rgba(255,250,240,${(rp.a * 0.65).toFixed(3)})`;
        ctx.lineWidth = isWater ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * (isWater ? 0.42 : 0.75), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPtrMove);
    };
  }, [id, motionMode]);

  if (!photo) return null;

  return (
    <div
      data-testid={`ambient-photo-${id}`}
      data-photo-fallback={photoFailed ? 'true' : 'false'}
      data-motion={motionMode}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${blend ? 'mix-blend-screen' : ''}`}
      style={{
        background: photoFailed
          ? 'radial-gradient(1100px 680px at 18% 12%, rgba(99,102,241,0.34), transparent 62%), radial-gradient(900px 620px at 82% 84%, rgba(56,189,248,0.28), transparent 64%), linear-gradient(180deg, #070518 0%, #0d0a24 52%, #050816 100%)'
          : '#020617',
      }}
    >
      {!photoFailed && (
        <div className={`h-full w-full ${motionMode === 'live' ? 'gt-kenburns-slow' : ''}`}>
          <img
            ref={photoRef}
            src={photo}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setPhotoFailed(true)}
            className="h-full w-full object-cover select-none will-change-transform"
            style={{
              filter: blur > 0 ? `blur(${blur}px)` : undefined,
              transform: 'scale(1.08)',
            }}
          />
        </div>
      )}
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 48%, rgba(2,6,23,0.42) 100%)',
        }}
      />
    </div>
  );
}
