import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  CornerUpLeft,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Mic,
  Paperclip,
  Pencil,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Send,
  Smile,
  Sparkles,
  Square,
  Star,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { SegmentedTabs } from '../components/UI';
import { ChatMediaBubble, resolveRenderMediaType } from '../components/ChatMediaBubble';
import { fmtDateTime } from '../shared/i18n-core';
import {
  formatCallDuration,
  formatRecordingTime,
  getAvatarInitials,
  getAvatarToneClass,
  getTelegramDeepLink,
} from '../shared/chat-media';

interface ChatRow {
  id: number;
  kanal: 'tg' | 'ig' | 'wa';
  tashqi_id?: string;
  ism: string;
  oxirgi_matn: string;
  oxirgi_vaqt: string;
  oqilmagan: number;
  mijoz_id: number | null;
  masul_nom: string;
  tg_phone?: string;
  tg_username?: string;
  tg_peer_phone?: string;
  tg_last_synced_at?: string;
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
  tg_msg_id?: number | null;
  edited_at?: string;
  reply_to_tg_id?: number | null;
  reply_preview?: string;
  call_duration?: number;
  call_video?: number;
  call_status?: string;
}

const CHANNEL_LABEL: Record<string, string> = { tg: 'TG', ig: 'IG', wa: 'WA' };
const FALLBACK_MEDIA_LABELS = new Set([
  '[Rasm]',
  '[Ovozli xabar]',
  '[Video]',
  '[Video xabar]',
  '[GIF]',
  '[Stiker]',
  '[Fayl]',
]);

function isAutoMediaCaption(text: string): boolean {
  const txt = String(text || '').trim();
  if (!txt || FALLBACK_MEDIA_LABELS.has(txt)) return true;
  if (txt.startsWith('[Fayl: ')) return true;
  if (/^[^\w]{0,6}\s*Stiker$/iu.test(txt)) return true;
  return false;
}

function shortTime(val?: string): string {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length >= 16) return s.slice(11, 16);
  return s;
}

function msgDayKey(val?: string): string {
  const s = String(val || '').trim();
  return s.length >= 10 ? s.slice(0, 10) : '';
}

function formatDayPill(dayKey: string, locale: string): string {
  if (!dayKey) return '';
  const today = new Date().toISOString().slice(0, 10);
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dayKey === today) return locale === 'ru' ? 'Сегодня' : locale === 'en' ? 'Today' : 'Bugun';
  if (dayKey === yest) return locale === 'ru' ? 'Вчера' : locale === 'en' ? 'Yesterday' : 'Kecha';
  const [y, m, d] = dayKey.split('-');
  return d && m && y ? `${d}.${m}.${y}` : dayKey;
}

