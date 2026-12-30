import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../lib/context';
import { fmtRateNumber, fmtUsdFromUzs, fmtUzsFromUsd, FxRateInfo } from '../shared/fx';

export function FxRateBadge({ onRate }: { onRate?: (info: FxRateInfo) => void }) {
  const { t } = useApp();
  const [info, setInfo] = useState<FxRateInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [usdInput, setUsdInput] = useState('100');
  const [uzsInput, setUzsInput] = useState('');
  const popRef = useRef<HTMLDivElement>(null);

  const loadRate = useCallback(
    async (refresh = false) => {
      setLoading(true);
      try {
        const r = await fetch(`/api/fx/usd-uzs${refresh ? '?refresh=1' : ''}`);
        if (!r.ok) return;
        const data = (await r.json()) as FxRateInfo;
        if (data?.rate > 0) {
          setInfo(data);
          setUzsInput(String(Math.round(100 * data.rate)));
          onRate?.(data);
        }
      } catch {
        // ignore transient network error
      } finally {
        setLoading(false);
      }
    },
    [onRate]
  );

  useEffect(() => {
    loadRate(false);
    const id = window.setInterval(() => loadRate(false), 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [loadRate]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  if (!info) return null;

  const rate = info.rate;
  const diff = Number(info.diff || 0);

  return (
    <div className="relative shrink-0" ref={popRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('fx.title')}
        title={`${t('fx.title')} (${info.source}${info.date ? ` · ${info.date}` : ''})`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent-border)] text-xs font-mono-num text-[var(--text)] cursor-pointer transition-colors whitespace-nowrap"
      >
        <span className="font-semibold text-[var(--accent)]">$1</span>
        <span className="text-[var(--text-muted)]">=</span>
        <span className="font-semibold">{fmtRateNumber(rate)}</span>
        <span className="hidden sm:inline text-[11px] text-[var(--text-muted)] font-sans">so&apos;m</span>
        {diff !== 0 && (
          <span
            className={`hidden md:inline-flex items-center text-[10px] font-semibold ${
              diff > 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
            }`}
          >
            {diff > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
          </span>
        )}
      </button>

      {open && (
        <div className="gt-popover absolute right-0 mt-2 w-72 p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[var(--text)]">{t('fx.title')}</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {info.source === 'CBU' ? t('fx.source_cbu') : info.source}
                {info.date ? ` · ${info.date}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadRate(true)}
              disabled={loading}
              aria-label={t('fx.refresh')}
              title={t('fx.refresh')}
              className="p-1.5 rounded-md border border-[var(--border)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-mono-num font-bold text-[var(--text)]">
              $1 = {fmtRateNumber(rate)} so&apos;m
            </span>
            {diff !== 0 && (
              <span
                className={`text-[11px] font-mono-num font-semibold ${
                  diff > 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                {diff > 0 ? '+' : ''}
                {diff.toFixed(2)}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {t('fx.converter')}
            </div>
            <div className="grid grid-cols-1 gap-2">
              <label className="block">
                <span className="text-[11px] text-[var(--text-muted)]">USD ($)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={usdInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUsdInput(val);
                    const n = Number(val);
                    setUzsInput(Number.isFinite(n) && n >= 0 ? String(Math.round(n * rate)) : '');
                  }}
                  className="gt-input w-full mt-0.5 px-2.5 py-1.5 text-xs font-mono-num"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[var(--text-muted)]">UZS (so&apos;m)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={uzsInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUzsInput(val);
                    const n = Number(val);
                    setUsdInput(Number.isFinite(n) && n >= 0 ? String(Math.round((n / rate) * 100) / 100) : '');
                  }}
                  className="gt-input w-full mt-0.5 px-2.5 py-1.5 text-xs font-mono-num"
                />
              </label>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-muted)] pt-1 border-t border-[var(--border)]">
              <span>$100 = {fmtUzsFromUsd(100, rate)}</span>
              <span>1M = {fmtUsdFromUzs(1_000_000, rate)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
