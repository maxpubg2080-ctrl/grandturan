import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Download, KeyRound, Loader2, Lock, Moon, Send, Sparkles, Sun, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { ThemeMode } from '../shared/theme';

interface SessionInfo {
  id: string;
  device: string;
  ip: string;
  lastActive: string;
  current: boolean;
}

export function ProfilePage() {
  const { user, locale, t, apiFetch, authHeaders, showToast, design, saveDesignInstant } = useApp();
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [passOpen, setPassOpen] = useState(false);
  const [passForm, setPassForm] = useState({ oldPassword: '', newPassword: '' });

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

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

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
        <div className="gt-card p-6 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('profile.telegram')}
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('profile.tg_desc')}</p>
          <div className="pt-1 inline-flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
            <Send size={13} className="text-[var(--accent)]" />
            {user?.tg_chat ? (
              <span>
                {t('profile.tg_connected')} · <span className="font-mono-num">{user.tg_chat}</span>
              </span>
            ) : (
              <span className="text-[var(--text-muted)]">{t('profile.tg_disconnected')}</span>
            )}
          </div>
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
