import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Headphones, ImagePlus, Loader2, Mic, Plus, RotateCcw, Search, Send, Square, X } from 'lucide-react';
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
  firma_nom?: string;
}

interface SupportMessage {
  id: number;
  thread_id: number;
  sender_id: number;
  sender_role: string;
  sender_name?: string;
  text: string;
  media_url?: string;
  media_type?: string;
  media_name?: string;
  created_at: string;
}

interface PendingMedia {
  url: string;
  type: 'image' | 'audio';
  name: string;
}

export function SupportPage() {
  const { t, user, locale, apiFetch, showToast } = useApp();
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
            row.id === id ? { ...row, unread_owner: isOwner ? 0 : row.unread_owner, unread_user: isOwner ? row.unread_user : 0 } : row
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
  }, [selectedId, loadMessages]);

  // Gentle live refresh while Support page is open
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadThreads({ keepSelection: true });
      if (selectedId) loadMessages(selectedId);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [loadThreads, loadMessages, selectedId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const uploadMediaFile = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/support/upload', {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        type?: 'image' | 'audio';
        name?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'UPLOAD_FAILED');
      }
      setPendingMedia({
        url: data.url,
        type: data.type === 'audio' ? 'audio' : 'image',
        name: data.name || file.name,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(
        msg === 'INVALID_FILE_TYPE'
          ? locale === 'ru'
            ? 'Только фото или аудио'
            : locale === 'en'
            ? 'Images or audio only'
            : 'Faqat rasm yoki ovozli xabar yuklash mumkin'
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
    uploadMediaFile(file);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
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
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stopRecordTimer();
        setRecording(false);
        setRecordSecs(0);
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        const ext = (recorder.mimeType || '').includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: blob.type });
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

  const imgLabel = locale === 'ru' ? 'Фото' : locale === 'en' ? 'Image' : 'Rasm';
  const voiceLabel = locale === 'ru' ? 'Голосовое' : locale === 'en' ? 'Voice' : 'Ovozli xabar';

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
              className="gt-input pl-8 pr-3 py-1.5 text-xs w-40 sm:w-48"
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
        <div className="gt-card overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[540px]">
          {/* Left pane: thread list */}
          <div className="border-r border-[var(--border)] flex flex-col max-h-[620px] overflow-y-auto">
            {loading && threads.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.loading')}</div>
            ) : (
              threads.map((th) => {
                const active = th.id === selectedId;
                const unread = isOwner ? th.unread_owner : th.unread_user;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedId(th.id)}
                    className={`w-full text-left px-4 py-3 border-b border-[var(--border)] transition-colors cursor-pointer ${
                      active ? 'bg-[var(--accent-weak)]' : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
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
                        {th.user_name || th.user_login}
                        {th.firma_nom ? ` · ${th.firma_nom}` : ''}
                      </div>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--text-muted)] truncate">{th.last_message}</span>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          th.status === 'resolved' ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                        }`}
                      >
                        {th.status === 'resolved' ? t('support.status_resolved') : t('support.status_open')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right pane: messages */}
          <div className="md:col-span-2 flex flex-col">
            {!activeThread ? (
              <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
                {t('support.select_thread')}
              </div>
            ) : (
              <>
                <div className="px-5 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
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
                  <div className="flex items-center gap-2 shrink-0">
                    {activeThread.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus('resolved')}
                        className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <CheckCircle2 size={14} className="text-[var(--success)]" /> {t('support.resolve')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus('open')}
                        className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                      >
                        <RotateCcw size={14} /> {t('support.reopen')}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[420px]">
                  {messages.map((m) => {
                    const isMine = Number(m.sender_id) === Number(user?.id);
                    const isFromOwner = m.sender_role === 'ega';
                    return (
                      <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <div className="text-[10px] font-medium text-[var(--text-muted)] mb-1 px-0.5">
                          {isFromOwner ? t('support.owner_label') : m.sender_name || t(`role.${m.sender_role}`)}
                        </div>
                        <div
                          className={`max-w-[82%] px-3.5 py-2.5 rounded-[var(--radius-sm)] text-sm space-y-2 ${
                            isMine
                              ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                          }`}
                        >
                          {m.media_url && m.media_type === 'image' && (
                            <a href={m.media_url} target="_blank" rel="noreferrer" className="block">
                              <img
                                src={m.media_url}
                                alt={m.media_name || imgLabel}
                                className="max-h-64 rounded-[var(--radius-sm)] object-contain"
                              />
                            </a>
                          )}
                          {m.media_url && m.media_type === 'audio' && (
                            <audio controls src={m.media_url} className="w-56 sm:w-64 h-9" />
                          )}
                          {m.text && <div className="whitespace-pre-wrap">{m.text}</div>}
                        </div>
                        <span className="mt-1 text-[10px] font-mono-num text-[var(--text-muted)]">
                          {fmtDateTime(m.created_at)}
                        </span>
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
                          {voiceLabel}... {String(Math.floor(recordSecs / 60)).padStart(2, '0')}:{String(recordSecs % 60).padStart(2, '0')}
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
                          <img src={pendingMedia.url} alt={pendingMedia.name} className="w-10 h-10 rounded object-cover border border-[var(--border)]" />
                        ) : (
                          <audio controls src={pendingMedia.url} className="h-8 w-48" />
                        )}
                        <span className="truncate text-[var(--text-secondary)]">{pendingMedia.name}</span>
                      </div>
                    ) : null}
                    {pendingMedia && !recording && !uploading && (
                      <button
                        type="button"
                        onClick={() => setPendingMedia(null)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                        aria-label={t('common.delete')}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSend} className="p-4 border-t border-[var(--border)] flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,audio/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <button
                    type="button"
                    disabled={uploading || recording}
                    onClick={() => fileInputRef.current?.click()}
                    title={imgLabel}
                    aria-label={imgLabel}
                    className="gt-btn-secondary p-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus size={16} />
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
                    className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Send size={14} /> {t('support.send')}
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
