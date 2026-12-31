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
    const lineColor = isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(125, 211, 252, 0.16)';
    const dotColor = isLight ? 'rgba(1, 70, 209, 0.22)' : 'rgba(56, 189, 248, 0.34)';
    const scanColor = isLight ? 'rgba(1, 70, 209, 0.22)' : 'rgba(56, 189, 248, 0.32)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 gt-grid-drift"
          style={{
            backgroundImage: `radial-gradient(circle at 0 0, ${dotColor} 1.3px, transparent 1.6px), linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
            backgroundSize: '38px 38px',
          }}
        />
        <div
          className="absolute left-0 right-0 h-52 gt-grid-scan"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${scanColor} 50%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (id === 'fog') {
    const mist = isLight ? 'rgba(148, 163, 184, 0.34)' : 'rgba(203, 213, 225, 0.20)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ filter: softBlur }}>
        <div
          className="gt-fog-bank-a absolute inset-x-[-25%] top-[10%] h-[44vh]"
          style={{
            background: `radial-gradient(ellipse 65% 50% at 35% 50%, ${mist}, transparent 74%), radial-gradient(ellipse 60% 45% at 75% 48%, ${mist}, transparent 74%)`,
          }}
        />
        <div
          className="gt-fog-bank-b absolute inset-x-[-25%] bottom-[2%] h-[48vh]"
          style={{
            background: `radial-gradient(ellipse 70% 54% at 62% 55%, ${mist}, transparent 74%), radial-gradient(ellipse 60% 48% at 24% 62%, ${mist}, transparent 74%)`,
          }}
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
            ? 'radial-gradient(circle 280px at 50% 92%, rgba(254,240,138,0.68), rgba(251,146,60,0.34) 44%, transparent 72%), radial-gradient(ellipse 95% 60% at 50% 96%, rgba(251,146,60,0.38), transparent 68%), radial-gradient(ellipse 80% 52% at 22% 84%, rgba(244,114,182,0.30), transparent 64%), linear-gradient(180deg, rgba(14,165,233,0.28) 0%, rgba(254,243,199,0.24) 100%)'
            : 'radial-gradient(circle 280px at 50% 92%, rgba(254,240,138,0.52), rgba(251,146,60,0.32) 44%, transparent 72%), radial-gradient(ellipse 95% 60% at 50% 96%, rgba(251,146,60,0.34), transparent 68%), radial-gradient(ellipse 85% 54% at 20% 82%, rgba(244,114,182,0.28), transparent 65%), radial-gradient(ellipse 75% 48% at 80% 18%, rgba(56,189,248,0.22), transparent 65%)',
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
            ? 'radial-gradient(ellipse 92% 62% at 82% 14%, rgba(251,146,60,0.40), transparent 62%), radial-gradient(ellipse 84% 58% at 16% 86%, rgba(236,72,153,0.32), transparent 64%), radial-gradient(ellipse 72% 48% at 52% 48%, rgba(139,92,246,0.22), transparent 64%)'
            : 'radial-gradient(ellipse 92% 62% at 84% 12%, rgba(251,146,60,0.44), transparent 60%), radial-gradient(ellipse 84% 58% at 14% 88%, rgba(236,72,153,0.38), transparent 62%), radial-gradient(ellipse 76% 48% at 50% 50%, rgba(139,92,246,0.30), transparent 64%)',
        }}
      />
    );
  }

  if (id === 'sunrays' || id === 'summer') {
    const rayColor = isLight ? 'rgba(250, 204, 21, 0.34)' : 'rgba(253, 224, 71, 0.20)';
    const warmWash = isLight
      ? 'radial-gradient(circle at 90% 4%, rgba(255,251,235,0.72) 0%, rgba(254,240,138,0.48) 18%, rgba(56,189,248,0.14) 48%, transparent 72%)'
      : 'radial-gradient(circle at 90% 4%, rgba(254,240,138,0.42) 0%, rgba(251,191,36,0.26) 24%, transparent 58%)';
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute inset-0" style={{ background: warmWash }} />
        <div
          className="gt-sunrays-spin absolute -top-[40vh] -right-[25vw] w-[140vmax] h-[140vmax] origin-center"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${rayColor} 0deg, ${rayColor} 10deg, transparent 10deg, transparent 26deg)`,
            maskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.38) 40%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(circle at center, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.38) 40%, transparent 72%)',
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
          opacity: isLight ? 0.38 : 0.42,
          backgroundSize: '240% 240%',
          backgroundImage:
            'linear-gradient(125deg, rgba(244,114,182,0.58) 0%, rgba(251,191,36,0.50) 24%, rgba(52,211,153,0.50) 48%, rgba(56,189,248,0.58) 72%, rgba(167,139,250,0.58) 100%)',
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
            ? 'linear-gradient(180deg, rgba(30,41,59,0.28) 0%, rgba(51,65,85,0.16) 55%, transparent 100%)'
            : 'linear-gradient(180deg, rgba(15,23,42,0.52) 0%, rgba(30,58,138,0.20) 55%, transparent 100%)',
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
            ? 'radial-gradient(ellipse 65% 45% at 0% 0%, rgba(186,230,253,0.58), transparent 64%), radial-gradient(ellipse 65% 45% at 100% 100%, rgba(186,230,253,0.52), transparent 64%)'
            : `radial-gradient(ellipse 65% 45% at 0% 0%, rgba(125,211,252,0.28), transparent 64%), radial-gradient(ellipse 65% 45% at 100% 100%, ${accent}38, transparent 64%)`,
        }}
      />
    );
  }

  return null;
}
