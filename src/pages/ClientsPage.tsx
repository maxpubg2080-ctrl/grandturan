import React, { useCallback, useEffect, useState } from 'react';
import { Cake, FileSpreadsheet, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../lib/context';
import { EmptyState, Modal, SegmentedTabs } from '../components/UI';
import { fmtDate, fmtMoney } from '../shared/i18n-core';

interface ClientRow {
  id: number;
  ism: string;
  telefon: string;
  telegram: string;
  manba: string;
  tugilgan_kun: string;
  izoh: string;
  deals_count: number;
  masul_nom: string;
  isBirthdayToday?: boolean;
}

interface ClientDetail {
  client: ClientRow;
  deals: Array<{ id: number; yonalish: string; summa: number; valyuta: string; bosqich: string; muddat: string }>;
  payments: Array<{ id: number; summa: number; sana: string; tur: string }>;
  tasks: Array<{ id: number; matn: string; muddat: string; bajarildi: number }>;
  files: Array<{ id: number; nom: string; tur: string; holat: string; hajm: number }>;
  chats: Array<{ id: number; kanal: string; oxirgi_matn: string }>;
  checklist: string[];
}

export function ClientsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, apiFetch, showToast, readOnly, locale } = useApp();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [detail, setDetail] = useState<ClientDetail | null>(null);
  const [detailTab, setDetailTab] = useState('deals');
  const [form, setForm] = useState({ ism: '', telefon: '', telegram: '', manba: 'Telegram', tugilgan_kun: '', izoh: '' });

  const load = useCallback(async () => {
    try {
      const rows = await apiFetch<ClientRow[]>(`/api/clients?q=${encodeURIComponent(query)}`);
      setClients(rows);
    } catch {
      // ignore
    }
  }, [apiFetch, query]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id: number) => {
    try {
      const data = await apiFetch<ClientDetail>(`/api/clients/${id}`);
      setDetail(data);
      setDetailTab('deals');
    } catch {
      showToast(t('errors.not_found'));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/clients', { method: 'POST', body: JSON.stringify(form) });
      setModalOpen(false);
      setForm({ ism: '', telefon: '', telegram: '', manba: 'Telegram', tugilgan_kun: '', izoh: '' });
      showToast(t('common.created'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(t('common.confirm_delete'))) return;
    try {
      await apiFetch(`/api/clients/${id}`, { method: 'DELETE' });
      showToast(t('common.deleted'));
      setDetail(null);
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const uploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!detail || !e.target.files?.[0]) return;
    const fd = new FormData();
    fd.append('file', e.target.files[0]);
    fd.append('mijoz_id', String(detail.client.id));
    fd.append('tur', 'Pasport');
    try {
      await apiFetch('/api/files', { method: 'POST', body: fd });
      showToast(t('common.saved'));
      openDetail(detail.client.id);
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('common.search')}
          aria-label={t('common.search')}
          className="gt-input px-3 py-1.5 text-xs w-56"
        />
        <div className="flex items-center gap-2">
          <a href={`/api/export/clients.xlsx?til=${locale}`} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button type="button" onClick={() => onNavigate('/import')} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
            {t('clients.import')}
          </button>
          <button type="button" disabled={readOnly} onClick={() => setModalOpen(true)} className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer">
            <Plus size={14} /> {t('clients.new')}
          </button>
        </div>
      </div>

      {clients.length === 0 ? (
        <EmptyState title={t('common.empty')} actionLabel={t('clients.new')} onAction={() => setModalOpen(true)} />
      ) : (
        <div className="gt-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full gt-table">
              <thead>
                <tr>
                  <th>{t('clients.name')}</th>
                  <th>{t('clients.phone')}</th>
                  <th>{t('clients.telegram')}</th>
                  <th>{t('clients.source')}</th>
                  <th>{t('clients.birthday')}</th>
                  <th className="text-right">{t('clients.deals_count')}</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id} className="cursor-pointer" onClick={() => openDetail(c.id)}>
                    <td className="font-medium text-[var(--text)]">
                      <span className="inline-flex items-center gap-2">
                        {c.ism}
                        {c.isBirthdayToday && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--warning)] font-medium">
                            <Cake size={13} /> {t('clients.birthday_badge')}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="font-mono-num text-xs text-[var(--text-secondary)]">{c.telefon || '—'}</td>
                    <td className="text-xs text-[var(--accent)]">{c.telegram || '—'}</td>
                    <td className="text-xs text-[var(--text-muted)]">{c.manba}</td>
                    <td className="font-mono-num text-xs text-[var(--text-muted)]">{fmtDate(c.tugilgan_kun)}</td>
                    <td className="text-right font-mono-num">{c.deals_count}</td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <button type="button" disabled={readOnly} onClick={() => handleDelete(c.id)} aria-label={t('common.delete')} className="p-1.5 text-[var(--danger)] hover:bg-[var(--surface-subtle)] rounded cursor-pointer">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Client Modal */}
      <Modal open={modalOpen} title={t('clients.new')} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.name')}</label>
            <input required className="gt-input w-full px-3 py-2 text-sm" value={form.ism} onChange={(e) => setForm({ ...form, ism: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.phone')}</label>
              <input className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.telefon} onChange={(e) => setForm({ ...form, telefon: e.target.value })} placeholder="+998 90 ..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.telegram')}</label>
              <input className="gt-input w-full px-3 py-2 text-sm" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="@username" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.source')}</label>
              <select className="gt-input w-full px-3 py-2 text-sm" value={form.manba} onChange={(e) => setForm({ ...form, manba: e.target.value })}>
                <option>Telegram</option>
                <option>Instagram</option>
                <option>WhatsApp</option>
                <option>Referral</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.birthday')}</label>
              <input type="date" className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.tugilgan_kun} onChange={(e) => setForm({ ...form, tugilgan_kun: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{t('clients.note')}</label>
            <textarea rows={2} className="gt-input w-full px-3 py-2 text-sm" value={form.izoh} onChange={(e) => setForm({ ...form, izoh: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.cancel')}</button>
            <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">{t('common.save')}</button>
          </div>
        </form>
      </Modal>

      {/* Client Profile Modal */}
      <Modal open={Boolean(detail)} title={detail ? `${t('clients.card_title')} — ${detail.client.ism}` : ''} onClose={() => setDetail(null)} maxWidth="max-w-2xl">
        {detail && (
          <div className="space-y-4">
            <div className="text-xs text-[var(--text-muted)]">
              {detail.client.telefon || '—'} · {detail.client.telegram || '—'} · {detail.client.manba}
              {detail.client.tugilgan_kun ? ` · ${fmtDate(detail.client.tugilgan_kun)}` : ''}
            </div>
            <SegmentedTabs
              value={detailTab}
              onChange={setDetailTab}
              options={[
                { value: 'deals', label: `${t('clients.tab_deals')} (${detail.deals.length})` },
                { value: 'payments', label: `${t('clients.tab_payments')} (${detail.payments.length})` },
                { value: 'files', label: `${t('clients.tab_files')} (${detail.files.length})` },
                { value: 'tasks', label: `${t('clients.tab_tasks')} (${detail.tasks.length})` },
              ]}
            />
            {detailTab === 'deals' && (
              <div className="divide-y divide-[var(--border)]">
                {detail.deals.length === 0 ? <p className="text-xs text-[var(--text-muted)] py-3">{t('common.empty')}</p> : detail.deals.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => { setDetail(null); onNavigate(`/savdolar/${d.id}`); }}
                    className="w-full py-2.5 flex items-center justify-between text-xs hover:bg-[var(--surface-subtle)] px-2 rounded cursor-pointer"
                  >
                    <span className="font-medium text-[var(--text)]">#{d.id} · {d.yonalish}</span>
                    <span className="font-mono-num">{fmtMoney(d.summa, d.valyuta)}</span>
                  </button>
                ))}
              </div>
            )}
            {detailTab === 'payments' && (
              <div className="divide-y divide-[var(--border)]">
                {detail.payments.length === 0 ? <p className="text-xs text-[var(--text-muted)] py-3">{t('common.empty')}</p> : detail.payments.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                    <span>{fmtDate(p.sana)} · {t(`deals.method.${p.tur}`)}</span>
                    <span className="font-mono-num font-semibold">{fmtMoney(p.summa, 'USD')}</span>
                  </div>
                ))}
              </div>
            )}
            {detailTab === 'files' && (
              <div className="space-y-3">
                <label className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                  <Upload size={14} /> {t('files.upload')}
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt" className="hidden" onChange={uploadFile} />
                </label>
                <div className="divide-y divide-[var(--border)]">
                  {detail.files.map((f) => (
                    <div key={f.id} className="py-2 flex items-center justify-between text-xs">
                      <span>{f.nom} · {f.tur}</span>
                      <a href={`/api/files/${f.id}`} className="text-[var(--accent)] hover:underline">{t('common.download')}</a>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {detailTab === 'tasks' && (
              <div className="divide-y divide-[var(--border)]">
                {detail.tasks.length === 0 ? <p className="text-xs text-[var(--text-muted)] py-3">{t('common.empty')}</p> : detail.tasks.map((tk) => (
                  <div key={tk.id} className="py-2 flex items-center justify-between text-xs">
                    <span className={tk.bajarildi ? 'line-through text-[var(--text-muted)]' : ''}>{tk.matn}</span>
                    <span className="font-mono-num text-[var(--text-muted)]">{fmtDate(tk.muddat)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
