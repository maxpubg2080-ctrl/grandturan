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

export function canAccessRoute(rol: Role, routeKey: string): boolean {
  const bossOnly = new Set(['kassa', 'qarzlar', 'hisobot', 'eslatmalar', 'xodimlar', 'audit', 'import']);
  const egaOnly = new Set(['firmalar', 'tariflar']);
  const shared = new Set(['dashboard', 'savdolar', 'mijozlar', 'vazifalar', 'suhbatlar', 'reyting', 'tekshiruv', 'qollanma', 'pdf-tahrir', 'oquv', 'aviabilet', 'pochta', 'ulanishlar', 'profilim', 'arxiv', 'sozlama']);

  if (shared.has(routeKey)) return true;
  if (egaOnly.has(routeKey)) return rol === 'ega';
  if (routeKey === 'audit' || routeKey === 'import') return rol === 'boshliq' || rol === 'ega';
  if (bossOnly.has(routeKey)) return rol === 'boshliq';
  return false;
}
