import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Calendar, DollarSign, RotateCcw, Search, Trash2, TrendingUp, Users, Briefcase } from 'lucide-react';
import { useApp } from '../lib/context';
import { fmtDateTime, fmtMoney, Locale } from '../shared/i18n-core';

interface ArchiveItem {
  id: number;
  firma_id: number;
  masul_id: number | null;
  masul_nom?: string | null;
  tur: 'savdo' | 'mijoz' | string;
  manba_id: number | null;
  sarlavha: string;
  tafsilot: string;
  summa: number;
  foyda: number;
  valyuta: string;
  oy: string;
  arxiv_vaqt: string;
}

interface ArchiveResponse {
  items: ArchiveItem[];
  months: string[];
  summary: {
    count: number;
    totalSum: number;
    totalProfit: number;
  };
}

const MONTH_NAMES: Record<Locale, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

const LABELS: Record<Locale, Record<string, string>> = {
  uz: {
    subtitle: 'Yopilgan va arxivlangan bitimlar hamda mijozlar tarixi — oylar kesimida qidirish va tiklash',
    searchPlaceholder: 'Arxivdan qidirish: nom, tafsilot, oy...',
    allTypes: 'Barchasi',
    deals: 'Bitimlar',
    clients: 'Mijozlar',
    totalRecords: 'Arxiv yozuvlari',
    totalVolume: 'Umumiy hajm',
    totalProfit: 'Umumiy foyda',
    colMonth: 'Oy',
    colType: 'Tur',
    colTitle: 'Sarlavha / Tafsilot',
    colAmount: 'Summa',
    colProfit: 'Foyda',
    colDate: 'Arxivlangan sana',
    colActions: 'Amallar',
    restore: 'Tiklash',
    restored: 'Yozuv faol bazaga tiklandi',
    deleted: 'Arxivdan o‘chirildi',
    empty: 'Tanlangan filtr bo‘yicha arxiv yozuvlari topilmadi',
  },
  ru: {
    subtitle: 'История закрытых и архивированных сделок и клиентов — поиск по месяцам и восстановление',
    searchPlaceholder: 'Поиск в архиве: название, детали, месяц...',
    allTypes: 'Все',
    deals: 'Сделки',
    clients: 'Клиенты',
    totalRecords: 'Записей в архиве',
    totalVolume: 'Общий объём',
    totalProfit: 'Общая прибыль',
    colMonth: 'Месяц',
    colType: 'Тип',
    colTitle: 'Название / Детали',
    colAmount: 'Сумма',
    colProfit: 'Прибыль',
    colDate: 'Дата архивации',
    colActions: 'Действия',
    restore: 'Восстановить',
    restored: 'Запись восстановлена в рабочую базу',
    deleted: 'Удалено из архива',
    empty: 'По выбранному фильтру записи в архиве не найдены',
  },
  en: {
    subtitle: 'History of closed and archived deals and clients — search by month and restore anytime',
    searchPlaceholder: 'Search archive: title, details, month...',
    allTypes: 'All',
    deals: 'Deals',
    clients: 'Clients',
    totalRecords: 'Archived records',
    totalVolume: 'Total volume',
    totalProfit: 'Total profit',
    colMonth: 'Month',
    colType: 'Type',
    colTitle: 'Title / Details',
    colAmount: 'Amount',
    colProfit: 'Profit',
    colDate: 'Archived on',
    colActions: 'Actions',
    restore: 'Restore',
    restored: 'Record restored to active database',
    deleted: 'Removed from archive',
    empty: 'No archived records found for this filter',
  },
};

function formatMonthLabel(ym: string, locale: Locale): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const year = m[1];
  const idx = Number(m[2]) - 1;
  const name = MONTH_NAMES[locale][idx] || ym;
  return `${name} ${year}`;
}

