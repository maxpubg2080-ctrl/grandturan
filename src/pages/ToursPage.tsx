import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Compass,
  Loader2,
  MapPin,
  Moon,
  Pencil,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { Modal } from '../components/UI';
import { fmtMoney, Locale } from '../shared/i18n-core';

interface TourItem {
  id: number;
  firma_id: number;
  firma_nom?: string;
  nom: string;
  yonalish: string;
  tur_turi: 'tur' | 'viza' | 'avia' | 'transfer' | 'mehmonxona';
  kecha: number;
  narx: number;
  valyuta: 'USD' | 'UZS';
  tavsif: string;
  rasm_url: string;
  faol: number;
  yaratilgan: string;
}

interface FirmOpt {
  id: number;
  nom: string;
}

const LABELS: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    addTour: string;
    editTour: string;
    searchPlaceholder: string;
    showInactive: string;
    allFirms: string;
    empty: string;
    firm: string;
    name: string;
    route: string;
    type: string;
    nights: string;
    price: string;
    currency: string;
    description: string;
    imageUrl: string;
    active: string;
    inactive: string;
    addToDeal: string;
    deleteConfirm: string;
    types: Record<TourItem['tur_turi'], string>;
  }
> = {
  uz: {
    title: 'Turlar katalogi',
    subtitle: "Tayyor turlar, vizalar va paketlarni bir marta qo'shing va savdolarda qayta ishlating",
    addTour: 'Yangi tur',
    editTour: 'Turni tahrirlash',
    searchPlaceholder: "Nom, yo'nalish yoki tavsif bo'yicha qidirish...",
    showInactive: "Nofaollarini ham ko'rsatish",
    allFirms: 'Barcha firmalar',
    empty: "Hozircha turlar qo'shilmagan",
    firm: 'Firma',
    name: 'Tur nomi',
    route: "Yo'nalish",
    type: 'Xizmat turi',
    nights: 'Kecha soni',
    price: 'Narxi',
    currency: 'Valyuta',
    description: 'Tavsif / ichiga kiradi',
    imageUrl: 'Rasm havolasi (https://)',
    active: 'Faol',
    inactive: 'Nofaol',
    addToDeal: "Savdoga qo'shish",
    deleteConfirm: "Ushbu turni o'chirmoqchimisiz?",
    types: {
      tur: 'Tur',
      viza: 'Viza',
      avia: 'Aviabilet',
      transfer: 'Transfer',
      mehmonxona: 'Mehmonxona',
    },
  },
  ru: {
    title: 'Каталог туров',
    subtitle: 'Добавьте готовые туры, визы и пакеты один раз и используйте их в сделках',
    addTour: 'Новый тур',
    editTour: 'Редактировать тур',
    searchPlaceholder: 'Поиск по названию, направлению или описанию...',
    showInactive: 'Показать неактивные',
    allFirms: 'Все фирмы',
    empty: 'Туров пока нет',
    firm: 'Фирма',
    name: 'Название тура',
    route: 'Направление',
    type: 'Тип услуги',
    nights: 'Ночей',
    price: 'Цена',
    currency: 'Валюта',
    description: 'Описание / что включено',
    imageUrl: 'Ссылка на фото (https://)',
    active: 'Активен',
    inactive: 'Неактивен',
    addToDeal: 'В сделку',
    deleteConfirm: 'Удалить этот тур?',
    types: {
      tur: 'Тур',
      viza: 'Виза',
      avia: 'Авиабилет',
      transfer: 'Трансфер',
      mehmonxona: 'Отель',
    },
  },
  en: {
    title: 'Tour catalog',
    subtitle: 'Save reusable tours, visas, and packages once and launch them into deals',
    addTour: 'New tour',
    editTour: 'Edit tour',
    searchPlaceholder: 'Search by title, destination, or description...',
    showInactive: 'Include inactive',
    allFirms: 'All firms',
    empty: 'No tours added yet',
    firm: 'Firm',
    name: 'Tour name',
    route: 'Destination',
    type: 'Service type',
    nights: 'Nights',
    price: 'Price',
    currency: 'Currency',
    description: 'Description / inclusions',
    imageUrl: 'Image URL (https://)',
    active: 'Active',
    inactive: 'Inactive',
    addToDeal: 'Create deal',
    deleteConfirm: 'Delete this tour?',
    types: {
      tur: 'Tour',
      viza: 'Visa',
      avia: 'Flight',
      transfer: 'Transfer',
      mehmonxona: 'Hotel',
    },
  },
};

const EMPTY_FORM = {
  firma_id: '',
  nom: '',
  yonalish: '',
  tur_turi: 'tur' as TourItem['tur_turi'],
  kecha: '7',
  narx: '',
  valyuta: 'USD' as 'USD' | 'UZS',
  tavsif: '',
  rasm_url: '',
  faol: true,
};

