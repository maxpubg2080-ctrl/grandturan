import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const DB_PATH = process.env.CRM_DB || path.resolve(process.cwd(), 'data', 'gtcrm.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = OFF;');

export function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(days: number, fromDate?: Date): string {
  const d = fromDate ? new Date(fromDate.getTime()) : new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function randomToken(length = 12): string {
  return crypto.randomBytes(Math.ceil((length * 3) / 4)).toString('base64url').slice(0, length);
}

export function last9Digits(phone?: string | null): string {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

const SECRET_FIELDS = new Set(['parol', 'password', 'bot_token', 'token', 'api_key', 'kalit', 'secret']);

function maskSecrets(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(maskSecrets);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SECRET_FIELDS.has(k.toLowerCase())) {
      out[k] = v ? '***' : '';
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function logAudit(params: {
  firma_id: number | null;
  kim_id: number | null;
  amal: string;
  jadval: string;
  jadval_id: number | null;
  eski?: unknown;
  yangi?: unknown;
  ip?: string;
}) {
  try {
    db.prepare(
      `INSERT INTO audit (firma_id, kim_id, amal, jadval, jadval_id, eski, yangi, vaqt, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.firma_id,
      params.kim_id,
      params.amal,
      params.jadval,
      params.jadval_id,
      params.eski !== undefined ? JSON.stringify(maskSecrets(params.eski)) : null,
      params.yangi !== undefined ? JSON.stringify(maskSecrets(params.yangi)) : null,
      nowIso(),
      params.ip || ''
    );
  } catch (err) {
    console.error('[audit]', err);
  }
}

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tariflar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      narx_oy REAL NOT NULL DEFAULT 25,
      xodim_limiti INTEGER NOT NULL DEFAULT 10,
      xususiyatlar TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS firmalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom TEXT NOT NULL,
      telefon TEXT DEFAULT '',
      holat TEXT DEFAULT 'faol',
      yaratilgan TEXT DEFAULT '',
      taklif_kod TEXT UNIQUE,
      bot_token TEXT DEFAULT '',
      sms_raqam TEXT DEFAULT '',
      ig_account TEXT DEFAULT '',
      ig_token TEXT DEFAULT '',
      wa_raqam TEXT DEFAULT '',
      wa_token TEXT DEFAULT '',
      logo TEXT DEFAULT '',
      pdf_shablon TEXT DEFAULT '',
      shartlar TEXT DEFAULT '',
      ai_limit REAL DEFAULT 10,
      mavzu TEXT DEFAULT 'light',
      rang TEXT DEFAULT '#1F5EFF',
      fon TEXT DEFAULT 'none',
      fon_shaffoflik INTEGER DEFAULT 72,
      fon_blur INTEGER DEFAULT 0,
      zichlik TEXT DEFAULT 'comfortable',
      radius INTEGER DEFAULT 14,
      til TEXT DEFAULT 'uz',
      portal_kun INTEGER DEFAULT 30,
      eslatma_yoqilgan INTEGER DEFAULT 1,
      tarif_id INTEGER DEFAULT 1,
      obuna_holati TEXT DEFAULT 'faol',
      obuna_tugashi TEXT DEFAULT '',
      hujjat_checklist TEXT DEFAULT 'Pasport,Viza,Sug''urta,Shartnoma',
      pochta_email TEXT DEFAULT '',
      pochta_server TEXT DEFAULT 'imap.gmail.com',
      pochta_smtp TEXT DEFAULT 'smtp.gmail.com',
      pochta_pass_enc TEXT DEFAULT '',
      pochta_last_sync TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER,
      ism TEXT NOT NULL,
      login TEXT UNIQUE NOT NULL,
      parol TEXT NOT NULL,
      rol TEXT NOT NULL,
      token TEXT UNIQUE,
      tg_chat TEXT DEFAULT '',
      telegram_raqam TEXT DEFAULT '',
      telefon TEXT DEFAULT '',
      kod TEXT DEFAULT '',
      kod_vaqt TEXT DEFAULT '',
      faol INTEGER DEFAULT 1,
      yaratilgan TEXT DEFAULT '',
      til TEXT DEFAULT 'uz',
      mavzu TEXT DEFAULT '',
      rang TEXT DEFAULT '',
      fon TEXT DEFAULT '',
      oylik_maqsad REAL DEFAULT 1500,
      bonus_foiz REAL DEFAULT 10
    );

    CREATE TABLE IF NOT EXISTS mijozlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER,
      ism TEXT NOT NULL,
      telefon TEXT DEFAULT '',
      telegram TEXT DEFAULT '',
      manba TEXT DEFAULT 'Telegram',
      izoh TEXT DEFAULT '',
      tugilgan_kun TEXT DEFAULT '',
      ig_id TEXT DEFAULT '',
      wa_id TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS savdolar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      mijoz_id INTEGER,
      masul_id INTEGER,
      nom TEXT DEFAULT '',
      tur TEXT DEFAULT 'avia',
      yonalish TEXT DEFAULT '',
      odam INTEGER DEFAULT 1,
      mijoz_tg TEXT DEFAULT '',
      summa REAL DEFAULT 0,
      xarajat REAL DEFAULT 0,
      valyuta TEXT DEFAULT 'USD',
      bosqich TEXT DEFAULT 'yangi',
      muddat TEXT DEFAULT '',
      oxirgi_harakat TEXT DEFAULT '',
      tasdiq INTEGER DEFAULT 0,
      kanal TEXT DEFAULT 'crm',
      portal_token TEXT UNIQUE,
      portal_tugashi TEXT DEFAULT '',
      qarz_muddat TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS tolovlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      savdo_id INTEGER NOT NULL,
      summa REAL NOT NULL,
      sana TEXT NOT NULL,
      tur TEXT DEFAULT 'naqd',
      izoh TEXT DEFAULT '',
      kim_id INTEGER,
      migratsiya INTEGER DEFAULT 0,
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS kassa (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      tur TEXT NOT NULL,
      summa REAL NOT NULL,
      izoh TEXT DEFAULT '',
      savdo_id INTEGER,
      tolov_id INTEGER,
      kim_id INTEGER,
      sana TEXT NOT NULL,
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS vazifalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER,
      mijoz_id INTEGER,
      matn TEXT NOT NULL,
      muddat TEXT DEFAULT '',
      bajarildi INTEGER DEFAULT 0,
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS suhbatlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      mijoz_id INTEGER,
      masul_id INTEGER,
      kanal TEXT DEFAULT 'tg',
      tashqi_id TEXT DEFAULT '',
      ism TEXT DEFAULT '',
      oxirgi_matn TEXT DEFAULT '',
      oxirgi_vaqt TEXT DEFAULT '',
      kelgan_vaqt TEXT DEFAULT '',
      birinchi_javob_vaqt TEXT DEFAULT '',
      oqilmagan INTEGER DEFAULT 0,
      tg_phone TEXT DEFAULT '',
      tg_username TEXT DEFAULT '',
      tg_peer_phone TEXT DEFAULT '',
      tg_last_synced_at TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS xabarlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      suhbat_id INTEGER NOT NULL,
      kim TEXT NOT NULL,
      matn TEXT NOT NULL,
      yuborilgan INTEGER DEFAULT 1,
      vaqt TEXT DEFAULT '',
      baho TEXT DEFAULT '',
      ball INTEGER,
      kanal TEXT DEFAULT 'tg',
      fayl_yol TEXT DEFAULT '',
      media_type TEXT DEFAULT '',
      media_name TEXT DEFAULT '',
      tg_msg_id INTEGER,
      edited_at TEXT DEFAULT '',
      reply_to_tg_id INTEGER,
      reply_preview TEXT DEFAULT '',
      call_duration INTEGER DEFAULT 0,
      call_video INTEGER DEFAULT 0,
      call_status TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS tg_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER DEFAULT 0,
      user_id INTEGER NOT NULL,
      suhbat_id INTEGER,
      tashqi_id TEXT DEFAULT '',
      action TEXT NOT NULL,
      tg_msg_id INTEGER,
      xabar_id INTEGER,
      payload TEXT DEFAULT '',
      status TEXT DEFAULT 'pending',
      error TEXT DEFAULT '',
      created_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS fayllar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      mijoz_id INTEGER,
      savdo_id INTEGER,
      nom TEXT NOT NULL,
      tur TEXT DEFAULT 'Pasport',
      holat TEXT DEFAULT 'yuklangan',
      yol TEXT NOT NULL,
      hajm INTEGER DEFAULT 0,
      kim_id INTEGER,
      orphaned_at TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS eslatmalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      savdo_id INTEGER,
      mijoz_id INTEGER,
      tur TEXT NOT NULL,
      yuborilish TEXT NOT NULL,
      kanal TEXT DEFAULT 'tg',
      holat TEXT DEFAULT 'kutilmoqda',
      matn TEXT NOT NULL,
      dedupe_key TEXT UNIQUE,
      yuborilgan_vaqt TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER,
      kim_id INTEGER,
      amal TEXT NOT NULL,
      jadval TEXT NOT NULL,
      jadval_id INTEGER,
      eski TEXT,
      yangi TEXT,
      vaqt TEXT DEFAULT '',
      ip TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS tranzaksiyalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      provayder TEXT NOT NULL,
      tashqi_id TEXT UNIQUE NOT NULL,
      summa REAL NOT NULL,
      holat TEXT DEFAULT 'kutilmoqda',
      vaqt TEXT DEFAULT '',
      javob TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sozlamalar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      kalit TEXT NOT NULL,
      qiymat TEXT DEFAULT '',
      UNIQUE(firma_id, kalit)
    );

    CREATE TABLE IF NOT EXISTS ai_sarf (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      oy TEXT NOT NULL,
      vazifa TEXT NOT NULL,
      provayder TEXT NOT NULL,
      model TEXT NOT NULL,
      tok_in INTEGER DEFAULT 0,
      tok_out INTEGER DEFAULT 0,
      usd REAL DEFAULT 0,
      holat TEXT DEFAULT 'ok',
      vaqt TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS ai_kesh (
      kalit TEXT PRIMARY KEY,
      javob TEXT NOT NULL,
      vaqt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pochta_xatlari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      papka TEXT NOT NULL DEFAULT 'inbox',
      kimdan TEXT NOT NULL,
      kimdan_ism TEXT DEFAULT '',
      kimga TEXT NOT NULL,
      mavzu TEXT NOT NULL,
      matn TEXT NOT NULL,
      oqildi INTEGER DEFAULT 0,
      biriktirma TEXT DEFAULT '',
      vaqt TEXT DEFAULT '',
      ext_uid TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS aviabiletlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER,
      pnr TEXT NOT NULL,
      aviakompaniya TEXT NOT NULL,
      reys TEXT NOT NULL,
      qayerdan TEXT NOT NULL,
      qayerga TEXT NOT NULL,
      uchish_vaqt TEXT NOT NULL,
      qonish_vaqt TEXT NOT NULL,
      yulovchi TEXT NOT NULL,
      pasport TEXT DEFAULT '',
      bagaj TEXT DEFAULT '23 kg',
      klass TEXT DEFAULT 'Economy',
      narx REAL DEFAULT 0,
      xarajat REAL DEFAULT 0,
      holat TEXT DEFAULT 'yozilgan',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS bolimlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      telegram_holat TEXT DEFAULT 'ulanmagan',
      instagram_holat TEXT DEFAULT 'ulanmagan',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS arxiv_yozuvlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER,
      tur TEXT NOT NULL,
      manba_id INTEGER,
      sarlavha TEXT NOT NULL,
      tafsilot TEXT DEFAULT '',
      summa REAL DEFAULT 0,
      foyda REAL DEFAULT 0,
      valyuta TEXT DEFAULT 'USD',
      oy TEXT NOT NULL,
      data_json TEXT DEFAULT '{}',
      arxiv_vaqt TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS xodim_sorovlari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      soragan_id INTEGER,
      ism TEXT NOT NULL,
      login TEXT NOT NULL,
      parol_hash TEXT NOT NULL,
      telefon TEXT DEFAULT '',
      rol TEXT DEFAULT 'xodim',
      oylik_maqsad REAL DEFAULT 1500,
      bonus_foiz REAL DEFAULT 10,
      holat TEXT DEFAULT 'kutilmoqda',
      yaratilgan TEXT DEFAULT '',
      javob_vaqt TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS support_threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      firma_id INTEGER,
      subject TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      unread_user INTEGER DEFAULT 0,
      unread_owner INTEGER DEFAULT 0,
      last_message TEXT DEFAULT '',
      last_time TEXT DEFAULT '',
      created_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS bot_subscribers (
      chat_id TEXT PRIMARY KEY,
      firma_id INTEGER DEFAULT 0,
      first_name TEXT DEFAULT '',
      username TEXT DEFAULT '',
      active INTEGER DEFAULT 1,
      joined_at TEXT DEFAULT '',
      updated_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS turlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER,
      nom TEXT NOT NULL,
      yonalish TEXT DEFAULT '',
      tur_turi TEXT DEFAULT 'tur',
      kecha INTEGER DEFAULT 7,
      narx REAL DEFAULT 0,
      valyuta TEXT DEFAULT 'USD',
      tavsif TEXT DEFAULT '',
      rasm_url TEXT DEFAULT '',
      faol INTEGER DEFAULT 1,
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS google_sheets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      url TEXT NOT NULL,
      bolim TEXT DEFAULT '',
      oxirgi_soni INTEGER DEFAULT 0,
      oxirgi_sinx TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS rasxodlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER NOT NULL,
      summa REAL NOT NULL DEFAULT 0,
      valyuta TEXT DEFAULT 'UZS',
      izoh TEXT DEFAULT '',
      sana TEXT DEFAULT '',
      yaratilgan TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS parvoz_eslatma (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firma_id INTEGER NOT NULL,
      masul_id INTEGER NOT NULL,
      savdo_id INTEGER NOT NULL,
      mijoz_ism TEXT DEFAULT '',
      mijoz_tel TEXT DEFAULT '',
      mijoz_tg TEXT DEFAULT '',
      yonalish TEXT DEFAULT '',
      uchish_sana TEXT DEFAULT '',
      xabar TEXT DEFAULT '',
      holat TEXT DEFAULT 'pending',
      yaratilgan TEXT DEFAULT '',
      javob_vaqt TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_savdolar_scope ON savdolar(firma_id, masul_id);
    CREATE INDEX IF NOT EXISTS idx_tolovlar_savdo ON tolovlar(savdo_id);
    CREATE INDEX IF NOT EXISTS idx_xabarlar_suhbat ON xabarlar(suhbat_id);
    CREATE INDEX IF NOT EXISTS idx_eslatmalar_status ON eslatmalar(holat, yuborilish);
    CREATE INDEX IF NOT EXISTS idx_audit_firma ON audit(firma_id, vaqt);
    CREATE INDEX IF NOT EXISTS idx_ai_sarf_month ON ai_sarf(firma_id, oy);
    CREATE INDEX IF NOT EXISTS idx_pochta_firma ON pochta_xatlari(firma_id, papka);
    CREATE INDEX IF NOT EXISTS idx_avia_firma ON aviabiletlar(firma_id, holat);
    CREATE INDEX IF NOT EXISTS idx_arxiv_firma ON arxiv_yozuvlar(firma_id, oy);
    CREATE INDEX IF NOT EXISTS idx_sorov_holat ON xodim_sorovlari(firma_id, holat);
    CREATE INDEX IF NOT EXISTS idx_support_threads_user ON support_threads(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_support_messages_thread ON support_messages(thread_id);
    CREATE INDEX IF NOT EXISTS idx_turlar_firma ON turlar(firma_id, faol);
    CREATE INDEX IF NOT EXISTS idx_sheets_firma ON google_sheets(firma_id);
    CREATE INDEX IF NOT EXISTS idx_rasxod_scope ON rasxodlar(firma_id, masul_id, sana);
    CREATE INDEX IF NOT EXISTS idx_parvoz_user ON parvoz_eslatma(firma_id, masul_id, holat);
  `);

  runMigrations();
  bootstrapProductionDefaults();
}

function runMigrations() {
  const safeAlters = [
    `ALTER TABLE firmalar ADD COLUMN zichlik TEXT DEFAULT 'comfortable'`,
    `ALTER TABLE firmalar ADD COLUMN radius INTEGER DEFAULT 14`,
    `ALTER TABLE firmalar ADD COLUMN pochta_email TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN pochta_server TEXT DEFAULT 'imap.gmail.com'`,
    `ALTER TABLE firmalar ADD COLUMN pochta_smtp TEXT DEFAULT 'smtp.gmail.com'`,
    `ALTER TABLE firmalar ADD COLUMN pochta_pass_enc TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN pochta_last_sync TEXT DEFAULT ''`,
    `ALTER TABLE pochta_xatlari ADD COLUMN ext_uid TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN xodim_qoshish_ruxsat INTEGER DEFAULT 0`,
    `ALTER TABLE suhbatlar ADD COLUMN kelgan_vaqt TEXT DEFAULT ''`,
    `ALTER TABLE suhbatlar ADD COLUMN tg_phone TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN media_type TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN media_name TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN telegram_raqam TEXT DEFAULT ''`,
    `ALTER TABLE fayllar ADD COLUMN holat TEXT DEFAULT 'yuklangan'`,
    `ALTER TABLE fayllar ADD COLUMN orphaned_at TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN qarz_muddat TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN ig_token TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN wa_token TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN tg_kanal TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN fb_ads_id TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN fb_ads_token TEXT DEFAULT ''`,
    `ALTER TABLE support_messages ADD COLUMN media_url TEXT DEFAULT ''`,
    `ALTER TABLE support_messages ADD COLUMN media_type TEXT DEFAULT ''`,
    `ALTER TABLE support_messages ADD COLUMN media_name TEXT DEFAULT ''`,
    `ALTER TABLE support_messages ADD COLUMN edited_at TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN pochta_email TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN pochta_server TEXT DEFAULT 'imap.gmail.com'`,
    `ALTER TABLE users ADD COLUMN pochta_smtp TEXT DEFAULT 'smtp.gmail.com'`,
    `ALTER TABLE users ADD COLUMN pochta_pass_enc TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN pochta_last_sync TEXT DEFAULT ''`,
    `ALTER TABLE pochta_xatlari ADD COLUMN user_id INTEGER`,
    `ALTER TABLE mijozlar ADD COLUMN viloyat TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN mijoz_ism TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN mijoz_tel TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN mijoz_viloyat TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN rang2 TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN rang2 TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN tg_msg_id INTEGER`,
    `ALTER TABLE suhbatlar ADD COLUMN tg_username TEXT DEFAULT ''`,
    `ALTER TABLE suhbatlar ADD COLUMN tg_peer_phone TEXT DEFAULT ''`,
    `ALTER TABLE suhbatlar ADD COLUMN tg_last_synced_at TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN edited_at TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN reply_to_tg_id INTEGER`,
    `ALTER TABLE xabarlar ADD COLUMN reply_preview TEXT DEFAULT ''`,
    `ALTER TABLE xabarlar ADD COLUMN call_duration INTEGER DEFAULT 0`,
    `ALTER TABLE xabarlar ADD COLUMN call_video INTEGER DEFAULT 0`,
    `ALTER TABLE xabarlar ADD COLUMN call_status TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN avvalgi_json TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN tahrir_soni INTEGER DEFAULT 0`,
    `ALTER TABLE savdolar ADD COLUMN tahrir_vaqt TEXT DEFAULT ''`,
    `ALTER TABLE savdolar ADD COLUMN tahrir_kim_id INTEGER`,
    `ALTER TABLE rasxodlar ADD COLUMN avvalgi_json TEXT DEFAULT ''`,
    `ALTER TABLE rasxodlar ADD COLUMN tahrir_soni INTEGER DEFAULT 0`,
    `ALTER TABLE rasxodlar ADD COLUMN tahrir_vaqt TEXT DEFAULT ''`,
    `ALTER TABLE rasxodlar ADD COLUMN tahrir_kim_id INTEGER`,
    `CREATE INDEX IF NOT EXISTS idx_pochta_user ON pochta_xatlari(user_id, papka, vaqt)`,
    `CREATE INDEX IF NOT EXISTS idx_suhbatlar_owner ON suhbatlar(masul_id, kanal, oxirgi_vaqt)`,
    `CREATE INDEX IF NOT EXISTS idx_suhbatlar_firma_ext ON suhbatlar(firma_id, tashqi_id)`,
    `CREATE INDEX IF NOT EXISTS idx_xabarlar_suhbat_id ON xabarlar(suhbat_id, id)`,
    `CREATE INDEX IF NOT EXISTS idx_xabarlar_tg_msg ON xabarlar(suhbat_id, tg_msg_id)`,
    `CREATE INDEX IF NOT EXISTS idx_tg_actions_pending ON tg_actions(user_id, status, id)`,
  ];
  for (const sql of safeAlters) {
    try {
      db.exec(sql);
    } catch {
      // column or index already exists
    }
  }

  // Upgrade legacy firms from old $6 AI limit to $10/month budget safely (never lower higher custom limits)
  try {
    db.prepare(`UPDATE firmalar SET ai_limit = 10 WHERE ai_limit IS NULL OR ai_limit < 10`).run();
  } catch {
    // ignore on fresh db
  }

  // Safely migrate legacy owner-level mail settings (firma_id = 0) ONLY to the ega account (never to employees/firms)
  try {
    const owner = db
      .prepare(`SELECT id, pochta_email FROM users WHERE rol = 'ega' AND faol = 1 ORDER BY id ASC LIMIT 1`)
      .get() as { id: number; pochta_email: string } | undefined;
    if (owner && !String(owner.pochta_email || '').trim()) {
      const legacyRows = db
        .prepare(
          `SELECT kalit, qiymat FROM sozlamalar
           WHERE firma_id = 0 AND kalit IN ('pochta_email','pochta_server','pochta_smtp','pochta_pass_enc','pochta_last_sync')`
        )
        .all() as Array<{ kalit: string; qiymat: string }>;
      if (legacyRows.length > 0) {
        const m = new Map(legacyRows.map((r) => [r.kalit, String(r.qiymat || '')]));
        const legacyEmail = m.get('pochta_email') || '';
        if (legacyEmail) {
          db.prepare(
            `UPDATE users SET pochta_email = ?, pochta_server = ?, pochta_smtp = ?, pochta_pass_enc = ?, pochta_last_sync = ?
             WHERE id = ?`
          ).run(
            legacyEmail,
            m.get('pochta_server') || 'imap.gmail.com',
            m.get('pochta_smtp') || 'smtp.gmail.com',
            m.get('pochta_pass_enc') || '',
            m.get('pochta_last_sync') || '',
            owner.id
          );
          db.prepare(`UPDATE pochta_xatlari SET user_id = ? WHERE firma_id = 0 AND (user_id IS NULL OR user_id = 0)`).run(owner.id);
        }
      }
    }
  } catch {
    // ignore migration failure on fresh db
  }

  // Safely backfill users.telegram_raqam from telefon where empty and unique (no duplicate phone across accounts)
  const usersWithoutTgPhone = db
    .prepare(`SELECT id, telefon FROM users WHERE (telegram_raqam IS NULL OR telegram_raqam = '') AND telefon IS NOT NULL AND telefon != ''`)
    .all() as Array<{ id: number; telefon: string }>;
  if (usersWithoutTgPhone.length > 0) {
    const takenPhones = new Set(
      (db.prepare(`SELECT telegram_raqam FROM users WHERE telegram_raqam IS NOT NULL AND telegram_raqam != ''`).all() as Array<{ telegram_raqam: string }>)
        .map((r) => last9Digits(r.telegram_raqam))
        .filter((p) => p.length >= 9)
    );
    const updTg = db.prepare(`UPDATE users SET telegram_raqam = ? WHERE id = ?`);
    for (const u of usersWithoutTgPhone) {
      const p9 = last9Digits(u.telefon);
      if (p9.length >= 9 && !takenPhones.has(p9)) {
        updTg.run(u.telefon.trim(), u.id);
        takenPhones.add(p9);
      }
    }
  }

  // Migration safety (§7): existing closed deals with 0 payment rows get one migratsiya=1 payment
  // so no legacy closed deals appear as false debtors.
  const closedWithoutPayments = db
    .prepare(
      `SELECT s.id, s.firma_id, s.summa, s.muddat, s.yaratilgan
       FROM savdolar s
       LEFT JOIN tolovlar t ON t.savdo_id = s.id
       WHERE s.bosqich = 'yopildi' AND s.summa > 0 AND t.id IS NULL`
    )
    .all() as Array<{ id: number; firma_id: number; summa: number; muddat: string; yaratilgan: string }>;

  if (closedWithoutPayments.length > 0) {
    const ins = db.prepare(
      `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, migratsiya, yaratilgan)
       VALUES (?, ?, ?, ?, 'naqd', 'Legacy migration payment', 1, ?)`
    );
    for (const d of closedWithoutPayments) {
      ins.run(d.firma_id, d.id, d.summa, d.muddat || todayIso(), d.yaratilgan || nowIso());
    }
  }
}

function bootstrapProductionDefaults() {
  // Ensure base SaaS tariffs exist (reference catalog data, not demo records)
  const tarifCount = (db.prepare('SELECT COUNT(*) as c FROM tariflar').get() as { c: number }).c;
  if (tarifCount === 0) {
    const insTarif = db.prepare(
      `INSERT INTO tariflar (nom, narx_oy, xodim_limiti, xususiyatlar) VALUES (?, ?, ?, ?)`
    );
    insTarif.run('Start', 29, 5, 'Telegram bot, 6-line parser, Deals, Clients, PDF, Excel');
    insTarif.run('Pro', 69, 25, 'All Start features + Voice-to-deal, Portal, KPI, Auto reminders, AI assistant, Multi-channel inbox');
  }

  // Optional headless production bootstrap: if no users exist and ADMIN_LOGIN + ADMIN_PASSWORD (>= 8 chars) are provided in env, create the initial Owner (ega) account.
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const envLogin = (process.env.ADMIN_LOGIN || '').trim();
    const envPass = process.env.ADMIN_PASSWORD || '';
    if (envLogin && envPass.length >= 8) {
      const envName = (process.env.ADMIN_NAME || 'Platform Owner').trim();
      const envPhone = (process.env.ADMIN_PHONE || '').trim();
      db.prepare(
        `INSERT INTO users (firma_id, ism, login, parol, rol, token, tg_chat, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz)
         VALUES (NULL, ?, ?, ?, 'ega', ?, '', ?, 1, ?, 'uz', 0, 0)`
      ).run(envName, envLogin, bcrypt.hashSync(envPass, 10), randomToken(16), envPhone, nowIso());
    }
  }
}


