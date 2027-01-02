import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Dict, Locale, normalizeLocale, resolveLocale, translateFromDicts } from '../shared/i18n-core';
import {
  computePresetLayerOpacity,
  deriveAccentVars,
  deriveAtmosphereVars,
  isCustomBackgroundMedia,
  isCustomBackgroundVideo,
  parseBackgroundLayers,
  resolveThemeMode,
  sanitizeBackgroundValue,
  ThemeMode,
} from '../shared/theme';
import { Role } from '../shared/scope';
import { StarfieldLayer } from '../components/StarfieldLayer';
import { AuroraLayer } from '../components/AuroraLayer';
import { FlightRoutesLayer } from '../components/FlightRoutesLayer';
import { AmbientCanvasLayer, CANVAS_LAYER_IDS } from '../components/AmbientCanvasLayer';
import { AmbientCssLayer } from '../components/AmbientCssLayer';
import { RealScenePhotoLayer } from '../components/RealScenePhotoLayer';
import { LiveWeatherBackground } from '../components/LiveWeatherBackground';
import { getRealScenePhoto } from '../components/canvas/realPhotos';

export interface UserProfile {
  id: number;
  firma_id: number | null;
  ism: string;
  login: string;
  rol: Role;
  token: string;
  tg_chat: string;
  telegram_raqam?: string;
  telefon: string;
  faol: number;
  til: Locale;
  mavzu: string;
  rang: string;
  rang2?: string;
  fon: string;
  oylik_maqsad: number;
  bonus_foiz: number;
  avatar_url?: string;
}

export interface FirmProfile {
  id: number;
  nom: string;
  telefon: string;
  holat: string;
  taklif_kod: string;
  bot_token?: string;
  bot_token_masked?: string;
  sms_raqam: string;
  ig_account: string;
  wa_raqam: string;
  shartlar: string;
  ai_limit: number;
  mavzu: ThemeMode;
  rang: string;
  rang2?: string;
  fon: string;
  fon_shaffoflik: number;
  fon_blur: number;
  zichlik: 'comfortable' | 'compact';
  radius: number;
  til: Locale;
  portal_kun: number;
  eslatma_yoqilgan: number;
  tarif_id: number;
  obuna_holati: string;
  obuna_tugashi: string;
  hujjat_checklist: string;
}

