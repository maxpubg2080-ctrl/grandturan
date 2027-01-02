export type AmbientSoundKind =
  | 'thunderstorm'
  | 'rain'
  | 'ocean'
  | 'forest'
  | 'fire'
  | 'wind'
  | 'snow'
  | 'aviation'
  | 'night'
  | 'space'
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
  forest: { uz: 'O‘rmon va qushlar', ru: 'Лес и природа', en: 'Forest breeze' },
  fire: { uz: 'Olov va uchqun', ru: 'Треск костра', en: 'Warm embers' },
  wind: { uz: 'Tog‘ shamoli', ru: 'Горный ветер', en: 'Mountain wind' },
  snow: { uz: 'Qishki sokinlik', ru: 'Зимняя метель', en: 'Soft snowfall' },
  aviation: { uz: 'Parvoz atmosferasi', ru: 'Атмосфера полёта', en: 'High-altitude hum' },
  night: { uz: 'Tungi sokinlik', ru: 'Ночная тишина', en: 'Night ambience' },
  space: { uz: 'Kosmik ovoz', ru: 'Космический эмбиент', en: 'Cosmic pad' },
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
  waterfall: 'ocean',
  lake: 'ocean',
  coral: 'ocean',
  waves: 'ocean',
  bubbles: 'ocean',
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
  aurora_curtain: 'space',
  galaxy: 'space',
  cosmos: 'space',
  meteors: 'space',
  eclipse: 'space',
  milkyway: 'space',
  spectrum: 'space',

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
