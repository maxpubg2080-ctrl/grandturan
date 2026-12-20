import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { useApp } from '../lib/context';
import { SegmentedTabs } from '../components/UI';
import { fmtMoney } from '../shared/i18n-core';
import { KpiResult } from '../shared/kpi';

export function KpiPage() {
  const { t, apiFetch } = useApp();
  const [period, setPeriod] = useState('month');
  const [rows, setRows] = useState<KpiResult[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    apiFetch<{ rows: KpiResult[]; myRank: number | null; total: number }>(`/api/kpi?period=${period}`)
      .then((res) => {
        setRows(res.rows);
        setMyRank(res.myRank);
        setTotal(res.total);
      })
      .catch(() => undefined);
  }, [apiFetch, period]);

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

      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('kpi.rank')}</th>
                <th>{t('kpi.employee')}</th>
                <th className="text-right">{t('kpi.profit')}</th>
                <th className="text-right">{t('kpi.target')}</th>
                <th>{t('kpi.progress')}</th>
                <th className="text-right">{t('kpi.deals')}</th>
                <th className="text-right">{t('kpi.ai_score')}</th>
                <th className="text-right">{t('kpi.reply_speed')}</th>
                <th className="text-right">{t('kpi.conversion')}</th>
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
                rows.map((r) => (
                  <tr key={r.userId}>
                    <td className="font-mono-num font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {r.rank <= 3 && <Award size={14} className={r.rank === 1 ? 'text-[#D97706]' : 'text-[var(--text-muted)]'} />}
                        #{r.rank}
                      </span>
                    </td>
                    <td className="font-medium text-[var(--text)]">{r.name}</td>
                    <td className="text-right font-mono-num text-[var(--success)] font-medium">{fmtMoney(r.profit, 'USD')}</td>
                    <td className="text-right font-mono-num text-[var(--text-muted)]">{fmtMoney(r.target, 'USD')}</td>
                    <td className="w-36">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, r.targetProgressPct)}%` }} />
                        </div>
                        <span className="font-mono-num text-xs text-[var(--text-muted)] w-9 text-right">{r.targetProgressPct}%</span>
                      </div>
                    </td>
                    <td className="text-right font-mono-num">{r.closedDeals}/{r.totalDeals}</td>
                    <td className="text-right font-mono-num">{r.aiBall}</td>
                    <td className="text-right font-mono-num">{r.replyMedianMin} {t('common.min')}</td>
                    <td className="text-right font-mono-num">{r.conversionPct}%</td>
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
