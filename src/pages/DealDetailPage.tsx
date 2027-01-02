import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, FileText, Plus, Send, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../lib/context';
import { fmtDate, fmtDateTime, fmtMoney } from '../shared/i18n-core';
import { StageText } from '../components/UI';

interface DealDetailPayload {
  deal: Record<string, unknown>;
  payments: Array<{ id: number; summa: number; sana: string; tur: string; izoh: string; migratsiya: number }>;
  files: Array<{ id: number; nom: string; tur: string; holat: string; hajm: number; yaratilgan: string }>;
  reminders: Array<{ id: number; tur: string; yuborilish: string; holat: string; matn: string }>;
  audits: Array<{ id: number; amal: string; kim_nom: string; vaqt: string; eski: string; yangi: string }>;
  checklist: string[];
}

export function DealDetailPage({ dealId, onNavigate }: { dealId: number; onNavigate: (path: string) => void }) {
  const { t, apiFetch, showToast, readOnly, locale } = useApp();
  const [data, setData] = useState<DealDetailPayload | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('naqd');
  const [payNote, setPayNote] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [uploadType, setUploadType] = useState('Pasport');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DealDetailPayload>(`/api/deals/${dealId}`);
      setData(res);
    } catch {
      setData(null);
    }
  }, [apiFetch, dealId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => onNavigate('/savdolar')} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
          <ArrowLeft size={14} /> {t('common.back')}
        </button>
        <div className="gt-card p-8 text-center text-sm text-[var(--text-muted)]">{t('errors.not_found')}</div>
      </div>
    );
  }

  const d = data.deal;
  const currency = String(d.valyuta || 'USD');
  const portalUrl = `${window.location.origin}/portal/${String(d.portal_token || '')}`;

  const addPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/deals/${dealId}/payments`, {
        method: 'POST',
        body: JSON.stringify({ summa: Number(payAmount), tur: payMethod, izoh: payNote }),
      });
      setPayAmount('');
      setPayNote('');
      showToast(t('common.saved'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const deletePayment = async (payId: number) => {
    try {
      await apiFetch(`/api/payments/${payId}`, { method: 'DELETE' });
      showToast(t('common.deleted'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('savdo_id', String(dealId));
    if (d.mijoz_id) fd.append('mijoz_id', String(d.mijoz_id));
    fd.append('tur', uploadType);
    try {
      await apiFetch('/api/files', { method: 'POST', body: fd });
      showToast(t('common.saved'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const approveFile = async (fileId: number, current: string) => {
    try {
      await apiFetch(`/api/files/${fileId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ holat: current === 'tasdiqlangan' ? 'yuklangan' : 'tasdiqlangan' }),
      });
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const requestSummary = async () => {
    setAiLoading(true);
    try {
      const prompt = `Deal #${dealId}: ${d.yonalish}, pax=${d.odam}, gross=${d.summa}, cost=${d.xarajat}, paid=${d.tolangan}, debt=${d.qarz}, stage=${d.bosqich}, date=${d.muddat}.`;
      const res = await apiFetch<{ text: string }>('/api/ai/xulosa', {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      });
      setAiSummary(res.text);
    } catch {
      setAiSummary(t('settings.ai_unavailable'));
    } finally {
      setAiLoading(false);
    }
  };

  const sendPortalToChat = async () => {
    try {
      const res = await apiFetch<{ sentToChat: boolean }>(`/api/deals/${dealId}/portal/send`, { method: 'POST' });
      showToast(res.sentToChat ? t('common.saved') : t('deals.portal_copied'));
      navigator.clipboard.writeText(portalUrl).catch(() => undefined);
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => onNavigate('/savdolar')} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
            <ArrowLeft size={14} /> {t('common.back')}
          </button>
          <div>
            <div className="text-base font-semibold text-[var(--text)]">
              #{String(d.raqam ?? dealId)} · {String(d.yonalish || '')}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              {String(d.mijoz_nom || '—')} · {fmtDate(String(d.muddat || ''))} · {String(d.odam)} {t('common.pax')} · <StageText stage={String(d.bosqich)} label={t(`deals.stage.${String(d.bosqich)}`)} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/deals/${dealId}/pdf?til=${locale}`}
            target="_blank"
            rel="noreferrer"
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <FileText size={14} /> {t('deals.pdf')}
          </a>
          <button
            type="button"
            onClick={() => { navigator.clipboard.writeText(portalUrl).catch(() => undefined); showToast(t('deals.portal_copied')); }}
            className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Copy size={14} /> {t('deals.portal')}
          </button>
          <a href={`/portal/${String(d.portal_token || '')}?til=${locale}`} target="_blank" rel="noreferrer" className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
            <ExternalLink size={14} /> {t('common.open')}
          </a>
          <button type="button" onClick={sendPortalToChat} className="gt-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
            <Send size={14} /> {t('deals.portal_send')}
          </button>
        </div>
      </div>

      {/* Financials row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="gt-card p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('deals.netto')}</div>
          <div className="font-mono-num text-lg font-semibold mt-1">{fmtMoney(Number(d.xarajat || 0), currency)}</div>
        </div>
        <div className="gt-card p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('deals.brutto')}</div>
          <div className="font-mono-num text-lg font-semibold mt-1">{fmtMoney(Number(d.summa || 0), currency)}</div>
        </div>
        <div className="gt-card p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('deals.profit')}</div>
          <div className="font-mono-num text-lg font-semibold text-[var(--success)] mt-1">{fmtMoney(Number(d.foyda || 0), currency)}</div>
        </div>
        <div className="gt-card p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('deals.paid')}</div>
          <div className="font-mono-num text-lg font-semibold text-[var(--accent)] mt-1">{fmtMoney(Number(d.tolangan || 0), currency)}</div>
        </div>
        <div className="gt-card p-4">
          <div className="text-xs text-[var(--text-muted)]">{t('deals.debt')}</div>
          <div className={`font-mono-num text-lg font-semibold mt-1 ${Number(d.qarz) > 0 ? 'text-[var(--danger)]' : 'text-[var(--text)]'}`}>
            {fmtMoney(Number(d.qarz || 0), currency)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payments & Installments */}
        <div className="gt-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text)]">{t('deals.payments')}</h2>
          <form onSubmit={addPayment} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="number"
                required
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={t('common.amount')}
                className="gt-input px-3 py-2 text-xs font-mono-num"
              />
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="gt-input px-2.5 py-2 text-xs">
                {['naqd', 'karta', 'bank', 'payme', 'click'].map((m) => <option key={m} value={m}>{t(`deals.method.${m}`)}</option>)}
              </select>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder={t('common.note')}
                className="gt-input px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" disabled={readOnly} className="gt-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap cursor-pointer">
              <Plus size={14} /> {t('deals.add_payment')}
            </button>
          </form>

          <div className="divide-y divide-[var(--border)]">
            {data.payments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">{t('deals.no_payments')}</p>
            ) : (
              data.payments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-mono-num font-semibold text-[var(--text)]">
                      {fmtMoney(p.summa, currency)}
                      {p.migratsiya === 1 && <span className="ml-2 text-[11px] text-[var(--text-muted)] font-sans font-normal">({t('deals.migration_tag')})</span>}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{fmtDate(p.sana)} · {t(`deals.method.${p.tur}`)} · {p.izoh || '—'}</div>
                  </div>
                  <button type="button" disabled={readOnly} onClick={() => deletePayment(p.id)} aria-label={t('common.delete')} className="p-1.5 text-[var(--danger)] hover:bg-[var(--surface-subtle)] rounded cursor-pointer">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Files & Document Checklist */}
        <div className="gt-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text)]">{t('deals.files')}</h2>
            <div className="flex items-center gap-2">
              <select value={uploadType} onChange={(e) => setUploadType(e.target.value)} className="gt-input text-xs px-2 py-1">
                {data.checklist.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <label className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                <Upload size={14} /> {t('files.upload')}
                <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt" className="hidden" onChange={handleUpload} />
              </label>
            </div>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {data.checklist.map((item) => {
              const matched = data.files.find((f) => f.tur.toLowerCase() === item.toLowerCase());
              return (
                <div key={item} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text)]">{item}</div>
                    <div className="text-[var(--text-muted)] truncate">
                      {matched ? `${matched.nom} · ${Math.round(matched.hajm / 1024)} KB` : t('files.missing')}
                    </div>
                  </div>
                  {matched ? (
                    <div className="flex items-center gap-2">
                      <a href={`/api/files/${matched.id}`} className="text-[var(--accent)] hover:underline">{t('common.download')}</a>
                      <button
                        type="button"
                        onClick={() => approveFile(matched.id, matched.holat)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                          matched.holat === 'tasdiqlangan'
                            ? 'border-[var(--success)]/40 text-[var(--success)]'
                            : 'border-[var(--border)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Check size={12} /> {matched.holat === 'tasdiqlangan' ? t('files.approved') : t('files.uploaded')}
                      </button>
                    </div>
                  ) : (
                    <span className="text-[var(--text-muted)]">{t('files.missing')}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* AI Summary + Audit trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gt-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text)]">{t('deals.ai_summary')}</h2>
            <button type="button" disabled={aiLoading} onClick={requestSummary} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
              <Sparkles size={14} /> {aiLoading ? t('app.loading') : t('deals.ai_summary_btn')}
            </button>
          </div>
          <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
            {aiSummary || t('common.empty')}
          </p>
        </div>

        <div className="gt-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text)]">{t('deals.audit_trail')}</h2>
          <div className="divide-y divide-[var(--border)] max-h-56 overflow-y-auto">
            {data.audits.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{t('common.empty')}</p>
            ) : (
              data.audits.map((a) => (
                <div key={a.id} className="py-2 text-xs flex items-center justify-between gap-2">
                  <span className="text-[var(--text)] font-medium">{a.kim_nom || 'System'} · {a.amal}</span>
                  <span className="font-mono-num text-[var(--text-muted)]">{fmtDateTime(a.vaqt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
