export type ThemeMode = 'light' | 'dark' | 'fazo' | 'auto';
export type DensityMode = 'comfortable' | 'compact';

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
  | 'cosmos'
  | 'horizon'
  | 'routes'
  | 'grid'
  | 'samarkand'
  | 'silkroad'
  | 'sunset'
  | 'ocean'
  | 'emerald'
  | 'royal'
  | 'matrix'
  | 'nebula'
  | 'marble'
  | 'prism';

export interface BackgroundPreset {
  id: BackgroundLayerId;
  labelKey: string;
  kind: 'none' | 'component' | 'css';
  swatch: string;
  combinable: boolean;
}

/**
 * 15 strictly independent backgrounds (none + 14 distinct visual themes).
 * Every preset renders ONLY its own layer unless combined explicitly via `combo:id1+id2`.
 */
export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'none',
    labelKey: 'design.bg.none',
    kind: 'none',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    combinable: false,
  },
  {
    id: 'cosmos',
    labelKey: 'design.bg.cosmos',
    kind: 'component',
    swatch: 'radial-gradient(circle at 24% 30%, #fff 1px, transparent 1.5px), radial-gradient(circle at 72% 62%, #bae6fd 1px, transparent 1.6px), radial-gradient(circle at 52% 20%, #fff 0.9px, transparent 1.4px), radial-gradient(circle at 80% 24%, #e0f2fe 1.2px, transparent 1.8px), linear-gradient(135deg, #030712 0%, #0b1330 100%)',
    combinable: true,
  },
  {
    id: 'horizon',
    labelKey: 'design.bg.horizon',
    kind: 'component',
    swatch: 'radial-gradient(ellipse 80% 60% at 22% 28%, rgba(16,185,129,0.85), transparent 65%), radial-gradient(ellipse 75% 58% at 78% 35%, rgba(139,92,246,0.8), transparent 65%), linear-gradient(135deg, #061426 0%, #0b1c3d 100%)',
    combinable: true,
  },
  {
    id: 'routes',
    labelKey: 'design.bg.routes',
    kind: 'component',
    swatch: 'radial-gradient(circle at 56% 52%, #fbbf24 2px, transparent 4px), radial-gradient(circle at 22% 35%, #38bdf8 1.5px, transparent 3px), radial-gradient(circle at 82% 40%, #38bdf8 1.5px, transparent 3px), linear-gradient(135deg, #071226 0%, #0f274c 100%)',
    combinable: true,
  },
  {
    id: 'grid',
    labelKey: 'design.bg.grid',
    kind: 'css',
    swatch: 'linear-gradient(to right, rgba(148,163,184,0.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.3) 1px, transparent 1px), linear-gradient(135deg, #0c162b 0%, #16223e 100%)',
    combinable: true,
  },
  {
    id: 'samarkand',
    labelKey: 'design.bg.samarkand',
    kind: 'component',
    swatch: 'radial-gradient(circle at 20% 25%, rgba(6,182,212,0.75), transparent 60%), radial-gradient(circle at 80% 75%, rgba(245,158,11,0.55), transparent 60%), linear-gradient(135deg, #06283d 0%, #0a4d68 100%)',
    combinable: true,
  },
  {
    id: 'silkroad',
    labelKey: 'design.bg.silkroad',
    kind: 'css',
    swatch: 'radial-gradient(ellipse 90% 60% at 15% 85%, rgba(217,119,6,0.7), transparent 62%), radial-gradient(ellipse 75% 55% at 85% 20%, rgba(251,191,36,0.45), transparent 62%), linear-gradient(135deg, #1c120a 0%, #3b2210 100%)',
    combinable: true,
  },
  {
    id: 'sunset',
    labelKey: 'design.bg.sunset',
    kind: 'css',
    swatch: 'radial-gradient(ellipse 90% 65% at 80% 18%, rgba(251,146,60,0.8), transparent 62%), radial-gradient(ellipse 80% 65% at 20% 82%, rgba(236,72,153,0.75), transparent 62%), linear-gradient(135deg, #1f1037 0%, #4c1d3d 100%)',
    combinable: true,
  },
  {
    id: 'ocean',
    labelKey: 'design.bg.ocean',
    kind: 'css',
    swatch: 'radial-gradient(ellipse 85% 60% at 25% 15%, rgba(34,211,238,0.68), transparent 60%), radial-gradient(ellipse 85% 65% at 80% 90%, rgba(14,165,233,0.65), transparent 62%), linear-gradient(160deg, #021d33 0%, #064e6b 100%)',
    combinable: true,
  },
  {
    id: 'emerald',
    labelKey: 'design.bg.emerald',
    kind: 'css',
    swatch: 'radial-gradient(ellipse 85% 55% at 15% 20%, rgba(16,185,129,0.65), transparent 60%), radial-gradient(ellipse 70% 60% at 85% 80%, rgba(5,150,105,0.5), transparent 60%), linear-gradient(135deg, #041d17 0%, #064e3b 100%)',
    combinable: true,
  },
  {
    id: 'royal',
    labelKey: 'design.bg.royal',
    kind: 'css',
    swatch: 'radial-gradient(circle at 12% 12%, rgba(251,191,36,0.48), transparent 52%), radial-gradient(circle at 88% 86%, rgba(59,130,246,0.6), transparent 58%), linear-gradient(135deg, #06091a 0%, #111936 100%)',
    combinable: true,
  },
  {
    id: 'matrix',
    labelKey: 'design.bg.matrix',
    kind: 'css',
    swatch: 'radial-gradient(circle, rgba(148,163,184,0.55) 1px, transparent 1.2px), linear-gradient(135deg, #0a1020 0%, #111b35 100%)',
    combinable: true,
  },
  {
    id: 'nebula',
    labelKey: 'design.bg.nebula',
    kind: 'css',
    swatch: 'radial-gradient(circle at 22% 28%, rgba(217,70,239,0.68), transparent 56%), radial-gradient(circle at 78% 72%, rgba(34,211,238,0.62), transparent 56%), linear-gradient(135deg, #0c0524 0%, #1e0b42 100%)',
    combinable: true,
  },
  {
    id: 'marble',
    labelKey: 'design.bg.marble',
    kind: 'css',
    swatch: 'repeating-linear-gradient(122deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 14px), linear-gradient(135deg, #0b1120 0%, #1e293b 100%)',
    combinable: true,
  },
  {
    id: 'prism',
    labelKey: 'design.bg.prism',
    kind: 'css',
    swatch: 'linear-gradient(135deg, rgba(56,189,248,0.34) 0%, transparent 45%), linear-gradient(225deg, rgba(168,85,247,0.38) 0%, transparent 48%), linear-gradient(45deg, rgba(16,185,129,0.3) 0%, transparent 48%), linear-gradient(135deg, #080f23 0%, #151d3a 100%)',
    combinable: true,
  },
];

