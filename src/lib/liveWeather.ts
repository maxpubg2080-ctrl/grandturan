import {
  BG_MOTION_EVENT,
  BG_MOTION_STORAGE_KEY,
  BgMotionMode,
  classifyTimeOfDay,
  classifyWmoWeatherCode,
  LiveWeatherSnapshot,
  normalizeBgMotionMode,
} from '../shared/live-weather';

const WEATHER_CACHE_KEY = 'gt_live_weather_cache_v1';
const WEATHER_UPDATE_EVENT = 'gt:live-weather-update';
const CACHE_TTL_MS = 20 * 60 * 1000;
// Default fallback coordinates (Tashkent) if geolocation is blocked/unavailable
const DEFAULT_LAT = 41.2995;
const DEFAULT_LON = 69.2401;

let memorySnapshot: LiveWeatherSnapshot | null = null;
let inflight: Promise<LiveWeatherSnapshot> | null = null;

export function readBgMotionMode(): BgMotionMode {
  try {
    return normalizeBgMotionMode(localStorage.getItem(BG_MOTION_STORAGE_KEY));
  } catch {
    return 'live';
  }
}

export function writeBgMotionMode(mode: BgMotionMode): void {
  const safe = normalizeBgMotionMode(mode);
  try {
    localStorage.setItem(BG_MOTION_STORAGE_KEY, safe);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BG_MOTION_EVENT, { detail: safe }));
  }
}

export function createClockOnlySnapshot(now = new Date()): LiveWeatherSnapshot {
  const tod = classifyTimeOfDay(now.getHours());
  const isDay = tod === 'morning' || tod === 'day' || tod === 'dawn';
  return {
    temperatureC: null,
    weatherCode: null,
    weather: 'clear',
    isDay,
    cloudCover: 18,
    windSpeedKmh: 8,
    locationLabel: '',
    source: 'clock',
    updatedAt: Date.now(),
  };
}

export function readCachedLiveWeather(): LiveWeatherSnapshot {
  if (memorySnapshot && Date.now() - memorySnapshot.updatedAt < CACHE_TTL_MS) {
    return memorySnapshot;
  }
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LiveWeatherSnapshot;
      if (parsed && typeof parsed.updatedAt === 'number' && parsed.weather) {
        memorySnapshot = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore corrupt cache
  }
  return createClockOnlySnapshot();
}

function getGeoCoords(): Promise<{ lat: number; lon: number; source: 'gps' | 'default' }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({ lat: DEFAULT_LAT, lon: DEFAULT_LON, source: 'default' });
  }
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (!done) {
        done = true;
        resolve({ lat: DEFAULT_LAT, lon: DEFAULT_LON, source: 'default' });
      }
    }, 3500);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, source: 'gps' });
      },
      () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve({ lat: DEFAULT_LAT, lon: DEFAULT_LON, source: 'default' });
      },
      { timeout: 3200, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false }
    );
  });
}

export async function fetchLiveWeather(force = false): Promise<LiveWeatherSnapshot> {
  const cached = readCachedLiveWeather();
  if (!force && cached.source !== 'clock' && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return cached;
  }
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const coords = await getGeoCoords();
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(4)}&longitude=${coords.lon.toFixed(4)}&current=temperature_2m,weather_code,is_day,cloud_cover,wind_speed_10m`;
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(url, { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (!res.ok) throw new Error('WEATHER_FETCH_FAILED');
      const data = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          weather_code?: number;
          is_day?: number;
          cloud_cover?: number;
          wind_speed_10m?: number;
        };
      };
      const cur = data.current || {};
      const code = typeof cur.weather_code === 'number' ? cur.weather_code : 0;
      const snap: LiveWeatherSnapshot = {
        temperatureC: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null,
        weatherCode: code,
        weather: classifyWmoWeatherCode(code),
        isDay: cur.is_day === 1,
        cloudCover: typeof cur.cloud_cover === 'number' ? Math.max(0, Math.min(100, cur.cloud_cover)) : 20,
        windSpeedKmh: typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : 10,
        locationLabel: coords.source === 'gps' ? 'GPS' : 'Toshkent',
        source: coords.source,
        updatedAt: Date.now(),
      };
      memorySnapshot = snap;
      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snap));
      } catch {
        // ignore storage errors
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(WEATHER_UPDATE_EVENT, { detail: snap }));
      }
      return snap;
    } catch {
      const fallback = cached.source !== 'clock' ? cached : createClockOnlySnapshot();
      memorySnapshot = fallback;
      return fallback;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export { WEATHER_UPDATE_EVENT };
