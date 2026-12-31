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

export interface BackgroundPreset {
  id: string;
  labelKey: string;
  css: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  { id: 'none', labelKey: 'design.bg.none', css: 'none' },
  { id: 'routes', labelKey: 'design.bg.routes', css: 'dynamic-routes' },
  { id: 'cosmos', labelKey: 'design.bg.cosmos', css: 'dynamic-cosmos' },
  { id: 'horizon', labelKey: 'design.bg.horizon', css: 'dynamic-horizon' },
  {
    id: 'grid',
    labelKey: 'design.bg.grid',
    css: 'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)',
  },
];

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
 * sidebar, borders, popover, and ambient gradient) from the chosen accent color
 * so changing the color picker re-tints the entire interface, not just buttons.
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
      horizonCss: `radial-gradient(980px 520px at 14% 10%, rgba(${r}, ${g}, ${b}, 0.30), transparent 62%), radial-gradient(840px 480px at 86% 18%, rgba(251, 146, 60, 0.22), transparent 60%), radial-gradient(960px 460px at 50% 100%, rgba(236, 72, 153, 0.18), rgba(56, 189, 248, 0.14) 45%, transparent 74%)`,
      cosmosCss: `radial-gradient(900px 540px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.22), transparent 60%), radial-gradient(780px 500px at 88% 12%, rgba(${Math.min(255, r + 40)}, ${Math.max(0, g - 20)}, ${Math.min(255, b + 60)}, 0.14), transparent 60%)`,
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
      horizonCss: `radial-gradient(1040px 540px at 12% 8%, rgba(${r}, ${g}, ${b}, 0.44), transparent 62%), radial-gradient(840px 500px at 88% 16%, rgba(251, 146, 60, 0.26), transparent 60%), radial-gradient(1080px 460px at 48% 100%, rgba(244, 63, 94, 0.24), rgba(56, 189, 248, 0.22) 42%, transparent 74%)`,
      cosmosCss: `radial-gradient(900px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.38), transparent 62%), radial-gradient(760px 520px at 88% 12%, rgba(251, 146, 60, 0.18), transparent 60%), radial-gradient(840px 560px at 52% 100%, rgba(${r}, ${g}, ${b}, 0.28), transparent 64%)`,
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
    bgAurora: `radial-gradient(960px 600px at 10% 0%, rgba(${r}, ${g}, ${b}, 0.38), transparent 62%), radial-gradient(780px 500px at 90% 8%, rgba(56, 189, 248, 0.16), transparent 60%), radial-gradient(860px 560px at 52% 100%, rgba(${r}, ${g}, ${b}, 0.28), transparent 64%)`,
    horizonCss: `radial-gradient(1100px 560px at 10% 8%, rgba(${r}, ${g}, ${b}, 0.56), transparent 62%), radial-gradient(880px 500px at 88% 14%, rgba(251, 146, 60, 0.32), transparent 58%), radial-gradient(1160px 480px at 50% 100%, rgba(236, 72, 153, 0.34), rgba(56, 189, 248, 0.26) 40%, transparent 74%)`,
    cosmosCss: `radial-gradient(940px 560px at 14% 0%, rgba(${r}, ${g}, ${b}, 0.48), transparent 62%), radial-gradient(780px 520px at 88% 12%, rgba(251, 146, 60, 0.24), transparent 58%), radial-gradient(860px 540px at 52% 100%, rgba(56, 189, 248, 0.32), transparent 64%)`,
  };
}

export function resolveThemeMode(mode: ThemeMode | string | null | undefined, systemPrefersDark: boolean): 'light' | 'dark' | 'fazo' {
  if (mode === 'fazo') return 'fazo';
  if (mode === 'dark') return 'dark';
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return 'light';
}
