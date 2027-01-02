import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Layers, Palette, RotateCcw, Save, Sparkles, SunMoon, Trash2, Upload, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { Modal, SegmentedTabs } from '../components/UI';
import { PresetThumbnail } from '../components/PresetThumbnail';
import { ImportPage } from './AdminPages';
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  BackgroundGroup,
  BackgroundLayerId,
  COMBO_PRESETS,
  DEFAULT_LOGO_BLUE,
  isComboBackground,
  isCustomBackgroundMedia,
  isCustomBackgroundVideo,
  isValidHex,
  MAX_COMBO_LAYERS,
  parseBackgroundLayers,
  serializeComboLayers,
  ThemeMode,
} from '../shared/theme';
import {
  BgMotionMode,
  classifyTimeOfDay,
  formatLocalClock,
  getTimeOfDayLabel,
  getWeatherLabel,
  LiveWeatherSnapshot,
} from '../shared/live-weather';
import { fetchLiveWeather, readBgMotionMode, readCachedLiveWeather, WEATHER_UPDATE_EVENT, writeBgMotionMode } from '../lib/liveWeather';

export function SettingsPage() {
  const { t, locale, user, apiFetch, showToast, design, applyDesignPreview, saveDesignInstant, refreshAuth } = useApp();
  const isOwner = user?.rol === 'ega';
  const canImport = user?.rol === 'ega' || user?.rol === 'boshliq';
  const [tab, setTab] = useState('design');
  const [firmForm, setFirmForm] = useState({
    bot_token: '',
    ig_account: '',
    wa_raqam: '',
    sms_raqam: '',
    shartlar: '',
    hujjat_checklist: '',
    portal_kun: 30,
    eslatma_yoqilgan: true,
  });
  const [usage, setUsage] = useState<{
    oy: string;
    limit: number;
    usedUsd: number;
    remainingUsd?: number;
    estRequestsLeft?: number;
    warning80Pct?: boolean;
    calls: number;
    pct: number;
    byProvider: Array<{ provayder: string; calls: number; tok_in: number; tok_out: number; usd: number }>;
    configured: { openrouter?: boolean; gemini: boolean; claude: boolean };
    models: { openrouter?: string; openrouterFallback?: string; gemini: string; transcribe: string; claude: string };
  } | null>(null);
  const [cleanupDays, setCleanupDays] = useState(30);
  const [cleanupPreview, setCleanupPreview] = useState<{
    days: number;
    cutoff: string;
    unreadTg: number;
    doneTasks: number;
    sentReminders: number;
    oldAudit: number;
  } | null>(null);
  const [cleanupOpts, setCleanupOpts] = useState({
    resetUnreadTg: true,
    deleteDoneTasks: true,
    deleteSentReminders: true,
    deleteOldAudit: false,
  });
  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<Record<string, { ok: boolean; detail: string; model: string }> | null>(null);
  const [customHex, setCustomHex] = useState(design.accent);
  const [customHex2, setCustomHex2] = useState(design.accent2 || '#7C3AED');
  const [accentCombo, setAccentCombo] = useState(() => Boolean(design.accent2));
  const [comboMode, setComboMode] = useState(() => isComboBackground(design.background));
  const [bgGroup, setBgGroup] = useState<'all' | BackgroundGroup>('all');
  const [uploadingBg, setUploadingBg] = useState(false);
  const [motionMode, setMotionMode] = useState<BgMotionMode>(() => readBgMotionMode());
  const [weatherSnap, setWeatherSnap] = useState<LiveWeatherSnapshot>(() => readCachedLiveWeather());
  const [refreshingWeather, setRefreshingWeather] = useState(false);

  useEffect(() => {
    const onW = (e: Event) => {
      const detail = (e as CustomEvent<LiveWeatherSnapshot>).detail;
      if (detail) setWeatherSnap(detail);
    };
    window.addEventListener(WEATHER_UPDATE_EVENT, onW);
    return () => window.removeEventListener(WEATHER_UPDATE_EVENT, onW);
  }, []);

  const changeMotionMode = (mode: BgMotionMode) => {
    setMotionMode(mode);
    writeBgMotionMode(mode);
  };

  const refreshWeather = async () => {
    setRefreshingWeather(true);
    try {
      const next = await fetchLiveWeather(true);
      setWeatherSnap(next);
    } finally {
      setRefreshingWeather(false);
    }
  };

  useEffect(() => {
    setCustomHex(design.accent);
  }, [design.accent]);

  useEffect(() => {
    if (design.accent2) {
      setCustomHex2(design.accent2);
      setAccentCombo(true);
    }
  }, [design.accent2]);

  useEffect(() => {
    if (isComboBackground(design.background)) setComboMode(true);
  }, [design.background]);

  const activeLayers = parseBackgroundLayers(design.background);
  const isCustomBg = isCustomBackgroundMedia(design.background);
  const isVideoBg = isCustomBackgroundVideo(design.background);
  const formatBgLabel = () => {
    if (isVideoBg) return 'Video';
    if (isCustomBg) return 'Photo';
    if (activeLayers.length === 0) return t('design.bg.none');
    return activeLayers.map((id) => t(`design.bg.${id}`)).join(' + ');
  };

  const handleSelectBg = (id: BackgroundLayerId) => {
    if (id === 'none' || id === 'live_weather') {
      setComboMode(false);
      saveDesignInstant({ background: id });
      if (id === 'live_weather') {
        fetchLiveWeather(false).then(setWeatherSnap).catch(() => undefined);
      }
      return;
    }
    if (!comboMode) {
      saveDesignInstant({ background: id });
      return;
    }
    const exists = activeLayers.includes(id);
    if (!exists && activeLayers.length >= MAX_COMBO_LAYERS) {
      showToast(t('design.combo.max3'));
      return;
    }
    const next = exists ? activeLayers.filter((l) => l !== id) : [...activeLayers, id];
    saveDesignInstant({ background: serializeComboLayers(next) });
  };

  useEffect(() => {
    if (!isOwner) {
      setTab('design');
      return;
    }
    apiFetch<{ firm: Record<string, unknown>; usage: typeof usage }>('/api/settings')
      .then((res) => {
        if (res.firm) {
          setFirmForm({
            bot_token: String(res.firm.bot_token || ''),
            ig_account: String(res.firm.ig_account || ''),
            wa_raqam: String(res.firm.wa_raqam || ''),
            sms_raqam: String(res.firm.sms_raqam || ''),
            shartlar: String(res.firm.shartlar || ''),
            hujjat_checklist: String(res.firm.hujjat_checklist || ''),
            portal_kun: Number(res.firm.portal_kun || 30),
            eslatma_yoqilgan: Boolean(res.firm.eslatma_yoqilgan),
          });
        }
        setUsage(res.usage);
      })
      .catch(() => undefined);
  }, [apiFetch, isOwner]);

  const saveGeneral = async () => {
    try {
      await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(firmForm) });
      showToast(t('common.saved'));
      refreshAuth();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const saveDesign = async () => {
    try {
      await apiFetch('/api/settings/design', {
        method: 'POST',
        body: JSON.stringify({
          mavzu: design.mode,
          rang: design.accent,
          rang2: accentCombo ? design.accent2 || customHex2 : '',
          fon: design.background,
          fon_shaffoflik: design.overlayOpacity,
          fon_blur: design.blur,
          zichlik: design.density,
          radius: design.radius,
        }),
      });
      showToast(t('common.saved'));
      refreshAuth();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const resetDesign = () => {
    const def = {
      mode: 'fazo' as ThemeMode,
      accent: DEFAULT_LOGO_BLUE,
      accent2: '',
      background: 'cosmos',
      overlayOpacity: 20,
      blur: 0,
      density: 'comfortable' as const,
      radius: 14,
    };
    setComboMode(false);
    setAccentCombo(false);
    changeMotionMode('live');
    saveDesignInstant(def);
    setCustomHex(DEFAULT_LOGO_BLUE);
    showToast(t('design.reset'));
  };

  const uploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    if (!isVid && file.size > 4 * 1024 * 1024) {
      showToast('Rasm hajmi 4 MB dan oshmasligi kerak');
      return;
    }
    if (isVid && file.size > 40 * 1024 * 1024) {
      showToast('Video hajmi 40 MB dan oshmasligi kerak');
      return;
    }
    const fd = new FormData();
    fd.append('bg', file);
    setUploadingBg(true);
    try {
      const res = await apiFetch<{ url: string; mediaType?: string }>('/api/settings/design/background', { method: 'POST', body: fd });
      applyDesignPreview({ background: res.url });
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setUploadingBg(false);
    }
  };

  const loadCleanupPreview = async (days = cleanupDays) => {
    try {
      const res = await apiFetch<typeof cleanupPreview>(`/api/admin/cleanup-preview?days=${days}`);
      setCleanupPreview(res);
    } catch {
      showToast(t('errors.server'));
    }
  };

  useEffect(() => {
    if (canImport && tab === 'cleanup') {
      loadCleanupPreview(cleanupDays);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canImport, tab, cleanupDays]);

  const executeCleanup = async () => {
    setCleaning(true);
    try {
      const res = await apiFetch<{ ok: boolean; cleared: { unreadTg: number; doneTasks: number; sentReminders: number; oldAudit: number } }>(
        '/api/admin/cleanup-stale',
        {
          method: 'POST',
          body: JSON.stringify({ days: cleanupDays, ...cleanupOpts }),
        }
      );
      setConfirmCleanupOpen(false);
      const total = res.cleared.unreadTg + res.cleared.doneTasks + res.cleared.sentReminders + res.cleared.oldAudit;
      showToast(`Tozalandi: ${total} ta yozuv`);
      loadCleanupPreview(cleanupDays);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setCleaning(false);
    }
  };

  const testAi = async () => {
    try {
      const res = await apiFetch<{ results: typeof aiTestResult; usage: typeof usage }>('/api/ai/test', { method: 'POST' });
      setAiTestResult(res.results);
      setUsage(res.usage);
    } catch {
      showToast(t('settings.ai_unavailable'));
    }
  };

  return (
    <div className="space-y-5">
      {canImport && (
        <div className="gt-card p-1.5 inline-flex max-w-full overflow-x-auto">
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={
              isOwner
                ? [
                    { value: 'design', label: t('settings.tab_design') },
                    { value: 'import', label: t('nav.import') },
                    { value: 'bot', label: t('settings.tab_bot') },
                    { value: 'docs', label: t('settings.tab_docs') },
                    { value: 'ai', label: t('settings.tab_ai') },
                    { value: 'cleanup', label: 'Tozalash' },
                    { value: 'portal', label: t('settings.tab_portal') },
                  ]
                : [
                    { value: 'design', label: t('settings.tab_design') },
                    { value: 'import', label: t('nav.import') },
                    { value: 'cleanup', label: 'Tozalash' },
                  ]
            }
          />
        </div>
      )}

      {canImport && tab === 'import' && <ImportPage />}

      {tab === 'design' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 gt-card divide-y divide-[var(--border)] overflow-hidden">
            {/* Section 1: Theme Mode */}
            <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <SunMoon size={17} />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--text)]">{t('design.mode')}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {t('theme.light')} · {t('theme.dark')} · {t('theme.fazo')}
                  </div>
                </div>
              </div>
              <SegmentedTabs
                value={design.mode}
                onChange={(v) => saveDesignInstant({ mode: v as ThemeMode })}
                options={[
                  { value: 'light', label: t('theme.light') },
                  { value: 'dark', label: t('theme.dark') },
                  { value: 'fazo', label: t('theme.fazo') },
                ]}
              />
            </div>

            {/* Section 2: Accent Color (1 or 2-color combo gradient) */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Palette size={17} />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">{t('design.accent')}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono-num">
                      {accentCombo && design.accent2
                        ? `${design.accent} → ${design.accent2}`
                        : `Grand Turan: ${DEFAULT_LOGO_BLUE}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !accentCombo;
                    setAccentCombo(next);
                    if (next) {
                      const pick = design.accent2 && design.accent2 !== design.accent ? design.accent2 : customHex2;
                      saveDesignInstant({ accent2: pick });
                    } else {
                      saveDesignInstant({ accent2: '' });
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] border cursor-pointer transition-colors ${
                    accentCombo
                      ? 'border-[var(--accent)] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                  }`}
                  style={accentCombo ? { background: 'var(--accent-grad)' } : undefined}
                >
                  <Layers size={13} />
                  <span>2-rang combo {accentCombo ? '(2/2)' : '(1/2)'}</span>
                </button>
              </div>
              <div className="space-y-3 pl-0 sm:pl-12">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {ACCENT_PRESETS.map((p) => {
                      const active = design.accent.toUpperCase() === p.hex.toUpperCase();
                      return (
                        <button
                          key={p.id}
                          type="button"
                          title={t(p.labelKey)}
                          aria-label={t(p.labelKey)}
                          onClick={() => {
                            saveDesignInstant({ accent: p.hex });
                            setCustomHex(p.hex);
                          }}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-all ${
                            active ? 'border-[var(--text)] scale-110 ring-2 ring-[var(--accent-weak)]' : 'border-white/10 hover:scale-105'
                          }`}
                          style={{ backgroundColor: p.hex }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={t('design.custom_hex')}
                      value={isValidHex(design.accent) ? design.accent : DEFAULT_LOGO_BLUE}
                      onChange={(e) => {
                        const next = e.target.value.toUpperCase();
                        saveDesignInstant({ accent: next });
                        setCustomHex(next);
                      }}
                      className="w-9 h-9 rounded-lg border border-[var(--border)] bg-transparent cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={customHex}
                      aria-label={t('design.custom_hex')}
                      onChange={(e) => {
                        setCustomHex(e.target.value);
                        if (isValidHex(e.target.value)) saveDesignInstant({ accent: e.target.value.toUpperCase() });
                      }}
                      placeholder={DEFAULT_LOGO_BLUE}
                      className="gt-input px-3 py-2 text-xs font-mono-num w-28"
                    />
                  </div>
                </div>

                {accentCombo && (
                  <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">2-rang (Gradient juftligi)</span>
                      <span
                        className="h-3.5 w-24 rounded-full border border-white/20"
                        style={{ background: `linear-gradient(135deg, ${design.accent}, ${design.accent2 || customHex2})` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {ACCENT_PRESETS.map((p) => {
                          const active = (design.accent2 || '').toUpperCase() === p.hex.toUpperCase();
                          return (
                            <button
                              key={`c2-${p.id}`}
                              type="button"
                              title={t(p.labelKey)}
                              aria-label={`${t(p.labelKey)} 2`}
                              onClick={() => {
                                saveDesignInstant({ accent2: p.hex });
                                setCustomHex2(p.hex);
                              }}
                              className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-all ${
                                active ? 'border-[var(--text)] scale-110 ring-2 ring-[var(--accent-weak)]' : 'border-white/10 hover:scale-105'
                              }`}
                              style={{ backgroundColor: p.hex }}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Secondary accent hex"
                          value={isValidHex(design.accent2) ? design.accent2 : customHex2}
                          onChange={(e) => {
                            const next = e.target.value.toUpperCase();
                            saveDesignInstant({ accent2: next });
                            setCustomHex2(next);
                          }}
                          className="w-8 h-8 rounded-lg border border-[var(--border)] bg-transparent cursor-pointer p-0.5"
                        />
                        <input
                          type="text"
                          value={customHex2}
                          aria-label="Secondary accent hex"
                          onChange={(e) => {
                            setCustomHex2(e.target.value);
                            if (isValidHex(e.target.value)) saveDesignInstant({ accent2: e.target.value.toUpperCase() });
                          }}
                          placeholder="#7C3AED"
                          className="gt-input px-3 py-1.5 text-xs font-mono-num w-28"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 3: 50 Ultra-Realistic Animated Backgrounds + Combo Mixer */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Sparkles size={17} />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">{t('design.background')}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      {BACKGROUND_PRESETS.length} ta · {comboMode ? `${t('design.combo.hint')} (${activeLayers.length}/${MAX_COMBO_LAYERS})` : formatBgLabel()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !comboMode;
                      setComboMode(next);
                      if (!next && activeLayers.length > 1) {
                        saveDesignInstant({ background: activeLayers[0] });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] border cursor-pointer transition-colors ${
                      comboMode
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Layers size={13} />
                    <span>{t('design.combo.toggle')}{comboMode ? ` (${activeLayers.length}/${MAX_COMBO_LAYERS})` : ''}</span>
                  </button>
                  <label className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap">
                    <Upload size={13} /> {uploadingBg ? 'Yuklanmoqda...' : 'Rasm / Video yuklash'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.m4v,image/*,video/*"
                      className="hidden"
                      disabled={uploadingBg}
                      onChange={uploadBg}
                    />
                  </label>
                </div>
              </div>

              <div className="pl-0 sm:pl-12 space-y-3.5">
                {/* Active Combo chips & 1-click Combo Presets */}
                {comboMode && (
                  <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text)]">
                        {t('design.combo.selected')}: {activeLayers.length} / {MAX_COMBO_LAYERS}
                      </span>
                      {activeLayers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => saveDesignInstant({ background: 'none' })}
                          className="text-[11px] font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          {t('design.combo.clear')}
                        </button>
                      )}
                    </div>
                    {activeLayers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeLayers.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleSelectBg(id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--danger)] cursor-pointer"
                          >
                            <span>{t(`design.bg.${id}`)}</span>
                            <X size={11} className="text-[var(--text-muted)]" />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {COMBO_PRESETS.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => saveDesignInstant({ background: serializeComboLayers(cp.layers) })}
                          className="px-2.5 py-1 rounded-[6px] text-[10px] font-semibold border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          + {t(cp.labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Category filter tabs for 50 presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'core', 'season', 'weather', 'nature', 'scenic'] as const).map((g) => {
                    const count = g === 'all' ? BACKGROUND_PRESETS.length : BACKGROUND_PRESETS.filter((p) => p.group === g).length;
                    const active = bgGroup === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setBgGroup(g)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                        }`}
                      >
                        {t(`design.group.${g}`)} <span className="opacity-70 font-mono-num">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Crisp 50-preset realistic miniature gallery (5-col on desktop) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {BACKGROUND_PRESETS.filter((bp) => bgGroup === 'all' || bp.group === bgGroup).map((bp) => {
                    const selected =
                      bp.id === 'none'
                        ? !isCustomBg && activeLayers.length === 0
                        : !isCustomBg && activeLayers.includes(bp.id);
                    const comboOrder = comboMode && selected && bp.id !== 'none' ? activeLayers.indexOf(bp.id) + 1 : 0;
                    const maxedOut = comboMode && !selected && bp.id !== 'none' && activeLayers.length >= MAX_COMBO_LAYERS;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => handleSelectBg(bp.id)}
                        className={`group relative flex flex-col overflow-hidden rounded-[9px] border text-left cursor-pointer transition-all hover:scale-[1.02] ${
                          selected
                            ? 'border-[var(--accent)] ring-2 ring-[var(--accent-weak)] shadow-md'
                            : maxedOut
                              ? 'border-[var(--border)] opacity-55 hover:opacity-80'
                              : 'border-[var(--border)] hover:border-[var(--accent)]/60'
                        }`}
                      >
                        <div className="h-14 w-full relative overflow-hidden bg-slate-950">
                          <PresetThumbnail id={bp.id} accent={design.accent} accent2={design.accent2} />
                          {selected && (
                            <span className="absolute top-1.5 right-1.5 min-w-4 h-4 px-1 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold flex items-center justify-center shadow">
                              {comboOrder > 0 ? comboOrder : <Check size={10} strokeWidth={3} />}
                            </span>
                          )}
                        </div>
                        <div className="px-1.5 py-1.5 bg-[var(--surface-subtle)] text-[10.5px] font-medium text-[var(--text)] truncate text-center">
                          {t(bp.labelKey)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Weather status bar when 'live_weather' background is active */}
                {design.background === 'live_weather' && (() => {
                  const now = new Date();
                  const tod = classifyTimeOfDay(now.getHours(), weatherSnap.source === 'clock' ? undefined : weatherSnap.isDay);
                  return (
                    <div
                      data-testid="live-weather-status"
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[var(--text)]">
                        <span className="font-mono-num font-bold">{formatLocalClock(now)}</span>
                        <span className="opacity-60">·</span>
                        <span>{getTimeOfDayLabel(tod, locale)}</span>
                        <span className="opacity-60">·</span>
                        <span className="font-semibold">{getWeatherLabel(weatherSnap.weather, tod, locale)}</span>
                        {weatherSnap.temperatureC !== null && (
                          <>
                            <span className="opacity-60">·</span>
                            <span className="font-mono-num font-semibold">
                              {weatherSnap.temperatureC > 0 ? '+' : ''}{weatherSnap.temperatureC}°C
                            </span>
                          </>
                        )}
                        {weatherSnap.locationLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-medium text-[var(--text-secondary)]">
                            {weatherSnap.locationLabel}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={refreshWeather}
                        disabled={refreshingWeather}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-60"
                      >
                        {refreshingWeather ? 'Yangilanmoqda...' : 'Yangilash'}
                      </button>
                    </div>
                  );
                })()}

                {/* Background Motion Mode Selector (Live / Mouse-Reactive / Static) */}
                <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[var(--text)]">{t('design.motion.title')}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{t('design.motion.hint')}</div>
                    </div>
                    <button
                      type="button"
                      onClick={resetDesign}
                      data-testid="design-reset-inline"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-colors"
                    >
                      <RotateCcw size={12} />
                      <span>{t('design.reset')}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t('design.motion.title')}>
                    {(['live', 'mouse', 'static'] as BgMotionMode[]).map((mode) => {
                      const active = motionMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          data-testid={`bg-motion-${mode}`}
                          onClick={() => changeMotionMode(mode)}
                          aria-pressed={active}
                          className={`px-2.5 py-2 rounded-[var(--radius-sm)] border text-xs font-semibold cursor-pointer transition-all ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                          }`}
                        >
                          {t(`design.motion.${mode}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="flex justify-between text-xs text-[var(--text-muted)] mb-1.5">
                      <span>{t('design.opacity')}</span>
                      <span className="font-mono-num text-[var(--text)]">{design.overlayOpacity}%</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      value={design.overlayOpacity}
                      onChange={(e) => applyDesignPreview({ overlayOpacity: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="flex justify-between text-xs text-[var(--text-muted)] mb-1.5">
                      <span>{t('design.blur')}</span>
                      <span className="font-mono-num text-[var(--text)]">{design.blur}px</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      value={design.blur}
                      onChange={(e) => applyDesignPreview({ blur: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4: Layout Density & Corner Radius */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Layers size={17} />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--text)]">{t('design.density')} & {t('design.radius')}</div>
                </div>
              </div>
              <div className="pl-0 sm:pl-12 flex flex-wrap gap-6">
                <div>
                  <div className="text-xs text-[var(--text-muted)] mb-2">{t('design.density')}</div>
                  <SegmentedTabs
                    value={design.density}
                    onChange={(v) => saveDesignInstant({ density: v as 'comfortable' | 'compact' })}
                    options={[
                      { value: 'comfortable', label: t('design.comfortable') },
                      { value: 'compact', label: t('design.compact') },
                    ]}
                  />
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)] mb-2">{t('design.radius')}</div>
                  <SegmentedTabs
                    value={String(design.radius)}
                    onChange={(v) => saveDesignInstant({ radius: Number(v) })}
                    options={[
                      { value: '14', label: t('design.radius_rounded') },
                      { value: '6', label: t('design.radius_sharp') },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Action Footer */}
            <div className="px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
              <button type="button" onClick={resetDesign} className="gt-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
                <RotateCcw size={13} /> {t('design.reset')}
              </button>
              <button type="button" onClick={saveDesign} className="gt-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs cursor-pointer">
                <Save size={13} /> {t('common.save')}
              </button>
            </div>
          </div>

          {/* Right Live Preview Card */}
          <div className="lg:col-span-4 gt-card p-5 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t('design.preview')}</div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-num font-semibold text-[var(--accent)]">
                <span className="w-3.5 h-2.5 rounded-full" style={{ background: 'var(--accent-grad)' }} />
                {accentCombo && design.accent2 ? `${design.accent} + ${design.accent2}` : design.accent}
              </span>
            </div>
            <div className="gt-hero-card p-5 space-y-1.5 relative overflow-hidden">
              {isVideoBg && (
                <video
                  key={design.background}
                  src={design.background}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 h-full w-full object-cover opacity-45"
                />
              )}
              <div className="relative z-10">
                <div className="text-[11px] uppercase tracking-wider text-white/80 font-semibold">{t('app.name')}</div>
                <div className="font-mono-num text-2xl font-bold text-white">{design.accent}</div>
                <div className="text-xs text-white/75 truncate">{t(`theme.${design.mode}`)} · {formatBgLabel()}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)]">
                <div className="text-[10px] uppercase text-[var(--text-muted)]">{t('design.mode')}</div>
                <div className="text-xs font-semibold text-[var(--text)] mt-0.5 capitalize">{t(`theme.${design.mode}`)}</div>
              </div>
              <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)]">
                <div className="text-[10px] uppercase text-[var(--text-muted)]">{t('design.background')}</div>
                <div className="text-xs font-semibold text-[var(--text)] mt-0.5 truncate">
                  {formatBgLabel()}
                </div>
              </div>
            </div>
            <button type="button" className="gt-btn-primary w-full py-2.5 text-xs font-semibold cursor-pointer">
              {t('design.preview_cta')}
            </button>
          </div>
        </div>
      )}

      {isOwner && tab === 'bot' && (
        <div className="gt-card p-6 max-w-2xl space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.bot_token')}</label>
            <input type="password" className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={firmForm.bot_token} onChange={(e) => setFirmForm({ ...firmForm, bot_token: e.target.value })} placeholder={t('settings.bot_token')} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.ig_account')}</label>
              <input className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={firmForm.ig_account} onChange={(e) => setFirmForm({ ...firmForm, ig_account: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.wa_number')}</label>
              <input className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={firmForm.wa_raqam} onChange={(e) => setFirmForm({ ...firmForm, wa_raqam: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.sms_number')}</label>
            <input className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={firmForm.sms_raqam} onChange={(e) => setFirmForm({ ...firmForm, sms_raqam: e.target.value })} />
          </div>
          <p className="text-xs text-[var(--text-muted)]">{t('settings.meta_note')}</p>
          <button type="button" onClick={saveGeneral} className="gt-btn-primary px-5 py-2 text-xs cursor-pointer">{t('common.save')}</button>
        </div>
      )}

      {isOwner && tab === 'docs' && (
        <div className="gt-card p-6 max-w-2xl space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.pdf_terms')}</label>
            <textarea rows={4} className="gt-input w-full px-3 py-2 text-sm" value={firmForm.shartlar} onChange={(e) => setFirmForm({ ...firmForm, shartlar: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.checklist')}</label>
            <input className="gt-input w-full px-3 py-2 text-sm" value={firmForm.hujjat_checklist} onChange={(e) => setFirmForm({ ...firmForm, hujjat_checklist: e.target.value })} />
          </div>
          <div className="text-xs text-[var(--text-muted)] font-mono-num">
            {t('settings.placeholders_title')}: {'{{MIJOZ}} {{TELEFON}} {{TURI}} {{YONALISH}} {{SANA}} {{ODAM}} {{NARX}} {{TOLANGAN}} {{QARZ}}'}
          </div>
          <button type="button" onClick={saveGeneral} className="gt-btn-primary px-5 py-2 text-xs cursor-pointer">{t('common.save')}</button>
        </div>
      )}

      {isOwner && tab === 'ai' && usage && (
        <div className="gt-card p-6 max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('settings.ai_usage')} ({usage.oy})</div>
              <div className="font-mono-num text-2xl font-bold mt-1" data-testid="ai-budget-display">
                ${usage.usedUsd.toFixed(4)} / ${Math.max(10, usage.limit)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1 font-mono-num">
                Qoldiq: ${(usage.remainingUsd ?? Math.max(0, usage.limit - usage.usedUsd)).toFixed(4)} · ~{(usage.estRequestsLeft ?? Math.floor((usage.limit - usage.usedUsd) / 0.00035)).toLocaleString()} ta so‘rov
              </div>
            </div>
            <button type="button" onClick={testAi} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('settings.ai_test')}</button>
          </div>
          {usage.warning80Pct && (
            <div className="flex items-center gap-2 p-3 rounded-[var(--radius-sm)] border border-[var(--warning)]/60 bg-[var(--warning-weak)] text-xs text-[var(--warning)]">
              <AlertTriangle size={15} className="shrink-0" />
              <span>Oylik AI byudjetining 80%+ sarflandi. Limitga yetganda xarajat avtomatik to‘xtatiladi.</span>
            </div>
          )}
          <div className="h-2.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full transition-all"
              style={{ width: `${Math.max(2, usage.pct)}%`, backgroundColor: usage.pct >= 80 ? 'var(--warning)' : 'var(--accent)' }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)]">
              <div className="font-semibold">Tejamkor ({usage.models.openrouter || 'gemini-2.5-flash-lite'})</div>
              <div className="text-[var(--text-muted)] mt-1">
                {usage.configured.openrouter ? t('common.active') : t('common.inactive')} · $10/oyga qulay
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)]">
              <div className="font-semibold">Gemini ({usage.models.gemini})</div>
              <div className="text-[var(--text-muted)] mt-1">{usage.configured.gemini ? t('common.active') : t('common.inactive')}</div>
            </div>
            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)]">
              <div className="font-semibold">Claude ({usage.models.claude})</div>
              <div className="text-[var(--text-muted)] mt-1">{usage.configured.claude ? t('common.active') : t('common.inactive')}</div>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            $10 oylik qat’iy himoya limiti va 14 kunlik kesh faol. Standart so‘rovlar arzon va tezkor Flash / Flash-Lite modeli orqali ishlaydi, shuning uchun $10 bir oyga bemalol yetadi.
          </p>
          {aiTestResult && (
            <div className="space-y-2 text-xs font-mono-num">
              {Object.entries(aiTestResult).map(([k, v]) => (
                <div key={k} className="p-2.5 rounded border border-[var(--border)] flex justify-between">
                  <span className="font-semibold">{k} ({v.model})</span>
                  <span className={v.ok ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}>{v.ok ? 'OK' : v.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {canImport && tab === 'cleanup' && (
        <div className="gt-card p-6 max-w-2xl space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                <Trash2 size={16} className="text-[var(--warning)]" />
                Eski ma’lumotlarni xavfsiz tozalash
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Faol savdolar, mijozlar va rasxodlarga umuman tegilmaydi. Faqat eskirgan yoki soxta qolgan yozuvlar tozalanadi.
              </p>
            </div>
            <select
              value={cleanupDays}
              onChange={(e) => setCleanupDays(Number(e.target.value))}
              aria-label="Davr"
              className="gt-input px-3 py-1.5 text-xs font-mono-num"
            >
              <option value={7}>7 kundan eski</option>
              <option value={30}>30 kundan eski</option>
              <option value={60}>60 kundan eski</option>
              <option value={90}>90 kundan eski</option>
            </select>
          </div>

          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[var(--radius-sm)]">
            <label className="px-4 py-3 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={cleanupOpts.resetUnreadTg}
                  onChange={(e) => setCleanupOpts({ ...cleanupOpts, resetUnreadTg: e.target.checked })}
                />
                <span>Telegram chatlardagi eskirgan «o‘qilmagan» belgilarini 0 qilish</span>
              </span>
              <strong className="font-mono-num text-[var(--accent)]">{cleanupPreview?.unreadTg ?? 0} ta</strong>
            </label>
            <label className="px-4 py-3 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={cleanupOpts.deleteDoneTasks}
                  onChange={(e) => setCleanupOpts({ ...cleanupOpts, deleteDoneTasks: e.target.checked })}
                />
                <span>Bajarilgan eski vazifalar ({cleanupDays}+ kun)</span>
              </span>
              <strong className="font-mono-num text-[var(--accent)]">{cleanupPreview?.doneTasks ?? 0} ta</strong>
            </label>
            <label className="px-4 py-3 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={cleanupOpts.deleteSentReminders}
                  onChange={(e) => setCleanupOpts({ ...cleanupOpts, deleteSentReminders: e.target.checked })}
                />
                <span>Yuborib bo‘lingan eski eslatmalar ({cleanupDays}+ kun)</span>
              </span>
              <strong className="font-mono-num text-[var(--accent)]">{cleanupPreview?.sentReminders ?? 0} ta</strong>
            </label>
            {isOwner && (
              <label className="px-4 py-3 flex items-center justify-between gap-3 text-xs cursor-pointer">
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={cleanupOpts.deleteOldAudit}
                    onChange={(e) => setCleanupOpts({ ...cleanupOpts, deleteOldAudit: e.target.checked })}
                  />
                  <span>Eski audit loglar ({cleanupDays}+ kun)</span>
                </span>
                <strong className="font-mono-num text-[var(--accent)]">{cleanupPreview?.oldAudit ?? 0} ta</strong>
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => loadCleanupPreview(cleanupDays)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
              Yangilash
            </button>
            <button
              type="button"
              onClick={() => setConfirmCleanupOpen(true)}
              data-testid="open-cleanup-confirm"
              className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer"
            >
              Tanlanganlarni tozalash
            </button>
          </div>

          <Modal open={confirmCleanupOpen} title="Tozalashni tasdiqlash" onClose={() => setConfirmCleanupOpen(false)}>
            <div className="space-y-4 text-xs">
              <p className="text-[var(--text-secondary)]">
                Tanlangan eski yozuvlar tozalanadi. Faol savdolar, mijozlar, rasxodlar va chat xabarlari saqlanib qoladi.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmCleanupOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={cleaning}
                  onClick={executeCleanup}
                  className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer disabled:opacity-60"
                >
                  {cleaning ? 'Tozalanmoqda...' : 'Ha, tozalash'}
                </button>
              </div>
            </div>
          </Modal>
        </div>
      )}

      {isOwner && tab === 'portal' && (
        <div className="gt-card p-6 max-w-md space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('settings.portal_days')}</label>
            <input type="number" min={1} max={365} className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={firmForm.portal_kun} onChange={(e) => setFirmForm({ ...firmForm, portal_kun: Number(e.target.value) })} />
          </div>
          <button type="button" onClick={saveGeneral} className="gt-btn-primary px-5 py-2 text-xs cursor-pointer">{t('common.save')}</button>
        </div>
      )}
    </div>
  );
}
