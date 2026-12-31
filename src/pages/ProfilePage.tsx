import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Camera, Check, Copy, Download, ExternalLink, KeyRound, Loader2, Lock, Moon, Send, ShieldCheck, Sparkles, Sun, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { ThemeMode } from '../shared/theme';

interface SessionInfo {
  id: string;
  device: string;
  ip: string;
  lastActive: string;
  current: boolean;
}

interface ProfileTgInfo {
  firmaId: number;
  userId: number;
  login: string;
  tgChat: string;
  telegramRaqam: string;
  telefon: string;
  botConfigured: boolean;
  botUsername: string;
  personalToken: string;
  eskizConfigured: boolean;
  twoFaActive: boolean;
  sessionConnected: boolean;
  sessionPhone: string;
  sessionName: string;
  sessionUsername: string;
}

export function ProfilePage() {
  const { user, locale, t, apiFetch, authHeaders, showToast, design, saveDesignInstant, refreshAuth } = useApp();
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [tgInfo, setTgInfo] = useState<ProfileTgInfo | null>(null);
  const [tgPhoneDraft, setTgPhoneDraft] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string>('');
  const [passOpen, setPassOpen] = useState(false);
  const [passForm, setPassForm] = useState({ oldPassword: '', newPassword: '' });
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);

  // Owner-only (ega) passcode-gated project ZIP state
  const [zipCode, setZipCode] = useState('');
  const [zipToken, setZipToken] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [zipError, setZipError] = useState('');

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiFetch<{ sessions: SessionInfo[] }>('/api/profile/sessions');
      setSessions(res.sessions || []);
    } catch {
      // ignore
    }
  }, [apiFetch]);

  const loadTgInfo = useCallback(async () => {
    try {
      const info = await apiFetch<ProfileTgInfo>('/api/profile/tg-info');
      setTgInfo(info);
      setTgPhoneDraft(info.telegramRaqam || info.telefon || '');
    } catch {
      // ignore
    }
  }, [apiFetch]);

  useEffect(() => {
    loadSessions();
    loadTgInfo();
  }, [loadSessions, loadTgInfo]);

  const copyCommand = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(key);
      showToast(t('profile.tg_cmd_copied'));
      window.setTimeout(() => setCopiedCmd((prev) => (prev === key ? '' : prev)), 2000);
    } catch {
      // fallback ignored
    }
  };

  const saveMyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgPhoneDraft.trim()) return;
    setSavingPhone(true);
    try {
      await apiFetch('/api/integrations/my-telegram', {
        method: 'POST',
        body: JSON.stringify({ phone: tgPhoneDraft.trim() }),
      });
      await refreshAuth();
      await loadTgInfo();
      showToast(t('profile.tg_phone_saved'));
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setSavingPhone(false);
    }
  };

  const revokeOne = async (id: string) => {
    try {
      await apiFetch(`/api/profile/sessions/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    }
  };

  const revokeOthers = async () => {
    try {
      await apiFetch('/api/profile/sessions/revoke-others', { method: 'POST' });
      loadSessions();
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/profile/password', { method: 'POST', body: JSON.stringify(passForm) });
      showToast(t('profile.pass_updated'));
      setPassOpen(false);
      setPassForm({ oldPassword: '', newPassword: '' });
    } catch {
      showToast(t('profile.pass_wrong'));
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast(t('profile.avatar_size_limit'));
      return;
    }
    setAvatarBusy(true);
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
      setAvatarBusy(false);
    }
  };

  const handleAvatarDelete = async () => {
    setAvatarBusy(true);
    try {
      await apiFetch('/api/profile/avatar', { method: 'DELETE' });
      await refreshAuth();
      showToast(t('profile.avatar_removed'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAvatarBusy(false);
    }
  };

  const zipCopy =
    locale === 'ru'
      ? {
          title: 'АРХИВ ПРОЕКТА (ZIP)',
          desc: 'Доступно только владельцу платформы. Введите защитный код из переменных окружения, чтобы открыть скачивание архива.',
          placeholder: 'Введите код',
          unlock: 'Открыть',
          download: 'Скачать Loyiha.zip',
          wrong: 'Неверный код.',
          unset: 'Код не задан в настройках сервера (PROJECT_ZIP_CODE).',
          failed: 'Не удалось сформировать ZIP-файл.',
        }
      : locale === 'en'
      ? {
          title: 'PROJECT ARCHIVE (ZIP)',
          desc: 'Owner only. Enter the security passcode from environment variables to reveal the archive download.',
          placeholder: 'Enter passcode',
          unlock: 'Unlock',
          download: 'Download Project.zip',
          wrong: 'Invalid passcode.',
          unset: 'Passcode is not configured on the server (PROJECT_ZIP_CODE).',
          failed: 'Failed to generate ZIP file.',
        }
      : {
          title: 'LOYIHA ARXIVI (ZIP)',
          desc: 'Faqat platforma egasi uchun. Yuklab olish tugmasini ochish uchun maxfiy kodni kiriting.',
          placeholder: 'Kodni kiriting',
          unlock: 'Ochish',
          download: 'Loyiha.zip yuklab olish',
          wrong: 'Kod noto‘g‘ri.',
          unset: 'Serverda maxfiy kod sozlanmagan (PROJECT_ZIP_CODE).',
          failed: 'ZIP faylni tayyorlab bo‘lmadi.',
        };

  const handleUnlockZip = async (e: React.FormEvent) => {
    e.preventDefault();
    setZipError('');
    setZipToken(null);
    if (!zipCode.trim()) {
      setZipError(zipCopy.wrong);
      return;
    }
    setZipBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>('/api/owner/project-zip/unlock', {
        method: 'POST',
        body: JSON.stringify({ code: zipCode }),
      });
      if (res.ok && res.token) {
        setZipToken(res.token);
        setZipCode('');
      }
    } catch (err) {
      const key = err instanceof Error ? err.message : '';
      if (key === 'ZIP_CODE_NOT_SET') setZipError(zipCopy.unset);
      else setZipError(zipCopy.wrong);
    } finally {
      setZipBusy(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!zipToken) return;
    setZipError('');
    setZipDownloading(true);
    try {
      const res = await fetch(`/api/owner/project-zip/download?token=${encodeURIComponent(zipToken)}`, {
        method: 'GET',
        credentials: 'include',
        headers: authHeaders(),
      });
      if (!res.ok) {
        setZipToken(null);
        setZipError(zipCopy.failed);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'GrandTuranCRM-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setZipToken(null);
    } catch {
      setZipError(zipCopy.failed);
    } finally {
      setZipDownloading(false);
    }
  };

  const modes: Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'light', label: t('theme.light'), icon: Sun },
    { id: 'dark', label: t('theme.dark'), icon: Moon },
    { id: 'fazo', label: t('theme.fazo'), icon: Sparkles },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Column matching image_654127a5.png */}
      <div className="lg:col-span-8 space-y-5">
        {/* PROFIL */}
        <div className="gt-card p-6 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('profile.section_info')}
          </div>
          <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-[var(--border)]">
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <button
              type="button"
              onClick={() => avatarFileRef.current?.click()}
              disabled={avatarBusy}
              className="relative group w-16 h-16 rounded-full overflow-hidden bg-[var(--accent)] text-[var(--accent-contrast)] text-xl font-bold flex items-center justify-center shrink-0 cursor-pointer ring-2 ring-[var(--border)] hover:ring-[var(--accent)] transition"
              aria-label={t('profile.avatar_upload')}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user?.ism || 'Avatar'} className="w-full h-full object-cover" />
              ) : (
                (user?.ism || 'G').slice(0, 1).toUpperCase()
              )}
              <span className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                {avatarBusy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              </span>
            </button>
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-semibold text-[var(--text)]">{t('profile.avatar_title')}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{t('profile.avatar_hint')}</div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => avatarFileRef.current?.click()}
                  className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  {avatarBusy ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                  <span>{user?.avatar_url ? t('profile.avatar_change') : t('profile.avatar_upload')}</span>
                </button>
                {user?.avatar_url && (
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={handleAvatarDelete}
                    className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--danger)] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={13} />
                    <span>{t('profile.avatar_remove')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs text-[var(--text-muted)]">{t('profile.name')}</div>
              <div className="gt-input px-3.5 py-2.5 text-sm font-medium text-[var(--text)]">
                {user?.ism || '—'}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs text-[var(--text-muted)]">{t('profile.login')}</div>
              <div className="gt-input px-3.5 py-2.5 text-sm font-mono-num text-[var(--text)]">
                {user?.login || '—'}
              </div>
            </div>
          </div>
          <p className="text-xs text-[var(--text-muted)]">{t('profile.role_note')}</p>
          <div>
            <button
              type="button"
              onClick={() => setPassOpen(true)}
              className="gt-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs cursor-pointer"
            >
              <KeyRound size={14} /> {t('profile.change_pass')}
            </button>
          </div>
        </div>

        {/* AKTIV SEANSLAR */}
        <div className="gt-card p-6 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('profile.sessions')}
          </div>
          <p className="text-xs text-[var(--text-muted)]">{t('profile.sessions_desc')}</p>

          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className={`p-4 rounded-[var(--radius-sm)] border flex flex-wrap items-center justify-between gap-3 ${
                  s.current
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text)]">{s.device}</span>
                    {s.current && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                        {t('profile.this_device')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)] mt-1">
                    {s.ip} · {t('profile.last_active')}: {s.lastActive}
                  </div>
                </div>

                {!s.current && (
                  <button
                    type="button"
                    onClick={() => revokeOne(s.id)}
                    className="gt-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    {t('profile.revoke')}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="pt-1">
            <button
              type="button"
              disabled={sessions.length <= 1}
              onClick={revokeOthers}
              className="gt-btn-secondary px-4 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {t('profile.revoke_others')}
            </button>
          </div>
        </div>

        {/* OWNER-ONLY PASSCODE-GATED PROJECT ZIP ARCHIVE */}
        {user?.rol === 'ega' && (
          <div className="gt-card p-6 space-y-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Archive size={14} className="text-[var(--accent)]" />
              <span>{zipCopy.title}</span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{zipCopy.desc}</p>

            {zipError && (
              <div className="px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--danger)]/10 text-[var(--danger)] border border-[var(--danger)]/25">
                {zipError}
              </div>
            )}

            {!zipToken ? (
              <form onSubmit={handleUnlockZip} className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[180px]">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="password"
                    autoComplete="off"
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value)}
                    placeholder={zipCopy.placeholder}
                    className="gt-input w-full pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={zipBusy}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                >
                  {zipBusy && <Loader2 size={13} className="animate-spin" />}
                  <span>{zipCopy.unlock}</span>
                </button>
              </form>
            ) : (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={zipDownloading}
                  onClick={handleDownloadZip}
                  className="gt-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  {zipDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  <span>{zipCopy.download}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column matching image_654127a5.png */}
      <div className="lg:col-span-4 space-y-5">
        {/* TELEGRAM */}
        <div className="gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {t('profile.telegram')}
            </div>
            <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
              {t('profile.tg_ids_label')}: <strong className="text-[var(--text)]">{tgInfo ? `${tgInfo.firmaId} / ${tgInfo.userId}` : '—'}</strong>
            </span>
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('profile.tg_desc')}</p>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <Send size={13} className="text-[var(--accent)]" /> Bot
              </span>
              {user?.tg_chat ? (
                <span className="font-semibold text-emerald-500">
                  {t('profile.tg_connected')} · <span className="font-mono-num">{user.tg_chat}</span>
                </span>
              ) : (
                <span className="text-[var(--text-muted)]">{t('profile.tg_disconnected')}</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border)]">
              <span className="text-[var(--text-muted)]">{t('profile.tg_session_label')}</span>
              {tgInfo?.sessionConnected ? (
                <span className="font-semibold text-emerald-500 text-right">
                  {t('profile.tg_session_ok')}
                  {tgInfo.sessionPhone ? <span className="font-mono-num ml-1">({tgInfo.sessionPhone})</span> : null}
                </span>
              ) : (
                <span className="text-[var(--text-muted)] text-right text-[11px]">{t('profile.tg_session_no')}</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <ShieldCheck size={13} className={tgInfo?.twoFaActive ? 'text-emerald-500' : 'text-[var(--text-muted)]'} />
                {t('profile.tg_2fa_note')}
              </span>
              <span className={tgInfo?.twoFaActive ? 'font-semibold text-emerald-500' : 'text-[var(--text-muted)] text-[11px]'}>
                {tgInfo?.twoFaActive ? t('profile.tg_2fa_active') : t('profile.tg_2fa_inactive')}
              </span>
            </div>
          </div>

          {tgInfo && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text)]">{t('profile.tg_link_bot')}</span>
                {tgInfo.botUsername && (
                  <a
                    href={`https://t.me/${tgInfo.botUsername}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    @{tgInfo.botUsername} <ExternalLink size={11} />
                  </a>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{t('profile.tg_cmd_hint')}</p>

              {tgInfo.personalToken && (
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{t('profile.tg_token_hint')}</div>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 text-[11px] font-mono-num rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text)]">
                      /login {tgInfo.personalToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyCommand('token', `/login ${tgInfo.personalToken}`)}
                      aria-label={t('profile.tg_cmd_copy')}
                      className="gt-btn-secondary p-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedCmd === 'token' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{t('profile.tg_login_hint')}</div>
                <code className="block truncate px-2.5 py-1.5 text-[11px] font-mono-num rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)]">
                  /login {tgInfo.login} PAROL
                </code>
              </div>
            </div>
          )}

          <form onSubmit={saveMyPhone} className="space-y-2 pt-2 border-t border-[var(--border)]">
            <label htmlFor="profile-tg-phone" className="block text-[11px] font-semibold text-[var(--text)]">
              {t('profile.tg_phone_title')}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="profile-tg-phone"
                type="tel"
                value={tgPhoneDraft}
                onChange={(e) => setTgPhoneDraft(e.target.value)}
                placeholder="+998901234567"
                className="gt-input flex-1 min-w-0 px-3 py-1.5 text-xs font-mono-num"
              />
              <button
                type="submit"
                disabled={savingPhone || !tgPhoneDraft.trim()}
                className="gt-btn-primary px-3 py-1.5 text-xs shrink-0 cursor-pointer disabled:opacity-50"
              >
                {savingPhone ? t('common.loading') : t('common.save')}
              </button>
            </div>
          </form>
        </div>

        {/* KO'RINISH */}
        <div className="gt-card p-6 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('profile.appearance')}
          </div>
          <p className="text-xs text-[var(--text-muted)]">{t('profile.appearance_desc')}</p>
          <div className="grid grid-cols-3 gap-2">
            {modes.map((m) => {
              const Icon = m.icon;
              const active = design.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => saveDesignInstant({ mode: m.id })}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition-all ${
                    active
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
          <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
            {t('profile.lang_note')}
          </div>
        </div>
      </div>

      {/* Password Change Modal */}
      {passOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitPassword} className="gt-popover w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)]">{t('profile.change_pass')}</h3>
              <button type="button" onClick={() => setPassOpen(false)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <input
              type="password"
              required
              value={passForm.oldPassword}
              onChange={(e) => setPassForm({ ...passForm, oldPassword: e.target.value })}
              placeholder={t('profile.old_pass')}
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <input
              type="password"
              required
              minLength={6}
              value={passForm.newPassword}
              onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
              placeholder={t('profile.new_pass')}
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPassOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
