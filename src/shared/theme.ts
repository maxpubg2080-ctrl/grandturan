export type ThemeMode = 'light' | 'dark' | 'fazo' | 'auto';
export type DensityMode = 'comfortable' | 'compact';

export const MAX_COMBO_LAYERS = 3;

export interface AccentPreset {
  id: string;
  labelKey: string;
  hex: string;
}

export const DEFAULT_LOGO_BLUE = '#0146D1';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'brand', labelKey: 'design.color.blue', hex: '#0146D1' },
  { id: 'indigo', labelKey: 'design.color.indigo', hex: '#4338CA' },
  { id: 'teal', labelKey: 'design.color.teal', hex: '#0D9488' },
  { id: 'emerald', labelKey: 'design.color.emerald', hex: '#12885A' },
  { id: 'amber', labelKey: 'design.color.amber', hex: '#B98100' },
  { id: 'orange', labelKey: 'design.color.orange', hex: '#E8590C' },
  { id: 'rose', labelKey: 'design.color.rose', hex: '#E11D63' },
  { id: 'red', labelKey: 'design.color.red', hex: '#C0392B' },
  { id: 'slate', labelKey: 'design.color.slate', hex: '#334155' },
  { id: 'violet', labelKey: 'design.color.violet', hex: '#7C3AED' },
];

export type BackgroundLayerId =
  | 'none'
  | 'live_weather'
  // Core 5
  | 'cosmos'
  | 'horizon'
  | 'routes'
  | 'grid'
  // Seasons / Weather / Nature 20
  | 'snow'
  | 'rain'
  | 'storm'
  | 'clouds'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'fog'
  | 'wind'
  | 'waves'
  | 'bubbles'
  | 'fireflies'
  | 'meteors'
  | 'dawn'
  | 'dusk'
  | 'frost'
  | 'ripples'
  | 'sunrays'
  | 'spectrum'
  | 'leaves'
  // 15 New Realistic / Scenic / Cinematic
  | 'eclipse'
  | 'galaxy'
  | 'lightning'
  | 'rain_glass'
  | 'embers'
  | 'lanterns'
  | 'aurora_curtain'
  | 'dandelion'
  | 'birds'
  | 'caustics'
  | 'waterfall'
  | 'mountains'
  | 'lake'
  | 'fireworks'
  | 'bokeh'
  // 10 Extra Ultra-Realistic Scenic (50 total)
  | 'forest'
  | 'desert'
  | 'moonlight'
  | 'volcano'
  | 'canyon'
  | 'coral'
  | 'milkyway'
  | 'bamboo'
  | 'thundercloud'
  | 'sunrise_sea';

export type BackgroundGroup = 'core' | 'season' | 'weather' | 'nature' | 'scenic';

export interface BackgroundPreset {
  id: BackgroundLayerId;
  labelKey: string;
  kind: 'none' | 'component' | 'canvas' | 'css' | 'hybrid';
  group: BackgroundGroup;
  swatch: string;
  dayFriendly: boolean;
  combinable: boolean;
}

/**
 * Exactly 50 strictly independent backgrounds:
 * - 5 core kept presets
 * - 20 upgraded atmospheric / seasonal / weather / nature animations
 * - 25 ultra-realistic scenic & cinematic animations
 * Every visual preset has a crisp procedural miniature preview and adapts cleanly to Kun (day), Tun (dark), and Fazo modes.
 */
