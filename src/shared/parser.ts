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
    if (digits.length === 9) return `+998${digits}`;
    return digits.startsWith('998') ? `+${digits}` : m[0].trim();
  }
  return '';
}

function detectCurrencyFlags(raw: string): { hasDollar: boolean; hasSom: boolean } {
  return {
    hasDollar: /\$|\busd\b/i.test(raw),
    hasSom: /so'?m|сум|uzs/i.test(raw),
  };
}

function parseAmountToken(raw: string): { value: number; hasDollar: boolean; hasSom: boolean } | null {
  const { hasDollar, hasSom } = detectCurrencyFlags(raw);
  const cleaned = raw
    .replace(/\$|\busd\b|so'?m|сум|uzs/gi, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return { value, hasDollar, hasSom };
}

function parsePureNumber(line: string): { value: number; hasDollar: boolean; hasSom: boolean } | null {
  const raw = line.trim();
  if (!raw) return null;
  // Must not look like a date (e.g. 19.12) or phone (+998...)
  if (raw.includes('+') || (/\d{1,2}[./]\d{1,2}/.test(raw) && !raw.includes(' ') && !raw.includes('$'))) {
    return null;
  }
  return parseAmountToken(raw);
}

const BRUTTO_LABEL_RE = /^(?:brutto|bruto|брутто|gross|sotish|sotuv|продажа|narx|цена)\s*[:=\-]?\s*(.+)$/i;
const NETTO_LABEL_RE = /^(?:netto|neto|нетто|net|tannarx|olish|sebestoimost|себест(?:оимость)?)\s*[:=\-]?\s*(.+)$/i;
const PAX_LABEL_RE = /^(?:odam|pax|kishi|чел|люди|passajir|yo'?lovchi)\s*[:=\-]?\s*(\d{1,2})$/i;
const INLINE_PAX_RE = /\b(\d{1,2})\s*(?:ta|kishi|pax|чел\.?|нафар|nafar)\b/i;

const DEAL_TYPE_LABELS: Record<Locale, Record<DealType, string>> = {
  uz: { avia: 'Avia', tur: 'Tur', viza: 'Viza', transfer: 'Transfer', mehmonxona: 'Mehmonxona' },
  ru: { avia: 'Авиа', tur: 'Тур', viza: 'Виза', transfer: 'Трансфер', mehmonxona: 'Отель' },
  en: { avia: 'Flight', tur: 'Tour', viza: 'Visa', transfer: 'Transfer', mehmonxona: 'Hotel' },
};

/**
 * Deterministic Telegram accounting note parser (ZERO AI).
 * Supports BOTH:
 * 1) Classic 6-line format:
 *    Route / DD.MM / Pax / Net / Gross / @username or +998...
 * 2) Labeled short format:
 *    1ta saudia visa
 *    brutto 115$
 *    netto 108$
 *    @Biletchi_Amaki
 *    +998507000500
 */
export function parseAccountingNote(text: string, refDate: Date = new Date()): ParsedDealNote | null {
  if (!text || typeof text !== 'string') return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 3) return null;

  let sana: string | null = null;
  let mijoz_tg = '';
  let mijoz_tel = '';
  let valyuta: Currency = 'UZS';
  let sawDollar = false;
  let sawSom = false;

  let labeledBrutto: number | null = null;
  let labeledNetto: number | null = null;
  let labeledPax: number | null = null;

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

    // 3. Labeled brutto / netto / pax (e.g. "brutto 115$", "netto 108$")
    const bm = remaining.match(BRUTTO_LABEL_RE);
    if (bm && labeledBrutto === null) {
      const amt = parseAmountToken(bm[1]);
      if (amt !== null) {
        if (amt.hasDollar) sawDollar = true;
        if (amt.hasSom) sawSom = true;
        labeledBrutto = amt.value;
        continue;
      }
    }

    const nm = remaining.match(NETTO_LABEL_RE);
    if (nm && labeledNetto === null) {
      const amt = parseAmountToken(nm[1]);
      if (amt !== null) {
        if (amt.hasDollar) sawDollar = true;
        if (amt.hasSom) sawSom = true;
        labeledNetto = amt.value;
        continue;
      }
    }

    const pm = remaining.match(PAX_LABEL_RE);
    if (pm && labeledPax === null) {
      const pv = parseInt(pm[1], 10);
      if (pv > 0 && pv < 60) {
        labeledPax = pv;
        continue;
      }
    }

    // 4. Date
    if (!sana && /^\s*(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{4}-\d{2}-\d{2})\s*$/.test(remaining)) {
      const parsed = parseDateToken(remaining, refDate);
      if (parsed) {
        sana = parsed;
        continue;
      }
    }

    // 5. Numeric line (pax, netto, brutto)
    const numParsed = parsePureNumber(remaining);
    if (numParsed !== null) {
      if (numParsed.hasDollar) sawDollar = true;
      if (numParsed.hasSom) sawSom = true;
      numericValues.push(numParsed.value);
      continue;
    }

    // 6. Fallback inline date inside a route line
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

  let odam = labeledPax ?? 1;
  let netto = 0;
  let brutto = 0;
  const hasLabeledAmounts = labeledBrutto !== null || labeledNetto !== null;

  // Classic unlabeled format still requires at least 5 non-empty lines to avoid false positives on casual chats
  if (!hasLabeledAmounts && lines.length < 5) return null;

  if (labeledBrutto !== null && labeledNetto !== null) {
    brutto = labeledBrutto;
    netto = labeledNetto;
    if (labeledPax === null && numericValues.length === 1 && Number.isInteger(numericValues[0]) && numericValues[0] > 0 && numericValues[0] < 60) {
      odam = numericValues[0];
    }
  } else if (labeledBrutto !== null && numericValues.length >= 1) {
    brutto = labeledBrutto;
    netto = numericValues[numericValues.length - 1];
  } else if (labeledNetto !== null && numericValues.length >= 1) {
    netto = labeledNetto;
    brutto = numericValues[numericValues.length - 1];
  } else {
    if (numericValues.length < 2) return null;
    if (numericValues.length >= 3 && Number.isInteger(numericValues[0]) && numericValues[0] > 0 && numericValues[0] < 60) {
      odam = numericValues[0];
      netto = numericValues[1];
      brutto = numericValues[2];
    } else {
      netto = numericValues[0];
      brutto = numericValues[1];
    }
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
    lines.find((l) => /[A-Za-zА-Яа-яЎўҚқҒғҲҳ]/.test(l) && !l.startsWith('@') && !BRUTTO_LABEL_RE.test(l) && !NETTO_LABEL_RE.test(l)) ||
    'Route';

  // Extract inline pax count like "1ta saudia visa" or "2ta shrilanka visa" if no explicit pax line was provided
  if (labeledPax === null && numericValues.length < 3) {
    const inlinePax = yonalish.match(INLINE_PAX_RE);
    if (inlinePax) {
      const pv = parseInt(inlinePax[1], 10);
      if (pv > 0 && pv < 60) odam = pv;
    }
  }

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
    tur?: DealType | string;
    yonalish?: string;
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
  const turKey = (['avia', 'tur', 'viza', 'transfer', 'mehmonxona'].includes(String(deal.tur || '')) ? String(deal.tur) : '') as DealType | '';
  const serviceLabel = turKey ? DEAL_TYPE_LABELS[locale][turKey] : '';
  const serviceLine =
    serviceLabel && deal.yonalish
      ? `${serviceLabel} · ${deal.yonalish}`
      : deal.yonalish || serviceLabel;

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
    if (serviceLine) lines.push(serviceLine);
    lines.push(`${deal.odam} чел. · Нетто ${netStr} · Брутто ${grossStr}`);
    lines.push(`Прибыль: ${profitStr}`);
    lines.push(`Клиент: ${clientLabel} · ${phonePart}`);
    lines.push(`Итого за сегодня: ${deal.today_count} сделок`);
  } else if (locale === 'en') {
    const phonePart = deal.mijoz_tel ? deal.mijoz_tel : 'no phone';
    lines.push(`✅ #${deal.id} saved (${deal.sana})`);
    if (serviceLine) lines.push(serviceLine);
    lines.push(`${deal.odam} pax · Net ${netStr} · Gross ${grossStr}`);
    lines.push(`Profit: ${profitStr}`);
    lines.push(`Client: ${clientLabel} · ${phonePart}`);
    lines.push(`Today total: ${deal.today_count} deals`);
  } else {
    const phonePart = deal.mijoz_tel ? deal.mijoz_tel : "telefon yo'q";
    lines.push(`✅ #${deal.id} saqlandi (${deal.sana})`);
    if (serviceLine) lines.push(serviceLine);
    lines.push(`${deal.odam} kishi · Netto ${netStr} · Brutto ${grossStr}`);
    lines.push(`Foyda: ${profitStr}`);
    lines.push(`Mijoz: ${clientLabel} · ${phonePart}`);
    lines.push(`Bugun jami: ${deal.today_count} ta savdo`);
  }

  return lines.join('\n');
}