export function InboxPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const { t, locale, user, apiFetch, authHeaders, sessionToken, showToast, readOnly, refreshAuth } = useApp();
  const [channel, setChannel] = useState('all');
  const [folder, setFolder] = useState<'all' | 'unread'>('all');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [reply, setReply] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: number; tgMsgId: number | null; preview: string } | null>(null);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);
  const emojiRef = useRef<HTMLDivElement | null>(null);
  const [editingMsg, setEditingMsg] = useState<{ id: number; originalText: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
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
  const [streamConnected, setStreamConnected] = useState(false);

  const chatSeqRef = useRef(0);
  const msgSeqRef = useRef(0);
  const selectedIdRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const msgListRef = useRef<HTMLDivElement | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  const prevSelectedRef = useRef<number | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recCancelledRef = useRef(false);

  const myTgPhone = String(user?.telegram_raqam || '').trim();
  selectedIdRef.current = selectedId;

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
      const qs = new URLSearchParams({ kanal: channel });
      const rows = await apiFetch<ChatRow[]>(`/api/chats?${qs.toString()}`);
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
    if (!emojiOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) setEmojiOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [emojiOpen]);

  useEffect(() => {
    setAiSuggestions('');
    setMessages([]);
    setReplyTo(null);
    setEditingMsg(null);
    setConfirmDeleteId(null);
    setMsgSearchOpen(false);
    setMsgSearchQuery('');
    setEmojiOpen(false);
    loadChats({ keepSelection: false });
  }, [loadChats]);

  useEffect(() => {
    setReplyTo(null);
    setEditingMsg(null);
    setConfirmDeleteId(null);
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  // Real-time Server-Sent Events stream (receives updates from CRM & external bridge.py immediately)
  useEffect(() => {
    if (!user?.id || typeof EventSource === 'undefined') return;
    const url = sessionToken
      ? `/api/chats/stream?st=${encodeURIComponent(sessionToken)}`
      : '/api/chats/stream';
    const es = new EventSource(url, { withCredentials: true });
    es.addEventListener('ready', () => setStreamConnected(true));
    es.addEventListener('update', () => {
      loadChats({ keepSelection: true, silent: true });
      const activeId = selectedIdRef.current;
      if (activeId) {
        loadMessages(activeId);
      }
    });
    es.onerror = () => {
      setStreamConnected(false);
    };
    return () => {
      setStreamConnected(false);
      es.close();
    };
  }, [user?.id, sessionToken, loadChats, loadMessages]);

  // Lightweight fallback refresh when SSE disconnects or tab returns to focus
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        loadChats({ keepSelection: true, silent: true });
        if (selectedIdRef.current) loadMessages(selectedIdRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(() => {
      if (streamConnected || document.visibilityState !== 'visible') return;
      loadChats({ keepSelection: true, silent: true });
      if (selectedIdRef.current) loadMessages(selectedIdRef.current);
    }, 10000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(id);
    };
  }, [streamConnected, loadChats, loadMessages]);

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

  const unreadChatsCount = useMemo(
    () => chats.filter((c) => Number(c.oqilmagan || 0) > 0).length,
    [chats]
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats.filter((c) => {
      if (folder === 'unread' && Number(c.oqilmagan || 0) <= 0) return false;
      if (!q) return true;
      const hay = `${c.ism || ''} ${c.oxirgi_matn || ''} ${c.tg_username || ''} ${c.tg_peer_phone || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [chats, folder, searchQuery]);

  const triggerTelegramSync = async () => {
    if (syncing || readOnly) return;
    setSyncing(true);
    try {
      await apiFetch('/api/chats/sync', { method: 'POST' });
      showToast(t('inbox.sync_requested'));
      await loadChats({ keepSelection: true, silent: true });
      if (selectedId) await loadMessages(selectedId);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSyncing(false);
    }
  };

  const uploadMediaFile = useCallback(
    async (file: File | Blob, filename: string, mediaType?: 'voice' | 'image' | 'video' | 'file') => {
      if (!selectedId || readOnly) return;
      setUploading(true);
      try {
        const fd = new FormData();
        fd.append('file', file, filename);
        if (mediaType) fd.append('media_type', mediaType);
        if (reply.trim()) fd.append('matn', reply.trim());
        if (replyTo?.tgMsgId) fd.append('reply_to_tg_id', String(replyTo.tgMsgId));
        if (replyTo?.preview) fd.append('reply_preview', replyTo.preview);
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
        setReplyTo(null);
        setAiSuggestions('');
        await loadMessages(selectedId);
        loadChats({ keepSelection: true, silent: true });
      } catch {
        showToast(t('errors.server'));
      } finally {
        setUploading(false);
      }
    },
    [selectedId, readOnly, reply, replyTo, authHeaders, showToast, t, loadMessages, loadChats]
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
  const activeDeepLink = activeChat && activeChat.kanal === 'tg'
    ? getTelegramDeepLink(activeChat.tashqi_id, activeChat.tg_username, activeChat.tg_peer_phone)
    : null;

  const submitComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !reply.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      if (editingMsg) {
        await apiFetch(`/api/chats/${selectedId}/messages/${editingMsg.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ matn: reply.trim() }),
        });
        setEditingMsg(null);
        setReply('');
        showToast(t('inbox.msg_edited'));
      } else {
        await apiFetch(`/api/chats/${selectedId}/reply`, {
          method: 'POST',
          body: JSON.stringify({
            matn: reply.trim(),
            ...(replyTo?.tgMsgId ? { reply_to_tg_id: replyTo.tgMsgId } : {}),
            ...(replyTo?.preview ? { reply_preview: replyTo.preview } : {}),
          }),
        });
        setReply('');
        setReplyTo(null);
        setAiSuggestions('');
      }
      await loadMessages(selectedId);
      loadChats({ keepSelection: true, silent: true });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setSendingReply(false);
    }
  };

  const beginReply = (m: MessageRow) => {
    setEditingMsg(null);
    setConfirmDeleteId(null);
    setReplyTo({
      id: m.id,
      tgMsgId: m.tg_msg_id ?? null,
      preview: String(m.matn || '').slice(0, 100),
    });
    composerRef.current?.focus();
  };

  const beginEdit = (m: MessageRow) => {
    setReplyTo(null);
    setConfirmDeleteId(null);
    setEditingMsg({ id: m.id, originalText: m.matn });
    setReply(m.matn);
    composerRef.current?.focus();
  };

  const cancelComposerMode = () => {
    if (editingMsg) setReply('');
    setEditingMsg(null);
    setReplyTo(null);
  };

  const confirmDeleteMessage = async (msgId: number) => {
    if (!selectedId || readOnly) return;
    try {
      await apiFetch(`/api/chats/${selectedId}/messages/${msgId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      showToast(t('inbox.msg_deleted'));
      await loadMessages(selectedId);
      loadChats({ keepSelection: true, silent: true });
    } catch {
      showToast(t('errors.server'));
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

  const renderCallEvent = (m: MessageRow) => {
    const status = String(m.call_status || '');
    const isMissed = status === 'missed' || status === 'declined' || status === 'busy';
    const isOut = m.kim === 'xodim';
    const isVideo = Boolean(m.call_video);
    const dur = formatCallDuration(Number(m.call_duration || 0));

    let label = m.matn;
    if (status === 'missed') {
      label = isOut ? t('inbox.call_cancelled') : t('inbox.call_missed');
    } else if (status === 'busy') {
      label = t('inbox.call_busy');
    } else if (status === 'declined') {
      label = t('inbox.call_declined');
    } else if (status === 'outgoing') {
      label = isVideo ? t('inbox.call_video_out') : t('inbox.call_outgoing');
    } else if (status === 'incoming') {
      label = isVideo ? t('inbox.call_video_in') : t('inbox.call_incoming');
    }

    const CallIcon = isMissed ? PhoneMissed : isOut ? PhoneOutgoing : PhoneIncoming;

    return (
      <div key={m.id} className="flex flex-col items-center my-1">
        <div
          className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-[var(--radius-sm)] border text-xs ${
            isMissed
              ? 'border-[var(--danger)]/35 bg-[var(--danger)]/10 text-[var(--danger)]'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)]'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              isMissed ? 'bg-[var(--danger)]/15' : 'bg-[var(--accent-weak)] text-[var(--accent)]'
            }`}
          >
            {isVideo && !isMissed ? <Video size={15} /> : <CallIcon size={15} />}
          </div>
          <div className="min-w-0">
            <div className="font-semibold flex items-center gap-1.5">
              <span>{label}</span>
              {isVideo && isMissed && <Video size={12} />}
            </div>
            <div className="text-[11px] opacity-80 font-mono-num">
              {dur ? `${dur} · ` : ''}
              {fmtDateTime(m.vaqt)}
            </div>
          </div>
        </div>
      </div>
    );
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
            disabled={syncing || readOnly}
            onClick={triggerTelegramSync}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin text-[var(--accent)]' : 'text-[var(--accent)]'} />
            <span>{t('inbox.sync_btn')}</span>
          </button>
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

      <div className="gt-card overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[620px]">
        {/* Left pane: Telegram/Plus-style chat list with search + folders */}
        <div className="border-r border-[var(--border)] flex flex-col max-h-[680px] bg-black/15">
          <div className="p-3 border-b border-[var(--border)] space-y-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('inbox.search_placeholder')}
                aria-label={t('inbox.search_placeholder')}
                className="gt-input w-full pl-9 pr-3 py-1.5 text-xs rounded-full"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFolder('all')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  folder === 'all'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                {locale === 'ru' ? 'Все' : locale === 'en' ? 'All' : 'Hammasi'} ({chats.length})
              </button>
              <button
                type="button"
                onClick={() => setFolder('unread')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  folder === 'unread'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                <span>{locale === 'ru' ? 'Непрочитанные' : locale === 'en' ? 'Unread' : "O'qilmagan"}</span>
                {unreadChatsCount > 0 && (
                  <span className={`font-mono-num text-[10px] px-1.5 rounded-full ${folder === 'unread' ? 'bg-white/25 text-white' : 'bg-[var(--accent)] text-white'}`}>
                    {unreadChatsCount}
                  </span>
                )}
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingChats && chats.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.loading')}</div>
            ) : filteredChats.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <div className="text-xs text-[var(--text-muted)]">{t('common.empty')}</div>
                {chats.length === 0 && (
                  <button
                    type="button"
                    onClick={() => (onNavigate ? onNavigate('/ulanishlar') : window.location.assign('/ulanishlar'))}
                    className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <ExternalLink size={12} /> {t('inbox.open_integrations')}
                  </button>
                )}
              </div>
            ) : (
              filteredChats.map((c) => {
                const active = c.id === selectedId;
                const initials = getAvatarInitials(c.ism);
                const tone = getAvatarToneClass(c.tashqi_id || c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { setSelectedId(c.id); setAiSuggestions(''); }}
                    className={`w-full text-left px-3.5 py-3 border-b border-[var(--border)] transition-colors cursor-pointer flex items-center gap-3 ${
                      active ? 'bg-[var(--accent-weak)]' : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${tone}`}>
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[var(--text)] truncate">{c.ism}</span>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                          {shortTime(c.oxirgi_vaqt) || CHANNEL_LABEL[c.kanal] || c.kanal.toUpperCase()}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="text-xs text-[var(--text-muted)] truncate">{c.oxirgi_matn}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                            {CHANNEL_LABEL[c.kanal] || c.kanal}
                          </span>
                          {c.oqilmagan > 0 && (
                            <span
                              data-testid="unread-count"
                              className="font-mono-num min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-bold inline-flex items-center justify-center"
                            >
                              {c.oqilmagan}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right pane: Telegram/Plus-style messages */}
        <div className="md:col-span-2 flex flex-col max-h-[680px] relative">
          {!activeChat ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)] p-6">
              {t('inbox.select_chat')}
            </div>
          ) : (
            <>
              <div className="px-4 py-2.5 border-b border-[var(--border)] bg-black/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarToneClass(activeChat.tashqi_id || activeChat.id)}`}>
                    {getAvatarInitials(activeChat.ism)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text)] truncate">{activeChat.ism}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {activeChat.tg_username ? `@${activeChat.tg_username.replace(/^@+/, '')} · ` : ''}
                      {activeChat.tg_peer_phone ? `${activeChat.tg_peer_phone} · ` : ''}
                      {t(`inbox.channel_${activeChat.kanal}`)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMsgSearchOpen((v) => {
                        if (v) setMsgSearchQuery('');
                        return !v;
                      });
                    }}
                    title={t('inbox.search_placeholder')}
                    aria-label={t('inbox.search_placeholder')}
                    data-testid="chat-search-toggle"
                    className={`p-1.5 rounded-[var(--radius-sm)] border cursor-pointer transition-colors ${
                      msgSearchOpen
                        ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Search size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => activeChat && loadMessages(activeChat.id)}
                    title={t('inbox.sync_btn')}
                    aria-label={t('inbox.sync_btn')}
                    className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer transition-colors"
                  >
                    <RefreshCw size={14} />
                  </button>
                  {activeDeepLink && (
                    <a
                      href={activeDeepLink.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      <ExternalLink size={13} />
                      <span className="hidden sm:inline">{t('inbox.open_in_tg')}</span>
                    </a>
                  )}
                  {!activeChat.mijoz_id && (
                    <button type="button" onClick={convertToClient} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                      <UserPlus size={14} /> <span className="hidden sm:inline">{t('inbox.convert_client')}</span>
                    </button>
                  )}
                </div>
              </div>

              {msgSearchOpen && (
                <div className="px-4 py-2 border-b border-[var(--border)] bg-black/25 flex items-center gap-2">
                  <Search size={13} className="text-[var(--text-muted)] shrink-0" />
                  <input
                    type="search"
                    autoFocus
                    value={msgSearchQuery}
                    onChange={(e) => setMsgSearchQuery(e.target.value)}
                    placeholder={t('inbox.search_placeholder')}
                    className="flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none min-w-0"
                  />
                  {msgSearchQuery.trim() && (
                    <span className="text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">
                      {messages.filter((mm) => String(mm.matn || '').toLowerCase().includes(msgSearchQuery.trim().toLowerCase())).length}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMsgSearchQuery('');
                      setMsgSearchOpen(false);
                    }}
                    aria-label={t('common.close')}
                    className="p-1 rounded hover:bg-white/10 text-[var(--text-muted)] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              <div
                ref={msgListRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 180);
                }}
                className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-1.5 min-h-[400px]"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.07), transparent 45%), radial-gradient(circle at 80% 80%, rgba(31,94,255,0.09), transparent 50%)',
                }}
              >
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
                        <div className="max-w-[82%] px-3.5 py-2.5 rounded-2xl rounded-bl-sm text-sm bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)] whitespace-pre-wrap break-words">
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
                {messages.map((m, idx) => {
                  const prevMsg = idx > 0 ? messages[idx - 1] : null;
                  const dayKey = msgDayKey(m.vaqt);
                  const showDayPill = Boolean(dayKey && dayKey !== msgDayKey(prevMsg?.vaqt));

                  if (m.media_type === 'call') {
                    return (
                      <React.Fragment key={m.id}>
                        {showDayPill && (
                          <div className="flex justify-center my-3">
                            <span className="px-3 py-0.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/10 text-[11px] font-medium text-white/85">
                              {formatDayPill(dayKey, locale)}
                            </span>
                          </div>
                        )}
                        {renderCallEvent(m)}
                      </React.Fragment>
                    );
                  }
                  const isOut = m.kim === 'xodim' || m.kim === 'bot';
                  const hasMedia = Boolean(m.fayl_yol);
                  const effectiveType = hasMedia
                    ? resolveRenderMediaType(m.media_type || '', m.fayl_yol || '', m.media_name, m.matn)
                    : '';
                  const isSticker = effectiveType === 'sticker';
                  const isBareMedia = isSticker || effectiveType === 'gif' || effectiveType === 'video_note';
                  const showCaption = !hasMedia || (!isAutoMediaCaption(m.matn) && !isSticker);
                  const yub = Number(m.yuborilgan ?? 0);
                  const isFailed = isOut && yub < 0;
                  const isReadByPeer = isOut && yub >= 3;
                  const isSentToTg = isOut && (yub === 1 || yub === 2);
                  const isConfirmingDelete = confirmDeleteId === m.id;
                  const groupedWithPrev = Boolean(prevMsg && prevMsg.media_type !== 'call' && !showDayPill && prevMsg.kim === m.kim);

                  return (
                    <React.Fragment key={m.id}>
                      {showDayPill && (
                        <div className="flex justify-center my-3">
                          <span className="px-3 py-0.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/10 text-[11px] font-medium text-white/85">
                            {formatDayPill(dayKey, locale)}
                          </span>
                        </div>
                      )}
                      <div
                        key={m.id}
                        id={`gt-msg-${m.id}`}
                        className={`group flex flex-col ${isOut ? 'items-end' : 'items-start'} ${groupedWithPrev ? 'mt-0.5' : 'mt-2.5'} ${
                          highlightedMsgId === m.id ? 'ring-2 ring-[var(--accent)]/80 bg-[var(--accent-weak)] rounded-2xl p-1 -m-1 transition-all' : ''
                        } ${
                          msgSearchQuery.trim() && !String(m.matn || '').toLowerCase().includes(msgSearchQuery.trim().toLowerCase())
                            ? 'opacity-30 transition-opacity'
                            : ''
                        }`}
                      >
                        <div
                          className={
                            isBareMedia
                              ? 'relative max-w-[82%]'
                              : `max-w-[78%] px-3.5 py-2 text-[13.5px] leading-snug space-y-1.5 shadow-sm overflow-hidden ${
                                  isOut
                                    ? isFailed
                                      ? 'rounded-2xl rounded-br-sm bg-[var(--danger)]/15 text-[var(--text)] border border-[var(--danger)]/40'
                                      : 'rounded-2xl rounded-br-sm bg-[var(--accent)] text-[var(--accent-contrast)]'
                                    : 'rounded-2xl rounded-bl-sm bg-[#162033]/92 text-slate-50 border border-white/10 backdrop-blur-sm'
                                }`
                          }
                        >
                          {m.reply_preview && !isBareMedia && (
                            <button
                              type="button"
                              onClick={() => {
                                const target = messages.find(
                                  (cand) =>
                                    (m.reply_to_tg_id && cand.tg_msg_id === m.reply_to_tg_id) ||
                                    (m.reply_preview && cand.matn.startsWith(m.reply_preview.slice(0, 18)))
                                );
                                if (target) {
                                  document.getElementById(`gt-msg-${target.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  setHighlightedMsgId(target.id);
                                  window.setTimeout(() => setHighlightedMsgId((cur) => (cur === target.id ? null : cur)), 1600);
                                }
                              }}
                              className={`w-full text-left px-2.5 py-1 rounded-r-md rounded-l-none border-l-[3px] text-xs truncate cursor-pointer transition-opacity hover:opacity-100 ${
                                isOut && !isFailed
                                  ? 'border-white/90 bg-black/20 text-white/95'
                                  : 'border-[var(--accent)] bg-white/8 text-slate-200'
                              }`}
                            >
                              {m.reply_preview}
                            </button>
                          )}
                          {hasMedia && (
                            <ChatMediaBubble
                              filename={m.fayl_yol!}
                              mediaType={m.media_type || 'file'}
                              mediaName={m.media_name}
                              isOut={isOut && !isFailed}
                              onOpenImage={(url, label) => setLightbox({ url, label })}
                            />
                          )}
                          {showCaption && (
                            <div className="whitespace-pre-wrap break-words">{m.matn}</div>
                          )}
                          <div
                            className={`inline-flex items-center gap-1 float-right ml-3 mt-0.5 text-[10px] leading-none ${
                              isBareMedia
                                ? 'px-1.5 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-white/95 absolute bottom-1.5 right-1.5'
                                : isOut && !isFailed
                                ? 'text-white/75'
                                : 'text-slate-400'
                            }`}
                          >
                            {m.edited_at ? <span className="italic">{t('inbox.edited_tag')}</span> : null}
                            <span className="font-mono-num">{shortTime(m.vaqt)}</span>
                            {isOut && (
                              <span
                                title={
                                  isFailed
                                    ? t('inbox.msg_failed')
                                    : isReadByPeer
                                    ? t('inbox.msg_read')
                                    : isSentToTg
                                    ? t('inbox.msg_sent')
                                    : t('inbox.msg_queued')
                                }
                                aria-label={
                                  isFailed
                                    ? t('inbox.msg_failed')
                                    : isReadByPeer
                                    ? t('inbox.msg_read')
                                    : isSentToTg
                                    ? t('inbox.msg_sent')
                                    : t('inbox.msg_queued')
                                }
                                className="inline-flex items-center"
                              >
                                {isFailed ? (
                                  <AlertTriangle size={11} className="text-rose-300" />
                                ) : isReadByPeer ? (
                                  <CheckCheck size={12} className={isBareMedia || !isOut ? 'text-sky-400' : 'text-white'} />
                                ) : isSentToTg ? (
                                  <Check size={11} />
                                ) : (
                                  <Clock size={10} className="opacity-75" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity min-h-[18px]">
                          {!readOnly && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => beginReply(m)}
                                title={t('inbox.reply_btn')}
                                aria-label={`${t('inbox.reply_btn')}: ${m.matn.slice(0, 24)}`}
                                className="p-1 rounded hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <CornerUpLeft size={11} />
                              </button>
                              {isOut && !hasMedia && (
                                <button
                                  type="button"
                                  onClick={() => beginEdit(m)}
                                  title={t('inbox.edit_btn')}
                                  aria-label={`${t('inbox.edit_btn')}: ${m.matn.slice(0, 24)}`}
                                  className="p-1 rounded hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                                >
                                  <Pencil size={11} />
                                </button>
                              )}
                              {isConfirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => confirmDeleteMessage(m.id)}
                                    aria-label={t('common.confirm')}
                                    className="px-1.5 py-0.5 rounded bg-[var(--danger)] text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    {t('inbox.delete_confirm')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    aria-label={t('common.cancel')}
                                    className="p-1 rounded hover:bg-[var(--surface-subtle)] cursor-pointer"
                                  >
                                    <X size={10} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(m.id)}
                                  title={t('inbox.delete_btn')}
                                  aria-label={`${t('inbox.delete_btn')}: ${m.matn.slice(0, 24)}`}
                                  className="p-1 rounded hover:bg-[var(--danger)]/15 hover:text-[var(--danger)] cursor-pointer"
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          )}
                          {isOut && (
                            <button
                              type="button"
                              disabled={aiBusy}
                              onClick={() => runAiScore(m.id)}
                              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              <Star size={10} /> {m.ball !== null ? `${m.ball}/100` : t('inbox.ai_score')}
                            </button>
                          )}
                        </div>
                        {m.baho && (
                          <div className="mt-1 max-w-[82%] px-3 py-2 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] whitespace-pre-wrap">
                            {m.baho}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
                <div ref={endOfMessagesRef} />
              </div>

              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  aria-label="Scroll to bottom"
                  className="absolute right-5 bottom-20 w-9 h-9 rounded-full bg-[var(--surface)]/95 border border-[var(--border-strong)] shadow-lg flex items-center justify-center text-[var(--text)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer z-10"
                >
                  <ChevronDown size={18} />
                </button>
              )}

              {aiSuggestions && (
                <div className="mx-5 mb-2 p-3 text-xs rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[var(--text)] whitespace-pre-wrap">
                  {aiSuggestions}
                </div>
              )}

              {(replyTo || editingMsg) && (
                <div className="mx-4 mt-1 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    {editingMsg ? (
                      <Pencil size={13} className="text-[var(--accent)] shrink-0" />
                    ) : (
                      <CornerUpLeft size={13} className="text-[var(--accent)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--accent)]">
                        {editingMsg ? t('inbox.editing_label') : t('inbox.replying_label')}
                      </div>
                      <div className="text-[var(--text-muted)] truncate">
                        {editingMsg ? editingMsg.originalText : replyTo?.preview}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={cancelComposerMode}
                    aria-label={t('common.cancel')}
                    className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.rar"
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
                <form onSubmit={submitComposer} className="p-3.5 sm:p-4 pr-4 xl:pr-24 border-t border-[var(--border)] flex items-center gap-2">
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
                    disabled={readOnly || uploading || Boolean(editingMsg)}
                    onClick={() => fileInputRef.current?.click()}
                    title={t('inbox.attach_file')}
                    aria-label={t('inbox.attach_file')}
                    className="gt-btn-secondary inline-flex items-center justify-center p-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
                  </button>
                  <div className="relative shrink-0" ref={emojiRef}>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setEmojiOpen((v) => !v)}
                      title="Emoji"
                      aria-label="Emoji"
                      data-testid="chat-emoji-toggle"
                      className={`gt-btn-secondary inline-flex items-center justify-center p-2 text-xs cursor-pointer disabled:opacity-50 ${
                        emojiOpen ? 'border-[var(--accent)] text-[var(--accent)]' : ''
                      }`}
                    >
                      <Smile size={15} />
                    </button>
                    {emojiOpen && (
                      <div className="absolute bottom-12 left-0 z-30 w-[236px] p-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--popover-bg)] shadow-2xl grid grid-cols-6 gap-1">
                        {['👍', '🙏', '✈️', '✅', '❤️', '😊', '🔥', '📄', '💰', '⭐', '🤝', '📍', '🕒', '📞', '🎉', '👌', '👏', '💬', '🛂', '🏨', '📅', '🧳', '✨', '⚡'].map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setReply((prev) => `${prev}${em}`);
                              setEmojiOpen(false);
                              composerRef.current?.focus();
                            }}
                            className="h-8 rounded hover:bg-white/10 text-base flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    ref={composerRef}
                    type="text"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={uploading ? t('inbox.uploading') : t('inbox.reply_placeholder')}
                    className="gt-input flex-1 px-3 py-2 text-sm min-w-0"
                  />
                  {reply.trim() || editingMsg ? (
                    <button
                      type="submit"
                      disabled={readOnly || uploading || !reply.trim()}
                      className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {editingMsg ? <Check size={14} /> : <Send size={14} />}
                      <span className="hidden sm:inline">{editingMsg ? t('common.save') : t('inbox.send')}</span>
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
