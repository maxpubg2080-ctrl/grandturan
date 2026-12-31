import React from 'react';
import { AmbientCanvasLayer } from './AmbientCanvasLayer';

/**
 * Upgraded Fazo (Cosmos) layer: continuously twinkling, gently drifting deep-space stars
 * with multi-depth halos and frequent shooting stars powered by 60fps Canvas 2D.
 * Works immediately without scrolling and adapts to light/dark/fazo themes.
 */
export function StarfieldLayer({ theme = 'fazo' }: { theme?: 'light' | 'dark' | 'fazo' }) {
  return <AmbientCanvasLayer mode="cosmos" theme={theme} />;
}
