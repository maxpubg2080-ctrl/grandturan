import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Send, Sparkles, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/context';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const COPY = {
  uz: {
    button: 'GT AI',
    title: 'GrandTuran AI',
    subtitle: 'Aqlli yordamchi',
    welcome:
      'Assalomu alaykum! Men GrandTuran AI yordamchisiman. Savdolar, mijozlar, qarzlar, KPI, viza ro‘yxati yoki xabar matni yozishda yordam bera olaman.',
    placeholder: 'Savolingizni yozing...',
    error: 'AI hozir javob bera olmadi. Qayta urinib ko‘ring.',
    clear: 'Tozalash',
    quick: [
      'Mijozga Sharm tur taklifi yozib ber',
      'Qarzdor mijozga muloyim eslatma matni',
      'Bugungi savdoni oshirish bo‘yicha 3 maslahat',
    ],
  },
  ru: {
    button: 'GT AI',
    title: 'GrandTuran AI',
    subtitle: 'Умный помощник',
    welcome:
      'Здравствуйте! Я помощник GrandTuran AI. Помогу со сделками, клиентами, долгами, KPI, чек-листом виз и текстами для клиентов.',
    placeholder: 'Напишите вопрос...',
    error: 'ИИ сейчас не смог ответить. Попробуйте снова.',
    clear: 'Очистить',
    quick: [
      'Напиши предложение тура в Шарм',
      'Вежливое напоминание о задолженности',
      '3 совета для роста продаж сегодня',
    ],
  },
  en: {
    button: 'GT AI',
    title: 'GrandTuran AI',
    subtitle: 'Smart assistant',
    welcome:
      'Hello! I am GrandTuran AI. I can help with deals, clients, debts, KPI, visa checklists, and customer message drafts.',
    placeholder: 'Ask anything...',
    error: 'AI could not respond right now. Please try again.',
    clear: 'Clear',
    quick: [
      'Draft a Sharm tour offer message',
      'Write a polite debt payment reminder',
      'Give 3 tips to boost travel sales today',
    ],
  },
} as const;

export function AiChatWidget() {
  const { apiFetch, locale, user } = useApp();
  const c = COPY[locale] || COPY.uz;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { id: 'welcome', role: 'assistant', text: c.welcome },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome'
        ? [{ id: 'welcome', role: 'assistant', text: c.welcome }]
        : prev
    );
  }, [c.welcome]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, sending]);

  if (!user) return null;

  const sendMessage = async (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text || sending) return;

    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages.filter((m) => m.id !== 'welcome'), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{ ok: boolean; text: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          locale,
          messages: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: res.text || c.error },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'assistant', text: c.error },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-16 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label={c.title}
          className="gt-popover w-[332px] sm:w-[376px] h-[460px] max-h-[72vh] flex flex-col overflow-hidden border border-[var(--border-strong)] shadow-2xl"
        >
          {/* Header */}
          <div
            className="px-4 py-3 flex items-center justify-between gap-2 text-white shrink-0"
            style={{
              background:
                'linear-gradient(135deg, var(--accent) 0%, #5b21b6 100%)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Sparkles size={15} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">{c.title}</div>
                <div className="text-[11px] text-white/80 leading-tight">{c.subtitle}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMessages([{ id: 'welcome', role: 'assistant', text: c.welcome }])}
                title={c.clear}
                aria-label={c.clear}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI chat"
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-white rounded-br-sm'
                      : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="pt-1 space-y-1.5">
                {c.quick.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="w-full text-left text-xs px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-muted)] inline-flex items-center gap-2 text-xs">
                  <Loader2 size={13} className="animate-spin" />
                  <span>...</span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-[var(--border)] flex items-center gap-2 shrink-0 bg-[var(--surface)]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={c.placeholder}
              disabled={sending}
              className="gt-input flex-1 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="gt-btn-primary w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={c.title}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-white text-xs font-bold shadow-xl border border-white/20 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        style={{
          background: open
            ? '#3b0764'
            : 'linear-gradient(135deg, var(--accent) 0%, #6d28d9 100%)',
          boxShadow: '0 10px 28px -6px rgba(109, 40, 217, 0.55)',
        }}
      >
        {open ? <X size={15} /> : <Sparkles size={15} />}
        <span>{c.button}</span>
      </button>
    </div>
  );
}
