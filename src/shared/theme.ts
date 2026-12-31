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
  // 5 core kept presets
  | 'cosmos'
  | 'horizon'
  | 'routes'
  | 'grid'
  // 20 new animated atmospheric / seasonal / weather / nature presets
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
  | 'leaves';

export type BackgroundGroup = 'core' | 'season' | 'weather' | 'nature';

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
 * Exactly 25 strictly independent backgrounds (5 kept core + 20 new animated atmospheric/seasonal/weather/nature).
 * Every visual preset is genuinely animated and adapts cleanly to Kun (day), Tun (dark), and Fazo modes.
 * Zero promotional/landmark names.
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
    id: 'cosmos',
    labelKey: 'design.bg.cosmos',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(circle at 22% 28%, #ffffff 1.3px, transparent 2px), radial-gradient(circle at 72% 62%, #bae6fd 1.2px, transparent 1.8px), radial-gradient(circle at 52% 18%, #fef08a 1px, transparent 1.6px), radial-gradient(circle at 82% 24%, #e0f2fe 1.4px, transparent 2px), radial-gradient(circle at 36% 74%, #cbd5e1 1px, transparent 1.6px), linear-gradient(135deg, #020617 0%, #0f1b3d 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'horizon',
    labelKey: 'design.bg.horizon',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(ellipse 80% 60% at 22% 28%, rgba(16,185,129,0.88), transparent 65%), radial-gradient(ellipse 75% 58% at 78% 35%, rgba(139,92,246,0.84), transparent 65%), linear-gradient(135deg, #061426 0%, #0b1c3d 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'routes',
    labelKey: 'design.bg.routes',
    kind: 'component',
    group: 'core',
    swatch:
      'radial-gradient(circle at 56% 52%, #fbbf24 2.2px, transparent 4.2px), radial-gradient(circle at 20% 34%, #38bdf8 1.6px, transparent 3.2px), radial-gradient(circle at 84% 40%, #38bdf8 1.6px, transparent 3.2px), linear-gradient(135deg, #071226 0%, #102a52 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'grid',
    labelKey: 'design.bg.grid',
    kind: 'css',
    group: 'core',
    swatch:
      'linear-gradient(to right, rgba(56,189,248,0.34) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.34) 1px, transparent 1px), linear-gradient(135deg, #0c162b 0%, #172546 100%)',
    dayFriendly: true,
    combinable: true,
  },

  // --- 20 New Animated Weather / Season / Nature Presets ---
  {
    id: 'snow',
    labelKey: 'design.bg.snow',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(circle at 18% 26%, #ffffff 2px, transparent 3px), radial-gradient(circle at 46% 64%, #e0f2fe 1.6px, transparent 2.6px), radial-gradient(circle at 76% 32%, #ffffff 1.8px, transparent 2.8px), radial-gradient(circle at 86% 74%, #bae6fd 1.5px, transparent 2.5px), linear-gradient(160deg, #1e3a5f 0%, #6495c4 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'rain',
    labelKey: 'design.bg.rain',
    kind: 'canvas',
    group: 'weather',
    swatch:
      'repeating-linear-gradient(108deg, transparent 0px, transparent 10px, rgba(186,230,253,0.46) 10px, rgba(186,230,253,0.46) 11.5px), linear-gradient(160deg, #0f2540 0%, #274c77 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'storm',
    labelKey: 'design.bg.storm',
    kind: 'hybrid',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 40% 70% at 62% 28%, rgba(224,242,254,0.85), transparent 60%), linear-gradient(160deg, #0b132b 0%, #1c2541 55%, #3a506b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'clouds',
    labelKey: 'design.bg.clouds',
    kind: 'css',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 70% 42% at 28% 58%, rgba(255,255,255,0.86), transparent 72%), radial-gradient(ellipse 65% 40% at 72% 42%, rgba(255,255,255,0.78), transparent 72%), linear-gradient(180deg, #38bdf8 0%, #bae6fd 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'spring',
    labelKey: 'design.bg.spring',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(ellipse 5px 3px at 26% 32%, #fbcfe8 70%, transparent 100%), radial-gradient(ellipse 5px 3px at 72% 48%, #f9a8d4 70%, transparent 100%), radial-gradient(ellipse 4px 2.5px at 54% 72%, #fde68a 70%, transparent 100%), linear-gradient(135deg, #0ea5e9 0%, #f9a8d4 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'summer',
    labelKey: 'design.bg.summer',
    kind: 'hybrid',
    group: 'season',
    swatch:
      'radial-gradient(circle at 82% 18%, #fde047 0%, rgba(251,191,36,0.6) 32%, transparent 65%), linear-gradient(145deg, #0284c7 0%, #38bdf8 55%, #fde68a 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'autumn',
    labelKey: 'design.bg.autumn',
    kind: 'canvas',
    group: 'season',
    swatch:
      'radial-gradient(ellipse 6px 3.5px at 28% 36%, #f97316 70%, transparent 100%), radial-gradient(ellipse 6px 3.5px at 70% 56%, #eab308 70%, transparent 100%), radial-gradient(ellipse 5px 3px at 48% 24%, #dc2626 70%, transparent 100%), linear-gradient(145deg, #431407 0%, #9a3412 52%, #d97706 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'fog',
    labelKey: 'design.bg.fog',
    kind: 'css',
    group: 'weather',
    swatch:
      'radial-gradient(ellipse 95% 42% at 22% 72%, rgba(226,232,240,0.82), transparent 72%), radial-gradient(ellipse 90% 38% at 78% 34%, rgba(203,213,225,0.65), transparent 72%), linear-gradient(180deg, #334155 0%, #94a3b8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'wind',
    labelKey: 'design.bg.wind',
    kind: 'canvas',
    group: 'weather',
    swatch:
      'linear-gradient(168deg, transparent 22%, rgba(224,242,254,0.58) 24%, transparent 28%, transparent 56%, rgba(186,230,253,0.55) 58%, transparent 62%), linear-gradient(135deg, #0c4a6e 0%, #0284c7 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'waves',
    labelKey: 'design.bg.waves',
    kind: 'css',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 95% 40% at 50% 92%, rgba(56,189,248,0.85), transparent 70%), radial-gradient(ellipse 90% 35% at 50% 68%, rgba(14,165,233,0.6), transparent 70%), linear-gradient(180deg, #082f49 0%, #0369a1 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'bubbles',
    labelKey: 'design.bg.bubbles',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 28% 58%, rgba(255,255,255,0.72) 2px, rgba(56,189,248,0.28) 6px, transparent 7px), radial-gradient(circle at 72% 38%, rgba(255,255,255,0.72) 1.5px, rgba(167,139,250,0.3) 5px, transparent 6px), linear-gradient(135deg, #0e7490 0%, #2563eb 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'fireflies',
    labelKey: 'design.bg.fireflies',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 24% 62%, #fef08a 1.8px, rgba(250,204,21,0.3) 5px, transparent 8px), radial-gradient(circle at 70% 34%, #a7f3d0 1.8px, rgba(52,211,153,0.3) 5px, transparent 8px), linear-gradient(135deg, #06281e 0%, #0f3d2e 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'meteors',
    labelKey: 'design.bg.meteors',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'linear-gradient(142deg, transparent 36%, rgba(224,242,254,0.85) 37.5%, rgba(56,189,248,0.3) 44%, transparent 48%), linear-gradient(135deg, #030712 0%, #1e1b4b 100%)',
    dayFriendly: false,
    combinable: true,
  },
  {
    id: 'dawn',
    labelKey: 'design.bg.dawn',
    kind: 'css',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 90% 60% at 50% 88%, #fed7aa 0%, #fda4af 45%, transparent 78%), linear-gradient(180deg, #38bdf8 0%, #bae6fd 52%, #fef3c7 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'dusk',
    labelKey: 'design.bg.dusk',
    kind: 'css',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 90% 65% at 78% 20%, rgba(251,146,60,0.88), transparent 64%), radial-gradient(ellipse 80% 60% at 22% 85%, rgba(236,72,153,0.82), transparent 64%), linear-gradient(135deg, #1e1b4b 0%, #581c87 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'frost',
    labelKey: 'design.bg.frost',
    kind: 'hybrid',
    group: 'season',
    swatch:
      'radial-gradient(circle at 30% 30%, #ffffff 1px, rgba(186,230,253,0.5) 3px, transparent 6px), radial-gradient(circle at 74% 66%, #e0f2fe 1.2px, rgba(125,211,252,0.5) 4px, transparent 8px), linear-gradient(135deg, #0c4a6e 0%, #7dd3fc 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'ripples',
    labelKey: 'design.bg.ripples',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(circle at 50% 50%, transparent 18%, rgba(56,189,248,0.6) 20%, transparent 22%, transparent 38%, rgba(125,211,252,0.45) 40%, transparent 42%), linear-gradient(135deg, #082f49 0%, #0e7490 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'sunrays',
    labelKey: 'design.bg.sunrays',
    kind: 'css',
    group: 'weather',
    swatch:
      'conic-gradient(from 190deg at 90% 0%, rgba(254,240,138,0.82) 0deg, transparent 22deg, rgba(253,224,71,0.55) 40deg, transparent 62deg, rgba(254,240,138,0.7) 80deg, transparent 120deg), linear-gradient(155deg, #0284c7 0%, #38bdf8 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'spectrum',
    labelKey: 'design.bg.spectrum',
    kind: 'css',
    group: 'weather',
    swatch:
      'linear-gradient(125deg, rgba(244,114,182,0.72) 0%, rgba(251,191,36,0.65) 25%, rgba(52,211,153,0.65) 50%, rgba(56,189,248,0.72) 75%, rgba(167,139,250,0.72) 100%)',
    dayFriendly: true,
    combinable: true,
  },
  {
    id: 'leaves',
    labelKey: 'design.bg.leaves',
    kind: 'canvas',
    group: 'nature',
    swatch:
      'radial-gradient(ellipse 6px 3.5px at 30% 34%, #4ade80 70%, transparent 100%), radial-gradient(ellipse 6px 3.5px at 72% 62%, #10b981 70%, transparent 100%), radial-gradient(ellipse 5px 3px at 56% 24%, #bef264 70%, transparent 100%), linear-gradient(145deg, #052e16 0%, #15803d 100%)',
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
  { id: 'storm_night', labelKey: 'design.combo.storm_night', layers: ['storm', 'clouds'] },
];

export function isCustomBackgroundImage(bg?: string | null): boolean {
  if (!bg) return false;
  return bg.startsWith('/api/bg/') || bg.startsWith('http') || bg.startsWith('data:image/');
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
  return Math.max(0.6, Math.min(1, 1 - clamped / 240));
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

export function deriveAccentVars(hex: string, isDark: boolean) {
  const accent = normalizeHex(hex);
  const { r, g, b } = hexToRgb(accent);
  return {
    accent,
    accentStrong: darkenHex(accent, isDark ? 0.1 : 0.16),
    accentWeak: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.24 : 0.12})`,
    accentBorder: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.44 : 0.28})`,
    accentContrast: contrastTextFor(accent),
  };
}

/**
 * Derives full harmonious workspace atmosphere colors (background, cards,
 * sidebar, borders, popover, and ambient gradient) from the chosen accent color.
 */
export function deriveAtmosphereVars(hex: string, mode: 'light' | 'dark' | 'fazo') {
  const accent = normalizeHex(hex);
  const { r, g, b } = hexToRgb(accent);

  if (mode === 'light') {
    const bg = mixHex('#F4F7FC', accent, 0.05);
    const surface = 'rgba(255, 255, 255, 0.88)';
    const surfaceSubtle = 'rgba(241, 245, 249, 0.86)';
    const sidebarBg = 'rgba(255, 255, 255, 0.84)';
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
      bgAurora: `radial-gradient(960px 540px at 8% 0%, rgba(${r}, ${g}, ${b}, 0.10), transparent 62%), radial-gradient(760px 460px at 94% 96%, rgba(${r}, ${g}, ${b}, 0.07), transparent 64%)`,
      horizonCss: `radial-gradient(980px 520px at 14% 10%, rgba(${r}, ${g}, ${b}, 0.24), transparent 62%), radial-gradient(840px 480px at 86% 18%, rgba(251, 146, 60, 0.18), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 540px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.16), transparent 60%)`,
    };
  }

  if (mode === 'dark') {
    const bg = mixHex('#070B14', accent, 0.12);
    const surfRgb = hexToRgb(mixHex('#0E1525', accent, 0.14));
    const subRgb = hexToRgb(mixHex('#161F33', accent, 0.16));
    const sideRgb = hexToRgb(mixHex('#090E1A', accent, 0.16));
    const border = `rgba(${Math.round((r + 180) / 2)}, ${Math.round((g + 185) / 2)}, ${Math.round((b + 200) / 2)}, 0.18)`;
    const borderStrong = `rgba(${Math.round((r + 190) / 2)}, ${Math.round((g + 195) / 2)}, ${Math.round((b + 215) / 2)}, 0.30)`;
    const popoverBg = mixHex('#0F172A', accent, 0.18);
    return {
      bg,
      surface: `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.84)`,
      surfaceSubtle: `rgba(${subRgb.r}, ${subRgb.g}, ${subRgb.b}, 0.80)`,
      sidebarBg: `rgba(${sideRgb.r}, ${sideRgb.g}, ${sideRgb.b}, 0.86)`,
      border,
      borderStrong,
      popoverBg,
      bgAurora: `radial-gradient(920px 540px at 12% 0%, rgba(${r}, ${g}, ${b}, 0.22), transparent 62%), radial-gradient(760px 500px at 90% 95%, rgba(${r}, ${g}, ${b}, 0.14), transparent 64%)`,
      horizonCss: `radial-gradient(1040px 540px at 12% 8%, rgba(${r}, ${g}, ${b}, 0.40), transparent 62%), radial-gradient(840px 500px at 88% 16%, rgba(251, 146, 60, 0.22), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.28), transparent 62%)`,
    };
  }

  // Fazo (Cosmos) mode — richly tinted glassmorphic atmosphere so animated backgrounds shine behind cards
  const bg = mixHex('#040714', accent, 0.14);
  const surfRgb = hexToRgb(mixHex('#0E152E', accent, 0.18));
  const subRgb = hexToRgb(mixHex('#162040', accent, 0.20));
  const sideRgb = hexToRgb(mixHex('#090E22', accent, 0.20));
  const popoverBg = mixHex('#0D142C', accent, 0.22);
  return {
    bg,
    surface: `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.72)`,
    surfaceSubtle: `rgba(${subRgb.r}, ${subRgb.g}, ${subRgb.b}, 0.66)`,
    sidebarBg: `rgba(${sideRgb.r}, ${sideRgb.g}, ${sideRgb.b}, 0.78)`,
    border: `rgba(${Math.round((r + 210) / 2)}, ${Math.round((g + 210) / 2)}, ${Math.round((b + 230) / 2)}, 0.18)`,
    borderStrong: `rgba(${Math.round((r + 225) / 2)}, ${Math.round((g + 225) / 2)}, ${Math.round((b + 240) / 2)}, 0.32)`,
    popoverBg,
    bgAurora: `radial-gradient(960px 600px at 10% 0%, rgba(${r}, ${g}, ${b}, 0.28), transparent 62%), radial-gradient(780px 500px at 90% 8%, rgba(56, 189, 248, 0.12), transparent 60%)`,
    horizonCss: `radial-gradient(1100px 560px at 10% 8%, rgba(${r}, ${g}, ${b}, 0.46), transparent 62%), radial-gradient(880px 500px at 88% 14%, rgba(251, 146, 60, 0.24), transparent 58%)`,
    cosmosCss: `radial-gradient(940px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.30), transparent 62%), radial-gradient(860px 540px at 52% 100%, rgba(56, 189, 248, 0.18), transparent 64%)`,
  };
}

export function resolveThemeMode(mode: ThemeMode | string | null | undefined, systemPrefersDark: boolean): 'light' | 'dark' | 'fazo' {
  if (mode === 'fazo') return 'fazo';
  if (mode === 'dark') return 'dark';
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return 'light';
}
