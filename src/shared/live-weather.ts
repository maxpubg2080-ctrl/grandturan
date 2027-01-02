import { AmbientSoundKind } from './ambient-audio';

export type TimeOfDay = 'dawn' | 'morning' | 'day' | 'sunset' | 'dusk' | 'night';

export type WeatherKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'thunderstorm';

export type BgMotionMode = 'live' | 'mouse' | 'static';

export interface LiveWeatherSnapshot {
  temperatureC: number | null;
  weatherCode: number | null;
  weather: WeatherKind;
  isDay: boolean;
  cloudCover: number; // 0..100
  windSpeedKmh: number;
  locationLabel: string;
  source: 'gps' | 'default' | 'clock';
  updatedAt: number;
}

export const BG_MOTION_STORAGE_KEY = 'gt_bg_motion_mode';
export const BG_MOTION_EVENT = 'gt:bg-motion-change';

export function normalizeBgMotionMode(raw?: string | null): BgMotionMode {
  if (raw === 'mouse' || raw === 'static' || raw === 'live') return raw;
  return 'live';
}

export function classifyTimeOfDay(hour: number, isDayOverride?: boolean): TimeOfDay {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (isDayOverride === false && h >= 6 && h < 19) return 'night';
  if (h >= 5 && h < 7) return 'dawn';
  if (h >= 7 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 19) return 'sunset';
  if (h >= 19 && h < 21) return 'dusk';
  return 'night';
}

export function classifyWmoWeatherCode(code: number | null | undefined): WeatherKind {
  if (code === null || code === undefined || !Number.isFinite(code)) return 'clear';
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partly_cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'thunderstorm';
  return 'partly_cloudy';
}

export function weatherKindToSound(weather: WeatherKind, tod: TimeOfDay): AmbientSoundKind {
  if (weather === 'thunderstorm') return 'thunderstorm';
  if (weather === 'rain') return 'rain';
  if (weather === 'snow') return 'snow';
  if (weather === 'fog' || weather === 'cloudy') return 'wind';
  if (tod === 'night' || tod === 'dusk') return 'night';
  if (tod === 'dawn' || tod === 'morning') return 'forest';
  return 'wind';
}

export function getWeatherLabel(weather: WeatherKind, tod: TimeOfDay, locale: string): string {
  const labels: Record<WeatherKind, { uz: string; ru: string; en: string }> = {
    clear: {
      uz: tod === 'night' || tod === 'dusk' ? 'Ochiq tun' : 'Quyoshli',
      ru: tod === 'night' || tod === 'dusk' ? 'Ясная ночь' : 'Солнечно',
      en: tod === 'night' || tod === 'dusk' ? 'Clear night' : 'Clear sky',
    },
    partly_cloudy: { uz: 'Qisman bulutli', ru: 'Переменная облачность', en: 'Partly cloudy' },
    cloudy: { uz: 'Bulutli', ru: 'Пасмурно', en: 'Cloudy' },
    fog: { uz: 'Tuman', ru: 'Туман', en: 'Foggy' },
    rain: { uz: 'Yomg‘irli', ru: 'Дождь', en: 'Rainy' },
    snow: { uz: 'Qorli', ru: 'Снег', en: 'Snowy' },
    thunderstorm: { uz: 'Chaqmoq', ru: 'Гроза', en: 'Thunderstorm' },
  };
  const entry = labels[weather] || labels.clear;
  if (locale === 'ru') return entry.ru;
  if (locale === 'en') return entry.en;
  return entry.uz;
}

export function getTimeOfDayLabel(tod: TimeOfDay, locale: string): string {
  const labels: Record<TimeOfDay, { uz: string; ru: string; en: string }> = {
    dawn: { uz: 'Tong', ru: 'Рассвет', en: 'Dawn' },
    morning: { uz: 'Ertalab', ru: 'Утро', en: 'Morning' },
    day: { uz: 'Kunduz', ru: 'День', en: 'Day' },
    sunset: { uz: 'Kechqurun', ru: 'Закат', en: 'Sunset' },
    dusk: { uz: 'Shom', ru: 'Сумерки', en: 'Dusk' },
    night: { uz: 'Tun', ru: 'Ночь', en: 'Night' },
  };
  const entry = labels[tod];
  if (locale === 'ru') return entry.ru;
  if (locale === 'en') return entry.en;
  return entry.uz;
}

export function getLiveSkyGradient(weather: WeatherKind, tod: TimeOfDay): string {
  if (weather === 'thunderstorm') {
    if (tod === 'day' || tod === 'morning') {
      return 'linear-gradient(180deg, #111827 0%, #1f2937 45%, #374151 80%, #111827 100%)';
    }
    return 'linear-gradient(180deg, #040711 0%, #0f172a 48%, #1e293b 82%, #070b14 100%)';
  }
  if (weather === 'rain' || weather === 'cloudy' || weather === 'fog') {
    if (tod === 'dawn' || tod === 'sunset') {
      return 'linear-gradient(180deg, #1e293b 0%, #475569 48%, #7c5c63 82%, #1f2937 100%)';
    }
    if (tod === 'day' || tod === 'morning') {
      return 'linear-gradient(180deg, #273e57 0%, #486480 46%, #748da6 78%, #334155 100%)';
    }
    return 'linear-gradient(180deg, #070d18 0%, #131f33 50%, #24334a 85%, #0a1220 100%)';
  }
  if (weather === 'snow') {
    if (tod === 'day' || tod === 'morning') {
      return 'linear-gradient(180deg, #1d3c5e 0%, #497196 46%, #9cb8d1 80%, #3b536b 100%)';
    }
    return 'linear-gradient(180deg, #081326 0%, #162b4d 48%, #355070 84%, #0f172a 100%)';
  }
  switch (tod) {
    case 'dawn':
      return 'linear-gradient(180deg, #132c5c 0%, #4a6fa5 38%, #e29578 72%, #fbd19b 90%, #291d2e 100%)';
    case 'morning':
      return 'linear-gradient(180deg, #0c4a8a 0%, #2579bd 42%, #76b6e0 76%, #cde4f2 100%)';
    case 'day':
      return 'linear-gradient(180deg, #034b8a 0%, #0d72b8 40%, #4ca9de 74%, #9fd4f0 100%)';
    case 'sunset':
      return 'linear-gradient(180deg, #1e2d5a 0%, #5b3a6e 34%, #c75b4a 66%, #f4a261 88%, #2b1925 100%)';
    case 'dusk':
      return 'linear-gradient(180deg, #0a1026 0%, #1e1b4b 42%, #581c5e 76%, #9d4558 94%, #110d20 100%)';
    case 'night':
    default:
      return 'linear-gradient(180deg, #020512 0%, #07122b 48%, #0f2042 82%, #050a18 100%)';
  }
}

export function getCelestialPosition(hour: number, minute = 0): {
  x: number;
  y: number;
  isSun: boolean;
  progress: number;
} {
  const h = (((hour + minute / 60) % 24) + 24) % 24;
  const isSun = h >= 6 && h < 19;
  const progress = isSun ? (h - 6) / 13 : ((h >= 19 ? h - 19 : h + 5) / 11);
  const clamped = Math.max(0, Math.min(1, progress));
  const x = 0.14 + clamped * 0.72;
  const arc = Math.sin(clamped * Math.PI);
  const y = 0.56 - arc * 0.4;
  return { x, y, isSun, progress: clamped };
}

export function formatLocalClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