export function ArchivePage() {
  const { t, locale, user, apiFetch, showToast, readOnly } = useApp();
  const L = LABELS[locale];
  const [data, setData] = useState<ArchiveResponse>({
    items: [],
    months: [],
    summary: { count: 0, totalSum: 0, totalProfit: 0 },
  });
  const [month, setMonth] = useState('all');
  const [type, setType] = useState<'all' | 'savdo' | 'mijoz'>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const canDelete = user?.rol === 'ega' || user?.rol === 'boshliq';

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (month !== 'all') params.set('month', month);
    if (type !== 'all') params.set('type', type);
    if (query.trim()) params.set('q', query.trim());
    apiFetch<ArchiveResponse>(`/api/archive?${params.toString()}`)
      .then(setData)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [apiFetch, month, type, query]);

  useEffect(() => {
    const id = window.setTimeout(load, 180);
    return () => window.clearTimeout(id);
  }, [load]);

  const handleRestore = async (id: number) => {
    try {
      await apiFetch(`/api/archive/${id}/restore`, { method: 'POST' });
      showToast(L.restored);
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/archive/${id}`, { method: 'DELETE' });
      showToast(L.deleted);
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text)] flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center">
              <Archive size={17} />
            </span>
            {t('nav.archive')}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">{L.subtitle}</p>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="gt-card p-5 flex items-center gap-4">
          <span className="w-10 h-10 rounded-xl bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Archive size={18} />
          </span>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">{L.totalRecords}</div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text)] mt-0.5">{data.summary.count}</div>
          </div>
        </div>

        <div className="gt-card p-5 flex items-center gap-4">
          <span className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
            <DollarSign size={18} />
          </span>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">{L.totalVolume}</div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text)] mt-0.5">
              {fmtMoney(data.summary.totalSum, 'USD')}
            </div>
          </div>
        </div>

        <div className="gt-card p-5 flex items-center gap-4">
          <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp size={18} />
          </span>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">{L.totalProfit}</div>
            <div className="font-mono-num text-2xl font-bold text-[var(--success)] mt-0.5">
              {fmtMoney(data.summary.totalProfit, 'USD')}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="gt-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'savdo', 'mijoz'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setType(kind)}
              className={`px-3.5 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border transition-colors cursor-pointer ${
                type === kind
                  ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {kind === 'all' ? L.allTypes : kind === 'savdo' ? L.deals : L.clients}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:justify-end">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L.searchPlaceholder}
              className="gt-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="relative inline-flex items-center">
            <Calendar size={13} className="absolute left-3 text-[var(--text-muted)] pointer-events-none" />
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label={L.colMonth}
              className="gt-input pl-8 pr-4 py-2 text-xs font-medium min-w-[155px] cursor-pointer"
            >
              <option value="all">{t('dash.all_months')}</option>
              {data.months.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m, locale)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Archive Records Table */}
      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{L.colMonth}</th>
                <th>{L.colType}</th>
                <th>{L.colTitle}</th>
                <th className="text-right">{L.colAmount}</th>
                <th className="text-right">{L.colProfit}</th>
                <th>{L.colDate}</th>
                <th className="text-right">{L.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-xs text-[var(--text-muted)]">
                    {t('app.loading')}
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-xs text-[var(--text-muted)]">
                    {L.empty}
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="font-mono-num text-xs font-semibold text-[var(--text)] whitespace-nowrap">
                      {formatMonthLabel(item.oy, locale)}
                    </td>
                    <td>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          item.tur === 'savdo' ? 'text-[var(--accent)]' : 'text-amber-400'
                        }`}
                      >
                        {item.tur === 'savdo' ? <Briefcase size={13} /> : <Users size={13} />}
                        {item.tur === 'savdo' ? L.deals : L.clients}
                      </span>
                    </td>
                    <td className="max-w-[300px]">
                      <div className="font-semibold text-[var(--text)] text-xs truncate">{item.sarlavha}</div>
                      {item.tafsilot && (
                        <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{item.tafsilot}</div>
                      )}
                    </td>
                    <td className="text-right font-mono-num text-xs whitespace-nowrap">
                      {item.summa > 0 ? fmtMoney(item.summa, item.valyuta || 'USD') : '—'}
                    </td>
                    <td className="text-right font-mono-num text-xs text-[var(--success)] whitespace-nowrap">
                      {item.foyda > 0 ? fmtMoney(item.foyda, item.valyuta || 'USD') : '—'}
                    </td>
                    <td className="font-mono-num text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {fmtDateTime(item.arxiv_vaqt)}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => handleRestore(item.id)}
                          className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw size={12} /> {L.restore}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={readOnly}
                            onClick={() => handleDelete(item.id)}
                            aria-label={t('common.delete')}
                            className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </td>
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
