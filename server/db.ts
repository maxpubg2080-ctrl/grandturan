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
      wa_raqam TEXT DEFAULT '',
      logo TEXT DEFAULT '',
      pdf_shablon TEXT DEFAULT '',
      shartlar TEXT DEFAULT '',
      ai_limit REAL DEFAULT 6,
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
      hujjat_checklist TEXT DEFAULT 'Pasport,Viza,Sug''urta,Shartnoma'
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
      fayl_yol TEXT DEFAULT ''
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
      vaqt TEXT DEFAULT ''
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
  `);

  runMigrations();
  seedIfEmpty();
  ensureExtendedSeeds();
}

function runMigrations() {
  const safeAlters = [
    `ALTER TABLE firmalar ADD COLUMN zichlik TEXT DEFAULT 'comfortable'`,
    `ALTER TABLE firmalar ADD COLUMN radius INTEGER DEFAULT 14`,
    `ALTER TABLE firmalar ADD COLUMN pochta_email TEXT DEFAULT ''`,
    `ALTER TABLE firmalar ADD COLUMN pochta_server TEXT DEFAULT 'imap.gmail.com'`,
    `ALTER TABLE firmalar ADD COLUMN xodim_qoshish_ruxsat INTEGER DEFAULT 0`,
    `ALTER TABLE suhbatlar ADD COLUMN kelgan_vaqt TEXT DEFAULT ''`,
    `ALTER TABLE fayllar ADD COLUMN holat TEXT DEFAULT 'yuklangan'`,
    `ALTER TABLE fayllar ADD COLUMN orphaned_at TEXT DEFAULT ''`,
  ];
  for (const sql of safeAlters) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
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

function seedIfEmpty() {
  const count = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (count > 0) return;

  const now = nowIso();
  const today = todayIso();
  const hashAdmin = bcrypt.hashSync('admin123', 8);
  const hashDefault = bcrypt.hashSync('123456', 8);

  // Tariffs
  const insTarif = db.prepare(
    `INSERT INTO tariflar (nom, narx_oy, xodim_limiti, xususiyatlar) VALUES (?, ?, ?, ?)`
  );
  insTarif.run('Start', 29, 5, 'Telegram bot, 6-line parser, Deals, Clients, PDF, Excel');
  insTarif.run('Pro', 69, 25, 'All Start features + Voice-to-deal, Portal, KPI, Auto reminders, AI assistant, Multi-channel inbox');

  // Firms
  const insFirm = db.prepare(
    `INSERT INTO firmalar (nom, telefon, holat, yaratilgan, taklif_kod, ig_account, wa_raqam, shartlar, ai_limit, mavzu, rang, fon, fon_shaffoflik, fon_blur, til, portal_kun, eslatma_yoqilgan, tarif_id, obuna_holati, obuna_tugashi, hujjat_checklist)
     VALUES (?, ?, 'faol', ?, ?, ?, ?, ?, 6, 'light', ?, ?, 74, 0, 'uz', 30, 1, ?, 'faol', ?, ?)`
  );
  const f1 = Number(
    insFirm.run(
      'Grand Turan',
      '+998 71 200 11 22',
      now,
      'GTURAN2026',
      '17841400001',
      '10982340001',
      "To'lov shartnoma imzolangandan keyin 3 ish kuni ichida amalga oshiriladi. Bekor qilish shartlari aviakompaniya qoidalariga muvofiq.",
      '#1F5EFF',
      'horizon',
      2,
      addDaysIso(28),
      "Pasport,Viza,Sug'urta,Shartnoma"
    ).lastInsertRowid
  );
  const f2 = Number(
    insFirm.run(
      'Sheynaz Travel',
      '+998 71 245 88 99',
      now,
      'SHEYNAZ2026',
      '17841400002',
      '10982340002',
      'Payment due within 48 hours of booking confirmation.',
      '#0E9F6E',
      'none',
      1,
      addDaysIso(19),
      "Pasport,Viza,Sug'urta,Shartnoma"
    ).lastInsertRowid
  );

  // Users
  const insUser = db.prepare(
    `INSERT INTO users (firma_id, ism, login, parol, rol, token, tg_chat, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'uz', ?, ?)`
  );
  insUser.run(null, 'Platform Owner', 'admin', hashAdmin, 'ega', randomToken(12), '', '+998 90 000 00 01', now, 0, 0);
  const boss1 = Number(
    insUser.run(f1, 'Alisher Karimov', 'boshliq', hashDefault, 'boshliq', randomToken(12), '1001001', '+998 90 111 22 33', now, 3000, 12).lastInsertRowid
  );
  const emp1 = Number(
    insUser.run(f1, 'Shamsiddin Nurmatov', 'xodim1', hashDefault, 'xodim', randomToken(12), '1001002', '+998 90 222 33 44', now, 2000, 10).lastInsertRowid
  );
  const emp2 = Number(
    insUser.run(f1, 'Dilnoza Saidova', 'xodim2', hashDefault, 'xodim', randomToken(12), '1001003', '+998 90 333 44 55', now, 1800, 10).lastInsertRowid
  );
  const boss2 = Number(
    insUser.run(f2, 'Madina Yusupova', 'sheynaz_b', hashDefault, 'boshliq', randomToken(12), '2002001', '+998 93 444 55 66', now, 2500, 10).lastInsertRowid
  );
  const emp2_1 = Number(
    insUser.run(f2, 'Bekzod Rahimov', 'sheynaz_x', hashDefault, 'xodim', randomToken(12), '2002002', '+998 93 555 66 77', now, 1500, 8).lastInsertRowid
  );

  // Clients (8 total; 2 with birthdays today/upcoming)
  const insClient = db.prepare(
    `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, tugilgan_kun, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const todayMd = today.slice(5);
  const c1 = Number(insClient.run(f1, emp1, 'Fayzulloh Azhariy', '+998 90 555 12 34', '@Fayzulloh0505azhariy', 'Telegram', 'Guruhli sayohatlarga qiziqadi', `1992-${todayMd}`, now).lastInsertRowid);
  const c2 = Number(insClient.run(f1, emp1, 'Sardor Tursunov', '+998 91 345 67 89', '@sardor_t', 'Instagram', 'Sharm El-Sheikh VIP', '1988-05-14', now).lastInsertRowid);
  const c3 = Number(insClient.run(f1, emp1, 'Nilufar Hamidova', '+998 93 777 88 99', '@nilufar_h', 'WhatsApp', 'Oila bilan Dubai', '1995-09-03', now).lastInsertRowid);
  const c4 = Number(insClient.run(f1, boss1, 'Otabek Mirzayev', '+998 97 101 20 30', '@otabek_m', 'Telegram', 'Korporativ avia biletlar', `1985-${addDaysIso(2).slice(5)}`, now).lastInsertRowid);
  const c5 = Number(insClient.run(f1, boss1, 'Kamola Ergasheva', '+998 99 444 33 22', '@kamola_travel', 'Referral', 'Antalya yozgi paket', '1990-11-21', now).lastInsertRowid);
  const c6 = Number(insClient.run(f1, emp2, 'Javohir Alimov', '', '@javohir_a', 'Telegram', 'Telefon hali olinmagan', '', now).lastInsertRowid);
  const c7 = Number(insClient.run(f2, emp2_1, 'Gulnora Nazarova', '+998 90 888 77 66', '@gulnora_n', 'Instagram', 'Istanbul tur', '1993-02-17', now).lastInsertRowid);
  const c8 = Number(insClient.run(f2, boss2, 'Timur Sobirov', '+998 94 212 31 41', '@timur_s', 'Telegram', 'Maldiv asal oyi', '1991-07-08', now).lastInsertRowid);

  // Deals (8 across stages; 1 partially paid -> debtor)
  const insDeal = db.prepare(
    `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const d1 = Number(
    insDeal.run(f1, c1, emp1, 'TAS — SSH group', 'avia', 'Tashkent — Sharm El-Sheikh', 9, '@Fayzulloh0505azhariy', 1890, 1800, 'USD', 'yopildi', today, now, 1, 'bot', `gt_${randomToken(24)}`, addDaysIso(30), now).lastInsertRowid
  );
  const d2 = Number(
    insDeal.run(f1, c2, emp1, 'Sharm VIP 5*', 'tur', 'Sharm El-Sheikh Rixos', 4, '@sardor_t', 4200, 3650, 'USD', 'yopildi', addDaysIso(-4), addDaysIso(-4), 1, 'crm', `gt_${randomToken(24)}`, addDaysIso(26), `${addDaysIso(-6)} 11:20:00`).lastInsertRowid
  );
  const d3 = Number(
    insDeal.run(f1, c3, emp1, 'Dubai Family Tour', 'tur', 'Tashkent — Dubai', 3, '@nilufar_h', 2700, 2320, 'USD', 'taklif', addDaysIso(3), addDaysIso(-7), 0, 'crm', `gt_${randomToken(24)}`, addDaysIso(25), `${addDaysIso(-9)} 15:10:00`).lastInsertRowid
  );
  const d4 = Number(
    insDeal.run(f1, c4, boss1, 'Istanbul Corp Flights', 'avia', 'Tashkent — Istanbul', 6, '@otabek_m', 3100, 2760, 'USD', 'yopildi', addDaysIso(-12), addDaysIso(-10), 1, 'bot', `gt_${randomToken(24)}`, addDaysIso(20), `${addDaysIso(-14)} 09:40:00`).lastInsertRowid
  );
  const d5 = Number(
    insDeal.run(f1, c5, boss1, 'Antalya Early Booking', 'tur', 'Tashkent — Antalya', 2, '@kamola_travel', 1950, 1680, 'USD', 'jarayonda', addDaysIso(14), addDaysIso(-6), 0, 'crm', `gt_${randomToken(24)}`, addDaysIso(30), `${addDaysIso(-8)} 16:00:00`).lastInsertRowid
  );
  const d6 = Number(
    insDeal.run(f1, c6, emp2, 'UAE Visa Package', 'viza', 'Dubai 30-day eVisa', 2, '@javohir_a', 320, 210, 'USD', 'yangi', '', addDaysIso(-1), 0, 'tg', `gt_${randomToken(24)}`, addDaysIso(30), `${addDaysIso(-2)} 13:05:00`).lastInsertRowid
  );
  const d7 = Number(
    insDeal.run(f2, c7, emp2_1, 'Istanbul Weekend', 'tur', 'Tashkent — Istanbul', 2, '@gulnora_n', 1480, 1260, 'USD', 'yopildi', today, now, 1, 'crm', `gt_${randomToken(24)}`, addDaysIso(30), now).lastInsertRowid
  );
  const d8 = Number(
    insDeal.run(f2, c8, boss2, 'Maldives Resort', 'mehmonxona', 'Male — Sun Siyam', 2, '@timur_s', 5400, 4700, 'USD', 'taklif', addDaysIso(22), now, 0, 'crm', `gt_${randomToken(24)}`, addDaysIso(30), now).lastInsertRowid
  );

  // Installment payments (d2 is partially paid -> $1 700 debt!)
  const insPay = db.prepare(
    `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );
  const insCash = db.prepare(
    `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const p1 = Number(insPay.run(f1, d1, 1890, today, 'karta', "To'liq to'lov", emp1, now).lastInsertRowid);
  insCash.run(f1, 'kirim', 1890, `Savdo #${d1} — Tashkent — Sharm El-Sheikh`, d1, p1, emp1, today, now);

  const p2 = Number(insPay.run(f1, d2, 2500, addDaysIso(-4), 'bank', "Bo'lib to'lash 1-qism", emp1, `${addDaysIso(-4)} 12:00:00`).lastInsertRowid);
  insCash.run(f1, 'kirim', 2500, `Savdo #${d2} — Sharm El-Sheikh Rixos (1-qism)`, d2, p2, emp1, addDaysIso(-4), `${addDaysIso(-4)} 12:00:00`);

  const p3 = Number(insPay.run(f1, d4, 3100, addDaysIso(-10), 'bank', 'Korporativ shartnoma', boss1, `${addDaysIso(-10)} 14:00:00`).lastInsertRowid);
  insCash.run(f1, 'kirim', 3100, `Savdo #${d4} — Tashkent — Istanbul`, d4, p3, boss1, addDaysIso(-10), `${addDaysIso(-10)} 14:00:00`);

  const p4 = Number(insPay.run(f2, d7, 1480, today, 'naqd', "Naqd to'lov", emp2_1, now).lastInsertRowid);
  insCash.run(f2, 'kirim', 1480, `Savdo #${d7} — Tashkent — Istanbul`, d7, p4, emp2_1, today, now);

  // Manual expense row
  insCash.run(f1, 'chiqim', 280, 'Ofis ijara va aloqa xarajati', null, null, boss1, addDaysIso(-2), `${addDaysIso(-2)} 10:00:00`);

  // Tasks (4 total, 2 overdue)
  const insTask = db.prepare(
    `INSERT INTO vazifalar (firma_id, masul_id, mijoz_id, matn, muddat, bajarildi, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insTask.run(f1, emp1, c2, "Sardor Tursunovdan qolgan $1 700 to'lovni tasdiqlash", addDaysIso(-2), 0, now);
  insTask.run(f1, emp1, c3, 'Nilufar Hamidovaga Dubai mehmonxona variantlarini yuborish', addDaysIso(-1), 0, now);
  insTask.run(f1, boss1, c5, 'Kamola Ergasheva bilan Antalya sug‘urtasini tekshirish', addDaysIso(2), 0, now);
  insTask.run(f2, emp2_1, c7, 'Gulnora Nazarovaga voucher topshirish', today, 1, now);

  // Unified Inbox Chats (3 across Telegram, Instagram, WhatsApp)
  const insChat = db.prepare(
    `INSERT INTO suhbatlar (firma_id, mijoz_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, birinchi_javob_vaqt, oqilmagan, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insMsg = db.prepare(
    `INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, baho, ball, kanal)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const ch1 = Number(
    insChat.run(f1, c1, emp1, 'tg', 'tg:998905551234', 'Fayzulloh Azhariy', 'Rahmat, chiptalarni oldim! Bagaj necha kg edi?', now, `${today} 08:15:00`, `${today} 08:23:00`, 1, `${today} 08:15:00`).lastInsertRowid
  );
  insMsg.run(f1, ch1, 'mijoz', 'Assalomu alaykum, 19-dekabrga Sharmga 9 ta joy bormi?', 1, `${today} 08:15:00`, '', null, 'tg');
  insMsg.run(f1, ch1, 'xodim', 'Vaalaykum assalom! Ha, 9 ta joy mavjud. Netto $1 800, brutto $1 890 bo‘ladi.', 1, `${today} 08:23:00`, "BALL: 88\nTez va aniq javob berildi. Keyingi safar brutto narx bilan birga bagaj va transfer tafsilotini ham qo'shing.", 88, 'tg');
  insMsg.run(f1, ch1, 'mijoz', 'Rahmat, chiptalarni oldim! Bagaj necha kg edi?', 1, now, '', null, 'tg');

  const ch2 = Number(
    insChat.run(f1, c2, boss1, 'ig', 'ig:sardor_t', 'Sardor Tursunov', 'Salom, Sharm Rixos uchun narxlar qancha?', `${addDaysIso(-1)} 18:40:00`, `${addDaysIso(-1)} 18:40:00`, '', 2, `${addDaysIso(-1)} 18:40:00`).lastInsertRowid
  );
  insMsg.run(f1, ch2, 'mijoz', 'Salom, Sharm Rixos uchun narxlar qancha?', 1, `${addDaysIso(-1)} 18:40:00`, '', null, 'ig');

  const ch3 = Number(
    insChat.run(f1, c3, boss1, 'wa', 'wa:+998937778899', 'Nilufar Hamidova', 'Dubai vizasi necha kunda tayyor bo‘ladi?', `${today} 09:05:00`, `${today} 09:05:00`, `${today} 09:19:00`, 0, `${today} 09:05:00`).lastInsertRowid
  );
  insMsg.run(f1, ch3, 'mijoz', 'Dubai vizasi necha kunda tayyor bo‘ladi?', 1, `${today} 09:05:00`, '', null, 'wa');
  insMsg.run(f1, ch3, 'xodim', 'Odatda 3–5 ish kunida tayyor bo‘ladi. Pasport skanini yuborishingiz mumkin.', 1, `${today} 09:19:00`, 'BALL: 92\nAniq muddat va keyingi qadam ko‘rsatilgan.', 92, 'wa');

  // Firm 2 isolated chat
  const ch4 = Number(
    insChat.run(f2, c7, emp2_1, 'tg', 'tg:998908887766', 'Gulnora Nazarova', 'Istanbul uchish vaqti soat nechada?', now, now, '', 1, now).lastInsertRowid
  );
  insMsg.run(f2, ch4, 'mijoz', 'Istanbul uchish vaqti soat nechada?', 1, now, '', null, 'tg');

  // Files (2 seeded metadata records + placeholder physical files)
  const f1Dir = path.join(UPLOAD_DIR, `f${f1}`);
  fs.mkdirSync(f1Dir, { recursive: true });
  const sampleFile1 = path.join(f1Dir, 'sample-passport-1.txt');
  const sampleFile2 = path.join(f1Dir, 'sample-contract-1.txt');
  fs.writeFileSync(sampleFile1, 'GrandTuran CRM — Demo Passport Record for Fayzulloh Azhariy\n');
  fs.writeFileSync(sampleFile2, 'GrandTuran CRM — Demo Contract Record for Sharm El-Sheikh VIP\n');

  const insFile = db.prepare(
    `INSERT INTO fayllar (firma_id, mijoz_id, savdo_id, nom, tur, holat, yol, hajm, kim_id, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insFile.run(f1, c1, d1, 'Fayzulloh_Pasport.pdf', 'Pasport', 'tasdiqlangan', `f${f1}/sample-passport-1.txt`, 245760, emp1, now);
  insFile.run(f1, c2, d2, 'Rixos_Shartnoma.pdf', 'Shartnoma', 'yuklangan', `f${f1}/sample-contract-1.txt`, 512000, emp1, now);

  // Reminder rules & log
  const insRem = db.prepare(
    `INSERT INTO eslatmalar (firma_id, savdo_id, mijoz_id, tur, yuborilish, kanal, holat, matn, dedupe_key)
     VALUES (?, ?, ?, ?, ?, 'tg', 'kutilmoqda', ?, ?)`
  );
  insRem.run(f1, d3, c3, 'safar', `${today} 10:00:00`, 'Safarigizga 3 kun qoldi. Tashkent — Dubai. Menejer: Shamsiddin Nurmatov +998 90 222 33 44.', `safar:${d3}:${today}`);
  insRem.run(f1, d2, c2, 'qarz', `${today} 11:00:00`, "To'lov eslatmasi: $1 700, muddat o'tgan. Sharm El-Sheikh Rixos.", `qarz:${d2}:${today}`);

  // Reminder rule settings
  const insSet = db.prepare(`INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)`);
  insSet.run(f1, 'rule_trip_3d', '1');
  insSet.run(f1, 'rule_pay_due', '1');
  insSet.run(f1, 'rule_pay_overdue', '1');
  insSet.run(f1, 'rule_birthday', '1');
  insSet.run(f1, 'rule_debt_digest', '1');

  // Seed AI usage record so Settings -> AI chart looks grounded
  const currentMonth = today.slice(0, 7);
  db.prepare(
    `INSERT INTO ai_sarf (firma_id, oy, vazifa, provayder, model, tok_in, tok_out, usd, holat, vaqt)
     VALUES (?, ?, 'baho', 'gemini', 'gemini-helium', 420, 140, 0.0001, 'ok', ?)`
  ).run(f1, currentMonth, now);

  // Initial audit entries
  logAudit({
    firma_id: f1,
    kim_id: emp1,
    amal: 'create',
    jadval: 'savdolar',
    jadval_id: d1,
    yangi: { yonalish: 'Tashkent — Sharm El-Sheikh', summa: 1890, xarajat: 1800, odam: 9 },
    ip: '127.0.0.1',
  });
  logAudit({
    firma_id: f1,
    kim_id: emp1,
    amal: 'create',
    jadval: 'tolovlar',
    jadval_id: p2,
    yangi: { savdo_id: d2, summa: 2500, tur: 'bank' },
    ip: '127.0.0.1',
  });
}

function ensureExtendedSeeds() {
  const firstFirm = db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  if (!firstFirm) return;
  const f1 = firstFirm.id;
  const emp1 = (
    db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'xodim' ORDER BY id ASC LIMIT 1`).get(f1) as
      | { id: number }
      | undefined
  )?.id ?? null;

  // Default firm email address for Pochta view
  db.prepare(`UPDATE firmalar SET pochta_email = 'grandturanuz@gmail.com' WHERE id = ? AND (pochta_email IS NULL OR pochta_email = '')`).run(f1);

  const mailCount = (db.prepare(`SELECT COUNT(*) as c FROM pochta_xatlari`).get() as { c: number }).c;
  if (mailCount === 0) {
    const insMail = db.prepare(
      `INSERT INTO pochta_xatlari (firma_id, papka, kimdan, kimdan_ism, kimga, mavzu, matn, oqildi, biriktirma, vaqt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const today = todayIso();
    insMail.run(
      f1, 'inbox', 'noreply@uzairways.com', 'Noreply', 'grandturanuz@gmail.com',
      'Your transaction has been processed successfully',
      'Invoice: Your payment transaction for ticket order #22001320 ($680.00) has been processed successfully. Reference: UZ-994812.',
      0, '', `${today} 11:25`
    );
    insMail.run(
      f1, 'inbox', 'notify@itour.kz', 'Notify', 'grandturanuz@gmail.com',
      'Выписка — Бронь №BBZ8NP по заказу №22001320',
      'Уважаемый пользователь! Бронь №BBZ8NP по заказу №22001320 (CIT → SSH, VSV 5240 SCAT) выписана успешно. Маршрут-квитанция прикреплена.',
      1, '50000194_aviaticket.pdf', `${today} 10:42`
    );
    insMail.run(
      f1, 'inbox', 'robot@webonline.uz', 'Webonline', 'grandturanuz@gmail.com',
      'Новая заявка №757815 — Rixos Premium Belek',
      'Уважаемые коллеги! Поступила новая заявка №757815. Туроператор: Fun&Sun. Направление: Анталья, 7 ночей, AI. Подтвердите наличие мест.',
      0, '', `${today} 09:50`
    );
    insMail.run(
      f1, 'inbox', 'deals@trip.com', 'Trip.com', 'grandturanuz@gmail.com',
      'Перелет в г. Пекин и обратно за 608 USD',
      'Это цена, которую вы ждали — забронируйте билеты на прямые рейсы из г. Ташкент в Пекин (PEK) пока действуют спецтарифы.',
      0, '', `${today} 09:15`
    );
    insMail.run(
      f1, 'inbox', 'receipt@booking.com', 'Booking', 'grandturanuz@gmail.com',
      'Your Itinerary Receipt — Atlantis The Palm Dubai',
      'Confirmation #48129044. Check-in: 24 Dec 2026. Check-out: 30 Dec 2026. Room: Ocean King Deluxe. Guest: Fayzulloh Azhariy.',
      0, 'itinerary_48129044.pdf', `${today} 08:40`
    );
    insMail.run(
      f1, 'inbox', 'robot@kompastour.com', 'Robot', 'grandturanuz@gmail.com',
      'Сообщение по заявке 1791805. Тур: AE: ОАЭ (Tickets)',
      'По вашей заявке №1791805 добавлено обновление: ваучер на трансфер и страховка готовы к выгрузке в личном кабинете агентства.',
      0, '', '2026-12-18 18:20'
    );
    insMail.run(
      f1, 'inbox', 'noreply@flydubai.com', 'FlyDubai', 'grandturanuz@gmail.com',
      'Verification code to access agency portal',
      'Dear Partner, please use one-time verification code 492817 to sign in to your agency booking portal.',
      1, '', '2026-12-18 16:05'
    );
    insMail.run(
      f1, 'inbox', 'notify@itour.kz', 'Notify', 'grandturanuz@gmail.com',
      'Бронирование №QZSMTZ создано успешно',
      'Уважаемый агент! Бронь №QZSMTZ по заказу №22000747 (TAS → IST, TK 369) создана. Срок выкупа до 20.12.2026 18:00.',
      0, 'booking_QZSMTZ.pdf', '2026-12-18 14:12'
    );
    insMail.run(
      f1, 'sent', 'grandturanuz@gmail.com', 'Grand Turan', 'booking@rixos.com',
      'Confirm VIP transfer — Rixos Sharm El-Sheikh',
      'Hello team, please confirm private VIP airport transfer for 9 guests arriving on 22.12.2026 (flight VSV 5240).',
      1, '', '2026-12-18 12:30'
    );
    insMail.run(
      f1, 'sent', 'grandturanuz@gmail.com', 'Grand Turan', 'azhariy.client@mail.com',
      'Tijorat taklifi — Dubai 5★ (Atlantis)',
      'Assalomu alaykum! Siz so‘ragan Dubay yo‘nalishi bo‘yicha tijorat taklifi va PDF hujjat ilovada yuborildi.',
      1, 'GrandTuran-Proposal.pdf', '2026-12-17 17:45'
    );
  }

  const ticketCount = (db.prepare(`SELECT COUNT(*) as c FROM aviabiletlar`).get() as { c: number }).c;
  if (ticketCount === 0) {
    const insAvia = db.prepare(
      `INSERT INTO aviabiletlar (firma_id, masul_id, pnr, aviakompaniya, reys, qayerdan, qayerga, uchish_vaqt, qonish_vaqt, yulovchi, pasport, bagaj, klass, narx, xarajat, holat, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = nowIso();
    insAvia.run(f1, emp1, 'BBZ8NP', 'SCAT Airlines', 'VSV 5240', 'CIT (Shymkent)', 'SSH (Sharm El-Sheikh)', '2026-12-26 04:50', '2026-12-26 08:10', 'MIRZARAHMONOVA MUKHLISAKHON', 'FB 2777548', '23 kg', 'Economy', 390, 340, 'yozilgan', now);
    insAvia.run(f1, emp1, 'JP5UR9', 'FlyDubai', 'FZ 1942', 'TAS (Toshkent)', 'DXB (Dubay)', '2026-12-24 03:20', '2026-12-24 06:05', 'AZHARIY FAYZULLOH', 'AC 4812093', '20 kg', 'Economy', 460, 405, 'yozilgan', now);
    insAvia.run(f1, emp1, 'QZSMTZ', 'Turkish Airlines', 'TK 369', 'TAS (Toshkent)', 'IST (Istanbul)', '2026-12-28 08:55', '2026-12-28 12:15', 'KARIMOVA MADINA', 'FA 3091844', '30 kg', 'Economy', 540, 485, 'bron', now);
    insAvia.run(f1, emp1, 'HY281K', 'Uzbekistan Airways', 'HY 281', 'TAS (Toshkent)', 'AYT (Antalya)', '2026-12-30 07:10', '2026-12-30 10:30', 'RAXMATOV TEMUR', 'AB 7741209', '23 kg', 'Business', 890, 790, 'yozilgan', now);
    insAvia.run(f1, emp1, 'PEK608', 'Uzbekistan Airways', 'HY 505', 'TAS (Toshkent)', 'PEK (Pekin)', '2027-01-05 22:15', '2027-01-06 06:40', 'OLIMOVA ZARNIGOR', 'AC 1189021', '23 kg', 'Economy', 608, 550, 'bron', now);
    insAvia.run(f1, emp1, 'MOW114', 'Aeroflot', 'SU 1871', 'TAS (Toshkent)', 'SVO (Moskva)', '2026-12-21 04:10', '2026-12-21 06:50', 'NURALIYEV SARDOR', 'FA 8821041', '23 kg', 'Economy', 310, 290, 'bekor', now);
  }

  const deptCount = (db.prepare(`SELECT COUNT(*) as c FROM bolimlar`).get() as { c: number }).c;
  if (deptCount === 0) {
    const insDept = db.prepare(`INSERT INTO bolimlar (firma_id, nom, telegram_holat, instagram_holat, yaratilgan) VALUES (?, ?, ?, ?, ?)`);
    const now = nowIso();
    insDept.run(f1, 'AVIABILET', 'ulangan', 'ulanmagan', now);
    insDept.run(f1, 'TRAVEL', 'ulangan', 'ulangan', now);
    insDept.run(f1, 'VISA', 'ulanmagan', 'ulanmagan', now);
    insDept.run(f1, 'AVIA', 'ulanmagan', 'ulanmagan', now);
  }

  // Ensure default firm design accent matches the Grand Turan logo blue (#0146D1) on first migration
  try {
    db.prepare(`UPDATE firmalar SET rang = '#0146D1' WHERE rang = '#1F5EFF' OR rang = '#7C3AED' OR rang = ''`).run();
    db.prepare(`UPDATE users SET rang = '#0146D1' WHERE rang = '#1F5EFF' OR rang = '#7C3AED'`).run();
  } catch {
    // ignore
  }

  // Seed historical deals in Oct & Nov 2026 so Dashboard month selector has real past-month data
  const oldMonthDeals = (
    db.prepare(`SELECT COUNT(*) as c FROM savdolar WHERE yaratilgan LIKE '2026-11%' OR yaratilgan LIKE '2026-10%'`).get() as { c: number }
  ).c;
  if (oldMonthDeals === 0) {
    const insDeal = db.prepare(
      `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'yopildi', ?, ?, 1, ?, ?, '2027-01-31', ?)`
    );
    insDeal.run(f1, emp1, 'Tashkent — Dubai (Noyabr)', 'tur', 'Tashkent — Dubai 5★', 2, '@dilshod_n', 2100, 1740, '2026-11-18', '2026-11-18 14:20', 'telegram', randomToken(16), '2026-11-18 11:00');
    insDeal.run(f1, emp1, 'Tashkent — Istanbul (Noyabr)', 'avia', 'Tashkent — Istanbul RT', 4, '@malika_ist', 1680, 1460, '2026-11-09', '2026-11-09 16:45', 'crm', randomToken(16), '2026-11-09 09:30');
    insDeal.run(f1, emp1, 'Sharm El-Sheikh (Oktabr)', 'tur', 'Sharm El-Sheikh Rixos', 3, '@jasur_ssh', 3150, 2680, '2026-10-22', '2026-10-22 15:10', 'telegram', randomToken(16), '2026-10-22 10:15');
    insDeal.run(f1, emp1, 'Antalya (Oktabr)', 'tur', 'Antalya All Inclusive', 2, '@umid_ayt', 1920, 1650, '2026-10-12', '2026-10-12 13:05', 'bot', randomToken(16), '2026-10-12 08:40');
  }

  // Seed Archive Database (Arxiv baza) records
  const arxivCount = (db.prepare(`SELECT COUNT(*) as c FROM arxiv_yozuvlar`).get() as { c: number }).c;
  if (arxivCount === 0) {
    const bossRow = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'boshliq' LIMIT 1`).get(f1) as { id: number } | undefined;
    const emp2Row = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'xodim' ORDER BY id ASC LIMIT 1 OFFSET 1`).get(f1) as { id: number } | undefined;
    const bossId = bossRow?.id || emp1;
    const emp2Id = emp2Row?.id || emp1;
    const insArch = db.prepare(
      `INSERT INTO arxiv_yozuvlar (firma_id, masul_id, tur, manba_id, sarlavha, tafsilot, summa, foyda, valyuta, oy, data_json, arxiv_vaqt)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'USD', ?, ?, ?)`
    );
    insArch.run(
      f1, emp1, 'savdo',
      'Tashkent — Sharm El-Sheikh (Arxiv)',
      'Sardorbek Alimov · 4 kishi · Yopilgan paket',
      3840, 520, '2026-11',
      JSON.stringify({ yonalish: 'Tashkent — Sharm El-Sheikh', tur: 'tur', odam: 4, summa: 3840, xarajat: 3320, valyuta: 'USD', bosqich: 'yopildi', muddat: '2026-11-15', mijoz_tg: '@sardor_nov' }),
      '2026-11-30 23:50'
    );
    insArch.run(
      f1, emp2Id, 'savdo',
      'Tashkent — Dubai Marina 5★',
      'Kamila Rustamova · 2 kishi · To‘liq to‘langan',
      2450, 390, '2026-11',
      JSON.stringify({ yonalish: 'Tashkent — Dubai Marina 5★', tur: 'tur', odam: 2, summa: 2450, xarajat: 2060, valyuta: 'USD', bosqich: 'yopildi', muddat: '2026-11-24', mijoz_tg: '@kamila_dxb' }),
      '2026-11-30 23:55'
    );
    insArch.run(
      f1, emp1, 'mijoz',
      'Shuhrat Nematov',
      '+998 90 555 12 34 · @shuhrat_vip · VIP mijoz (2026-10)',
      0, 0, '2026-10',
      JSON.stringify({ ism: 'Shuhrat Nematov', telefon: '+998905551234', telegram: '@shuhrat_vip', manba: 'Telegram', izoh: 'Oktabr oyi arxivlangan VIP mijoz' }),
      '2026-10-31 19:20'
    );
    insArch.run(
      f1, emp2Id, 'savdo',
      'Tashkent — Kuala Lumpur',
      'Dilnoza Rahimova · 3 kishi · Yopilgan',
      2980, 410, '2026-10',
      JSON.stringify({ yonalish: 'Tashkent — Kuala Lumpur', tur: 'avia', odam: 3, summa: 2980, xarajat: 2570, valyuta: 'USD', bosqich: 'yopildi', muddat: '2026-10-19', mijoz_tg: '@dilnoza_kl' }),
      '2026-10-31 20:10'
    );
    insArch.run(
      f1, bossId, 'savdo',
      'Tashkent — Antalya Belek',
      'Bahrom Toshmatov · 5 kishi · Yozgi mavsum yakuni',
      5100, 680, '2026-09',
      JSON.stringify({ yonalish: 'Tashkent — Antalya Belek', tur: 'tur', odam: 5, summa: 5100, xarajat: 4420, valyuta: 'USD', bosqich: 'yopildi', muddat: '2026-09-21', mijoz_tg: '@bahrom_tr' }),
      '2026-09-30 22:00'
    );
  }

  // Seed one pending employee request awaiting Owner (ega) approval
  const reqCount = (db.prepare(`SELECT COUNT(*) as c FROM xodim_sorovlari`).get() as { c: number }).c;
  if (reqCount === 0) {
    const boss = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'boshliq' LIMIT 1`).get(f1) as { id: number } | undefined;
    db.prepare(
      `INSERT INTO xodim_sorovlari (firma_id, soragan_id, ism, login, parol_hash, telefon, rol, oylik_maqsad, bonus_foiz, holat, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, 'xodim', 1800, 10, 'kutilmoqda', ?)`
    ).run(f1, boss?.id || null, 'Jamshid Qodirov', 'jamshid_gt', bcrypt.hashSync('123456', 8), '+998 90 777 45 12', nowIso());
  }
}