export const COMBO_PRESETS: Array<{ id: string; labelKey: string; layers: BackgroundLayerId[] }> = [
  { id: 'vip_full', labelKey: 'design.combo.vip', layers: ['cosmos', 'horizon', 'routes'] },
  { id: 'fazo_aurora', labelKey: 'design.combo.fazo_aurora', layers: ['cosmos', 'horizon'] },
  { id: 'fazo_routes', labelKey: 'design.combo.fazo_routes', layers: ['cosmos', 'routes'] },
  { id: 'east_magic', labelKey: 'design.combo.east_magic', layers: ['samarkand', 'silkroad'] },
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
  const valid = new Set(BACKGROUND_PRESETS.filter((p) => p.id !== 'none').map((p) => p.id));
  if (bg.startsWith('combo:')) {
    const raw = bg
      .slice('combo:'.length)
      .split('+')
      .map((s) => s.trim() as BackgroundLayerId)
      .filter((id) => valid.has(id));
    return Array.from(new Set(raw));
  }
  const single = bg.trim() as BackgroundLayerId;
  return valid.has(single) ? [single] : [];
}

export function serializeComboLayers(layers: BackgroundLayerId[]): string {
  const unique = Array.from(new Set(layers.filter((l) => l && l !== 'none')));
  if (unique.length === 0) return 'none';
  if (unique.length === 1) return unique[0];
  return `combo:${unique.join('+')}`;
}

