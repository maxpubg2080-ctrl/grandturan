import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, Instagram, Mail, Megaphone, MessageCircle, Plus, Send, ShieldAlert, Trash2 } from 'lucide-react';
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
  const [newDept, setNewDept] = useState('');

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

  const saveMyTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const res = await apiFetch<{ ok: boolean; myTelegramPhone: string }>('/api/integrations/my-telegram', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setData((prev) => ({
        ...prev,
        myTelegramPhone: res.myTelegramPhone,
        myTelegramLinked: true,
        telegramConnected: true,
      }));
      await refreshAuth();
      showToast(t('inbox.phone_linked_ok'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'errors.server';
      showToast(t(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const unlinkMyTelegram = async () => {
    setSavingPhone(true);
    try {
      await apiFetch('/api/integrations/my-telegram', { method: 'DELETE' });
      setPhoneInput('');
      setData((prev) => ({
        ...prev,
        myTelegramPhone: '',
        myTelegramLinked: false,
        telegramConnected: Boolean(prev.telegramId),
      }));
      await refreshAuth();
      showToast(t('inbox.phone_unlinked_ok'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingPhone(false);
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
            {t('integ.my_phone_hint', { login: data.myLogin || user?.login || '' })}
          </p>
          <form onSubmit={saveMyTelegram} className="space-y-2.5">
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
              <button type="submit" disabled={savingPhone || !phoneInput.trim()} className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
                {t('integ.save_phone')}
              </button>
              {data.myTelegramLinked && (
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
            {(!data.mySessionExists || data.mySessionMismatch) && (
              <div className="mt-2 p-3 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] space-y-1.5">
                <div className="font-semibold text-[var(--text)]">{t('integ.step2_title')}</div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{t('integ.step2_desc')}</p>
                <code className="block px-2.5 py-1.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[var(--text)] select-all">
                  cd /var/www/grandturan &amp;&amp; bash ulash.sh
                </code>
                <div className="text-[10px] font-mono-num text-[var(--text-muted)]">
                  Firma ID: <strong className="text-[var(--text)]">{data.myFirmaId}</strong> · User ID: <strong className="text-[var(--text)]">{data.myUserId}</strong>
                </div>
              </div>
            )}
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
          <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <Instagram size={16} className="text-pink-400" /> Instagram
            </div>
            <Badge ok={data.instagramConnected} />
          </div>
          <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <MessageCircle size={16} className="text-emerald-400" /> WhatsApp
            </div>
            <Badge ok={data.whatsappConnected} />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/pochta')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <Mail size={16} className="text-sky-400" /> Pochta
            </div>
            <Badge ok={data.emailConnected} />
          </button>
        </div>
      </div>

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
