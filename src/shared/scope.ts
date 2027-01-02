export type Role = 'ega' | 'boshliq' | 'xodim' | 'mijoz';

export interface ScopedUser {
  id: number;
  firma_id: number | null;
  rol: Role;
}

export interface ScopeClause {
  sql: string;
  params: Array<number | string>;
}

/**
 * Multi-tenant row isolation helper (§5).
 * Strict hierarchy:
 *  - xodim:   ONLY own records (firma_id = user.firma_id AND masul_id = user.id)
 *  - boshliq: own + own company's employees ONLY (firma_id = user.firma_id AND NEVER any ega-owned record)
 *  - ega:     sees all (use ownerViewScope below when separating 'mine' vs specific company vs 'all')
 */
export function scopeSql(alias: string, user: ScopedUser, ownerCol: string = 'masul_id'): ScopeClause {
  const prefix = alias ? `${alias}.` : '';
  if (user.rol === 'ega') {
    return { sql: '1=1', params: [] };
  }
  if (user.rol === 'boshliq') {
    return {
      sql: `${prefix}firma_id = ? AND COALESCE(${prefix}${ownerCol}, 0) NOT IN (SELECT id FROM users WHERE rol = 'ega')`,
      params: [user.firma_id ?? -1],
    };
  }
  return {
    sql: `${prefix}firma_id = ? AND ${prefix}${ownerCol} = ?`,
    params: [user.firma_id ?? -1, user.id],
  };
}

/**
 * Separates Platform Owner (ega) personal workspace from tenant companies.
 * firmParam:
 *  - 'mine' or '0' -> ONLY ega's own records (masul_id = user.id)
 *  - positive int  -> ONLY that company's records (excluding ega-owned records)
 *  - 'all' / empty -> all records across platform
 */
export function ownerViewScope(
  alias: string,
  user: ScopedUser,
  firmParam: string | number | null | undefined,
  ownerCol: string = 'masul_id'
): ScopeClause {
  if (user.rol !== 'ega') {
    return scopeSql(alias, user, ownerCol);
  }
  const prefix = alias ? `${alias}.` : '';
  const raw = String(firmParam ?? '').trim().toLowerCase();
  if (raw === 'mine' || raw === '0' || raw === 'self') {
    return {
      sql: `${prefix}${ownerCol} = ?`,
      params: [user.id],
    };
  }
  const num = Number(raw);
  if (raw !== '' && raw !== 'all' && Number.isInteger(num) && num > 0) {
    return {
      sql: `${prefix}firma_id = ? AND COALESCE(${prefix}${ownerCol}, 0) NOT IN (SELECT id FROM users WHERE rol = 'ega')`,
      params: [num],
    };
  }
  return { sql: '1=1', params: [] };
}

/**
 * Normalize a phone number to its last 9 digits for reliable Uzbek/international comparison.
 */
export function normalizePhoneLast9(phone?: string | null): string {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

/**
 * Strict personal chat/Telegram isolation helper.
 * Unlike scopeSql (which gives ega global view and boshliq firm-wide view),
 * personal chats & Telegram conversations MUST belong strictly to the logged-in user
 * for EVERY role (ega, boshliq, xodim).
 */
export function personalChatScope(alias: string, user: ScopedUser): ScopeClause {
  const prefix = alias ? `${alias}.` : '';
  if (user.rol === 'ega') {
    return { sql: `${prefix}masul_id = ?`, params: [user.id] };
  }
  return {
    sql: `${prefix}firma_id = ? AND ${prefix}masul_id = ?`,
    params: [user.firma_id ?? -1, user.id],
  };
}

/**
 * Extra defense-in-depth check for a single chat row against both user.id and tg_phone.
 * If a Telegram chat has tg_phone recorded, it must match the user's own linked Telegram phone (or telefon).
 */
export function isChatOwnedByUser(
  chat: { firma_id?: number | null; masul_id?: number | null; kanal?: string | null; tg_phone?: string | null },
  user: ScopedUser & { telegram_raqam?: string | null; telefon?: string | null }
): boolean {
  if (Number(chat.masul_id) !== Number(user.id)) return false;
  if (user.rol !== 'ega' && Number(chat.firma_id) !== Number(user.firma_id ?? -1)) return false;
  const chatPhone = normalizePhoneLast9(chat.tg_phone);
  if (chat.kanal === 'tg' && chatPhone.length >= 9) {
    const userTgPhone = normalizePhoneLast9(user.telegram_raqam || user.telefon);
    if (!userTgPhone || userTgPhone !== chatPhone) return false;
  }
  return true;
}

export function canAccessRoute(rol: Role, routeKey: string): boolean {
  const bossOrOwner = new Set(['kassa', 'qarzlar', 'eslatmalar', 'xodimlar', 'import', 'arxiv']);
  const egaOnly = new Set(['firmalar', 'tariflar', 'bot', 'audit', 'bot-qollanma']);
  const shared = new Set([
    'dashboard',
    'savdolar',
    'mijozlar',
    'vazifalar',
    'kalendar',
    'turlar',
    'suhbatlar',
    'reyting',
    'hisobot',
    'tekshiruv',
    'qollanma',
    'pdf-tahrir',
    'oquv',
    'aviabilet',
    'pochta',
    'ulanishlar',
    'profilim',
    'sozlama',
    'support',
  ]);

  if (shared.has(routeKey)) return true;
  if (egaOnly.has(routeKey)) return rol === 'ega';
  if (bossOrOwner.has(routeKey)) return rol === 'boshliq' || rol === 'ega';
  return false;
}
