import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, Copy, Instagram, Loader2, Mail, Megaphone, MessageCircle, Plus, RefreshCw, Send, ShieldAlert, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/context';

interface Dept {
  id: number;
  nom: string;
  telegram_holat: string;
  instagram_holat: string;
}

interface AuditRow {
  id: number;
  firma_id: number | null;
  expectedFirma: number;
  firma_nom: string;
  ism: string;
  login: string;
  rol: string;
  telegram_raqam: string;
  telefon: string;
  tg_chat: string;
  session: { firmaId: number; userId: number; file: string; phone: string; name: string; username: string } | null;
  mismatch: boolean;
  duplicate: boolean;
  wrongFirmaFile: boolean;
  totalTgChats: number;
  chatsByPhone: Array<{ masul_id: number; tg_phone: string; cnt: number }>;
}

export function IntegrationsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, user, apiFetch, showToast, refreshAuth } = useApp();
  const isOwner = user?.rol === 'ega';
  const [data, setData] = useState<{
    telegramConnected: boolean;
    telegramId: string;
    myTelegramPhone: string;
    myTelegramLinked: boolean;
    myLogin: string;
    myFirmaId: number;
    myUserId: number;
    mySessionExists: boolean;
    mySessionFile: string;
    mySessionPhone: string;
    mySessionMismatch: boolean;
    twoFaActive: boolean;
    twoFaHasBot: boolean;
    twoFaHasSms: boolean;
    instagramConnected: boolean;
    instagramAccount: string;
    whatsappConnected: boolean;
    whatsappNumber: string;
    emailConnected: boolean;
    emailAddress: string;
    departments: Dept[];
  }>({
    telegramConnected: false,
    telegramId: '',
    myTelegramPhone: '',
    myTelegramLinked: false,
    myLogin: '',
    myFirmaId: 0,
    myUserId: 0,
    mySessionExists: false,
    mySessionFile: '',
    mySessionPhone: '',
    mySessionMismatch: false,
    twoFaActive: false,
    twoFaHasBot: false,
    twoFaHasSms: false,
    instagramConnected: false,
    instagramAccount: '',
    whatsappConnected: false,
    whatsappNumber: '',
    emailConnected: false,
    emailAddress: '',
    departments: [],
  });
  const [audit, setAudit] = useState<{ rows: AuditRow[]; orphanSessions: Array<{ firmaId: number; userId: number; file: string; phone: string }>; serviceCount: number } | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [tgStep, setTgStep] = useState<'phone' | 'code' | '2fa'>('phone');
  const [tgCode, setTgCode] = useState('');
  const [tg2fa, setTg2fa] = useState('');
  const [syncingTg, setSyncingTg] = useState(false);
  const [newDept, setNewDept] = useState('');
  const [channelModal, setChannelModal] = useState<'ig' | 'wa' | null>(null);
  const [channelAccount, setChannelAccount] = useState('');
  const [channelToken, setChannelToken] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<typeof data>('/api/integrations');
      setData(res);
      setPhoneInput(res.myTelegramPhone || '');
      if (isOwner) {
        const a = await apiFetch<NonNullable<typeof audit>>('/api/admin/telegram-audit');
        setAudit(a);
      }
    } catch {
      // ignore
    }
  }, [apiFetch, isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnlinkSession = async (firmaId: number, userId: number) => {
    if (!window.confirm(`${t('integ.audit_unlink')}: sessions/${firmaId}_${userId}.session ?`)) return;
    setAuditBusy(true);
    try {
      await apiFetch('/api/admin/telegram-audit/unlink-session', {
        method: 'POST',
        body: JSON.stringify({ firmaId, userId }),
      });
      showToast(t('integ.audit_done'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAuditBusy(false);
    }
  };

  const handlePurgeChats = async (payload: { serviceOnly?: boolean; userId?: number; tgPhone?: string }) => {
    const label = payload.serviceOnly ? t('integ.audit_clean_service') : `${t('integ.audit_purge')} (ID ${payload.userId})`;
    if (!window.confirm(`${label}?`)) return;
    setAuditBusy(true);
    try {
      await apiFetch('/api/admin/telegram-audit/purge-chats', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast(t('integ.audit_done'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAuditBusy(false);
    }
  };

  const mapTgError = (msg: string) => {
    switch (msg) {
      case 'TG_INVALID_PHONE':
        return t('integ.web_err_invalid_phone');
      case 'TG_CODE_INVALID':
        return t('integ.web_err_code_invalid');
      case 'TG_CODE_EXPIRED':
        return t('integ.web_err_code_expired');
      case 'TG_2FA_REQUIRED':
        return t('integ.web_err_2fa_required');
      case 'TG_2FA_INVALID':
        return t('integ.web_err_2fa_invalid');
      case 'PHONE_ALREADY_LINKED':
        return t('integ.web_err_phone_linked');
      case 'TG_API_MISSING':
        return t('integ.web_err_api_missing');
      case 'TELETHON_MISSING':
        return t('integ.web_err_telethon');
      default:
        return t('errors.server');
    }
  };

  const handleSendTgCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const res = await apiFetch<{ ok: boolean; phone: string }>('/api/telegram/link/start', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setPhoneInput(res.phone || phoneInput.trim());
      setTgCode('');
      setTg2fa('');
      setTgStep('code');
      showToast(t('integ.web_code_sent'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(mapTgError(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleVerifyTgCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await apiFetch<{ ok: boolean; phone: string }>('/api/telegram/link/verify', {
        method: 'POST',
        body: JSON.stringify({ code: tgCode.trim(), password: tg2fa }),
      });
      setTgStep('phone');
      setTgCode('');
      setTg2fa('');
      showToast(t('integ.web_linked_ok'));
      await refreshAuth();
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TG_2FA_REQUIRED') {
        setTgStep('2fa');
      }
      showToast(mapTgError(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleSyncTgChats = async () => {
    setSyncingTg(true);
    try {
      await apiFetch('/api/telegram/link/sync', { method: 'POST' });
      showToast(t('integ.web_sync_ok'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSyncingTg(false);
    }
  };

  const unlinkMyTelegram = async () => {
    setSavingPhone(true);
    try {
      await apiFetch('/api/telegram/link', { method: 'DELETE' });
      setPhoneInput('');
      setTgStep('phone');
      setTgCode('');
      setTg2fa('');
      await refreshAuth();
      await load();
      showToast(t('integ.web_unlinked_ok'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingPhone(false);
    }
  };

  const openChannelModal = (ch: 'ig' | 'wa') => {
    setChannelModal(ch);
    setChannelAccount(ch === 'ig' ? data.instagramAccount || '' : data.whatsappNumber || '');
    setChannelToken('');
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelModal) return;
    setSavingChannel(true);
    try {
      const url = channelModal === 'ig' ? '/api/integrations/instagram' : '/api/integrations/whatsapp';
      const body =
        channelModal === 'ig'
          ? { account: channelAccount.trim(), token: channelToken.trim() }
          : { phone: channelAccount.trim(), token: channelToken.trim() };
      await apiFetch(url, { method: 'POST', body: JSON.stringify(body) });
      showToast(t('common.saved'));
      setChannelModal(null);
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingChannel(false);
    }
  };

  const handleDisconnectChannel = async () => {
    if (!channelModal) return;
    setSavingChannel(true);
    try {
      await apiFetch(channelModal === 'ig' ? '/api/integrations/instagram' : '/api/integrations/whatsapp', {
        method: 'DELETE',
      });
      showToast(t('integ.web_unlinked_ok'));
      setChannelModal(null);
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingChannel(false);
    }
  };

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.trim()) return;
    try {
      await apiFetch('/api/integrations/department', { method: 'POST', body: JSON.stringify({ nom: newDept }) });
      setNewDept('');
      showToast(t('common.saved'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const deleteDept = async (id: number) => {
    try {
      await apiFetch(`/api/integrations/department/${id}`, { method: 'DELETE' });
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const Badge = ({ ok }: { ok: boolean }) => (
    <span className={`text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>
      {ok ? t('integ.connected') : t('integ.not_connected')}
    </span>
  );

  return (
    <div className="space-y-5">
      {/* Top Row: strictly personal Telegram phone binding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Send size={13} /> {t('integ.tg_acc')}
            </div>
            <Badge ok={data.myTelegramLinked || Boolean(data.telegramId)} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('integ.web_easy_hint')}
          </p>

          {tgStep === 'phone' ? (
            <form onSubmit={handleSendTgCode} className="space-y-2.5">
              <label htmlFor="my-tg-phone" className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {t('integ.my_phone_label')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="my-tg-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={t('inbox.link_phone_placeholder')}
                  className="gt-input flex-1 min-w-[200px] px-3 py-2 text-sm font-mono-num"
                />
                <button
                  type="submit"
                  disabled={savingPhone || !phoneInput.trim()}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingPhone && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('integ.web_send_code')}</span>
                </button>
                {data.mySessionExists && !data.mySessionMismatch && (
                  <button
                    type="button"
                    disabled={syncingTg}
                    onClick={handleSyncTgChats}
                    className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={13} className={syncingTg ? 'animate-spin' : ''} />
                    <span>{t('integ.web_sync_chats')}</span>
                  </button>
                )}
                {(data.myTelegramLinked || data.mySessionExists) && (
                  <button
                    type="button"
                    disabled={savingPhone}
                    onClick={unlinkMyTelegram}
                    className="gt-btn-secondary px-3 py-2 text-xs text-rose-400 hover:border-rose-400 cursor-pointer"
                  >
                    {t('integ.disconnect_phone')}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyTgCode} className="space-y-3 p-3.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)]">
              <div className="text-xs font-semibold text-[var(--text)] font-mono-num">{phoneInput}</div>
              {tgStep === 'code' && (
                <label className="block space-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('integ.web_code_label')}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={tgCode}
                    onChange={(e) => setTgCode(e.target.value)}
                    placeholder={t('integ.web_code_placeholder')}
                    className="gt-input w-full px-3 py-2 text-sm font-mono-num tracking-widest"
                  />
                </label>
              )}
              {tgStep === '2fa' && (
                <label className="block space-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('integ.web_2fa_label')}</span>
                  <input
                    type="password"
                    required
                    value={tg2fa}
                    onChange={(e) => setTg2fa(e.target.value)}
                    placeholder={t('integ.web_2fa_placeholder')}
                    className="gt-input w-full px-3 py-2 text-sm"
                  />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingPhone && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('integ.web_verify')}</span>
                </button>
                <button
                  type="button"
                  disabled={savingPhone}
                  onClick={() => {
                    setTgStep('phone');
                    setTgCode('');
                    setTg2fa('');
                  }}
                  className="gt-btn-secondary px-3 py-2 text-xs cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          )}

          <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-3">
            <span>{t('integ.my_account_only')}</span>
            {data.myTelegramPhone && <span className="font-mono-num text-[var(--text-secondary)]">{data.myTelegramPhone}</span>}
            {data.telegramId && <span className="font-mono-num">TG ID: {data.telegramId}</span>}
            <span className="font-mono-num">Firma: {data.myFirmaId} · User ID: {data.myUserId}</span>
          </div>

          <div className="pt-3 border-t border-[var(--border)] space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">{t('integ.session_status')}</span>
              {data.mySessionMismatch ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--danger)]">
                  <AlertTriangle size={12} /> {t('integ.session_mismatch')} ({data.mySessionPhone})
                </span>
              ) : data.mySessionExists ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                  <CheckCircle2 size={12} /> {t('integ.session_ok')} {data.mySessionPhone ? `(${data.mySessionPhone})` : ''}
                </span>
              ) : (
                <span className="text-[var(--warning)]">{t('integ.session_missing')}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">2FA</span>
              <span className={data.twoFaActive ? 'text-[var(--success)] font-semibold' : 'text-[var(--text-muted)]'}>
                {data.twoFaActive
                  ? `${t('integ.twofa_active')} (${[data.twoFaHasBot ? 'Telegram Bot' : '', data.twoFaHasSms ? 'SMS' : ''].filter(Boolean).join(' + ')})`
                  : t('integ.twofa_inactive')}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Megaphone size={13} /> {t('integ.tg_channel')}
            </div>
            <Badge ok={false} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('integ.tg_channel_desc')}</p>
          <button
            type="button"
            onClick={() => onNavigate(isOwner ? '/bot' : '/support')}
            className="gt-btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send size={13} /> {isOwner ? t('integ.make_admin') : t('nav.support')}
          </button>
        </div>
      </div>

      {/* Owner-only Telegram Session Audit & Fix Panel */}
      {isOwner && audit && (
        <div className="gt-card p-6 space-y-4 border-[var(--accent-border)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                <ShieldAlert size={15} className="text-[var(--accent)]" /> {t('integ.audit_title')}
              </div>
              <p className="text-xs text-[var(--text-muted)] max-w-2xl">{t('integ.audit_desc')}</p>
            </div>
            {audit.serviceCount > 0 && (
              <button
                type="button"
                disabled={auditBusy}
                onClick={() => handlePurgeChats({ serviceOnly: true })}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--danger)] cursor-pointer"
              >
                <Trash2 size={13} /> {t('integ.audit_clean_service')} ({audit.serviceCount})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full gt-table text-xs">
              <thead>
                <tr>
                  <th>ID / Firma</th>
                  <th>Akkaunt</th>
                  <th>CRM raqam</th>
                  <th>VPS Sessiya</th>
                  <th className="text-right">TG chatlar</th>
                  <th>Holat</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {audit.rows.map((r) => {
                  const hasIssue = r.mismatch || r.duplicate || r.wrongFirmaFile;
                  return (
                    <tr key={r.id}>
                      <td className="font-mono-num whitespace-nowrap">
                        #{r.id} · F:{r.expectedFirma}
                        <div className="text-[10px] text-[var(--text-muted)]">{r.firma_nom}</div>
                      </td>
                      <td>
                        <div className="font-semibold text-[var(--text)]">{r.ism}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {r.login} · {t(`role.${r.rol}`)}
                        </div>
                      </td>
                      <td className="font-mono-num whitespace-nowrap">
                        <div>{r.telegram_raqam || '—'}</div>
                        {r.tg_chat && <div className="text-[10px] text-[var(--text-muted)]">Bot: {r.tg_chat}</div>}
                      </td>
                      <td className="font-mono-num whitespace-nowrap">
                        {r.session ? (
                          <>
                            <div className="text-[var(--text)]">{r.session.file}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">{r.session.phone || '—'}</div>
                          </>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="text-right font-mono-num">{r.totalTgChats}</td>
                      <td>
                        {hasIssue ? (
                          <span className="inline-flex flex-col gap-0.5 text-[10px] font-bold text-[var(--danger)]">
                            {r.mismatch && <span>{t('integ.audit_mismatch')}</span>}
                            {r.duplicate && <span>{t('integ.audit_duplicate')}</span>}
                            {r.wrongFirmaFile && <span>{t('integ.audit_wrong_firma')}</span>}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-[var(--success)]">{t('integ.audit_ok')}</span>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {r.session && (
                            <button
                              type="button"
                              disabled={auditBusy}
                              onClick={() => handleUnlinkSession(r.session!.firmaId, r.session!.userId)}
                              className="gt-btn-secondary px-2 py-1 text-[10px] text-[var(--danger)] cursor-pointer"
                            >
                              {t('integ.audit_unlink')}
                            </button>
                          )}
                          {r.totalTgChats > 0 && (
                            <button
                              type="button"
                              disabled={auditBusy}
                              onClick={() => handlePurgeChats({ userId: r.id })}
                              className="gt-btn-secondary px-2 py-1 text-[10px] cursor-pointer"
                            >
                              {t('integ.audit_purge')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Other Connections */}
      <div className="gt-card p-6 space-y-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.other')}</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => openChannelModal('ig')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <Instagram size={16} className="text-pink-400" /> Instagram
              </div>
              {data.instagramAccount && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.instagramAccount}</div>
              )}
            </div>
            <Badge ok={data.instagramConnected} />
          </button>
          <button
            type="button"
            onClick={() => openChannelModal('wa')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <MessageCircle size={16} className="text-emerald-400" /> WhatsApp
              </div>
              {data.whatsappNumber && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.whatsappNumber}</div>
              )}
            </div>
            <Badge ok={data.whatsappConnected} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/pochta')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
                <Mail size={16} className="text-sky-400" /> Pochta
              </div>
              {data.emailAddress && (
                <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate mt-0.5">{data.emailAddress}</div>
              )}
            </div>
            <Badge ok={data.emailConnected} />
          </button>
        </div>
      </div>

      {/* Instagram / WhatsApp Connect Modal */}
      {channelModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveChannel} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
                {channelModal === 'ig' ? (
                  <>
                    <Instagram size={16} className="text-pink-400" /> {t('integ.ig_connect')}
                  </>
                ) : (
                  <>
                    <MessageCircle size={16} className="text-emerald-400" /> {t('integ.wa_connect')}
                  </>
                )}
              </h3>
              <button type="button" onClick={() => setChannelModal(null)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[11px] space-y-1.5 text-[var(--text-secondary)]">
              <div className="font-semibold text-[var(--text)]">{t('integ.webhook_label')}</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate px-2 py-1 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[10px]">
                  {`${window.location.origin}/api/${channelModal === 'ig' ? 'instagram' : 'whatsapp'}/webhook`}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `${window.location.origin}/api/${channelModal === 'ig' ? 'instagram' : 'whatsapp'}/webhook`
                    );
                    showToast(t('common.saved'));
                  }}
                  className="gt-btn-secondary p-1.5 cursor-pointer"
                  aria-label="Copy webhook URL"
                >
                  <Copy size={12} />
                </button>
              </div>
              <p className="text-[10px] text-[var(--text-muted)] leading-relaxed">{t('integ.ch_hint')}</p>
            </div>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{channelModal === 'ig' ? t('integ.ig_account_label') : t('integ.wa_phone_label')}</span>
              <input
                type={channelModal === 'ig' ? 'text' : 'tel'}
                required
                value={channelAccount}
                onChange={(e) => setChannelAccount(e.target.value)}
                placeholder={channelModal === 'ig' ? '@grandturan_travel' : '+998901234567'}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{t('integ.ch_token_label')}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={channelToken}
                onChange={(e) => setChannelToken(e.target.value)}
                placeholder={t('integ.ch_token_placeholder')}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              {(channelModal === 'ig' ? data.instagramConnected : data.whatsappConnected) ? (
                <button
                  type="button"
                  disabled={savingChannel}
                  onClick={handleDisconnectChannel}
                  className="gt-btn-secondary px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
                >
                  {t('mail.disconnect')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setChannelModal(null)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingChannel}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingChannel && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('common.save')}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Departments grid matching image_cb2abbcc.png */}
      <div className="gt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.departments')}</div>
          <form onSubmit={addDept} className="flex items-center gap-2">
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder={t('integ.dept_placeholder')}
              className="gt-input px-3 py-1.5 text-xs w-56"
            />
            <button type="submit" className="gt-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer">
              <Plus size={13} /> {t('integ.add_dept')}
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {data.departments.map((d) => (
            <div key={d.id} className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                  <Building2 size={14} className="text-[var(--accent)]" /> {d.nom}
                </div>
                <button type="button" onClick={() => deleteDept(d.id)} className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Telegram</span>
                  <Badge ok={d.telegram_holat === 'ulangan'} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Instagram</span>
                  <Badge ok={d.instagram_holat === 'ulangan'} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
