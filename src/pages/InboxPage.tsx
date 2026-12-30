import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Mic,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { SegmentedTabs } from '../components/UI';
import { ChatMediaBubble } from '../components/ChatMediaBubble';
import { fmtDateTime } from '../shared/i18n-core';
import { formatRecordingTime } from '../shared/chat-media';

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
  kim: 'mijoz' | 'xodim' | 'bot';
  matn: string;
  vaqt: string;
  yuborilgan: number;
  baho: string;
  ball: number | null;
  fayl_yol?: string;
  media_type?: string;
  media_name?: string;
}

const CHANNEL_LABEL: Record<string, string> = { tg: 'TG', ig: 'IG', wa: 'WA' };
const FALLBACK_MEDIA_LABELS = new Set(['[Rasm]', '[Ovozli xabar]', '[Fayl]']);

function isAutoMediaCaption(text: string): boolean {
  const t = String(text || '').trim();
  return !t || FALLBACK_MEDIA_LABELS.has(t) || t.startsWith('[Fayl: ');
}

export function InboxPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const { t, user, apiFetch, authHeaders, showToast, readOnly, refreshAuth } = useApp();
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

  // Media & voice states
  const [uploading, setUploading] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [msgError, setMsgError] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [lightbox, setLightbox] = useState<{ url: string; label: string } | null>(null);

  const chatSeqRef = useRef(0);
  const msgSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  const prevSelectedRef = useRef<number | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recCancelledRef = useRef(false);

  const myTgPhone = String(user?.telegram_raqam || '').trim();

  const stopRecordingResources = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setRecording(false);
    setRecSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      recCancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopRecordingResources();
    };
  }, [stopRecordingResources]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const loadChats = useCallback(async (opts?: { keepSelection?: boolean; silent?: boolean }) => {
    const seq = ++chatSeqRef.current;
    if (!opts?.silent) setLoadingChats(true);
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
      if (seq === chatSeqRef.current && !opts?.silent) setLoadingChats(false);
    }
  }, [apiFetch, channel]);

  const loadMessages = useCallback(async (id: number) => {
    const seq = ++msgSeqRef.current;
    try {
      const data = await apiFetch<{ chat: ChatRow; messages: MessageRow[] }>(`/api/chats/${id}/messages`);
      if (seq !== msgSeqRef.current) return;
      setMsgError(false);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setChats((prev) => prev.map((c) => (c.id === id ? { ...c, oqilmagan: 0 } : c)));
    } catch {
      if (seq === msgSeqRef.current) {
        setMsgError(true);
      }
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

  // Live 5-second polling like Telegram
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      loadChats({ keepSelection: true, silent: true });
      if (selectedId) {
        loadMessages(selectedId);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [selectedId, loadChats, loadMessages]);

  // Auto-scroll on chat switch or new message
  useEffect(() => {
    const switched = prevSelectedRef.current !== selectedId;
    const grew = messages.length > prevMsgCountRef.current;
    if ((switched || grew) && messages.length > 0) {
      endOfMessagesRef.current?.scrollIntoView({ behavior: switched ? 'auto' : 'smooth' });
    }
    prevSelectedRef.current = selectedId;
    prevMsgCountRef.current = messages.length;
  }, [messages, selectedId]);

  const uploadMediaFile = useCallback(
    async (file: File | Blob, filename: string, mediaType?: 'voice' | 'image' | 'file') => {
      if (!selectedId || readOnly) return;
      setUploading(true);
      try {
        const fd = new FormData();
        fd.append('file', file, filename);
        if (mediaType) fd.append('media_type', mediaType);
        if (reply.trim()) fd.append('matn', reply.trim());
        const res = await fetch(`/api/chats/${selectedId}/media`, {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders(),
          body: fd,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.error === 'UNSUPPORTED_FILE_TYPE') {
            showToast(t('inbox.unsupported_file'));
          } else {
            showToast(t('errors.server'));
          }
          return;
        }
        setReply('');
        setAiSuggestions('');
        await loadMessages(selectedId);
        loadChats({ keepSelection: true, silent: true });
      } catch {
        showToast(t('errors.server'));
      } finally {
        setUploading(false);
      }
    },
    [selectedId, readOnly, reply, authHeaders, showToast, t, loadMessages, loadChats]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    uploadMediaFile(file, file.name);
  };

  const startVoiceRecording = async () => {
    if (!selectedId || readOnly || recording || uploading) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(t('inbox.mic_denied'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recCancelledRef.current = false;
      recChunksRef.current = [];

      const mimeCandidates = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const chunks = recChunksRef.current;
        const cancelled = recCancelledRef.current;
        const usedMime = recorder.mimeType || mimeType || 'audio/webm';
        stopRecordingResources();
        if (cancelled || chunks.length === 0) return;
        const ext = usedMime.includes('ogg') ? '.ogg' : usedMime.includes('mp4') ? '.m4a' : '.webm';
        const blob = new Blob(chunks, { type: usedMime });
        uploadMediaFile(blob, `voice-${Date.now()}${ext}`, 'voice');
      };

      recorder.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      stopRecordingResources();
      showToast(t('inbox.mic_denied'));
    }
  };

  const finishVoiceRecording = () => {
    if (!recorderRef.current || recorderRef.current.state === 'inactive') return;
    recCancelledRef.current = false;
    recorderRef.current.stop();
  };

  const cancelVoiceRecording = () => {
    recCancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  };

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
    if (!selectedId || !reply.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await apiFetch(`/api/chats/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ matn: reply.trim() }),
      });
      setReply('');
      setAiSuggestions('');
      await loadMessages(selectedId);
      loadChats({ keepSelection: true, silent: true });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setSendingReply(false);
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

      <div className="gt-card overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[560px]">
        {/* Left pane: thread list */}
        <div className="border-r border-[var(--border)] flex flex-col max-h-[620px] overflow-y-auto">
          {loadingChats && chats.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.loading')}</div>
          ) : chats.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <div className="text-xs text-[var(--text-muted)]">{t('common.empty')}</div>
              <button
                type="button"
                onClick={() => (onNavigate ? onNavigate('/ulanishlar') : window.location.assign('/ulanishlar'))}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
              >
                <ExternalLink size={12} /> {t('inbox.open_integrations')}
              </button>
            </div>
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
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)] p-6">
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

              <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[420px]">
                {msgError && (
                  <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger)]/10 text-xs text-[var(--danger)] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle size={14} /> {t('inbox.load_failed')}
                    </span>
                    <button
                      type="button"
                      onClick={() => activeChat && loadMessages(activeChat.id)}
                      className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      <RefreshCw size={11} /> {t('inbox.retry')}
                    </button>
                  </div>
                )}
                {!msgError && messages.length === 0 && (
                  <div className="flex flex-col items-start gap-2">
                    {activeChat.oxirgi_matn ? (
                      <>
                        <div className="text-[11px] text-[var(--text-muted)]">{t('inbox.no_messages_history')}</div>
                        <div className="max-w-[82%] px-3.5 py-2.5 rounded-[var(--radius-sm)] text-sm bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)] whitespace-pre-wrap break-words">
                          {activeChat.oxirgi_matn}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-[var(--text-muted)]">{t('common.empty')}</div>
                    )}
                    <button
                      type="button"
                      onClick={() => loadMessages(activeChat.id)}
                      className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1 text-[11px] cursor-pointer"
                    >
                      <RefreshCw size={11} /> {t('inbox.retry')}
                    </button>
                  </div>
                )}
                {messages.map((m) => {
                  const isOut = m.kim === 'xodim' || m.kim === 'bot';
                  const hasMedia = Boolean(m.fayl_yol);
                  const showCaption = !hasMedia || !isAutoMediaCaption(m.matn);
                  const isFailed = isOut && Number(m.yuborilgan) < 0;
                  return (
                    <div key={m.id} className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-[var(--radius-sm)] text-sm space-y-2 ${
                          isOut
                            ? isFailed
                              ? 'bg-[var(--danger)]/15 text-[var(--text)] border border-[var(--danger)]/40'
                              : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                        }`}
                      >
                        {hasMedia && (
                          <ChatMediaBubble
                            filename={m.fayl_yol!}
                            mediaType={m.media_type || 'file'}
                            mediaName={m.media_name}
                            isOut={isOut && !isFailed}
                            onOpenImage={(url, label) => setLightbox({ url, label })}
                          />
                        )}
                        {showCaption && <div className="whitespace-pre-wrap break-words">{m.matn}</div>}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono-num">{fmtDateTime(m.vaqt)}</span>
                        {isOut && (
                          <span
                            title={
                              isFailed
                                ? t('inbox.msg_failed')
                                : m.yuborilgan >= 2
                                ? t('inbox.msg_sent')
                                : t('inbox.msg_queued')
                            }
                            className="inline-flex items-center"
                          >
                            {isFailed ? (
                              <AlertTriangle size={13} className="text-[var(--danger)]" />
                            ) : m.yuborilgan >= 2 ? (
                              <CheckCheck size={13} className="text-[var(--accent)]" />
                            ) : (
                              <Check size={13} className="opacity-70" />
                            )}
                          </span>
                        )}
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
                <div ref={endOfMessagesRef} />
              </div>

              {aiSuggestions && (
                <div className="mx-5 mb-2 p-3 text-xs rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[var(--text)] whitespace-pre-wrap">
                  {aiSuggestions}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.rar"
                onChange={handleFileChange}
                className="hidden"
                aria-hidden="true"
              />

              {recording ? (
                <div className="p-4 border-t border-[var(--border)] flex items-center justify-between gap-3 bg-[var(--surface-subtle)]">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--danger)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--danger)] animate-pulse" />
                    <span>{t('inbox.recording')}</span>
                    <span className="font-mono-num text-[var(--text)]">{formatRecordingTime(recSeconds)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelVoiceRecording}
                      aria-label={t('inbox.cancel_voice')}
                      className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
                    >
                      <Trash2 size={14} /> <span className="hidden sm:inline">{t('inbox.cancel_voice')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={finishVoiceRecording}
                      className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                    >
                      <Square size={12} fill="currentColor" /> <span>{t('inbox.stop_voice')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={sendReply} className="p-4 border-t border-[var(--border)] flex items-center gap-2">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={runAiReply}
                    title={t('inbox.ai_reply')}
                    aria-label={t('inbox.ai_reply')}
                    className="gt-btn-secondary inline-flex items-center justify-center p-2 text-xs shrink-0 cursor-pointer"
                  >
                    <Sparkles size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={readOnly || uploading}
                    onClick={() => fileInputRef.current?.click()}
                    title={t('inbox.attach_file')}
                    aria-label={t('inbox.attach_file')}
                    className="gt-btn-secondary inline-flex items-center justify-center p-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
                  </button>
                  <input
                    type="text"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={uploading ? t('inbox.uploading') : t('inbox.reply_placeholder')}
                    className="gt-input flex-1 px-3 py-2 text-sm min-w-0"
                  />
                  {reply.trim() ? (
                    <button
                      type="submit"
                      disabled={readOnly || uploading}
                      className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Send size={14} /> <span className="hidden sm:inline">{t('inbox.send')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={readOnly || uploading}
                      onClick={startVoiceRecording}
                      title={t('inbox.record_voice')}
                      aria-label={t('inbox.record_voice')}
                      className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Mic size={15} />
                    </button>
                  )}
                </form>
              )}
            </>
          )}
        </div>
      </div>

      {/* Image Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.label}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4"
        >
          <div className="flex items-center gap-3 self-end" onClick={(e) => e.stopPropagation()}>
            <a
              href={lightbox.url}
              download={lightbox.label}
              className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download size={14} /> {t('inbox.download_file')}
            </a>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label={t('common.close')}
              className="gt-btn-secondary p-2 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <img
            src={lightbox.url}
            alt={lightbox.label}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-[var(--radius-sm)] shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
