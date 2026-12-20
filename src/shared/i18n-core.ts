export type Locale = 'uz' | 'ru' | 'en';
export type Dict = Record<string, string>;

export const SUPPORTED_LOCALES: Locale[] = ['uz', 'ru', 'en'];

const MONTHS: Record<Locale, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

export function normalizeLocale(raw?: string | null): Locale {
  if (!raw) return 'uz';
  const low = raw.toLowerCase().slice(0, 2);
  if (low === 'ru' || low === 'en' || low === 'uz') return low;
  return 'uz';
}

export function resolveLocale(candidates: Array<string | null | undefined>): Locale {
  for (const c of candidates) {
    if (!c) continue;
    const low = c.toLowerCase();
    if (low.startsWith('uz')) return 'uz';
    if (low.startsWith('ru')) return 'ru';
    if (low.startsWith('en')) return 'en';
  }
  return 'uz';
}

export function translateFromDicts(
  dicts: Record<Locale, Dict>,
  locale: Locale,
  key: string,
  vars?: Record<string, string | number | null | undefined>
): string {
  const active = dicts[locale] || dicts.uz || {};
  const fallback = dicts.uz || {};
  let template = active[key];
  if (template === undefined || template === '') {
    template = fallback[key];
  }
  if (template === undefined || template === '') {
    return key;
  }
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const val = vars[name];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function fmtNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${abs}`;
}

export function fmtMoney(value: number | string | null | undefined, currency: string = 'USD'): string {
  const formatted = fmtNumber(value);
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'UZS' || cur === "SO'M" || cur === 'SOM') {
    return `${formatted} so'm`;
  }
  if (formatted.startsWith('-')) {
    return `-$${formatted.slice(1)}`;
  }
  return `$${formatted}`;
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(iso);
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function fmtDateLong(iso?: string | null, locale: Locale = 'uz'): string {
  if (!iso) return '—';
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(iso);
  const day = parseInt(match[3], 10);
  const monthIdx = Math.max(0, Math.min(11, parseInt(match[2], 10) - 1));
  const year = match[1];
  const monthName = MONTHS[locale]?.[monthIdx] || MONTHS.uz[monthIdx];
  return `${day} ${monthName} ${year}`;
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const str = String(iso).replace('T', ' ');
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/);
  if (!match) return fmtDate(iso);
  return `${match[3]}.${match[2]}.${match[1]} ${match[4]}`;
}

export function monthName(monthNumber: number, locale: Locale = 'uz'): string {
  const idx = Math.max(0, Math.min(11, monthNumber - 1));
  return MONTHS[locale]?.[idx] || MONTHS.uz[idx];
}
