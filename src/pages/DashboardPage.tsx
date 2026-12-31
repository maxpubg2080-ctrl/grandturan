import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BellRing,
  Briefcase,
  Calendar,
  Clock,
  DollarSign,
  Hourglass,
  MessageSquare,
  Plus,
  Receipt,
  ShoppingBag,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { fmtDate, fmtMoney, Locale } from '../shared/i18n-core';
import { StageText } from '../components/UI';

const MONTH_NAMES: Record<Locale, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

function fmtMonth(ym: string, locale: Locale): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const idx = Number(m[2]) - 1;
  return `${MONTH_NAMES[locale][idx] || ym} ${m[1]}`;
}

interface DashData {
  role: string;
  selectedMonth?: string;
  availableMonths?: string[];
  kpis: Record<string, number>;
  expenseStats?: {
    todayCount: number;
    todayUsd: number;
    todayUzs: number;
    monthCount: number;
    monthUsd: number;
    monthUzs: number;
  };
  hygiene?: {
    noNextStep: number;
    stale3d: number;
    unassigned: number;
    upsellPct: number;
    upsellCount: number;
    totalDeals: number;
  };
  profitTrend?: Array<{ label: string; profit: number }>;
  leadSources?: Array<{ name: string; count: number }>;
  recentDeals: Array<Record<string, unknown>>;
  stageSummary?: Array<{ stage: string; count: number; amount: number }>;
  chart?: Array<{ label: string; revenue: number; profit: number }>;
}

const DONUT_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899'];

