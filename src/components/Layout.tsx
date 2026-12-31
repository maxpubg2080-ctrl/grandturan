import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Archive,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  CheckSquare,
  CreditCard,
  Download,
  FileEdit,
  FileSpreadsheet,
  GraduationCap,
  Headphones,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  PlugZap,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { canAccessRoute } from '../shared/scope';
import { BrandMark } from './UI';
import { LanguageSwitcher, NotificationsBell, ThemeModeAndPalette } from './ThemeToolbar';
import { AiChatWidget } from './AiChatWidget';

export type NavKey =
  | 'dashboard'
  | 'savdolar'
  | 'mijozlar'
  | 'kassa'
  | 'qarzlar'
  | 'vazifalar'
  | 'suhbatlar'
  | 'reyting'
  | 'hisobot'
  | 'eslatmalar'
  | 'tekshiruv'
  | 'xodimlar'
  | 'firmalar'
  | 'tariflar'
  | 'audit'
  | 'bot-qollanma'
  | 'import'
  | 'sozlama'
  | 'bot'
  | 'pdf-tahrir'
  | 'oquv'
  | 'aviabilet'
  | 'pochta'
  | 'ulanishlar'
  | 'kalendar'
  | 'turlar'
  | 'arxiv'
  | 'support';

interface NavItem {
  key: NavKey;
  path: string;
  labelKey: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  scopeKey: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', path: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, scopeKey: 'dashboard' },
  { key: 'savdolar', path: '/savdolar', labelKey: 'nav.deals', icon: Briefcase, scopeKey: 'savdolar' },
  { key: 'suhbatlar', path: '/suhbatlar', labelKey: 'nav.inbox', icon: MessageSquare, scopeKey: 'suhbatlar' },
  { key: 'vazifalar', path: '/vazifalar', labelKey: 'nav.tasks', icon: CheckSquare, scopeKey: 'vazifalar' },
  { key: 'kalendar', path: '/kalendar', labelKey: 'nav.calendar', icon: CalendarDays, scopeKey: 'kalendar' },
  { key: 'mijozlar', path: '/mijozlar', labelKey: 'nav.clients', icon: Users, scopeKey: 'mijozlar' },
  { key: 'aviabilet', path: '/aviabilet', labelKey: 'nav.tickets', icon: Plane, scopeKey: 'aviabilet' },
  { key: 'oquv', path: '/oquv', labelKey: 'nav.course', icon: GraduationCap, scopeKey: 'oquv' },
  { key: 'hisobot', path: '/hisobot', labelKey: 'nav.reports', icon: BarChart3, scopeKey: 'hisobot' },
  { key: 'eslatmalar', path: '/eslatmalar', labelKey: 'nav.reminders', icon: Bell, scopeKey: 'eslatmalar' },
  { key: 'xodimlar', path: '/xodimlar', labelKey: 'nav.employees', icon: Users, scopeKey: 'xodimlar' },
  { key: 'arxiv', path: '/arxiv', labelKey: 'nav.archive', icon: Archive, scopeKey: 'arxiv' },
  { key: 'support', path: '/support', labelKey: 'nav.support', icon: Headphones, scopeKey: 'support' },
  { key: 'pochta', path: '/pochta', labelKey: 'nav.mail', icon: Mail, scopeKey: 'pochta' },
  { key: 'ulanishlar', path: '/ulanishlar', labelKey: 'nav.integrations', icon: PlugZap, scopeKey: 'ulanishlar' },
  { key: 'sozlama', path: '/sozlama', labelKey: 'nav.settings', icon: Settings, scopeKey: 'sozlama' },
  { key: 'firmalar', path: '/firmalar', labelKey: 'nav.firms', icon: Building2, scopeKey: 'firmalar' },
  { key: 'tariflar', path: '/tariflar', labelKey: 'nav.tariffs', icon: CreditCard, scopeKey: 'tariflar' },
  { key: 'audit', path: '/audit', labelKey: 'nav.audit', icon: History, scopeKey: 'audit' },
  { key: 'bot-qollanma', path: '/bot-qollanma', labelKey: 'nav.bot_guide', icon: BookOpen, scopeKey: 'bot-qollanma' },
];

