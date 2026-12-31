import React from 'react';
import { BackgroundLayerId } from '../shared/theme';

/**
 * GPU-accelerated CSS animated layers for atmospheric gradients, clouds, fog,
 * ocean waves, dawn, dusk, rotating sunbeams, rainbow spectrum, and blueprint grid scan.
 * All layers adapt contrast specifically for Kun (daytime), Tun (dark), and Fazo modes.
 */
export function AmbientCssLayer({
  id,
  accent,
  theme,
  blur,
}: {
  id: BackgroundLayerId;
  accent: string;
  theme: 'light' | 'dark' | 'fazo';
  blur: number;
}) {
  const isLight = theme === 'light';
  const softBlur = blur > 0 ? `blur(${Math.min(blur, 4)}px)` : undefined;

  if (id === 'grid') {
    const lineColor = isLight ? 'rgba(15, 23, 42, 0.085)' : 'rgba(125, 211, 252, 0.14)';
    const scanColor = isLight ? 'rgba(1, 70, 209, 0.16)' : 'rgba(56, 189, 248, 0.28)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 gt-grid-drift"
          style={{
            backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
            backgroundSize: '38px 38px',
          }}
        />
        <div
          className="absolute left-0 right-0 h-44 gt-grid-scan"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${scanColor} 50%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (id === 'clouds') {
    const cloudBg = isLight
      ? 'rgba(255, 255, 255, 0.78)'
      : theme === 'dark'
        ? 'rgba(148, 163, 184, 0.20)'
        : 'rgba(186, 230, 253, 0.22)';
    const skyBg = isLight
      ? 'linear-gradient(180deg, rgba(125,211,252,0.34) 0%, rgba(224,242,254,0.22) 55%, transparent 100%)'
      : 'linear-gradient(180deg, rgba(30,58,138,0.28) 0%, transparent 72%)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ filter: softBlur }}>
        <div className="absolute inset-0" style={{ background: skyBg }} />
        <div
          className="gt-cloud-drift-slow absolute top-[8%] left-[-15%] w-[52vw] h-[22vh] rounded-full"
          style={{ background: `radial-gradient(ellipse at center, ${cloudBg} 0%, transparent 70%)` }}
        />
        <div
          className="gt-cloud-drift-mid absolute top-[24%] left-[25%] w-[62vw] h-[26vh] rounded-full"
          style={{ background: `radial-gradient(ellipse at center, ${cloudBg} 0%, transparent 72%)` }}
        />
        <div
          className="gt-cloud-drift-fast absolute top-[54%] left-[-20%] w-[56vw] h-[24vh] rounded-full"
          style={{ background: `radial-gradient(ellipse at center, ${cloudBg} 0%, transparent 70%)` }}
        />
        <div
          className="gt-cloud-drift-slow absolute bottom-[6%] right-[-18%] w-[58vw] h-[24vh] rounded-full"
          style={{ background: `radial-gradient(ellipse at center, ${cloudBg} 0%, transparent 72%)`, animationDelay: '-14s' }}
        />
      </div>
    );
  }

  if (id === 'fog') {
    const mist = isLight ? 'rgba(148, 163, 184, 0.28)' : 'rgba(203, 213, 225, 0.16)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ filter: softBlur }}>
        <div
          className="gt-fog-bank-a absolute inset-x-[-25%] top-[12%] h-[42vh]"
          style={{
            background: `radial-gradient(ellipse 65% 50% at 35% 50%, ${mist}, transparent 74%), radial-gradient(ellipse 60% 45% at 75% 48%, ${mist}, transparent 74%)`,
          }}
        />
        <div
          className="gt-fog-bank-b absolute inset-x-[-25%] bottom-[4%] h-[46vh]"
          style={{
            background: `radial-gradient(ellipse 70% 54% at 62% 55%, ${mist}, transparent 74%), radial-gradient(ellipse 60% 48% at 24% 62%, ${mist}, transparent 74%)`,
          }}
        />
      </div>
    );
  }

  if (id === 'waves') {
    const c1 = isLight ? 'rgba(14, 165, 233, 0.22)' : 'rgba(56, 189, 248, 0.22)';
    const c2 = isLight ? 'rgba(2, 132, 199, 0.18)' : 'rgba(14, 165, 233, 0.18)';
    const c3 = isLight ? 'rgba(56, 189, 248, 0.15)' : 'rgba(34, 211, 238, 0.15)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="gt-wave-slide-a absolute bottom-[-22%] left-[-30%] w-[160vw] h-[44vh] rounded-[42%]"
          style={{ backgroundColor: c1 }}
        />
        <div
          className="gt-wave-slide-b absolute bottom-[-26%] left-[-28%] w-[160vw] h-[42vh] rounded-[44%]"
          style={{ backgroundColor: c2 }}
        />
        <div
          className="gt-wave-slide-c absolute bottom-[-30%] left-[-25%] w-[155vw] h-[40vh] rounded-[46%]"
          style={{ backgroundColor: c3 }}
        />
      </div>
    );
  }

  if (id === 'dawn') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden gt-breathe-slow"
        style={{
          filter: softBlur,
          backgroundImage: isLight
            ? 'radial-gradient(ellipse 95% 60% at 50% 96%, rgba(251,146,60,0.34), transparent 68%), radial-gradient(ellipse 80% 52% at 22% 84%, rgba(244,114,182,0.28), transparent 64%), linear-gradient(180deg, rgba(125,211,252,0.26) 0%, rgba(254,243,199,0.22) 100%)'
            : 'radial-gradient(ellipse 95% 60% at 50% 96%, rgba(251,146,60,0.32), transparent 68%), radial-gradient(ellipse 85% 54% at 20% 82%, rgba(244,114,182,0.26), transparent 65%), radial-gradient(ellipse 75% 48% at 80% 18%, rgba(56,189,248,0.18), transparent 65%)',
        }}
      />
    );
  }

  if (id === 'dusk') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden gt-breathe-slow"
        style={{
          filter: softBlur,
          backgroundImage: isLight
            ? 'radial-gradient(ellipse 92% 62% at 82% 14%, rgba(251,146,60,0.34), transparent 62%), radial-gradient(ellipse 84% 58% at 16% 86%, rgba(236,72,153,0.26), transparent 64%), radial-gradient(ellipse 72% 48% at 52% 48%, rgba(139,92,246,0.18), transparent 64%)'
            : 'radial-gradient(ellipse 92% 62% at 84% 12%, rgba(251,146,60,0.38), transparent 60%), radial-gradient(ellipse 84% 58% at 14% 88%, rgba(236,72,153,0.34), transparent 62%), radial-gradient(ellipse 76% 48% at 50% 50%, rgba(139,92,246,0.26), transparent 64%)',
        }}
      />
    );
  }

  if (id === 'sunrays' || id === 'summer') {
    const rayColor = isLight ? 'rgba(250, 204, 21, 0.28)' : 'rgba(253, 224, 71, 0.16)';
    const warmWash = isLight
      ? 'radial-gradient(circle at 90% 4%, rgba(254,240,138,0.44), rgba(56,189,248,0.12) 48%, transparent 72%)'
      : 'radial-gradient(circle at 90% 4%, rgba(251,191,36,0.28), transparent 58%)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute inset-0" style={{ background: warmWash }} />
        <div
          className="gt-sunrays-spin absolute -top-[40vh] -right-[25vw] w-[140vmax] h-[140vmax] origin-center"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${rayColor} 0deg, ${rayColor} 10deg, transparent 10deg, transparent 28deg)`,
            maskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 38%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 38%, transparent 70%)',
          }}
        />
      </div>
    );
  }

  if (id === 'spectrum') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden gt-spectrum-shift"
        style={{
          filter: softBlur,
          opacity: isLight ? 0.34 : 0.38,
          backgroundSize: '220% 220%',
          backgroundImage:
            'linear-gradient(125deg, rgba(244,114,182,0.52) 0%, rgba(251,191,36,0.46) 24%, rgba(52,211,153,0.46) 48%, rgba(56,189,248,0.52) 72%, rgba(167,139,250,0.52) 100%)',
        }}
      />
    );
  }

  if (id === 'storm') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          backgroundImage: isLight
            ? 'linear-gradient(180deg, rgba(30,41,59,0.22) 0%, rgba(51,65,85,0.14) 55%, transparent 100%)'
            : 'linear-gradient(180deg, rgba(15,23,42,0.46) 0%, rgba(30,58,138,0.18) 55%, transparent 100%)',
        }}
      />
    );
  }

  if (id === 'frost') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          backgroundImage: isLight
            ? 'radial-gradient(ellipse 65% 45% at 0% 0%, rgba(186,230,253,0.52), transparent 64%), radial-gradient(ellipse 65% 45% at 100% 100%, rgba(186,230,253,0.46), transparent 64%)'
            : `radial-gradient(ellipse 65% 45% at 0% 0%, rgba(125,211,252,0.24), transparent 64%), radial-gradient(ellipse 65% 45% at 100% 100%, ${accent}33, transparent 64%)`,
        }}
      />
    );
  }

  return null;
}
