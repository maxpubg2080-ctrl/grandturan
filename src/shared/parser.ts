import { Locale } from './i18n-core';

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

export interface ParsedExpenseNote {
  summa: number;
  valyuta: Currency;
  izoh: string;
}

const DATE_RE = /\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b|\b(\d{4})-(\d{2})-(\d{2})\b/;
const HANDLE_RE = /@([A-Za-z0-9_]{3,})/;
const PHONE_RE = /(?:\+998[\s\-()]?\d{2}[\s\-()]?\d{3}[\s\-()]?\d{2}[\s\-()]?\d{2}|\b998[\s\-()]?\d{2}[\s\-()]?\d{3}[\s\-()]?\d{2}[\s\-()]?\d{2}\b|\+\d[\d\s\-()]{8,}\d|\b\d{9,15}\b)/;
const NICK_RE = /(?:nomalum\s+profil\s*,?\s*niki|noma['`‘’]?lum\s+profil\s*,?\s*niki|niki|ник)\s*[:=\-]?\s*(.+)$/i;

const BRUTTO_LABEL_RE = /^(?:brutto|bruto|брутто|gross|sotish|sotuv|продажа|narx|цена)\s*[:=\-]?\s*(.+)$/i;
const NETTO_LABEL_RE = /^(?:netto|neto|нетто|net|tannarx|olish|sebestoimost|себест(?:оимость)?)\s*[:=\-]?\s*(.+)$/i;
const PROFIT_LABEL_RE = /^(?:foyda|profit|прибыль|marja|маржа)\s*[:=\-]?\s*(.+)$/i;
const SOLD_UNIT_RE = /^(\d+(?:[.,]\d+)?)\s*(\$|\busd\b|so'?m|сум|uzs)?\s*(dan|ga|дан|га)?\s*(?:sotildi|сотилди|продано|narx|dan\s+sotildi|ga\s+sotildi)?$/i;
const SOLD_LINE_RE = /([\d\s.,]+)\s*(\$|\busd\b|so'?m|сум|uzs)?\s*(dan|ga)?\s*(?:sotildi|продано)/i;
const PAX_LABEL_RE = /^(?:odam|pax|kishi|чел|люди|passajir|yo'?lovchi)\s*[:=\-]?\s*(\d{1,2})$/i;
const INLINE_PAX_RE = /\b(\d{1,2})\s*(?:ta|kishi|pax|чел\.?|нафар|nafar)\b/i;

const DEAL_TYPE_LABELS: Record<Locale, Record<DealType, string>> = {
  uz: { avia: 'Avia', tur: 'Tur', viza: 'Viza', transfer: 'Transfer', mehmonxona: 'Mehmonxona' },
  ru: { avia: 'Авиа', tur: 'Тур', viza: 'Виза', transfer: 'Трансфер', mehmonxona: 'Отель' },
  en: { avia: 'Flight', tur: 'Tour', viza: 'Visa', transfer: 'Transfer', mehmonxona: 'Hotel' },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtMoneyExact(value: number, currency: string = 'USD'): string {
  const num = round2(Number(value || 0));
  const isWhole = Math.abs(num - Math.round(num)) < 0.005;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const formatted = isWhole
    ? Math.round(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
    : abs.toFixed(2).replace(/\.?0+$/, '').replace(/^(\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'UZS' || cur === "SO'M" || cur === 'SOM') {
    return `${sign}${formatted} so'm`;
  }
  return `${sign}$${formatted}`;
}

function detectDealType(text: string): DealType {
  const low = text.toLowerCase();
  if (/(viza|visa|виза)/.test(low)) return 'viza';
  if (/(transfer|трансфер)/.test(low)) return 'transfer';
  if (/(mehmonxona|otel|hotel|отель|гостиниц)/.test(low)) return 'mehmonxona';
  if (/(tur|tour|sharm|paket|тур|шарм|пакет|dubai|antalya|antaliya|istanbul|istambul|misr|maldiv)/.test(low)) return 'tur';
  if (/(avia|avio|bilet|авиа|билет|tas|ssh|dxb|ist|ay|hy|tk|-)/.test(low)) return 'avia';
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
      if (candidate.getTime() < refDate.getTime() - 180 * 86400_000) {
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

/**
 * Parses numbers with either dot or comma decimals (e.g. "38,60$", "6.7$", "12 500 000").
 */
function parseAmountToken(raw: string): { value: number; hasDollar: boolean; hasSom: boolean } | null {
  const { hasDollar, hasSom } = detectCurrencyFlags(raw);
  let cleaned = raw
    .replace(/\$|\busd\b|so'?m|сум|uzs/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return null;

  // Handle decimal comma like "38,60" or "11,7" vs thousands separator like "1,200"
  if (/^\d+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }

  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return { value, hasDollar, hasSom };
}

function parsePureNumber(line: string): { value: number; hasDollar: boolean; hasSom: boolean } | null {
  const raw = line.trim();
  if (!raw) return null;
  if (raw.includes('+') || (/\d{1,2}[./]\d{1,2}/.test(raw) && !raw.includes(' ') && !raw.includes('$'))) {
    return null;
  }
  return parseAmountToken(raw);
}

/**
 * Parses expense command: "#rasxod 414000 izoh" or "/rasxod 50$ ofis"
 */
export function parseExpenseCommand(text: string): ParsedExpenseNote | null {
  if (!text || typeof text !== 'string') return null;
  const m = text.trim().match(/^(?:#rasxod|\/rasxod|#chiqim|\/chiqim|#расход|\/расход)\s+([\d.,]+(?:\s*(?:\$|usd|so'?m|uzs|сум))?)\s*(.*)$/i);
  if (!m) return null;
  const amt = parseAmountToken(m[1]);
  if (!amt || amt.value <= 0) return null;
  const izoh = (m[2] || '').trim() || 'Rasxod';
  const valyuta: Currency = amt.hasDollar ? 'USD' : amt.hasSom ? 'UZS' : amt.value < 5000 ? 'USD' : 'UZS';
  return {
    summa: round2(amt.value),
    valyuta,
    izoh,
  };
}

/**
 * Single-line parser: "TAS-DXB 26.10 2 300 320 Ali 998901234567"
 */
function parseOneLineDeal(line: string, refDate: Date): ParsedDealNote | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.includes('\n')) return null;

  let working = trimmed;
  let mijoz_tg = '';
  let mijoz_tel = '';

  const hm = working.match(HANDLE_RE);
  if (hm) {
    mijoz_tg = `@${hm[1]}`;
    working = working.replace(hm[0], ' ').trim();
  }

  const phone = extractPhone(working);
  if (phone) {
    mijoz_tel = phone;
    working = working.replace(PHONE_RE, ' ').trim();
  }

  const dm = working.match(DATE_RE);
  if (!dm) return null;
  const sana = parseDateToken(dm[0], refDate);
  if (!sana) return null;
  working = working.replace(dm[0], ' ').trim();

  const tokens = working.split(/\s+/).filter(Boolean);
  // Expect pattern: <route...> <pax> <netto> <brutto> [client name...]
  const numIdx: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (/^\d+(?:[.,]\d+)?\$?$/.test(tokens[i])) numIdx.push(i);
  }
  if (numIdx.length < 3) return null;
  const i0 = numIdx[0];
  const i1 = numIdx[1];
  const i2 = numIdx[2];
  if (i1 !== i0 + 1 || i2 !== i1 + 1) return null;

  const paxTok = parseAmountToken(tokens[i0]);
  const nTok = parseAmountToken(tokens[i1]);
  const bTok = parseAmountToken(tokens[i2]);
  if (!paxTok || !nTok || !bTok) return null;
  if (!Number.isInteger(paxTok.value) || paxTok.value < 1 || paxTok.value > 59) return null;

  const route = tokens.slice(0, i0).join(' ').trim();
  if (!route) return null;

  const restName = tokens.slice(i2 + 1).join(' ').trim();
  if (!mijoz_tg && restName) mijoz_tg = restName;

  let netto = round2(nTok.value);
  let brutto = round2(bTok.value);
  if (brutto < netto) {
    const tmp = brutto;
    brutto = netto;
    netto = tmp;
  }
  if (brutto <= 0) return null;

  const hasDollar = paxTok.hasDollar || nTok.hasDollar || bTok.hasDollar;
  const hasSom = paxTok.hasSom || nTok.hasSom || bTok.hasSom;
  const valyuta: Currency = hasDollar ? 'USD' : hasSom ? 'UZS' : brutto < 100000 ? 'USD' : 'UZS';

  return {
    yonalish: route,
    tur: detectDealType(route),
    sana,
    odam: paxTok.value,
    netto,
    brutto,
    foyda: round2(brutto - netto),
    valyuta,
    mijoz_tg,
    mijoz_tel,
  };
}

/**
 * Deterministic Telegram accounting note parser (ZERO AI).
 * Supports ALL formats:
 * 1) One-line: "TAS-DXB 26.10 2 300 320 Ali 998901234567"
 * 2) "13.10 / 3ta medical india visa / 100$ dan sotildi / foyda:38,60$ / @user"
 * 3) "1ta saudia visa / brutto 115$ / netto 108$ / @user / +998..."
 * 4) Classic 6-line: "Tas ssh / 19.12 / 9 / 1800 / 1890 / @user"
 */
export function parseAccountingNote(text: string, refDate: Date = new Date()): ParsedDealNote | null {
  if (!text || typeof text !== 'string') return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return null;

  // Format 1: One-liner
  if (lines.length === 1) {
    return parseOneLineDeal(lines[0], refDate);
  }

  if (lines.length < 3) return null;

  let sana: string | null = null;
  let mijoz_tg = '';
  let mijoz_tel = '';
  let valyuta: Currency = 'UZS';
  let sawDollar = false;
  let sawSom = false;

  let labeledBrutto: number | null = null;
  let labeledNetto: number | null = null;
  let labeledProfit: number | null = null;
  let labeledPax: number | null = null;
  let soldAmount: number | null = null;
  let soldPerUnit = false;

  const numericValues: number[] = [];
  const textCandidates: string[] = [];

  for (const line of lines) {
    let remaining = line;

    // 0. Unknown profile nickname line ("nomalum profil, niki:🐫")
    const nickMatch = remaining.match(NICK_RE);
    if (nickMatch && !mijoz_tg) {
      const nick = nickMatch[1].trim();
      if (nick) {
        mijoz_tg = nick;
        continue;
      }
    }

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

    // 3. Labeled foyda / brutto / netto / pax
    const fm = remaining.match(PROFIT_LABEL_RE);
    if (fm && labeledProfit === null) {
      const amt = parseAmountToken(fm[1]);
      if (amt !== null) {
        if (amt.hasDollar) sawDollar = true;
        if (amt.hasSom) sawSom = true;
        labeledProfit = amt.value;
        continue;
      }
    }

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

    // 4. "100$ dan sotildi" / "39$ ga sotildi" / "115$ ga sotildi"
    const slm = remaining.match(SOLD_LINE_RE);
    if (slm && soldAmount === null) {
      const amt = parseAmountToken(`${slm[1]}${slm[2] || ''}`);
      if (amt !== null && amt.value > 0) {
        if (amt.hasDollar) sawDollar = true;
        if (amt.hasSom) sawSom = true;
        soldAmount = amt.value;
        soldPerUnit = (slm[3] || '').toLowerCase() === 'dan';
        continue;
      }
    }
    const sum = remaining.match(SOLD_UNIT_RE);
    if (sum && soldAmount === null && (sum[3] || /sotildi|продано/i.test(remaining))) {
      const amt = parseAmountToken(`${sum[1]}${sum[2] || ''}`);
      if (amt !== null && amt.value > 0) {
        if (amt.hasDollar) sawDollar = true;
        if (amt.hasSom) sawSom = true;
        soldAmount = amt.value;
        soldPerUnit = (sum[3] || '').toLowerCase() === 'dan';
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

    // 5. Date line
    if (!sana && /^\s*(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{4}-\d{2}-\d{2})\s*$/.test(remaining)) {
      const parsed = parseDateToken(remaining, refDate);
      if (parsed) {
        sana = parsed;
        continue;
      }
    }

    // 6. Numeric line (pax, netto, brutto)
    const numParsed = parsePureNumber(remaining);
    if (numParsed !== null) {
      if (numParsed.hasDollar) sawDollar = true;
      if (numParsed.hasSom) sawSom = true;
      numericValues.push(numParsed.value);
      continue;
    }

    // 7. Fallback inline date inside a route line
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

  const yonalish =
    textCandidates.sort((a, b) => b.length - a.length)[0] ||
    lines.find(
      (l) =>
        /[A-Za-zА-Яа-яЎўҚқҒғҲҳ]/.test(l) &&
        !l.startsWith('@') &&
        !BRUTTO_LABEL_RE.test(l) &&
        !NETTO_LABEL_RE.test(l) &&
        !PROFIT_LABEL_RE.test(l) &&
        !SOLD_LINE_RE.test(l) &&
        !NICK_RE.test(l)
    ) ||
    'Route';

  let odam = labeledPax ?? 1;
  if (labeledPax === null && numericValues.length < 3) {
    const inlinePax = yonalish.match(INLINE_PAX_RE);
    if (inlinePax) {
      const pv = parseInt(inlinePax[1], 10);
      if (pv > 0 && pv < 60) odam = pv;
    }
  }

  let netto = 0;
  let brutto = 0;
  const hasStructured =
    labeledBrutto !== null || labeledNetto !== null || labeledProfit !== null || soldAmount !== null;

  if (!hasStructured && lines.length < 5) return null;

  if (soldAmount !== null && labeledProfit !== null) {
    // e.g. "3ta medical india visa / 100$ dan sotildi / foyda:38,60$"
    brutto = soldPerUnit ? round2(soldAmount * odam) : round2(soldAmount);
    netto = round2(Math.max(0, brutto - labeledProfit));
  } else if (labeledBrutto !== null && labeledProfit !== null && labeledNetto === null) {
    brutto = round2(labeledBrutto);
    netto = round2(Math.max(0, brutto - labeledProfit));
  } else if (labeledNetto !== null && labeledProfit !== null && labeledBrutto === null) {
    netto = round2(labeledNetto);
    brutto = round2(netto + labeledProfit);
  } else if (labeledBrutto !== null && labeledNetto !== null) {
    brutto = round2(labeledBrutto);
    netto = round2(labeledNetto);
    if (
      labeledPax === null &&
      numericValues.length === 1 &&
      Number.isInteger(numericValues[0]) &&
      numericValues[0] > 0 &&
      numericValues[0] < 60
    ) {
      odam = numericValues[0];
    }
  } else if (labeledBrutto !== null && numericValues.length >= 1) {
    brutto = round2(labeledBrutto);
    netto = round2(numericValues[numericValues.length - 1]);
  } else if (labeledNetto !== null && numericValues.length >= 1) {
    netto = round2(labeledNetto);
    brutto = round2(numericValues[numericValues.length - 1]);
  } else {
    if (numericValues.length < 2) return null;
    if (numericValues.length >= 3 && Number.isInteger(numericValues[0]) && numericValues[0] > 0 && numericValues[0] < 60) {
      odam = numericValues[0];
      netto = round2(numericValues[1]);
      brutto = round2(numericValues[2]);
    } else {
      netto = round2(numericValues[0]);
      brutto = round2(numericValues[1]);
    }
  }

  if (brutto < netto) {
    const tmp = brutto;
    brutto = netto;
    netto = tmp;
  }

  if (netto <= 0 && brutto <= 0) return null;

  if (sawDollar) {
    valyuta = 'USD';
  } else if (sawSom) {
    valyuta = 'UZS';
  } else {
    valyuta = brutto < 100000 ? 'USD' : 'UZS';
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
    foyda: round2(brutto - netto),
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
  const netStr = fmtMoneyExact(deal.netto, deal.valyuta);
  const grossStr = fmtMoneyExact(deal.brutto, deal.valyuta);
  const profitStr = fmtMoneyExact(deal.foyda, deal.valyuta);
  const turKey = (['avia', 'tur', 'viza', 'transfer', 'mehmonxona'].includes(String(deal.tur || ''))
    ? String(deal.tur)
    : '') as DealType | '';
  const serviceLabel = turKey ? DEAL_TYPE_LABELS[locale][turKey] : '';
  const serviceLine =
    serviceLabel && deal.yonalish ? `${serviceLabel} · ${deal.yonalish}` : deal.yonalish || serviceLabel;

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
