import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, Pencil, Send, Square, Trash2, Upload } from 'lucide-react';
import { useApp } from '../lib/context';

interface BotMessage {
  id: number;
  from: 'user' | 'bot';
  text: string;
  card?: {
    dealId: number;
    confirmed: boolean;
    deleted: boolean;
    canUndo: boolean;
  };
}

const SAMPLE_NOTE = `Tas ssh\n19.12\n9\n1800\n1890\n@Fayzulloh0505azhariy`;

export function BotWorkbenchPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, apiFetch, showToast, readOnly, authHeaders } = useApp();
  const [input, setInput] = useState(SAMPLE_NOTE);
  const [messages, setMessages] = useState<BotMessage[]>([
    { id: 1, from: 'bot', text: t('bot.subtitle') },
  ]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const pushMsg = (msg: Omit<BotMessage, 'id'>) => {
    setMessages((prev) => [...prev, { ...msg, id: Date.now() + Math.random() }]);
  };

  const sendText = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text) return;
    pushMsg({ from: 'user', text });
    if (!overrideText) setInput('');
    setBusy(true);
    try {
      const res = await apiFetch<{
        reply: string;
        dealId?: number;
        card?: { dealId: number; confirmed: boolean; deleted: boolean; canUndo: boolean };
      }>('/api/bot/message', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      pushMsg({ from: 'bot', text: res.reply, card: res.card });
    } catch (err) {
      pushMsg({ from: 'bot', text: err instanceof Error ? t(err.message) : t('errors.server') });
    } finally {
      setBusy(false);
    }
  };

  const handleCardAction = async (msgId: number, dealId: number, action: 'ok' | 'edit' | 'del') => {
    try {
      const res = await apiFetch<{
        reply: string;
        card?: { dealId: number; confirmed: boolean; deleted: boolean; canUndo: boolean };
      }>('/api/bot/callback', {
        method: 'POST',
        body: JSON.stringify({ dealId, action }),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId && res.card ? { ...m, card: res.card } : m))
      );
      pushMsg({ from: 'bot', text: res.reply });
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const sendVoiceBlob = async (blob: Blob, filename: string) => {
    pushMsg({ from: 'user', text: `Voice message (${Math.round(blob.size / 1024)} KB)` });
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('audio', blob, filename);
      const res = await fetch('/api/bot/voice', { method: 'POST', body: fd, credentials: 'include', headers: authHeaders() });
      const data = await res.json();
      pushMsg({ from: 'bot', text: data.reply || t('bot.voice_missing_key'), card: data.card });
    } catch {
      pushMsg({ from: 'bot', text: t('bot.voice_missing_key') });
    } finally {
      setBusy(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        sendVoiceBlob(blob, 'voice.webm');
      };
      mr.start();
      recorderRef.current = mr;
      setRecording(true);
    } catch {
      showToast(t('bot.voice_missing_key'));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 gt-card flex flex-col min-h-[540px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">{t('bot.title')}</h2>
            <p className="text-xs text-[var(--text-muted)]">{t('bot.subtitle')}</p>
          </div>
          <button type="button" onClick={() => setInput(SAMPLE_NOTE)} className="gt-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer">
            {t('bot.quick_example')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px]">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.from === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[85%] px-4 py-2.5 rounded-[var(--radius-sm)] text-sm whitespace-pre-wrap font-mono-num ${
                  m.from === 'user'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                }`}
              >
                {m.text}
              </div>
              {m.card && !m.card.deleted && !m.card.confirmed && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCardAction(m.id, m.card!.dealId, 'ok')}
                    className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[var(--success)] cursor-pointer"
                  >
                    <Check size={12} /> {t('bot.btn_ok')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCardAction(m.id, m.card!.dealId, 'edit')}
                    className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                  >
                    <Pencil size={12} /> {t('bot.btn_edit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCardAction(m.id, m.card!.dealId, 'del')}
                    className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 size={12} /> {t('bot.btn_delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/savdolar/${m.card!.dealId}`)}
                    className="text-xs text-[var(--accent)] hover:underline ml-1 cursor-pointer"
                  >
                    #{m.card.dealId} →
                  </button>
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <div className="p-4 border-t border-[var(--border)] space-y-2">
          <textarea
            rows={6}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('bot.placeholder')}
            className="gt-input w-full px-3 py-2 text-sm font-mono-num"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || readOnly}
                onClick={toggleRecording}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                {recording ? <Square size={14} className="text-[var(--danger)]" /> : <Mic size={14} />}
                {recording ? t('bot.voice_stop') : t('bot.voice_record')}
              </button>
              <label className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer">
                <Upload size={14} /> {t('bot.voice_upload')}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) sendVoiceBlob(f, f.name);
                  }}
                />
              </label>
            </div>
            <button
              type="button"
              disabled={busy || readOnly || !input.trim()}
              onClick={() => sendText()}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
            >
              <Send size={14} /> {t('bot.send_note')}
            </button>
          </div>
        </div>
      </div>

      {/* Side commands panel */}
      <div className="gt-card p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[var(--text)]">{t('bot.commands_title')}</h3>
        <div className="space-y-2">
          {['/total', '/tasdiq', '/reyting', '/kim', '/start'].map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={busy}
              onClick={() => sendText(cmd)}
              className="w-full text-left px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] font-mono-num text-xs text-[var(--text)] cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>
        <div className="pt-4 border-t border-[var(--border)] space-y-2">
          <div className="text-xs font-semibold text-[var(--text)]">{t('manual.note_example_title')}</div>
          <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] text-xs font-mono-num text-[var(--text-secondary)]">
            {SAMPLE_NOTE}
          </pre>
        </div>
      </div>
    </div>
  );
}
