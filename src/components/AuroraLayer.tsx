import React from 'react';

/**
 * Animated Northern Lights (Shimol yog'dusi) background layer for Yog'du (horizon) mode.
 * Soft flowing emerald, cyan, royal blue, and violet ribbons behind all glass surfaces.
 */
export function AuroraLayer({ accent, theme }: { accent: string; theme: 'light' | 'dark' | 'fazo' }) {
  const blend = theme === 'light' ? 'multiply' : 'screen';
  const baseOpacity = theme === 'light' ? 0.24 : theme === 'dark' ? 0.56 : 0.84;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ opacity: baseOpacity }}
    >
      {/* Top emerald-cyan sweeping Northern Lights curtain */}
      <div
        className="gt-aurora-ribbon gt-aurora-a"
        style={{
          top: '-22%',
          left: '-14%',
          width: '96vw',
          height: '62vh',
          mixBlendMode: blend,
          background:
            'radial-gradient(ellipse 68% 52% at 30% 48%, rgba(16, 185, 129, 0.58) 0%, rgba(6, 182, 212, 0.46) 36%, rgba(1, 70, 209, 0.16) 68%, transparent 100%)',
        }}
      />

      {/* Center-right royal blue & violet cosmic wave */}
      <div
        className="gt-aurora-ribbon gt-aurora-b"
        style={{
          top: '-14%',
          right: '-18%',
          width: '90vw',
          height: '66vh',
          mixBlendMode: blend,
          background: `radial-gradient(ellipse 65% 55% at 62% 44%, rgba(139, 92, 246, 0.58) 0%, ${accent}73 42%, rgba(56, 189, 248, 0.22) 72%, transparent 100%)`,
        }}
      />

      {/* Shimmering diagonal silk ribbon (emerald -> cyan -> indigo -> rose) */}
      <div
        className="gt-aurora-ribbon gt-aurora-c"
        style={{
          top: '4%',
          left: '6%',
          width: '88vw',
          height: '48vh',
          mixBlendMode: blend,
          background:
            'linear-gradient(108deg, transparent 8%, rgba(52, 211, 153, 0.36) 28%, rgba(56, 189, 248, 0.42) 48%, rgba(167, 139, 250, 0.36) 68%, rgba(244, 114, 182, 0.2) 82%, transparent 95%)',
        }}
      />

      {/* Warm golden-amber horizon echo (matching Grand Turan star accent) */}
      <div
        className="gt-aurora-ribbon gt-aurora-a"
        style={{
          bottom: '-24%',
          right: '-10%',
          width: '68vw',
          height: '44vh',
          mixBlendMode: blend,
          animationDelay: '-9s',
          background:
            'radial-gradient(ellipse 60% 50% at 64% 66%, rgba(251, 191, 36, 0.22) 0%, rgba(56, 189, 248, 0.24) 44%, transparent 100%)',
        }}
      />

      {/* Gentle bottom-left ambient echo */}
      <div
        className="gt-aurora-ribbon gt-aurora-b"
        style={{
          bottom: '-22%',
          left: '-10%',
          width: '74vw',
          height: '48vh',
          mixBlendMode: blend,
          animationDelay: '-7s',
          background: `radial-gradient(ellipse 62% 52% at 36% 62%, ${accent}5C 0%, rgba(16, 185, 129, 0.24) 48%, transparent 100%)`,
        }}
      />
    </div>
  );
}
