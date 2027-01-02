import React, { useEffect, useRef, useState } from 'react';
import { Bell, ImagePlus, Layers, Moon, Palette, RotateCcw, Sparkles, Sun, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../lib/context';
import { PresetThumbnail } from './PresetThumbnail';
import { Locale } from '../shared/i18n-core';
import { getSceneSoundProfile, getSoundLabel } from '../shared/ambient-audio';
import { ambientAudio, readAmbientEnabled, readAmbientVolume, writeAmbientEnabled, writeAmbientVolume } from '../lib/ambientAudio';
import { classifyTimeOfDay, formatLocalClock, getWeatherLabel, LiveWeatherSnapshot, weatherKindToSound } from '../shared/live-weather';
import { readCachedLiveWeather, WEATHER_UPDATE_EVENT } from '../lib/liveWeather';
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  BackgroundLayerId,
  isComboBackground,
  isCustomBackgroundMedia,
  isValidHex,
  MAX_COMBO_LAYERS,
  parseBackgroundLayers,
  serializeComboLayers,
  ThemeMode,
} from '../shared/theme';

interface NotificationItem {
  id: string;
  type: 'task' | 'chat' | 'debt';
  title: string;
  subtitle: string;
  href: string;
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useApp();
  return (
    <div
      className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] shrink-0"
      role="group"
      aria-label={t('common.language')}
    >
      {(['uz', 'ru', 'en'] as Locale[]).map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => setLocale(lang)}
          className={`px-2 py-1 text-[11px] font-semibold uppercase rounded-[6px] cursor-pointer whitespace-nowrap transition-colors ${
            locale === lang
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          {lang.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function AmbientSoundButton() {
  const { design, resolvedTheme, locale } = useApp();
  const [enabled, setEnabled] = useState<boolean>(() => readAmbientEnabled());
  const [volume, setVolume] = useState<number>(() => readAmbientVolume());
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [weatherSnap, setWeatherSnap] = useState<LiveWeatherSnapshot>(() => readCachedLiveWeather());
  const isLiveWeatherBg = design.background === 'live_weather' || design.background?.includes('live_weather');

  useEffect(() => {
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<LiveWeatherSnapshot>).detail;
      if (detail) setWeatherSnap(detail);
    };
    window.addEventListener(WEATHER_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(WEATHER_UPDATE_EVENT, onUpdate);
  }, []);

  const tod = classifyTimeOfDay(new Date().getHours(), weatherSnap.source === 'clock' ? undefined : weatherSnap.isDay);
  const dynamicKind = isLiveWeatherBg ? weatherKindToSound(weatherSnap.weather, tod) : null;
  const profile = getSceneSoundProfile(design.background, resolvedTheme);
  const activeKind = dynamicKind || profile.kind;
  const label = isLiveWeatherBg
    ? `${formatLocalClock(new Date())}${weatherSnap.temperatureC !== null ? ` · ${weatherSnap.temperatureC > 0 ? '+' : ''}${weatherSnap.temperatureC}°C` : ''} · ${getWeatherLabel(weatherSnap.weather, tod, locale)}`
    : getSoundLabel(profile, locale);

  useEffect(() => {
    ambientAudio.setState(enabled, activeKind, volume);
  }, [enabled, activeKind, volume]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const toggleSound = () => {
    const next = !enabled;
    setEnabled(next);
    writeAmbientEnabled(next);
  };

  const changeVolume = (nextVol: number) => {
    setVolume(nextVol);
    writeAmbientVolume(nextVol);
    if (!enabled && nextVol > 0) {
      setEnabled(true);
      writeAmbientEnabled(true);
    }
  };

  const titleText =
    locale === 'ru'
      ? enabled
        ? `Звук: ${label} (нажмите для отключения)`
        : `Включить звук фона: ${label}`
      : locale === 'en'
        ? enabled
          ? `Sound: ${label} (click to mute)`
          : `Enable ambient sound: ${label}`
        : enabled
          ? `Fon ovozi: ${label} (o'chirish)`
          : `Fon ovozini yoqish: ${label}`;

  return (
    <div className="relative shrink-0" ref={popRef}>
      <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <button
          type="button"
          onClick={toggleSound}
          aria-label={titleText}
          aria-pressed={enabled}
          title={titleText}
          data-testid="ambient-sound-toggle"
          className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
            enabled
              ? 'bg-[var(--accent-weak)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          {enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          <span className="hidden xl:inline max-w-[96px] truncate">
            {enabled ? label : locale === 'ru' ? 'Без звука' : locale === 'en' ? 'Muted' : 'Ovozsiz'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={locale === 'ru' ? 'Громкость фона' : locale === 'en' ? 'Ambient volume' : 'Ovoz balandligi'}
          title={locale === 'ru' ? 'Громкость фона' : locale === 'en' ? 'Ambient volume' : 'Ovoz balandligi'}
          className="px-1.5 py-1.5 border-l border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] text-[10px] cursor-pointer"
        >
          {Math.round(volume * 100)}%
        </button>
      </div>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[230px] z-50 gt-popover p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--text)] truncate">{label}</span>
            <button
              type="button"
              onClick={toggleSound}
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
            >
              {enabled
                ? locale === 'ru' ? 'Выкл' : locale === 'en' ? 'Mute' : "O'chirish"
                : locale === 'ru' ? 'Вкл' : locale === 'en' ? 'Unmute' : 'Yoqish'}
            </button>
          </div>
          <label className="block space-y-1 text-[11px] text-[var(--text-muted)]">
            <div className="flex justify-between font-mono-num">
              <span>{locale === 'ru' ? 'Громкость' : locale === 'en' ? 'Volume' : 'Balandlik'}</span>
              <span>{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => changeVolume(Number(e.target.value) / 100)}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>
          <p className="text-[10px] text-[var(--text-muted)] leading-snug">
            {locale === 'ru'
              ? 'Звук автоматически подбирается под выбранный фон.'
              : locale === 'en'
                ? 'Sound adapts automatically to your active background scene.'
                : 'Ovoz tanlangan orqa fon rasmi va animatsiyasiga mos ravishda o‘zgaradi.'}
          </p>
        </div>
      )}
    </div>
  );
}

