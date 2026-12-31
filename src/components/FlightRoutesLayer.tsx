import React from 'react';

interface Hub {
  code: string;
  x: number;
  y: number;
  primary?: boolean;
}

const HUBS: Hub[] = [
  { code: 'TAS', x: 760, y: 390, primary: true },
  { code: 'IST', x: 380, y: 310 },
  { code: 'LON', x: 210, y: 205 },
  { code: 'SSH', x: 430, y: 545 },
  { code: 'JED', x: 525, y: 615 },
  { code: 'DXB', x: 655, y: 590 },
  { code: 'ALA', x: 960, y: 315 },
  { code: 'BKK', x: 1120, y: 640 },
  { code: 'ICN', x: 1270, y: 365 },
];

const ROUTES: Array<{ from: string; to: string; bend: number; dur: number; delay: number }> = [
  { from: 'TAS', to: 'DXB', bend: -55, dur: 9, delay: 0 },
  { from: 'TAS', to: 'IST', bend: -95, dur: 11, delay: 1.8 },
  { from: 'TAS', to: 'JED', bend: -70, dur: 12, delay: 3.4 },
  { from: 'TAS', to: 'SSH', bend: -105, dur: 13, delay: 5.1 },
  { from: 'TAS', to: 'BKK', bend: -90, dur: 14, delay: 2.2 },
  { from: 'TAS', to: 'ALA', bend: -42, dur: 8, delay: 4.5 },
  { from: 'TAS', to: 'ICN', bend: -120, dur: 15, delay: 6.2 },
  { from: 'IST', to: 'LON', bend: -65, dur: 10, delay: 0.9 },
  { from: 'DXB', to: 'BKK', bend: -80, dur: 13, delay: 4.0 },
];

function buildArc(a: Hub, b: Hub, bend: number): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + bend;
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
}

/**
 * Original Grand Turan Travel-CRM ambient layer: "Samoviy yo'nalishlar" (Orbital Silk Road).
 * Fast, filter-free layered SVG arcs radiating from Tashkent (TAS) to key agency destinations.
 */
export function FlightRoutesLayer({ accent, theme }: { accent: string; theme: 'light' | 'dark' | 'fazo' }) {
  const hubMap = new Map(HUBS.map((h) => [h.code, h]));
  const isLight = theme === 'light';
  const strokeOpacity = isLight ? 0.18 : theme === 'dark' ? 0.28 : 0.42;
  const labelColor = isLight ? 'rgba(15, 23, 42, 0.26)' : 'rgba(186, 230, 253, 0.42)';
  const arcBaseColor = isLight ? 'rgba(1, 70, 209, 0.18)' : 'rgba(125, 211, 252, 0.18)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ opacity: isLight ? 0.72 : theme === 'dark' ? 0.8 : 0.94 }}
    >
      <svg
        viewBox="0 0 1440 860"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="gt-route-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(56, 189, 248, 0.1)" />
            <stop offset="45%" stopColor={accent} stopOpacity="0.9" />
            <stop offset="78%" stopColor="#38BDF8" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        {/* Subtle latitude / orbital ellipses centered around TAS */}
        <g fill="none" stroke={isLight ? 'rgba(1,70,209,0.06)' : 'rgba(148,163,184,0.08)'} strokeWidth="1" strokeDasharray="3 10">
          <ellipse cx="760" cy="430" rx="280" ry="165" transform="rotate(-12 760 430)" />
          <ellipse cx="760" cy="430" rx="510" ry="285" transform="rotate(-8 760 430)" />
          <ellipse cx="760" cy="430" rx="710" ry="390" transform="rotate(-5 760 430)" />
        </g>

        {/* Base curved routes + filter-free dual-layer luminous trails */}
        {ROUTES.map((r) => {
          const a = hubMap.get(r.from);
          const b = hubMap.get(r.to);
          if (!a || !b) return null;
          const d = buildArc(a, b, r.bend);
          return (
            <g key={`${r.from}-${r.to}`}>
              <path d={d} fill="none" stroke={arcBaseColor} strokeWidth="1.2" strokeDasharray="4 6" />
              {!isLight && (
                <path
                  d={d}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeOpacity="0.16"
                  className="gt-route-stream"
                  style={
                    {
                      '--rt-dur': `${r.dur}s`,
                      '--rt-delay': `${r.delay}s`,
                    } as React.CSSProperties
                  }
                />
              )}
              <path
                d={d}
                fill="none"
                stroke="url(#gt-route-grad)"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="gt-route-stream"
                style={
                  {
                    opacity: strokeOpacity + 0.42,
                    '--rt-dur': `${r.dur}s`,
                    '--rt-delay': `${r.delay}s`,
                  } as React.CSSProperties
                }
              />
            </g>
          );
        })}

        {/* City beacons & subtle IATA codes */}
        {HUBS.map((hub) => (
          <g key={hub.code} transform={`translate(${hub.x}, ${hub.y})`}>
            {hub.primary ? (
              <>
                <circle r="18" fill="none" stroke="#FBBF24" strokeOpacity="0.5" strokeWidth="1.2" className="gt-beacon-ring" />
                <circle r="10" fill="none" stroke={accent} strokeOpacity="0.65" strokeWidth="1.4" className="gt-beacon-ring" style={{ animationDelay: '1.2s' }} />
                <circle r="9" fill="#FBBF24" fillOpacity="0.18" />
                <circle r="4.2" fill="#FBBF24" />
              </>
            ) : (
              <>
                <circle r="8" fill="none" stroke="#38BDF8" strokeOpacity="0.32" strokeWidth="1" className="gt-beacon-ring" />
                <circle r="5.5" fill="#38BDF8" fillOpacity="0.14" />
                <circle r="2.6" fill={isLight ? accent : '#7DD3FC'} fillOpacity="0.82" />
              </>
            )}
            <text
              x={hub.primary ? 12 : 8}
              y={hub.primary ? 4 : -6}
              fill={hub.primary ? (isLight ? 'rgba(180,120,0,0.62)' : 'rgba(251,191,36,0.7)') : labelColor}
              fontSize={hub.primary ? '11.5' : '9.5'}
              fontWeight={hub.primary ? '700' : '600'}
              letterSpacing="1.6"
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
            >
              {hub.code}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
