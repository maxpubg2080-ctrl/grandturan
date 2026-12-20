import React from 'react';
import { X } from 'lucide-react';

export function MetricCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'accent' | 'danger' | 'success';
}) {
  const valueColor =
    tone === 'accent'
      ? 'text-[var(--accent)]'
      : tone === 'danger'
      ? 'text-[var(--danger)]'
      : tone === 'success'
      ? 'text-[var(--success)]'
      : 'text-[var(--text)]';

  return (
    <div className="gt-card p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
      <div className="text-xs font-medium text-[var(--text-muted)] truncate">{label}</div>
      <div className={`font-mono-num text-2xl font-semibold tracking-tight leading-none ${valueColor}`}>{value}</div>
      {sub && <div className="text-xs text-[var(--text-muted)] truncate">{sub}</div>}
    </div>
  );
}

export function SegmentedTabs({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)]">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-[6px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm border border-[var(--border)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="gt-card p-10 flex flex-col items-center justify-center text-center gap-3">
      <p className="text-sm text-[var(--text-muted)]">{title}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="gt-btn-primary px-4 py-2 text-xs whitespace-nowrap cursor-pointer">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`gt-card w-full ${maxWidth} max-h-[90vh] flex flex-col shadow-xl overflow-hidden`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-base font-semibold text-[var(--text)] truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function StageText({ stage, label }: { stage: string; label: string }) {
  const colorMap: Record<string, string> = {
    yopildi: 'text-[var(--success)] font-semibold',
    taklif: 'text-[var(--accent)] font-medium',
    jarayonda: 'text-[var(--warning)] font-medium',
    sotilmadi: 'text-[var(--danger)] font-medium',
    yangi: 'text-[var(--text-secondary)] font-medium',
  };
  return <span className={`text-xs whitespace-nowrap ${colorMap[stage] || 'text-[var(--text-secondary)]'}`}>{label}</span>;
}

export function BrandMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/assets/aistudio/photo_2026-09-22_14-10-19_aad21b01.jpg"
      alt="Grand Turan"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-[8px] object-cover ring-1 ring-white/15 shadow-sm ${className}`}
    />
  );
}
