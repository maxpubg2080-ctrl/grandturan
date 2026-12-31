import React from 'react';

/**
 * Samarqand (Registan Girih) ambient geometric background layer.
 * Fast pure SVG turquoise-lapis & golden star mosaic pattern with subtle corner glow.
 */
export function SamarkandLayer({ theme }: { theme: 'light' | 'dark' | 'fazo' }) {
  const isLight = theme === 'light';
  const line = isLight ? 'rgba(13, 148, 136, 0.16)' : 'rgba(45, 212, 191, 0.16)';
  const gold = isLight ? 'rgba(180, 120, 0, 0.14)' : 'rgba(251, 191, 36, 0.16)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        backgroundImage: isLight
          ? 'radial-gradient(ellipse 70% 55% at 15% 15%, rgba(20,184,166,0.14), transparent 64%), radial-gradient(ellipse 65% 50% at 85% 85%, rgba(245,158,11,0.10), transparent 64%)'
          : 'radial-gradient(ellipse 72% 58% at 16% 18%, rgba(6,182,212,0.28), transparent 62%), radial-gradient(ellipse 68% 54% at 84% 82%, rgba(245,158,11,0.20), transparent 64%)',
      }}
    >
      <svg className="w-full h-full opacity-90" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="gt-girih" width="120" height="120" patternUnits="userSpaceOnUse">
            <g fill="none" stroke={line} strokeWidth="1">
              <polygon points="60,8 78,24 102,24 102,48 118,60 102,72 102,96 78,96 60,112 42,96 18,96 18,72 2,60 18,48 18,24 42,24" />
              <polygon points="60,26 84,42 84,78 60,94 36,78 36,42" stroke={gold} />
              <circle cx="60" cy="60" r="10" stroke={gold} />
            </g>
            <circle cx="60" cy="60" r="2" fill={gold} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#gt-girih)" />
      </svg>
    </div>
  );
}
