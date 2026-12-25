import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Lock, Send, Sparkles, Star, UserPlus, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { SegmentedTabs } from '../components/UI';
import { fmtDateTime } from '../shared/i18n-core';

interface ChatRow {
  id: number;
  kanal: 'tg' | 'ig' | 'wa';
  ism: string;
  oxirgi_matn: string;
  oxirgi_vaqt: string;
  oqilmagan: number;
  mijoz_id: number | null;
  masul_nom: string;
  tg_phone?: string;
}

interface MessageRow {
  id: number;
  kim: 'mijoz' | 'xodim';
  matn: string;
  vaqt: string;
  yuborilgan: number;
  baho: string;
  ball: number | null;
}

const CHANNEL_LABEL: Record<string, string> = { tg: 'TG', ig: 'IG', wa: 'WA' };

export function InboxPage() {
  const { t, user, apiFetch, showToast, readOnly, refreshAuth } = useApp();
  const [channel, setChannel] = useState('all');
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [reply, setReply] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [aiReport, setAiReport] = useState<{ text: string; sentToBot: boolean; chatCount: number } | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [linkingPhone, setLinkingPhone] = useState(false);

  const chatSeqRef = useRef(0);
  const msgSeqRef = useRef(0);
  const myTgPhone = String(user?.telegram_raqam || '').trim();

  const loadChats = useCallback(async (opts?: { keepSelection?: boolean }) => {
    const seq = ++chatSeqRef.current;
    setLoadingChats(true);
    try {
      const rows = await apiFetch<ChatRow[]>(`/api/chats?kanal=${channel}`);
      if (seq !== chatSeqRef.current) return;
      setChats(rows);
      setSelectedId((prev) => {
        if (opts?.keepSelection && prev && rows.some((r) => r.id === prev)) return prev;
        return rows.length > 0 ? rows[0].id : null;
      });
    } catch {
      // ignore
    } finally {
      if (seq === chatSeqRef.current) setLoadingChats(false);
    }
  }, [apiFetch, channel]);

  const loadMessages = useCallback(async (id: number) => {
    const seq = ++msgSeqRef.current;
    try {
      const data = await apiFetch<{ chat: ChatRow; messages: MessageRow[] }>(`/api/chats/${id}/messages`);
      if (seq !== msgSeqRef.current) return;
      setMessages(data.messages);
      setChats((prev) => prev.map((c) => (c.id === id ? { ...c, oqilmagan: 0 } : c)));
    } catch {
      if (seq === msgSeqRef.current) setMessages([]);
    }
  }, [apiFetch]);

  useEffect(() => {
    setAiSuggestions('');
    setMessages([]);
    loadChats({ keepSelection: false });
  }, [loadChats]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  const linkPersonalPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setLinkingPhone(true);
    try {
      await apiFetch('/api/integrations/my-telegram', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setPhoneInput('');
      await refreshAuth();
      showToast(t('inbox.phone_linked_ok'));
      loadChats({ keepSelection: true });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setLinkingPhone(false);
    }
  };

  const activeChat = chats.find((c) => c.id === selectedId) || null;

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !reply.trim()) return;
    try {
      await apiFetch(`/api/chats/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ matn: reply.trim() }),
      });
      setReply('');
      setAiSuggestions('');
      loadMessages(selectedId);
      loadChats({ keepSelection: true });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const runAiReply = async () => {
    if (!selectedId) return;
    setAiBusy(true);
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/javob', {
        method: 'POST',
        body: JSON.stringify({ chatId: selectedId }),
      });
      setAiSuggestions(res.text);
    } catch {
      showToast(t('settings.ai_unavailable'));
    } finally {
      setAiBusy(false);
    }
  };

  const runAiScore = async (msgId: number) => {
    setAiBusy(true);
    try {
      const res = await apiFetch<{ baho: string; ball: number }>('/api/ai/baho', {
        method: 'POST',
        body: JSON.stringify({ messageId: msgId }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, baho: res.baho, ball: res.ball } : m)));
      showToast(`${t('inbox.ai_score_label')}: ${res.ball}/100`);
    } catch {
      showToast(t('settings.ai_unavailable'));
    } finally {
      setAiBusy(false);
    }
  };

  const runAiReport = async () => {
    setReportBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; text: string; chatCount: number; sentToBot: boolean }>('/api/ai/tahrir-hisobot', {
        method: 'POST',
      });
      setAiReport({ text: res.text, sentToBot: res.sentToBot, chatCount: res.chatCount });
      if (res.chatCount === 0) {
        showToast(t('inbox.ai_report_empty'));
      } else if (res.sentToBot) {
        showToast(t('inbox.ai_report_sent'));
      } else {
        showToast(t('inbox.ai_report_preview'));
      }
    } catch {
      showToast(t('settings.ai_unavailable'));
    } finally {
      setReportBusy(false);
    }
  };

  const convertToClient = async () => {
    if (!selectedId) return;
    try {
      await apiFetch(`/api/chats/${selectedId}/convert`, { method: 'POST' });
      showToast(t('common.saved'));
      loadChats({ keepSelection: true });
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={channel}
          onChange={setChannel}
          options={[
            { value: 'all', label: t('inbox.channel_all') },
            { value: 'tg', label: t('inbox.channel_tg') },
            { value: 'ig', label: t('inbox.channel_ig') },
            { value: 'wa', label: t('inbox.channel_wa') },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reportBusy}
            onClick={runAiReport}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-60"
          >
            <Bot size={13} className="text-[var(--accent)]" />
            <span>{reportBusy ? t('common.loading') : t('inbox.ai_report_btn')}</span>
          </button>
          <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]">
            <Lock size={12} className="text-[var(--accent)]" />
            <span>
              {t('inbox.private_scope_label')}: <strong className="text-[var(--text)]">{user?.login}</strong>
              {myTgPhone ? <span className="font-mono-num ml-1.5 text-[var(--text-secondary)]">· {myTgPhone}</span> : null}
            </span>
          </div>
        </div>
      </div>

      {aiReport && (
        <div className="gt-card p-4 border-[var(--accent-border)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
              <Bot size={14} className="text-[var(--accent)]" />
              <span>
                {aiReport.chatCount === 0
                  ? t('inbox.ai_report_empty')
                  : aiReport.sentToBot
                  ? t('inbox.ai_report_sent')
                  : t('inbox.ai_report_preview')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAiReport(null)}
              aria-label={t('common.close')}
              className="p-1 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
          <div className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap max-h-60 overflow-y-auto bg-[var(--surface-subtle)] border border-[var(--border)] rounded-[var(--radius-sm)] p-3">
            {aiReport.text}
          </div>
        </div>
      )}

      {!myTgPhone && (channel === 'tg' || channel === 'all') && (
        <div className="gt-card p-4 border-[var(--accent-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[var(--text)]">{t('inbox.no_tg_linked_title')}</div>
            <div className="text-[11px] text-[var(--text-muted)] max-w-2xl">{t('inbox.no_tg_linked_desc')}</div>
          </div>
          <form onSubmit={linkPersonalPhone} className="flex items-center gap-2 shrink-0">
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder={t('inbox.link_phone_placeholder')}
              aria-label={t('integ.my_phone_label')}
              className="gt-input px-3 py-1.5 text-xs font-mono-num w-44"
            />
            <button type="submit" disabled={linkingPhone || !phoneInput.trim()} className="gt-btn-primary px-3.5 py-1.5 text-xs cursor-pointer">
              {t('inbox.link_phone_btn')}
            </button>
          </form>
        </div>
      )}

      <div className="gt-card overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[540px]">
        {/* Left pane: thread list */}
        <div className="border-r border-[var(--border)] flex flex-col max-h-[600px] overflow-y-auto">
          {loadingChats && chats.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.loading')}</div>
          ) : chats.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.empty')}</div>
          ) : (
            chats.map((c) => {
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { setSelectedId(c.id); setAiSuggestions(''); }}
                  className={`w-full text-left px-4 py-3 border-b border-[var(--border)] transition-colors cursor-pointer ${
                    active ? 'bg-[var(--accent-weak)]' : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text)] truncate">{c.ism}</span>
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                      {CHANNEL_LABEL[c.kanal] || c.kanal.toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)] truncate">{c.oxirgi_matn}</span>
                    {c.oqilmagan > 0 && (
                      <span className="font-mono-num text-[11px] font-semibold text-[var(--accent)] shrink-0">
                        {c.oqilmagan}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right pane: messages */}
        <div className="md:col-span-2 flex flex-col">
          {!activeChat ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
              {t('inbox.select_chat')}
            </div>
          ) : (
            <>
              <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-[var(--text)]">{activeChat.ism}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {t(`inbox.channel_${activeChat.kanal}`)} · {activeChat.masul_nom || '—'}
                  </div>
                </div>
                {!activeChat.mijoz_id && (
                  <button type="button" onClick={convertToClient} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                    <UserPlus size={14} /> {t('inbox.convert_client')}
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px]">
                {messages.map((m) => {
                  const isOut = m.kim === 'xodim';
                  return (
                    <div key={m.id} className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-[var(--radius-sm)] text-sm ${
                          isOut
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{m.matn}</div>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono-num">{fmtDateTime(m.vaqt)}</span>
                        {isOut && (
                          <button
                            type="button"
                            disabled={aiBusy}
                            onClick={() => runAiScore(m.id)}
                            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            <Star size={11} /> {m.ball !== null ? `${m.ball}/100` : t('inbox.ai_score')}
                          </button>
                        )}
                      </div>
                      {m.baho && (
                        <div className="mt-1 max-w-[82%] px-3 py-2 text-xs rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] whitespace-pre-wrap">
                          {m.baho}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {aiSuggestions && (
                <div className="mx-5 mb-2 p-3 text-xs rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[var(--text)] whitespace-pre-wrap">
                  {aiSuggestions}
                </div>
              )}

              <form onSubmit={sendReply} className="p-4 border-t border-[var(--border)] flex items-center gap-2">
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={runAiReply}
                  title={t('inbox.ai_reply')}
                  aria-label={t('inbox.ai_reply')}
                  className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs shrink-0 cursor-pointer"
                >
                  <Sparkles size={14} /> <span className="hidden sm:inline">{t('inbox.ai_reply')}</span>
                </button>
                <input
                  type="text"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder={t('inbox.reply_placeholder')}
                  className="gt-input flex-1 px-3 py-2 text-sm min-w-0"
                />
                <button type="submit" disabled={readOnly || !reply.trim()} className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs shrink-0 cursor-pointer">
                  <Send size={14} /> {t('inbox.send')}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
