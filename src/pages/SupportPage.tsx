import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  Film,
  Headphones,
  Loader2,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { EmptyState, Modal, SegmentedTabs } from '../components/UI';
import { fmtDateTime } from '../shared/i18n-core';

interface SupportThread {
  id: number;
  user_id: number;
  firma_id: number | null;
  subject: string;
  status: 'open' | 'resolved';
  unread_user: number;
  unread_owner: number;
  last_message: string;
  last_time: string;
  created_at: string;
  user_name?: string;
  user_login?: string;
  user_role?: string;
  user_avatar?: string;
  firma_nom?: string;
}

interface SupportMessage {
  id: number;
  thread_id: number;
  sender_id: number;
  sender_role: string;
  sender_name?: string;
  sender_avatar?: string;
  text: string;
  media_url?: string;
  media_type?: string;
  media_name?: string;
  edited_at?: string;
  created_at: string;
}

interface PendingMedia {
  url: string;
  type: 'image' | 'video' | 'audio' | 'voice' | 'file';
  name: string;
}

function normalizeMediaType(raw?: string): 'image' | 'video' | 'audio' | 'voice' | 'file' {
  if (raw === 'video') return 'video';
  if (raw === 'audio') return 'audio';
  if (raw === 'voice') return 'voice';
  if (raw === 'file') return 'file';
  return 'image';
}

function isArchiveFile(name?: string): boolean {
  return /\.(zip|rar|7z|tar|gz)$/i.test(String(name || ''));
}

