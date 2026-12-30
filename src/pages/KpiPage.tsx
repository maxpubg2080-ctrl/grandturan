import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { useApp } from '../lib/context';
import { SegmentedTabs } from '../components/UI';
import { fmtMoney } from '../shared/i18n-core';
import { KpiResult } from '../shared/kpi';

interface KpiExtendedRow extends KpiResult {
  revenue?: number;
  clientsCount?: number;
  tasksDone?: number;
  tasksTotal?: number;
}

const SORT_OPTIONS = [
  { value: 'ball', label: 'Umumiy ball' },
  { value: 'foyda', label: 'Foyda' },
  { value: 'savdo', label: 'Savdo soni' },
  { value: 'aylanma', label: 'Pul aylanmasi' },
  { value: 'mijoz', label: 'Mijozlar' },
  { value: 'vazifa', label: 'Vazifalar' },
];

export function KpiPage() {
  const { t, apiFetch } = useApp();
  const [period, setPeriod] = useState('month');
  const [sortBy, setSortBy] = useState('ball');
  const [rows, setRows] = useState<KpiExtendedRow[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    apiFetch<{ rows: KpiExtendedRow[]; myRank: number | null; total: number }>(
      `/api/kpi?period=${encodeURIComponent(period)}&sort=${encodeURIComponent(sortBy)}`
    )
      .then((res) => {
        setRows(res.rows);
        setMyRank(res.myRank);
        setTotal(res.total);
      })
      .catch(() => undefined);
  }, [apiFetch, period, sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[var(--text-muted)]">{t('kpi.formula_note')}</p>
          {myRank !== null && (
            <p className="mt-1 text-sm font-semibold text-[var(--accent)]">
              {t('kpi.your_position', { rank: myRank, total })}
            </p>
          )}
        </div>
        <SegmentedTabs
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: t('common.month') },
            { value: 'last_month', label: t('common.last_month') },
          ]}
        />
      </div>

      {/* Filter / sort chips by client, deals, profit, turnover, tasks */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SORT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setSortBy(opt.value)}
            className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
              sortBy === opt.value
                ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table text-xs">
            <thead>
              <tr>
                <th>{t('kpi.rank')}</th>
                <th>{t('kpi.employee')}</th>
                <th className="text-right">{t('kpi.profit')}</th>
                <th className="text-right">Aylanma</th>
                <th className="text-right">{t('kpi.deals')}</th>
                <th className="text-right">Mijozlar</th>
                <th className="text-right">Vazifalar</th>
                <th>{t('kpi.progress')}</th>
                <th className="text-right">{t('kpi.ai_score')}</th>
                <th className="text-right">{t('kpi.final_score')}</th>
                <th className="text-right">{t('kpi.bonus')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-8 text-[var(--text-muted)]">{t('common.empty')}</td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.userId}>
                    <td className="font-mono-num font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {idx < 3 && <Award size={14} className={idx === 0 ? 'text-[#D97706]' : 'text-[var(--text-muted)]'} />}
                        #{idx + 1}
                      </span>
                    </td>
                    <td className="font-medium text-[var(--text)]">{r.name}</td>
                    <td className="text-right font-mono-num text-[var(--success)] font-medium">{fmtMoney(r.profit, 'USD')}</td>
                    <td className="text-right font-mono-num text-[var(--text)]">{fmtMoney(r.revenue || 0, 'USD')}</td>
                    <td className="text-right font-mono-num">{r.closedDeals}/{r.totalDeals}</td>
                    <td className="text-right font-mono-num">{r.clientsCount ?? 0}</td>
                    <td className="text-right font-mono-num">{r.tasksDone ?? 0}/{r.tasksTotal ?? 0}</td>
                    <td className="w-32">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, r.targetProgressPct)}%` }} />
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)] w-8 text-right">{r.targetProgressPct}%</span>
                      </div>
                    </td>
                    <td className="text-right font-mono-num">{r.aiBall}</td>
                    <td className="text-right font-mono-num font-bold text-[var(--accent)]">{r.finalScore}</td>
                    <td className="text-right font-mono-num">{fmtMoney(r.suggestedBonus, 'USD')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
