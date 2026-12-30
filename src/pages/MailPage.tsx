import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  Mail,
  Paperclip,
  Plane,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';

interface MailMsg {
  id: number;
  papka: 'inbox' | 'sent';
  kimdan: string;
  kimdan_ism: string;
  kimga: string;
  mavzu: string;
  matn: string;
  oqildi: number;
  biriktirma: string;
  vaqt: string;
}

export function MailPage() {
  const { t, locale, apiFetch, showToast } = useApp();
  const [folder, setFolder] = useState<'inbox' | 'unread' | 'sent'>('inbox');
  const [q, setQ] = useState('');
  const [account, setAccount] = useState('');
  const [server, setServer] = useState('imap.gmail.com');
  const [smtpServer, setSmtpServer] = useState('smtp.gmail.com');
  const [hasAppPassword, setHasAppPassword] = useState(false);
  const [lastSync, setLastSync] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [flightAnalysisMsg, setFlightAnalysisMsg] = useState<string>('');
  const [connecting, setConnecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [counts, setCounts] = useState({ inbox: 0, unread: 0, sent: 0 });
  const [messages, setMessages] = useState<MailMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<MailMsg | null>(null);

  // Compose & connect modals
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState({ kimga: '', mavzu: '', matn: '' });
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectForm, setConnectForm] = useState({
    email: '',
    server: 'imap.gmail.com',
    smtpServer: 'smtp.gmail.com',
    appPassword: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        account: string;
        server: string;
        smtpServer?: string;
        hasAppPassword?: boolean;
        lastSync?: string;
        counts: typeof counts;
        messages: MailMsg[];
      }>(`/api/mail?folder=${folder}&q=${encodeURIComponent(q)}`);
      setAccount(res.account || '');
      setServer(res.server || 'imap.gmail.com');
      setSmtpServer(res.smtpServer || 'smtp.gmail.com');
      setHasAppPassword(Boolean(res.hasAppPassword));
      setLastSync(res.lastSync || '');
      setCounts(res.counts);
      setMessages(res.messages || []);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, folder, q, showToast, t]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async () => {
    if (!hasAppPassword) {
      setConnectForm({ email: account, server, smtpServer, appPassword: '' });
      setConnectOpen(true);
      showToast(t('mail.not_connected'));
      return;
    }
    setSyncing(true);
    try {
      const res = await apiFetch<{ ok: boolean; synced: number; lastSync: string }>('/api/mail/sync', {
        method: 'POST',
      });
      showToast(`${t('mail.sync_ok')}: ${res.synced}`);
      await load();
    } catch (err) {
      const key = err instanceof Error ? err.message : '';
      if (key === 'MAIL_AUTH_FAILED') showToast(t('mail.auth_failed'));
      else if (key === 'MAIL_NOT_CONNECTED') showToast(t('mail.not_connected'));
      else showToast(t('errors.server'));
    } finally {
      setSyncing(false);
    }
  };

  const handleAnalyzeFlights = async () => {
    setAnalyzing(true);
    setFlightAnalysisMsg('');
    try {
      const res = await apiFetch<{ ok: boolean; checked?: number; alertsSent?: number; summary?: string }>(
        '/api/mail/analyze-flights',
        { method: 'POST' }
      );
      const count = res.alertsSent || 0;
      const checked = res.checked || 0;
      const msg =
        locale === 'ru'
          ? `Проверено писем: ${checked}. Отправлено уведомлений в Telegram: ${count}.`
          : locale === 'en'
          ? `Checked emails: ${checked}. Telegram alerts sent: ${count}.`
          : `Tekshirilgan xatlar: ${checked} ta. Telegramga yuborilgan ogohlantirishlar: ${count} ta.`;
      setFlightAnalysisMsg(res.summary ? `${msg} ${res.summary}` : msg);
      showToast(msg);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setAnalyzing(false);
    }
  };

  const openMessage = async (msg: MailMsg) => {
    setSelected(msg);
    if (!msg.oqildi && msg.papka === 'inbox') {
      try {
        await apiFetch(`/api/mail/${msg.id}/read`, { method: 'POST' });
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, oqildi: 1 } : m)));
        setCounts((c) => ({ ...c, unread: Math.max(0, c.unread - 1) }));
      } catch {
        // ignore
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAppPassword) {
      showToast(t('mail.not_connected'));
      setConnectForm({ email: account, server, smtpServer, appPassword: '' });
      setConnectOpen(true);
      return;
    }
    setSending(true);
    try {
      await apiFetch('/api/mail/send', { method: 'POST', body: JSON.stringify(composeForm) });
      showToast(t('mail.sent_real'));
      setComposeOpen(false);
      setComposeForm({ kimga: '', mavzu: '', matn: '' });
      setFolder('sent');
      load();
    } catch (err) {
      const key = err instanceof Error ? err.message : '';
      if (key === 'MAIL_NOT_CONNECTED') showToast(t('mail.not_connected'));
      else if (key === 'MAIL_SEND_FAILED') showToast(t('mail.send_failed'));
      else showToast(t('errors.server'));
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/mail/${id}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (selected?.id === id) setSelected(null);
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      await apiFetch('/api/mail/connect', { method: 'POST', body: JSON.stringify(connectForm) });
      showToast(t('mail.connected_ok'));
      setConnectOpen(false);
      await load();
      if (connectForm.appPassword.trim()) {
        try {
          const syncRes = await apiFetch<{ synced: number }>('/api/mail/sync', { method: 'POST' });
          showToast(`${t('mail.sync_ok')}: ${syncRes.synced}`);
          await load();
        } catch {
          // connected OK even if first sync failed
        }
      }
    } catch (err) {
      const key = err instanceof Error ? err.message : '';
      if (key === 'MAIL_AUTH_FAILED') showToast(t('mail.auth_failed'));
      else if (key === 'MAIL_INVALID_SERVER') showToast(t('mail.invalid_server'));
      else if (key === 'MAIL_NOT_CONNECTED') showToast(t('mail.not_connected'));
      else showToast(t('errors.server'));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setConnecting(true);
    try {
      await apiFetch('/api/mail/disconnect', { method: 'DELETE' });
      showToast(t('mail.disconnected_ok'));
      setConnectOpen(false);
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text-secondary)]">
          <User size={14} className={hasAppPassword ? 'text-emerald-400' : 'text-[var(--text-muted)]'} />
          <span className="font-mono-num">{account || t('mail.not_connected_badge')}</span>
          {hasAppPassword && lastSync && (
            <span className="text-[10px] text-[var(--text-muted)] hidden sm:inline">
              · {t('mail.last_sync')}: {lastSync}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[260px]">
          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('mail.search')}
              className="gt-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setComposeForm({ kimga: '', mavzu: '', matn: '' });
              setComposeOpen(true);
            }}
            className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap cursor-pointer"
          >
            <Plus size={14} /> {t('mail.compose')}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            title={t('mail.sync_btn')}
            aria-label={t('mail.sync_btn')}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={14} className={syncing || loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">{t('mail.sync_btn')}</span>
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyzeFlights}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Plane size={14} className="text-sky-400" />}
            <span>
              {locale === 'ru' ? 'AI проверка рейсов' : locale === 'en' ? 'AI Flight Check' : 'AI reys tekshirish'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConnectForm({ email: account, server, smtpServer, appPassword: '' });
              setConnectOpen(true);
            }}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap cursor-pointer"
          >
            <Settings2 size={14} /> {t('mail.connect')}
          </button>
        </div>
      </div>

      {flightAnalysisMsg && (
        <div className="gt-card px-4 py-2.5 border-[var(--accent-border)] bg-[var(--accent-weak)] flex items-center justify-between gap-2 text-xs text-[var(--text)]">
          <span>{flightAnalysisMsg}</span>
          <button
            type="button"
            onClick={() => setFlightAnalysisMsg('')}
            className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label={t('common.close')}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Mail List Card matching image_bd0b29e0.png */}
      <div className="gt-card overflow-hidden">
        {/* Folder Tabs */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFolder('inbox')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              folder === 'inbox'
                ? 'bg-[var(--accent-weak)] text-[var(--accent)] border border-[var(--accent-border)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] border border-transparent'
            }`}
          >
            <span>{t('mail.inbox')}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono-num text-[10px] font-bold">
              {counts.inbox}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFolder('unread')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              folder === 'unread'
                ? 'bg-[var(--accent-weak)] text-[var(--accent)] border border-[var(--accent-border)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] border border-transparent'
            }`}
          >
            <span>{t('mail.unread')}</span>
            {counts.unread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-mono-num text-[10px] font-bold">
                {counts.unread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setFolder('sent')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              folder === 'sent'
                ? 'bg-[var(--accent-weak)] text-[var(--accent)] border border-[var(--accent-border)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] border border-transparent'
            }`}
          >
            <span>{t('mail.sent')}</span>
            <span className="text-[10px] font-mono-num text-[var(--text-muted)]">{counts.sent}</span>
          </button>
        </div>

        {/* Rows */}
        <div className="divide-y divide-[var(--border)]">
          {messages.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
              <Mail size={26} className="opacity-40" />
              <span>{t('mail.empty')}</span>
            </div>
          ) : (
            messages.map((m) => {
              const unread = !m.oqildi && m.papka === 'inbox';
              const sender = m.papka === 'sent' ? `→ ${m.kimga}` : m.kimdan_ism || m.kimdan;
              const dateShort = (m.vaqt || '').slice(5, 16).replace('-', '.');
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openMessage(m)}
                  className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-[var(--surface-subtle)] transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <div className={`w-28 sm:w-36 shrink-0 text-xs truncate ${unread ? 'font-bold text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>
                    {sender}
                  </div>
                  <div className="min-w-0 flex-1 flex items-center gap-2 text-xs">
                    {unread && <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />}
                    <span className={`truncate max-w-[260px] sm:max-w-[360px] shrink-0 ${unread ? 'font-bold text-[var(--text)]' : 'font-medium text-[var(--text-secondary)]'}`}>
                      {m.mavzu}
                    </span>
                    <span className="hidden md:inline text-[var(--text-muted)] truncate">— {m.matn}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono-num text-[var(--text-muted)]">
                    {m.biriktirma && <Paperclip size={13} className="text-[var(--accent)]" />}
                    <span>{dateShort}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Message Reader Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="gt-popover w-full max-w-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[var(--text)]">{selected.mavzu}</h3>
                <div className="text-xs text-[var(--text-muted)] mt-1 font-mono-num">
                  {selected.kimdan_ism ? `${selected.kimdan_ism} <${selected.kimdan}>` : selected.kimdan} → {selected.kimga} · {selected.vaqt}
                </div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap min-h-[120px]">
              {selected.matn}
            </div>

            {selected.biriktirma && (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] text-xs font-medium text-[var(--text)]">
                <Paperclip size={14} className="text-[var(--accent)]" />
                <span>{selected.biriktirma}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => handleDelete(selected.id)}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
              >
                <Trash2 size={14} /> {t('common.delete')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposeForm({
                    kimga: selected.kimdan,
                    mavzu: selected.mavzu.startsWith('Re:') ? selected.mavzu : `Re: ${selected.mavzu}`,
                    matn: '',
                  });
                  setSelected(null);
                  setComposeOpen(true);
                }}
                className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Reply size={14} /> {t('mail.reply')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compose Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSend} className="gt-popover w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)]">{t('mail.compose')}</h3>
              <button type="button" onClick={() => setComposeOpen(false)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <input
              type="email"
              required
              value={composeForm.kimga}
              onChange={(e) => setComposeForm({ ...composeForm, kimga: e.target.value })}
              placeholder={t('mail.to')}
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={composeForm.mavzu}
              onChange={(e) => setComposeForm({ ...composeForm, mavzu: e.target.value })}
              placeholder={t('mail.subject')}
              className="gt-input w-full px-3 py-2 text-xs"
            />
            <textarea
              rows={6}
              required
              value={composeForm.matn}
              onChange={(e) => setComposeForm({ ...composeForm, matn: e.target.value })}
              placeholder={t('mail.body')}
              className="gt-input w-full px-3 py-2 text-xs resize-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setComposeOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={sending}
                className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{t('mail.send')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Connect Gmail / IMAP / SMTP Modal */}
      {connectOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleConnect} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)]">{t('mail.connect')}</h3>
              <button type="button" onClick={() => setConnectOpen(false)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[11px] space-y-1 text-[var(--text-secondary)]">
              <div className="font-semibold text-[var(--text)]">{t('mail.guide_title')}</div>
              <div>{t('mail.guide_step1')}</div>
              <div>{t('mail.guide_step2')}</div>
              <div>{t('mail.guide_step3')}</div>
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 pt-1 font-semibold text-[var(--accent)] hover:underline"
              >
                {t('mail.guide_link')} <ExternalLink size={11} />
              </a>
            </div>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{t('mail.email_addr')}</span>
              <input
                type="email"
                required
                value={connectForm.email}
                onChange={(e) => setConnectForm({ ...connectForm, email: e.target.value })}
                placeholder="siz@gmail.com"
                className="gt-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{t('mail.app_password')}</span>
              <input
                type="password"
                autoComplete="new-password"
                required={!hasAppPassword}
                value={connectForm.appPassword}
                onChange={(e) => setConnectForm({ ...connectForm, appPassword: e.target.value })}
                placeholder={hasAppPassword ? t('mail.app_password_saved') : t('mail.app_password_placeholder')}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs text-[var(--text-muted)]">
                <span>{t('mail.server')}</span>
                <input
                  type="text"
                  required
                  value={connectForm.server}
                  onChange={(e) => setConnectForm({ ...connectForm, server: e.target.value })}
                  className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                />
              </label>
              <label className="block space-y-1 text-xs text-[var(--text-muted)]">
                <span>{t('mail.smtp_server')}</span>
                <input
                  type="text"
                  required
                  value={connectForm.smtpServer}
                  onChange={(e) => setConnectForm({ ...connectForm, smtpServer: e.target.value })}
                  className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {hasAppPassword ? (
                <button
                  type="button"
                  disabled={connecting}
                  onClick={handleDisconnect}
                  className="gt-btn-secondary px-3 py-2 text-xs text-[var(--danger)] cursor-pointer"
                >
                  {t('mail.disconnect')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setConnectOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={connecting}
                  className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  {connecting && <Loader2 size={13} className="animate-spin" />}
                  <span>{t('common.save')}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