export interface DesignConfig {
  mode: ThemeMode;
  accent: string;
  accent2: string;
  background: string;
  overlayOpacity: number;
  blur: number;
  density: 'comfortable' | 'compact';
  radius: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppContextValue {
  ready: boolean;
  authenticated: boolean;
  pending2fa: boolean;
  user: UserProfile | null;
  firm: FirmProfile | null;
  readOnly: boolean;
  locale: Locale;
  t: (key: string, vars?: Record<string, string | number | null | undefined>) => string;
  setLocale: (lang: Locale) => Promise<void>;
  design: DesignConfig;
  resolvedTheme: 'light' | 'dark' | 'fazo';
  applyDesignPreview: (next: Partial<DesignConfig>) => void;
  saveDesignInstant: (next: Partial<DesignConfig>) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  refreshAuth: (overrideToken?: string) => Promise<void>;
  hydrateAuth: (payload: { authenticated?: boolean; pending2fa?: boolean; sessionToken?: string; user?: UserProfile; firm?: FirmProfile | null; readOnly?: boolean }) => void;
  authHeaders: () => Record<string, string>;
  sessionToken: string | null;
  logout: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;
  isOffline: boolean;
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  apiFetch: <T = unknown>(url: string, opts?: RequestInit) => Promise<T>;
}

const DEFAULT_DESIGN: DesignConfig = {
  mode: 'fazo',
  accent: '#0146D1',
  accent2: '',
  background: 'cosmos',
  overlayOpacity: 20,
  blur: 0,
  density: 'comfortable',
  radius: 14,
};

const EMPTY_DICTS: Record<Locale, Dict> = { uz: {}, ru: {}, en: {} };
const SESSION_TOKEN_KEY = 'gt_sid_token';

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function readStoredToken(): string | null {
  return safeGetStorage(SESSION_TOKEN_KEY);
}

function writeStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(SESSION_TOKEN_KEY, token);
    else localStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [dicts, setDicts] = useState<Record<Locale, Dict>>(EMPTY_DICTS);
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = safeGetStorage('gt_locale');
    if (saved) return normalizeLocale(saved);
    return 'uz';
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [firm, setFirm] = useState<FirmProfile | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [pending2fa, setPending2fa] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(() => readStoredToken());
  const [design, setDesign] = useState<DesignConfig>(() => ({
    ...DEFAULT_DESIGN,
    mode: (safeGetStorage('gt_theme_mode') as ThemeMode) || 'fazo',
    accent: safeGetStorage('gt_accent') || '#0146D1',
    accent2: safeGetStorage('gt_accent2') || '',
    background: sanitizeBackgroundValue(safeGetStorage('gt_background'), 'cosmos'),
    overlayOpacity: Number(safeGetStorage('gt_overlay_opacity') ?? 20),
    blur: Number(safeGetStorage('gt_bg_blur') ?? 0),
  }));
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => safeGetStorage('gt_sidebar') === 'icons');

  const resolvedTheme = resolveThemeMode(design.mode, systemDark);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Listen to system theme preference & online/offline & PWA install prompt
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onMq);

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);

    if ('serviceWorker' in navigator) {
      const host = window.location.hostname;
      const isDevPreview =
        !import.meta.env.PROD ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.startsWith('ais-dev-');
      if (isDevPreview) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined);
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('grandturan-')).map((k) => caches.delete(k))))
            .catch(() => undefined);
        }
      } else {
        navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      }
    }

    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  // Apply CSS custom properties whenever design or systemDark changes
  useEffect(() => {
    const root = document.documentElement;
    const isDarkLike = resolvedTheme === 'dark' || resolvedTheme === 'fazo';
    root.setAttribute('data-theme', resolvedTheme);
    root.classList.toggle('dark', isDarkLike);
    root.classList.toggle('fazo', resolvedTheme === 'fazo');

    const accentVars = deriveAccentVars(design.accent, isDarkLike, design.accent2);
    const atmo = deriveAtmosphereVars(design.accent, resolvedTheme, design.accent2);

    root.style.setProperty('--accent', accentVars.accent);
    root.style.setProperty('--accent-2', accentVars.accent2 || accentVars.accent);
    root.style.setProperty('--accent-grad', accentVars.accentGrad);
    root.style.setProperty('--accent-grad-strong', accentVars.accentGradStrong);
    root.style.setProperty('--accent-strong', accentVars.accentStrong);
    root.style.setProperty('--accent-weak', accentVars.accentWeak);
    root.style.setProperty('--accent-2-weak', accentVars.accent2Weak);
    root.style.setProperty('--accent-border', accentVars.accentBorder);
    root.style.setProperty('--accent-contrast', accentVars.accentContrast);

    // Full harmonious workspace atmosphere tinted by the chosen accent color(s)
    root.style.setProperty('--bg', atmo.bg);
    root.style.setProperty('--surface', atmo.surface);
    root.style.setProperty('--surface-subtle', atmo.surfaceSubtle);
    root.style.setProperty('--sidebar-bg', atmo.sidebarBg);
    root.style.setProperty('--border', atmo.border);
    root.style.setProperty('--border-strong', atmo.borderStrong);
    root.style.setProperty('--popover-bg', atmo.popoverBg);
    root.style.setProperty('--bg-aurora', atmo.bgAurora);

    root.style.setProperty('--row-h', design.density === 'compact' ? '36px' : '44px');
    root.style.setProperty('--radius', `${design.radius === 6 ? 6 : 14}px`);
    root.style.setProperty('--radius-sm', `${design.radius === 6 ? 4 : 8}px`);
    root.style.setProperty('--overlay-opacity', String(design.overlayOpacity / 100));
    root.style.setProperty('--bg-blur', `${design.blur}px`);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', accentVars.accent);

    safeSetStorage('gt_theme_mode', design.mode);
    safeSetStorage('gt_accent', accentVars.accent);
    safeSetStorage('gt_accent2', accentVars.accent2);
    safeSetStorage('gt_background', design.background || 'none');
    safeSetStorage('gt_overlay_opacity', String(design.overlayOpacity));
    safeSetStorage('gt_bg_blur', String(design.blur));
  }, [design, resolvedTheme]);

  const applyDesignPreview = useCallback((next: Partial<DesignConfig>) => {
    setDesign((prev) => ({ ...prev, ...next }));
  }, []);

  const applyAuthPayload = useCallback(
    (data: { authenticated?: boolean; pending2fa?: boolean; sessionToken?: string; user?: UserProfile; firm?: FirmProfile | null; readOnly?: boolean }) => {
      if (data.sessionToken) {
        writeStoredToken(data.sessionToken);
        setSessionToken(data.sessionToken);
      }
      setPending2fa(Boolean(data.pending2fa));
      if (data.authenticated && data.user) {
        const u: UserProfile = data.user;
        const f: FirmProfile | null = data.firm || null;
        setUser(u);
        setFirm(f);
        setReadOnly(Boolean(data.readOnly));

        const nextLocale = normalizeLocale(u.til || f?.til || safeGetStorage('gt_locale') || 'uz');
        setLocaleState(nextLocale);
        safeSetStorage('gt_locale', nextLocale);

        const nextMode = (u.mavzu || f?.mavzu || safeGetStorage('gt_theme_mode') || 'fazo') as ThemeMode;
        const nextAccent = u.rang || f?.rang || safeGetStorage('gt_accent') || '#0146D1';
        const nextAccent2 = u.rang2 ?? f?.rang2 ?? safeGetStorage('gt_accent2') ?? '';
        const rawBg = u.fon || f?.fon || safeGetStorage('gt_background') || 'cosmos';
        const nextBg = sanitizeBackgroundValue(rawBg, 'cosmos');
        setDesign({
          mode: ['light', 'dark', 'fazo', 'auto'].includes(nextMode) ? nextMode : 'fazo',
          accent: nextAccent,
          accent2: nextAccent2,
          background: nextBg,
          overlayOpacity: Number(f?.fon_shaffoflik ?? 20),
          blur: Number(f?.fon_blur ?? 0),
          density: f?.zichlik === 'compact' ? 'compact' : 'comfortable',
          radius: f?.radius === 6 ? 6 : 14,
        });
      } else {
        setUser(null);
        setFirm(null);
        setReadOnly(false);
        if (!data.pending2fa && !data.sessionToken) {
          writeStoredToken(null);
          setSessionToken(null);
        }
      }
    },
    []
  );

  const authHeaders = useCallback((): Record<string, string> => {
    const tok = sessionToken || readStoredToken();
    return tok ? { Authorization: `Bearer ${tok}` } : {};
  }, [sessionToken]);

  const refreshAuth = useCallback(
    async (overrideToken?: string) => {
      try {
        const tok = overrideToken || readStoredToken();
        if (overrideToken) {
          writeStoredToken(overrideToken);
          setSessionToken(overrideToken);
        }
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: tok ? { Authorization: `Bearer ${tok}` } : {},
        });
        const data = await res.json();
        applyAuthPayload(data);
      } catch {
        // keep existing state when offline
      }
    },
    [applyAuthPayload]
  );

  // Load dictionaries and auth state on boot
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/i18n').then((r) => r.json()).catch(() => EMPTY_DICTS),
      refreshAuth(),
    ]).then(([loadedDicts]) => {
      if (!active) return;
      if (loadedDicts && loadedDicts.uz) setDicts(loadedDicts);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [refreshAuth]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number | null | undefined>) =>
      translateFromDicts(dicts, locale, key, vars),
    [dicts, locale]
  );

  const setLocale = useCallback(
    async (lang: Locale) => {
      setLocaleState(lang);
      safeSetStorage('gt_locale', lang);
      if (user) {
        await fetch('/api/auth/preferences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ til: lang }),
          credentials: 'include',
        }).catch(() => undefined);
      }
    },
    [user, authHeaders]
  );

  const saveDesignInstant = useCallback(
    async (next: Partial<DesignConfig>) => {
      setDesign((prev) => ({ ...prev, ...next }));
      if (user) {
        const body: Record<string, string> = {};
        if (next.mode !== undefined) body.mavzu = next.mode;
        if (next.accent !== undefined) body.rang = next.accent;
        if (next.accent2 !== undefined) body.rang2 = next.accent2;
        if (next.background !== undefined && !next.background.startsWith('data:')) body.fon = next.background;
        if (Object.keys(body).length > 0) {
          await fetch('/api/auth/preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders() },
            body: JSON.stringify(body),
            credentials: 'include',
          }).catch(() => undefined);
        }
      }
    },
    [user, authHeaders]
  );

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      await saveDesignInstant({ mode });
    },
    [saveDesignInstant]
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    }).catch(() => undefined);
    writeStoredToken(null);
    setSessionToken(null);
    setUser(null);
    setFirm(null);
    setPending2fa(false);
    setReadOnly(false);
  }, [authHeaders]);

  const promptInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => undefined);
    setInstallPrompt(null);
  }, [installPrompt]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      safeSetStorage('gt_sidebar', next ? 'icons' : 'expanded');
      return next;
    });
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, opts?: RequestInit): Promise<T> => {
      const res = await fetch(url, {
        ...opts,
        credentials: 'include',
        headers: {
          ...authHeaders(),
          ...(opts?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...(opts?.headers || {}),
        },
      });
      if (!res.ok) {
        let errKey = 'errors.server';
        try {
          const data = await res.json();
          errKey = data.error || errKey;
        } catch {
          // ignore
        }
        throw new Error(errKey);
      }
      return res.json() as Promise<T>;
    },
    [authHeaders]
  );

  // Strictly decoupled independent background layer stack (single preset OR combo up to 3 layers OR custom photo/video)
  const atmoPreview = deriveAtmosphereVars(design.accent, resolvedTheme, design.accent2);
  const isCustomMediaBg = isCustomBackgroundMedia(design.background);
  const isCustomVideoBg = isCustomBackgroundVideo(design.background);
  const activeBgLayers = isCustomMediaBg ? [] : parseBackgroundLayers(design.background);
  const layerOpacity = computePresetLayerOpacity(design.overlayOpacity);
  const bgParallaxRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isCustomMediaBg || activeBgLayers.length === 0) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    // Skip global container parallax when the sole layer already has its own 3D photo parallax
    const onlyRealPhoto = activeBgLayers.length === 1 && Boolean(getRealScenePhoto(activeBgLayers[0]));
    if (onlyRealPhoto) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * -18;
      ty = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * -12;
    };
    const tick = () => {
      cx += (tx - cx) * 0.045;
      cy += (ty - cy) * 0.045;
      if (bgParallaxRef.current) {
        const ry = (cx / -18) * 1.1;
        const rx = (cy / 12) * 0.8;
        bgParallaxRef.current.style.transform = `perspective(1200px) translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.045)`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [isCustomMediaBg, activeBgLayers.join('+')]);

  return (
    <AppContext.Provider
      value={{
        ready,
        authenticated: Boolean(user),
        pending2fa,
        user,
        firm,
        readOnly,
        locale,
        t,
        setLocale,
        design,
        resolvedTheme,
        applyDesignPreview,
        saveDesignInstant,
        setThemeMode,
        refreshAuth,
        hydrateAuth: applyAuthPayload,
        authHeaders,
        sessionToken,
        logout,
        toast,
        showToast,
        isOffline,
        canInstallPwa: Boolean(installPrompt),
        promptInstallPwa,
        sidebarCollapsed,
        toggleSidebar,
        apiFetch,
      }}
    >
      <div className="relative min-h-screen w-full overflow-x-hidden">
        {!isCustomMediaBg && (activeBgLayers.length > 0 || resolvedTheme === 'fazo') && (
          <div
            ref={bgParallaxRef}
            aria-hidden="true"
            data-bg-active={activeBgLayers.length > 0 ? activeBgLayers.join('+') : 'fazo_default_stars'}
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden will-change-transform"
            style={{ opacity: activeBgLayers.length > 0 ? layerOpacity : 0.72 }}
          >
            {activeBgLayers.length === 0 ? (
              <>
                <AuroraLayer accent={design.accent} theme={resolvedTheme} />
                <StarfieldLayer theme={resolvedTheme} />
              </>
            ) : (
              activeBgLayers.map((layerId, idx) => {
                if (layerId === 'live_weather') {
                  return <LiveWeatherBackground key={layerId} blur={design.blur} blend={idx > 0} />;
                }
                if (getRealScenePhoto(layerId)) {
                  return <RealScenePhotoLayer key={layerId} id={layerId} blur={design.blur} blend={idx > 0} />;
                }
                if (layerId === 'cosmos') return <StarfieldLayer key={layerId} theme={resolvedTheme} />;
                if (layerId === 'horizon') return <AuroraLayer key={layerId} accent={design.accent} theme={resolvedTheme} />;
                if (layerId === 'routes') return <FlightRoutesLayer key={layerId} accent={design.accent} theme={resolvedTheme} />;
                if (layerId === 'storm' || layerId === 'summer' || layerId === 'frost') {
                  return (
                    <React.Fragment key={layerId}>
                      <AmbientCssLayer id={layerId} accent={design.accent} theme={resolvedTheme} blur={design.blur} />
                      <AmbientCanvasLayer mode={layerId} theme={resolvedTheme} />
                    </React.Fragment>
                  );
                }
                if (CANVAS_LAYER_IDS.has(layerId)) {
                  return (
                    <AmbientCanvasLayer
                      key={layerId}
                      mode={layerId as Parameters<typeof AmbientCanvasLayer>[0]['mode']}
                      theme={resolvedTheme}
                    />
                  );
                }
                return <AmbientCssLayer key={layerId} id={layerId} accent={design.accent} theme={resolvedTheme} blur={design.blur} />;
              })
            )}
          </div>
        )}
        {isCustomMediaBg && (
          <>
            {isCustomVideoBg ? (
              <video
                key={design.background}
                src={design.background}
                autoPlay
                loop
                muted
                playsInline
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover"
                style={{
                  filter: design.blur > 0 ? `blur(${design.blur}px)` : undefined,
                }}
              />
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center"
                style={{
                  backgroundImage: `url("${design.background}")`,
                  filter: design.blur > 0 ? `blur(${design.blur}px)` : undefined,
                }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-0"
              style={{
                backgroundColor: atmoPreview.bg,
                opacity: design.overlayOpacity / 100,
              }}
            />
          </>
        )}
        <div className="relative z-10 min-h-screen">{children}</div>
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-36 right-4 z-50 md:bottom-20 px-4 py-2.5 text-sm font-medium rounded-lg shadow-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
          >
            {toast}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
