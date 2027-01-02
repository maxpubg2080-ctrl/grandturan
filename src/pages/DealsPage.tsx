import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  FileSpreadsheet,
  FileText,
  Info,
  List,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { EmptyState, Modal, SegmentedTabs, StageText } from '../components/UI';
import { fmtDate, fmtMoney } from '../shared/i18n-core';
import { adjacentStage, PIPELINE_STAGES, summarizePipeline } from '../shared/pipeline';
import { computeDealsSummary, convertDealAmount } from '../shared/fx';
import { KpiPage } from './KpiPage';
import { ExpensesPanel } from '../components/ExpensesPanel';
import { computeDealDiff, DealSnapshot, pickDiffLabel } from '../shared/deal-diff';

interface DealRow {
  id: number;
  firma_id: number;
  firma_nom?: string;
  mijoz_id: number | null;
  mijoz_nom: string;
  mijoz_ism?: string;
  mijoz_tg: string;
  mijoz_tel?: string;
  mijoz_viloyat?: string;
  tur: string;
  yonalish: string;
  odam: number;
  xarajat: number;
  summa: number;
  valyuta: string;
  tolangan: number;
  qarz: number;
  qarz_muddat?: string;
  foyda: number;
  bosqich: string;
  muddat: string;
  masul_id?: number;
  masul_nom: string;
  masul_rol?: string;
  portal_token: string;
  avvalgi?: DealSnapshot | null;
  tahrir_soni?: number;
  tahrir_vaqt?: string;
  tahrir_kim_nom?: string;
  raqam?: number;
}

interface ClientOpt {
  id: number;
  ism: string;
}

interface FirmOpt {
  id: number;
  nom: string;
}

const STAGE_BORDER: Record<string, string> = {
  yangi: 'border-t-sky-500',
  jarayonda: 'border-t-amber-500',
  taklif: 'border-t-violet-500',
  yopildi: 'border-t-emerald-500',
  sotilmadi: 'border-t-rose-500',
};

function formatCurrencyTotals(totals: Record<string, number>): string {
  const entries = Object.entries(totals).filter(([, v]) => v !== 0);
  if (entries.length === 0) return '$0';
  return entries.map(([cur, val]) => fmtMoney(val, cur)).join(' · ');
}

