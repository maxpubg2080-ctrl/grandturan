import React from 'react';

/**
 * Animated Northern Lights (Shimol yog'dusi) background layer for Yog'du (horizon) mode.
 * Soft flowing emerald, cyan, royal blue, and violet ribbons behind all glass surfaces.
 */
export function AuroraLayer({ accent, theme }: { accent: string; theme: 'light' | 'dark' | 'fazo' }) {
  const blend = theme === 'light' ? 'multiply' : 'screen';
  const baseOpacity = theme === 'light' ? 0.24 : theme === 'dark' ? 0.52 : 0.72;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ opacity: baseOpacity }}
    >
      {/* Top emerald-cyan sweeping curtain */}
      <div
        className="gt-aurora-ribbon gt-aurora-a"
        style={{
          top: '-18%',
          left: '-14%',
          width: '92vw',
          height: '58vh',
          mixBlendMode: blend,
          background:
            'radial-gradient(ellipse 68% 52% at 32% 48%, rgba(16, 185, 129, 0.55) 0%, rgba(6, 182, 212, 0.42) 38%, rgba(1, 70, 209, 0.14) 68%, transparent 100%)',
        }}
      />

      {/* Center-right royal blue & violet Northern Lights wave */}
      <div
        className="gt-aurora-ribbon gt-aurora-b"
        style={{
          top: '-12%',
          right: '-18%',
          width: '86vw',
          height: '62vh',
          mixBlendMode: blend,
          background: `radial-gradient(ellipse 65% 55% at 62% 44%, rgba(139, 92, 246, 0.52) 0%, ${accent}66 42%, rgba(56, 189, 248, 0.18) 72%, transparent 100%)`,
        }}
      />

      {/* Shimmering diagonal horizon curtain */}
      <div
        className="gt-aurora-ribbon gt-aurora-c"
        style={{
          top: '6%',
          left: '10%',
          width: '80vw',
          height: '44vh',
          mixBlendMode: blend,
          background:
            'linear-gradient(108deg, transparent 10%, rgba(52, 211, 153, 0.34) 30%, rgba(56, 189, 248, 0.38) 52%, rgba(167, 139, 250, 0.32) 74%, transparent 92%)',
        }}
      />

      {/* Gentle bottom-left ambient echo */}
      <div
        className="gt-aurora-ribbon gt-aurora-b"
        style={{
          bottom: '-22%',
          left: '-10%',
          width: '72vw',
          height: '46vh',
          mixBlendMode: blend,
          animationDelay: '-7s',
          background: `radial-gradient(ellipse 62% 52% at 36% 62%, ${accent}52 0%, rgba(16, 185, 129, 0.22) 48%, transparent 100%)`,
        }}
      />
    </div>
  );
}
