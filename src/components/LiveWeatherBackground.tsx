import React, { useEffect, useRef, useState } from 'react';
import {
  BG_MOTION_EVENT,
  BgMotionMode,
  classifyTimeOfDay,
  getCelestialPosition,
  getLiveSkyGradient,
  LiveWeatherSnapshot,
} from '../shared/live-weather';
import {
  fetchLiveWeather,
  readBgMotionMode,
  readCachedLiveWeather,
  WEATHER_UPDATE_EVENT,
} from '../lib/liveWeather';

interface Props {
  blur?: number;
  blend?: boolean;
}

/**
 * Dynamic real-clock & local-weather background:
 * - Follows user's actual local time of day (dawn, morning, day, sunset, dusk, night)
 * - Syncs with Open-Meteo current weather (clouds, rain, storm+lightning, snow, fog)
 * - Supports 3 motion modes: live (continuous + interactive), mouse (pointer-driven), static
 */
export function LiveWeatherBackground({ blur = 0, blend = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snap, setSnap] = useState<LiveWeatherSnapshot>(() => readCachedLiveWeather());
  const [now, setNow] = useState<Date>(() => new Date());
  const [motionMode, setMotionMode] = useState<BgMotionMode>(() => readBgMotionMode());

  useEffect(() => {
    fetchLiveWeather(false).then(setSnap).catch(() => undefined);
    const weatherTimer = window.setInterval(() => {
      fetchLiveWeather(false).then(setSnap).catch(() => undefined);
    }, 15 * 60 * 1000);
    const clockTimer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    const onWeatherUpdate = (e: Event) => {
      const detail = (e as CustomEvent<LiveWeatherSnapshot>).detail;
      if (detail) setSnap(detail);
    };
    const onMotionChange = (e: Event) => {
      const detail = (e as CustomEvent<BgMotionMode>).detail;
      if (detail) setMotionMode(detail);
    };
    window.addEventListener(WEATHER_UPDATE_EVENT, onWeatherUpdate);
    window.addEventListener(BG_MOTION_EVENT, onMotionChange);
    return () => {
      window.clearInterval(weatherTimer);
      window.clearInterval(clockTimer);
      window.removeEventListener(WEATHER_UPDATE_EVENT, onWeatherUpdate);
      window.removeEventListener(BG_MOTION_EVENT, onMotionChange);
    };
  }, []);

  const tod = classifyTimeOfDay(now.getHours(), snap.source === 'clock' ? undefined : snap.isDay);
  const skyGradient = getLiveSkyGradient(snap.weather, tod);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const effectiveMode: BgMotionMode = prefersReduced ? 'static' : motionMode;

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

    const isNightLike = tod === 'night' || tod === 'dusk';
    const starCount = isNightLike && snap.weather !== 'cloudy' && snap.weather !== 'rain' && snap.weather !== 'thunderstorm' ? 90 : 0;
    const cloudCount =
      snap.weather === 'thunderstorm' || snap.weather === 'cloudy' || snap.weather === 'rain'
        ? 8
        : snap.weather === 'partly_cloudy' || snap.weather === 'fog' || snap.cloudCover >= 30
          ? 5
          : 2;
    const precipCount =
      snap.weather === 'thunderstorm' ? 95 : snap.weather === 'rain' ? 75 : snap.weather === 'snow' ? 60 : 0;

    const rnd = (i: number, s: number) => {
      const x = Math.sin((i + 1) * s * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };

    const stars = Array.from({ length: starCount }, (_, i) => ({
      x: rnd(i, 1.7) * w,
      y: rnd(i, 2.3) * h * 0.72,
      r: 0.7 + rnd(i, 3.1) * 1.9,
      ph: rnd(i, 4.3) * Math.PI * 2,
    }));

    const clouds = Array.from({ length: cloudCount }, (_, i) => ({
      x: rnd(i, 5.1) * (w + 420) - 210,
      y: h * (0.1 + rnd(i, 6.2) * 0.44),
      rx: 130 + rnd(i, 7.3) * 170,
      ry: 38 + rnd(i, 8.1) * 44,
      sp: 10 + rnd(i, 9.4) * 14 + snap.windSpeedKmh * 0.35,
      a:
        snap.weather === 'thunderstorm'
          ? 0.42 + rnd(i, 2.2) * 0.25
          : snap.weather === 'cloudy' || snap.weather === 'rain'
            ? 0.30 + rnd(i, 2.2) * 0.2
            : 0.16 + rnd(i, 2.2) * 0.14,
    }));

    const drops = Array.from({ length: precipCount }, (_, i) => ({
      x: rnd(i, 3.7) * w,
      y: rnd(i, 4.9) * h,
      l: snap.weather === 'snow' ? 1.5 + rnd(i, 5.5) * 3.2 : 12 + rnd(i, 5.5) * 20,
      vx: snap.weather === 'snow' ? (rnd(i, 6.1) - 0.5) * 28 : -(48 + rnd(i, 6.1) * 36),
      vy: snap.weather === 'snow' ? 28 + rnd(i, 7.7) * 46 : 360 + rnd(i, 7.7) * 240,
      ph: rnd(i, 8.9) * Math.PI * 2,
    }));

    let ptrX = w * 0.5;
    let ptrY = h * 0.5;
    let ptrEnergy = 0;
    const ripples: Array<{ x: number; y: number; r: number; a: number }> = [];

    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - ptrX;
      const dy = e.clientY - ptrY;
      ptrX = e.clientX;
      ptrY = e.clientY;
      const speed = Math.hypot(dx, dy);
      ptrEnergy = Math.min(1, ptrEnergy + speed * 0.015);
      if (snap.weather === 'rain' || snap.weather === 'thunderstorm') {
        if (speed > 4 && ripples.length < 12) {
          ripples.push({ x: e.clientX, y: e.clientY, r: 4, a: 0.55 });
        }
      }
    };
    if (effectiveMode !== 'static') {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    let raf = 0;
    let last = performance.now();
    let lastStrike = -1;

    const drawFrame = (ts: number, animate: boolean) => {
      const dt = animate ? Math.min(0.05, (ts - last) / 1000) : 0;
      last = ts;
      const t = ts * 0.001;
      const moveFactor =
        effectiveMode === 'static' ? 0 : effectiveMode === 'mouse' ? ptrEnergy * 1.45 : 1;
      ptrEnergy *= 0.94;

      ctx.clearRect(0, 0, w, h);

      // Subtle atmospheric horizon hills silhouette
      const hg = ctx.createLinearGradient(0, h * 0.68, 0, h);
      hg.addColorStop(0, isNightLike ? 'rgba(2,6,23,0)' : 'rgba(15,23,42,0)');
      hg.addColorStop(1, isNightLike ? 'rgba(2,6,23,0.75)' : 'rgba(15,23,42,0.45)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      // Gentle rolling mountain ridge silhouette anchored at bottom
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 48) {
        const y = h * 0.86 + Math.sin(x * 0.004 + 0.8) * 32 + Math.cos(x * 0.009) * 16;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = isNightLike ? 'rgba(4,9,24,0.82)' : 'rgba(15,23,42,0.34)';
      ctx.fill();

      // Twinkling stars at night/dusk
      if (stars.length > 0) {
        const offX = ((ptrX / Math.max(w, 1)) - 0.5) * -18;
        const offY = ((ptrY / Math.max(h, 1)) - 0.5) * -10;
        for (const s of stars) {
          const twinkle = animate ? 0.45 + 0.55 * Math.sin(t * 2.0 + s.ph) : 0.8;
          ctx.fillStyle = `rgba(255,250,240,${(twinkle * 0.82).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x + offX * (s.r * 0.45), s.y + offY * (s.r * 0.45), s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Celestial sun or moon positioned by real local clock
      const cel = getCelestialPosition(now.getHours(), now.getMinutes());
      if (snap.weather !== 'thunderstorm' && snap.weather !== 'cloudy') {
        const cx = cel.x * w + (effectiveMode === 'static' ? 0 : (ptrX - w * 0.5) * -0.02);
        const cy = cel.y * h + (effectiveMode === 'static' ? 0 : (ptrY - h * 0.5) * -0.015);
        if (cel.isSun) {
          const sunGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 175);
          sunGlow.addColorStop(0, tod === 'sunset' || tod === 'dawn' ? 'rgba(255,245,200,0.92)' : 'rgba(255,253,232,0.95)');
          sunGlow.addColorStop(0.22, tod === 'sunset' || tod === 'dawn' ? 'rgba(251,146,60,0.55)' : 'rgba(254,240,138,0.45)');
          sunGlow.addColorStop(0.6, 'rgba(251,191,36,0.12)');
          sunGlow.addColorStop(1, 'rgba(251,191,36,0)');
          ctx.fillStyle = sunGlow;
          ctx.beginPath();
          ctx.arc(cx, cy, 175, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255,252,235,0.96)';
          ctx.beginPath();
          ctx.arc(cx, cy, 28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const moonGlow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 120);
          moonGlow.addColorStop(0, 'rgba(226,232,240,0.72)');
          moonGlow.addColorStop(0.32, 'rgba(148,163,184,0.22)');
          moonGlow.addColorStop(1, 'rgba(148,163,184,0)');
          ctx.fillStyle = moonGlow;
          ctx.beginPath();
          ctx.arc(cx, cy, 120, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(cx, cy, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(15,23,42,0.85)';
          ctx.beginPath();
          ctx.arc(cx + 9, cy - 5, 21, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Volumetric drifting clouds scaled by live cloud cover
      for (const c of clouds) {
        c.x += c.sp * dt * moveFactor;
        if (c.x > w + c.rx * 1.5) c.x = -c.rx * 1.5;
        const dx = ptrX - c.x;
        const dy = ptrY - c.y;
        const dist = Math.hypot(dx, dy);
        const push = effectiveMode !== 'static' && dist < 220 ? (1 - dist / 220) * -22 : 0;
        const px = c.x + (push * dx) / Math.max(dist, 1);
        const py = c.y + (push * dy) / Math.max(dist, 1);

        const cg = ctx.createRadialGradient(px, py - c.ry * 0.2, 10, px, py, c.rx);
        const rgb =
          snap.weather === 'thunderstorm'
            ? '71,85,105'
            : tod === 'sunset' || tod === 'dawn'
              ? '254,215,170'
              : isNightLike
                ? '100,116,139'
                : '255,255,255';
        cg.addColorStop(0, `rgba(${rgb},${c.a.toFixed(3)})`);
        cg.addColorStop(0.55, `rgba(${rgb},${(c.a * 0.45).toFixed(3)})`);
        cg.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(px, py, c.rx, c.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fog wisps
      if (snap.weather === 'fog') {
        for (let f = 0; f < 3; f++) {
          const fy = h * (0.45 + f * 0.18);
          const fg = ctx.createLinearGradient(0, fy - 70, 0, fy + 90);
          fg.addColorStop(0, 'rgba(226,232,240,0)');
          fg.addColorStop(0.5, 'rgba(226,232,240,0.16)');
          fg.addColorStop(1, 'rgba(226,232,240,0)');
          ctx.fillStyle = fg;
          ctx.fillRect(0, fy - 70, w, 160);
        }
      }

      // Rain / Snow particles
      if (drops.length > 0) {
        const windBias = effectiveMode === 'static' ? 0 : ((ptrX / Math.max(w, 1)) - 0.5) * 90;
        for (const d of drops) {
          d.x += (d.vx + windBias * 0.45) * dt * moveFactor;
          d.y += d.vy * dt * moveFactor;
          if (snap.weather === 'snow') d.x += Math.sin(t * 1.8 + d.ph) * 0.45 * moveFactor;
          if (d.y > h + 40) { d.y = -20; d.x = Math.random() * w; }
          if (d.x < -40) d.x = w + 30;
          if (d.x > w + 40) d.x = -30;

          if (snap.weather === 'snow') {
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.l, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = 'rgba(203,230,255,0.34)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x - d.l * 0.16, d.y + d.l);
            ctx.stroke();
          }
        }
      }

      // Expanding rain/pointer ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 42 * dt;
        rp.a -= 0.7 * dt;
        if (rp.a <= 0) { ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(186,230,253,${rp.a.toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Real thunderstorm flash synced with thunder audio
      if (snap.weather === 'thunderstorm' && effectiveMode === 'live') {
        const cyc = (t * 0.15) % 1;
        if (cyc < 0.05) {
          const flash = Math.sin((cyc / 0.05) * Math.PI) * 0.3;
          ctx.fillStyle = `rgba(186,230,253,${flash.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
          const idx = Math.floor(t * 0.15);
          if (idx !== lastStrike) {
            lastStrike = idx;
            window.dispatchEvent(new CustomEvent('gt:lightning-flash'));
          }
        }
      }

      if (animate) {
        raf = window.requestAnimationFrame((nextTs) => drawFrame(nextTs, true));
      }
    };

    if (effectiveMode === 'static') {
      drawFrame(performance.now(), false);
    } else {
      raf = window.requestAnimationFrame((nextTs) => drawFrame(nextTs, true));
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [snap.weather, snap.cloudCover, snap.windSpeedKmh, tod, now, motionMode]);

  return (
    <div
      data-testid="ambient-live-weather"
      data-weather={snap.weather}
      data-tod={tod}
      data-motion={motionMode}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-[background] duration-1000 ${blend ? 'mix-blend-screen' : ''}`}
      style={{
        background: skyGradient,
        filter: blur > 0 ? `blur(${blur}px)` : undefined,
      }}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 48%, rgba(2,6,23,0.34) 100%)' }}
      />
    </div>
  );
}