export function Layout({
  currentPath,
  onNavigate,
  pageTitle,
  compactMobile = false,
  children,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
  pageTitle: string;
  compactMobile?: boolean;
  children: React.ReactNode;
}) {
  const {
    user,
    firm,
    readOnly,
    t,
    logout,
    isOffline,
    canInstallPwa,
    promptInstallPwa,
    sidebarCollapsed,
    toggleSidebar,
    apiFetch,
    authHeaders,
    refreshAuth,
    showToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [badges, setBadges] = useState({ unreadChats: 0, openTasks: 0, unreadSupport: 0 });
  const role = user?.rol || 'xodim';
  const visibleNav = NAV_ITEMS.filter((item) => canAccessRoute(role, item.scopeKey));
  const bottomNav = visibleNav.slice(0, 5);

  useEffect(() => {
    let active = true;
    const loadBadges = async () => {
      try {
        const res = await apiFetch<{ unreadChats: number; openTasks: number; unreadSupport: number }>('/api/nav/badges');
        if (active) setBadges(res);
      } catch {
        // ignore transient errors
      }
    };
    loadBadges();
    const timer = window.setInterval(loadBadges, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [apiFetch, currentPath]);

  const getBadgeCount = (key: NavKey): number => {
    if (key === 'suhbatlar') return badges.unreadChats;
    if (key === 'vazifalar') return badges.openTasks;
    if (key === 'support') return badges.unreadSupport;
    return 0;
  };

  const isPathActive = (itemPath: string) => {
    if (itemPath === '/') return currentPath === '/';
    return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickSearch.trim();
    if (trimmed) {
      onNavigate(`/savdolar?q=${encodeURIComponent(trimmed)}`);
    } else {
      onNavigate('/savdolar');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast(t('profile.avatar_size_limit'));
      return;
    }
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        body: fd,
        credentials: 'include',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('AVATAR_UPLOAD_FAILED');
      await refreshAuth();
      showToast(t('profile.avatar_updated'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAvatarUploading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      {!compactMobile && (
        <aside
          className={`hidden md:flex flex-col md:fixed md:inset-y-0 md:left-0 z-30 border-r border-[var(--border)] gt-sidebar-surface transition-[width] duration-150 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-[238px]'
          }`}
        >
          <div
            className={`border-b border-[var(--border)] flex items-center ${
              sidebarCollapsed ? 'flex-col gap-2 py-3 px-2' : 'h-16 px-3.5 justify-between'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer"
              aria-label={firm?.nom || t('app.name')}
            >
              <BrandMark size={sidebarCollapsed ? 36 : 34} />
              {!sidebarCollapsed && (
                <div className="text-left min-w-0">
                  <div className="font-bold text-[14px] tracking-tight text-[var(--text)] truncate leading-tight">
                    {role === 'ega' ? t('app.name') : firm?.nom || t('app.name')}
                  </div>
                  <div className="text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-wider truncate">
                    Travel CRM
                  </div>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0 transition-colors"
            >
              {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto gt-nav-scroll p-2.5 space-y-0.5" aria-label="Main navigation">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = isPathActive(item.path);
              const badgeCount = getBadgeCount(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  title={sidebarCollapsed ? t(item.labelKey) : undefined}
                  className={`relative w-full flex items-center ${
                    sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
                  } text-[13.5px] rounded-[var(--radius-sm)] transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-weak)] text-[var(--accent)] font-semibold border border-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] font-medium border border-transparent'
                  }`}
                >
                  <Icon size={17} className="shrink-0" />
                  {!sidebarCollapsed && <span className="truncate flex-1 text-left">{t(item.labelKey)}</span>}
                  {badgeCount > 0 && (
                    <span
                      className={`font-mono-num text-[10px] font-bold leading-none rounded-full bg-[var(--danger)] text-white ${
                        sidebarCollapsed ? 'absolute top-1 right-1 px-1 py-0.5' : 'px-1.5 py-0.5 shrink-0'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[var(--border)]">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarUpload}
            />
            {!sidebarCollapsed ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="relative group shrink-0">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarUploading}
                      title={t('profile.avatar_upload')}
                      aria-label={t('profile.avatar_upload')}
                      className="w-9 h-9 rounded-full overflow-hidden bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold flex items-center justify-center cursor-pointer ring-1 ring-[var(--border)] hover:ring-[var(--accent)] transition"
                    >
                      {user?.avatar_url ? (
                        <img src={user.avatar_url} alt={user?.ism || 'Avatar'} className="w-full h-full object-cover" />
                      ) : (
                        (user?.ism || 'G').slice(0, 1).toUpperCase()
                      )}
                      <span className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                        {avatarUploading ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/profilim')}
                    title={t('profile.title')}
                    className="min-w-0 flex-1 text-left rounded-[var(--radius-sm)] py-1 px-1.5 -mx-1 hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[var(--text)] truncate">{user?.ism}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">{t(`role.${role}`)}</div>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => logout()}
                  aria-label={t('nav.logout')}
                  className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  title={t('profile.avatar_upload')}
                  aria-label={t('profile.avatar_upload')}
                  className="relative group w-9 h-9 rounded-full overflow-hidden bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold flex items-center justify-center cursor-pointer ring-1 ring-[var(--border)] hover:ring-[var(--accent)] transition"
                >
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt={user?.ism || 'Avatar'} className="w-full h-full object-cover" />
                  ) : (
                    (user?.ism || 'G').slice(0, 1).toUpperCase()
                  )}
                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                    {avatarUploading ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  aria-label={t('nav.logout')}
                  className="w-full flex justify-center p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <LogOut size={16} />
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-150 ${
          !compactMobile ? (sidebarCollapsed ? 'md:pl-[72px]' : 'md:pl-[238px]') : ''
        }`}
      >
        {/* Top Bar with Search, +Deal, Notifications, UZ|RU|EN, Kun|Tun|Fazo, Custom Color/Bg */}
        <header className="sticky top-0 z-30 h-16 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border)] gt-glass-bar">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open menu"
              className="md:hidden p-2 -ml-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
            >
              <Menu size={19} />
            </button>
            <h1 className="text-[15px] font-bold text-[var(--text)] truncate whitespace-nowrap">{pageTitle}</h1>

            <form onSubmit={handleGlobalSearch} className="hidden xl:flex items-center relative ml-3 w-72">
              <Search size={14} className="absolute left-3 text-[var(--text-muted)] pointer-events-none" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder={t('search.global')}
                className="gt-input w-full pl-9 pr-3 py-1.5 text-xs"
              />
            </form>

            {role !== 'ega' && (
              <button
                type="button"
                onClick={() => onNavigate('/savdolar')}
                className="hidden lg:inline-flex items-center gap-1.5 gt-btn-primary px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer shrink-0"
              >
                <Plus size={14} /> {t('dash.new_deal')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canInstallPwa && (
              <button
                type="button"
                onClick={() => promptInstallPwa()}
                className="hidden sm:inline-flex items-center gap-1.5 gt-btn-secondary px-2.5 py-1.5 text-xs whitespace-nowrap cursor-pointer"
              >
                <Download size={14} />
              </button>
            )}

            <NotificationsBell onNavigate={onNavigate} />
            <LanguageSwitcher />
            <ThemeModeAndPalette compact={false} />

            <button
              type="button"
              onClick={() => logout()}
              aria-label={t('nav.logout')}
              className="md:hidden p-2 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        {/* Status banners */}
        {isOffline && (
          <div className="px-4 md:px-6 py-2 text-xs font-medium bg-[var(--warning)]/10 text-[var(--warning)] border-b border-[var(--border)]">
            {t('app.offline')}
          </div>
        )}
        {readOnly && (
          <div className="px-4 md:px-6 py-2 text-xs font-medium bg-[var(--danger)]/10 text-[var(--danger)] border-b border-[var(--border)]">
            {t('app.readonly_banner')}
          </div>
        )}

        {/* Mobile drawer menu */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)}>
            <div
              className="w-72 max-w-[82vw] h-full gt-sidebar-surface border-r border-[var(--border)] p-3 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 px-2 pb-3 mb-2 border-b border-[var(--border)]">
                <BrandMark size={30} />
                <span className="font-bold text-sm text-[var(--text)] truncate">
                  {role === 'ega' ? t('app.name') : firm?.nom || t('app.name')}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-0.5">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const active = isPathActive(item.path);
                  const badgeCount = getBadgeCount(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onNavigate(item.path);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-[var(--radius-sm)] cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-weak)] text-[var(--accent)] font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Icon size={17} />
                      <span className="flex-1 text-left truncate">{t(item.labelKey)}</span>
                      {badgeCount > 0 && (
                        <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--danger)] text-white leading-none">
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 p-4 md:p-6 pb-20 md:pb-8 max-w-[1460px] w-full mx-auto min-w-0">
          {children}
        </main>

        {/* Mobile bottom nav */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 gt-sidebar-surface border-t border-[var(--border)] flex items-center justify-around px-1"
          aria-label="Mobile navigation"
        >
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = isPathActive(item.path);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-11 rounded-md cursor-pointer ${
                  active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon size={18} />
                <span className="text-[10px] leading-none truncate max-w-[64px]">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <AiChatWidget />
    </div>
  );
}