function defaultMonthStart(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DealsPage({ onNavigate, initialQuery = '' }: { onNavigate: (path: string) => void; initialQuery?: string }) {
  const { t, user, apiFetch, showToast, readOnly, locale } = useApp();
  const isOwner = user?.rol === 'ega';
  const canSeeKpi = user?.rol === 'boshliq' || user?.rol === 'ega';
  const [pageTab, setPageTab] = useState<'deals' | 'kpi' | 'expenses'>('deals');
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [allOwnerDeals, setAllOwnerDeals] = useState<DealRow[]>([]);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [firms, setFirms] = useState<FirmOpt[]>([]);
  const [selectedFirmId, setSelectedFirmId] = useState<string>(() => (user?.rol === 'ega' ? 'mine' : 'all'));
  const [ownerDefaultApplied, setOwnerDefaultApplied] = useState<boolean>(() => Boolean(user));
  const [fxRate, setFxRate] = useState<number>(0);

  useEffect(() => {
    if (!ownerDefaultApplied && user) {
      setOwnerDefaultApplied(true);
      if (user.rol === 'ega') setSelectedFirmId('mine');
    }
  }, [ownerDefaultApplied, user]);
  const [stage, setStage] = useState('all');
  const [fromDate, setFromDate] = useState(() => defaultMonthStart());
  const [toDate, setToDate] = useState(() => todayLocalIso());
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>(() => {
    try {
      return localStorage.getItem('gt_deals_view') === 'kanban' ? 'kanban' : 'list';
    } catch {
      return 'list';
    }
  });
  const [query, setQuery] = useState(initialQuery);
  const [dragDealId, setDragDealId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DealRow | null>(null);
  const [debtDeal, setDebtDeal] = useState<DealRow | null>(null);
  const [debtForm, setDebtForm] = useState({ tolangan: '', qarz_muddat: '', tur: 'naqd' });
  const [proposalDeal, setProposalDeal] = useState<DealRow | null>(null);
  const [propLang, setPropLang] = useState(locale);
  const [propTerms, setPropTerms] = useState('');
  const [editedOnly, setEditedOnly] = useState(false);
  const [expandedDiffId, setExpandedDiffId] = useState<number | null>(null);
  const [confirmDeleteDeal, setConfirmDeleteDeal] = useState<DealRow | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    fetch('/api/fx/usd-uzs')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { rate?: number } | null) => {
        if (active && d?.rate && d.rate > 0) setFxRate(Number(d.rate));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const changeViewMode = (mode: 'list' | 'kanban') => {
    setViewMode(mode);
    try {
      localStorage.setItem('gt_deals_view', mode);
    } catch {
      // ignore storage errors
    }
    if (mode === 'kanban' && stage !== 'all') {
      setStage('all');
    }
  };

  const editedCount = useMemo(() => deals.filter((d) => Number(d.tahrir_soni || 0) > 0).length, [deals]);
  const visibleDeals = useMemo(
    () => (editedOnly ? deals.filter((d) => Number(d.tahrir_soni || 0) > 0) : deals),
    [deals, editedOnly]
  );
  const pipelineSummary = useMemo(() => summarizePipeline(visibleDeals), [visibleDeals]);
  const summary = useMemo(() => computeDealsSummary(visibleDeals), [visibleDeals]);
  const unpaidDeals = useMemo(() => visibleDeals.filter((d) => Number(d.qarz || 0) > 0), [visibleDeals]);

  const [form, setForm] = useState({
    firma_id: '',
    mijoz_id: '',
    mijoz_ism: '',
    mijoz_tel: '',
    mijoz_viloyat: '',
    tur: 'viza',
    yonalish: '',
    odam: '1',
    xarajat: '',
    summa: '',
    valyuta: 'USD',
    bosqich: 'yopildi',
    muddat: todayLocalIso(),
    mijoz_tg: '',
    tolangan: '',
    qarz_muddat: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('stage', stage);
      qs.set('q', query);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (isOwner) {
        qs.set('firma_id', selectedFirmId);
      }
      const allQs = new URLSearchParams();
      allQs.set('firma_id', 'all');
      if (fromDate) allQs.set('from', fromDate);
      if (toDate) allQs.set('to', toDate);
      const clientUrl = isOwner ? `/api/clients?firma_id=${selectedFirmId}` : '/api/clients';
      const [d, c, fList, allDeals] = await Promise.all([
        apiFetch<DealRow[]>(`/api/deals?${qs.toString()}`),
        apiFetch<ClientOpt[]>(clientUrl),
        isOwner ? apiFetch<FirmOpt[]>('/api/firms').catch(() => []) : Promise.resolve([]),
        isOwner ? apiFetch<DealRow[]>(`/api/deals?${allQs.toString()}`).catch(() => []) : Promise.resolve([]),
      ]);
      setDeals(d);
      if (isOwner) {
        setAllOwnerDeals(allDeals);
      }
      setClients(c);
      if (isOwner) setFirms(fList);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isOwner, selectedFirmId, stage, query, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const ownerFirmGroups = useMemo(() => {
    if (!isOwner) return [] as Array<{ firmId: string; firmName: string; deals: DealRow[]; profitUsd: number; bruttoUsd: number }>;
    const map = new Map<string, { firmId: string; firmName: string; deals: DealRow[]; profitUsd: number; bruttoUsd: number; sortOrder: number }>();
    for (const d of visibleDeals) {
      const isMine = Number(d.masul_id) === Number(user?.id) || d.masul_rol === 'ega' || Number(d.firma_id || 0) === 0;
      const key = isMine ? 'mine' : String(Number(d.firma_id || 0));
      const fid = Number(d.firma_id || 0);
      const existing = map.get(key) || {
        firmId: key,
        firmName: isMine
          ? locale === 'ru'
            ? 'Мои сделки (Владелец)'
            : locale === 'en'
            ? 'My deals (Owner)'
            : "O'zimniki (Ega)"
          : d.firma_nom || firms.find((f) => f.id === fid)?.nom || `Firma #${fid}`,
        deals: [],
        profitUsd: 0,
        bruttoUsd: 0,
        sortOrder: isMine ? -1 : fid,
      };
      existing.deals.push(d);
      if ((d.valyuta || 'USD') === 'USD') {
        existing.profitUsd += Number(d.foyda || 0);
        existing.bruttoUsd += Number(d.summa || 0);
      }
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [isOwner, visibleDeals, firms, user?.id, locale]);

  const ownerFirmChipStats = useMemo(() => {
    const map = new Map<number, number>();
    let mineCount = 0;
    for (const d of allOwnerDeals) {
      const isMine = Number(d.masul_id) === Number(user?.id) || d.masul_rol === 'ega' || Number(d.firma_id || 0) === 0;
      if (isMine) {
        mineCount += 1;
      } else {
        const fid = Number(d.firma_id || 0);
        map.set(fid, (map.get(fid) || 0) + 1);
      }
    }
    return { mineCount, byFirm: map, totalCount: allOwnerDeals.length };
  }, [allOwnerDeals, user?.id]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      firma_id: isOwner ? (selectedFirmId === 'mine' || selectedFirmId === 'all' ? '0' : selectedFirmId) : '',
      mijoz_id: '',
      mijoz_ism: '',
      mijoz_tel: '',
      mijoz_viloyat: '',
      tur: 'viza',
      yonalish: '',
      odam: '1',
      xarajat: '',
      summa: '',
      valyuta: 'USD',
      bosqich: 'yopildi',
      muddat: todayLocalIso(),
      mijoz_tg: '',
      tolangan: '',
      qarz_muddat: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: DealRow) => {
    setEditing(d);
    setForm({
      firma_id: String(d.firma_id || ''),
      mijoz_id: d.mijoz_id ? String(d.mijoz_id) : '',
      mijoz_ism: d.mijoz_ism || d.mijoz_nom || '',
      mijoz_tel: d.mijoz_tel || '',
      mijoz_viloyat: d.mijoz_viloyat || '',
      tur: d.tur,
      yonalish: d.yonalish,
      odam: String(d.odam),
      xarajat: String(d.xarajat),
      summa: String(d.summa),
      valyuta: d.valyuta || 'USD',
      bosqich: d.bosqich,
      muddat: d.muddat || '',
      mijoz_tg: d.mijoz_tg || '',
      tolangan: String(d.tolangan ?? d.summa ?? 0),
      qarz_muddat: d.qarz_muddat || '',
    });
    setModalOpen(true);
  };

  const openDebtModal = (d: DealRow) => {
    setDebtDeal(d);
    setDebtForm({
      tolangan: String(d.tolangan ?? 0),
      qarz_muddat: d.qarz_muddat || '',
      tur: 'naqd',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        firma_id: isOwner ? (form.firma_id === '' ? 0 : Number(form.firma_id)) : undefined,
        mijoz_id: form.mijoz_id ? Number(form.mijoz_id) : null,
        odam: Math.max(1, Number(form.odam || 1)),
        xarajat: Math.max(0, Number(form.xarajat || 0)),
        summa: Math.max(0, Number(form.summa || 0)),
        tolangan: form.tolangan !== '' ? Math.max(0, Number(form.tolangan)) : undefined,
      };
      if (editing) {
        await apiFetch(`/api/deals/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast(t('common.updated'));
      } else {
        await apiFetch('/api/deals', { method: 'POST', body: JSON.stringify(payload) });
        showToast(t('common.created'));
      }
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleSaveDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtDeal) return;
    try {
      await apiFetch(`/api/deals/${debtDeal.id}/debt`, {
        method: 'POST',
        body: JSON.stringify({
          tolangan: Math.max(0, Number(debtForm.tolangan || 0)),
          qarz_muddat: debtForm.qarz_muddat,
          tur: debtForm.tur,
        }),
      });
      showToast(t('common.updated'));
      setDebtDeal(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleStageChange = async (d: DealRow, nextStage: string) => {
    try {
      await apiFetch(`/api/deals/${d.id}`, { method: 'PUT', body: JSON.stringify({ bosqich: nextStage }) });
      setDeals((prev) => prev.map((row) => (row.id === d.id ? { ...row, bosqich: nextStage } : row)));
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleDelete = async (d: DealRow) => {
    setConfirmDeleteDeal(d);
  };

  const executeDelete = async () => {
    if (!confirmDeleteDeal) return;
    try {
      await apiFetch(`/api/deals/${confirmDeleteDeal.id}`, { method: 'DELETE' });
      setConfirmDeleteDeal(null);
      showToast(t('common.deleted'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const copyPortalLink = (token: string) => {
    const url = `${window.location.origin}/portal/${token}`;
    navigator.clipboard.writeText(url).catch(() => undefined);
    showToast(t('deals.portal_copied'));
  };

  const kpiProfitMain = formatCurrencyTotals(summary.profitByCurrency);
  const kpiBruttoMain = formatCurrencyTotals(summary.bruttoByCurrency);
  const usdProfitOnly = summary.profitByCurrency.USD || 0;
  const usdBruttoOnly = summary.bruttoByCurrency.USD || 0;

  const activeTab = pageTab === 'kpi' && !canSeeKpi ? 'deals' : pageTab;
  const dealTabs = [
    { value: 'deals', label: locale === 'ru' ? 'Продажи' : locale === 'en' ? 'Deals' : 'Savdolar' },
    ...(canSeeKpi ? [{ value: 'kpi', label: locale === 'ru' ? 'Рейтинг' : locale === 'en' ? 'Ranking' : 'Reyting' }] : []),
    { value: 'expenses', label: locale === 'ru' ? 'Расходы' : locale === 'en' ? 'Expenses' : 'Rasxod' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs value={activeTab} onChange={(v) => setPageTab(v as 'deals' | 'kpi' | 'expenses')} options={dealTabs} />
      </div>

      {activeTab === 'kpi' ? (
        <KpiPage />
      ) : activeTab === 'expenses' ? (
        <ExpensesPanel />
      ) : (
        <>
      {/* Top date range & actions toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="block">
            <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">{t('deals.from')}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="gt-input px-2.5 py-1.5 text-xs font-mono-num"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">{t('deals.to')}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="gt-input px-2.5 py-1.5 text-xs font-mono-num"
            />
          </label>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="gt-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
            >
              {t('deals.all_dates')}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.search')}
            aria-label={t('common.search')}
            className="gt-input px-3 py-1.5 text-xs w-44 sm:w-52"
          />
          <a
            href={`/api/export/deals.xlsx?til=${locale}${isOwner ? `&firma_id=${encodeURIComponent(selectedFirmId)}` : ''}`}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button
            type="button"
            disabled={readOnly}
            onClick={openCreate}
            className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer"
          >
            <Plus size={14} /> {t('deals.new')}
          </button>
        </div>
      </div>

      {/* Owner-only Company & Personal Isolation Filter Bar */}
      {isOwner && (
        <div className="gt-card px-4 py-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1">
            <Building2 size={13} />
            {locale === 'ru' ? 'Рабочая область' : locale === 'en' ? 'Workspace' : 'Bo‘limlar'}:
          </span>
          <button
            type="button"
            onClick={() => setSelectedFirmId('mine')}
            className={`px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              selectedFirmId === 'mine'
                ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <span>{locale === 'ru' ? 'Мои' : locale === 'en' ? 'Mine' : "O'zimniki"}</span>
            <span className="font-mono-num text-[10px] opacity-75">({ownerFirmChipStats.mineCount})</span>
          </button>
          {firms.map((f) => {
            const cnt = ownerFirmChipStats.byFirm.get(f.id) || 0;
            const active = selectedFirmId === String(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFirmId(String(f.id))}
                className={`px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <span className="truncate max-w-[160px]">{f.nom}</span>
                <span className="font-mono-num text-[10px] opacity-75">({cnt})</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedFirmId('all')}
            className={`px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              selectedFirmId === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <span>{locale === 'ru' ? 'Все компании' : locale === 'en' ? 'All companies' : 'Barcha firmalar'}</span>
            <span className="font-mono-num text-[10px] opacity-75">({ownerFirmChipStats.totalCount})</span>
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards (matching reference layout) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="gt-card px-5 py-4">
          <div className="text-[28px] leading-tight font-bold font-mono-num text-[var(--text)]">{summary.count}</div>
          <div className="mt-1 text-xs font-medium text-[var(--text-muted)]">{t('deals.kpi_deals')}</div>
        </div>
        <div className="gt-card px-5 py-4">
          <div
            className={`text-[28px] leading-tight font-bold font-mono-num ${
              usdProfitOnly < 0 ? 'text-[var(--danger)]' : 'text-[var(--text)]'
            }`}
          >
            {kpiProfitMain}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-medium">{t('deals.kpi_profit')}</span>
            {fxRate > 0 && usdProfitOnly !== 0 && (
              <span className="font-mono-num text-[11px] truncate">{convertDealAmount(usdProfitOnly, 'USD', fxRate)}</span>
            )}
          </div>
        </div>
        <div className="gt-card px-5 py-4">
          <div className="text-[28px] leading-tight font-bold font-mono-num text-[var(--text)]">{kpiBruttoMain}</div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-medium">{t('deals.kpi_brutto')}</span>
            {fxRate > 0 && usdBruttoOnly !== 0 && (
              <span className="font-mono-num text-[11px] truncate">{convertDealAmount(usdBruttoOnly, 'USD', fxRate)}</span>
            )}
          </div>
        </div>
        <div className="gt-card px-5 py-4">
          <div className="text-[28px] leading-tight font-bold font-mono-num text-[var(--text)]">{summary.passengers}</div>
          <div className="mt-1 text-xs font-medium text-[var(--text-muted)]">{t('deals.kpi_pax')}</div>
        </div>
      </div>

      {/* Unpaid Debts Banner / Panel */}
      <div className="gt-card px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            {unpaidDeals.length > 0 ? (
              <AlertCircle size={15} className="text-[var(--danger)] shrink-0" />
            ) : (
              <Info size={15} className="shrink-0" />
            )}
            <span className="font-medium text-[var(--text-secondary)]">
              {unpaidDeals.length > 0
                ? `${unpaidDeals.length} ${t('deals.pipeline_count')} · ${formatCurrencyTotals(summary.debtByCurrency)}`
                : t('deals.unpaid_empty')}
            </span>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap shrink-0">
            {t('deals.unpaid_title')}
          </span>
        </div>

        {unpaidDeals.length > 0 && (
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-1">
            {unpaidDeals.slice(0, 6).map((d) => (
              <div key={d.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-num text-[var(--text-muted)]">#{d.raqam ?? d.id}</span>
                  <span className="font-semibold text-[var(--text)] truncate">{d.mijoz_tg || d.mijoz_nom || '—'}</span>
                  {d.mijoz_tel && <span className="font-mono-num text-[var(--text-muted)]">{d.mijoz_tel}</span>}
                  <span className="text-[var(--text-muted)] truncate hidden sm:inline">· {d.yonalish}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {d.qarz_muddat && (
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{d.qarz_muddat}</span>
                  )}
                  <span className="font-mono-num font-bold text-[var(--danger)]">{fmtMoney(d.qarz, d.valyuta)}</span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => openDebtModal(d)}
                      className="gt-btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      {t('deals.debt_modal_title')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* View mode & stage tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => changeViewMode('list')}
              title={t('deals.view_list')}
              aria-label={t('deals.view_list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[calc(var(--radius-sm)-2px)] cursor-pointer transition-colors ${
                viewMode === 'list' ? 'bg-[var(--surface)] text-[var(--text)] font-semibold shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <List size={14} /> <span className="hidden sm:inline">{t('deals.view_list')}</span>
            </button>
            <button
              type="button"
              onClick={() => changeViewMode('kanban')}
              title={t('deals.view_kanban')}
              aria-label={t('deals.view_kanban')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[calc(var(--radius-sm)-2px)] cursor-pointer transition-colors ${
                viewMode === 'kanban' ? 'bg-[var(--surface)] text-[var(--text)] font-semibold shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Columns3 size={14} /> <span className="hidden sm:inline">{t('deals.view_kanban')}</span>
            </button>
          </div>
          {viewMode === 'list' ? (
            <SegmentedTabs
              value={stage}
              onChange={setStage}
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'yangi', label: t('deals.stage.yangi') },
                { value: 'jarayonda', label: t('deals.stage.jarayonda') },
                { value: 'taklif', label: t('deals.stage.taklif') },
                { value: 'yopildi', label: t('deals.stage.yopildi') },
                { value: 'sotilmadi', label: t('deals.stage.sotilmadi') },
              ]}
            />
          ) : (
            <div className="text-xs text-[var(--text-muted)] font-mono-num px-2">
              <strong className="text-[var(--text)]">{pipelineSummary.totalCount}</strong> {t('deals.pipeline_count')} ·{' '}
              <span className="text-[var(--text-secondary)] font-semibold">{formatCurrencyTotals(pipelineSummary.totalsByCurrency)}</span>
            </div>
          )}
        </div>

        {/* Bonus Boss/Owner feature: instant filter for staff-edited deals */}
        {canSeeKpi && (
          <button
            type="button"
            onClick={() => setEditedOnly((v) => !v)}
            data-testid="deals-edited-filter"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition-colors ${
              editedOnly
                ? 'border-[var(--warning)] bg-[var(--warning-weak)] text-[var(--warning)]'
                : editedCount > 0
                  ? 'border-[var(--warning)]/60 bg-[var(--surface)] text-[var(--warning)] hover:bg-[var(--warning-weak)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Pencil size={12} />
            <span>{locale === 'ru' ? 'Только изменённые' : locale === 'en' ? 'Edited only' : 'Faqat tahrirlanganlar'}</span>
            <span className="font-mono-num text-[10px]">({editedCount})</span>
          </button>
        )}
      </div>

      {/* Main Content: Empty / Kanban / Spacious Table */}
      {!loading && deals.length === 0 ? (
        <EmptyState title={t('dash.no_deals')} actionLabel={t('deals.new')} onAction={openCreate} />
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-5 gap-3 min-w-[980px]">
            {PIPELINE_STAGES.map((st) => {
              const stSummary = pipelineSummary.stages.find((s) => s.stage === st);
              const colDeals = visibleDeals.filter((d) => d.bosqich === st);
              const isDropTarget = dragOverStage === st;
              return (
                <div
                  key={st}
                  onDragOver={(e) => {
                    if (readOnly) return;
                    e.preventDefault();
                    setDragOverStage(st);
                  }}
                  onDragLeave={() => setDragOverStage((prev) => (prev === st ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    if (readOnly || !dragDealId) return;
                    const deal = deals.find((d) => d.id === dragDealId);
                    if (deal && deal.bosqich !== st) {
                      handleStageChange(deal, st);
                    }
                    setDragDealId(null);
                  }}
                  className={`gt-card border-t-[3px] ${STAGE_BORDER[st]} p-2.5 flex flex-col gap-2 min-h-[420px] transition-colors ${
                    isDropTarget ? 'ring-2 ring-[var(--accent)] bg-[var(--accent-weak)]' : ''
                  }`}
                >
                  <div className="px-1 pb-2 border-b border-[var(--border)]">
                    <div className="text-xs font-bold uppercase tracking-wide text-[var(--text)] truncate">
                      {t(`deals.stage.${st}`)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono-num text-[var(--text-muted)]">
                      {stSummary?.count || 0} {t('deals.pipeline_count')} · {formatCurrencyTotals(stSummary?.totalsByCurrency || {})}
                    </div>
                  </div>
                  <div className="space-y-2 flex-1">
                    {colDeals.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-[var(--text-muted)]">{t('deals.empty_stage')}</div>
                    ) : (
                      colDeals.map((d) => {
                        const prevStage = adjacentStage(d.bosqich, -1);
                        const nextStage = adjacentStage(d.bosqich, 1);
                        return (
                          <div
                            key={d.id}
                            draggable={!readOnly}
                            onDragStart={() => setDragDealId(d.id)}
                            onDragEnd={() => {
                              setDragDealId(null);
                              setDragOverStage(null);
                            }}
                            className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-1.5 hover:border-[var(--accent-border)] transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onNavigate(`/savdolar/${d.id}`)}
                                className="text-xs font-semibold text-[var(--text)] hover:text-[var(--accent)] text-left leading-snug cursor-pointer truncate"
                              >
                                {d.mijoz_tg || d.mijoz_nom || `#${d.raqam ?? d.id}`}
                              </button>
                              <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0">#{d.raqam ?? d.id}</span>
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] truncate">{d.yonalish}</div>
                            <div className="flex items-center justify-between gap-1 pt-0.5">
                              <span className="font-mono-num text-xs font-bold text-[var(--text)]">
                                {fmtMoney(d.summa, d.valyuta)}
                              </span>
                              <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{fmtDate(d.muddat)}</span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-[var(--border)]">
                              <span className="text-[10px] text-[var(--text-muted)] truncate">{d.masul_nom || '—'}</span>
                              {!readOnly && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={!prevStage}
                                    onClick={() => prevStage && handleStageChange(d, prevStage)}
                                    aria-label={t('deals.move_prev')}
                                    title={t('deals.move_prev')}
                                    className="p-0.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ChevronLeft size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!nextStage}
                                    onClick={() => nextStage && handleStageChange(d, nextStage)}
                                    aria-label={t('deals.move_next')}
                                    title={t('deals.move_next')}
                                    className="p-0.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ChevronRight size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {(isOwner && selectedFirmId === 'all' ? ownerFirmGroups : [{ firmId: 'single', firmName: '', deals: visibleDeals, profitUsd: 0, bruttoUsd: 0 }]).map((grp) => (
            <div key={grp.firmId} className="gt-card overflow-hidden">
              {isOwner && selectedFirmId === 'all' && (
                <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text)]">
                    <Building2 size={14} className="text-[var(--accent)]" />
                    <span>{grp.firmName}</span>
                    <span className="font-mono-num text-[11px] font-medium text-[var(--text-muted)]">
                      · {grp.deals.length} {locale === 'ru' ? 'сделок' : locale === 'en' ? 'deals' : 'ta savdo'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono-num">
                    <span className="text-[var(--text-muted)]">
                      {t('deals.brutto')}: <strong className="text-[var(--text)]">{fmtMoney(grp.bruttoUsd, 'USD')}</strong>
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {t('deals.profit')}:{' '}
                      <strong className={grp.profitUsd < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'}>
                        {fmtMoney(grp.profitUsd, 'USD')}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full gt-table">
                  <thead>
                    <tr className="uppercase text-[11px] tracking-wider">
                      <th>{t('common.date')}</th>
                      {isOwner && <th>{locale === 'ru' ? 'Компания' : locale === 'en' ? 'Company' : 'Firma'}</th>}
                      <th>{t('deals.col_seller')}</th>
                      <th>{t('deals.col_service')}</th>
                      <th>{t('deals.client')}</th>
                      <th className="text-right">{t('deals.netto')}</th>
                      <th className="text-right">{t('deals.brutto')}</th>
                      <th className="text-right">{t('deals.profit')}</th>
                      <th className="text-right">{t('common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grp.deals.map((d) => {
                      const clientPrimary = d.mijoz_tg || d.mijoz_nom || `#${d.raqam ?? d.id}`;
                      const serviceLabel = t(`deals.type.${d.tur}`);
                      const isEdited = Number(d.tahrir_soni || 0) > 0;
                      const diffs = isEdited ? computeDealDiff(d.avvalgi, d) : [];
                      const showDiff = expandedDiffId === d.id;
                      return (
                        <React.Fragment key={d.id}>
                        <tr
                          onClick={() => !readOnly && openDebtModal(d)}
                          className={!readOnly ? 'cursor-pointer' : undefined}
                        >
                          <td className="font-mono-num text-xs text-[var(--text-muted)] whitespace-nowrap">
                            {d.muddat || fmtDate(d.muddat)}
                          </td>
                          {isOwner && (
                            <td className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap max-w-[150px] truncate">
                              {d.firma_nom || `Firma #${d.firma_id}`}
                            </td>
                          )}
                          <td className="font-semibold text-[var(--text)] whitespace-nowrap max-w-[180px] truncate">
                            {d.masul_nom || '—'}
                          </td>
                          <td className="max-w-[290px]">
                            <div className="text-[var(--text)] truncate">
                              <span className="text-[var(--text-muted)]">{serviceLabel}</span>
                              {d.yonalish ? ` · ${d.yonalish}` : ''}
                            </div>
                            {canSeeKpi && isEdited && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedDiffId((prev) => (prev === d.id ? null : d.id));
                                }}
                                data-testid={`deal-edited-badge-${d.id}`}
                                className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] border border-[var(--warning)]/60 bg-[var(--warning-weak)] text-[10px] font-semibold text-[var(--warning)] cursor-pointer"
                              >
                                <Pencil size={9} />
                                {locale === 'ru' ? `Изменено (${d.tahrir_soni})` : locale === 'en' ? `Edited (${d.tahrir_soni})` : `Tahrirlangan (${d.tahrir_soni})`}
                                <span className="underline ml-0.5">
                                  {showDiff
                                    ? locale === 'ru' ? 'скрыть' : locale === 'en' ? 'hide' : 'yopish'
                                    : locale === 'ru' ? 'было → стало' : locale === 'en' ? 'diff' : 'avvalgi → yangi'}
                                </span>
                              </button>
                            )}
                            {d.qarz > 0 && (
                              <div className="text-[11px] font-mono-num text-[var(--danger)] font-medium mt-0.5">
                                {t('deals.debt')}: {fmtMoney(d.qarz, d.valyuta)}
                                {d.qarz_muddat ? ` (${d.qarz_muddat})` : ''}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[190px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigate(`/savdolar/${d.id}`);
                              }}
                              className="text-[var(--text)] font-medium hover:text-[var(--accent)] cursor-pointer text-left block truncate max-w-full"
                            >
                              {clientPrimary}
                            </button>
                            {d.mijoz_tel && (
                              <div className="text-[11px] font-mono-num text-[var(--text-muted)] leading-tight">
                                {d.mijoz_tel}
                              </div>
                            )}
                            {d.mijoz_viloyat && (
                              <div className="text-[11px] text-[var(--text-muted)] leading-tight truncate">
                                {d.mijoz_viloyat}
                              </div>
                            )}
                          </td>
                          <td className="text-right font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                            {fmtMoney(d.xarajat, d.valyuta)}
                          </td>
                          <td className="text-right font-mono-num text-[var(--text)] whitespace-nowrap">
                            {fmtMoney(d.summa, d.valyuta)}
                          </td>
                          <td
                            className={`text-right font-mono-num font-bold whitespace-nowrap ${
                              d.foyda < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                            }`}
                          >
                            {fmtMoney(d.foyda, d.valyuta)}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-0.5">
                              <button
                                type="button"
                                onClick={() => setProposalDeal(d)}
                                title={t('deals.pdf')}
                                aria-label={`${t('deals.pdf')} #${d.id}`}
                                className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                              >
                                <FileText size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => copyPortalLink(d.portal_token)}
                                title={t('deals.portal')}
                                aria-label={`${t('deals.portal')} #${d.id}`}
                                className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                              >
                                <Copy size={14} />
                              </button>
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() => openEdit(d)}
                                title={t('common.edit')}
                                aria-label={`${t('common.edit')} #${d.id}`}
                                className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() => handleDelete(d)}
                                title={t('common.delete')}
                                aria-label={`${t('common.delete')} #${d.id}`}
                                className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {canSeeKpi && isEdited && showDiff && (
                          <tr className="bg-[var(--warning-weak)]/40">
                            <td colSpan={isOwner ? 9 : 8} className="px-4 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <span className="font-semibold text-[var(--warning)]">
                                  {locale === 'ru' ? 'История последнего изменения' : locale === 'en' ? 'Last edit comparison' : 'Oxirgi tahrir solishtirmasi'}
                                  {d.tahrir_kim_nom ? ` · ${d.tahrir_kim_nom}` : ''}
                                  {d.tahrir_vaqt ? ` · ${d.tahrir_vaqt}` : ''}
                                </span>
                              </div>
                              {diffs.length === 0 ? (
                                <span className="text-[var(--text-muted)]">—</span>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {diffs.map((df) => (
                                    <span key={df.key} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[11px]">
                                      <span className="font-sans font-semibold text-[var(--text-secondary)]">{pickDiffLabel(df, locale)}:</span>
                                      <span className="line-through text-[var(--danger)]">{df.before}</span>
                                      <span className="text-[var(--text-muted)]">→</span>
                                      <span className="font-bold text-[var(--success)]">{df.after}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Payment / Debt Modal (opened by clicking any deal row) */}
      <Modal open={Boolean(debtDeal)} title={t('deals.debt_modal_title')} onClose={() => setDebtDeal(null)}>
        {debtDeal && (
          <form onSubmit={handleSaveDebt} className="space-y-4">
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text)]">
                  #{debtDeal.raqam ?? debtDeal.id} · {t(`deals.type.${debtDeal.tur}`)} · {debtDeal.yonalish}
                </span>
                <StageText stage={debtDeal.bosqich} label={t(`deals.stage.${debtDeal.bosqich}`)} />
              </div>
              <div className="text-[var(--text-muted)]">
                {debtDeal.mijoz_tg || debtDeal.mijoz_nom || '—'}
                {debtDeal.mijoz_tel ? ` · ${debtDeal.mijoz_tel}` : ''}
              </div>
              <div className="flex items-center justify-between font-mono-num pt-1 border-t border-[var(--border)]">
                <span>
                  {t('deals.brutto')}: <strong className="text-[var(--text)]">{fmtMoney(debtDeal.summa, debtDeal.valyuta)}</strong>
                </span>
                <span>
                  {t('deals.profit')}: <strong className="text-[var(--success)]">{fmtMoney(debtDeal.foyda, debtDeal.valyuta)}</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t('deals.paid')} ({debtDeal.valyuta})
                </label>
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, debtDeal.summa)}
                  step="any"
                  required
                  value={debtForm.tolangan}
                  onChange={(e) => setDebtForm({ ...debtForm, tolangan: e.target.value })}
                  className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.debt_due')}</label>
                <input
                  type="date"
                  value={debtForm.qarz_muddat}
                  onChange={(e) => setDebtForm({ ...debtForm, qarz_muddat: e.target.value })}
                  className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">
                {t('deals.remaining_debt')}:{' '}
                <strong
                  className={`font-mono-num ${
                    Math.max(0, debtDeal.summa - Number(debtForm.tolangan || 0)) > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                  }`}
                >
                  {fmtMoney(Math.max(0, debtDeal.summa - Number(debtForm.tolangan || 0)), debtDeal.valyuta)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setDebtForm({ ...debtForm, tolangan: String(debtDeal.summa), qarz_muddat: '' })}
                className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
              >
                {t('deals.paid_full')}
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  const current = debtDeal;
                  setDebtDeal(null);
                  openEdit(current);
                }}
                className="gt-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
              >
                {t('common.edit')}
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDebtDeal(null)} className="gt-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">
                  {t('common.cancel')}
                </button>
                <button type="submit" className="gt-btn-primary px-4 py-1.5 text-xs cursor-pointer">
                  {t('deals.debt_save')}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Create / Edit Modal */}
      <Modal open={modalOpen} title={editing ? t('deals.edit') : t('deals.new')} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {isOwner && !editing && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {locale === 'ru' ? 'Компания' : locale === 'en' ? 'Company' : 'Firma / Kompaniya'}
              </label>
              <select
                required
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.firma_id}
                onChange={(e) => setForm({ ...form, firma_id: e.target.value })}
              >
                <option value="0">
                  {locale === 'ru' ? 'Мои сделки (Владелец)' : locale === 'en' ? 'My deals (Owner)' : "O'zimniki (Ega)"}
                </option>
                {firms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.client')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.mijoz_id} onChange={(e) => setForm({ ...form, mijoz_id: e.target.value })}>
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ism}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.type')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.tur} onChange={(e) => setForm({ ...form, tur: e.target.value })}>
                {['viza', 'avia', 'tur', 'transfer', 'mehmonxona'].map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`deals.type.${ty}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {locale === 'ru' ? 'Имя клиента' : locale === 'en' ? 'Client name' : 'Ism'}
              </label>
              <input
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.mijoz_ism}
                onChange={(e) => setForm({ ...form, mijoz_ism: e.target.value })}
                placeholder={locale === 'ru' ? 'Али Валиев' : locale === 'en' ? 'Ali Valiyev' : 'Ali Valiyev'}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {locale === 'ru' ? 'Телефон' : locale === 'en' ? 'Phone' : 'Telefon raqam'}
              </label>
              <input
                type="tel"
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.mijoz_tel}
                onChange={(e) => setForm({ ...form, mijoz_tel: e.target.value })}
                placeholder="+998901234567"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {locale === 'ru' ? 'Регион' : locale === 'en' ? 'Region' : 'Viloyat'}
              </label>
              <input
                list="uz-regions"
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.mijoz_viloyat}
                onChange={(e) => setForm({ ...form, mijoz_viloyat: e.target.value })}
                placeholder={locale === 'ru' ? 'Ташкент' : locale === 'en' ? 'Tashkent' : 'Toshkent'}
              />
              <datalist id="uz-regions">
                <option value="Toshkent shahri" />
                <option value="Toshkent viloyati" />
                <option value="Samarqand" />
                <option value="Buxoro" />
                <option value="Andijon" />
                <option value="Farg'ona" />
                <option value="Namangan" />
                <option value="Qashqadaryo" />
                <option value="Surxondaryo" />
                <option value="Xorazm" />
                <option value="Navoiy" />
                <option value="Jizzax" />
                <option value="Sirdaryo" />
                <option value="Qoraqalpog'iston" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.route')}</label>
              <input
                required
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.yonalish}
                onChange={(e) => setForm({ ...form, yonalish: e.target.value })}
                placeholder="1ta saudia visa brutto"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Telegram @username</label>
              <input
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.mijoz_tg}
                onChange={(e) => setForm({ ...form, mijoz_tg: e.target.value })}
                placeholder={t('deals.client_tg_placeholder')}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.pax')}</label>
              <input
                type="number"
                min={1}
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.odam}
                onChange={(e) => setForm({ ...form, odam: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.netto')}</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.xarajat}
                onChange={(e) => setForm({ ...form, xarajat: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.brutto')}</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.summa}
                onChange={(e) => setForm({ ...form, summa: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('common.currency')}</label>
              <select
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.valyuta}
                onChange={(e) => setForm({ ...form, valyuta: e.target.value })}
              >
                <option value="USD">USD</option>
                <option value="UZS">UZS</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.stage')}</label>
              <select
                className="gt-input w-full px-3 py-2 text-sm"
                value={form.bosqich}
                onChange={(e) => setForm({ ...form, bosqich: e.target.value })}
              >
                {['yangi', 'jarayonda', 'taklif', 'yopildi', 'sotilmadi'].map((st) => (
                  <option key={st} value={st}>
                    {t(`deals.stage.${st}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.deadline')}</label>
              <input
                type="date"
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
                value={form.muddat}
                onChange={(e) => setForm({ ...form, muddat: e.target.value })}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
            <div className="text-xs text-[var(--text-muted)] space-y-0.5">
              <div>
                {t('deals.profit')}:{' '}
                <span className="font-mono-num font-semibold text-[var(--success)]">
                  {fmtMoney(Number(form.summa || 0) - Number(form.xarajat || 0), form.valyuta)}
                </span>
              </div>
              {fxRate > 0 && Number(form.summa || 0) > 0 && (
                <div className="font-mono-num text-[11px]">
                  {t('deals.amount_hint')}: {convertDealAmount(Number(form.summa || 0), form.valyuta, fxRate)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
                {t('common.save')}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Proposal PDF Editor Modal */}
      <Modal open={Boolean(proposalDeal)} title={t('proposal.title')} onClose={() => setProposalDeal(null)}>
        {proposalDeal && (
          <div className="space-y-4">
            <div className="text-sm text-[var(--text-secondary)] flex items-center justify-between">
              <span>
                {proposalDeal.yonalish} · {fmtMoney(proposalDeal.summa, proposalDeal.valyuta)}
              </span>
              <StageText stage={proposalDeal.bosqich} label={t(`deals.stage.${proposalDeal.bosqich}`)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('proposal.doc_lang')}</label>
              <select
                className="gt-input w-full px-3 py-2 text-sm"
                value={propLang}
                onChange={(e) => setPropLang(e.target.value as 'uz' | 'ru' | 'en')}
              >
                <option value="uz">O‘zbek (UZ)</option>
                <option value="ru">Русский (RU)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('proposal.terms')}</label>
              <textarea
                rows={3}
                className="gt-input w-full px-3 py-2 text-sm"
                value={propTerms}
                onChange={(e) => setPropTerms(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setProposalDeal(null)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.close')}
              </button>
              <a
                href={`/api/deals/${proposalDeal.id}/pdf?til=${propLang}&shartlar=${encodeURIComponent(propTerms)}`}
                target="_blank"
                rel="noreferrer"
                className="gt-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <FileText size={14} /> {t('proposal.open_pdf')}
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* In-app Delete Confirmation Modal */}
      <Modal open={Boolean(confirmDeleteDeal)} title={t('common.delete')} onClose={() => setConfirmDeleteDeal(null)}>
        {confirmDeleteDeal && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--text-secondary)]">{t('deals.delete_confirm')}</p>
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
              <strong>#{confirmDeleteDeal.raqam ?? confirmDeleteDeal.id}</strong> · {confirmDeleteDeal.yonalish} · {fmtMoney(confirmDeleteDeal.summa, confirmDeleteDeal.valyuta)}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteDeal(null)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button type="button" onClick={executeDelete} className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer">
                {t('common.delete')}
              </button>
            </div>
          </div>
        )}
      </Modal>
        </>
      )}
    </div>
  );
}
