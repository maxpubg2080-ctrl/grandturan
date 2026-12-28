import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns3, Copy, FileSpreadsheet, FileText, List, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../lib/context';
import { EmptyState, Modal, SegmentedTabs, StageText } from '../components/UI';
import { fmtDate, fmtMoney } from '../shared/i18n-core';
import { adjacentStage, PIPELINE_STAGES, summarizePipeline } from '../shared/pipeline';

interface DealRow {
  id: number;
  mijoz_id: number | null;
  mijoz_nom: string;
  mijoz_tg: string;
  tur: string;
  yonalish: string;
  odam: number;
  xarajat: number;
  summa: number;
  valyuta: string;
  tolangan: number;
  qarz: number;
  foyda: number;
  bosqich: string;
  muddat: string;
  masul_nom: string;
  portal_token: string;
}

interface ClientOpt {
  id: number;
  ism: string;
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

export function DealsPage({ onNavigate, initialQuery = '' }: { onNavigate: (path: string) => void; initialQuery?: string }) {
  const { t, apiFetch, showToast, readOnly, locale } = useApp();
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [stage, setStage] = useState('all');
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
  const [proposalDeal, setProposalDeal] = useState<DealRow | null>(null);
  const [propLang, setPropLang] = useState(locale);
  const [propTerms, setPropTerms] = useState('');

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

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

  const pipelineSummary = useMemo(() => summarizePipeline(deals), [deals]);

  const [form, setForm] = useState({
    mijoz_id: '',
    tur: 'avia',
    yonalish: '',
    odam: '1',
    xarajat: '',
    summa: '',
    valyuta: 'USD',
    bosqich: 'yangi',
    muddat: new Date().toISOString().slice(0, 10),
    mijoz_tg: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c] = await Promise.all([
        apiFetch<DealRow[]>(`/api/deals?stage=${encodeURIComponent(stage)}&q=${encodeURIComponent(query)}`),
        apiFetch<ClientOpt[]>('/api/clients'),
      ]);
      setDeals(d);
      setClients(c);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [apiFetch, stage, query]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      mijoz_id: clients[0]?.id ? String(clients[0].id) : '',
      tur: 'avia',
      yonalish: '',
      odam: '1',
      xarajat: '',
      summa: '',
      valyuta: 'USD',
      bosqich: 'yangi',
      muddat: new Date().toISOString().slice(0, 10),
      mijoz_tg: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: DealRow) => {
    setEditing(d);
    setForm({
      mijoz_id: d.mijoz_id ? String(d.mijoz_id) : '',
      tur: d.tur,
      yonalish: d.yonalish,
      odam: String(d.odam),
      xarajat: String(d.xarajat),
      summa: String(d.summa),
      valyuta: d.valyuta || 'USD',
      bosqich: d.bosqich,
      muddat: d.muddat || '',
      mijoz_tg: d.mijoz_tg || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        mijoz_id: form.mijoz_id ? Number(form.mijoz_id) : null,
        odam: Number(form.odam || 1),
        xarajat: Number(form.xarajat || 0),
        summa: Number(form.summa || 0),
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

  const handleStageChange = async (d: DealRow, nextStage: string) => {
    try {
      await apiFetch(`/api/deals/${d.id}`, { method: 'PUT', body: JSON.stringify({ bosqich: nextStage }) });
      setDeals((prev) => prev.map((row) => (row.id === d.id ? { ...row, bosqich: nextStage } : row)));
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleDelete = async (d: DealRow) => {
    if (!window.confirm(t('deals.delete_confirm'))) return;
    try {
      await apiFetch(`/api/deals/${d.id}`, { method: 'DELETE' });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.search')}
            aria-label={t('common.search')}
            className="gt-input px-3 py-1.5 text-xs w-44 sm:w-52"
          />
          <a href="/api/export/deals.xlsx" className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap">
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button type="button" disabled={readOnly} onClick={openCreate} className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer">
            <Plus size={14} /> {t('deals.new')}
          </button>
        </div>
      </div>

      {!loading && deals.length === 0 ? (
        <EmptyState title={t('dash.no_deals')} actionLabel={t('deals.new')} onAction={openCreate} />
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-5 gap-3 min-w-[980px]">
            {PIPELINE_STAGES.map((st) => {
              const summary = pipelineSummary.stages.find((s) => s.stage === st);
              const colDeals = deals.filter((d) => d.bosqich === st);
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
                      {summary?.count || 0} {t('deals.pipeline_count')} · {formatCurrencyTotals(summary?.totalsByCurrency || {})}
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
                                {d.mijoz_nom || d.mijoz_tg || `#${d.id}`}
                              </button>
                              <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0">#{d.id}</span>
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
        <div className="gt-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full gt-table">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('deals.client')}</th>
                  <th>{t('deals.route')}</th>
                  <th className="text-right">{t('deals.pax')}</th>
                  <th className="text-right">{t('deals.netto')}</th>
                  <th className="text-right">{t('deals.brutto')}</th>
                  <th className="text-right">{t('deals.debt')}</th>
                  <th className="text-right">{t('deals.profit')}</th>
                  <th>{t('deals.stage')}</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {deals.map((d) => (
                  <tr key={d.id}>
                    <td className="font-mono-num text-xs text-[var(--text-muted)] whitespace-nowrap">{fmtDate(d.muddat)}</td>
                    <td className="truncate max-w-[150px]">
                      <button type="button" onClick={() => onNavigate(`/savdolar/${d.id}`)} className="text-[var(--text)] font-medium hover:text-[var(--accent)] cursor-pointer text-left">
                        {d.mijoz_nom || d.mijoz_tg || `#${d.id}`}
                      </button>
                    </td>
                    <td className="truncate max-w-[200px]">
                      <div className="text-[var(--text)]">{d.yonalish}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{t(`deals.type.${d.tur}`)} · {d.masul_nom || '—'}</div>
                    </td>
                    <td className="text-right font-mono-num">{d.odam}</td>
                    <td className="text-right font-mono-num text-[var(--text-muted)] whitespace-nowrap">{fmtMoney(d.xarajat, d.valyuta)}</td>
                    <td className="text-right font-mono-num whitespace-nowrap">{fmtMoney(d.summa, d.valyuta)}</td>
                    <td className={`text-right font-mono-num whitespace-nowrap ${d.qarz > 0 ? 'text-[var(--danger)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                      {d.qarz > 0 ? fmtMoney(d.qarz, d.valyuta) : '—'}
                    </td>
                    <td className="text-right font-mono-num text-[var(--success)] font-medium whitespace-nowrap">{fmtMoney(d.foyda, d.valyuta)}</td>
                    <td>
                      <select
                        aria-label={`${t('deals.stage')} #${d.id}`}
                        disabled={readOnly}
                        value={d.bosqich}
                        onChange={(e) => handleStageChange(d, e.target.value)}
                        className="gt-input text-xs py-1 px-2"
                      >
                        {['yangi', 'jarayonda', 'taklif', 'yopildi', 'sotilmadi'].map((st) => (
                          <option key={st} value={st}>{t(`deals.stage.${st}`)}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setProposalDeal(d)} title={t('deals.pdf')} aria-label={`${t('deals.pdf')} #${d.id}`} className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer">
                          <FileText size={15} />
                        </button>
                        <button type="button" onClick={() => copyPortalLink(d.portal_token)} title={t('deals.portal')} aria-label={`${t('deals.portal')} #${d.id}`} className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer">
                          <Copy size={15} />
                        </button>
                        <button type="button" disabled={readOnly} onClick={() => openEdit(d)} title={t('common.edit')} aria-label={`${t('common.edit')} #${d.id}`} className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer">
                          <Pencil size={15} />
                        </button>
                        <button type="button" disabled={readOnly} onClick={() => handleDelete(d)} title={t('common.delete')} aria-label={`${t('common.delete')} #${d.id}`} className="p-1.5 rounded hover:bg-[var(--surface-subtle)] text-[var(--danger)] cursor-pointer">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal open={modalOpen} title={editing ? t('deals.edit') : t('deals.new')} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.client')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.mijoz_id} onChange={(e) => setForm({ ...form, mijoz_id: e.target.value })}>
                <option value="">—</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.ism}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.type')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.tur} onChange={(e) => setForm({ ...form, tur: e.target.value })}>
                {['avia', 'tur', 'viza', 'transfer', 'mehmonxona'].map((ty) => <option key={ty} value={ty}>{t(`deals.type.${ty}`)}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.route')}</label>
            <input required className="gt-input w-full px-3 py-2 text-sm" value={form.yonalish} onChange={(e) => setForm({ ...form, yonalish: e.target.value })} placeholder={t('deals.route')} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.pax')}</label>
              <input type="number" min={1} className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.odam} onChange={(e) => setForm({ ...form, odam: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.netto')}</label>
              <input type="number" required className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.xarajat} onChange={(e) => setForm({ ...form, xarajat: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.brutto')}</label>
              <input type="number" required className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.summa} onChange={(e) => setForm({ ...form, summa: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('common.currency')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.valyuta} onChange={(e) => setForm({ ...form, valyuta: e.target.value })}>
                <option value="USD">USD</option>
                <option value="UZS">UZS</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.stage')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.bosqich} onChange={(e) => setForm({ ...form, bosqich: e.target.value })}>
                {['yangi', 'jarayonda', 'taklif', 'yopildi', 'sotilmadi'].map((st) => <option key={st} value={st}>{t(`deals.stage.${st}`)}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('deals.deadline')}</label>
              <input type="date" className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.muddat} onChange={(e) => setForm({ ...form, muddat: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
            <span className="text-xs text-[var(--text-muted)]">
              {t('deals.profit')}: <span className="font-mono-num font-semibold text-[var(--success)]">{fmtMoney(Number(form.summa || 0) - Number(form.xarajat || 0), form.valyuta)}</span>
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.cancel')}</button>
              <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">{t('common.save')}</button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Proposal PDF Editor Modal */}
      <Modal open={Boolean(proposalDeal)} title={t('proposal.title')} onClose={() => setProposalDeal(null)}>
        {proposalDeal && (
          <div className="space-y-4">
            <div className="text-sm text-[var(--text-secondary)] flex items-center justify-between">
              <span>{proposalDeal.yonalish} · {fmtMoney(proposalDeal.summa, proposalDeal.valyuta)}</span>
              <StageText stage={proposalDeal.bosqich} label={t(`deals.stage.${proposalDeal.bosqich}`)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('proposal.doc_lang')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={propLang} onChange={(e) => setPropLang(e.target.value as 'uz' | 'ru' | 'en')}>
                <option value="uz">O‘zbek (UZ)</option>
                <option value="ru">Русский (RU)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('proposal.terms')}</label>
              <textarea rows={3} className="gt-input w-full px-3 py-2 text-sm" value={propTerms} onChange={(e) => setPropTerms(e.target.value)} />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setProposalDeal(null)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.close')}</button>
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
    </div>
  );
}
