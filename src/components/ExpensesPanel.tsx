import React, { useCallback, useEffect, useState } from 'react';
import { Building2, FileSpreadsheet, Loader2, Plus, Receipt, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { Modal } from './UI';
import { fmtDate, fmtMoney } from '../shared/i18n-core';

interface ExpenseRow {
  id: number;
  firma_id: number;
  firma_nom?: string;
  masul_id: number;
  masul_nom?: string;
  summa: number;
  valyuta: 'UZS' | 'USD';
  izoh: string;
  sana: string;
  yaratilgan: string;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function ExpensesPanel({ compact = false }: { compact?: boolean }) {
  const { user, apiFetch, showToast, readOnly, t, locale } = useApp();
  const isBossOrOwner = user?.rol === 'boshliq' || user?.rol === 'ega';
  const isOwner = user?.rol === 'ega';

  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [firms, setFirms] = useState<Array<{ id: number; nom: string }>>([]);
  const [firmFilter, setFirmFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [summa, setSumma] = useState('');
  const [valyuta, setValyuta] = useState<'UZS' | 'USD'>('UZS');
  const [izoh, setIzoh] = useState('');
  const [sana, setSana] = useState(todayStr);
  const [targetFirmId, setTargetFirmId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    apiFetch<Array<{ id: number; nom: string }>>('/api/firms')
      .then((res) => {
        if (Array.isArray(res)) {
          setFirms(res);
          if (!targetFirmId && res[0]) setTargetFirmId(String(res[0].id));
        }
      })
      .catch(() => undefined);
  }, [apiFetch, isOwner, targetFirmId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (isOwner && firmFilter) qs.set('firma_id', firmFilter);
      const res = await apiFetch<{ rows: ExpenseRow[]; totals: Record<string, number> }>(`/api/expenses?${qs.toString()}`);
      setRows(Array.isArray(res.rows) ? res.rows : []);
      setTotals(res.totals || {});
    } catch {
      setRows([]);
      setTotals({});
    } finally {
      setLoading(false);
    }
  }, [apiFetch, firmFilter, isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(summa);
    if (!Number.isFinite(num) || num <= 0 || !izoh.trim()) return;
    setSaving(true);
    try {
      await apiFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          summa: num,
          valyuta,
          izoh: izoh.trim(),
          sana,
          firma_id: isOwner ? Number(targetFirmId || user?.firma_id || 1) : undefined,
        }),
      });
      setSumma('');
      setIzoh('');
      showToast(t('common.saved'));
      await load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: ExpenseRow) => {
    try {
      await apiFetch(`/api/expenses/${row.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      showToast(t('common.deleted'));
      await load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const exportUrl =
    isOwner && firmFilter
      ? `/api/export/expenses.xlsx?firma_id=${firmFilter}&til=${locale}`
      : `/api/export/expenses.xlsx?til=${locale}`;

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)] inline-flex items-center gap-2">
              <Receipt size={16} className="text-[var(--accent)]" />
              Kunlik rasxodlar / Chiqimlar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {isBossOrOwner
                ? "Barcha xodimlarning kunlik xarajatlari ko'rinadi."
                : "Bu yerda faqat o'zingiz kiritgan rasxodlar ko'rinadi."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && firms.length > 0 && (
              <select
                value={firmFilter}
                onChange={(e) => setFirmFilter(e.target.value)}
                aria-label="Firma"
                className="gt-input px-2.5 py-1.5 text-xs"
              >
                <option value="">Barcha firmalar</option>
                {firms.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {f.nom}
                  </option>
                ))}
              </select>
            )}
            <div className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-mono-num">
              Jami:{' '}
              <strong className="text-[var(--danger)]">
                {Object.keys(totals).length === 0
                  ? '0'
                  : Object.entries(totals)
                      .map(([cur, v]) => fmtMoney(v, cur))
                      .join(' · ')}
              </strong>
            </div>
            <a href={exportUrl} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap">
              <FileSpreadsheet size={14} /> Excel
            </a>
          </div>
        </div>
      )}

      {/* Manual daily expense entry form */}
      <form onSubmit={handleAdd} className="gt-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        {isOwner && firms.length > 0 && (
          <label className="sm:col-span-2 space-y-1 text-[11px] text-[var(--text-muted)]">
            <span>Firma</span>
            <select
              value={targetFirmId}
              onChange={(e) => setTargetFirmId(e.target.value)}
              className="gt-input w-full px-2.5 py-2 text-xs"
            >
              {firms.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.nom}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="sm:col-span-2 space-y-1 text-[11px] text-[var(--text-muted)]">
          <span>Summa *</span>
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            value={summa}
            onChange={(e) => setSumma(e.target.value)}
            placeholder="50000"
            className="gt-input w-full px-3 py-2 text-xs font-mono-num"
          />
        </label>
        <label className="sm:col-span-1 space-y-1 text-[11px] text-[var(--text-muted)]">
          <span>Valyuta</span>
          <select
            value={valyuta}
            onChange={(e) => setValyuta(e.target.value === 'USD' ? 'USD' : 'UZS')}
            className="gt-input w-full px-2 py-2 text-xs"
          >
            <option value="UZS">UZS</option>
            <option value="USD">USD</option>
          </select>
        </label>
        <label className="sm:col-span-2 space-y-1 text-[11px] text-[var(--text-muted)]">
          <span>Sana</span>
          <input
            type="date"
            value={sana}
            onChange={(e) => setSana(e.target.value)}
            className="gt-input w-full px-2.5 py-2 text-xs font-mono-num"
          />
        </label>
        <label className={`${isOwner && firms.length > 0 ? 'sm:col-span-3' : 'sm:col-span-5'} space-y-1 text-[11px] text-[var(--text-muted)]`}>
          <span>Nima uchun olindi / izoh *</span>
          <input
            type="text"
            required
            value={izoh}
            onChange={(e) => setIzoh(e.target.value)}
            placeholder="Masalan: tushlik, taksi, kanselyariya..."
            className="gt-input w-full px-3 py-2 text-xs"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving || readOnly}
            className="gt-btn-primary w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
            Qo'shish
          </button>
        </div>
      </form>

      {/* Table */}
      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table text-xs">
            <thead>
              <tr>
                <th>Sana</th>
                {isOwner && <th>Firma</th>}
                <th>Xodim</th>
                <th>Sabab / Izoh</th>
                <th className="text-right">Summa</th>
                <th className="text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isOwner ? 6 : 5} className="text-center py-8 text-[var(--text-muted)]">
                    <Loader2 size={16} className="animate-spin inline" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 6 : 5} className="text-center py-8 text-[var(--text-muted)]">
                    Hozircha rasxod yozilmagan
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono-num whitespace-nowrap text-[var(--text-muted)]">{fmtDate(r.sana)}</td>
                    {isOwner && (
                      <td className="whitespace-nowrap text-[var(--accent)]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 size={11} /> {r.firma_nom || `Firma #${r.firma_id}`}
                        </span>
                      </td>
                    )}
                    <td className="font-medium text-[var(--text)] whitespace-nowrap">{r.masul_nom || '—'}</td>
                    <td className="text-[var(--text-secondary)]">{r.izoh}</td>
                    <td className="text-right font-mono-num font-bold text-[var(--danger)] whitespace-nowrap">
                      -{fmtMoney(r.summa, r.valyuta === 'USD' ? 'USD' : 'UZS')}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {confirmDeleteId === r.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={readOnly}
                            onClick={() => handleDelete(r)}
                            className="px-2 py-0.5 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer"
                          >
                            {t('common.delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label={t('common.cancel')}
                            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => setConfirmDeleteId(r.id)}
                          aria-label={`O'chirish: ${r.izoh}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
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

/**
 * Compact "+ Rasxod" quick button placed beside the notification bell in the header.
 */
export function QuickExpenseButton() {
  const { user, apiFetch, showToast, readOnly, t } = useApp();
  const [open, setOpen] = useState(false);
  const [summa, setSumma] = useState('');
  const [valyuta, setValyuta] = useState<'UZS' | 'USD'>('UZS');
  const [izoh, setIzoh] = useState('');
  const [sana, setSana] = useState(todayStr);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(summa);
    if (!Number.isFinite(num) || num <= 0 || !izoh.trim()) return;
    setSaving(true);
    try {
      await apiFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          summa: num,
          valyuta,
          izoh: izoh.trim(),
          sana,
          firma_id: user?.firma_id || undefined,
        }),
      });
      setSumma('');
      setIzoh('');
      setOpen(false);
      showToast('Rasxod saqlandi!');
      window.dispatchEvent(new CustomEvent('gt:expense-added'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => setOpen(true)}
        aria-label="Tezkor rasxod qo'shish"
        title="Rasxod kiritish"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--danger)] hover:text-[var(--danger)] text-xs font-semibold text-[var(--text)] cursor-pointer transition shrink-0 whitespace-nowrap"
      >
        <Receipt size={14} className="text-[var(--danger)]" />
        <span className="hidden sm:inline">Rasxod</span>
      </button>

      <Modal open={open} title="Kunlik rasxod kiritish" onClose={() => setOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <label className="col-span-2 space-y-1 text-xs text-[var(--text-muted)]">
              <span>Summa *</span>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={summa}
                onChange={(e) => setSumma(e.target.value)}
                placeholder="50000"
                className="gt-input w-full px-3 py-2 text-sm font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-muted)]">
              <span>Valyuta</span>
              <select
                value={valyuta}
                onChange={(e) => setValyuta(e.target.value === 'USD' ? 'USD' : 'UZS')}
                className="gt-input w-full px-2.5 py-2 text-sm"
              >
                <option value="UZS">UZS</option>
                <option value="USD">USD</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Sana</span>
            <input
              type="date"
              value={sana}
              onChange={(e) => setSana(e.target.value)}
              className="gt-input w-full px-3 py-2 text-sm font-mono-num"
            />
          </label>
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Nima uchun olindi / izoh *</span>
            <input
              type="text"
              required
              value={izoh}
              onChange={(e) => setIzoh(e.target.value)}
              placeholder="Masalan: taksi, tushlik, ofis uchun..."
              className="gt-input w-full px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 size={13} className="animate-spin" />}
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