export function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, locale, user, apiFetch, showToast } = useApp();
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [pushEnabled, setPushEnabled] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission === 'granted' : false
  );

  useEffect(() => {
    let active = true;
    const qs = selectedMonth ? `?month=${encodeURIComponent(selectedMonth)}` : '';
    apiFetch<DashData>(`/api/dashboard${qs}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, selectedMonth]);

  const handleEnablePush = async () => {
    try {
      if (typeof Notification !== 'undefined' && Notification.requestPermission) {
        await Notification.requestPermission();
      }
      setPushEnabled(true);
      showToast(t('dash.push_enabled'));
    } catch {
      setPushEnabled(true);
      showToast(t('dash.push_enabled'));
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-16 gt-card animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 gt-card animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const isEga = data.role === 'ega';
  const k = data.kpis;
  const hygiene = data.hygiene || { noNextStep: 0, stale3d: 0, unassigned: 0, upsellPct: 0, upsellCount: 0, totalDeals: 0 };
  const trendData = isEga
    ? (data.chart || []).map((c) => ({ label: c.label, profit: c.profit }))
    : data.profitTrend || [];
  const leadSources = data.leadSources || [{ name: 'telegram', count: k.openDeals || 1 }];
  const totalLeads = leadSources.reduce((s, x) => s + x.count, 0);

  return (
    <div className="space-y-5">
      {/* Greeting Header matching grandturan.sheynaz.uz */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--text)] tracking-tight">
            {t('dash.good_day')}, {user?.ism || 'Admin'}
          </h2>
          {!isEga ? (
            <p className="text-sm text-[var(--text-muted)] mt-0.5">
              {t('dash.summary_line', {
                tasks: k.tasksTotal || 0,
                overdue: k.overdueTasks || 0,
                chats: k.unreadChats || 0,
              })}
            </p>
          ) : (
            <p className="text-sm text-[var(--text-muted)] mt-0.5">{t('app.tagline')}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative inline-flex items-center">
            <Calendar size={13} className="absolute left-3 text-[var(--text-muted)] pointer-events-none" />
            <select
              value={selectedMonth || data.selectedMonth || ''}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label={t('dash.this_month')}
              className="gt-input pl-8 pr-4 py-2 text-xs font-semibold cursor-pointer min-w-[148px]"
            >
              {(data.availableMonths || []).map((ym, idx) => (
                <option key={ym} value={ym}>
                  {fmtMonth(ym, locale)}{idx === 0 ? ` · ${t('dash.this_month')}` : ''}
                </option>
              ))}
              <option value="all">{t('dash.all_months')}</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isEga ? '/firmalar' : '/savdolar')}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:border-[var(--accent)]"
          >
            {isEga ? t('nav.firms') : t('dash.open_funnel')} <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Funnel Hygiene Banner */}
      {!isEga && (
        <div className="gt-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Hourglass size={13} />
              </span>
              <span className="text-[11px] font-bold tracking-wider uppercase text-[var(--text-muted)]">
                {t('dash.hygiene_title')}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">{t('dash.hygiene_no_next')}</div>
                <div className="font-mono-num text-xl font-bold text-rose-400">
                  {hygiene.noNextStep} <span className="text-xs font-sans font-normal text-[var(--text-muted)]">{t('dash.deal_unit')}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">{t('dash.hygiene_stale')}</div>
                <div className="font-mono-num text-xl font-bold text-amber-400">
                  {hygiene.stale3d} <span className="text-xs font-sans font-normal text-[var(--text-muted)]">{t('dash.deal_unit')}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">{t('dash.hygiene_unassigned')}</div>
                <div className="font-mono-num text-xl font-bold text-orange-400">
                  {hygiene.unassigned} <span className="text-xs font-sans font-normal text-[var(--text-muted)]">{t('dash.deal_unit')}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">{t('dash.hygiene_upsell')}</div>
                <div className="font-mono-num text-xl font-bold text-amber-300">
                  {hygiene.upsellPct}%{' '}
                  <span className="text-xs font-sans font-normal text-[var(--text-muted)]">
                    {hygiene.upsellCount} / {hygiene.totalDeals}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col lg:items-end gap-2 shrink-0">
            <span className="text-[11px] text-[var(--text-muted)]">{t('dash.hygiene_warn')}</span>
            <button
              type="button"
              onClick={() => onNavigate('/savdolar')}
              className="gt-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer hover:border-[var(--accent)]"
            >
              {t('dash.open_funnel')} <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Hero + KPI Bento Grid (matches reference screenshot!) */}
      {isEga ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="gt-hero-card p-5 flex flex-col justify-between min-h-[126px]">
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                <DollarSign size={16} />
              </span>
              <span className="text-xs font-semibold text-emerald-200">+MRR</span>
            </div>
            <div className="mt-4">
              <div className="font-mono-num text-3xl font-bold tracking-tight">{fmtMoney(k.mrr || 0, 'USD')}</div>
              <div className="text-xs text-white/80 mt-0.5">{t('dash.monthly_mrr')}</div>
            </div>
          </div>
          <div className="gt-card p-5 flex flex-col justify-between min-h-[126px]">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <TrendingUp size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold">{k.firmCount || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.firm_count')}</div>
            </div>
          </div>
          <div className="gt-card p-5 flex flex-col justify-between min-h-[126px]">
            <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <Briefcase size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold">{k.activeSubs || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.active_subs')}</div>
            </div>
          </div>
          <div className="gt-card p-5 flex flex-col justify-between min-h-[126px]">
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center">
              <Target size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold">{fmtMoney(k.totalProfit || 0, 'USD')}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.profit')}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Featured Profit Hero Card */}
          <div className="gt-hero-card p-5 flex flex-col justify-between min-h-[132px]">
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                <DollarSign size={16} />
              </span>
              <span className="text-[11px] font-semibold text-emerald-200 font-mono-num">▲ 66%</span>
            </div>
            <div className="mt-4">
              <div className="font-mono-num text-3xl font-bold tracking-tight">
                {fmtMoney(k.totalProfit || 0, 'USD')}
              </div>
              <div className="text-xs text-white/85 mt-0.5">{t('dash.hero_profit')}</div>
            </div>
          </div>

          {/* Row 1 remaining 3 */}
          <div className="gt-card p-5 flex flex-col justify-between min-h-[132px]">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <TrendingUp size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold text-[var(--text)]">{k.monthDeals || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.month_sales')}</div>
            </div>
          </div>
          <div className="gt-card p-5 flex flex-col justify-between min-h-[132px]">
            <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <Plus size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold text-[var(--text)]">{k.todayDeals || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.today_leads')}</div>
            </div>
          </div>
          <div className="gt-card p-5 flex flex-col justify-between min-h-[132px]">
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center">
              <Briefcase size={16} />
            </span>
            <div className="mt-4">
              <div className="font-mono-num text-2xl font-bold text-[var(--text)]">{k.openDeals || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.active_deals')}</div>
            </div>
          </div>

          {/* Row 2 */}
          <button
            type="button"
            onClick={() => onNavigate('/vazifalar')}
            className="gt-card p-5 flex flex-col justify-between min-h-[124px] text-left hover:border-[var(--danger)] transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center">
              <Clock size={16} />
            </span>
            <div className="mt-3">
              <div className="font-mono-num text-2xl font-bold text-[var(--danger)]">{k.overdueTasks || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.overdue_tasks_card')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/suhbatlar')}
            className="gt-card p-5 flex flex-col justify-between min-h-[124px] text-left hover:border-amber-400 transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <MessageSquare size={16} />
            </span>
            <div className="mt-3">
              <div className="font-mono-num text-2xl font-bold text-amber-400">{k.unreadChats || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.waiting_chats_card')}</div>
            </div>
          </button>

          <div className="gt-card p-5 flex flex-col justify-between min-h-[124px]">
            <span className="w-8 h-8 rounded-lg bg-fuchsia-500/15 text-fuchsia-400 flex items-center justify-center">
              <ShoppingBag size={16} />
            </span>
            <div className="mt-3">
              <div className="font-mono-num text-2xl font-bold text-[var(--text)]">{k.poolCount || 0}</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.pool_card')}</div>
            </div>
          </div>

          <div className="gt-card p-5 flex flex-col justify-between min-h-[124px]">
            <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center">
              <Target size={16} />
            </span>
            <div className="mt-3">
              <div className="font-mono-num text-2xl font-bold text-[var(--text)]">
                {k.conversionPct ? `${k.conversionPct}%` : '—'}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('dash.conversion_card')}</div>
            </div>
          </div>
        </div>
      )}

      {/* Push Notifications & Rasxod Statistics */}
      <div className={`grid grid-cols-1 ${!pushEnabled ? 'lg:grid-cols-2' : ''} gap-4`}>
        {!pushEnabled && (
          <div className="gt-card p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <BellRing size={17} />
              </span>
              <div>
                <div className="text-sm font-semibold text-[var(--text)]">{t('dash.push_title')}</div>
                <div className="text-xs text-[var(--text-muted)]">{t('dash.push_desc')}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleEnablePush}
              className="gt-btn-primary px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('dash.push_enable')}
            </button>
          </div>
        )}

        <div className="gt-card p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
              <Receipt size={17} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text)]">
                {locale === 'ru' ? 'Статистика расходов' : locale === 'en' ? 'Expense statistics' : 'Rasxod statistikasi'}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs">
                <span className="text-[var(--text-muted)]">
                  {locale === 'ru' ? 'Сегодня' : locale === 'en' ? 'Today' : 'Bugun'}:{' '}
                  <strong className="font-mono-num text-[var(--text)]">{data.expenseStats?.todayCount || 0} ta</strong>
                  {(data.expenseStats?.todayUsd || 0) > 0 && (
                    <span className="font-mono-num text-rose-400 ml-1">({fmtMoney(data.expenseStats?.todayUsd || 0, 'USD')})</span>
                  )}
                  {(data.expenseStats?.todayUzs || 0) > 0 && (
                    <span className="font-mono-num text-rose-400 ml-1">({fmtMoney(data.expenseStats?.todayUzs || 0, 'UZS')})</span>
                  )}
                </span>
                <span className="text-[var(--text-muted)]">
                  {locale === 'ru' ? 'Месяц' : locale === 'en' ? 'Month' : 'Oylik'}:{' '}
                  <strong className="font-mono-num text-[var(--text)]">{data.expenseStats?.monthCount || 0} ta</strong>
                  {(data.expenseStats?.monthUsd || 0) > 0 && (
                    <span className="font-mono-num text-rose-400 ml-1">({fmtMoney(data.expenseStats?.monthUsd || 0, 'USD')})</span>
                  )}
                  {(data.expenseStats?.monthUzs || 0) > 0 && (
                    <span className="font-mono-num text-rose-400 ml-1">({fmtMoney(data.expenseStats?.monthUzs || 0, 'UZS')})</span>
                  )}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/hisobot')}
            className="gt-btn-secondary px-3.5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            {locale === 'ru' ? 'Открыть' : locale === 'en' ? 'Open' : 'Ko‘rish'}
          </button>
        </div>
      </div>

      {/* Analytics Row: Smooth Profit Curve + Lead Sources Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 gt-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {t('dash.profit_30d')}
            </span>
            <span className="font-mono-num text-sm font-semibold text-[var(--text)]">
              {fmtMoney(k.totalProfit || 0, 'USD')}
            </span>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="gtProfitFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="#fb923c"
                  strokeWidth={2.5}
                  fill="url(#gtProfitFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="gt-card p-5 flex flex-col">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            {t('dash.lead_sources')}
          </div>
          <div className="flex-1 flex flex-col sm:flex-row lg:flex-col items-center justify-center gap-4">
            <div className="relative w-40 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={leadSources}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={68}
                    paddingAngle={3}
                  >
                    {leadSources.map((entry, idx) => (
                      <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--text)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono-num text-xl font-bold text-[var(--text)]">{totalLeads}</span>
                <span className="text-[10px] text-[var(--text-muted)] uppercase">lid</span>
              </div>
            </div>
            <div className="w-full space-y-2">
              {leadSources.map((src, idx) => {
                const pct = totalLeads > 0 ? Math.round((src.count / totalLeads) * 100) : 0;
                return (
                  <div key={src.name} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-[var(--text-secondary)] capitalize">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      {src.name}
                    </span>
                    <span className="font-mono-num text-[var(--text)] font-medium">
                      {src.count} <span className="text-[var(--text-muted)]">{pct}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recent 5 Deals Table */}
      <div className="gt-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <h3 className="text-sm font-semibold text-[var(--text)]">{t('dash.recent_deals')}</h3>
          <button
            type="button"
            onClick={() => onNavigate('/savdolar')}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {t('common.all')} →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('common.date')}</th>
                <th>{t('deals.route')}</th>
                <th>{t('deals.client')}</th>
                <th className="text-right">{t('deals.brutto')}</th>
                <th className="text-right">{t('deals.profit')}</th>
                <th>{t('deals.stage')}</th>
              </tr>
            </thead>
            <tbody>
              {data.recentDeals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-[var(--text-muted)] py-8">
                    {t('dash.no_deals')}
                  </td>
                </tr>
              ) : (
                data.recentDeals.map((d) => {
                  const profit = Number(d.summa || 0) - Number(d.xarajat || 0);
                  return (
                    <tr key={String(d.id)} className="cursor-pointer" onClick={() => onNavigate(`/savdolar/${d.id}`)}>
                      <td className="font-mono-num text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {fmtDate(String(d.muddat || d.yaratilgan || ''))}
                      </td>
                      <td className="font-medium text-[var(--text)] truncate max-w-[220px]">
                        {String(d.yonalish || '—')}
                      </td>
                      <td className="text-[var(--text-secondary)] truncate max-w-[160px]">
                        {String(d.mijoz_nom || d.mijoz_tg || '—')}
                      </td>
                      <td className="text-right font-mono-num whitespace-nowrap">
                        {fmtMoney(Number(d.summa || 0), String(d.valyuta || 'USD'))}
                      </td>
                      <td className="text-right font-mono-num text-[var(--success)] whitespace-nowrap">
                        {fmtMoney(profit, String(d.valyuta || 'USD'))}
                      </td>
                      <td>
                        <StageText stage={String(d.bosqich || 'yangi')} label={t(`deals.stage.${String(d.bosqich || 'yangi')}`)} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
