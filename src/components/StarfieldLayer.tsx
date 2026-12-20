import React, { useEffect, useMemo, useRef } from 'react';

interface StarSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  minOp: number;
  maxOp: number;
  dur: number;
  delay: number;
  glow: boolean;
  layer: 0 | 1 | 2;
}

// Deterministic pseudo-random stars so SSR/re-renders never flicker
function buildStars(count: number): StarSpec[] {
  const out: StarSpec[] = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const r = rand();
    const layer: 0 | 1 | 2 = r < 0.46 ? 0 : r < 0.8 ? 1 : 2;
    const big = layer === 2 ? rand() > 0.42 : layer === 1 ? rand() > 0.82 : false;
    out.push({
      id: i,
      left: `${(rand() * 100).toFixed(2)}%`,
      top: `${(rand() * 130).toFixed(2)}%`,
      size: big ? 2.6 + rand() * 1.6 : 1.0 + rand() * (layer === 0 ? 0.9 : 1.4),
      minOp: layer === 0 ? 0.1 + rand() * 0.15 : 0.2 + rand() * 0.2,
      maxOp: layer === 2 ? 0.8 + rand() * 0.2 : 0.52 + rand() * 0.38,
      dur: 2.2 + rand() * 4.4,
      delay: rand() * 5,
      glow: big,
      layer,
    });
  }
  return out;
}

export function StarfieldLayer() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stars = useMemo(() => buildStars(112), []);

  const byLayer = useMemo(() => {
    return [
      stars.filter((s) => s.layer === 0),
      stars.filter((s) => s.layer === 1),
      stars.filter((s) => s.layer === 2),
    ];
  }, [stars]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    let raf = 0;
    let wheelDrift = 0;
    const update = () => {
      raf = 0;
      const sy = window.scrollY + wheelDrift;
      el.style.setProperty('--scroll-y', `${sy.toFixed(1)}px`);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    // Subtle wheel drift so even short pages respond gracefully to mouse-wheel scrolling
    const onWheel = (e: WheelEvent) => {
      wheelDrift = Math.max(-160, Math.min(240, wheelDrift + e.deltaY * 0.16));
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const factors = ['-0.14', '-0.30', '-0.52'];

  return (
    <div ref={rootRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {byLayer.map((group, idx) => (
        <div
          key={idx}
          className="gt-star-layer"
          data-parallax-layer={idx}
          style={{ '--parallax-factor': factors[idx] } as React.CSSProperties}
        >
          {group.map((s) => (
            <span
              key={s.id}
              className="gt-star"
              style={
                {
                  left: s.left,
                  top: s.top,
                  width: `${s.size}px`,
                  height: `${s.size}px`,
                  boxShadow: s.glow ? '0 0 10px 1.5px rgba(191,219,254,0.75)' : undefined,
                  '--star-min': String(s.minOp),
                  '--star-max': String(s.maxOp),
                  '--tw-dur': `${s.dur.toFixed(2)}s`,
                  '--tw-delay': `${s.delay.toFixed(2)}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ))}
      <span
        className="gt-shooting-star"
        style={{ top: '11%', right: '8%', '--sh-dur': '11s', '--sh-delay': '1.2s' } as React.CSSProperties}
      />
      <span
        className="gt-shooting-star"
        style={{ top: '31%', right: '26%', '--sh-dur': '15s', '--sh-delay': '5.5s' } as React.CSSProperties}
      />
      <span
        className="gt-shooting-star"
        style={{ top: '54%', right: '14%', '--sh-dur': '18s', '--sh-delay': '9.8s' } as React.CSSProperties}
      />
    </div>
  );
}
