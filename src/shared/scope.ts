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
 * Always used in every list, detail, export, PDF, and API route.
 */
export function scopeSql(alias: string, user: ScopedUser, ownerCol: string = 'masul_id'): ScopeClause {
  const prefix = alias ? `${alias}.` : '';
  if (user.rol === 'ega') {
    return { sql: '1=1', params: [] };
  }
  if (user.rol === 'boshliq') {
    return { sql: `${prefix}firma_id = ?`, params: [user.firma_id ?? -1] };
  }
  return {
    sql: `${prefix}firma_id = ? AND ${prefix}${ownerCol} = ?`,
    params: [user.firma_id ?? -1, user.id],
  };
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
  const bossOnly = new Set(['kassa', 'qarzlar', 'hisobot', 'eslatmalar', 'xodimlar', 'audit', 'import']);
  const egaOnly = new Set(['firmalar', 'tariflar', 'bot']);
  const shared = new Set(['dashboard', 'savdolar', 'mijozlar', 'vazifalar', 'kalendar', 'turlar', 'suhbatlar', 'reyting', 'tekshiruv', 'qollanma', 'pdf-tahrir', 'oquv', 'aviabilet', 'pochta', 'ulanishlar', 'profilim', 'arxiv', 'sozlama', 'support']);

  if (shared.has(routeKey)) return true;
  if (egaOnly.has(routeKey)) return rol === 'ega';
  if (routeKey === 'audit') return rol === 'ega';
  if (routeKey === 'import') return rol === 'boshliq' || rol === 'ega';
  if (bossOnly.has(routeKey)) return rol === 'boshliq';
  return false;
}
