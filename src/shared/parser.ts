import { fmtMoney, Locale } from './i18n-core';

export type DealType = 'avia' | 'tur' | 'viza' | 'transfer' | 'mehmonxona';
export type Currency = 'USD' | 'UZS';

export interface ParsedDealNote {
  yonalish: string;
  tur: DealType;
  sana: string; // YYYY-MM-DD
  odam: number;
  netto: number;
  brutto: number;
  foyda: number;
  valyuta: Currency;
  mijoz_tg: string;
  mijoz_tel: string;
}

const DATE_RE = /\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b|\b(\d{4})-(\d{2})-(\d{2})\b/;
const HANDLE_RE = /@([A-Za-z0-9_]{3,})/;
const PHONE_RE = /(?:\+?\d[\d\s\-()]{7,}\d)/;

function detectDealType(text: string): DealType {
  const low = text.toLowerCase();
  if (/(viza|visa|виза)/.test(low)) return 'viza';
  if (/(transfer|трансфер)/.test(low)) return 'transfer';
  if (/(mehmonxona|otel|hotel|отель|гостиниц)/.test(low)) return 'mehmonxona';
  if (/(tur|tour|sharm|paket|тур|шарм|пакет|dubai|antalya|antaliya|istanbul|istambul|misr|maldiv)/.test(low)) return 'tur';
  if (/(avia|avio|bilet|авиа|билет|tas|ssh|dxb|ist|ay|hy|tk)/.test(low)) return 'avia';
  return 'avia';
}

