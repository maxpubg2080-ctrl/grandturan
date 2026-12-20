import { ArrowLeft, Clock, Plane } from 'lucide-react';
import { useApp } from '../lib/context';

const COPY = {
  uz: {
    badge: 'TEZ KUNDA',
    title: 'Aviabilet bo‘limi tez kunda',
    subtitle:
      'Ushbu bo‘lim ustida ish olib borilmoqda. Yaqin orada aviabiletlar, PNR kuzatuvi va aviakassalar bilan to‘liq integratsiya shu yerda ishga tushiriladi.',
    cta: 'Ish stoliga qaytish',
  },
  ru: {
    badge: 'СКОРО',
    title: 'Раздел авиабилетов скоро появится',
    subtitle:
      'Мы работаем над этим модулем. В ближайшее время здесь станут доступны поиск авиабилетов, учёт PNR и интеграция с авиакассами.',
    cta: 'Вернуться на рабочий стол',
  },
  en: {
    badge: 'COMING SOON',
    title: 'Air Tickets is coming soon',
    subtitle:
      'This module is currently under active development. Flight bookings, PNR tracking, and airline integrations will launch here shortly.',
    cta: 'Back to Dashboard',
  },
} as const;

export function TicketsPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const { locale } = useApp();
  const c = COPY[locale] || COPY.uz;

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="gt-card relative overflow-hidden max-w-lg w-full p-8 sm:p-10 text-center space-y-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full blur-3xl opacity-30"
          style={{ backgroundColor: 'var(--accent)' }}
        />

        <div className="relative z-10 flex justify-center">
          <div className="w-20 h-20 rounded-full bg-[var(--accent-weak)] border border-[var(--accent-border)] flex items-center justify-center shadow-lg">
            <Plane size={34} className="text-[var(--accent)] -rotate-12" />
          </div>
        </div>

        <div className="relative z-10 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] uppercase text-[var(--accent)]">
            <Clock size={13} />
            <span>{c.badge}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text)] tracking-tight">
            {c.title}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
            {c.subtitle}
          </p>
        </div>

        <div className="relative z-10 pt-2">
          <button
            type="button"
            onClick={() => onNavigate?.('/')}
            className="gt-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>{c.cta}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
