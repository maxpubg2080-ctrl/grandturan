import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { Modal } from '../components/UI';
import { fmtDateTime, fmtMoney, Locale } from '../shared/i18n-core';

interface ArchiveItem {
  id: number;
  firma_id: number;
  firma_nom?: string;
  masul_id: number | null;
  masul_nom?: string | null;
  tur: 'savdo' | 'mijoz' | 'zarar' | string;
  manba_id: number | null;
  sarlavha: string;
  tafsilot: string;
  summa: number;
  foyda: number;
  valyuta: string;
  oy: string;
  arxiv_vaqt: string;
}

interface EmployeeOpt {
  id: number;
  ism: string;
  firma_id: number | null;
  rol: string;
}

interface ArchiveResponse {
  items: ArchiveItem[];
  months: string[];
  employees?: EmployeeOpt[];
  summary: {
    count: number;
    totalSum: number;
    totalProfit: number;
    totalLoss: number;
    netProfit: number;
  };
}

interface FirmOpt {
  id: number;
  nom: string;
}

const MONTH_NAMES: Record<Locale, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

const LABELS: Record<Locale, Record<string, string>> = {
  uz: {
    subtitle: 'Yopilgan bitimlar, mijozlar, rasxod/zararlar tarixi va eski CRM dan baza ko‘chirish',
    searchPlaceholder: 'Arxivdan qidirish: nom, tafsilot, firma, oy...',
    allTypes: 'Barchasi',
    deals: 'Bitimlar',
    clients: 'Mijozlar',
    losses: 'Zarar / Rasxod',
    totalRecords: 'Arxiv yozuvlari',
    totalVolume: 'Umumiy hajm',
    totalProfit: 'Foyda',
    totalLoss: 'Zarar / Rasxod',
    netResult: 'Sof natija',
    colMonth: 'Oy',
    colFirm: 'Firma',
    colType: 'Tur',
    colTitle: 'Sarlavha / Tafsilot',
    colAmount: 'Summa',
    colProfit: 'Foyda / Zarar',
    colDate: 'Sana',
    colActions: 'Amallar',
    restore: 'Tiklash',
    restored: 'Yozuv faol bazaga tiklandi',
    deleted: 'Arxivdan o‘chirildi',
    empty: 'Tanlangan filtr bo‘yicha arxiv yozuvlari topilmadi',
    templateBtn: 'Shablon (.xlsx)',
    exportBtn: 'Excel',
    importBtn: 'Eski CRM dan ko‘chirish',
    importTitle: 'Eski CRM dan arxivga ko‘chirish',
    importHint: 'Excel (.xlsx), JSON yoki CSV fayl yuklang — yoki jadval qatorlarini quyidagi maydonga joylang.',
    firmLabel: 'Qaysi firmaga yuklansin',
    allFirms: 'Barcha firmalar',
    defaultTypeLabel: 'Tur (ustun bo‘lmasa)',
    fileLabel: 'Fayl tanlash (.xlsx, .json, .csv)',
    pasteLabel: 'Yoki matn / jadval qatorlari (Sarlavha | Summa | Foyda | Oy | Tafsilot)',
    pastePlaceholder: 'Saudia visa 10ta | 1150 | 70 | 2026-10 | Eski CRM\nOfis ijara | 450 | -450 | 2026-10 | Rasxod',
    alsoActive: 'Bitim va mijozlarni faol bazaga ham qo‘shish',
    importRun: 'Yuklashni boshlash',
    importing: 'Yuklanmoqda...',
    importDone: 'Yuklandi',
    importFailed: 'Yuklashda xatolik yuz berdi',
    addBtn: 'Yangi yozuv',
    createTitle: 'Arxivga yangi yozuv qo‘shish',
    editTitle: 'Arxiv yozuvini tahrirlash',
    saved: 'Arxiv yozuvi saqlandi',
    colEmployee: 'Xodim',
    titleLabel: 'Sarlavha / Xizmat / Sabab *',
    descLabel: 'Tafsilot / Izoh',
    amountLabel: 'Summa (brutto / rasxod)',
    profitLabel: 'Foyda (zarar uchun manfiy yoki summa)',
    monthLabel: 'Oy (YYYY-MM)',
    currencyLabel: 'Valyuta',
    employeeLabel: 'Xodim (mas‘ul)',
    errNoFirm: 'Avval qaysi firmaga yuklanishini tanlang',
    errNoRows: 'Fayl yoki matndan birorta ham yozuv topilmadi. Formatni tekshiring.',
    errParse: 'Fayl yoki matnni o‘qib bo‘lmadi. .xlsx, .csv, .json yoki | bilan ajratilgan matn ishlating.',
    errValidation: 'Sarlavhani kiriting.',
  },
  ru: {
    subtitle: 'История сделок, клиентов, расходов/убытков и перенос базы из старой CRM',
    searchPlaceholder: 'Поиск: название, детали, компания, месяц...',
    allTypes: 'Все',
    deals: 'Сделки',
    clients: 'Клиенты',
    losses: 'Расход / Убыток',
    totalRecords: 'Записей в архиве',
    totalVolume: 'Общий объём',
    totalProfit: 'Прибыль',
    totalLoss: 'Расход / Убыток',
    netResult: 'Чистый итог',
    colMonth: 'Месяц',
    colFirm: 'Компания',
    colType: 'Тип',
    colTitle: 'Название / Детали',
    colAmount: 'Сумма',
    colProfit: 'Прибыль / Убыток',
    colDate: 'Дата',
    colActions: 'Действия',
    restore: 'Восстановить',
    restored: 'Запись восстановлена в рабочую базу',
    deleted: 'Удалено из архива',
    empty: 'По выбранному фильтру записи не найдены',
    templateBtn: 'Шаблон (.xlsx)',
    exportBtn: 'Excel',
    importBtn: 'Перенос из старой CRM',
    importTitle: 'Импорт архива из старой CRM',
    importHint: 'Загрузите файл Excel (.xlsx), JSON или CSV — либо вставьте строки таблицы ниже.',
    firmLabel: 'Целевая компания',
    allFirms: 'Все компании',
    defaultTypeLabel: 'Тип (если нет колонки)',
    fileLabel: 'Выберите файл (.xlsx, .json, .csv)',
    pasteLabel: 'Или вставьте строки (Название | Сумма | Прибыль | Месяц | Детали)',
    pastePlaceholder: 'Saudia visa 10ta | 1150 | 70 | 2026-10 | Старая CRM\nАренда офиса | 450 | -450 | 2026-10 | Расход',
    alsoActive: 'Также добавить сделки и клиентов в активную базу',
    importRun: 'Начать импорт',
    importing: 'Импорт...',
    importDone: 'Импортировано',
    importFailed: 'Ошибка при импорте',
    addBtn: 'Новая запись',
    createTitle: 'Добавить запись в архив',
    editTitle: 'Редактировать запись архива',
    saved: 'Запись архива сохранена',
    colEmployee: 'Сотрудник',
    titleLabel: 'Название / Услуга / Причина *',
    descLabel: 'Детали / Примечание',
    amountLabel: 'Сумма (брутто / расход)',
    profitLabel: 'Прибыль (для убытка — расход)',
    monthLabel: 'Месяц (ГГГГ-ММ)',
    currencyLabel: 'Валюта',
    employeeLabel: 'Сотрудник',
    errNoFirm: 'Сначала выберите целевую компанию',
    errNoRows: 'В файле или тексте не найдено строк. Проверьте формат.',
    errParse: 'Не удалось прочитать файл или текст.',
    errValidation: 'Введите название.',
  },
  en: {
    subtitle: 'History of deals, clients, expenses/losses, and legacy CRM migration',
    searchPlaceholder: 'Search archive: title, details, company, month...',
    allTypes: 'All',
    deals: 'Deals',
    clients: 'Clients',
    losses: 'Loss / Expense',
    totalRecords: 'Archived records',
    totalVolume: 'Total volume',
    totalProfit: 'Profit',
    totalLoss: 'Loss / Expense',
    netResult: 'Net result',
    colMonth: 'Month',
    colFirm: 'Company',
    colType: 'Type',
    colTitle: 'Title / Details',
    colAmount: 'Amount',
    colProfit: 'Profit / Loss',
    colDate: 'Date',
    colActions: 'Actions',
    restore: 'Restore',
    restored: 'Record restored to active database',
    deleted: 'Removed from archive',
    empty: 'No archived records found for this filter',
    templateBtn: 'Template (.xlsx)',
    exportBtn: 'Excel',
    importBtn: 'Migrate old CRM',
    importTitle: 'Migrate data from old CRM',
    importHint: 'Upload an Excel (.xlsx), JSON, or CSV file — or paste table rows below.',
    firmLabel: 'Target company',
    allFirms: 'All companies',
    defaultTypeLabel: 'Default type',
    fileLabel: 'Choose file (.xlsx, .json, .csv)',
    pasteLabel: 'Or paste rows (Title | Amount | Profit | Month | Details)',
    pastePlaceholder: 'Saudia visa 10x | 1150 | 70 | 2026-10 | Old CRM\nOffice rent | 450 | -450 | 2026-10 | Expense',
    alsoActive: 'Also create deals and clients in active database',
    importRun: 'Start import',
    importing: 'Importing...',
    importDone: 'Imported',
    importFailed: 'Import failed',
    addBtn: 'Add record',
    createTitle: 'Add archive record',
    editTitle: 'Edit archive record',
    saved: 'Archive record saved',
    colEmployee: 'Employee',
    titleLabel: 'Title / Service / Reason *',
    descLabel: 'Details / Note',
    amountLabel: 'Amount (gross / expense)',
    profitLabel: 'Profit (or loss amount)',
    monthLabel: 'Month (YYYY-MM)',
    currencyLabel: 'Currency',
    employeeLabel: 'Employee',
    errNoFirm: 'Select a target company first',
    errNoRows: 'No valid rows found in file or text. Check format.',
    errParse: 'Could not parse file or text.',
    errValidation: 'Title is required.',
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
  const isOwner = user?.rol === 'ega';
  const canManage = user?.rol === 'ega' || user?.rol === 'boshliq';

  const [data, setData] = useState<ArchiveResponse>({
    items: [],
    months: [],
    summary: { count: 0, totalSum: 0, totalProfit: 0, totalLoss: 0, netProfit: 0 },
  });
  const [firms, setFirms] = useState<FirmOpt[]>([]);
  const [firmFilter, setFirmFilter] = useState('all');
  const [month, setMonth] = useState('all');
  const [type, setType] = useState<'all' | 'savdo' | 'mijoz' | 'zarar'>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [importOpen, setImportOpen] = useState(false);
  const [importFirmId, setImportFirmId] = useState('');
  const [importDefaultType, setImportDefaultType] = useState<'savdo' | 'mijoz' | 'zarar'>('savdo');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [alsoCreateActive, setAlsoCreateActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ArchiveItem | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    tur: 'savdo' as 'savdo' | 'mijoz' | 'zarar',
    oy: currentMonth,
    sarlavha: '',
    tafsilot: '',
    summa: '',
    foyda: '',
    valyuta: 'USD' as 'USD' | 'UZS',
    firma_id: '',
    masul_id: '',
  });

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (month !== 'all') params.set('month', month);
    if (type !== 'all') params.set('type', type);
    if (isOwner && firmFilter !== 'all') params.set('firma_id', firmFilter);
    if (query.trim()) params.set('q', query.trim());

    Promise.all([
      apiFetch<ArchiveResponse>(`/api/archive?${params.toString()}`),
      isOwner ? apiFetch<FirmOpt[]>('/api/firms').catch(() => []) : Promise.resolve([]),
    ])
      .then(([arch, fl]) => {
        setData(arch);
        if (isOwner) {
          setFirms(fl);
          if (!importFirmId && fl.length > 0) setImportFirmId(String(fl[0].id));
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [apiFetch, isOwner, firmFilter, month, type, query, importFirmId]);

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

  const openCreateModal = () => {
    setEditingItem(null);
    setFormError(null);
    setFormState({
      tur: 'savdo',
      oy: month !== 'all' ? month : currentMonth,
      sarlavha: '',
      tafsilot: '',
      summa: '',
      foyda: '',
      valyuta: 'USD',
      firma_id: importFirmId || (firms[0] ? String(firms[0].id) : ''),
      masul_id: user ? String(user.id) : '',
    });
    setFormOpen(true);
  };

  const openEditModal = (item: ArchiveItem) => {
    setEditingItem(item);
    setFormError(null);
    setFormState({
      tur: (['savdo', 'mijoz', 'zarar'].includes(item.tur) ? item.tur : 'savdo') as 'savdo' | 'mijoz' | 'zarar',
      oy: item.oy || currentMonth,
      sarlavha: item.sarlavha || '',
      tafsilot: item.tafsilot || '',
      summa: item.summa ? String(item.summa) : '',
      foyda: item.foyda !== 0 ? String(item.tur === 'zarar' ? Math.abs(item.foyda) : item.foyda) : '',
      valyuta: item.valyuta === 'UZS' ? 'UZS' : 'USD',
      firma_id: String(item.firma_id || ''),
      masul_id: item.masul_id ? String(item.masul_id) : '',
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.sarlavha.trim()) {
      setFormError(L.errValidation);
      return;
    }
    setSavingForm(true);
    setFormError(null);
    try {
      const payload = {
        tur: formState.tur,
        oy: formState.oy,
        sarlavha: formState.sarlavha.trim(),
        tafsilot: formState.tafsilot.trim(),
        summa: formState.summa ? Number(formState.summa) : 0,
        foyda:
          formState.foyda !== ''
            ? Number(formState.foyda)
            : formState.tur === 'zarar'
            ? -Math.abs(Number(formState.summa || 0))
            : 0,
        valyuta: formState.valyuta,
        firma_id: isOwner && formState.firma_id ? Number(formState.firma_id) : undefined,
        masul_id: formState.masul_id ? Number(formState.masul_id) : undefined,
      };
      if (editingItem) {
        await apiFetch(`/api/archive/${editingItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/archive', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      showToast(L.saved);
      setFormOpen(false);
      load();
    } catch (err) {
      const msg = (err as Error).message;
      const nice = msg === 'NO_FIRM' ? L.errNoFirm : msg === 'VALIDATION' ? L.errValidation : t('errors.server');
      setFormError(nice);
      showToast(nice);
    } finally {
      setSavingForm(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile && !pasteText.trim()) return;
    setImporting(true);
    setImportResult(null);
    try {
      let res: Response;
      if (importFile) {
        const fd = new FormData();
        fd.append('file', importFile);
        if (isOwner && importFirmId) fd.append('firma_id', importFirmId);
        fd.append('defaultType', importDefaultType);
        fd.append('alsoCreateActive', String(alsoCreateActive));
        res = await fetch('/api/archive/import', {
          method: 'POST',
          credentials: 'include',
          body: fd,
        });
      } else {
        res = await fetch('/api/archive/import', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            firma_id: isOwner && importFirmId ? Number(importFirmId) : undefined,
            defaultType: importDefaultType,
            pastedText: pasteText,
            alsoCreateActive,
          }),
        });
      }
      const json = (await res.json()) as { ok?: boolean; imported?: number; skipped?: number; activeCreated?: number; error?: string; detail?: string };
      if (!res.ok || !json.ok) {
        const nice =
          json.error === 'NO_FIRM'
            ? L.errNoFirm
            : json.error === 'NO_ROWS'
            ? L.errNoRows
            : json.error === 'PARSE_FAILED'
            ? `${L.errParse}${json.detail ? ` (${json.detail})` : ''}`
            : L.importFailed;
        showToast(nice);
        setImportResult(nice);
        return;
      }
      const msg = `${L.importDone}: ${json.imported || 0}${json.activeCreated ? ` (+${json.activeCreated} active)` : ''}${json.skipped ? ` · skipped ${json.skipped}` : ''}`;
      setImportResult(msg);
      showToast(msg);
      setImportFile(null);
      setPasteText('');
      load();
    } catch {
      showToast(L.importFailed);
      setImportResult(L.importFailed);
    } finally {
      setImporting(false);
    }
  };

  const exportUrl =
    isOwner && firmFilter !== 'all'
      ? `/api/archive/export.xlsx?firma_id=${firmFilter}&til=${locale}`
      : `/api/archive/export.xlsx?til=${locale}`;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text)] flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] flex items-center justify-center">
              <Archive size={17} />
            </span>
            {t('nav.archive')}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">{L.subtitle}</p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/archive/template.xlsx?til=${locale}`}
              className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
            >
              <Download size={13} /> {L.templateBtn}
            </a>
            <a
              href={exportUrl}
              className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
            >
              <FileSpreadsheet size={13} /> {L.exportBtn}
            </a>
            <button
              type="button"
              disabled={readOnly}
              onClick={() => {
                setImportResult(null);
                setImportOpen(true);
              }}
              className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Upload size={13} /> {L.importBtn}
            </button>
            <button
              type="button"
              disabled={readOnly}
              onClick={openCreateModal}
              className="gt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Plus size={14} /> {L.addBtn}
            </button>
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

        <div className="gt-card p-5 flex items-center gap-4">
          <span className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
            <TrendingDown size={18} />
          </span>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">{L.totalLoss}</div>
            <div className="font-mono-num text-2xl font-bold text-[var(--danger)] mt-0.5">
              {data.summary.totalLoss > 0 ? `-${fmtMoney(data.summary.totalLoss, 'USD')}` : '$0'}
            </div>
            <div className="text-[11px] font-mono-num text-[var(--text-muted)] mt-0.5">
              {L.netResult}:{' '}
              <strong className={data.summary.netProfit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'}>
                {fmtMoney(data.summary.netProfit, 'USD')}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="gt-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'savdo', 'mijoz', 'zarar'] as const).map((kind) => (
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
              {kind === 'all' ? L.allTypes : kind === 'savdo' ? L.deals : kind === 'mijoz' ? L.clients : L.losses}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:justify-end">
          {isOwner && firms.length > 0 && (
            <div className="relative inline-flex items-center">
              <Building2 size={13} className="absolute left-3 text-[var(--text-muted)] pointer-events-none" />
              <select
                value={firmFilter}
                onChange={(e) => setFirmFilter(e.target.value)}
                aria-label={L.colFirm}
                className="gt-input pl-8 pr-4 py-2 text-xs font-medium min-w-[155px] cursor-pointer"
              >
                <option value="all">{L.allFirms}</option>
                {firms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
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
                {isOwner && <th>{L.colFirm}</th>}
                <th>{L.colEmployee}</th>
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
                  <td colSpan={isOwner ? 9 : 8} className="text-center py-10 text-xs text-[var(--text-muted)]">
                    {t('app.loading')}
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 9 : 8} className="text-center py-12 text-xs text-[var(--text-muted)]">
                    {L.empty}
                  </td>
                </tr>
              ) : (
                data.items.map((item) => {
                  const isLoss = item.tur === 'zarar' || item.foyda < 0;
                  return (
                    <tr key={item.id}>
                      <td className="font-mono-num text-xs font-semibold text-[var(--text)] whitespace-nowrap">
                        {formatMonthLabel(item.oy, locale)}
                      </td>
                      {isOwner && (
                        <td className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap max-w-[140px] truncate">
                          {item.firma_nom || `Firma #${item.firma_id}`}
                        </td>
                      )}
                      <td className="text-xs text-[var(--text-secondary)] whitespace-nowrap max-w-[130px] truncate">
                        {item.masul_nom || '—'}
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                            item.tur === 'savdo'
                              ? 'text-[var(--accent)]'
                              : item.tur === 'zarar'
                              ? 'text-[var(--danger)]'
                              : 'text-amber-400'
                          }`}
                        >
                          {item.tur === 'savdo' ? (
                            <Briefcase size={13} />
                          ) : item.tur === 'zarar' ? (
                            <TrendingDown size={13} />
                          ) : (
                            <Users size={13} />
                          )}
                          {item.tur === 'savdo' ? L.deals : item.tur === 'zarar' ? L.losses : L.clients}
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
                      <td
                        className={`text-right font-mono-num text-xs font-semibold whitespace-nowrap ${
                          isLoss ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                        }`}
                      >
                        {item.foyda !== 0 ? fmtMoney(item.foyda, item.valyuta || 'USD') : item.tur === 'zarar' && item.summa > 0 ? `-${fmtMoney(item.summa, item.valyuta || 'USD')}` : '—'}
                      </td>
                      <td className="font-mono-num text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                        {fmtDateTime(item.arxiv_vaqt)}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() => openEditModal(item)}
                              aria-label={t('common.edit')}
                              title={t('common.edit')}
                              className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                          {item.tur !== 'zarar' && (
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() => handleRestore(item.id)}
                              className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-40"
                            >
                              <RotateCcw size={12} /> {L.restore}
                            </button>
                          )}
                          {canManage && (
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legacy CRM Migration Modal */}
      <Modal open={importOpen} title={L.importTitle} onClose={() => setImportOpen(false)}>
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">{L.importHint}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isOwner && firms.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.firmLabel}</label>
                <select
                  className="gt-input w-full px-3 py-2 text-xs"
                  value={importFirmId}
                  onChange={(e) => setImportFirmId(e.target.value)}
                >
                  {firms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nom}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.defaultTypeLabel}</label>
              <select
                className="gt-input w-full px-3 py-2 text-xs"
                value={importDefaultType}
                onChange={(e) => setImportDefaultType(e.target.value as 'savdo' | 'mijoz' | 'zarar')}
              >
                <option value="savdo">{L.deals}</option>
                <option value="mijoz">{L.clients}</option>
                <option value="zarar">{L.losses}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.fileLabel}</label>
            <input
              type="file"
              accept=".xlsx,.xls,.json,.csv,.tsv,.txt"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="gt-input w-full px-3 py-2 text-xs file:mr-3 file:rounded file:border-0 file:bg-[var(--accent-weak)] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.pasteLabel}</label>
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={L.pastePlaceholder}
              className="gt-input w-full px-3 py-2 text-xs font-mono-num"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={alsoCreateActive}
              onChange={(e) => setAlsoCreateActive(e.target.checked)}
              className="rounded border-[var(--border)]"
            />
            <span>{L.alsoActive}</span>
          </label>

          {importResult && (
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text)]">
              {importResult}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button type="button" onClick={() => setImportOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
              {t('common.close')}
            </button>
            <button
              type="submit"
              disabled={importing || (!importFile && !pasteText.trim())}
              className="gt-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-40"
            >
              {importing ? L.importing : L.importRun}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Archive Record Modal */}
      <Modal
        open={formOpen}
        title={editingItem ? L.editTitle : L.createTitle}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.colType}</label>
              <select
                className="gt-input w-full px-3 py-2 text-xs"
                value={formState.tur}
                onChange={(e) => setFormState((s) => ({ ...s, tur: e.target.value as 'savdo' | 'mijoz' | 'zarar' }))}
              >
                <option value="savdo">{L.deals}</option>
                <option value="mijoz">{L.clients}</option>
                <option value="zarar">{L.losses}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.monthLabel}</label>
              <input
                type="month"
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                value={formState.oy}
                onChange={(e) => setFormState((s) => ({ ...s, oy: e.target.value }))}
              />
            </div>
          </div>

          {isOwner && !editingItem && firms.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.firmLabel}</label>
              <select
                className="gt-input w-full px-3 py-2 text-xs"
                value={formState.firma_id}
                onChange={(e) => setFormState((s) => ({ ...s, firma_id: e.target.value }))}
              >
                {firms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(data.employees?.length || 0) > 0 && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.employeeLabel}</label>
              <select
                className="gt-input w-full px-3 py-2 text-xs"
                value={formState.masul_id}
                onChange={(e) => setFormState((s) => ({ ...s, masul_id: e.target.value }))}
              >
                <option value="">—</option>
                {(data.employees || []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.ism} ({emp.rol})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.titleLabel}</label>
            <input
              type="text"
              required
              className="gt-input w-full px-3 py-2 text-xs"
              value={formState.sarlavha}
              onChange={(e) => setFormState((s) => ({ ...s, sarlavha: e.target.value }))}
              placeholder={formState.tur === 'zarar' ? 'Masalan: Ofis ijara / Qaytarilgan bilet' : 'Masalan: 1ta saudia visa · Ali Valiyev'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.amountLabel}</label>
              <input
                type="number"
                step="0.01"
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                value={formState.summa}
                onChange={(e) => setFormState((s) => ({ ...s, summa: e.target.value }))}
                placeholder="0"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.profitLabel}</label>
              <input
                type="number"
                step="0.01"
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                value={formState.foyda}
                onChange={(e) => setFormState((s) => ({ ...s, foyda: e.target.value }))}
                placeholder={formState.tur === 'zarar' ? '-450' : '0'}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.currencyLabel}</label>
              <select
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
                value={formState.valyuta}
                onChange={(e) => setFormState((s) => ({ ...s, valyuta: e.target.value as 'USD' | 'UZS' }))}
              >
                <option value="USD">USD ($)</option>
                <option value="UZS">UZS (so‘m)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">{L.descLabel}</label>
            <textarea
              rows={3}
              className="gt-input w-full px-3 py-2 text-xs"
              value={formState.tafsilot}
              onChange={(e) => setFormState((s) => ({ ...s, tafsilot: e.target.value }))}
              placeholder="Eski CRM / telefon / izoh..."
            />
          </div>

          {formError && (
            <div className="rounded-[var(--radius-sm)] border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button type="button" onClick={() => setFormOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={savingForm || !formState.sarlavha.trim()}
              className="gt-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-40"
            >
              {savingForm ? t('app.loading') : t('common.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