export function ToursPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, locale, apiFetch, showToast, t } = useApp();
  const isOwner = user?.rol === 'ega';
  const L = LABELS[locale] || LABELS.uz;

  const [tours, setTours] = useState<TourItem[]>([]);
  const [firms, setFirms] = useState<FirmOpt[]>([]);
  const [firmFilter, setFirmFilter] = useState('');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TourItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    apiFetch<FirmOpt[]>('/api/firms')
      .then((rows) => {
        if (Array.isArray(rows)) setFirms(rows.map((f) => ({ id: f.id, nom: f.nom })));
      })
      .catch(() => {
        // ignore
      });
  }, [apiFetch, isOwner]);

  const loadTours = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('q', query.trim());
      if (showAll) qs.set('all', '1');
      if (isOwner && firmFilter) qs.set('firma_id', firmFilter);
      const rows = await apiFetch<TourItem[]>(`/api/tours?${qs.toString()}`);
      setTours(Array.isArray(rows) ? rows : []);
    } catch {
      showToast(t('errors.server'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, firmFilter, isOwner, query, showAll, showToast, t]);

  useEffect(() => {
    const timer = window.setTimeout(loadTours, 200);
    return () => window.clearTimeout(timer);
  }, [loadTours]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      firma_id: isOwner ? firmFilter || String(firms[0]?.id || user?.firma_id || 1) : String(user?.firma_id || ''),
    });
    setModalOpen(true);
  };

  const openEdit = (item: TourItem) => {
    setEditing(item);
    setForm({
      firma_id: String(item.firma_id),
      nom: item.nom || '',
      yonalish: item.yonalish || '',
      tur_turi: item.tur_turi || 'tur',
      kecha: String(item.kecha ?? 0),
      narx: String(item.narx ?? 0),
      valyuta: item.valyuta === 'UZS' ? 'UZS' : 'USD',
      tavsif: item.tavsif || '',
      rasm_url: item.rasm_url || '',
      faol: Boolean(item.faol),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim()) return;
    setSaving(true);
    try {
      const payload = {
        firma_id: isOwner ? Number(form.firma_id || user?.firma_id || 1) : undefined,
        nom: form.nom.trim(),
        yonalish: form.yonalish.trim(),
        tur_turi: form.tur_turi,
        kecha: Math.max(0, Number(form.kecha || 0)),
        narx: Math.max(0, Number(form.narx || 0)),
        valyuta: form.valyuta,
        tavsif: form.tavsif.trim(),
        rasm_url: form.rasm_url.trim(),
        faol: form.faol,
      };
      if (editing) {
        await apiFetch(`/api/tours/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast(t('common.updated'));
      } else {
        await apiFetch('/api/tours', { method: 'POST', body: JSON.stringify(payload) });
        showToast(t('common.created'));
      }
      setModalOpen(false);
      await loadTours();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: TourItem) => {
    try {
      await apiFetch(`/api/tours/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ faol: !item.faol }),
      });
      await loadTours();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleDelete = async (item: TourItem) => {
    if (!window.confirm(`${L.deleteConfirm}\n${item.nom}`)) return;
    try {
      await apiFetch(`/api/tours/${item.id}`, { method: 'DELETE' });
      showToast(t('common.deleted'));
      await loadTours();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleCreateDealFromTour = (item: TourItem) => {
    const q = encodeURIComponent(item.yonalish || item.nom);
    onNavigate(`/savdolar?q=${q}`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[var(--text)] inline-flex items-center gap-2">
            <Compass size={20} className="text-[var(--accent)]" />
            {L.title}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">{L.subtitle}</p>
        </div>
        <button type="button" onClick={openCreate} className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
          <Plus size={14} />
          {L.addTour}
        </button>
      </div>

      {/* Filters */}
      <div className="gt-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L.searchPlaceholder}
            className="gt-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        {isOwner && firms.length > 0 && (
          <select
            value={firmFilter}
            onChange={(e) => setFirmFilter(e.target.value)}
            aria-label={L.allFirms}
            className="gt-input px-3 py-2 text-xs"
          >
            <option value="">{L.allFirms}</option>
            {firms.map((f) => (
              <option key={f.id} value={String(f.id)}>
                {f.nom}
              </option>
            ))}
          </select>
        )}
        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-[var(--accent)]" />
          {L.showInactive}
        </label>
        {loading && <Loader2 size={14} className="animate-spin text-[var(--text-muted)]" />}
      </div>

      {/* Cards Grid */}
      {tours.length === 0 && !loading ? (
        <div className="gt-card p-10 text-center space-y-3">
          <Compass size={28} className="mx-auto text-[var(--text-muted)]" />
          <div className="text-sm text-[var(--text-muted)]">{L.empty}</div>
          <button type="button" onClick={openCreate} className="gt-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
            <Plus size={14} /> {L.addTour}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tours.map((item) => (
            <div
              key={item.id}
              className={`gt-card overflow-hidden flex flex-col ${item.faol ? '' : 'opacity-65'}`}
            >
              {item.rasm_url && (
                <div className="h-36 w-full overflow-hidden bg-[var(--surface-subtle)] border-b border-[var(--border)]">
                  <img
                    src={item.rasm_url}
                    alt={item.nom}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {L.types[item.tur_turi] || item.tur_turi}
                    </span>
                    <h3 className="text-sm font-bold text-[var(--text)] break-words">{item.nom}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono-num text-[var(--text)]">
                      {fmtMoney(Number(item.narx || 0), item.valyuta === 'UZS' ? 'UZS' : 'USD')}
                    </div>
                    <span className={`text-[10px] font-bold uppercase ${item.faol ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}>
                      {item.faol ? L.active : L.inactive}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                  {item.yonalish && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} /> {item.yonalish}
                    </span>
                  )}
                  {item.kecha > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Moon size={12} /> {item.kecha}
                    </span>
                  )}
                  {isOwner && item.firma_nom && (
                    <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                      <Building2 size={12} /> {item.firma_nom}
                    </span>
                  )}
                </div>

                {item.tavsif && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed">{item.tavsif}</p>
                )}

                <div className="mt-auto pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCreateDealFromTour(item)}
                    className="gt-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] cursor-pointer"
                  >
                    <Briefcase size={12} /> {L.addToDeal}
                  </button>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(item)}
                      aria-label={`${item.faol ? L.inactive : L.active}: ${item.nom}`}
                      className="p-1.5 rounded border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      {item.faol ? <ToggleRight size={14} className="text-emerald-400" /> : <ToggleLeft size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`${t('common.edit')}: ${item.nom}`}
                      className="p-1.5 rounded border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`${t('common.delete')}: ${item.nom}`}
                      className="p-1.5 rounded border border-[var(--border)] hover:border-[var(--danger)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? L.editTour : L.addTour}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {isOwner && !editing && firms.length > 0 && (
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.firm}</span>
              <select
                value={form.firma_id}
                onChange={(e) => setForm((f) => ({ ...f, firma_id: e.target.value }))}
                className="gt-input w-full px-3 py-2 text-xs"
              >
                {firms.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>{L.name} *</span>
            <input
              type="text"
              required
              value={form.nom}
              onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
              placeholder="Sharm El Sheikh 7 kecha"
              className="gt-input w-full px-3 py-2 text-xs"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.route}</span>
              <input
                type="text"
                value={form.yonalish}
                onChange={(e) => setForm((f) => ({ ...f, yonalish: e.target.value }))}
                placeholder="TAS — SSH"
                className="gt-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.type}</span>
              <select
                value={form.tur_turi}
                onChange={(e) => setForm((f) => ({ ...f, tur_turi: e.target.value as TourItem['tur_turi'] }))}
                className="gt-input w-full px-3 py-2 text-xs"
              >
                {Object.entries(L.types).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.nights}</span>
              <input
                type="number"
                min={0}
                value={form.kecha}
                onChange={(e) => setForm((f) => ({ ...f, kecha: e.target.value }))}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.price}</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.narx}
                onChange={(e) => setForm((f) => ({ ...f, narx: e.target.value }))}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.currency}</span>
              <select
                value={form.valyuta}
                onChange={(e) => setForm((f) => ({ ...f, valyuta: e.target.value === 'UZS' ? 'UZS' : 'USD' }))}
                className="gt-input w-full px-3 py-2 text-xs"
              >
                <option value="USD">USD</option>
                <option value="UZS">UZS</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>{L.description}</span>
            <textarea
              rows={3}
              value={form.tavsif}
              onChange={(e) => setForm((f) => ({ ...f, tavsif: e.target.value }))}
              className="gt-input w-full px-3 py-2 text-xs resize-y"
            />
          </label>
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>{L.imageUrl}</span>
            <input
              type="url"
              value={form.rasm_url}
              onChange={(e) => setForm((f) => ({ ...f, rasm_url: e.target.value }))}
              placeholder="https://..."
              className="gt-input w-full px-3 py-2 text-xs font-mono-num"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.faol}
              onChange={(e) => setForm((f) => ({ ...f, faol: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            {L.active}
          </label>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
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
    </div>
  );
}
