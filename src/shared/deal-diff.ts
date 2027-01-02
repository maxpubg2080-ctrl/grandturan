export interface DealDiffField {
  key: string;
  labelUz: string;
  labelRu: string;
  labelEn: string;
  before: string;
  after: string;
}

export interface DealSnapshot {
  summa?: number | string;
  xarajat?: number | string;
  yonalish?: string;
  odam?: number | string;
  bosqich?: string;
  muddat?: string;
  mijoz_ism?: string;
  mijoz_tel?: string;
  mijoz_tg?: string;
  valyuta?: string;
}

export interface ExpenseSnapshot {
  summa?: number | string;
  valyuta?: string;
  izoh?: string;
  sana?: string;
}

export function safeParseSnapshot<T>(raw: unknown): T | null {
  if (!raw) return null;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

export function computeDealDiff(before: DealSnapshot | null | undefined, after: DealSnapshot): DealDiffField[] {
  if (!before) return [];
  const fields: Array<{ key: keyof DealSnapshot; uz: string; ru: string; en: string; isNum?: boolean }> = [
    { key: 'summa', uz: 'Brutto', ru: 'Брутто', en: 'Brutto', isNum: true },
    { key: 'xarajat', uz: 'Netto', ru: 'Нетто', en: 'Netto', isNum: true },
    { key: 'yonalish', uz: 'Yo‘nalish', ru: 'Направление', en: 'Route' },
    { key: 'odam', uz: 'Odam', ru: 'Чел.', en: 'Pax', isNum: true },
    { key: 'bosqich', uz: 'Bosqich', ru: 'Этап', en: 'Stage' },
    { key: 'muddat', uz: 'Sana', ru: 'Дата', en: 'Date' },
    { key: 'mijoz_ism', uz: 'Mijoz', ru: 'Клиент', en: 'Client' },
    { key: 'mijoz_tel', uz: 'Telefon', ru: 'Телефон', en: 'Phone' },
    { key: 'mijoz_tg', uz: 'Telegram', ru: 'Telegram', en: 'Telegram' },
  ];
  const diffs: DealDiffField[] = [];
  for (const f of fields) {
    if (before[f.key] === undefined) continue;
    const bVal = f.isNum ? String(Number(before[f.key] ?? 0)) : String(before[f.key] ?? '').trim();
    const aVal = f.isNum ? String(Number(after[f.key] ?? 0)) : String(after[f.key] ?? '').trim();
    if (bVal !== aVal) {
      diffs.push({
        key: f.key,
        labelUz: f.uz,
        labelRu: f.ru,
        labelEn: f.en,
        before: bVal || '—',
        after: aVal || '—',
      });
    }
  }
  return diffs;
}

export function computeExpenseDiff(before: ExpenseSnapshot | null | undefined, after: ExpenseSnapshot): DealDiffField[] {
  if (!before) return [];
  const fields: Array<{ key: keyof ExpenseSnapshot; uz: string; ru: string; en: string; isNum?: boolean }> = [
    { key: 'summa', uz: 'Summa', ru: 'Сумма', en: 'Amount', isNum: true },
    { key: 'valyuta', uz: 'Valyuta', ru: 'Валюта', en: 'Currency' },
    { key: 'izoh', uz: 'Izoh', ru: 'Описание', en: 'Note' },
    { key: 'sana', uz: 'Sana', ru: 'Дата', en: 'Date' },
  ];
  const diffs: DealDiffField[] = [];
  for (const f of fields) {
    if (before[f.key] === undefined) continue;
    const bVal = f.isNum ? String(Number(before[f.key] ?? 0)) : String(before[f.key] ?? '').trim();
    const aVal = f.isNum ? String(Number(after[f.key] ?? 0)) : String(after[f.key] ?? '').trim();
    if (bVal !== aVal) {
      diffs.push({
        key: f.key,
        labelUz: f.uz,
        labelRu: f.ru,
        labelEn: f.en,
        before: bVal || '—',
        after: aVal || '—',
      });
    }
  }
  return diffs;
}

export function pickDiffLabel(field: DealDiffField, locale: string): string {
  if (locale === 'ru') return field.labelRu;
  if (locale === 'en') return field.labelEn;
  return field.labelUz;
}