export function SupportPage() {
  const { t, user, locale, apiFetch, authHeaders, showToast } = useApp();
  const isOwner = user?.rol === 'ega';

  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeThread, setActiveThread] = useState<SupportThread | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);

  // Edit / Delete state (no window.confirm)
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<number | null>(null);
  const [confirmDeleteThreadId, setConfirmDeleteThreadId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const threadSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const stopRecordTimer = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopRecordTimer();
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const loadThreads = useCallback(
    async (opts?: { keepSelection?: boolean }) => {
      const seq = ++threadSeqRef.current;
      try {
        const params = new URLSearchParams();
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (query.trim()) params.set('q', query.trim());
        const rows = await apiFetch<SupportThread[]>(`/api/support/threads?${params.toString()}`);
        if (seq !== threadSeqRef.current) return;
        setThreads(rows);
        setSelectedId((prev) => {
          if (opts?.keepSelection && prev && rows.some((r) => r.id === prev)) return prev;
          return rows.length > 0 ? rows[0].id : null;
        });
      } catch {
        // ignore
      } finally {
        if (seq === threadSeqRef.current) setLoading(false);
      }
    },
    [apiFetch, statusFilter, query]
  );

  const loadMessages = useCallback(
    async (id: number) => {
      try {
        const data = await apiFetch<{ thread: SupportThread; messages: SupportMessage[] }>(
          `/api/support/threads/${id}/messages`
        );
        setActiveThread(data.thread);
        setMessages(data.messages);
        setThreads((prev) =>
          prev.map((row) =>
            row.id === id
              ? { ...row, unread_owner: isOwner ? 0 : row.unread_owner, unread_user: isOwner ? row.unread_user : 0 }
              : row
          )
        );
      } catch {
        setMessages([]);
      }
    },
    [apiFetch, isOwner]
  );

  useEffect(() => {
    setLoading(true);
    loadThreads({ keepSelection: true });
  }, [loadThreads]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setActiveThread(null);
      setMessages([]);
    }
    setPendingMedia(null);
    setEditingMsgId(null);
    setConfirmDeleteMsgId(null);
    setConfirmDeleteThreadId(null);
  }, [selectedId, loadMessages]);

  // Gentle live refresh while Support page is open
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadThreads({ keepSelection: true });
      if (selectedId && editingMsgId === null) loadMessages(selectedId);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [loadThreads, loadMessages, selectedId, editingMsgId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const uploadMediaFile = async (file: File) => {
    if (file.size > 80 * 1024 * 1024) {
      showToast(t('support.file_too_large'));
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/support/upload', {
        method: 'POST',
        body: fd,
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        type?: string;
        name?: string;
        media_url?: string;
        media_type?: string;
        media_name?: string;
        error?: string;
      };
      const resolvedUrl = data.url || data.media_url;
      const resolvedType = normalizeMediaType(data.type || data.media_type);
      const resolvedName = data.name || data.media_name || file.name;
      if (!res.ok || !resolvedUrl) {
        throw new Error(data.error || 'UPLOAD_FAILED');
      }
      setPendingMedia({
        url: resolvedUrl,
        type: resolvedType,
        name: resolvedName,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(
        msg === 'INVALID_FILE_TYPE'
          ? t('support.invalid_file_type')
          : msg === 'LIMIT_FILE_SIZE' || msg === 'FILE_TOO_LARGE'
          ? t('support.file_too_large')
          : t('errors.server')
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void uploadMediaFile(file);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(
        locale === 'ru'
          ? 'Браузер не поддерживает запись голоса'
          : locale === 'en'
          ? 'Browser does not support voice recording'
          : "Brauzer ovoz yozishni qo'llab-quvvatlamaydi"
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      const recorder = preferred ? new MediaRecorder(stream, { mimeType: preferred }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stopRecordTimer();
        setRecording(false);
        setRecordSecs(0);
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size < 200) return;
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mime });
        await uploadMediaFile(file);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSecs(0);
      recordTimerRef.current = window.setInterval(() => setRecordSecs((s) => s + 1), 1000);
    } catch {
      showToast(
        locale === 'ru'
          ? 'Нет доступа к микрофону'
          : locale === 'en'
          ? 'Microphone access denied'
          : 'Mikrofonga ruxsat berilmadi'
      );
    }
  };

  const stopRecording = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      stopRecordTimer();
      setRecording(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newMessage.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch<{ id: number }>('/api/support/threads', {
        method: 'POST',
        body: JSON.stringify({ subject: newSubject.trim(), message: newMessage.trim() }),
      });
      setNewSubject('');
      setNewMessage('');
      setModalOpen(false);
      showToast(t('support.created'));
      await loadThreads({ keepSelection: false });
      setSelectedId(res.id);
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setCreating(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!reply.trim() && !pendingMedia)) return;
    setSending(true);
    try {
      await apiFetch(`/api/support/threads/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          text: reply.trim(),
          ...(pendingMedia
            ? {
                media_url: pendingMedia.url,
                media_type: pendingMedia.type,
                media_name: pendingMedia.name,
              }
            : {}),
        }),
      });
      setReply('');
      setPendingMedia(null);
      await loadMessages(selectedId);
      loadThreads({ keepSelection: true });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    } finally {
      setSending(false);
    }
  };

  const handleStartEdit = (msg: SupportMessage) => {
    setConfirmDeleteMsgId(null);
    setEditingMsgId(msg.id);
    setEditingText(msg.text || '');
  };

  const handleSaveEdit = async (msgId: number) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/support/messages/${msgId}`, {
        method: 'PATCH',
        body: JSON.stringify({ text: trimmed }),
      });
      setEditingMsgId(null);
      setEditingText('');
      showToast(t('support.msg_edited'));
      if (selectedId) await loadMessages(selectedId);
      loadThreads({ keepSelection: true });
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId: number) => {
    try {
      await apiFetch(`/api/support/messages/${msgId}`, { method: 'DELETE' });
      setConfirmDeleteMsgId(null);
      showToast(t('support.msg_deleted'));
      if (selectedId) await loadMessages(selectedId);
      loadThreads({ keepSelection: true });
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleDeleteThread = async (threadId: number) => {
    try {
      await apiFetch(`/api/support/threads/${threadId}`, { method: 'DELETE' });
      setConfirmDeleteThreadId(null);
      showToast(t('support.thread_deleted'));
      setSelectedId(null);
      setActiveThread(null);
      setMessages([]);
      await loadThreads({ keepSelection: false });
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleToggleStatus = async (status: 'open' | 'resolved') => {
    if (!activeThread) return;
    try {
      await apiFetch(`/api/support/threads/${activeThread.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setActiveThread((prev) => (prev ? { ...prev, status } : prev));
      setThreads((prev) => prev.map((r) => (r.id === activeThread.id ? { ...r, status } : r)));
      showToast(t('support.status_updated'));
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const renderAvatar = (url?: string, name?: string, sizeCls = 'w-7 h-7 text-[10px]') => (
    <div
      className={`${sizeCls} rounded-full overflow-hidden bg-[var(--accent)] text-[var(--accent-contrast)] font-bold flex items-center justify-center shrink-0 ring-1 ring-[var(--border)]`}
    >
      {url ? (
        <img src={url} alt={name || 'User'} className="w-full h-full object-cover" />
      ) : (
        (name || 'U').slice(0, 1).toUpperCase()
      )}
    </div>
  );

  const attachLabel = t('support.attach_media');
  const voiceLabel = locale === 'ru' ? 'Голосовое' : locale === 'en' ? 'Voice' : 'Ovozli xabar';
  const imgLabel = locale === 'ru' ? 'Фото' : locale === 'en' ? 'Image' : 'Rasm';

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <Headphones size={17} className="text-[var(--accent)]" />
            <span>{t('support.title')}</span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {isOwner ? t('support.owner_subtitle') : t('support.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'all' | 'open' | 'resolved')}
            options={[
              { value: 'all', label: t('support.filter_all') },
              { value: 'open', label: t('support.filter_open') },
              { value: 'resolved', label: t('support.filter_resolved') },
            ]}
          />
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('common.search')}
              aria-label={t('common.search')}
              className="gt-input pl-8 pr-3 py-1.5 text-xs w-36 sm:w-48"
            />
          </div>
          {!isOwner && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer"
            >
              <Plus size={14} /> {t('support.new_ticket')}
            </button>
          )}
        </div>
      </div>

      {!loading && threads.length === 0 ? (
        <EmptyState
          title={t('support.empty')}
          actionLabel={!isOwner ? t('support.new_ticket') : undefined}
          onAction={!isOwner ? () => setModalOpen(true) : undefined}
        />
      ) : (
        <div className="gt-card overflow-hidden grid grid-cols-1 md:grid-cols-3 md:min-h-[540px]">
          {/* Left pane: thread list (compact on mobile so no giant blank gap) */}
          <div className="border-b md:border-b-0 md:border-r border-[var(--border)] flex flex-col max-h-[210px] md:max-h-[620px] overflow-y-auto">
            {loading && threads.length === 0 ? (
              <div className="p-4 text-xs text-[var(--text-muted)] text-center">{t('common.loading')}</div>
            ) : (
              threads.map((th) => {
                const active = th.id === selectedId;
                const unread = isOwner ? th.unread_owner : th.unread_user;
                const authorLabel = th.user_name || th.user_login || 'User';
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedId(th.id)}
                    className={`w-full text-left px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-[var(--border)] last:border-b-0 transition-colors cursor-pointer ${
                      active ? 'bg-[var(--accent-weak)]' : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {renderAvatar(th.user_avatar, authorLabel, 'w-8 h-8 text-[11px]')}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-sm text-[var(--text)] truncate">{th.subject}</span>
                          {unread > 0 && (
                            <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--danger)] text-white leading-none shrink-0">
                              {unread}
                            </span>
                          )}
                        </div>
                        {isOwner && (
                          <div className="mt-0.5 text-[11px] text-[var(--accent)] font-medium truncate">
                            {authorLabel}
                            {th.firma_nom ? ` · ${th.firma_nom}` : ''}
                          </div>
                        )}
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)] truncate">{th.last_message}</span>
                          <span
                            className={`text-[10px] font-semibold shrink-0 ${
                              th.status === 'resolved' ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                            }`}
                          >
                            {th.status === 'resolved' ? t('support.status_resolved') : t('support.status_open')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right pane: messages */}
          <div className="md:col-span-2 flex flex-col min-h-0">
            {!activeThread ? (
              <div className="flex-1 min-h-[240px] flex items-center justify-center text-sm text-[var(--text-muted)]">
                {t('support.select_thread')}
              </div>
            ) : (
              <>
                <div className="px-4 sm:px-5 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderAvatar(activeThread.user_avatar, activeThread.user_name || activeThread.user_login)}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{activeThread.subject}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate">
                        {isOwner
                          ? `${activeThread.user_name || activeThread.user_login} (${t(`role.${activeThread.user_role || 'xodim'}`)}) ${
                              activeThread.firma_nom ? `· ${activeThread.firma_nom}` : ''
                            }`
                          : t('support.owner_label')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeThread.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus('resolved')}
                        className="gt-btn-secondary inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <CheckCircle2 size={14} className="text-[var(--success)]" /> {t('support.resolve')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus('open')}
                        className="gt-btn-secondary inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <RotateCcw size={14} /> {t('support.reopen')}
                      </button>
                    )}

                    {(isOwner || Number(activeThread.user_id) === Number(user?.id)) &&
                      (confirmDeleteThreadId === activeThread.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteThread(activeThread.id)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer"
                          >
                            {t('common.delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteThreadId(null)}
                            className="gt-btn-secondary p-1.5 cursor-pointer"
                            aria-label={t('common.cancel')}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteThreadId(activeThread.id)}
                          title={t('support.delete_thread')}
                          aria-label={t('support.delete_thread')}
                          className="gt-btn-secondary p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3 max-h-[380px] sm:max-h-[430px]">
                  {messages.map((m) => {
                    const isMine = Number(m.sender_id) === Number(user?.id);
                    const isFromOwner = m.sender_role === 'ega';
                    const isAudio = m.media_type === 'audio' || m.media_type === 'voice';
                    const isVideo = m.media_type === 'video';
                    const isImage = m.media_type === 'image';
                    const isFile = m.media_type === 'file';
                    const canEdit = isMine && Boolean(m.text);
                    const canDelete = isMine || isOwner;
                    const isEditing = editingMsgId === m.id;
                    const senderLabel = isFromOwner
                      ? t('support.owner_label')
                      : m.sender_name || t(`role.${m.sender_role}`);

                    return (
                      <div key={m.id} className={`group flex items-end gap-2 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                        {renderAvatar(m.sender_avatar || (isMine ? user?.avatar_url : ''), senderLabel, 'w-7 h-7 text-[10px] mb-5')}
                        <div className={`flex flex-col max-w-[82%] min-w-0 ${isMine ? 'items-end' : 'items-start'}`}>
                          <div className="text-[10px] font-medium text-[var(--text-muted)] mb-1 px-0.5">
                            {senderLabel}
                          </div>

                          <div
                            className={`px-3.5 py-2.5 rounded-[var(--radius-sm)] text-sm space-y-2 ${
                              isMine
                                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                                : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                            }`}
                          >
                            {m.media_url && isImage && (
                              <a href={m.media_url} target="_blank" rel="noreferrer" className="block">
                                <img
                                  src={m.media_url}
                                  alt={m.media_name || imgLabel}
                                  className="max-h-64 rounded-[var(--radius-sm)] object-contain"
                                />
                              </a>
                            )}
                            {m.media_url && isVideo && (
                              <video
                                controls
                                playsInline
                                preload="metadata"
                                src={m.media_url}
                                className="max-h-72 max-w-full rounded-[var(--radius-sm)] bg-black"
                              />
                            )}
                            {m.media_url && isAudio && (
                              <audio controls preload="metadata" src={m.media_url} className="w-56 sm:w-64 h-9 max-w-full" />
                            )}
                            {m.media_url && isFile && (
                              <a
                                href={m.media_url}
                                target="_blank"
                                rel="noreferrer"
                                download={m.media_name || undefined}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-sm)] border transition-colors max-w-[260px] ${
                                  isMine
                                    ? 'bg-black/15 border-white/25 text-white hover:bg-black/25'
                                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                                }`}
                              >
                                {isArchiveFile(m.media_name || m.media_url) ? (
                                  <FileArchive size={18} className="shrink-0" />
                                ) : (
                                  <FileText size={18} className="shrink-0" />
                                )}
                                <span className="text-xs font-medium truncate flex-1">{m.media_name || 'File'}</span>
                                <Download size={14} className="shrink-0 opacity-80" />
                              </a>
                            )}

                            {isEditing ? (
                              <div className="space-y-2 min-w-[200px]">
                                <input
                                  type="text"
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      void handleSaveEdit(m.id);
                                    } else if (e.key === 'Escape') {
                                      setEditingMsgId(null);
                                    }
                                  }}
                                  autoFocus
                                  className="w-full px-2.5 py-1.5 rounded-[6px] text-xs bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] focus:outline-none"
                                />
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={savingEdit || !editingText.trim()}
                                    onClick={() => handleSaveEdit(m.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[5px] bg-emerald-600 text-white cursor-pointer disabled:opacity-50"
                                  >
                                    <Check size={12} /> {t('common.save')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMsgId(null)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[5px] bg-black/25 text-white cursor-pointer"
                                  >
                                    <X size={12} /> {t('common.cancel')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              m.text && <div className="whitespace-pre-wrap break-words">{m.text}</div>
                            )}
                          </div>

                          <div className={`mt-1 flex items-center gap-2 text-[10px] text-[var(--text-muted)] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                            <span className="font-mono-num">
                              {fmtDateTime(m.created_at)}
                              {m.edited_at ? ` · ${t('support.edited_tag')}` : ''}
                            </span>
                            {(canEdit || canDelete) && !isEditing && (
                              <span className="inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(m)}
                                    title={t('support.edit_msg')}
                                    aria-label={t('support.edit_msg')}
                                    className="p-0.5 hover:text-[var(--accent)] cursor-pointer"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                )}
                                {canDelete &&
                                  (confirmDeleteMsgId === m.id ? (
                                    <span className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMessage(m.id)}
                                        className="px-1.5 py-0.5 rounded bg-[var(--danger)] text-white font-semibold cursor-pointer"
                                      >
                                        {t('common.delete')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMsgId(null)}
                                        className="p-0.5 hover:text-[var(--text)] cursor-pointer"
                                      >
                                        <X size={11} />
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMsgId(m.id)}
                                      title={t('support.delete_msg')}
                                      aria-label={t('support.delete_msg')}
                                      className="p-0.5 hover:text-[var(--danger)] cursor-pointer"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  ))}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>

                {/* Pending media preview */}
                {(pendingMedia || uploading || recording) && (
                  <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2 text-xs">
                    {recording ? (
                      <div className="inline-flex items-center gap-2 text-rose-400 font-semibold font-mono-num">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        <span>
                          {voiceLabel}... {String(Math.floor(recordSecs / 60)).padStart(2, '0')}:
                          {String(recordSecs % 60).padStart(2, '0')}
                        </span>
                      </div>
                    ) : uploading ? (
                      <div className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                        <Loader2 size={13} className="animate-spin" />
                        <span>{t('common.loading')}</span>
                      </div>
                    ) : pendingMedia ? (
                      <div className="inline-flex items-center gap-2 min-w-0">
                        {pendingMedia.type === 'image' ? (
                          <img
                            src={pendingMedia.url}
                            alt={pendingMedia.name}
                            className="w-10 h-10 rounded object-cover border border-[var(--border)] shrink-0"
                          />
                        ) : pendingMedia.type === 'video' ? (
                          <div className="inline-flex items-center gap-2 min-w-0">
                            <video src={pendingMedia.url} className="w-16 h-10 rounded object-cover border border-[var(--border)] bg-black shrink-0" />
                            <Film size={14} className="text-[var(--accent)] shrink-0" />
                          </div>
                        ) : pendingMedia.type === 'file' ? (
                          <div className="w-9 h-9 rounded border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center shrink-0">
                            {isArchiveFile(pendingMedia.name) ? (
                              <FileArchive size={16} className="text-[var(--accent)]" />
                            ) : (
                              <FileText size={16} className="text-[var(--accent)]" />
                            )}
                          </div>
                        ) : (
                          <audio controls src={pendingMedia.url} className="h-8 w-48 max-w-full" />
                        )}
                        <span className="truncate text-[var(--text-secondary)]">{pendingMedia.name}</span>
                      </div>
                    ) : null}
                    {pendingMedia && !recording && !uploading && (
                      <button
                        type="button"
                        onClick={() => setPendingMedia(null)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                        aria-label={t('common.delete')}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSend} className="p-3 sm:p-4 border-t border-[var(--border)] flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*,.pdf,.zip,.rar,.7z,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <button
                    type="button"
                    disabled={uploading || recording}
                    onClick={() => fileInputRef.current?.click()}
                    title={attachLabel}
                    aria-label={attachLabel}
                    className="gt-btn-secondary p-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Paperclip size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={recording ? stopRecording : startRecording}
                    title={voiceLabel}
                    aria-label={voiceLabel}
                    className={`p-2 rounded-[var(--radius-sm)] border shrink-0 cursor-pointer transition disabled:opacity-50 ${
                      recording
                        ? 'border-rose-500 bg-rose-500/20 text-rose-400'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    {recording ? <Square size={16} /> : <Mic size={16} />}
                  </button>
                  <input
                    type="text"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={t('support.reply_placeholder')}
                    className="gt-input flex-1 px-3 py-2 text-sm min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={sending || uploading || recording || (!reply.trim() && !pendingMedia)}
                    className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Send size={14} /> <span className="hidden sm:inline">{t('support.send')}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* New Support Request Modal */}
      <Modal open={modalOpen} title={t('support.new_ticket')} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('support.subject')}</label>
            <input
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder={t('support.subject_placeholder')}
              className="gt-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('support.message')}</label>
            <textarea
              required
              rows={4}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={t('support.message_placeholder')}
              className="gt-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={creating} className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
              {t('support.send')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