export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  // --- Core 5 ---
  {
    id: 'none',
    labelKey: 'design.bg.none',
    kind: 'none',
    group: 'core',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    dayFriendly: true,
    combinable: false,
  },
  {
    id: 'live_weather',
    labelKey: 'design.bg.live_weather',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(circle at 72% 28%, #fef08a 4px, rgba(251,191,36,0.5) 14px, transparent 28%), linear-gradient(180deg, #0284c7 0%, #38bdf8 52%, #1e293b 100%)',
    dayFriendly: true,
    combinable: false,
  },
  {
    id: 'cosmos',
    labelKey: 'design.bg.cosmos',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(circle at 22% 28%, #ffffff 1.4px, rgba(186,230,253,0.4) 3px, transparent 5px), radial-gradient(circle at 72% 62%, #bae6fd 1.2px, transparent 2px), radial-gradient(circle at 52% 18%, #fef08a 1.1px, transparent 2px), radial-gradient(ellipse 90% 35% at 45% 55%, rgba(99,102,241,0.32), transparent 65%), linear-gradient(135deg, #020617 0%, #0d1a3b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'horizon',
    labelKey: 'design.bg.horizon',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(ellipse 80% 60% at 22% 28%, rgba(16,185,129,0.9), transparent 65%), radial-gradient(ellipse 75% 58% at 78% 35%, rgba(139,92,246,0.85), transparent 65%), linear-gradient(135deg, #061426 0%, #0b1c3d 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'routes',
    labelKey: 'design.bg.routes',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(circle at 56% 52%, #fbbf24 2.2px, rgba(251,191,36,0.35) 5px, transparent 7px), radial-gradient(circle at 20% 34%, #38bdf8 1.6px, transparent 3.4px), radial-gradient(circle at 84% 40%, #38bdf8 1.6px, transparent 3.4px), linear-gradient(135deg, #071226 0%, #102a52 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'grid',
    labelKey: 'design.bg.grid',
    kind: 'css',
    group: 'core',
    swatch:
      'linear-gradient(to right, rgba(56,189,248,0.36) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.36) 1px, transparent 1px), linear-gradient(135deg, #0c162b 0%, #172546 100%)',
    dayFriendly: true,
    combinable: true,
  },

  // --- Seasons / Weather / Nature 20 ---
  {
    id: 'snow',
    labelKey: 'design.bg.snow',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(circle at 18% 26%, #ffffff 2px, rgba(224,242,254,0.4) 4px, transparent 5px), radial-gradient(circle at 46% 64%, #e0f2fe 1.6px, transparent 2.8px), radial-gradient(circle at 76% 32%, #ffffff 2px, transparent 3.4px), radial-gradient(circle at 86% 74%, #bae6fd 1.6px, transparent 2.8px), linear-gradient(160deg, #16324f 0%, #5c8db8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'rain',
    labelKey: 'design.bg.rain',
    kind: 'canvas',
    group: 'weather',
    swatch:
      'repeating-linear-gradient(108deg, transparent 0px, transparent 9px, rgba(186,230,253,0.52) 9px, rgba(186,230,253,0.52) 10.5px), linear-gradient(160deg, #0d223b 0%, #2b547e 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'storm',
    labelKey: 'design.bg.storm',
    kind: 'hybrid',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 35% 65% at 62% 26%, rgba(224,242,254,0.92), transparent 58%), linear-gradient(160deg, #080f24 0%, #1c2541 55%, #3a506b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'clouds',
    labelKey: 'design.bg.clouds',
    kind: 'canvas',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 55% 36% at 28% 58%, rgba(255,255,255,0.95), transparent 72%), radial-gradient(ellipse 50% 34% at 42% 48%, rgba(255,255,255,0.9), transparent 72%), radial-gradient(ellipse 62% 38% at 76% 42%, rgba(255,255,255,0.88), transparent 72%), linear-gradient(180deg, #0284c7 0%, #7dd3fc 65%, #e0f2fe 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'spring',
    labelKey: 'design.bg.spring',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(ellipse 5.5px 3.5px at 26% 32%, #fbcfe8 65%, #f472b6 100%, transparent 100%), radial-gradient(ellipse 5px 3px at 72% 48%, #fce7f3 65%, #ec4899 100%, transparent 100%), radial-gradient(ellipse 4.5px 3px at 54% 72%, #fde68a 70%, transparent 100%), linear-gradient(135deg, #0ea5e9 0%, #bae6fd 50%, #fbcfe8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'summer',
    labelKey: 'design.bg.summer',
    kind: 'hybrid',
    group: 'season',
    swatch:
      'radial-gradient(circle at 82% 18%, #fef08a 0%, rgba(251,191,36,0.75) 28%, transparent 62%), linear-gradient(145deg, #0284c7 0%, #38bdf8 55%, #fde68a 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'autumn',
    labelKey: 'design.bg.autumn',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(ellipse 6px 3.8px at 28% 36%, #f97316 70%, transparent 100%), radial-gradient(ellipse 6px 3.8px at 70% 56%, #facc15 70%, transparent 100%), radial-gradient(ellipse 5px 3.2px at 48% 24%, #dc2626 70%, transparent 100%), linear-gradient(145deg, #431407 0%, #9a3412 52%, #d97706 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'fog',
    labelKey: 'design.bg.fog',
    kind: 'css',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 95% 42% at 22% 72%, rgba(226,232,240,0.88), transparent 72%), radial-gradient(ellipse 90% 38% at 78% 34%, rgba(203,213,225,0.72), transparent 72%), linear-gradient(180deg, #334155 0%, #94a3b8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'wind',
    labelKey: 'design.bg.wind',
    kind: 'canvas',
    group: 'weather',
    swatch:
      'linear-gradient(168deg, transparent 22%, rgba(224,242,254,0.68) 24%, transparent 28%, transparent 56%, rgba(186,230,253,0.62) 58%, transparent 62%), linear-gradient(135deg, #0c4a6e 0%, #0284c7 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'waves',
    labelKey: 'design.bg.waves',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 95% 38% at 50% 92%, rgba(224,242,254,0.9), rgba(56,189,248,0.85) 35%, transparent 70%), radial-gradient(ellipse 90% 35% at 50% 68%, rgba(14,165,233,0.72), transparent 70%), linear-gradient(180deg, #082f49 0%, #0369a1 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'bubbles',
    labelKey: 'design.bg.bubbles',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 28% 58%, rgba(255,255,255,0.85) 2px, rgba(56,189,248,0.34) 6px, rgba(244,114,182,0.28) 7px, transparent 8px), radial-gradient(circle at 72% 38%, rgba(255,255,255,0.85) 1.5px, rgba(167,139,250,0.35) 5px, transparent 6px), linear-gradient(135deg, #0e7490 0%, #2563eb 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'fireflies',
    labelKey: 'design.bg.fireflies',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 24% 62%, #fef08a 1.8px, rgba(250,204,21,0.38) 5px, transparent 9px), radial-gradient(circle at 70% 34%, #a7f3d0 1.8px, rgba(52,211,153,0.35) 5px, transparent 9px), linear-gradient(135deg, #041f18 0%, #0f3d2e 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'meteors',
    labelKey: 'design.bg.meteors',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'linear-gradient(142deg, transparent 36%, rgba(255,255,255,0.95) 37%, rgba(56,189,248,0.45) 44%, transparent 50%), linear-gradient(135deg, #030712 0%, #1e1b4b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'dawn',
    labelKey: 'design.bg.dawn',
    kind: 'css',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 50% 82%, #fef08a 0%, #fdba74 25%, #fda4af 48%, transparent 78%), linear-gradient(180deg, #0ea5e9 0%, #bae6fd 52%, #fef3c7 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'dusk',
    labelKey: 'design.bg.dusk',
    kind: 'css',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 90% 65% at 78% 20%, rgba(251,146,60,0.92), transparent 64%), radial-gradient(ellipse 80% 60% at 22% 85%, rgba(236,72,153,0.86), transparent 64%), linear-gradient(135deg, #1e1b4b 0%, #581c87 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'frost',
    labelKey: 'design.bg.frost',
    kind: 'hybrid',
    group: 'season',
    swatch:
      'radial-gradient(circle at 30% 30%, #ffffff 1.2px, rgba(186,230,253,0.6) 3.5px, transparent 6px), radial-gradient(circle at 74% 66%, #e0f2fe 1.3px, rgba(125,211,252,0.55) 4px, transparent 8px), linear-gradient(135deg, #0c4a6e 0%, #7dd3fc 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'ripples',
    labelKey: 'design.bg.ripples',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 50% 50%, transparent 18%, rgba(56,189,248,0.68) 20%, transparent 22%, transparent 38%, rgba(125,211,252,0.5) 40%, transparent 42%), linear-gradient(135deg, #082f49 0%, #0e7490 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'sunrays',
    labelKey: 'design.bg.sunrays',
    kind: 'css',
    group: 'weather',
    swatch:
      'conic-gradient(from 190deg at 90% 0%, rgba(254,240,138,0.9) 0deg, transparent 22deg, rgba(253,224,71,0.62) 40deg, transparent 62deg, rgba(254,240,138,0.78) 80deg, transparent 120deg), linear-gradient(155deg, #0284c7 0%, #38bdf8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'spectrum',
    labelKey: 'design.bg.spectrum',
    kind: 'css',
    group: 'weather',
    swatch:
      'linear-gradient(125deg, rgba(244,114,182,0.78) 0%, rgba(251,191,36,0.7) 25%, rgba(52,211,153,0.72) 50%, rgba(56,189,248,0.78) 75%, rgba(167,139,250,0.78) 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'leaves',
    labelKey: 'design.bg.leaves',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 6px 3.6px at 30% 34%, #4ade80 70%, transparent 100%), radial-gradient(ellipse 6px 3.6px at 72% 62%, #10b981 70%, transparent 100%), radial-gradient(ellipse 5px 3px at 56% 24%, #bef264 70%, transparent 100%), linear-gradient(145deg, #052e16 0%, #15803d 100%)',
    dayFriendly: true,
    combinable: true,
  },

  // --- 15 New Realistic / Scenic / Cinematic Backgrounds ---
  {
    id: 'eclipse',
    labelKey: 'design.bg.eclipse',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 50% 50%, #020617 26%, #ffffff 28%, rgba(251,191,36,0.85) 35%, rgba(249,115,22,0.35) 52%, transparent 72%), linear-gradient(135deg, #020617 0%, #1e1b4b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'galaxy',
    labelKey: 'design.bg.galaxy',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 50% 50%, #fef08a 4%, rgba(244,114,182,0.65) 18%, rgba(99,102,241,0.52) 38%, rgba(14,165,233,0.28) 58%, transparent 76%), linear-gradient(135deg, #030712 0%, #0f172a 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'lightning',
    labelKey: 'design.bg.lightning',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'linear-gradient(112deg, transparent 42%, #e0f2fe 44%, #38bdf8 46%, transparent 48%), radial-gradient(ellipse 65% 40% at 50% 10%, rgba(148,163,184,0.65), transparent 72%), linear-gradient(180deg, #090e1f 0%, #1e293b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'rain_glass',
    labelKey: 'design.bg.rain_glass',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 26% 32%, rgba(255,255,255,0.85) 2px, rgba(125,211,252,0.35) 5px, transparent 6px), radial-gradient(circle at 72% 58%, rgba(251,191,36,0.45) 8px, transparent 14px), radial-gradient(circle at 38% 68%, rgba(244,114,182,0.4) 9px, transparent 16px), linear-gradient(160deg, #0f172a 0%, #334155 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'embers',
    labelKey: 'design.bg.embers',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 28% 68%, #fef08a 1.5px, rgba(249,115,22,0.65) 4px, transparent 6px), radial-gradient(circle at 72% 46%, #fde047 1.3px, rgba(234,88,12,0.5) 3.5px, transparent 6px), radial-gradient(ellipse 90% 45% at 50% 100%, rgba(234,88,12,0.62), transparent 70%), linear-gradient(180deg, #090505 0%, #2b0d06 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'lanterns',
    labelKey: 'design.bg.lanterns',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(ellipse 5px 7px at 26% 38%, #fef08a 25%, #f97316 80%, transparent 100%), radial-gradient(ellipse 4px 6px at 66% 52%, #fef08a 25%, #fb923c 80%, transparent 100%), radial-gradient(ellipse 3.5px 5px at 80% 28%, #fde68a 25%, #ea580c 80%, transparent 100%), linear-gradient(180deg, #090b24 0%, #2e1836 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'aurora_curtain',
    labelKey: 'design.bg.aurora_curtain',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'repeating-linear-gradient(96deg, rgba(16,185,129,0.52) 0px, rgba(56,189,248,0.4) 8px, rgba(139,92,246,0.34) 16px, transparent 22px), linear-gradient(180deg, #020b1a 0%, #06283d 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'dandelion',
    labelKey: 'design.bg.dandelion',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 28% 36%, #ffffff 2px, rgba(255,255,255,0.42) 5px, transparent 8px), radial-gradient(circle at 72% 58%, #fef3c7 1.8px, rgba(255,255,255,0.35) 5px, transparent 8px), linear-gradient(145deg, #0ea5e9 0%, #93c5fd 55%, #fef3c7 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'birds',
    labelKey: 'design.bg.birds',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'linear-gradient(180deg, #0ea5e9 0%, #7dd3fc 52%, #fed7aa 88%, #fb923c 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'caustics',
    labelKey: 'design.bg.caustics',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(ellipse 40% 25% at 30% 35%, rgba(165,243,252,0.55), transparent 70%), radial-gradient(ellipse 45% 28% at 72% 65%, rgba(103,232,249,0.52), transparent 70%), linear-gradient(180deg, #0891b2 0%, #0e7490 50%, #083344 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'waterfall',
    labelKey: 'design.bg.waterfall',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'repeating-linear-gradient(90deg, rgba(224,242,254,0.48) 0px, rgba(56,189,248,0.2) 6px, transparent 12px), radial-gradient(ellipse 90% 35% at 50% 96%, rgba(255,255,255,0.72), transparent 70%), linear-gradient(180deg, #0e7490 0%, #0284c7 60%, #bae6fd 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'mountains',
    labelKey: 'design.bg.mountains',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 74% 26%, #fef08a 0%, rgba(251,191,36,0.55) 18%, transparent 38%), linear-gradient(160deg, transparent 58%, #334155 58.5%, #1e293b 100%), linear-gradient(180deg, #38bdf8 0%, #fed7aa 70%, #0f172a 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'lake',
    labelKey: 'design.bg.lake',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 50% 42%, #fef08a 0%, rgba(253,224,71,0.5) 16%, transparent 36%), linear-gradient(180deg, #0f172a 0%, #1e3a8a 46%, #0284c7 52%, #082f49 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'fireworks',
    labelKey: 'design.bg.fireworks',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 30% 36%, #fef08a 1px, rgba(244,114,182,0.7) 8px, transparent 14px), radial-gradient(circle at 72% 42%, #bae6fd 1px, rgba(56,189,248,0.72) 9px, transparent 15px), linear-gradient(180deg, #020617 0%, #172554 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'bokeh',
    labelKey: 'design.bg.bokeh',
    kind: 'canvas',
    group: 'scenic',
    swatch:
      'radial-gradient(circle at 26% 42%, rgba(251,191,36,0.68) 7px, transparent 11px), radial-gradient(circle at 68% 36%, rgba(56,189,248,0.62) 9px, transparent 13px), radial-gradient(circle at 54% 68%, rgba(244,114,182,0.6) 8px, transparent 12px), linear-gradient(135deg, #090d1f 0%, #1e1b4b 100%)',
    dayFriendly: true,
    combinable: true,
  },

  // --- 10 Extra Ultra-Realistic Scenic Backgrounds (50 total) ---
  {
    id: 'forest',
    labelKey: 'design.bg.forest',
    kind: 'canvas',
    group: 'nature',
    swatch: 'linear-gradient(180deg, #062c24 0%, #0f4c3f 55%, #041f19 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'desert',
    labelKey: 'design.bg.desert',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #38bdf8 0%, #fed7aa 48%, #f59e0b 75%, #78350f 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'moonlight',
    labelKey: 'design.bg.moonlight',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #020617 0%, #0f172a 65%, #1e293b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'volcano',
    labelKey: 'design.bg.volcano',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #09050a 0%, #450a0a 58%, #ea580c 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'canyon',
    labelKey: 'design.bg.canyon',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #0ea5e9 0%, #fb923c 48%, #c2410c 82%, #7c2d12 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'coral',
    labelKey: 'design.bg.coral',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #06b6d4 0%, #0e7490 55%, #082f49 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'milkyway',
    labelKey: 'design.bg.milkyway',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(135deg, #020617 0%, #1e1b4b 50%, #020617 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'bamboo',
    labelKey: 'design.bg.bamboo',
    kind: 'canvas',
    group: 'nature',
    swatch: 'linear-gradient(180deg, #065f46 0%, #047857 55%, #022c22 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'thundercloud',
    labelKey: 'design.bg.thundercloud',
    kind: 'canvas',
    group: 'weather',
    swatch: 'linear-gradient(180deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'sunrise_sea',
    labelKey: 'design.bg.sunrise_sea',
    kind: 'canvas',
    group: 'scenic',
    swatch: 'linear-gradient(180deg, #1e293b 0%, #f97316 38%, #fef08a 54%, #082f49 100%)',
    dayFriendly: true,
    combinable: true,
  },
];

export const VALID_BG_IDS = new Set<BackgroundLayerId>(
  BACKGROUND_PRESETS.filter((p) => p.id !== 'none').map((p) => p.id)
);

export const COMBO_PRESETS: Array<{ id: string; labelKey: string; layers: BackgroundLayerId[] }> = [
  { id: 'fazo_full', labelKey: 'design.combo.vip', layers: ['cosmos', 'horizon', 'routes'] },
  { id: 'winter_mist', labelKey: 'design.combo.winter_mist', layers: ['snow', 'fog'] },
  { id: 'spring_sun', labelKey: 'design.combo.spring_sun', layers: ['spring', 'sunrays'] },
  { id: 'mountains_birds', labelKey: 'design.combo.mountains_birds', layers: ['mountains', 'birds'] },
  { id: 'glass_bokeh', labelKey: 'design.combo.glass_bokeh', layers: ['rain_glass', 'bokeh'] },
  { id: 'lantern_firefly', labelKey: 'design.combo.lantern_firefly', layers: ['lanterns', 'fireflies'] },
  { id: 'moon_clouds', labelKey: 'design.combo.moon_clouds', layers: ['moonlight', 'clouds'] },
  { id: 'forest_sun', labelKey: 'design.combo.forest_sun', layers: ['forest', 'sunrays'] },
  { id: 'milky_meteors', labelKey: 'design.combo.milky_meteors', layers: ['milkyway', 'meteors'] },
];

export function isCustomBackgroundVideo(bg?: string | null): boolean {
  if (!bg) return false;
  const clean = bg.trim().toLowerCase().split('?')[0];
  if (clean.startsWith('data:video/')) return true;
  if (clean.startsWith('/api/bg/') || clean.startsWith('http://') || clean.startsWith('https://')) {
    return /\.(mp4|webm|mov|m4v)$/.test(clean);
  }
  return false;
}

export function isCustomBackgroundImage(bg?: string | null): boolean {
  if (!bg) return false;
  return bg.startsWith('/api/bg/') || bg.startsWith('http') || bg.startsWith('data:image/') || bg.startsWith('data:video/');
}

export function isCustomBackgroundMedia(bg?: string | null): boolean {
  return isCustomBackgroundImage(bg) || isCustomBackgroundVideo(bg);
}

export function isComboBackground(bg?: string | null): boolean {
  return Boolean(bg && bg.startsWith('combo:'));
}

export function parseBackgroundLayers(bg?: string | null): BackgroundLayerId[] {
  if (!bg || bg === 'none' || isCustomBackgroundImage(bg)) return [];
  if (bg.startsWith('combo:')) {
    const raw = bg
      .slice('combo:'.length)
      .split('+')
      .map((s) => s.trim() as BackgroundLayerId)
      .filter((id) => VALID_BG_IDS.has(id));
    return Array.from(new Set(raw)).slice(0, MAX_COMBO_LAYERS);
  }
  const single = bg.trim() as BackgroundLayerId;
  return VALID_BG_IDS.has(single) ? [single] : [];
}

export function serializeComboLayers(layers: BackgroundLayerId[]): string {
  const unique = Array.from(new Set(layers.filter((l) => l && l !== 'none' && VALID_BG_IDS.has(l)))).slice(
    0,
    MAX_COMBO_LAYERS
  );
  if (unique.length === 0) return 'none';
  if (unique.length === 1) return unique[0];
  return `combo:${unique.join('+')}`;
}

/**
 * Ensures any legacy/removed preset ID stored in DB/localStorage maps cleanly to a valid animated preset.
 */
export function sanitizeBackgroundValue(bg?: string | null, fallback = 'cosmos'): string {
  if (!bg) return fallback;
  if (bg === 'none' || isCustomBackgroundImage(bg)) return bg;
  if (bg.startsWith('combo:')) {
    const parsed = parseBackgroundLayers(bg);
    return parsed.length > 0 ? serializeComboLayers(parsed) : fallback;
  }
  return VALID_BG_IDS.has(bg.trim() as BackgroundLayerId) ? bg.trim() : fallback;
}

/**
 * Preset visibility formula so built-in animated backgrounds remain crisp and alive
 * even if a user has the dimming slider raised high (heavy dimming applies to uploaded photos).
 */
export function computePresetLayerOpacity(overlayOpacity: number): number {
  const clamped = Math.max(0, Math.min(100, Number(overlayOpacity) || 0));
  return Math.max(0.64, Math.min(1, 1 - clamped / 260));
}

export function isValidHex(hex?: string | null): boolean {
  if (!hex) return false;
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHex(hex?: string | null, fallback = '#0146D1'): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

function mixHex(baseHex: string, mixHexColor: string, weight: number): string {
  const a = hexToRgb(baseHex);
  const b = hexToRgb(mixHexColor);
  return rgbToHex(
    a.r + (b.r - a.r) * weight,
    a.g + (b.g - a.g) * weight,
    a.b + (b.b - a.b) * weight
  );
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastTextFor(hex: string): string {
  const lum = relativeLuminance(hex);
  const contrastWithWhite = 1.05 / (lum + 0.05);
  return contrastWithWhite >= 4.5 ? '#FFFFFF' : '#0F172A';
}

export function darkenHex(hex: string, ratio = 0.16): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * (1 - ratio), g * (1 - ratio), b * (1 - ratio));
}

export function deriveAccentVars(hex: string, isDark: boolean, hex2?: string | null) {
  const accent = normalizeHex(hex);
  const accent2 = hex2 && isValidHex(hex2) ? normalizeHex(hex2) : '';
  const hasCombo = Boolean(accent2 && accent2 !== accent);
  const { r, g, b } = hexToRgb(accent);
  const c2 = hasCombo ? hexToRgb(accent2) : { r, g, b };
  const accentGrad = hasCombo
    ? `linear-gradient(135deg, ${accent} 0%, ${accent2} 100%)`
    : accent;
  const accentGradStrong = hasCombo
    ? `linear-gradient(135deg, ${darkenHex(accent, isDark ? 0.1 : 0.14)} 0%, ${darkenHex(accent2, isDark ? 0.1 : 0.14)} 100%)`
    : darkenHex(accent, isDark ? 0.1 : 0.16);
  return {
    accent,
    accent2: hasCombo ? accent2 : '',
    accentGrad,
    accentGradStrong,
    accentStrong: darkenHex(accent, isDark ? 0.1 : 0.16),
    accentWeak: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.24 : 0.12})`,
    accent2Weak: `rgba(${c2.r}, ${c2.g}, ${c2.b}, ${isDark ? 0.24 : 0.12})`,
    accentBorder: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.44 : 0.28})`,
    accentContrast: contrastTextFor(accent),
  };
}

/**
 * Derives full harmonious workspace atmosphere colors (background, cards,
 * sidebar, borders, popover, and ambient gradient) from the chosen accent color(s).
 * Supports optional 2-color combo gradient seamlessly.
 */
export function deriveAtmosphereVars(hex: string, mode: 'light' | 'dark' | 'fazo', hex2?: string | null) {
  const accent = normalizeHex(hex);
  const accent2 = hex2 && isValidHex(hex2) && normalizeHex(hex2) !== accent ? normalizeHex(hex2) : accent;
  const { r, g, b } = hexToRgb(accent);
  const { r: r2, g: g2, b: b2 } = hexToRgb(accent2);

  if (mode === 'light') {
    const bg = mixHex('#F4F7FC', accent, 0.045);
    const surface = 'rgba(255, 255, 255, 0.80)';
    const surfaceSubtle = 'rgba(241, 245, 249, 0.78)';
    const sidebarBg = 'rgba(255, 255, 255, 0.76)';
    const border = mixHex('#E2E8F0', accent, 0.12);
    const borderStrong = mixHex('#CBD5E1', accent, 0.2);
    const popoverBg = mixHex('#FFFFFF', accent, 0.02);
    return {
      bg,
      surface,
      surfaceSubtle,
      sidebarBg,
      border,
      borderStrong,
      popoverBg,
      bgAurora: `radial-gradient(960px 540px at 8% 0%, rgba(${r}, ${g}, ${b}, 0.10), transparent 62%), radial-gradient(760px 460px at 94% 96%, rgba(${r2}, ${g2}, ${b2}, 0.09), transparent 64%)`,
      horizonCss: `radial-gradient(980px 520px at 14% 10%, rgba(${r}, ${g}, ${b}, 0.24), transparent 62%), radial-gradient(840px 480px at 86% 18%, rgba(${r2}, ${g2}, ${b2}, 0.20), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 540px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.16), transparent 60%), radial-gradient(760px 480px at 88% 92%, rgba(${r2}, ${g2}, ${b2}, 0.14), transparent 64%)`,
    };
  }

  if (mode === 'dark') {
    const bg = mixHex('#070B14', accent, 0.10);
    const surfRgb = hexToRgb(mixHex('#0E1525', accent, 0.14));
    const subRgb = hexToRgb(mixHex('#161F33', accent, 0.16));
    const sideRgb = hexToRgb(mixHex('#090E1A', accent, 0.16));
    const border = `rgba(${Math.round((r + 180) / 2)}, ${Math.round((g + 185) / 2)}, ${Math.round((b + 200) / 2)}, 0.18)`;
    const borderStrong = `rgba(${Math.round((r + 190) / 2)}, ${Math.round((g + 195) / 2)}, ${Math.round((b + 215) / 2)}, 0.30)`;
    const popoverBg = mixHex('#0F172A', accent, 0.18);
    return {
      bg,
      surface: `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.78)`,
      surfaceSubtle: `rgba(${subRgb.r}, ${subRgb.g}, ${subRgb.b}, 0.72)`,
      sidebarBg: `rgba(${sideRgb.r}, ${sideRgb.g}, ${sideRgb.b}, 0.80)`,
      border,
      borderStrong,
      popoverBg,
      bgAurora: `radial-gradient(920px 540px at 12% 0%, rgba(${r}, ${g}, ${b}, 0.22), transparent 62%), radial-gradient(760px 500px at 90% 95%, rgba(${r2}, ${g2}, ${b2}, 0.18), transparent 64%)`,
      horizonCss: `radial-gradient(1040px 540px at 12% 8%, rgba(${r}, ${g}, ${b}, 0.40), transparent 62%), radial-gradient(840px 500px at 88% 16%, rgba(${r2}, ${g2}, ${b2}, 0.28), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.28), transparent 62%), radial-gradient(780px 480px at 86% 96%, rgba(${r2}, ${g2}, ${b2}, 0.22), transparent 62%)`,
    };
  }

  // Fazo (Cosmos) mode — richly tinted glassmorphic atmosphere so realistic animated backgrounds shine clearly
  const bg = mixHex('#040714', accent, 0.12);
  const surfRgb = hexToRgb(mixHex('#0E152E', accent, 0.18));
  const subRgb = hexToRgb(mixHex('#162040', accent, 0.20));
  const sideRgb = hexToRgb(mixHex('#090E22', accent, 0.20));
  const popoverBg = mixHex('#0D142C', accent, 0.22);
  return {
    bg,
    surface: `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.66)`,
    surfaceSubtle: `rgba(${subRgb.r}, ${subRgb.g}, ${subRgb.b}, 0.60)`,
    sidebarBg: `rgba(${sideRgb.r}, ${sideRgb.g}, ${sideRgb.b}, 0.72)`,
    border: `rgba(${Math.round((r + 210) / 2)}, ${Math.round((g + 210) / 2)}, ${Math.round((b + 230) / 2)}, 0.18)`,
    borderStrong: `rgba(${Math.round((r + 225) / 2)}, ${Math.round((g + 225) / 2)}, ${Math.round((b + 240) / 2)}, 0.32)`,
    popoverBg,
    bgAurora: `radial-gradient(960px 600px at 10% 0%, rgba(${r}, ${g}, ${b}, 0.26), transparent 62%), radial-gradient(840px 540px at 90% 92%, rgba(${r2}, ${g2}, ${b2}, 0.22), transparent 62%)`,
    horizonCss: `radial-gradient(1100px 560px at 10% 8%, rgba(${r}, ${g}, ${b}, 0.46), transparent 62%), radial-gradient(880px 500px at 88% 14%, rgba(${r2}, ${g2}, ${b2}, 0.30), transparent 58%)`,
    cosmosCss: `radial-gradient(940px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.30), transparent 62%), radial-gradient(860px 540px at 84% 100%, rgba(${r2}, ${g2}, ${b2}, 0.24), transparent 64%)`,
  };
}

export function resolveThemeMode(mode: ThemeMode | string | null | undefined, systemPrefersDark: boolean): 'light' | 'dark' | 'fazo' {
  if (mode === 'fazo') return 'fazo';
  if (mode === 'dark') return 'dark';
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return 'light';
}
