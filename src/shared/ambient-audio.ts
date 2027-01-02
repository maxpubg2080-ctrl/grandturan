export type AmbientSoundKind =
  | 'thunderstorm'
  | 'rain'
  | 'ocean'
  | 'waterfall'
  | 'forest'
  | 'fire'
  | 'wind'
  | 'snow'
  | 'aviation'
  | 'night'
  | 'space'
  | 'aurora'
  | 'city'
  | 'silent';

export interface SceneSoundProfile {
  kind: AmbientSoundKind;
  labelUz: string;
  labelRu: string;
  labelEn: string;
}

const SOUND_LABELS: Record<AmbientSoundKind, { uz: string; ru: string; en: string }> = {
  thunderstorm: { uz: 'Chaqmoq va yomg‘ir', ru: 'Гроза и дождь', en: 'Thunder & rain' },
  rain: { uz: 'Mayin yomg‘ir', ru: 'Лёгкий дождь', en: 'Gentle rain' },
  ocean: { uz: 'Dengiz to‘lqinlari', ru: 'Шум волн', en: 'Ocean waves' },
  waterfall: { uz: 'Sharshara shovqini', ru: 'Шум водопада', en: 'Waterfall rush' },
  forest: { uz: 'O‘rmon va qushlar', ru: 'Лес и природа', en: 'Forest birds' },
  fire: { uz: 'Olov va uchqun', ru: 'Треск костра', en: 'Warm embers' },
  wind: { uz: 'Tog‘ shamoli', ru: 'Горный ветер', en: 'Mountain wind' },
  snow: { uz: 'Qishki sokinlik', ru: 'Зимняя метель', en: 'Soft snowfall' },
  aviation: { uz: 'Parvoz atmosferasi', ru: 'Атмосфера полёта', en: 'High-altitude hum' },
  night: { uz: 'Tungi chigirtka', ru: 'Ночные сверчки', en: 'Night crickets' },
  space: { uz: 'Kosmik ovoz', ru: 'Космический эмбиент', en: 'Cosmic pad' },
  aurora: { uz: 'Shimoliy yog‘du', ru: 'Северное сияние', en: 'Aurora shimmer' },
  city: { uz: 'Shahar oqshomi', ru: 'Вечерний город', en: 'City evening' },
  silent: { uz: 'Jimjitlik', ru: 'Тишина', en: 'Silent' },
};

const SCENE_MAP: Record<string, AmbientSoundKind> = {
  // Thunderstorm / Lightning
  storm: 'thunderstorm',
  lightning: 'thunderstorm',
  thundercloud: 'thunderstorm',

  // Rain
  rain: 'rain',
  rain_glass: 'rain',

  // Ocean / Water
  sunrise_sea: 'ocean',
  waterfall: 'waterfall',
  lake: 'ocean',
  coral: 'ocean',
  waves: 'ocean',
  bubbles: 'waterfall',
  ripples: 'ocean',
  caustics: 'ocean',

  // Forest / Nature
  forest: 'forest',
  bamboo: 'forest',
  spring: 'forest',
  summer: 'forest',
  autumn: 'forest',
  leaves: 'forest',
  dandelion: 'forest',
  birds: 'forest',
  sunrays: 'forest',

  // Fire / Warm sparks
  volcano: 'fire',
  embers: 'fire',
  fireworks: 'fire',
  lanterns: 'fire',

  // Wind / Mountains / Desert
  mountains: 'wind',
  desert: 'wind',
  canyon: 'wind',
  clouds: 'wind',
  fog: 'wind',
  wind: 'wind',
  dawn: 'wind',
  dusk: 'wind',

  // Snow / Ice
  snow: 'snow',
  frost: 'snow',

  // Aviation scenes
  routes: 'aviation',
  grid: 'aviation',
  horizon: 'aviation',

  // Night ambience
  moonlight: 'night',
  fireflies: 'night',
  bokeh: 'night',

  // Space / Cosmic
  aurora_curtain: 'aurora',
  galaxy: 'space',
  cosmos: 'space',
  meteors: 'space',
  eclipse: 'space',
  milkyway: 'space',
  spectrum: 'aurora',

  // Live weather (overridden dynamically by live clock/weather in ThemeToolbar)
  live_weather: 'wind',

  // Silent
  none: 'silent',
};

export const ALL_REAL_SCENE_IDS = Object.keys(SCENE_MAP).filter((k) => k !== 'none');

export function resolvePrimaryBgId(background: string | null | undefined, resolvedTheme?: string): string {
  const raw = String(background || '').trim();
  if (!raw || raw === 'none') {
    return resolvedTheme === 'fazo' ? 'cosmos' : 'none';
  }
  if (raw.startsWith('/') || raw.startsWith('data:') || raw.startsWith('http')) {
    return resolvedTheme === 'fazo' ? 'cosmos' : 'none';
  }
  // Handle combo layers separated by '+' or ',' — prefer thunderstorm/rain/aviation if present
  const parts = raw
    .split(/[+,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return resolvedTheme === 'fazo' ? 'cosmos' : 'none';
  const priority = parts.find((p) => {
    const k = SCENE_MAP[p];
    return k === 'thunderstorm' || k === 'rain' || k === 'aviation';
  });
  return priority || parts[0];
}

export function getSceneSoundProfile(
  background: string | null | undefined,
  resolvedTheme?: string
): SceneSoundProfile {
  const primary = resolvePrimaryBgId(background, resolvedTheme);
  const kind = SCENE_MAP[primary] || (resolvedTheme === 'fazo' ? 'space' : 'silent');
  const labels = SOUND_LABELS[kind];
  return {
    kind,
    labelUz: labels.uz,
    labelRu: labels.ru,
    labelEn: labels.en,
  };
}

export function getSoundLabel(profile: SceneSoundProfile, locale: string): string {
  if (locale === 'ru') return profile.labelRu;
  if (locale === 'en') return profile.labelEn;
  return profile.labelUz;
}