export function ThemeModeAndPalette({ compact = false }: { compact?: boolean }) {
  const { t, design, saveDesignInstant, applyDesignPreview, authHeaders, user, showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(design.accent);
  const [comboMode, setComboMode] = useState(() => isComboBackground(design.background));
  const [uploading, setUploading] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeLayers = parseBackgroundLayers(design.background);
  const isCustomBg = isCustomBackgroundMedia(design.background);

  useEffect(() => {
    setHexDraft(design.accent);
  }, [design.accent]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const modes: Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'light', label: t('theme.light'), icon: Sun },
    { id: 'dark', label: t('theme.dark'), icon: Moon },
    { id: 'fazo', label: t('theme.fazo'), icon: Sparkles },
  ];

  const handleUploadBg = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      showToast(t('files.size_limit'));
      return;
    }
    setUploading(true);
    try {
      if (user) {
        const fd = new FormData();
        fd.append('bg', file);
        const res = await fetch('/api/settings/design/background', {
          method: 'POST',
          body: fd,
          credentials: 'include',
          headers: authHeaders(),
        });
        const data = await res.json();
        if (res.ok && data.url) {
          applyDesignPreview({ background: data.url });
          showToast(t('common.saved'));
          return;
        }
      }
      // Also works immediately on Login screen (or fallback) via FileReader preview
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          applyDesignPreview({ background: reader.result });
          showToast(t('common.saved'));
        }
      };
      reader.readAsDataURL(file);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0" ref={popRef}>
      {/* Kun / Tun / Fazo segmented switch */}
      <div
        className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]"
        role="group"
        aria-label={t('common.theme')}
      >
        {modes.map((m) => {
          const Icon = m.icon;
          const active = design.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              title={m.label}
              aria-label={m.label}
              onClick={() => saveDesignInstant({ mode: m.id })}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[6px] cursor-pointer whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon size={13} />
              {!compact && <span className="hidden lg:inline">{m.label}</span>}
            </button>
          );
        })}
      </div>

      {/* Ambient Sound Mute/Unmute Toggle */}
      <AmbientSoundButton />

      {/* Color & Background Upload Popover Trigger */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t('theme.palette_title')}
          title={t('theme.palette_title')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
        >
          <span
            className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15 shrink-0"
            style={{ backgroundColor: design.accent }}
          />
          <Palette size={14} />
        </button>

        {open && (
          <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[300px] max-w-[calc(100vw-24px)] z-50 gt-popover p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--text)]">{t('theme.palette_title')}</div>
              <button
                type="button"
                onClick={() => {
                  setComboMode(false);
                  saveDesignInstant({ mode: 'fazo', accent: '#0146D1', background: 'cosmos', overlayOpacity: 20, blur: 0 });
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                <RotateCcw size={12} /> {t('theme.reset_default')}
              </button>
            </div>

            {/* Mode Buttons inside popover for mobile convenience */}
            <div className="grid grid-cols-3 gap-1.5">
              {modes.map((m) => {
                const Icon = m.icon;
                const active = design.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => saveDesignInstant({ mode: m.id })}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Accent Color Swatches + Custom Color Picker */}
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">{t('theme.pick_color')}</div>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map((p) => {
                  const selected = design.accent.toUpperCase() === p.hex.toUpperCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={t(p.labelKey)}
                      onClick={() => saveDesignInstant({ accent: p.hex })}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                        selected ? 'ring-2 ring-offset-2 ring-[var(--text)] ring-offset-[var(--surface)]' : ''
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="color"
                  value={isValidHex(hexDraft) ? hexDraft : '#0146D1'}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setHexDraft(next);
                    saveDesignInstant({ accent: next });
                  }}
                  aria-label={t('design.custom_hex')}
                  className="w-9 h-8 rounded-[6px] border border-[var(--border)] bg-transparent cursor-pointer shrink-0 p-0.5"
                />
                <input
                  type="text"
                  value={hexDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setHexDraft(v);
                    if (isValidHex(v)) saveDesignInstant({ accent: v.toUpperCase() });
                  }}
                  placeholder="#0146D1"
                  className="gt-input flex-1 px-2.5 py-1.5 text-xs font-mono-num"
                />
              </div>
            </div>

            {/* Background Preset & Custom Photo Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t('design.background')} ({BACKGROUND_PRESETS.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !comboMode;
                    setComboMode(next);
                    if (!next && activeLayers.length > 1) saveDesignInstant({ background: activeLayers[0] });
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-[5px] border cursor-pointer ${
                    comboMode
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Layers size={10} /> {t('design.combo.toggle')}{comboMode ? ` (${activeLayers.length}/${MAX_COMBO_LAYERS})` : ''}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 max-h-[256px] overflow-y-auto pr-0.5">
                {BACKGROUND_PRESETS.map((bg) => {
                  const active =
                    bg.id === 'none'
                      ? !isCustomBg && activeLayers.length === 0
                      : !isCustomBg && activeLayers.includes(bg.id);
                  const onPick = () => {
                    if (bg.id === 'none') {
                      setComboMode(false);
                      saveDesignInstant({ background: 'none' });
                      return;
                    }
                    if (!comboMode) {
                      saveDesignInstant({ background: bg.id as BackgroundLayerId });
                      return;
                    }
                    const exists = activeLayers.includes(bg.id);
                    if (!exists && activeLayers.length >= MAX_COMBO_LAYERS) {
                      showToast(t('design.combo.max3'));
                      return;
                    }
                    const next = exists ? activeLayers.filter((l) => l !== bg.id) : [...activeLayers, bg.id];
                    saveDesignInstant({ background: serializeComboLayers(next) });
                  };
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={onPick}
                      className={`flex flex-col overflow-hidden rounded-[6px] border cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="h-9 w-full block overflow-hidden bg-slate-950">
                        <PresetThumbnail id={bg.id} accent={design.accent} accent2={design.accent2} />
                      </span>
                      <span className="px-1 py-0.5 text-[9.5px] font-medium text-[var(--text)] truncate bg-[var(--surface-subtle)]">
                        {t(bg.labelKey)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadBg(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="flex-1 gt-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <ImagePlus size={14} />
                  <span>{uploading ? t('app.loading') : t('theme.upload_photo')}</span>
                </button>
                {design.background && design.background !== 'none' && (
                  <button
                    type="button"
                    onClick={() => saveDesignInstant({ background: 'none' })}
                    title={t('theme.remove_photo')}
                    aria-label={t('theme.remove_photo')}
                    className="gt-btn-secondary p-1.5 text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1 text-[11px] text-[var(--text-muted)]">
                  <div className="flex justify-between">
                    <span>{t('design.opacity')}</span>
                    <span className="font-mono-num">{design.overlayOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={90}
                    value={design.overlayOpacity}
                    onChange={(e) => applyDesignPreview({ overlayOpacity: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-[var(--text-muted)]">
                  <div className="flex justify-between">
                    <span>{t('design.blur')}</span>
                    <span className="font-mono-num">{design.blur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    value={design.blur}
                    onChange={(e) => applyDesignPreview({ blur: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationsBell({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, apiFetch, authenticated } = useApp();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const load = () => {
      apiFetch<{ count: number; items: NotificationItem[] }>('/api/notifications')
        .then((res) => {
          if (!active) return;
          setCount(res.count || 0);
          setItems(res.items || []);
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authenticated, apiFetch]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!authenticated) return null;

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('notif.title')}
        title={t('notif.title')}
        className="relative p-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
      >
        <Bell size={16} />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--danger)] text-white text-[10px] font-bold font-mono-num flex items-center justify-center shadow">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[320px] max-w-[calc(100vw-24px)] z-50 gt-popover overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text)]">{t('notif.title')}</span>
            <span className="text-[11px] font-mono-num text-[var(--text-muted)]">{count}</span>
          </div>
          <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--border)]">
            {items.length === 0 ? (
              <div className="px-4 py-6 text-xs text-center text-[var(--text-muted)]">{t('notif.empty')}</div>
            ) : (
              items.map((item) => {
                const labelKey =
                  item.type === 'task'
                    ? 'notif.task_overdue'
                    : item.type === 'chat'
                    ? 'notif.chat_waiting'
                    : 'notif.debt_alert';
                const dotColor =
                  item.type === 'task'
                    ? 'text-[var(--danger)]'
                    : item.type === 'chat'
                    ? 'text-[var(--warning)]'
                    : 'text-[var(--accent)]';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNavigate(item.href);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <div className={`text-[10px] font-semibold uppercase tracking-wide ${dotColor}`}>{t(labelKey)}</div>
                    <div className="text-xs font-medium text-[var(--text)] truncate mt-0.5">{item.title}</div>
                    {item.subtitle && <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{item.subtitle}</div>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