function parseDateToken(line: string, refDate: Date): string | null {
  const m = line.match(DATE_RE);
  if (!m) return null;

  let year: number;
  let month: number;
  let day: number;

  if (m[4] && m[5] && m[6]) {
    year = parseInt(m[4], 10);
    month = parseInt(m[5], 10);
    day = parseInt(m[6], 10);
  } else {
    day = parseInt(m[1], 10);
    month = parseInt(m[2], 10);
    if (m[3]) {
      const y = parseInt(m[3], 10);
      year = y < 100 ? 2000 + y : y;
    } else {
      year = refDate.getFullYear();
      const candidate = new Date(year, month - 1, day);
      const todayMidnight = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
      if (candidate < todayMidnight) {
        year += 1;
      }
    }
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) return null;

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

function extractPhone(line: string): string {
  const m = line.match(PHONE_RE);
  if (!m) return '';
  const digits = m[0].replace(/\D/g, '');
  if (digits.length >= 9 && digits.length <= 15) {
    return digits.startsWith('998') ? `+${digits}` : m[0].trim();
  }
  return '';
}

function parsePureNumber(line: string): { value: number; hasDollar: boolean; hasSom: boolean } | null {
  const raw = line.trim();
  if (!raw) return null;
  // Must not look like a date (e.g. 19.12) or phone (+998...)
  if (raw.includes('+') || /\d{1,2}[./]\d{1,2}/.test(raw) && !raw.includes(' ') && !raw.includes('$')) {
    return null;
  }
  const hasDollar = /\$|\busd\b/i.test(raw);
  const hasSom = /so'?m|сум|uzs/i.test(raw);
  const cleaned = raw
    .replace(/\$|\busd\b|so'?m|сум|uzs/gi, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '');

  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return { value, hasDollar, hasSom };
}

/**
 * Deterministic 6-line Telegram accounting note parser (ZERO AI).
 * Example:
 * Route
 * DD.MM
 * Pax count
 * Net price
 * Gross price
 * @username / +998...
 */
export function parseAccountingNote(text: string, refDate: Date = new Date()): ParsedDealNote | null {
  if (!text || typeof text !== 'string') return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 5) return null;

  let sana: string | null = null;
  let mijoz_tg = '';
  let mijoz_tel = '';
  let valyuta: Currency = 'UZS';
  let sawDollar = false;
  let sawSom = false;

  const numericValues: number[] = [];
  const textCandidates: string[] = [];

  for (const line of lines) {
    let remaining = line;

    // 1. Handle @username
    const hm = remaining.match(HANDLE_RE);
    if (hm && !mijoz_tg) {
      mijoz_tg = `@${hm[1]}`;
      remaining = remaining.replace(hm[0], '').trim();
      if (!remaining) continue;
    }

    // 2. Phone number (9-15 digits)
    const phone = extractPhone(remaining);
    if (phone && !mijoz_tel) {
      mijoz_tel = phone;
      remaining = remaining.replace(PHONE_RE, '').trim();
      if (!remaining) continue;
    }

    // 3. Date
    if (!sana && /^\s*(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{4}-\d{2}-\d{2})\s*$/.test(remaining)) {
      const parsed = parseDateToken(remaining, refDate);
      if (parsed) {
        sana = parsed;
        continue;
      }
    }

    // 4. Numeric line (pax, netto, brutto)
    const numParsed = parsePureNumber(remaining);
    if (numParsed !== null) {
      if (numParsed.hasDollar) sawDollar = true;
      if (numParsed.hasSom) sawSom = true;
      numericValues.push(numParsed.value);
      continue;
    }

    // 5. Fallback inline date inside a route line
    if (!sana) {
      const inlineDate = parseDateToken(remaining, refDate);
      if (inlineDate) {
        sana = inlineDate;
        const stripped = remaining.replace(DATE_RE, '').trim();
        if (stripped) textCandidates.push(stripped);
        continue;
      }
    }

    textCandidates.push(remaining);
  }

  if (numericValues.length < 2) return null;

  let odam = 1;
  let netto = 0;
  let brutto = 0;

  if (numericValues.length >= 3 && Number.isInteger(numericValues[0]) && numericValues[0] > 0 && numericValues[0] < 60) {
    odam = numericValues[0];
    netto = numericValues[1];
    brutto = numericValues[2];
  } else {
    netto = numericValues[0];
    brutto = numericValues[1];
  }

  if (brutto < netto) {
    const tmp = brutto;
    brutto = netto;
    netto = tmp;
  }

  if (netto <= 0 && brutto <= 0) return null;

  // Currency rule (§8.2): explicit $ -> USD, explicit so'm -> UZS; heuristic for bare tourism notes (e.g. 1800/1890 < 100000) -> USD
  if (sawDollar) {
    valyuta = 'USD';
  } else if (sawSom) {
    valyuta = 'UZS';
  } else {
    valyuta = brutto < 100000 ? 'USD' : 'UZS';
  }

  const yonalish =
    textCandidates.sort((a, b) => b.length - a.length)[0] ||
    lines.find((l) => /[A-Za-zА-Яа-яЎўҚқҒғҲҳ]/.test(l) && !l.startsWith('@')) ||
    'Route';

  if (!sana) {
    const pad = (n: number) => String(n).padStart(2, '0');
    sana = `${refDate.getFullYear()}-${pad(refDate.getMonth() + 1)}-${pad(refDate.getDate())}`;
  }

  return {
    yonalish,
    tur: detectDealType(yonalish),
    sana,
    odam,
    netto,
    brutto,
    foyda: brutto - netto,
    valyuta,
    mijoz_tg,
    mijoz_tel,
  };
}

export function formatDealCard(
  locale: Locale,
  deal: {
    id: number;
    sana: string;
    odam: number;
    netto: number;
    brutto: number;
    foyda: number;
    valyuta: string;
    mijoz_tg?: string;
    mijoz_tel?: string;
    today_count: number;
    voice_transcript?: string;
  }
): string {
  const clientLabel = deal.mijoz_tg || '—';
  const netStr = fmtMoney(deal.netto, deal.valyuta);
  const grossStr = fmtMoney(deal.brutto, deal.valyuta);
  const profitStr = fmtMoney(deal.foyda, deal.valyuta);

  const lines: string[] = [];
  if (deal.voice_transcript) {
    const clipped = deal.voice_transcript.slice(0, 200);
    if (locale === 'ru') lines.push(`🎤 Из голоса: «${clipped}»`);
    else if (locale === 'en') lines.push(`🎤 From voice: «${clipped}»`);
    else lines.push(`🎤 Ovozdan olindi: «${clipped}»`);
  }

  if (locale === 'ru') {
    const phonePart = deal.mijoz_tel ? deal.mijoz_tel : 'телефона нет';
    lines.push(`✅ #${deal.id} сохранено (${deal.sana})`);
    lines.push(`${deal.odam} чел. · Нетто ${netStr} · Брутто ${grossStr}`);
    lines.push(`Прибыль: ${profitStr}`);
    lines.push(`Клиент: ${clientLabel} · ${phonePart}`);
    lines.push(`Итого за сегодня: ${deal.today_count} сделок`);
  } else if (locale === 'en') {
    const phonePart = deal.mijoz_tel ? deal.mijoz_tel : 'no phone';
    lines.push(`✅ #${deal.id} saved (${deal.sana})`);
    lines.push(`${deal.odam} pax · Net ${netStr} · Gross ${grossStr}`);
    lines.push(`Profit: ${profitStr}`);
    lines.push(`Client: ${clientLabel} · ${phonePart}`);
    lines.push(`Today total: ${deal.today_count} deals`);
  } else {
    const phonePart = deal.mijoz_tel ? deal.mijoz_tel : "telefon yo'q";
    lines.push(`✅ #${deal.id} saqlandi (${deal.sana})`);
    lines.push(`${deal.odam} kishi · Netto ${netStr} · Brutto ${grossStr}`);
    lines.push(`Foyda: ${profitStr}`);
    lines.push(`Mijoz: ${clientLabel} · ${phonePart}`);
    lines.push(`Bugun jami: ${deal.today_count} ta savdo`);
  }

  return lines.join('\n');
}