export function getBackgroundCssLayer(id: BackgroundLayerId, accent: string, mode: 'light' | 'dark' | 'fazo'): { backgroundImage: string; backgroundSize?: string } | null {
  const { r, g, b } = hexToRgb(normalizeHex(accent));
  const m = mode === 'light' ? 0.55 : mode === 'dark' ? 0.85 : 1;
  switch (id) {
    case 'grid':
      return {
        backgroundImage: `linear-gradient(to right, rgba(${mode === 'light' ? '15,23,42' : '148,163,184'},${mode === 'light' ? 0.08 : 0.14}) 1px, transparent 1px), linear-gradient(to bottom, rgba(${mode === 'light' ? '15,23,42' : '148,163,184'},${mode === 'light' ? 0.08 : 0.14}) 1px, transparent 1px)`,
        backgroundSize: '34px 34px',
      };
    case 'matrix':
      return {
        backgroundImage: `radial-gradient(circle, rgba(${mode === 'light' ? '15,23,42' : '186,230,253'},${mode === 'light' ? 0.14 : 0.24}) 1.15px, transparent 1.25px)`,
        backgroundSize: '26px 26px',
      };
    case 'silkroad':
      return {
        backgroundImage: `radial-gradient(ellipse 900px 520px at 14% 92%, rgba(217,119,6,${0.34 * m}), transparent 62%), radial-gradient(ellipse 760px 480px at 88% 12%, rgba(251,191,36,${0.24 * m}), transparent 60%), radial-gradient(ellipse 680px 380px at 54% 48%, rgba(180,83,9,${0.18 * m}), transparent 65%)`,
      };
    case 'sunset':
      return {
        backgroundImage: `radial-gradient(ellipse 920px 520px at 86% 12%, rgba(251,146,60,${0.42 * m}), transparent 60%), radial-gradient(ellipse 840px 520px at 12% 88%, rgba(236,72,153,${0.36 * m}), transparent 62%), radial-gradient(ellipse 740px 440px at 52% 48%, rgba(139,92,246,${0.26 * m}), transparent 64%)`,
      };
    case 'ocean':
      return {
        backgroundImage: `radial-gradient(ellipse 960px 540px at 20% 8%, rgba(34,211,238,${0.36 * m}), transparent 62%), radial-gradient(ellipse 880px 520px at 86% 88%, rgba(14,165,233,${0.34 * m}), transparent 62%), radial-gradient(ellipse 760px 420px at 52% 52%, rgba(2,132,199,${0.22 * m}), transparent 65%)`,
      };
    case 'emerald':
      return {
        backgroundImage: `radial-gradient(ellipse 920px 540px at 16% 16%, rgba(16,185,129,${0.36 * m}), transparent 62%), radial-gradient(ellipse 780px 480px at 88% 82%, rgba(5,150,105,${0.28 * m}), transparent 62%), linear-gradient(128deg, transparent 22%, rgba(52,211,153,${0.10 * m}) 46%, transparent 66%)`,
      };
    case 'royal':
      return {
        backgroundImage: `radial-gradient(ellipse 720px 460px at 10% 8%, rgba(251,191,36,${0.22 * m}), transparent 58%), radial-gradient(ellipse 920px 560px at 90% 88%, rgba(${r},${g},${b},${0.42 * m}), transparent 62%), radial-gradient(ellipse 680px 420px at 52% 100%, rgba(99,102,241,${0.24 * m}), transparent 62%)`,
      };
    case 'nebula':
      return {
        backgroundImage: `radial-gradient(ellipse 880px 560px at 18% 22%, rgba(217,70,239,${0.36 * m}), transparent 60%), radial-gradient(ellipse 840px 540px at 84% 76%, rgba(34,211,238,${0.32 * m}), transparent 60%), radial-gradient(ellipse 760px 460px at 56% 12%, rgba(124,58,237,${0.32 * m}), transparent 62%)`,
      };
    case 'marble':
      return {
        backgroundImage: `repeating-linear-gradient(122deg, rgba(${mode === 'light' ? '15,23,42' : '226,232,240'},${mode === 'light' ? 0.035 : 0.045}) 0px, rgba(${mode === 'light' ? '15,23,42' : '226,232,240'},${mode === 'light' ? 0.035 : 0.045}) 1px, transparent 1px, transparent 36px), radial-gradient(ellipse 840px 540px at 78% 24%, rgba(${r},${g},${b},${0.22 * m}), transparent 64%)`,
      };
    case 'prism':
      return {
        backgroundImage: `linear-gradient(135deg, rgba(56,189,248,${0.22 * m}) 0%, transparent 44%), linear-gradient(225deg, rgba(168,85,247,${0.24 * m}) 0%, transparent 46%), linear-gradient(45deg, rgba(16,185,129,${0.18 * m}) 0%, transparent 46%), linear-gradient(315deg, rgba(${r},${g},${b},${0.24 * m}) 0%, transparent 48%)`,
      };
    default:
      return null;
  }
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
    const bg = mixHex('#F7F8FC', accent, 0.06);
    const surface = mixHex('#FFFFFF', accent, 0.025);
    const surfaceSubtle = mixHex('#F1F4F9', accent, 0.06);
    const sidebarBg = mixHex('#FFFFFF', accent, 0.045);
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
      bgAurora: `radial-gradient(960px 540px at 8% 0%, rgba(${r}, ${g}, ${b}, 0.14), transparent 62%), radial-gradient(760px 460px at 94% 96%, rgba(${r}, ${g}, ${b}, 0.10), transparent 64%)`,
      horizonCss: `radial-gradient(980px 520px at 14% 10%, rgba(${r}, ${g}, ${b}, 0.28), transparent 62%), radial-gradient(840px 480px at 86% 18%, rgba(251, 146, 60, 0.20), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 540px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.20), transparent 60%)`,
    };
  }

  if (mode === 'dark') {
    const bg = mixHex('#070B14', accent, 0.12);
    const surfaceBase = mixHex('#0E1525', accent, 0.14);
    const surfaceSubtleBase = mixHex('#161F33', accent, 0.16);
    const sidebarBg = mixHex('#090E1A', accent, 0.16);
    const border = `rgba(${Math.round((r + 180) / 2)}, ${Math.round((g + 185) / 2)}, ${Math.round((b + 200) / 2)}, 0.18)`;
    const borderStrong = `rgba(${Math.round((r + 190) / 2)}, ${Math.round((g + 195) / 2)}, ${Math.round((b + 215) / 2)}, 0.30)`;
    const popoverBg = mixHex('#0F172A', accent, 0.18);
    return {
      bg,
      surface: surfaceBase,
      surfaceSubtle: surfaceSubtleBase,
      sidebarBg,
      border,
      borderStrong,
      popoverBg,
      bgAurora: `radial-gradient(920px 540px at 12% 0%, rgba(${r}, ${g}, ${b}, 0.24), transparent 62%), radial-gradient(760px 500px at 90% 95%, rgba(${r}, ${g}, ${b}, 0.16), transparent 64%)`,
      horizonCss: `radial-gradient(1040px 540px at 12% 8%, rgba(${r}, ${g}, ${b}, 0.42), transparent 62%), radial-gradient(840px 500px at 88% 16%, rgba(251, 146, 60, 0.24), transparent 60%)`,
      cosmosCss: `radial-gradient(900px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.32), transparent 62%)`,
    };
  }

  // Fazo (Cosmos) mode — richly tinted glassmorphic atmosphere driven directly by chosen accent
  const bg = mixHex('#050816', accent, 0.16);
  const surfRgb = hexToRgb(mixHex('#0E152E', accent, 0.20));
  const subRgb = hexToRgb(mixHex('#162040', accent, 0.22));
  const sideRgb = hexToRgb(mixHex('#090E22', accent, 0.22));
  const popoverBg = mixHex('#0D142C', accent, 0.24);
  return {
    bg,
    surface: `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.78)`,
    surfaceSubtle: `rgba(${subRgb.r}, ${subRgb.g}, ${subRgb.b}, 0.72)`,
    sidebarBg: `rgba(${sideRgb.r}, ${sideRgb.g}, ${sideRgb.b}, 0.88)`,
    border: `rgba(${Math.round((r + 210) / 2)}, ${Math.round((g + 210) / 2)}, ${Math.round((b + 230) / 2)}, 0.18)`,
    borderStrong: `rgba(${Math.round((r + 225) / 2)}, ${Math.round((g + 225) / 2)}, ${Math.round((b + 240) / 2)}, 0.32)`,
    popoverBg,
    bgAurora: `radial-gradient(960px 600px at 10% 0%, rgba(${r}, ${g}, ${b}, 0.32), transparent 62%), radial-gradient(780px 500px at 90% 8%, rgba(56, 189, 248, 0.12), transparent 60%)`,
    horizonCss: `radial-gradient(1100px 560px at 10% 8%, rgba(${r}, ${g}, ${b}, 0.50), transparent 62%), radial-gradient(880px 500px at 88% 14%, rgba(251, 146, 60, 0.26), transparent 58%)`,
    cosmosCss: `radial-gradient(940px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.34), transparent 62%), radial-gradient(860px 540px at 52% 100%, rgba(56, 189, 248, 0.20), transparent 64%)`,
  };
}

export function resolveThemeMode(mode: ThemeMode | string | null | undefined, systemPrefersDark: boolean): 'light' | 'dark' | 'fazo' {
  if (mode === 'fazo') return 'fazo';
  if (mode === 'dark') return 'dark';
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return 'light';
}
