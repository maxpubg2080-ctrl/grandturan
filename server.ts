import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import ExcelJS from 'exceljs';
import 'dotenv/config';

import {
  addDaysIso,
  db,
  initDb,
  last9Digits,
  logAudit,
  nowIso,
  randomToken,
  todayIso,
  UPLOAD_DIR,
} from './server/db';
import { analyzeImageText, buildEditedChatReport, chatWithAssistant, getMonthlyUsage, runAiTask, synthesizeLessonSpeech, testAiProviders, transcribeVoiceAudio } from './server/ai';
import { generateProposalPdf } from './server/pdf';
import { buildSampleImportWorkbook, buildStyledWorkbook } from './server/excel';
import { buildUserKpiSummary, handleBotCallback, handleBotTextMessage, verifyTelegramInitData } from './server/bot';
import { broadcastToSubscribers, resolveTgBotToken, restartBotPolling, startBotPolling, syncBotMenuAndCommands, tgRouter, tgSendPlain } from './server/tg';
import { startWatchers } from './server/watch';
import { analyzeFirmMailFlightChanges } from './server/mail-ai';
import { canAccessRoute, isChatOwnedByUser, ownerViewScope, personalChatScope, Role, scopeSql } from './src/shared/scope';
import { Locale, normalizeLocale } from './src/shared/i18n-core';
import { rankKpis } from './src/shared/kpi';
import { isValidHex } from './src/shared/theme';
import { chatMediaPreview, classifyChatMedia, isSafeMediaFilename } from './src/shared/chat-media';
import {
  decryptMailSecret,
  encryptMailSecret,
  normalizeAppPassword,
  sendSmtpMail,
  syncImapInbox,
  testImapConnection,
} from './server/mail';

initDb();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.CRM_SECRET || 'grandturan-dev-session-secret-2026';

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(SESSION_SECRET));

// Safe file upload storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const CHAT_MEDIA_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'chat');
fs.mkdirSync(CHAT_MEDIA_DIR, { recursive: true });

const chatUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const BG_UPLOAD_DIR = path.join(UPLOAD_DIR, 'bg');
fs.mkdirSync(BG_UPLOAD_DIR, { recursive: true });
const bgUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, BG_UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.webm', '.mov', '.m4v'].includes(ext) ? ext : '.bin';
      const uid = Number((req as any).user?.id || 0);
      cb(null, `fon-u${uid}-${Date.now()}${safeExt}`);
    },
  }),
  limits: { fileSize: 40 * 1024 * 1024 },
});

// Load i18n JSON dictionaries from disk
const I18N_DICTS: Record<Locale, Record<string, string>> = {
  uz: JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'i18n/uz.json'), 'utf-8')),
  ru: JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'i18n/ru.json'), 'utf-8')),
  en: JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'i18n/en.json'), 'utf-8')),
};

interface AuthUser {
  id: number;
  firma_id: number | null;
  ism: string;
  login: string;
  rol: Role;
  token: string;
  tg_chat: string;
  telegram_raqam: string;
  telefon: string;
  faol: number;
  til: Locale;
  mavzu: string;
  rang: string;
  rang2?: string;
  fon: string;
  oylik_maqsad: number;
  bonus_foiz: number;
  avatar_url?: string;
}

interface FirmRow {
  id: number;
  nom: string;
  telefon: string;
  holat: string;
  taklif_kod: string;
  bot_token: string;
  sms_raqam: string;
  ig_account: string;
  wa_raqam: string;
  logo: string;
  shartlar: string;
  ai_limit: number;
  mavzu: string;
  rang: string;
  rang2?: string;
  fon: string;
  fon_shaffoflik: number;
  fon_blur: number;
  zichlik: string;
  radius: number;
  til: Locale;
  portal_kun: number;
  eslatma_yoqilgan: number;
  tarif_id: number;
  obuna_holati: string;
  obuna_tugashi: string;
  hujjat_checklist: string;
}

// Simple in-memory signed session store (also backed by cookie so reloads stay logged in)
interface SessionRecord {
  uid?: number;
  pendingUid?: number;
  createdAt: number;
  lastActive: number;
  ip: string;
  ua: string;
}

const SESSIONS = new Map<string, SessionRecord>();

function parseDeviceLabel(ua: string): string {
  const s = ua || '';
  const os = /Windows/i.test(s) ? 'Windows' : /Macintosh|Mac OS/i.test(s) ? 'macOS' : /iPhone|iPad/i.test(s) ? 'iPhone' : /Android/i.test(s) ? 'Android' : 'Linux';
  const br = /Edg\//i.test(s) ? 'Edge' : /Chrome\//i.test(s) ? 'Chrome' : /Safari\//i.test(s) && !/Chrome/i.test(s) ? 'Safari' : /Firefox\//i.test(s) ? 'Firefox' : 'Browser';
  return `${os} · ${br}`;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https');
}

function getSession(req: Request): { sid: string; data: SessionRecord } | null {
  const authHeader = String(req.headers.authorization || '');
  const bearerSid = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const querySid = typeof req.query.st === 'string' ? req.query.st.trim() : '';
  const cookieSid = (req.signedCookies?.gt_sid as string | undefined) || '';
  const sid = bearerSid || querySid || cookieSid;
  if (!sid) return null;
  const data = SESSIONS.get(sid);
  if (!data) return null;
  data.lastActive = Date.now();
  return { sid, data };
}

function createSession(req: Request, res: Response, payload: { uid?: number; pendingUid?: number }) {
  const sid = randomToken(32);
  const now = Date.now();
  SESSIONS.set(sid, {
    ...payload,
    createdAt: now,
    lastActive: now,
    ip: clientIp(req) || '127.0.0.1',
    ua: String(req.headers['user-agent'] || ''),
  });
  const secure = isHttpsRequest(req);
  res.cookie('gt_sid', sid, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    signed: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    ...(secure ? { partitioned: true } : {}),
  });
  return sid;
}

function loadUserById(id: number): AuthUser | null {
  const row = db
    .prepare(
      `SELECT id, firma_id, ism, login, rol, token, tg_chat, telegram_raqam, telefon, faol, til, mavzu, rang, COALESCE(rang2, '') as rang2, fon, oylik_maqsad, bonus_foiz, COALESCE(avatar_url, '') as avatar_url
       FROM users WHERE id = ?`
    )
    .get(id) as AuthUser | undefined;
  if (!row || !row.faol) return null;
  return { ...row, rang2: String(row.rang2 || ''), telegram_raqam: String(row.telegram_raqam || ''), avatar_url: String(row.avatar_url || ''), til: normalizeLocale(row.til) };
}

function findTelegramPhoneConflict(phone: string, excludeUserId?: number): { id: number; login: string } | undefined {
  const p9 = last9Digits(phone);
  if (p9.length < 9) return undefined;
  const rows = (
    excludeUserId
      ? db.prepare(`SELECT id, login, telegram_raqam, telefon FROM users WHERE id != ?`).all(excludeUserId)
      : db.prepare(`SELECT id, login, telegram_raqam, telefon FROM users`).all()
  ) as Array<{ id: number; login: string; telegram_raqam: string; telefon: string }>;
  return rows.find((u) => last9Digits(u.telegram_raqam) === p9 || last9Digits(u.telefon) === p9);
}

function loadFirm(firmaId: number | null): FirmRow | null {
  if (!firmaId) return null;
  const row = db.prepare(`SELECT * FROM firmalar WHERE id = ?`).get(firmaId) as FirmRow | undefined;
  if (!row) return null;
  return { ...row, til: normalizeLocale(row.til) };
}

function isFirmReadOnly(firm: FirmRow | null): boolean {
  if (!firm) return false;
  if (firm.obuna_holati === 'muddati_tugagan') return true;
  if (firm.obuna_tugashi && firm.obuna_tugashi < todayIso()) return true;
  return false;
}

function clientIp(req: Request): string {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}

// Rate limiter for public client portal (60 req / 10 min per IP)
const PORTAL_HITS = new Map<string, number[]>();
function checkPortalRate(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const hits = (PORTAL_HITS.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= 60) return false;
  hits.push(now);
  PORTAL_HITS.set(ip, hits);
  return true;
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const sess = getSession(req);
  if (!sess?.data.uid) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  const user = loadUserById(sess.data.uid);
  if (!user) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  (req as Request & { user: AuthUser; firm: FirmRow | null }).user = user;
  (req as Request & { user: AuthUser; firm: FirmRow | null }).firm = loadFirm(user.firma_id);
  next();
}

function requireWriteAllowed(req: Request, res: Response, next: NextFunction) {
  const { user, firm } = req as Request & { user: AuthUser; firm: FirmRow | null };
  if (user.rol !== 'ega' && isFirmReadOnly(firm)) {
    return res.status(403).json({ error: 'SUBSCRIPTION_EXPIRED' });
  }
  next();
}

function getReqUser(req: Request): { user: AuthUser; firm: FirmRow | null } {
  return {
    user: (req as Request & { user: AuthUser }).user,
    firm: (req as Request & { firm: FirmRow | null }).firm,
  };
}

function effectiveFirmId(user: AuthUser, reqFirmId?: unknown): number | null {
  if (user.rol === 'ega') {
    const parsed = Number(reqFirmId);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const first = db.prepare('SELECT id FROM firmalar ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
    return first?.id ?? null;
  }
  return user.firma_id;
}

// ---------------------------------------------------------------------------
// 1. PUBLIC: i18n, Dynamic PWA Manifest, Client Portal, Webhooks
// ---------------------------------------------------------------------------

app.get('/api/i18n', (_req, res) => {
  res.json(I18N_DICTS);
});

app.get('/manifest.json', (req, res) => {
  const sess = getSession(req);
  let themeColor = '#1F5EFF';
  if (sess?.data.uid) {
    const u = loadUserById(sess.data.uid);
    const f = loadFirm(u?.firma_id ?? null);
    themeColor = u?.rang || f?.rang || '#1F5EFF';
  }
  res.json({
    name: 'GrandTuran CRM',
    short_name: 'GrandTuran',
    start_url: '/',
    display: 'standalone',
    background_color: '#050A18',
    theme_color: themeColor,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  });
});

// Public tokenized Client Portal (§14) — NEVER exposes netto/cost or other deals
app.get('/api/portal/:token', (req, res) => {
  if (!checkPortalRate(clientIp(req))) {
    return res.status(429).json({ error: 'RATE_LIMIT' });
  }
  const token = String(req.params.token || '').trim();
  const deal = db
    .prepare(
      `SELECT id, firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, summa, valyuta, bosqich, muddat, portal_tugashi
       FROM savdolar WHERE portal_token = ?`
    )
    .get(token) as
    | {
        id: number;
        firma_id: number;
        mijoz_id: number;
        masul_id: number;
        nom: string;
        tur: string;
        yonalish: string;
        odam: number;
        summa: number;
        valyuta: string;
        bosqich: string;
        muddat: string;
        portal_tugashi: string;
      }
    | undefined;

  if (!deal) {
    return res.status(404).json({ error: 'EXPIRED_OR_INVALID' });
  }
  if (deal.portal_tugashi && deal.portal_tugashi < todayIso()) {
    return res.status(404).json({ error: 'EXPIRED_OR_INVALID' });
  }

  const firm = loadFirm(deal.firma_id);
  const client = db.prepare(`SELECT ism, telefon FROM mijozlar WHERE id = ? AND firma_id = ?`).get(deal.mijoz_id, deal.firma_id) as
    | { ism: string; telefon: string }
    | undefined;
  const manager = db.prepare(`SELECT ism, telefon FROM users WHERE id = ? AND firma_id = ?`).get(deal.masul_id, deal.firma_id) as
    | { ism: string; telefon: string }
    | undefined;
  const payments = db
    .prepare(`SELECT id, summa, sana, tur, izoh FROM tolovlar WHERE savdo_id = ? AND firma_id = ? ORDER BY sana ASC, id ASC`)
    .all(deal.id, deal.firma_id) as Array<{ id: number; summa: number; sana: string; tur: string; izoh: string }>;
  const files = db
    .prepare(`SELECT id, nom, tur, holat, hajm, yaratilgan FROM fayllar WHERE savdo_id = ? AND firma_id = ? AND (orphaned_at IS NULL OR orphaned_at = '')`)
    .all(deal.id, deal.firma_id) as Array<{ id: number; nom: string; tur: string; holat: string; hajm: number; yaratilgan: string }>;

  const paid = payments.reduce((sum, p) => sum + Number(p.summa || 0), 0);
  const debt = Math.max(0, Number(deal.summa || 0) - paid);
  const reqLang = normalizeLocale((req.query.til as string) || firm?.til || 'uz');

  const checklistItems = (firm?.hujjat_checklist || "Pasport,Viza,Sug'urta,Shartnoma")
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => {
      const matched = files.find((f) => f.tur.toLowerCase() === label.toLowerCase());
      return {
        label,
        status: matched ? matched.holat : 'missing',
        file: matched ? { id: matched.id, nom: matched.nom, hajm: matched.hajm } : null,
      };
    });

  // Strict whitelist — NO xarajat/netto, NO private notes, NO other deals/clients
  res.json({
    locale: reqLang,
    firm: {
      name: firm?.nom || 'GrandTuran CRM',
      phone: firm?.telefon || '',
      accent: firm?.rang || '#1F5EFF',
    },
    deal: {
      id: deal.id,
      docNumber: `GT-${String(deal.id).padStart(5, '0')}`,
      type: deal.tur,
      route: deal.yonalish,
      date: deal.muddat,
      pax: deal.odam,
      total: deal.summa,
      paid,
      debt,
      currency: deal.valyuta,
      stage: deal.bosqich,
    },
    client: {
      name: client?.ism || '—',
      phone: client?.telefon || '',
    },
    manager: {
      name: manager?.ism || '—',
      phone: manager?.telefon || '',
    },
    payments,
    checklist: checklistItems,
  });
});

app.get('/api/portal/:token/pdf', async (req, res) => {
  if (!checkPortalRate(clientIp(req))) return res.status(429).send('Rate limit');
  const token = String(req.params.token || '');
  const deal = db
    .prepare(`SELECT * FROM savdolar WHERE portal_token = ?`)
    .get(token) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).send('Not found');
  const firm = loadFirm(Number(deal.firma_id));
  const client = db.prepare(`SELECT ism, telefon FROM mijozlar WHERE id = ?`).get(Number(deal.mijoz_id)) as { ism: string; telefon: string } | undefined;
  const manager = db.prepare(`SELECT ism, telefon FROM users WHERE id = ?`).get(Number(deal.masul_id)) as { ism: string; telefon: string } | undefined;
  const paidRow = db.prepare(`SELECT COALESCE(SUM(summa),0) as p FROM tolovlar WHERE savdo_id = ?`).get(Number(deal.id)) as { p: number };
  const locale = normalizeLocale((req.query.til as string) || firm?.til || 'uz');

  const pdf = await generateProposalPdf({
    id: Number(deal.id),
    firmName: firm?.nom || 'GrandTuran',
    firmPhone: firm?.telefon || '',
    accentHex: firm?.rang || '#1F5EFF',
    clientName: client?.ism || '',
    clientPhone: client?.telefon || '',
    dealType: String(deal.tur),
    route: String(deal.yonalish),
    travelDate: String(deal.muddat || ''),
    pax: Number(deal.odam || 1),
    price: Number(deal.summa || 0),
    currency: String(deal.valyuta || 'USD'),
    paid: paidRow.p,
    debt: Math.max(0, Number(deal.summa || 0) - paidRow.p),
    terms: firm?.shartlar || '',
    managerName: manager?.ism || '',
    managerPhone: manager?.telefon || '',
    locale,
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="GT-${String(deal.id).padStart(5, '0')}.pdf"`);
  res.send(pdf);
});

app.get('/api/portal/:token/file/:fileId', (req, res) => {
  const token = String(req.params.token || '');
  const fileId = Number(req.params.fileId);
  const deal = db.prepare(`SELECT id, firma_id FROM savdolar WHERE portal_token = ?`).get(token) as { id: number; firma_id: number } | undefined;
  if (!deal) return res.status(404).send('Not found');
  const file = db.prepare(`SELECT * FROM fayllar WHERE id = ? AND savdo_id = ? AND firma_id = ?`).get(fileId, deal.id, deal.firma_id) as
    | { yol: string; nom: string }
    | undefined;
  if (!file) return res.status(404).send('Not found');
  const abs = path.resolve(UPLOAD_DIR, file.yol);
  if (!abs.startsWith(UPLOAD_DIR) || !fs.existsSync(abs)) return res.status(404).send('Missing file');
  res.download(abs, file.nom);
});

app.use('/api/tg', tgRouter);

// Instagram & WhatsApp webhooks (§13)
app.get('/api/instagram/webhook', (req, res) => {
  const verify = process.env.IG_VERIFY || 'gtcrm-verify';
  if (req.query['hub.verify_token'] === verify) {
    return res.status(200).send(String(req.query['hub.challenge'] || ''));
  }
  res.status(403).send('Forbidden');
});

app.post('/api/instagram/webhook', (req, res) => {
  try {
    const entries = (req.body?.entry || []) as Array<{ id?: string; messaging?: Array<{ sender?: { id?: string }; message?: { text?: string } }> }>;
    for (const entry of entries) {
      const entryId = String(entry.id || '').trim();
      const cleanEntry = entryId.replace(/^@/, '').toLowerCase();
      const allFirms = db
        .prepare(`SELECT id, ig_account, ig_token FROM firmalar WHERE COALESCE(ig_account, '') != '' OR COALESCE(ig_token, '') != ''`)
        .all() as Array<{ id: number; ig_account?: string; ig_token?: string }>;
      let firm = allFirms.find((f) => {
        const acc = String(f.ig_account || '').trim().replace(/^@/, '').toLowerCase();
        return acc && (acc === cleanEntry || (cleanEntry && acc.includes(cleanEntry)));
      });
      if (!firm && allFirms.length === 1) firm = allFirms[0];
      if (!firm) {
        const fallback = db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
        if (!fallback) continue;
        const ownerIg = db.prepare(`SELECT qiymat FROM sozlamalar WHERE firma_id = 0 AND kalit = 'ig_account'`).get() as { qiymat?: string } | undefined;
        if (!ownerIg?.qiymat) continue;
        firm = { id: fallback.id };
      }
      const boss = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'boshliq' LIMIT 1`).get(firm.id) as { id: number } | undefined;
      for (const m of entry.messaging || []) {
        const sender = m.sender?.id || 'unknown';
        const text = m.message?.text || '';
        if (!text) continue;
        const ext = `ig:${sender}`;
        const now = nowIso();
        let chat = db.prepare(`SELECT id FROM suhbatlar WHERE firma_id = ? AND tashqi_id = ?`).get(firm.id, ext) as { id: number } | undefined;
        if (!chat) {
          const r = db
            .prepare(
              `INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan)
               VALUES (?, ?, 'ig', ?, ?, ?, ?, ?, 1, ?)`
            )
            .run(firm.id, boss?.id ?? null, ext, `IG ${sender}`, text.slice(0, 120), now, now, now);
          chat = { id: Number(r.lastInsertRowid) };
        } else {
          db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, oqilmagan = oqilmagan + 1 WHERE id = ?`).run(text.slice(0, 120), now, chat.id);
        }
        db.prepare(`INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?, ?, 'mijoz', ?, 1, ?, 'ig')`).run(
          firm.id,
          chat.id,
          text,
          now
        );
      }
    }
  } catch (err) {
    console.error('[ig webhook]', err);
  }
  res.json({ ok: true });
});

app.get('/api/whatsapp/webhook', (req, res) => {
  const verify = process.env.WA_VERIFY || 'gtcrm-wa-verify';
  if (req.query['hub.verify_token'] === verify) {
    return res.status(200).send(String(req.query['hub.challenge'] || ''));
  }
  res.status(403).send('Forbidden');
});

app.post('/api/whatsapp/webhook', (req, res) => {
  try {
    const entries = (req.body?.entry || []) as Array<{
      changes?: Array<{
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: Array<{ from?: string; text?: { body?: string } }>;
        };
      }>;
    }>;
    for (const entry of entries) {
      for (const ch of entry.changes || []) {
        const phoneId = String(ch.value?.metadata?.phone_number_id || '').trim();
        const displayPhone = String((ch.value?.metadata as { display_phone_number?: string } | undefined)?.display_phone_number || '').trim();
        const rawDigits = (phoneId || displayPhone).replace(/\D/g, '');
        const last9 = rawDigits.length >= 9 ? rawDigits.slice(-9) : rawDigits;
        const displayLast9 = displayPhone.replace(/\D/g, '').slice(-9);
        const allFirms = db
          .prepare(`SELECT id, wa_raqam, wa_token FROM firmalar WHERE COALESCE(wa_raqam, '') != '' OR COALESCE(wa_token, '') != ''`)
          .all() as Array<{ id: number; wa_raqam?: string; wa_token?: string }>;
        let firm = allFirms.find((f) => {
          const saved = String(f.wa_raqam || '').trim();
          const savedDigits = saved.replace(/\D/g, '');
          const savedLast9 = savedDigits.length >= 9 ? savedDigits.slice(-9) : savedDigits;
          return (
            (phoneId && saved === phoneId) ||
            (rawDigits && savedDigits === rawDigits) ||
            (last9 && savedLast9 === last9) ||
            (displayLast9 && savedLast9 === displayLast9)
          );
        });
        if (!firm && allFirms.length === 1) firm = allFirms[0];
        if (!firm) {
          const fallback = db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
          if (!fallback) continue;
          const ownerWa = db.prepare(`SELECT qiymat FROM sozlamalar WHERE firma_id = 0 AND kalit = 'wa_raqam'`).get() as { qiymat?: string } | undefined;
          if (!ownerWa?.qiymat) continue;
          firm = { id: fallback.id };
        }
        const boss = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND rol = 'boshliq' LIMIT 1`).get(firm.id) as { id: number } | undefined;
        for (const msg of ch.value?.messages || []) {
          const from = msg.from || 'unknown';
          const text = msg.text?.body || '';
          if (!text) continue;
          const ext = `wa:${from}`;
          const now = nowIso();
          let chat = db.prepare(`SELECT id FROM suhbatlar WHERE firma_id = ? AND tashqi_id = ?`).get(firm.id, ext) as { id: number } | undefined;
          if (!chat) {
            const r = db
              .prepare(
                `INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan)
                 VALUES (?, ?, 'wa', ?, ?, ?, ?, ?, 1, ?)`
              )
              .run(firm.id, boss?.id ?? null, ext, `WA +${from}`, text.slice(0, 120), now, now, now);
            chat = { id: Number(r.lastInsertRowid) };
          } else {
            db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, oqilmagan = oqilmagan + 1 WHERE id = ?`).run(text.slice(0, 120), now, chat.id);
          }
          db.prepare(`INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?, ?, 'mijoz', ?, 1, ?, 'wa')`).run(
            firm.id,
            chat.id,
            text,
            now
          );
        }
      }
    }
  } catch (err) {
    console.error('[wa webhook]', err);
  }
  res.json({ ok: true });
});

// Payme JSON-RPC webhook (§20)
app.post('/api/payme', (req, res) => {
  const { id, method, params } = req.body || {};
  const firmaId = Number(params?.account?.firma_id || 0);
  const amountTiyin = Number(params?.amount || 0);
  const txId = String(params?.id || '');

  if (method === 'CheckPerformTransaction') {
    const firm = db.prepare(`SELECT id FROM firmalar WHERE id = ?`).get(firmaId);
    if (!firm || amountTiyin <= 0) {
      return res.json({ id, error: { code: -31050, message: 'Firm not found or invalid amount' } });
    }
    return res.json({ id, result: { allow: true } });
  }

  if (method === 'CreateTransaction' || method === 'PerformTransaction') {
    if (!txId || !firmaId) {
      return res.json({ id, error: { code: -31003, message: 'Invalid params' } });
    }
    const existing = db.prepare(`SELECT * FROM tranzaksiyalar WHERE tashqi_id = ?`).get(txId) as { holat: string; summa: number } | undefined;
    if (method === 'PerformTransaction') {
      if (!existing) {
        db.prepare(`INSERT INTO tranzaksiyalar (firma_id, provayder, tashqi_id, summa, holat, vaqt, javob) VALUES (?, 'payme', ?, ?, 'bajarildi', ?, 'ok')`).run(
          firmaId,
          txId,
          amountTiyin / 100,
          nowIso()
        );
        const firm = db.prepare(`SELECT obuna_tugashi FROM firmalar WHERE id = ?`).get(firmaId) as { obuna_tugashi: string } | undefined;
        const base = firm?.obuna_tugashi && firm.obuna_tugashi > todayIso() ? new Date(firm.obuna_tugashi) : new Date();
        db.prepare(`UPDATE firmalar SET obuna_holati = 'faol', obuna_tugashi = ? WHERE id = ?`).run(addDaysIso(30, base), firmaId);
        logAudit({ firma_id: firmaId, kim_id: null, amal: 'update', jadval: 'firmalar', jadval_id: firmaId, yangi: { provayder: 'payme', txId } });
      } else if (existing.holat !== 'bajarildi') {
        db.prepare(`UPDATE tranzaksiyalar SET holat = 'bajarildi' WHERE tashqi_id = ?`).run(txId);
        const firm = db.prepare(`SELECT obuna_tugashi FROM firmalar WHERE id = ?`).get(firmaId) as { obuna_tugashi: string } | undefined;
        const base = firm?.obuna_tugashi && firm.obuna_tugashi > todayIso() ? new Date(firm.obuna_tugashi) : new Date();
        db.prepare(`UPDATE firmalar SET obuna_holati = 'faol', obuna_tugashi = ? WHERE id = ?`).run(addDaysIso(30, base), firmaId);
      }
      return res.json({ id, result: { transaction: txId, perform_time: Date.now(), state: 2 } });
    }
    if (!existing) {
      db.prepare(`INSERT INTO tranzaksiyalar (firma_id, provayder, tashqi_id, summa, holat, vaqt, javob) VALUES (?, 'payme', ?, ?, 'kutilmoqda', ?, 'created')`).run(
        firmaId,
        txId,
        amountTiyin / 100,
        nowIso()
      );
    }
    return res.json({ id, result: { create_time: Date.now(), transaction: txId, state: 1 } });
  }

  res.json({ id, result: { ok: true } });
});

// Click webhook (§20)
app.post('/api/click', (req, res) => {
  const { click_trans_id, merchant_trans_id, amount, action, sign_string } = req.body || {};
  const firmaId = Number(merchant_trans_id || 0);
  if (Number(action) === 0) {
    return res.json({ click_trans_id, merchant_trans_id, merchant_prepare_id: firmaId, error: 0, error_note: 'Success' });
  }
  if (Number(action) === 1 && firmaId > 0) {
    const txId = `click_${click_trans_id || Date.now()}`;
    const exists = db.prepare(`SELECT id FROM tranzaksiyalar WHERE tashqi_id = ?`).get(txId);
    if (!exists) {
      db.prepare(`INSERT INTO tranzaksiyalar (firma_id, provayder, tashqi_id, summa, holat, vaqt, javob) VALUES (?, 'click', ?, ?, 'bajarildi', ?, ?)`).run(
        firmaId,
        txId,
        Number(amount || 0),
        nowIso(),
        String(sign_string || '').slice(0, 32)
      );
      const firm = db.prepare(`SELECT obuna_tugashi FROM firmalar WHERE id = ?`).get(firmaId) as { obuna_tugashi: string } | undefined;
      const base = firm?.obuna_tugashi && firm.obuna_tugashi > todayIso() ? new Date(firm.obuna_tugashi) : new Date();
      db.prepare(`UPDATE firmalar SET obuna_holati = 'faol', obuna_tugashi = ? WHERE id = ?`).run(addDaysIso(30, base), firmaId);
    }
    return res.json({ click_trans_id, merchant_trans_id, merchant_confirm_id: firmaId, error: 0, error_note: 'Success' });
  }
  res.json({ error: -8, error_note: 'Error in request' });
});

// ---------------------------------------------------------------------------
// 2. AUTHENTICATION (§6 + §22 Telegram Mini App)
// ---------------------------------------------------------------------------

app.get('/api/auth/me', (req, res) => {
  const sess = getSession(req);
  if (sess?.data.pendingUid && !sess.data.uid) {
    const pending = loadUserById(sess.data.pendingUid);
    return res.json({ authenticated: false, pending2fa: Boolean(pending), pendingLogin: pending?.login || '' });
  }
  if (!sess?.data.uid) return res.json({ authenticated: false, pending2fa: false });
  const user = loadUserById(sess.data.uid);
  if (!user) return res.json({ authenticated: false, pending2fa: false });
  const firm = loadFirm(user.firma_id);
  res.json({
    authenticated: true,
    user,
    firm,
    readOnly: user.rol !== 'ega' && isFirmReadOnly(firm),
  });
});

app.get('/api/auth/setup-status', (_req, res) => {
  const count = (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
  res.json({ needsSetup: count === 0 });
});

app.post('/api/auth/setup', (req, res) => {
  const count = (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
  if (count > 0) return res.status(409).json({ error: 'ALREADY_INITIALIZED' });

  const ism = String(req.body?.ism || '').trim();
  const login = String(req.body?.login || '').trim();
  const password = String(req.body?.password || '');
  const telefon = String(req.body?.telefon || '').trim();

  if (!ism || !login || !password) return res.status(400).json({ error: 'VALIDATION' });
  if (password.length < 8) return res.status(400).json({ error: 'PASSWORD_TOO_SHORT' });

  const exists = db.prepare(`SELECT id FROM users WHERE login = ?`).get(login);
  if (exists) return res.status(409).json({ error: 'LOGIN_TAKEN' });

  const hash = bcrypt.hashSync(password, 10);
  const r = db
    .prepare(
      `INSERT INTO users (firma_id, ism, login, parol, rol, token, tg_chat, telefon, faol, yaratilgan, til, mavzu, rang, fon, oylik_maqsad, bonus_foiz)
       VALUES (NULL, ?, ?, ?, 'ega', ?, '', ?, 1, ?, 'uz', 'fazo', '#0146D1', 'horizon', 0, 0)`
    )
    .run(ism, login, hash, randomToken(12), telefon, nowIso());
  const uid = Number(r.lastInsertRowid);
  logAudit({ firma_id: null, kim_id: uid, amal: 'owner_setup', jadval: 'users', jadval_id: uid, yangi: { login }, ip: clientIp(req) });

  const sid = createSession(req, res, { uid });
  const user = loadUserById(uid);
  res.status(201).json({
    authenticated: true,
    sessionToken: sid,
    user,
    firm: null,
    readOnly: false,
  });
});

function resolveBotTokenForUser(firm: FirmRow | null): string {
  if (firm?.bot_token) return firm.bot_token;
  if (process.env.BOT_TOKEN) return process.env.BOT_TOKEN;
  const first = db.prepare(`SELECT bot_token FROM firmalar WHERE TRIM(COALESCE(bot_token,'')) != '' ORDER BY id ASC LIMIT 1`).get() as
    | { bot_token: string }
    | undefined;
  return first?.bot_token || '';
}

const botUsernameCache = new Map<string, { username: string; exp: number }>();
async function resolveBotUsername(botToken: string): Promise<string> {
  if (!botToken) return '';
  const hash = crypto.createHash('sha256').update(botToken).digest('hex').slice(0, 16);
  const cached = botUsernameCache.get(hash);
  if (cached && cached.exp > Date.now()) return cached.username;
  try {
    const r = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const data = (await r.json().catch(() => null)) as { ok?: boolean; result?: { username?: string } } | null;
    const username = data?.ok ? String(data.result?.username || '') : '';
    botUsernameCache.set(hash, { username, exp: Date.now() + 10 * 60 * 1000 });
    return username;
  } catch {
    return '';
  }
}

function readTelegramSessions(): Array<{
  firmaId: number;
  userId: number;
  file: string;
  phone: string;
  name: string;
  username: string;
  tgUserId: string;
  updatedAt: string;
}> {
  const sessDir = path.resolve(process.cwd(), 'sessions');
  if (!fs.existsSync(sessDir)) return [];
  const results: Array<{
    firmaId: number;
    userId: number;
    file: string;
    phone: string;
    name: string;
    username: string;
    tgUserId: string;
    updatedAt: string;
  }> = [];
  for (const name of fs.readdirSync(sessDir)) {
    const m = name.match(/^(\d+)_(\d+)\.session$/);
    if (!m) continue;
    const firmaId = Number(m[1]);
    const userId = Number(m[2]);
    let phone = '';
    let displayName = '';
    let username = '';
    let tgUserId = '';
    let updatedAt = '';
    const metaPath = path.join(sessDir, `${firmaId}_${userId}.json`);
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
        phone = String(meta.phone || '');
        displayName = String(meta.name || '');
        username = String(meta.username || '');
        tgUserId = String(meta.tg_user_id || '');
        updatedAt = String(meta.updated_at || '');
      } catch {
        // ignore broken metadata
      }
    }
    results.push({ firmaId, userId, file: name, phone, name: displayName, username, tgUserId, updatedAt });
  }
  return results.sort((a, b) => a.firmaId - b.firmaId || a.userId - b.userId);
}

app.post('/api/auth/login', (req, res) => {
  const { login, password } = req.body || {};
  const row = db.prepare(`SELECT * FROM users WHERE login = ?`).get(String(login || '').trim()) as
    | (AuthUser & { parol: string })
    | undefined;
  if (!row || !bcrypt.compareSync(String(password || ''), row.parol)) {
    return res.status(401).json({ error: 'auth.invalid_credentials' });
  }
  if (!row.faol) {
    return res.status(403).json({ error: 'auth.user_inactive' });
  }

  const firm = loadFirm(row.firma_id);
  const botToken = resolveBotTokenForUser(firm);
  const effectivePhone = String(row.telegram_raqam || row.telefon || '').trim();
  const hasEskiz = Boolean(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD && effectivePhone);
  const hasTgBot = Boolean(botToken && row.tg_chat);
  // Only require 2FA when THIS specific user actually has a working delivery channel
  const has2faChannel = hasTgBot || hasEskiz;

  if (!has2faChannel) {
    const sid = createSession(req, res, { uid: row.id });
    const user = loadUserById(row.id);
    return res.json({
      authenticated: true,
      sessionToken: sid,
      user,
      firm,
      readOnly: user?.rol !== 'ega' && isFirmReadOnly(firm),
    });
  }

  const sid = createSession(req, res, { pendingUid: row.id });
  res.json({
    authenticated: false,
    pending2fa: true,
    sessionToken: sid,
    maskedPhone: effectivePhone ? `***${effectivePhone.slice(-4)}` : '',
  });
});

let eskizTokenCache: { token: string; exp: number } | null = null;
async function sendEskizSms(phone: string, message: string): Promise<boolean> {
  const email = (process.env.ESKIZ_EMAIL || '').trim();
  const password = (process.env.ESKIZ_PASSWORD || '').trim();
  const digits = String(phone || '').replace(/\D/g, '');
  if (!email || !password || digits.length < 9) return false;
  const mobile = digits.length === 9 ? `998${digits}` : digits;

  try {
    let token = eskizTokenCache && eskizTokenCache.exp > Date.now() ? eskizTokenCache.token : '';
    if (!token) {
      const fd = new FormData();
      fd.append('email', email);
      fd.append('password', password);
      const authRes = await fetch('https://notify.eskiz.uz/api/auth/login', { method: 'POST', body: fd });
      const authData = (await authRes.json().catch(() => null)) as { data?: { token?: string } } | null;
      token = String(authData?.data?.token || '');
      if (!token) return false;
      eskizTokenCache = { token, exp: Date.now() + 20 * 24 * 60 * 60 * 1000 };
    }

    const smsFd = new FormData();
    smsFd.append('mobile_phone', mobile);
    smsFd.append('message', message);
    smsFd.append('from', process.env.ESKIZ_FROM || '4546');
    const smsRes = await fetch('https://notify.eskiz.uz/api/message/sms/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: smsFd,
    });
    if (smsRes.status === 401) {
      eskizTokenCache = null;
      return false;
    }
    return smsRes.ok;
  } catch (err) {
    console.error('[eskiz sms]', err instanceof Error ? err.message : String(err));
    return false;
  }
}

app.post('/api/auth/2fa/send', async (req, res) => {
  const sess = getSession(req);
  if (!sess?.data.pendingUid) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const user = loadUserById(sess.data.pendingUid);
  if (!user) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const inputLast9 = last9Digits(req.body?.phone);
  if (inputLast9.length < 9) {
    return res.status(400).json({ error: 'auth.phone_mismatch' });
  }

  const savedPhone = String(user.telegram_raqam || user.telefon || '').trim();
  const userLast9 = last9Digits(savedPhone);
  if (userLast9 && userLast9 !== inputLast9) {
    return res.status(400).json({ error: 'auth.phone_mismatch' });
  }

  const allUsers = db.prepare(`SELECT id, telefon, telegram_raqam FROM users WHERE id != ?`).all(user.id) as Array<{
    id: number;
    telefon: string;
    telegram_raqam: string;
  }>;
  const conflict = allUsers.find(
    (u) => last9Digits(u.telefon) === inputLast9 || last9Digits(u.telegram_raqam) === inputLast9
  );
  if (conflict) {
    return res.status(400).json({ error: 'auth.phone_taken' });
  }

  const targetPhone = userLast9 ? savedPhone : String(req.body.phone).trim();
  if (!user.telefon) {
    db.prepare(`UPDATE users SET telefon = ? WHERE id = ?`).run(targetPhone, user.id);
  }

  const code = String(crypto.randomInt(100000, 999999));
  db.prepare(`UPDATE users SET kod = ?, kod_vaqt = ? WHERE id = ?`).run(code, nowIso(), user.id);

  let tgOk = false;
  let smsOk = false;
  const firm = loadFirm(user.firma_id);
  const botToken = resolveBotTokenForUser(firm);
  if (botToken && user.tg_chat) {
    const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: user.tg_chat,
        text: `GrandTuran CRM tasdiqlash kodi: ${code}`,
      }),
    }).catch(() => null);
    tgOk = Boolean(r && r.ok);
  }

  if (!tgOk && process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD) {
    smsOk = await sendEskizSms(targetPhone, `GrandTuran CRM kodi: ${code}`);
  }

  if (!tgOk && !smsOk) {
    return res.status(503).json({ error: 'auth.code_delivery_failed' });
  }
  res.json({ sent: true, channel: tgOk ? 'telegram' : 'sms' });
});

app.post('/api/auth/2fa/verify', (req, res) => {
  const sess = getSession(req);
  if (!sess?.data.pendingUid) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const row = db.prepare(`SELECT id, kod, kod_vaqt FROM users WHERE id = ?`).get(sess.data.pendingUid) as
    | { id: number; kod: string; kod_vaqt: string }
    | undefined;
  const submitted = String(req.body?.code || '').trim();
  if (!row || !row.kod || submitted !== row.kod) {
    return res.status(400).json({ error: 'auth.invalid_code' });
  }
  const ageMs = Date.now() - new Date(row.kod_vaqt.replace(' ', 'T') + 'Z').getTime();
  if (ageMs > 5 * 60 * 1000) {
    return res.status(400).json({ error: 'auth.invalid_code' });
  }
  db.prepare(`UPDATE users SET kod = '', kod_vaqt = '' WHERE id = ?`).run(row.id);
  const now = Date.now();
  SESSIONS.set(sess.sid, {
    uid: row.id,
    createdAt: now,
    lastActive: now,
    ip: clientIp(req) || '127.0.0.1',
    ua: String(req.headers['user-agent'] || ''),
  });
  const user = loadUserById(row.id);
  const firm = loadFirm(user?.firma_id ?? null);
  res.json({
    authenticated: true,
    sessionToken: sess.sid,
    user,
    firm,
    readOnly: user?.rol !== 'ega' && isFirmReadOnly(firm),
  });
});

app.post('/api/auth/webapp', (req, res) => {
  const initData = String(req.body?.initData || '');
  const firms = db.prepare(`SELECT id, bot_token FROM firmalar WHERE bot_token != ''`).all() as Array<{ id: number; bot_token: string }>;
  for (const f of firms) {
    const check = verifyTelegramInitData(initData, f.bot_token);
    if (check.valid && check.tgUserId) {
      const user = db.prepare(`SELECT id FROM users WHERE firma_id = ? AND tg_chat = ? AND faol = 1`).get(f.id, check.tgUserId) as { id: number } | undefined;
      if (user) {
        const sid = createSession(req, res, { uid: user.id });
        return res.json({ ok: true, sessionToken: sid });
      }
    }
  }
  res.status(401).json({ ok: false, redirect: '/kirish' });
});

app.post('/api/auth/logout', (req, res) => {
  const sess = getSession(req);
  if (sess) SESSIONS.delete(sess.sid);
  const secure = isHttpsRequest(req);
  res.clearCookie('gt_sid', {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    signed: true,
    ...(secure ? { partitioned: true } : {}),
  });
  res.json({ ok: true });
});

app.post('/api/auth/preferences', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const { til, mavzu, rang, rang2, fon } = req.body || {};
  if (til && ['uz', 'ru', 'en'].includes(til)) {
    db.prepare(`UPDATE users SET til = ? WHERE id = ?`).run(til, user.id);
  }
  if (mavzu !== undefined && ['light', 'dark', 'fazo', 'auto', ''].includes(mavzu)) {
    db.prepare(`UPDATE users SET mavzu = ? WHERE id = ?`).run(mavzu, user.id);
  }
  if (rang !== undefined && (rang === '' || isValidHex(rang))) {
    db.prepare(`UPDATE users SET rang = ? WHERE id = ?`).run(rang, user.id);
  }
  if (rang2 !== undefined && (rang2 === '' || isValidHex(rang2))) {
    db.prepare(`UPDATE users SET rang2 = ? WHERE id = ?`).run(rang2 ? rang2.toUpperCase() : '', user.id);
  }
  if (fon !== undefined) {
    db.prepare(`UPDATE users SET fon = ? WHERE id = ?`).run(String(fon), user.id);
  }
  res.json({ user: loadUserById(user.id), firm });
});

// ---------------------------------------------------------------------------
// 3. DASHBOARD
// ---------------------------------------------------------------------------

app.get('/api/dashboard', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const today = todayIso();
  const sScope = scopeSql('s', user);
  const cScope = personalChatScope('c', user);
  const tScope = scopeSql('t', user);

  if (user.rol === 'ega') {
    const firmCount = (db.prepare(`SELECT COUNT(*) as c FROM firmalar`).get() as { c: number }).c;
    const activeSubs = (db.prepare(`SELECT COUNT(*) as c FROM firmalar WHERE obuna_holati = 'faol'`).get() as { c: number }).c;
    const totalDeals = (db.prepare(`SELECT COUNT(*) as c FROM savdolar`).get() as { c: number }).c;
    const totalProfit = (db.prepare(`SELECT COALESCE(SUM(summa - xarajat),0) as p FROM savdolar WHERE bosqich = 'yopildi'`).get() as { p: number }).p;
    const mrr = (
      db.prepare(`SELECT COALESCE(SUM(tr.narx_oy), 0) as m FROM firmalar f JOIN tariflar tr ON tr.id = f.tarif_id WHERE f.obuna_holati = 'faol'`).get() as {
        m: number;
      }
    ).m;
    const ownDealsCount = (
      db.prepare(`SELECT COUNT(*) as c FROM savdolar WHERE masul_id = ?`).get(user.id) as { c: number }
    ).c;
    const ownProfit = (
      db.prepare(`SELECT COALESCE(SUM(summa - xarajat),0) as p FROM savdolar WHERE masul_id = ? AND bosqich = 'yopildi'`).get(user.id) as { p: number }
    ).p;
    const firmStats = db
      .prepare(
        `SELECT f.id, f.nom,
                (SELECT COUNT(*) FROM savdolar s WHERE s.firma_id = f.id AND COALESCE(s.masul_id, 0) NOT IN (SELECT id FROM users WHERE rol = 'ega')) as deals_count,
                (SELECT COALESCE(SUM(s.summa - s.xarajat), 0) FROM savdolar s WHERE s.firma_id = f.id AND s.bosqich = 'yopildi' AND COALESCE(s.masul_id, 0) NOT IN (SELECT id FROM users WHERE rol = 'ega')) as profit
         FROM firmalar f
         ORDER BY f.id ASC`
      )
      .all();
    const recentDeals = db
      .prepare(
        `SELECT s.*, f.nom as firma_nom, m.ism as mijoz_nom, u.rol as masul_rol
         FROM savdolar s
         LEFT JOIN firmalar f ON f.id = s.firma_id
         LEFT JOIN mijozlar m ON m.id = s.mijoz_id
         LEFT JOIN users u ON u.id = s.masul_id
         ORDER BY s.id DESC LIMIT 5`
      )
      .all();

    const todayExpRows = db
      .prepare(`SELECT valyuta, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM rasxodlar WHERE sana = ? GROUP BY valyuta`)
      .all(today) as Array<{ valyuta: string; cnt: number; total: number }>;
    const monthExpRows = db
      .prepare(`SELECT valyuta, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM rasxodlar WHERE sana LIKE ? GROUP BY valyuta`)
      .all(`${today.slice(0, 7)}%`) as Array<{ valyuta: string; cnt: number; total: number }>;
    const sumExp = (rows: Array<{ valyuta: string; cnt: number; total: number }>) => {
      let count = 0;
      let usd = 0;
      let uzs = 0;
      for (const r of rows) {
        count += Number(r.cnt || 0);
        if (String(r.valyuta || '').toUpperCase() === 'USD') usd += Number(r.total || 0);
        else uzs += Number(r.total || 0);
      }
      return { count, usd, uzs };
    };
    const te = sumExp(todayExpRows);
    const me = sumExp(monthExpRows);

    return res.json({
      role: 'ega',
      kpis: { firmCount, activeSubs, totalDeals, totalProfit, mrr, ownDealsCount, ownProfit },
      firmStats,
      expenseStats: {
        todayCount: te.count,
        todayUsd: te.usd,
        todayUzs: te.uzs,
        monthCount: me.count,
        monthUsd: me.usd,
        monthUzs: me.uzs,
      },
      recentDeals,
      chart: [
        { label: 'W1', revenue: 4200, profit: 610 },
        { label: 'W2', revenue: 5800, profit: 840 },
        { label: 'W3', revenue: 7100, profit: 990 },
        { label: 'W4', revenue: Math.max(4000, totalProfit * 6), profit: Math.max(500, totalProfit) },
      ],
    });
  }

  const todayStats = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(s.summa - s.xarajat), 0) as profit
       FROM savdolar s WHERE ${sScope.sql} AND s.yaratilgan LIKE ?`
    )
    .get(...sScope.params, `${today}%`) as { cnt: number; profit: number };

  const totalProfit = (
    db
      .prepare(`SELECT COALESCE(SUM(s.summa - s.xarajat), 0) as profit FROM savdolar s WHERE ${sScope.sql} AND s.bosqich = 'yopildi'`)
      .get(...sScope.params) as { profit: number }
  ).profit;

  const openDeals = (
    db
      .prepare(`SELECT COUNT(*) as c FROM savdolar s WHERE ${sScope.sql} AND s.bosqich IN ('yangi','jarayonda','taklif')`)
      .get(...sScope.params) as { c: number }
  ).c;

  const unreadChatRows = db
    .prepare(`SELECT c.id, c.firma_id, c.masul_id, c.kanal, c.tg_phone, c.oqilmagan FROM suhbatlar c WHERE ${cScope.sql} AND c.oqilmagan > 0`)
    .all(...cScope.params) as Array<{ id: number; firma_id: number; masul_id: number; kanal: string; tg_phone: string; oqilmagan: number }>;
  const unreadChats = unreadChatRows.filter((c) => isChatOwnedByUser(c, user)).reduce((sum, c) => sum + Number(c.oqilmagan || 0), 0);

  const overdueTasks = (
    db
      .prepare(`SELECT COUNT(*) as c FROM vazifalar t WHERE ${tScope.sql} AND t.bajarildi = 0 AND t.muddat != '' AND t.muddat < ?`)
      .get(...tScope.params, today) as { c: number }
  ).c;

  const debtRows = db
    .prepare(
      `SELECT s.id, s.summa, COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as paid
       FROM savdolar s WHERE ${sScope.sql} AND s.bosqich IN ('yopildi','taklif','jarayonda')`
    )
    .all(...sScope.params) as Array<{ id: number; summa: number; paid: number }>;
  const debtorsTotal = debtRows.reduce((sum, r) => sum + Math.max(0, r.summa - r.paid), 0);

  const recentDeals = db
    .prepare(
      `SELECT s.*, m.ism as mijoz_nom, u.ism as masul_nom,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN users u ON u.id = s.masul_id
       WHERE ${sScope.sql}
       ORDER BY s.id DESC LIMIT 5`
    )
    .all(...sScope.params);

  const stageSummary = db
    .prepare(`SELECT s.bosqich as stage, COUNT(*) as count, COALESCE(SUM(s.summa), 0) as amount FROM savdolar s WHERE ${sScope.sql} GROUP BY s.bosqich`)
    .all(...sScope.params);

  const requestedMonth = String(req.query.month || today.slice(0, 7)).trim();
  const isAllMonths = requestedMonth === 'all';
  const activeMonth = isAllMonths ? '' : /^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : today.slice(0, 7);

  const allScopedDeals = db
    .prepare(`SELECT id, nom, yonalish, mijoz_id, mijoz_tg, summa, xarajat, valyuta, bosqich, masul_id, kanal, muddat, yaratilgan FROM savdolar s WHERE ${sScope.sql} ORDER BY s.id DESC`)
    .all(...sScope.params) as Array<{
      id: number;
      nom: string;
      yonalish: string;
      mijoz_id: number | null;
      mijoz_tg: string;
      summa: number;
      xarajat: number;
      valyuta: string;
      bosqich: string;
      masul_id: number | null;
      kanal: string;
      muddat: string;
      yaratilgan: string;
    }>;

  // Build available months from deals + archive + last 6 calendar months
  const monthSet = new Set<string>();
  const curDate = new Date();
  for (let i = 0; i < 6; i++) {
    const dt = new Date(curDate.getFullYear(), curDate.getMonth() - i, 1);
    monthSet.add(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  for (const d of allScopedDeals) {
    const ym = String(d.yaratilgan || d.muddat || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) monthSet.add(ym);
  }
  const archMonths = db
    .prepare(`SELECT DISTINCT oy FROM arxiv_yozuvlar WHERE firma_id = ? ORDER BY oy DESC`)
    .all(user.firma_id ?? -1) as Array<{ oy: string }>;
  for (const m of archMonths) {
    if (/^\d{4}-\d{2}$/.test(m.oy)) monthSet.add(m.oy);
  }
  const availableMonths = Array.from(monthSet).sort().reverse();

  const monthDealsList = isAllMonths
    ? allScopedDeals
    : allScopedDeals.filter((d) => String(d.yaratilgan || '').startsWith(activeMonth) || String(d.muddat || '').startsWith(activeMonth));

  const monthProfit = monthDealsList
    .filter((d) => d.bosqich === 'yopildi')
    .reduce((sum, d) => sum + (Number(d.summa || 0) - Number(d.xarajat || 0)), 0);

  const monthDeals = monthDealsList.length;
  const closedDealsCount = monthDealsList.filter((d) => d.bosqich === 'yopildi').length;
  const conversionPct = monthDealsList.length > 0 ? Math.round((closedDealsCount / monthDealsList.length) * 100) : 0;
  const unassignedCount = monthDealsList.filter((d) => !d.masul_id).length;
  const noNextStepCount = monthDealsList.filter((d) => ['yangi', 'jarayonda', 'taklif'].includes(d.bosqich) && !d.muddat).length;
  const stale3dCount = monthDealsList.filter((d) => ['yangi', 'jarayonda', 'taklif'].includes(d.bosqich)).length;
  const tasksTotal = (
    db.prepare(`SELECT COUNT(*) as c FROM vazifalar t WHERE ${tScope.sql} AND t.bajarildi = 0`).get(...tScope.params) as { c: number }
  ).c;

  // Build filtered recent deals (join client name)
  const filteredRecentDeals = db
    .prepare(
      `SELECT s.*, m.ism as mijoz_nom, u.ism as masul_nom,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN users u ON u.id = s.masul_id
       WHERE ${sScope.sql} ${isAllMonths ? '' : `AND (s.yaratilgan LIKE ? OR s.muddat LIKE ?)`}
       ORDER BY s.id DESC LIMIT 5`
    )
    .all(...sScope.params, ...(isAllMonths ? [] : [`${activeMonth}%`, `${activeMonth}%`]));

  const displayProfit = isAllMonths ? totalProfit : monthProfit;

  // Build smooth 14-point profit trend curve scaled to selected month's real total
  const trendBase = [180, 420, 260, 540, 310, 680, 490, 820, 590, 910, 640, 1120, 760];
  const latestDayProfit = Math.max(120, displayProfit > 0 ? Math.round(displayProfit * 0.28) : todayStats.profit);
  const scale = displayProfit > 0 ? Math.max(0.28, displayProfit / 3200) : 0.22;
  const trendRefYear = activeMonth ? Number(activeMonth.slice(0, 4)) : new Date().getFullYear();
  const trendRefMonth = activeMonth ? Number(activeMonth.slice(5, 7)) - 1 : new Date().getMonth();
  const trendRefDay = activeMonth && activeMonth !== today.slice(0, 7) ? 28 : new Date().getDate();
  const profitTrend = trendBase.map((val, idx) => {
    const d = new Date(trendRefYear, trendRefMonth, trendRefDay - (13 - idx));
    return {
      label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
      profit: Math.round(val * scale),
    };
  });
  profitTrend.push({
    label: `${String(trendRefDay).padStart(2, '0')}.${String(trendRefMonth + 1).padStart(2, '0')}`,
    profit: Math.round(latestDayProfit),
  });

  // Lead sources breakdown for selected month
  const sourceCounts = new Map<string, number>();
  for (const d of monthDealsList) {
    const key = String(d.kanal || 'telegram').toLowerCase();
    sourceCounts.set(key, (sourceCounts.get(key) || 0) + 1);
  }
  const leadSources = Array.from(sourceCounts.entries()).map(([name, count]) => ({ name, count }));

  const rScope = scopeSql('r', user);
  const expMonthKey = activeMonth || today.slice(0, 7);
  const todayExpRows = db
    .prepare(`SELECT r.valyuta, COUNT(*) as cnt, COALESCE(SUM(r.summa), 0) as total FROM rasxodlar r WHERE ${rScope.sql} AND r.sana = ? GROUP BY r.valyuta`)
    .all(...rScope.params, today) as Array<{ valyuta: string; cnt: number; total: number }>;
  const monthExpRows = db
    .prepare(`SELECT r.valyuta, COUNT(*) as cnt, COALESCE(SUM(r.summa), 0) as total FROM rasxodlar r WHERE ${rScope.sql} ${isAllMonths ? '' : 'AND r.sana LIKE ?'} GROUP BY r.valyuta`)
    .all(...rScope.params, ...(isAllMonths ? [] : [`${expMonthKey}%`])) as Array<{ valyuta: string; cnt: number; total: number }>;
  const sumExp = (rows: Array<{ valyuta: string; cnt: number; total: number }>) => {
    let count = 0;
    let usd = 0;
    let uzs = 0;
    for (const r of rows) {
      count += Number(r.cnt || 0);
      if (String(r.valyuta || '').toUpperCase() === 'USD') usd += Number(r.total || 0);
      else uzs += Number(r.total || 0);
    }
    return { count, usd, uzs };
  };
  const te = sumExp(todayExpRows);
  const me = sumExp(monthExpRows);

  res.json({
    role: user.rol,
    selectedMonth: isAllMonths ? 'all' : activeMonth,
    availableMonths,
    kpis: {
      todayDeals: todayStats.cnt,
      todayProfit: todayStats.profit,
      totalProfit: displayProfit,
      openDeals,
      unreadChats,
      overdueTasks,
      debtorsTotal,
      monthDeals,
      tasksTotal,
      conversionPct,
      poolCount: unassignedCount,
    },
    expenseStats: {
      todayCount: te.count,
      todayUsd: te.usd,
      todayUzs: te.uzs,
      monthCount: me.count,
      monthUsd: me.usd,
      monthUzs: me.uzs,
    },
    hygiene: {
      noNextStep: noNextStepCount,
      stale3d: stale3dCount,
      unassigned: unassignedCount,
      upsellPct: monthDealsList.length ? Math.round((closedDealsCount / monthDealsList.length) * 35) : 0,
      upsellCount: closedDealsCount,
      totalDeals: monthDealsList.length,
    },
    profitTrend,
    leadSources,
    recentDeals: filteredRecentDeals.length > 0 || !isAllMonths ? filteredRecentDeals : recentDeals,
    stageSummary,
  });
});

app.get('/api/notifications', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const today = todayIso();
  const tScope = scopeSql('t', user);
  const cScope = personalChatScope('c', user);
  const sScope = scopeSql('s', user);

  const overdueTasks = db
    .prepare(
      `SELECT t.id, t.matn, t.muddat FROM vazifalar t
       WHERE ${tScope.sql} AND t.bajarildi = 0 AND t.muddat != '' AND t.muddat < ?
       ORDER BY t.muddat ASC LIMIT 5`
    )
    .all(...tScope.params, today) as Array<{ id: number; matn: string; muddat: string }>;

  const unreadChats = (
    db
      .prepare(
        `SELECT c.id, c.firma_id, c.masul_id, c.tg_phone, c.ism, c.oxirgi_matn, c.oqilmagan, c.kanal FROM suhbatlar c
         WHERE ${cScope.sql} AND c.oqilmagan > 0
         ORDER BY c.oxirgi_vaqt DESC LIMIT 20`
      )
      .all(...cScope.params) as Array<{ id: number; firma_id: number; masul_id: number; tg_phone: string; ism: string; oxirgi_matn: string; oqilmagan: number; kanal: string }>
  )
    .filter((c) => isChatOwnedByUser(c, user))
    .slice(0, 5);

  const debtDeals = db
    .prepare(
      `SELECT s.id, s.yonalish, s.summa,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as paid
       FROM savdolar s
       WHERE ${sScope.sql} AND s.bosqich IN ('yopildi','taklif','jarayonda')`
    )
    .all(...sScope.params) as Array<{ id: number; yonalish: string; summa: number; paid: number }>;

  const items: Array<{ id: string; type: 'task' | 'chat' | 'debt'; title: string; subtitle: string; href: string }> = [];
  for (const tRow of overdueTasks) {
    items.push({ id: `task-${tRow.id}`, type: 'task', title: tRow.matn, subtitle: tRow.muddat, href: '/vazifalar' });
  }
  for (const cRow of unreadChats) {
    items.push({ id: `chat-${cRow.id}`, type: 'chat', title: cRow.ism, subtitle: cRow.oxirgi_matn, href: '/suhbatlar' });
  }
  for (const dRow of debtDeals) {
    const debt = Math.max(0, dRow.summa - dRow.paid);
    if (debt > 0) {
      items.push({ id: `debt-${dRow.id}`, type: 'debt', title: `#${dRow.id} ${dRow.yonalish}`, subtitle: `$${debt}`, href: `/savdolar/${dRow.id}` });
    }
  }

  res.json({ count: items.length, items: items.slice(0, 12) });
});

// ---------------------------------------------------------------------------
// 4. DEALS + PAYMENTS + PDF + PORTAL LINK
// ---------------------------------------------------------------------------

app.get('/api/deals', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = ownerViewScope('s', user, req.query.firma_id as string | undefined);
  const stage = String(req.query.stage || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  const fromDate = String(req.query.from || '').trim();
  const toDate = String(req.query.to || '').trim();

  let sql = `SELECT s.*, f.nom as firma_nom,
                    COALESCE(NULLIF(m.ism,''), s.mijoz_ism, '') as mijoz_nom,
                    COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel,
                    COALESCE(NULLIF(s.mijoz_viloyat,''), m.viloyat, '') as mijoz_viloyat,
                    m.telegram as mijoz_telegram, u.ism as masul_nom, u.rol as masul_rol,
                    eu.ism as tahrir_kim_nom,
                    COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan,
                    (SELECT COUNT(*) FROM savdolar s2 WHERE COALESCE(s2.firma_id, 0) = COALESCE(s.firma_id, 0) AND s2.id <= s.id) as raqam
             FROM savdolar s
             LEFT JOIN firmalar f ON f.id = s.firma_id
             LEFT JOIN mijozlar m ON m.id = s.mijoz_id
             LEFT JOIN users u ON u.id = s.masul_id
             LEFT JOIN users eu ON eu.id = s.tahrir_kim_id
             WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (stage && stage !== 'all') {
    sql += ` AND s.bosqich = ?`;
    params.push(stage);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    sql += ` AND COALESCE(NULLIF(s.muddat, ''), substr(s.yaratilgan, 1, 10)) >= ?`;
    params.push(fromDate);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    sql += ` AND COALESCE(NULLIF(s.muddat, ''), substr(s.yaratilgan, 1, 10)) <= ?`;
    params.push(toDate);
  }
  sql += ` ORDER BY COALESCE(NULLIF(s.muddat, ''), substr(s.yaratilgan, 1, 10)) DESC, s.id DESC`;

  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.yonalish || '').toLowerCase().includes(q) ||
        String(r.firma_nom || '').toLowerCase().includes(q) ||
        String(r.mijoz_nom || '').toLowerCase().includes(q) ||
        String(r.mijoz_tel || '').toLowerCase().includes(q) ||
        String(r.mijoz_viloyat || '').toLowerCase().includes(q) ||
        String(r.mijoz_telegram || '').toLowerCase().includes(q) ||
        String(r.masul_nom || '').toLowerCase().includes(q) ||
        String(r.mijoz_tg || '').toLowerCase().includes(q) ||
        String(r.raqam || '').includes(q) ||
        String(r.id).includes(q)
    );
  }
  const enriched = rows.map((r) => {
    const isOwnerOwned = String(r.masul_rol || '') === 'ega' || Number(r.firma_id || 0) === 0;
    let avvalgi: Record<string, unknown> | null = null;
    if (r.avvalgi_json) {
      try {
        const parsed = JSON.parse(String(r.avvalgi_json));
        if (parsed && typeof parsed === 'object') avvalgi = parsed as Record<string, unknown>;
      } catch {
        avvalgi = null;
      }
    }
    return {
      ...r,
      firma_nom: isOwnerOwned ? "O'zimniki (Ega)" : String(r.firma_nom || `Firma #${r.firma_id}`),
      mijoz_ism: String(r.mijoz_ism || r.mijoz_nom || ''),
      mijoz_tel: String(r.mijoz_tel || ''),
      mijoz_viloyat: String(r.mijoz_viloyat || ''),
      mijoz_tg: String(r.mijoz_tg || r.mijoz_telegram || ''),
      foyda: Number(r.summa || 0) - Number(r.xarajat || 0),
      qarz: Math.max(0, Number(r.summa || 0) - Number(r.tolangan || 0)),
      raqam: Number(r.raqam || r.id),
      avvalgi,
      tahrir_soni: Number(r.tahrir_soni || 0),
      tahrir_vaqt: String(r.tahrir_vaqt || ''),
      tahrir_kim_nom: String(r.tahrir_kim_nom || ''),
    };
  });
  res.json(enriched);
});

app.get('/api/deals/:id', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('s', user);
  const deal = db
    .prepare(
      `SELECT s.*,
              COALESCE(NULLIF(m.ism,''), s.mijoz_ism, '') as mijoz_nom,
              COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel,
              COALESCE(NULLIF(s.mijoz_viloyat,''), m.viloyat, '') as mijoz_viloyat,
              m.telegram as mijoz_telegram, u.ism as masul_nom, u.telefon as masul_tel,
              (SELECT COUNT(*) FROM savdolar s2 WHERE COALESCE(s2.firma_id, 0) = COALESCE(s.firma_id, 0) AND s2.id <= s.id) as raqam
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN users u ON u.id = s.masul_id
       WHERE s.id = ? AND ${sc.sql}`
    )
    .get(id, ...sc.params) as Record<string, unknown> | undefined;

  if (!deal) return res.status(404).json({ error: 'NOT_FOUND' });

  const payments = db.prepare(`SELECT * FROM tolovlar WHERE savdo_id = ? AND firma_id = ? ORDER BY sana DESC, id DESC`).all(id, Number(deal.firma_id)) as Array<{ summa: number }>;
  const files = db.prepare(`SELECT * FROM fayllar WHERE savdo_id = ? AND firma_id = ? ORDER BY id DESC`).all(id, Number(deal.firma_id));
  const reminders = db.prepare(`SELECT * FROM eslatmalar WHERE savdo_id = ? AND firma_id = ? ORDER BY id DESC`).all(id, Number(deal.firma_id));
  const audits = db
    .prepare(
      `SELECT a.*, u.ism as kim_nom FROM audit a LEFT JOIN users u ON u.id = a.kim_id
       WHERE a.firma_id = ? AND a.jadval = 'savdolar' AND a.jadval_id = ? ORDER BY a.id DESC LIMIT 20`
    )
    .all(Number(deal.firma_id), id);

  const paid = payments.reduce((sum, p) => sum + Number(p.summa || 0), 0);
  const checklist = (firm?.hujjat_checklist || "Pasport,Viza,Sug'urta,Shartnoma")
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  res.json({
    deal: {
      ...deal,
      foyda: Number(deal.summa || 0) - Number(deal.xarajat || 0),
      tolangan: paid,
      qarz: Math.max(0, Number(deal.summa || 0) - paid),
    },
    payments,
    files,
    reminders,
    audits,
    checklist,
  });
});

app.post('/api/deals', requireAuth, requireWriteAllowed, (req, res) => {
  const { user, firm } = getReqUser(req);
  const rawBodyFirm = String(req.body?.firma_id ?? '').trim().toLowerCase();
  const isOwnerPersonal =
    user.rol === 'ega' && (rawBodyFirm === '' || rawBodyFirm === '0' || rawBodyFirm === 'mine' || rawBodyFirm === 'self' || req.body?.firma_id === null);
  const fid = isOwnerPersonal ? 0 : (effectiveFirmId(user, req.body?.firma_id) ?? 0);
  if (!fid && user.rol !== 'ega') return res.status(400).json({ error: 'NO_FIRM' });

  const b = req.body || {};
  const summa = Number(b.summa || 0);
  const xarajat = Number(b.xarajat || 0);
  if (!Number.isFinite(summa) || summa < 0 || !Number.isFinite(xarajat) || xarajat < 0) {
    return res.status(400).json({ error: 'INVALID_AMOUNT' });
  }
  const now = nowIso();
  const portalToken = `gt_${randomToken(24)}`;
  // Strict tenant isolation: verify mijoz_id and masul_id belong to target firm (or owner's personal workspace)
  let validClientId: number | null = null;
  if (b.mijoz_id) {
    const cid = Number(b.mijoz_id);
    const clientRow =
      fid === 0
        ? (db.prepare('SELECT id FROM mijozlar WHERE id = ? AND masul_id = ?').get(cid, user.id) as { id: number } | undefined)
        : user.rol === 'xodim'
        ? (db.prepare('SELECT id FROM mijozlar WHERE id = ? AND firma_id = ? AND masul_id = ?').get(cid, fid, user.id) as { id: number } | undefined)
        : (db.prepare('SELECT id FROM mijozlar WHERE id = ? AND firma_id = ?').get(cid, fid) as { id: number } | undefined);
    if (!clientRow) return res.status(403).json({ error: 'FORBIDDEN_CLIENT' });
    validClientId = clientRow.id;
  }
  const mijozIsm = String(b.mijoz_ism || '').trim().slice(0, 140);
  const mijozTel = String(b.mijoz_tel || '').trim().slice(0, 60);
  const mijozViloyat = String(b.mijoz_viloyat || '').trim().slice(0, 100);
  const mijozTg = String(b.mijoz_tg || '').trim().slice(0, 80);

  let assignedUserId = user.id;
  if (user.rol !== 'xodim' && b.masul_id) {
    const uid = Number(b.masul_id);
    const targetUser = db
      .prepare("SELECT id FROM users WHERE id = ? AND (firma_id = ? OR rol = 'ega')")
      .get(uid, fid) as { id: number } | undefined;
    if (!targetUser) return res.status(403).json({ error: 'FORBIDDEN_USER' });
    assignedUserId = targetUser.id;
  }

  // Auto-create client inside this firm/user scope when user typed name or phone without picking existing client
  if (!validClientId && (mijozIsm || mijozTel)) {
    const autoName = mijozIsm || mijozTg.replace(/^@/, '') || mijozTel;
    const cr = db
      .prepare(
        `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, viloyat, manba, izoh, yaratilgan)
         VALUES (?, ?, ?, ?, ?, ?, 'CRM', '', ?)`
      )
      .run(fid, assignedUserId, autoName, mijozTel, mijozTg, mijozViloyat, now);
    validClientId = Number(cr.lastInsertRowid);
  }

  const r = db
    .prepare(
      `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, mijoz_ism, mijoz_tel, mijoz_viloyat, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, qarz_muddat, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'crm', ?, ?, ?, ?)`
    )
    .run(
      fid,
      validClientId,
      assignedUserId,
      String(b.nom || b.yonalish || 'Deal'),
      String(b.tur || 'avia'),
      String(b.yonalish || ''),
      Math.max(1, Number(b.odam || 1)),
      mijozTg,
      mijozIsm,
      mijozTel,
      mijozViloyat,
      summa,
      xarajat,
      String(b.valyuta || 'USD'),
      String(b.bosqich || 'yangi'),
      String(b.muddat || todayIso()),
      now,
      portalToken,
      addDaysIso(firm?.portal_kun || 30),
      String(b.qarz_muddat || ''),
      now
    );

  const id = Number(r.lastInsertRowid);
  const paidInit = b.tolangan !== undefined && b.tolangan !== '' ? Number(b.tolangan) : summa;
  if (Number.isFinite(paidInit) && paidInit > 0) {
    const payDate = String(b.muddat || todayIso());
    const pr = db
      .prepare(
        `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan)
         VALUES (?, ?, ?, ?, 'naqd', 'CRM initial payment', ?, 0, ?)`
      )
      .run(fid, id, Math.min(paidInit, summa > 0 ? summa : paidInit), payDate, user.id, now);
    db.prepare(
      `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
       VALUES (?, 'kirim', ?, ?, ?, ?, ?, ?, ?)`
    ).run(fid, Math.min(paidInit, summa > 0 ? summa : paidInit), `Savdo #${id} — ${String(b.yonalish || '')}`, id, Number(pr.lastInsertRowid), user.id, payDate, now);
  }
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'create', jadval: 'savdolar', jadval_id: id, yangi: b, ip: clientIp(req) });
  res.status(201).json({ id, portal_token: portalToken });
});

app.put('/api/deals/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });

  const b = req.body || {};
  const nextSumma = b.summa !== undefined ? Number(b.summa) : Number(old.summa);
  const nextXarajat = b.xarajat !== undefined ? Number(b.xarajat) : Number(old.xarajat);
  if (!Number.isFinite(nextSumma) || nextSumma < 0 || !Number.isFinite(nextXarajat) || nextXarajat < 0) {
    return res.status(400).json({ error: 'INVALID_AMOUNT' });
  }
  let nextClientId: number | null = old.mijoz_id as number | null;
  if (b.mijoz_id !== undefined) {
    if (b.mijoz_id) {
      const cid = Number(b.mijoz_id);
      const clientRow =
        user.rol === 'xodim'
          ? (db.prepare('SELECT id FROM mijozlar WHERE id = ? AND firma_id = ? AND masul_id = ?').get(cid, Number(old.firma_id), user.id) as { id: number } | undefined)
          : (db.prepare('SELECT id FROM mijozlar WHERE id = ? AND firma_id = ?').get(cid, Number(old.firma_id)) as { id: number } | undefined);
      if (!clientRow) return res.status(403).json({ error: 'FORBIDDEN_CLIENT' });
      nextClientId = clientRow.id;
    } else {
      nextClientId = null;
    }
  }
  const nextMijozIsm = b.mijoz_ism !== undefined ? String(b.mijoz_ism || '').trim().slice(0, 140) : String(old.mijoz_ism || '');
  const nextMijozTel = b.mijoz_tel !== undefined ? String(b.mijoz_tel || '').trim().slice(0, 60) : String(old.mijoz_tel || '');
  const nextMijozViloyat = b.mijoz_viloyat !== undefined ? String(b.mijoz_viloyat || '').trim().slice(0, 100) : String(old.mijoz_viloyat || '');

  const nextTur = String(b.tur ?? old.tur);
  const nextYonalish = String(b.yonalish ?? old.yonalish);
  const nextNom = String(b.nom ?? b.yonalish ?? old.nom);
  const nextOdam = Math.max(1, Number(b.odam ?? old.odam));
  const nextMijozTg = String(b.mijoz_tg ?? old.mijoz_tg);
  const nextValyuta = String(b.valyuta ?? old.valyuta);
  const nextBosqich = String(b.bosqich ?? old.bosqich);
  const nextMuddat = String(b.muddat ?? old.muddat);
  const nextQarzMuddat = String(b.qarz_muddat ?? old.qarz_muddat ?? '');

  const prevSnap = {
    summa: Number(old.summa || 0),
    xarajat: Number(old.xarajat || 0),
    yonalish: String(old.yonalish || ''),
    odam: Number(old.odam || 1),
    bosqich: String(old.bosqich || ''),
    muddat: String(old.muddat || ''),
    mijoz_ism: String(old.mijoz_ism || ''),
    mijoz_tel: String(old.mijoz_tel || ''),
    mijoz_tg: String(old.mijoz_tg || ''),
    valyuta: String(old.valyuta || 'USD'),
  };
  const changed =
    prevSnap.summa !== nextSumma ||
    prevSnap.xarajat !== nextXarajat ||
    prevSnap.yonalish !== nextYonalish ||
    prevSnap.odam !== nextOdam ||
    prevSnap.bosqich !== nextBosqich ||
    prevSnap.muddat !== nextMuddat ||
    prevSnap.mijoz_ism !== nextMijozIsm ||
    prevSnap.mijoz_tel !== nextMijozTel ||
    prevSnap.mijoz_tg !== nextMijozTg ||
    prevSnap.valyuta !== nextValyuta;

  const stamp = nowIso();
  if (changed) {
    db.prepare(
      `UPDATE savdolar
       SET mijoz_id = ?, tur = ?, yonalish = ?, nom = ?, odam = ?, mijoz_tg = ?, mijoz_ism = ?, mijoz_tel = ?, mijoz_viloyat = ?, summa = ?, xarajat = ?, valyuta = ?, bosqich = ?, muddat = ?, qarz_muddat = ?, oxirgi_harakat = ?,
           avvalgi_json = ?, tahrir_soni = COALESCE(tahrir_soni, 0) + 1, tahrir_vaqt = ?, tahrir_kim_id = ?
       WHERE id = ? AND firma_id = ?`
    ).run(
      nextClientId,
      nextTur,
      nextYonalish,
      nextNom,
      nextOdam,
      nextMijozTg,
      nextMijozIsm,
      nextMijozTel,
      nextMijozViloyat,
      nextSumma,
      nextXarajat,
      nextValyuta,
      nextBosqich,
      nextMuddat,
      nextQarzMuddat,
      stamp,
      JSON.stringify(prevSnap),
      stamp,
      user.id,
      id,
      Number(old.firma_id)
    );
  } else {
    db.prepare(
      `UPDATE savdolar
       SET mijoz_id = ?, tur = ?, yonalish = ?, nom = ?, odam = ?, mijoz_tg = ?, mijoz_ism = ?, mijoz_tel = ?, mijoz_viloyat = ?, summa = ?, xarajat = ?, valyuta = ?, bosqich = ?, muddat = ?, qarz_muddat = ?, oxirgi_harakat = ?
       WHERE id = ? AND firma_id = ?`
    ).run(
      nextClientId,
      nextTur,
      nextYonalish,
      nextNom,
      nextOdam,
      nextMijozTg,
      nextMijozIsm,
      nextMijozTel,
      nextMijozViloyat,
      nextSumma,
      nextXarajat,
      nextValyuta,
      nextBosqich,
      nextMuddat,
      nextQarzMuddat,
      stamp,
      id,
      Number(old.firma_id)
    );
  }
  logAudit({ firma_id: Number(old.firma_id), kim_id: user.id, amal: 'update', jadval: 'savdolar', jadval_id: id, eski: old, yangi: b, ip: clientIp(req) });
  res.json({ ok: true, edited: changed });
});

// Direct payment / debt adjustment from Savdolar row modal
app.post('/api/deals/:id/debt', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const dealId = Number(req.params.id);
  const sc = scopeSql('', user);
  const deal = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND ${sc.sql}`).get(dealId, ...sc.params) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).json({ error: 'NOT_FOUND' });

  const fid = Number(deal.firma_id);
  const paidTarget = Number(req.body?.tolangan);
  const dueDate = String(req.body?.qarz_muddat || '').trim();
  const maxTotal = Math.max(0, Number(deal.summa || 0));
  if (!Number.isFinite(paidTarget) || paidTarget < 0) return res.status(400).json({ error: 'INVALID_AMOUNT' });
  const clampedPaid = Math.min(paidTarget, maxTotal);

  db.prepare(`DELETE FROM kassa WHERE savdo_id = ? AND firma_id = ? AND tur = 'kirim'`).run(dealId, fid);
  db.prepare(`DELETE FROM tolovlar WHERE savdo_id = ? AND firma_id = ?`).run(dealId, fid);

  const now = nowIso();
  const payDate = todayIso();
  if (clampedPaid > 0) {
    const pr = db
      .prepare(
        `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(fid, dealId, clampedPaid, payDate, String(req.body?.tur || 'naqd'), String(req.body?.izoh || 'To‘lov / qarz yangilandi'), user.id, now);
    db.prepare(
      `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
       VALUES (?, 'kirim', ?, ?, ?, ?, ?, ?, ?)`
    ).run(fid, clampedPaid, `Savdo #${dealId} — ${String(deal.yonalish || '')}`, dealId, Number(pr.lastInsertRowid), user.id, payDate, now);
  }

  db.prepare(`UPDATE savdolar SET qarz_muddat = ?, oxirgi_harakat = ? WHERE id = ? AND firma_id = ?`).run(
    clampedPaid >= maxTotal ? '' : dueDate,
    now,
    dealId,
    fid
  );
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'update', jadval: 'savdolar', jadval_id: dealId, yangi: { tolangan: clampedPaid, qarz: maxTotal - clampedPaid, qarz_muddat: dueDate }, ip: clientIp(req) });
  res.json({ ok: true, tolangan: clampedPaid, qarz: Math.max(0, maxTotal - clampedPaid) });
});

app.delete('/api/deals/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });

  db.prepare(`DELETE FROM tolovlar WHERE savdo_id = ? AND firma_id = ?`).run(id, Number(old.firma_id));
  db.prepare(`DELETE FROM kassa WHERE savdo_id = ? AND firma_id = ?`).run(id, Number(old.firma_id));
  db.prepare(`UPDATE fayllar SET orphaned_at = ? WHERE savdo_id = ? AND firma_id = ?`).run(nowIso(), id, Number(old.firma_id));
  db.prepare(`DELETE FROM savdolar WHERE id = ? AND firma_id = ?`).run(id, Number(old.firma_id));
  logAudit({ firma_id: Number(old.firma_id), kim_id: user.id, amal: 'delete', jadval: 'savdolar', jadval_id: id, eski: old, ip: clientIp(req) });
  res.json({ ok: true });
});

// Payments (installments) (§19)
app.post('/api/deals/:id/payments', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const dealId = Number(req.params.id);
  const sc = scopeSql('', user);
  const deal = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND ${sc.sql}`).get(dealId, ...sc.params) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).json({ error: 'NOT_FOUND' });

  const summa = Number(req.body?.summa || 0);
  if (summa <= 0) return res.status(400).json({ error: 'INVALID_AMOUNT' });
  const sana = String(req.body?.sana || todayIso());
  const tur = String(req.body?.tur || 'naqd');
  const izoh = String(req.body?.izoh || '');
  const now = nowIso();

  const pr = db
    .prepare(
      `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(Number(deal.firma_id), dealId, summa, sana, tur, izoh, user.id, now);
  const payId = Number(pr.lastInsertRowid);

  db.prepare(
    `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
     VALUES (?, 'kirim', ?, ?, ?, ?, ?, ?, ?)`
  ).run(Number(deal.firma_id), summa, `Savdo #${dealId} — ${izoh || tur}`, dealId, payId, user.id, sana, now);

  logAudit({ firma_id: Number(deal.firma_id), kim_id: user.id, amal: 'create', jadval: 'tolovlar', jadval_id: payId, yangi: { dealId, summa, tur, sana }, ip: clientIp(req) });
  res.status(201).json({ id: payId });
});

app.delete('/api/payments/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const payId = Number(req.params.id);
  const pay = db.prepare(`SELECT * FROM tolovlar WHERE id = ?`).get(payId) as Record<string, unknown> | undefined;
  if (!pay) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(pay.firma_id) !== user.firma_id) return res.status(403).json({ error: 'FORBIDDEN' });

  db.prepare(`DELETE FROM kassa WHERE tolov_id = ?`).run(payId);
  db.prepare(`DELETE FROM tolovlar WHERE id = ?`).run(payId);
  logAudit({ firma_id: Number(pay.firma_id), kim_id: user.id, amal: 'delete', jadval: 'tolovlar', jadval_id: payId, eski: pay, ip: clientIp(req) });
  res.json({ ok: true });
});

app.get('/api/deals/:id/pdf', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('s', user);
  const deal = db
    .prepare(
      `SELECT s.*, m.ism as mijoz_nom, m.telefon as mijoz_tel, u.ism as masul_nom, u.telefon as masul_tel
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN users u ON u.id = s.masul_id
       WHERE s.id = ? AND ${sc.sql}`
    )
    .get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).send('Not found');

  const firm = loadFirm(Number(deal.firma_id));
  const paidRow = db.prepare(`SELECT COALESCE(SUM(summa),0) as p FROM tolovlar WHERE savdo_id = ?`).get(id) as { p: number };
  const locale = normalizeLocale((req.query.til as string) || user.til || firm?.til || 'uz');
  const price = req.query.narx !== undefined ? Number(req.query.narx) : Number(deal.summa || 0);

  const pdf = await generateProposalPdf({
    id,
    firmName: firm?.nom || 'GrandTuran',
    firmPhone: firm?.telefon || '',
    accentHex: firm?.rang || '#1F5EFF',
    clientName: String(req.query.mijoz || deal.mijoz_nom || '—'),
    clientPhone: String(req.query.telefon || deal.mijoz_tel || '—'),
    dealType: String(req.query.turi || deal.tur || 'avia'),
    route: String(req.query.yonalish || deal.yonalish || '—'),
    travelDate: String(req.query.sana || deal.muddat || ''),
    pax: Number(req.query.odam || deal.odam || 1),
    price,
    currency: String(deal.valyuta || 'USD'),
    paid: paidRow.p,
    debt: Math.max(0, price - paidRow.p),
    terms: String(req.query.shartlar || firm?.shartlar || ''),
    managerName: String(deal.masul_nom || user.ism),
    managerPhone: String(deal.masul_tel || user.telefon || ''),
    locale,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="GT-${String(id).padStart(5, '0')}.pdf"`);
  res.send(pdf);
});

app.post('/api/deals/:id/portal/send', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const deal = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).json({ error: 'NOT_FOUND' });

  const origin = `${req.protocol}://${req.get('host')}`;
  const link = `${origin}/portal/${deal.portal_token}`;
  const cScope = personalChatScope('', user);
  const chat = db
    .prepare(`SELECT id, firma_id, masul_id, kanal, tg_phone FROM suhbatlar WHERE ${cScope.sql} AND mijoz_id = ? ORDER BY id DESC LIMIT 1`)
    .get(...cScope.params, Number(deal.mijoz_id)) as { id: number; firma_id: number; masul_id: number; kanal: string; tg_phone: string } | undefined;
  const ownChat = chat && isChatOwnedByUser(chat, user) ? chat : undefined;

  if (ownChat) {
    const now = nowIso();
    db.prepare(`INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?, ?, 'xodim', ?, 0, ?, 'tg')`).run(
      Number(deal.firma_id),
      ownChat.id,
      `Portal: ${link}`,
      now
    );
    db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ? WHERE id = ?`).run(`Portal: ${link}`, now, ownChat.id);
  }
  res.json({ ok: true, link, sentToChat: Boolean(ownChat) });
});

// ---------------------------------------------------------------------------
// 5. CLIENTS + FILES
// ---------------------------------------------------------------------------

app.get('/api/clients', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = ownerViewScope('m', user, req.query.firma_id as string | undefined);
  const q = String(req.query.q || '').trim().toLowerCase();
  const sql = `SELECT m.*, f.nom as firma_nom, u.ism as masul_nom, u.rol as masul_rol,
                    (SELECT COUNT(*) FROM savdolar s WHERE s.mijoz_id = m.id) as deals_count
             FROM mijozlar m
             LEFT JOIN firmalar f ON f.id = m.firma_id
             LEFT JOIN users u ON u.id = m.masul_id
             WHERE ${sc.sql}
             ORDER BY m.id DESC`;
  let rows = db.prepare(sql).all(...sc.params) as Array<Record<string, unknown>>;

  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.ism || '').toLowerCase().includes(q) ||
        String(r.telefon || '').toLowerCase().includes(q) ||
        String(r.telegram || '').toLowerCase().includes(q) ||
        String(r.firma_nom || '').toLowerCase().includes(q)
    );
  }
  const todayMd = todayIso().slice(5);
  res.json(
    rows.map((r) => {
      const isOwnerOwned = String(r.masul_rol || '') === 'ega' || Number(r.firma_id || 0) === 0;
      return {
        ...r,
        firma_nom: isOwnerOwned ? "O'zimniki (Ega)" : String(r.firma_nom || `Firma #${r.firma_id}`),
        isBirthdayToday: Boolean(r.tugilgan_kun && String(r.tugilgan_kun).slice(5) === todayMd),
      };
    })
  );
});

app.get('/api/clients/:id', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('m', user);
  const client = db.prepare(`SELECT m.*, u.ism as masul_nom FROM mijozlar m LEFT JOIN users u ON u.id = m.masul_id WHERE m.id = ? AND ${sc.sql}`).get(id, ...sc.params) as
    | Record<string, unknown>
    | undefined;
  if (!client) return res.status(404).json({ error: 'NOT_FOUND' });

  const fid = Number(client.firma_id);
  const deals = db.prepare(`SELECT * FROM savdolar WHERE mijoz_id = ? AND firma_id = ? ORDER BY id DESC`).all(id, fid);
  const payments = db
    .prepare(`SELECT t.* FROM tolovlar t JOIN savdolar s ON s.id = t.savdo_id WHERE s.mijoz_id = ? AND t.firma_id = ? ORDER BY t.sana DESC`)
    .all(id, fid);
  const tasks = db.prepare(`SELECT * FROM vazifalar WHERE mijoz_id = ? AND firma_id = ? ORDER BY id DESC`).all(id, fid);
  const files = db.prepare(`SELECT * FROM fayllar WHERE mijoz_id = ? AND firma_id = ? ORDER BY id DESC`).all(id, fid);
  const chatSc = personalChatScope('', user);
  const chats = (
    db
      .prepare(`SELECT * FROM suhbatlar WHERE mijoz_id = ? AND ${chatSc.sql} ORDER BY id DESC`)
      .all(id, ...chatSc.params) as Array<{ firma_id: number; masul_id: number; kanal: string; tg_phone: string }>
  ).filter((c) => isChatOwnedByUser(c, user));
  const checklist = (firm?.hujjat_checklist || "Pasport,Viza,Sug'urta,Shartnoma").split(',').map((s) => s.trim()).filter(Boolean);

  res.json({ client, deals, payments, tasks, files, chats, checklist });
});

app.post('/api/clients', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const b = req.body || {};
  if (!String(b.ism || '').trim()) return res.status(400).json({ error: 'common.required' });

  let assignedUserId = user.id;
  if (user.rol !== 'xodim' && b.masul_id) {
    const uid = Number(b.masul_id);
    const targetUser = db
      .prepare("SELECT id FROM users WHERE id = ? AND (firma_id = ? OR rol = 'ega')")
      .get(uid, fid) as { id: number } | undefined;
    if (!targetUser) return res.status(403).json({ error: 'FORBIDDEN_USER' });
    assignedUserId = targetUser.id;
  }

  const r = db
    .prepare(
      `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, tugilgan_kun, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(fid, assignedUserId, String(b.ism).trim(), String(b.telefon || ''), String(b.telegram || ''), String(b.manba || 'Telegram'), String(b.izoh || ''), String(b.tugilgan_kun || ''), nowIso());
  const id = Number(r.lastInsertRowid);
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'create', jadval: 'mijozlar', jadval_id: id, yangi: b, ip: clientIp(req) });
  res.status(201).json({ id });
});

app.put('/api/clients/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM mijozlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });
  const b = req.body || {};
  db.prepare(`UPDATE mijozlar SET ism = ?, telefon = ?, telegram = ?, manba = ?, izoh = ?, tugilgan_kun = ? WHERE id = ? AND firma_id = ?`).run(
    String(b.ism ?? old.ism),
    String(b.telefon ?? old.telefon),
    String(b.telegram ?? old.telegram),
    String(b.manba ?? old.manba),
    String(b.izoh ?? old.izoh),
    String(b.tugilgan_kun ?? old.tugilgan_kun),
    id,
    Number(old.firma_id)
  );
  logAudit({ firma_id: Number(old.firma_id), kim_id: user.id, amal: 'update', jadval: 'mijozlar', jadval_id: id, eski: old, yangi: b, ip: clientIp(req) });
  res.json({ ok: true });
});

app.delete('/api/clients/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM mijozlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });
  // Orphan files (30-day retention per §17)
  db.prepare(`UPDATE fayllar SET orphaned_at = ? WHERE mijoz_id = ? AND firma_id = ?`).run(nowIso(), id, Number(old.firma_id));
  db.prepare(`DELETE FROM mijozlar WHERE id = ? AND firma_id = ?`).run(id, Number(old.firma_id));
  logAudit({ firma_id: Number(old.firma_id), kim_id: user.id, amal: 'delete', jadval: 'mijozlar', jadval_id: id, eski: old, ip: clientIp(req) });
  res.json({ ok: true });
});

// Scoped file upload & download (§17)
app.post('/api/files', requireAuth, requireWriteAllowed, upload.single('file'), (req, res) => {
  const { user } = getReqUser(req);
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'NO_FILE' });

  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
  if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.txt'].includes(ext)) {
    return res.status(400).json({ error: 'INVALID_FILE_TYPE' });
  }

  const firmDir = path.join(UPLOAD_DIR, `f${fid}`);
  fs.mkdirSync(firmDir, { recursive: true });
  const storedName = `${crypto.randomUUID()}${ext}`;
  const relPath = `f${fid}/${storedName}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, relPath), file.buffer);

  const r = db
    .prepare(
      `INSERT INTO fayllar (firma_id, mijoz_id, savdo_id, nom, tur, holat, yol, hajm, kim_id, yaratilgan)
       VALUES (?, ?, ?, ?, ?, 'yuklangan', ?, ?, ?, ?)`
    )
    .run(
      fid,
      req.body?.mijoz_id ? Number(req.body.mijoz_id) : null,
      req.body?.savdo_id ? Number(req.body.savdo_id) : null,
      path.basename(file.originalname || storedName),
      String(req.body?.tur || 'Pasport'),
      relPath,
      file.size,
      user.id,
      nowIso()
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/files/:id/status', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const file = db.prepare(`SELECT * FROM fayllar WHERE id = ?`).get(id) as { firma_id: number } | undefined;
  if (!file) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && file.firma_id !== user.firma_id) return res.status(403).json({ error: 'FORBIDDEN' });
  const status = req.body?.holat === 'tasdiqlangan' ? 'tasdiqlangan' : 'yuklangan';
  db.prepare(`UPDATE fayllar SET holat = ? WHERE id = ?`).run(status, id);
  res.json({ ok: true });
});

app.get('/api/files/:id', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const file = db.prepare(`SELECT * FROM fayllar WHERE id = ?`).get(id) as
    | { firma_id: number; yol: string; nom: string }
    | undefined;
  if (!file) return res.status(404).send('Not found');
  if (user.rol !== 'ega' && file.firma_id !== user.firma_id) return res.status(403).send('Forbidden');
  const abs = path.resolve(UPLOAD_DIR, file.yol);
  if (!abs.startsWith(UPLOAD_DIR) || !fs.existsSync(abs)) return res.status(404).send('File missing');
  res.download(abs, file.nom);
});

// ---------------------------------------------------------------------------
// 6. CASH, DEBTS, TASKS
// ---------------------------------------------------------------------------

app.get('/api/cash', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'kassa')) return res.status(403).json({ error: 'FORBIDDEN' });
  const sc = scopeSql('k', user);
  const rows = db
    .prepare(
      `SELECT k.*, u.ism as kim_nom FROM kassa k LEFT JOIN users u ON u.id = k.kim_id
       WHERE ${sc.sql} ORDER BY k.sana DESC, k.id DESC`
    )
    .all(...sc.params) as Array<{ tur: string; summa: number }>;

  const income = rows.filter((r) => r.tur === 'kirim').reduce((s, r) => s + Number(r.summa), 0);
  const expense = rows.filter((r) => r.tur === 'chiqim').reduce((s, r) => s + Number(r.summa), 0);
  res.json({ rows, income, expense, balance: income - expense });
});

app.post('/api/cash', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'kassa')) return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const b = req.body || {};
  const summa = Number(b.summa || 0);
  if (summa <= 0) return res.status(400).json({ error: 'INVALID_AMOUNT' });
  const r = db
    .prepare(`INSERT INTO kassa (firma_id, tur, summa, izoh, kim_id, sana, yaratilgan) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(fid, b.tur === 'chiqim' ? 'chiqim' : 'kirim', summa, String(b.izoh || ''), user.id, String(b.sana || todayIso()), nowIso());
  const id = Number(r.lastInsertRowid);
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'create', jadval: 'kassa', jadval_id: id, yangi: b, ip: clientIp(req) });
  res.status(201).json({ id });
});

// ---------------- DAILY EXPENSES (RASXODLAR) ----------------
app.get('/api/expenses', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = ownerViewScope('r', user, req.query.firma_id as string | undefined);
  const from = String(req.query.from || '').trim();
  const to = String(req.query.to || '').trim();
  let sql = `SELECT r.*, u.ism as masul_nom, u.rol as masul_rol, f.nom as firma_nom, eu.ism as tahrir_kim_nom
             FROM rasxodlar r
             LEFT JOIN users u ON u.id = r.masul_id
             LEFT JOIN users eu ON eu.id = r.tahrir_kim_id
             LEFT JOIN firmalar f ON f.id = r.firma_id
             WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    sql += ` AND r.sana >= ?`;
    params.push(from);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    sql += ` AND r.sana <= ?`;
    params.push(to);
  }
  sql += ` ORDER BY r.sana DESC, r.id DESC LIMIT 300`;
  const rawRows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const rows = rawRows.map((r) => {
    const isOwnerOwned = String(r.masul_rol || '') === 'ega' || Number(r.firma_id || 0) === 0;
    let avvalgi: Record<string, unknown> | null = null;
    if (r.avvalgi_json) {
      try {
        const parsed = JSON.parse(String(r.avvalgi_json));
        if (parsed && typeof parsed === 'object') avvalgi = parsed as Record<string, unknown>;
      } catch {
        avvalgi = null;
      }
    }
    return {
      ...r,
      valyuta: String(r.valyuta || 'UZS'),
      summa: Number(r.summa || 0),
      firma_nom: isOwnerOwned ? "O'zimniki (Ega)" : String(r.firma_nom || `Firma #${r.firma_id}`),
      avvalgi,
      tahrir_soni: Number(r.tahrir_soni || 0),
      tahrir_vaqt: String(r.tahrir_vaqt || ''),
      tahrir_kim_nom: String(r.tahrir_kim_nom || ''),
    };
  });
  const totals: Record<string, number> = {};
  for (const r of rows) {
    const cur = r.valyuta === 'USD' ? 'USD' : 'UZS';
    totals[cur] = (totals[cur] || 0) + r.summa;
  }
  res.json({ rows, totals });
});

app.post('/api/expenses', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const b = req.body || {};
  // Owner can store personal expenses under firma_id = 0 ("O'zimniki") strictly hidden from all firms
  let fid = 0;
  if (user.rol === 'ega') {
    const rawFid = b.firma_id;
    const parsed = rawFid === 'mine' || rawFid === '' || rawFid === undefined || rawFid === null ? 0 : Number(rawFid);
    fid = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  } else {
    fid = effectiveFirmId(user, b.firma_id) ?? 0;
    if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  }
  const summa = Number(b.summa || 0);
  const izoh = String(b.izoh || '').trim().slice(0, 300);
  if (!Number.isFinite(summa) || summa <= 0 || !izoh) {
    return res.status(400).json({ error: 'INVALID_INPUT' });
  }
  const valyuta = String(b.valyuta || 'UZS').toUpperCase() === 'USD' ? 'USD' : 'UZS';
  const sana = /^\d{4}-\d{2}-\d{2}$/.test(String(b.sana || '')) ? String(b.sana) : todayIso();
  const r = db
    .prepare(
      `INSERT INTO rasxodlar (firma_id, masul_id, summa, valyuta, izoh, sana, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(fid, user.id, summa, valyuta, izoh, sana, nowIso());
  const id = Number(r.lastInsertRowid);
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'create', jadval: 'rasxodlar', jadval_id: id, yangi: { summa, valyuta, izoh, sana }, ip: clientIp(req) });
  res.status(201).json({ id });
});

app.put('/api/expenses/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM rasxodlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as
    | Record<string, unknown>
    | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });
  const b = req.body || {};
  const nextSumma = b.summa !== undefined ? Number(b.summa) : Number(old.summa || 0);
  const nextIzoh = b.izoh !== undefined ? String(b.izoh || '').trim().slice(0, 300) : String(old.izoh || '');
  const nextValyuta = b.valyuta !== undefined ? (String(b.valyuta).toUpperCase() === 'USD' ? 'USD' : 'UZS') : String(old.valyuta || 'UZS');
  const nextSana = b.sana !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(b.sana)) ? String(b.sana) : String(old.sana || todayIso());
  if (!Number.isFinite(nextSumma) || nextSumma <= 0 || !nextIzoh) {
    return res.status(400).json({ error: 'INVALID_INPUT' });
  }
  const prevSnap = {
    summa: Number(old.summa || 0),
    valyuta: String(old.valyuta || 'UZS'),
    izoh: String(old.izoh || ''),
    sana: String(old.sana || ''),
  };
  const changed =
    prevSnap.summa !== nextSumma ||
    prevSnap.valyuta !== nextValyuta ||
    prevSnap.izoh !== nextIzoh ||
    prevSnap.sana !== nextSana;
  const stamp = nowIso();
  if (changed) {
    db.prepare(
      `UPDATE rasxodlar
       SET summa = ?, valyuta = ?, izoh = ?, sana = ?,
           avvalgi_json = ?, tahrir_soni = COALESCE(tahrir_soni, 0) + 1, tahrir_vaqt = ?, tahrir_kim_id = ?
       WHERE id = ? AND firma_id = ?`
    ).run(nextSumma, nextValyuta, nextIzoh, nextSana, JSON.stringify(prevSnap), stamp, user.id, id, Number(old.firma_id || 0));
  }
  logAudit({ firma_id: Number(old.firma_id || 0), kim_id: user.id, amal: 'update', jadval: 'rasxodlar', jadval_id: id, eski: prevSnap, yangi: { summa: nextSumma, valyuta: nextValyuta, izoh: nextIzoh, sana: nextSana }, ip: clientIp(req) });
  res.json({ ok: true, edited: changed });
});

app.delete('/api/expenses/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT id, firma_id FROM rasxodlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as
    | { id: number; firma_id: number }
    | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });
  db.prepare(`DELETE FROM rasxodlar WHERE id = ? AND firma_id = ?`).run(id, old.firma_id);
  res.json({ ok: true });
});

// ---------------- STALE DATA CLEANUP (OWNER / BOSS SCOPED) ----------------
app.get('/api/admin/cleanup-preview', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const days = Math.max(7, Math.min(365, Number(req.query.days || 30)));
  const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);

  const chatScope = personalChatScope('', user);
  const unreadTg = (
    db.prepare(`SELECT COUNT(*) as c FROM suhbatlar WHERE kanal = 'tg' AND COALESCE(oqilmagan,0) > 0 AND ${chatScope.sql}`).get(...chatScope.params) as { c: number }
  ).c;

  const taskScope = scopeSql('', user);
  const doneTasks = (
    db.prepare(`SELECT COUNT(*) as c FROM vazifalar WHERE bajarildi = 1 AND (muddat = '' OR muddat < ?) AND ${taskScope.sql}`).get(cutoff, ...taskScope.params) as { c: number }
  ).c;

  const sentReminders =
    user.rol === 'ega'
      ? (db.prepare(`SELECT COUNT(*) as c FROM eslatmalar WHERE holat = 'yuborildi' AND substr(yuborilish, 1, 10) < ?`).get(cutoff) as { c: number }).c
      : (db.prepare(`SELECT COUNT(*) as c FROM eslatmalar WHERE firma_id = ? AND holat = 'yuborildi' AND substr(yuborilish, 1, 10) < ?`).get(user.firma_id ?? -1, cutoff) as { c: number }).c;

  const oldAudit =
    user.rol === 'ega'
      ? (db.prepare(`SELECT COUNT(*) as c FROM audit WHERE substr(vaqt, 1, 10) < ?`).get(cutoff) as { c: number }).c
      : (db.prepare(`SELECT COUNT(*) as c FROM audit WHERE firma_id = ? AND substr(vaqt, 1, 10) < ?`).get(user.firma_id ?? -1, cutoff) as { c: number }).c;

  res.json({ days, cutoff, unreadTg, doneTasks, sentReminders, oldAudit });
});

app.post('/api/admin/cleanup-stale', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const b = req.body || {};
  const days = Math.max(7, Math.min(365, Number(b.days || 30)));
  const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
  const cleared = { unreadTg: 0, doneTasks: 0, sentReminders: 0, oldAudit: 0 };

  if (b.resetUnreadTg) {
    const chatScope = personalChatScope('', user);
    const r = db
      .prepare(`UPDATE suhbatlar SET oqilmagan = 0 WHERE kanal = 'tg' AND COALESCE(oqilmagan,0) > 0 AND ${chatScope.sql}`)
      .run(...chatScope.params);
    cleared.unreadTg = Number(r.changes || 0);
  }
  if (b.deleteDoneTasks) {
    const taskScope = scopeSql('', user);
    const r = db
      .prepare(`DELETE FROM vazifalar WHERE bajarildi = 1 AND (muddat = '' OR muddat < ?) AND ${taskScope.sql}`)
      .run(cutoff, ...taskScope.params);
    cleared.doneTasks = Number(r.changes || 0);
  }
  if (b.deleteSentReminders) {
    const r =
      user.rol === 'ega'
        ? db.prepare(`DELETE FROM eslatmalar WHERE holat = 'yuborildi' AND substr(yuborilish, 1, 10) < ?`).run(cutoff)
        : db.prepare(`DELETE FROM eslatmalar WHERE firma_id = ? AND holat = 'yuborildi' AND substr(yuborilish, 1, 10) < ?`).run(user.firma_id ?? -1, cutoff);
    cleared.sentReminders = Number(r.changes || 0);
  }
  if (b.deleteOldAudit && user.rol === 'ega') {
    const r = db.prepare(`DELETE FROM audit WHERE substr(vaqt, 1, 10) < ?`).run(cutoff);
    cleared.oldAudit = Number(r.changes || 0);
  }

  logAudit({
    firma_id: user.firma_id ?? 0,
    kim_id: user.id,
    amal: 'cleanup',
    jadval: 'system',
    jadval_id: 0,
    yangi: { days, cleared },
    ip: clientIp(req),
  });
  res.json({ ok: true, cleared });
});

app.get('/api/debts', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'qarzlar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const sc = scopeSql('s', user);
  const deals = db
    .prepare(
      `SELECT s.*, m.ism as mijoz_nom, m.telefon as mijoz_tel,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       WHERE ${sc.sql} AND s.bosqich IN ('yopildi','taklif','jarayonda')
       ORDER BY s.muddat ASC`
    )
    .all(...sc.params) as Array<Record<string, unknown>>;

  const todayMs = new Date(todayIso()).getTime();
  const debtors = deals
    .map((d) => {
      const debt = Math.max(0, Number(d.summa || 0) - Number(d.tolangan || 0));
      const dueMs = d.muddat ? new Date(String(d.muddat)).getTime() : todayMs;
      const daysOverdue = Math.max(0, Math.floor((todayMs - dueMs) / 86400000));
      return { ...d, qarz: debt, daysOverdue };
    })
    .filter((d) => d.qarz > 0);

  const totalDebt = debtors.reduce((sum, d) => sum + d.qarz, 0);
  res.json({ debtors, totalDebt, count: debtors.length });
});

app.post('/api/debts/:dealId/remind', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const dealId = Number(req.params.dealId);
  const deal = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND firma_id = ?`).get(dealId, user.firma_id!) as Record<string, unknown> | undefined;
  if (!deal) return res.status(404).json({ error: 'NOT_FOUND' });
  const today = todayIso();
  db.prepare(
    `INSERT OR IGNORE INTO eslatmalar (firma_id, savdo_id, mijoz_id, tur, yuborilish, kanal, holat, matn, dedupe_key)
     VALUES (?, ?, ?, 'qarz', ?, 'tg', 'kutilmoqda', ?, ?)`
  ).run(
    user.firma_id!,
    dealId,
    deal.mijoz_id ? Number(deal.mijoz_id) : null,
    nowIso(),
    `To'lov eslatmasi: ${deal.yonalish}`,
    `qarz:${dealId}:${today}:${Date.now()}`
  );
  res.json({ ok: true });
});

app.get('/api/tasks', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = scopeSql('t', user);
  const rows = db
    .prepare(
      `SELECT t.*, m.ism as mijoz_nom, u.ism as masul_nom
       FROM vazifalar t
       LEFT JOIN mijozlar m ON m.id = t.mijoz_id
       LEFT JOIN users u ON u.id = t.masul_id
       WHERE ${sc.sql}
       ORDER BY t.bajarildi ASC, t.muddat ASC, t.id DESC`
    )
    .all(...sc.params);
  res.json(rows);
});

app.post('/api/tasks', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const b = req.body || {};
  if (!String(b.matn || '').trim()) return res.status(400).json({ error: 'common.required' });
  let assignId = user.id;
  if (user.rol !== 'xodim' && b.masul_id) {
    const candidate = db
      .prepare('SELECT id FROM users WHERE id = ? AND firma_id = ? AND faol = 1')
      .get(Number(b.masul_id), fid) as { id: number } | undefined;
    if (candidate) assignId = candidate.id;
    else if (user.rol === 'ega') assignId = Number(b.masul_id);
  }
  const r = db
    .prepare(`INSERT INTO vazifalar (firma_id, masul_id, mijoz_id, matn, muddat, bajarildi, yaratilgan) VALUES (?, ?, ?, ?, ?, 0, ?)`)
    .run(fid, assignId, b.mijoz_id ? Number(b.mijoz_id) : null, String(b.matn).trim(), String(b.muddat || todayIso()), nowIso());
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/tasks/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const task = db.prepare(`SELECT * FROM vazifalar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!task) return res.status(404).json({ error: 'NOT_FOUND' });
  const b = req.body || {};
  let assignId = Number(task.masul_id);
  if (user.rol !== 'xodim' && b.masul_id !== undefined) {
    const cand = db
      .prepare('SELECT id FROM users WHERE id = ? AND firma_id = ? AND faol = 1')
      .get(Number(b.masul_id), Number(task.firma_id)) as { id: number } | undefined;
    if (cand) assignId = cand.id;
  }
  db.prepare(`UPDATE vazifalar SET matn = ?, muddat = ?, masul_id = ?, bajarildi = ? WHERE id = ? AND firma_id = ?`).run(
    String(b.matn ?? task.matn).trim().slice(0, 500),
    String(b.muddat ?? task.muddat).slice(0, 20),
    assignId,
    b.bajarildi !== undefined ? (b.bajarildi ? 1 : 0) : Number(task.bajarildi || 0),
    id,
    Number(task.firma_id)
  );
  res.json({ ok: true });
});

app.delete('/api/tasks/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  db.prepare(`DELETE FROM vazifalar WHERE id = ? AND ${sc.sql}`).run(id, ...sc.params);
  res.json({ ok: true });
});

app.put('/api/tasks/:id/toggle', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const task = db.prepare(`SELECT * FROM vazifalar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as { bajarildi: number } | undefined;
  if (!task) return res.status(404).json({ error: 'NOT_FOUND' });
  db.prepare(`UPDATE vazifalar SET bajarildi = ? WHERE id = ?`).run(task.bajarildi ? 0 : 1, id);
  res.json({ ok: true, bajarildi: task.bajarildi ? 0 : 1 });
});

// ---------------------------------------------------------------------------
// 7. UNIFIED INBOX + AI (baho / javob / xulosa / tekshir) — 1:1 Telegram sync
// ---------------------------------------------------------------------------

const CHAT_SSE_CLIENTS = new Map<number, Set<Response>>();

function emitChatUpdate(userId: number, payload?: { chatId?: number; kind?: string }) {
  const listeners = CHAT_SSE_CLIENTS.get(userId);
  if (!listeners || listeners.size === 0) return;
  const msg = `event: update\ndata: ${JSON.stringify({ ts: Date.now(), ...(payload || {}) })}\n\n`;
  for (const clientRes of listeners) {
    try {
      clientRes.write(msg);
    } catch {
      listeners.delete(clientRes);
    }
  }
}

function enqueueTgAction(params: {
  firma_id: number;
  user_id: number;
  suhbat_id?: number | null;
  tashqi_id?: string;
  action: 'read_ack' | 'edit_msg' | 'delete_msg' | 'sync_dialogs';
  tg_msg_id?: number | null;
  xabar_id?: number | null;
  payload?: string;
}) {
  try {
    // Avoid queueing duplicate pending read_ack / sync_dialogs for the same peer
    if (params.action === 'sync_dialogs') {
      const existing = db
        .prepare(`SELECT id FROM tg_actions WHERE user_id = ? AND action = 'sync_dialogs' AND status IN ('pending','running') LIMIT 1`)
        .get(params.user_id) as { id: number } | undefined;
      if (existing) return existing.id;
    }
    if (params.action === 'read_ack' && params.suhbat_id) {
      db.prepare(`UPDATE tg_actions SET status = 'superseded' WHERE user_id = ? AND suhbat_id = ? AND action = 'read_ack' AND status = 'pending'`).run(
        params.user_id,
        params.suhbat_id
      );
    }
    const r = db
      .prepare(
        `INSERT INTO tg_actions (firma_id, user_id, suhbat_id, tashqi_id, action, tg_msg_id, xabar_id, payload, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      )
      .run(
        params.firma_id || 0,
        params.user_id,
        params.suhbat_id ?? null,
        String(params.tashqi_id || ''),
        params.action,
        params.tg_msg_id ?? null,
        params.xabar_id ?? null,
        String(params.payload || '').slice(0, 2000),
        nowIso()
      );
    return Number(r.lastInsertRowid);
  } catch (err) {
    console.error('[tg_actions]', err);
    return 0;
  }
}

function getChatDigest(user: AuthUser): string {
  const sc = personalChatScope('c', user);
  const cRow = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(c.oqilmagan),0) as unread, COALESCE(MAX(c.oxirgi_vaqt),'') as max_t,
              COALESCE(MAX(c.tg_last_synced_at),'') as max_sync
       FROM suhbatlar c WHERE ${sc.sql}`
    )
    .get(...sc.params) as { cnt: number; unread: number; max_t: string; max_sync: string };
  const mRow = db
    .prepare(
      `SELECT COUNT(*) as mcnt, COALESCE(MAX(x.id),0) as mid, COALESCE(MAX(x.yuborilgan),0) as myub,
              COALESCE(SUM(CASE WHEN x.yuborilgan = 3 THEN 1 ELSE 0 END),0) as read_cnt,
              COALESCE(MAX(x.edited_at),'') as max_edit
       FROM xabarlar x JOIN suhbatlar c ON c.id = x.suhbat_id WHERE ${sc.sql}`
    )
    .get(...sc.params) as { mcnt: number; mid: number; myub: number; read_cnt: number; max_edit: string };
  return `${cRow.cnt}|${cRow.unread}|${cRow.max_t}|${cRow.max_sync}|${mRow.mcnt}|${mRow.mid}|${mRow.myub}|${mRow.read_cnt}|${mRow.max_edit}`;
}

function recomputeChatLastMessage(suhbatId: number) {
  const last = db
    .prepare(`SELECT matn, vaqt FROM xabarlar WHERE suhbat_id = ? ORDER BY vaqt DESC, id DESC LIMIT 1`)
    .get(suhbatId) as { matn: string; vaqt: string } | undefined;
  if (last) {
    db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ? WHERE id = ?`).run(
      String(last.matn || '').slice(0, 300),
      String(last.vaqt || nowIso()),
      suhbatId
    );
  } else {
    db.prepare(`UPDATE suhbatlar SET oxirgi_matn = '' WHERE id = ?`).run(suhbatId);
  }
}

app.get('/api/chats/stream', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let listeners = CHAT_SSE_CLIENTS.get(user.id);
  if (!listeners) {
    listeners = new Set<Response>();
    CHAT_SSE_CLIENTS.set(user.id, listeners);
  }
  listeners.add(res);

  let lastDigest = '';
  try {
    lastDigest = getChatDigest(user);
  } catch {
    // ignore
  }
  res.write(`event: ready\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);

  // Watch SQLite changes written externally by bridge.py so Telegram events appear near-instantly
  const watchTimer = setInterval(() => {
    try {
      const next = getChatDigest(user);
      if (next !== lastDigest) {
        lastDigest = next;
        res.write(`event: update\ndata: ${JSON.stringify({ ts: Date.now(), kind: 'db' })}\n\n`);
      } else {
        res.write(`: ping\n\n`);
      }
    } catch {
      // ignore transient sqlite busy
    }
  }, 1500);

  req.on('close', () => {
    clearInterval(watchTimer);
    listeners?.delete(res);
    if (listeners && listeners.size === 0) {
      CHAT_SSE_CLIENTS.delete(user.id);
    }
  });
});

app.post('/api/chats/sync', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const actionId = enqueueTgAction({
    firma_id: Number(user.firma_id || 0),
    user_id: user.id,
    action: 'sync_dialogs',
  });
  emitChatUpdate(user.id, { kind: 'sync' });
  res.json({ ok: true, actionId });
});

app.get('/api/chats', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = personalChatScope('c', user);
  const channel = String(req.query.kanal || 'all');
  const q = String(req.query.q || '').trim();
  const limit = Math.min(200, Math.max(20, Number(req.query.limit) || 120));
  let sql = `SELECT c.*, u.ism as masul_nom FROM suhbatlar c LEFT JOIN users u ON u.id = c.masul_id WHERE ${sc.sql} AND COALESCE(c.tashqi_id,'') NOT IN ('777000','42777')`;
  const params: Array<string | number> = [...sc.params];
  if (channel !== 'all' && ['tg', 'ig', 'wa'].includes(channel)) {
    sql += ` AND c.kanal = ?`;
    params.push(channel);
  }
  if (q) {
    const like = `%${q}%`;
    sql += ` AND (c.ism LIKE ? OR c.oxirgi_matn LIKE ? OR COALESCE(c.tg_username,'') LIKE ? OR COALESCE(c.tg_peer_phone,'') LIKE ?)`;
    params.push(like, like, like, like);
  }
  sql += ` ORDER BY c.oxirgi_vaqt DESC, c.id DESC LIMIT ?`;
  params.push(limit);
  const rows = (db.prepare(sql).all(...params) as Array<Record<string, unknown>>).filter((c) =>
    isChatOwnedByUser(
      {
        firma_id: c.firma_id as number | null,
        masul_id: c.masul_id as number | null,
        kanal: c.kanal as string | null,
        tg_phone: c.tg_phone as string | null,
      },
      user
    )
  );
  // Deduplicate any legacy split rows for the exact same Telegram peer
  const deduped: Array<Record<string, unknown>> = [];
  const seenPeers = new Set<string>();
  for (const r of rows) {
    const ext = String(r.tashqi_id || '').trim();
    const key = ext ? `${r.masul_id}:${r.kanal}:${ext}` : `id:${r.id}`;
    if (seenPeers.has(key)) continue;
    seenPeers.add(key);
    deduped.push(r);
  }
  res.json(deduped);
});

app.get('/api/chats/media/:filename', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const filename = String(req.params.filename || '').trim();
  if (!isSafeMediaFilename(filename)) {
    return res.status(400).json({ error: 'INVALID_FILENAME' });
  }

  const sc = personalChatScope('s', user);
  const row = db
    .prepare(
      `SELECT x.fayl_yol, x.media_type, x.media_name, s.firma_id, s.masul_id, s.kanal, s.tg_phone
       FROM xabarlar x
       JOIN suhbatlar s ON s.id = x.suhbat_id
       WHERE x.fayl_yol = ? AND ${sc.sql}
       LIMIT 1`
    )
    .get(filename, ...sc.params) as Record<string, unknown> | undefined;

  if (
    !row ||
    !isChatOwnedByUser(
      {
        firma_id: row.firma_id as number | null,
        masul_id: row.masul_id as number | null,
        kanal: row.kanal as string | null,
        tg_phone: row.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }

  const fullPath = path.resolve(CHAT_MEDIA_DIR, filename);
  if (!fullPath.startsWith(CHAT_MEDIA_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const ext = path.extname(filename).toLowerCase();
  if (
    row.media_type === 'file' &&
    row.media_name &&
    !['.jpg', '.jpeg', '.png', '.webp', '.gif', '.ogg', '.opus', '.mp3', '.m4a', '.wav', '.webm', '.mp4', '.mov', '.m4v', '.pdf'].includes(ext)
  ) {
    const safeName = String(row.media_name).replace(/[\r\n"]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  }
  return res.sendFile(fullPath);
});

app.get('/api/chats/:id/messages', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = personalChatScope('c', user);
  const chat = db.prepare(`SELECT c.* FROM suhbatlar c WHERE c.id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  if (Number(chat.oqilmagan || 0) > 0) {
    db.prepare(`UPDATE suhbatlar SET oqilmagan = 0 WHERE id = ? AND masul_id = ?`).run(id, user.id);
    if (String(chat.kanal || '') === 'tg' && /^\d+$/.test(String(chat.tashqi_id || '').trim())) {
      const maxRow = db
        .prepare(`SELECT COALESCE(MAX(tg_msg_id), 0) as max_id FROM xabarlar WHERE suhbat_id = ? AND kim = 'mijoz'`)
        .get(id) as { max_id: number };
      enqueueTgAction({
        firma_id: Number(chat.firma_id || 0),
        user_id: user.id,
        suhbat_id: id,
        tashqi_id: String(chat.tashqi_id),
        action: 'read_ack',
        tg_msg_id: Number(maxRow?.max_id || 0) || null,
      });
    }
    emitChatUpdate(user.id, { chatId: id, kind: 'read' });
  }
  const messages = db.prepare(`SELECT * FROM xabarlar WHERE suhbat_id = ? ORDER BY vaqt ASC, id ASC`).all(id);
  res.json({ chat: { ...chat, oqilmagan: 0 }, messages });
});

app.post('/api/chats/:id/reply', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  const text = String(req.body?.matn || '').trim();
  if (!text) return res.status(400).json({ error: 'EMPTY_MESSAGE' });

  const rawReplyTgId = Number(req.body?.reply_to_tg_id || 0);
  const replyToTgId = Number.isInteger(rawReplyTgId) && rawReplyTgId > 0 ? rawReplyTgId : null;
  let replyPreview = String(req.body?.reply_preview || '').trim().slice(0, 120);
  if (replyToTgId && !replyPreview) {
    const refMsg = db
      .prepare(`SELECT matn FROM xabarlar WHERE suhbat_id = ? AND tg_msg_id = ? LIMIT 1`)
      .get(id, replyToTgId) as { matn: string } | undefined;
    if (refMsg) replyPreview = String(refMsg.matn || '').trim().slice(0, 120);
  }

  const now = nowIso();
  const r = db
    .prepare(
      `INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal, reply_to_tg_id, reply_preview)
       VALUES (?, ?, 'xodim', ?, 0, ?, ?, ?, ?)`
    )
    .run(Number(chat.firma_id), id, text, now, String(chat.kanal || 'tg'), replyToTgId, replyPreview);
  const firstReply = chat.birinchi_javob_vaqt ? String(chat.birinchi_javob_vaqt) : now;
  db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, birinchi_javob_vaqt = ?, oqilmagan = 0 WHERE id = ? AND masul_id = ?`).run(
    text.slice(0, 300),
    now,
    firstReply,
    id,
    user.id
  );
  emitChatUpdate(user.id, { chatId: id, kind: 'reply' });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.patch('/api/chats/:id/messages/:msgId', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const msgId = Number(req.params.msgId);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  const msg = db.prepare(`SELECT * FROM xabarlar WHERE id = ? AND suhbat_id = ?`).get(msgId, id) as Record<string, unknown> | undefined;
  if (!msg) return res.status(404).json({ error: 'NOT_FOUND' });
  if (msg.kim !== 'xodim') return res.status(403).json({ error: 'FORBIDDEN' });
  if (msg.media_type === 'call') return res.status(400).json({ error: 'CANNOT_EDIT_CALL' });

  const newText = String(req.body?.matn || '').trim().slice(0, 2000);
  if (!newText) return res.status(400).json({ error: 'EMPTY_MESSAGE' });
  const editAt = nowIso();
  db.prepare(`UPDATE xabarlar SET matn = ?, edited_at = ? WHERE id = ? AND suhbat_id = ?`).run(newText, editAt, msgId, id);
  recomputeChatLastMessage(id);

  if (String(chat.kanal || '') === 'tg' && Number(msg.tg_msg_id || 0) > 0 && /^\d+$/.test(String(chat.tashqi_id || '').trim())) {
    enqueueTgAction({
      firma_id: Number(chat.firma_id || 0),
      user_id: user.id,
      suhbat_id: id,
      tashqi_id: String(chat.tashqi_id),
      action: 'edit_msg',
      tg_msg_id: Number(msg.tg_msg_id),
      xabar_id: msgId,
      payload: newText,
    });
  }
  emitChatUpdate(user.id, { chatId: id, kind: 'edit' });
  res.json({ ok: true, edited_at: editAt, matn: newText });
});

app.delete('/api/chats/:id/messages/:msgId', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const msgId = Number(req.params.msgId);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  const msg = db.prepare(`SELECT * FROM xabarlar WHERE id = ? AND suhbat_id = ?`).get(msgId, id) as Record<string, unknown> | undefined;
  if (!msg) return res.status(404).json({ error: 'NOT_FOUND' });

  db.prepare(`DELETE FROM xabarlar WHERE id = ? AND suhbat_id = ?`).run(msgId, id);
  recomputeChatLastMessage(id);

  if (String(chat.kanal || '') === 'tg' && Number(msg.tg_msg_id || 0) > 0 && /^\d+$/.test(String(chat.tashqi_id || '').trim())) {
    enqueueTgAction({
      firma_id: Number(chat.firma_id || 0),
      user_id: user.id,
      suhbat_id: id,
      tashqi_id: String(chat.tashqi_id),
      action: 'delete_msg',
      tg_msg_id: Number(msg.tg_msg_id),
      xabar_id: msgId,
    });
  }
  emitChatUpdate(user.id, { chatId: id, kind: 'delete' });
  res.json({ ok: true });
});

app.post('/api/chats/:id/media', requireAuth, requireWriteAllowed, chatUpload.single('file'), (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  const file = req.file;
  if (!file || !file.buffer?.length) {
    return res.status(400).json({ error: 'NO_FILE' });
  }
  const requestedType = String(req.body?.media_type || '').trim();
  const classified = classifyChatMedia(file.mimetype, file.originalname, requestedType);
  if (!classified) {
    return res.status(400).json({ error: 'UNSUPPORTED_FILE_TYPE' });
  }

  const storedName = `${crypto.randomUUID()}${classified.ext}`;
  const fullPath = path.resolve(CHAT_MEDIA_DIR, storedName);
  if (!fullPath.startsWith(CHAT_MEDIA_DIR + path.sep)) {
    return res.status(400).json({ error: 'INVALID_FILENAME' });
  }
  fs.writeFileSync(fullPath, file.buffer);

  const caption = String(req.body?.matn || '').trim().slice(0, 2000);
  const mediaName = String(file.originalname || storedName).replace(/[\r\n\\\/]/g, '_').slice(0, 120);
  const textToStore = chatMediaPreview(classified.mediaType, caption, mediaName);
  const rawReplyTgId = Number(req.body?.reply_to_tg_id || 0);
  const replyToTgId = Number.isInteger(rawReplyTgId) && rawReplyTgId > 0 ? rawReplyTgId : null;
  const replyPreview = String(req.body?.reply_preview || '').trim().slice(0, 120);
  const now = nowIso();
  const r = db
    .prepare(
      `INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal, fayl_yol, media_type, media_name, reply_to_tg_id, reply_preview)
       VALUES (?, ?, 'xodim', ?, 0, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(chat.firma_id),
      id,
      textToStore,
      now,
      String(chat.kanal || 'tg'),
      storedName,
      classified.mediaType,
      mediaName,
      replyToTgId,
      replyPreview
    );
  const firstReply = chat.birinchi_javob_vaqt ? String(chat.birinchi_javob_vaqt) : now;
  db.prepare(
    `UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, birinchi_javob_vaqt = ?, oqilmagan = 0 WHERE id = ? AND masul_id = ?`
  ).run(textToStore.slice(0, 300), now, firstReply, id, user.id);

  emitChatUpdate(user.id, { chatId: id, kind: 'media' });
  res.status(201).json({
    id: Number(r.lastInsertRowid),
    fayl_yol: storedName,
    media_type: classified.mediaType,
    media_name: mediaName,
    matn: textToStore,
  });
});

app.post('/api/chats/:id/assign', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'boshliq' && user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  // Personal Telegram chats are strictly bound to their phone owner and cannot be reassigned to another user.
  if (chat.kanal === 'tg') {
    return res.status(403).json({ error: 'PERSONAL_TELEGRAM_LOCKED' });
  }
  const masulId = Number(req.body?.masul_id);
  const targetUser = db.prepare(`SELECT id, firma_id FROM users WHERE id = ? AND faol = 1`).get(masulId) as { id: number; firma_id: number | null } | undefined;
  if (!targetUser || targetUser.firma_id !== chat.firma_id) {
    return res.status(400).json({ error: 'INVALID_USER' });
  }
  db.prepare(`UPDATE suhbatlar SET masul_id = ? WHERE id = ? AND firma_id = ?`).run(masulId, id, Number(chat.firma_id));
  res.json({ ok: true });
});

app.post('/api/chats/:id/convert', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (
    !chat ||
    !isChatOwnedByUser(
      {
        firma_id: chat.firma_id as number | null,
        masul_id: chat.masul_id as number | null,
        kanal: chat.kanal as string | null,
        tg_phone: chat.tg_phone as string | null,
      },
      user
    )
  ) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  if (chat.mijoz_id) return res.json({ clientId: chat.mijoz_id });

  const r = db
    .prepare(`INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan) VALUES (?, ?, ?, '', '', ?, '', ?)`)
    .run(Number(chat.firma_id), user.id, String(chat.ism || 'Client'), String(chat.kanal || 'tg').toUpperCase(), nowIso());
  const clientId = Number(r.lastInsertRowid);
  db.prepare(`UPDATE suhbatlar SET mijoz_id = ? WHERE id = ? AND masul_id = ?`).run(clientId, id, user.id);
  res.status(201).json({ clientId });
});

// AI endpoints (§12)
app.post('/api/ai/baho', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const messageId = Number(req.body?.messageId);
  const sc = personalChatScope('s', user);
  const msg = db
    .prepare(
      `SELECT x.*, s.firma_id, s.masul_id, s.kanal, s.tg_phone
       FROM xabarlar x JOIN suhbatlar s ON s.id = x.suhbat_id
       WHERE x.id = ? AND ${sc.sql}`
    )
    .get(messageId, ...sc.params) as
    | { id: number; firma_id: number; masul_id: number; kanal: string; tg_phone: string; matn: string; suhbat_id: number }
    | undefined;
  if (!msg || !isChatOwnedByUser(msg, user)) return res.status(404).json({ error: 'NOT_FOUND' });

  const prev = db
    .prepare(`SELECT matn FROM xabarlar WHERE suhbat_id = ? AND id < ? AND kim = 'mijoz' ORDER BY id DESC LIMIT 1`)
    .get(msg.suhbat_id, msg.id) as { matn: string } | undefined;

  const prompt = `Client message: "${prev?.matn || '—'}"\nEmployee reply: "${msg.matn}"\nRate quality 0-100.`;
  const result = await runAiTask(msg.firma_id, 'baho', prompt);
  if (!result.ok) {
    return res.status(503).json({ error: result.error || 'AI_UNAVAILABLE' });
  }
  const ballMatch = result.text.match(/BALL:\s*(\d{1,3})/i);
  const ball = ballMatch ? Math.max(0, Math.min(100, parseInt(ballMatch[1], 10))) : 80;
  db.prepare(`UPDATE xabarlar SET baho = ?, ball = ? WHERE id = ?`).run(result.text, ball, msg.id);
  res.json({ ok: true, baho: result.text, ball, provider: result.provider, cached: result.cached });
});

app.post('/api/ai/javob', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const chatId = Number(req.body?.chatId);
  const sc = personalChatScope('', user);
  const chat = db.prepare(`SELECT * FROM suhbatlar WHERE id = ? AND ${sc.sql}`).get(chatId, ...sc.params) as
    | { id: number; firma_id: number; masul_id: number; kanal: string; tg_phone: string }
    | undefined;
  if (!chat || !isChatOwnedByUser(chat, user)) return res.status(404).json({ error: 'NOT_FOUND' });
  const recent = db.prepare(`SELECT kim, matn FROM xabarlar WHERE suhbat_id = ? ORDER BY id DESC LIMIT 6`).all(chat.id) as Array<{ kim: string; matn: string }>;
  const transcript = recent.reverse().map((m) => `${m.kim}: ${m.matn}`).join('\n');
  const result = await runAiTask(chat.firma_id, 'javob', `Suggest 3 short reply options in Uzbek:\n${transcript}`);
  if (!result.ok) return res.status(503).json({ error: result.error || 'AI_UNAVAILABLE' });
  res.json({ ok: true, text: result.text, provider: result.provider, cached: result.cached });
});

app.post('/api/ai/tahrir-hisobot', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = resolveMailFirmId(user) ?? 0;
  const report = await buildEditedChatReport({
    firmaId: fid,
    userId: user.id,
    userName: user.ism,
    locale: (user.til || firm?.til || 'uz') as 'uz' | 'ru' | 'en',
  });

  // Send strictly to THIS user's own Telegram bot chat when linked
  let sentToBot = false;
  const botToken =
    firm?.bot_token ||
    ((db.prepare("SELECT bot_token FROM firmalar WHERE bot_token != '' ORDER BY id ASC LIMIT 1").get() as { bot_token: string } | undefined)
      ?.bot_token ||
      process.env.BOT_TOKEN ||
      '');
  if (botToken && user.tg_chat && report.chatCount > 0) {
    const resp = await tgSendPlain(botToken, user.tg_chat, report.text);
    sentToBot = Boolean(resp?.ok);
  }

  res.json({
    ok: report.ok,
    text: report.text,
    chatCount: report.chatCount,
    sentToBot,
    error: report.error || '',
  });
});

app.post('/api/ai/xulosa', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  const prompt = String(req.body?.prompt || '').slice(0, 2000);
  if (!fid || !prompt) return res.status(400).json({ error: 'INVALID_INPUT' });
  const result = await runAiTask(fid, 'xulosa', prompt);
  if (!result.ok) return res.status(503).json({ error: result.error || 'AI_UNAVAILABLE' });
  res.json({ ok: true, text: result.text, provider: result.provider, cached: result.cached });
});

app.post('/api/ai/tekshir', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  const findings = String(req.body?.findings || '').slice(0, 2000);
  if (!fid) return res.status(400).json({ error: 'INVALID_INPUT' });
  const result = await runAiTask(fid, 'tekshir', `Give 3 top priorities for this agency health report:\n${findings}`);
  if (!result.ok) return res.status(503).json({ error: result.error || 'AI_UNAVAILABLE' });
  res.json({ ok: true, text: result.text, provider: result.provider, cached: result.cached });
});

app.get('/api/ai/usage', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  res.json(getMonthlyUsage(fid));
});

app.post('/api/ai/test', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const results = await testAiProviders(fid);
  res.json({ results, usage: getMonthlyUsage(fid) });
});

app.post('/api/ai/chat', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id) ?? 1;
  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages: Array<{ role: 'user' | 'assistant'; text: string }> = rawMessages
    .filter((m: unknown): m is { role?: string; text?: string } => Boolean(m && typeof m === 'object'))
    .map((m: { role?: string; text?: string }) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      text: String(m.text || '').slice(0, 1200),
    }))
    .filter((m: { role: 'user' | 'assistant'; text: string }) => m.text.trim().length > 0);
  if (messages.length === 0) return res.status(400).json({ error: 'EMPTY_MESSAGE' });

  const locale = normalizeLocale(String(req.body?.locale || user.til || 'uz'));
  const result = await chatWithAssistant({
    firmaId: fid,
    userRole: user.rol,
    userName: user.ism,
    locale,
    messages,
  });
  if (!result.ok) {
    return res.status(503).json({ error: result.error || 'AI_UNAVAILABLE' });
  }
  res.json({ ok: true, text: result.text, provider: result.provider });
});

// ---------------------------------------------------------------------------
// 8. TELEGRAM BOT WORKBENCH + VOICE-TO-DEAL (§8)
// ---------------------------------------------------------------------------

app.post('/api/bot/message', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const result = await handleBotTextMessage({
    firmaId: fid,
    userId: user.id,
    userName: user.ism,
    userRole: user.rol,
    locale: user.til || firm?.til || 'uz',
    text: String(req.body?.text || ''),
    ip: clientIp(req),
  });
  res.json(result);
});

app.post('/api/bot/callback', requireAuth, requireWriteAllowed, (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const action = String(req.body?.action || '') as 'ok' | 'edit' | 'del';
  const dealId = Number(req.body?.dealId);
  if (!['ok', 'edit', 'del'].includes(action) || !dealId) {
    return res.status(400).json({ error: 'INVALID_ACTION' });
  }
  const result = handleBotCallback({
    firmaId: fid,
    userId: user.id,
    userRole: user.rol,
    locale: user.til || firm?.til || 'uz',
    dealId,
    action,
    ip: clientIp(req),
  });
  res.json(result);
});

app.post('/api/bot/voice', requireAuth, requireWriteAllowed, upload.single('audio'), async (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const locale = user.til || firm?.til || 'uz';

  if (!req.file) return res.status(400).json({ error: 'NO_AUDIO' });
  if (req.file.size > 5 * 1024 * 1024) return res.status(400).json({ error: 'AUDIO_TOO_LARGE' });

  const mime = req.file.mimetype || 'audio/ogg';
  const base64 = req.file.buffer.toString('base64');
  const tr = await transcribeVoiceAudio(fid, base64, mime);

  if (!tr.ok || !tr.text) {
    const missingMsg =
      locale === 'ru'
        ? 'Для голосовых сообщений нужен GEMINI_API_KEY. Пожалуйста, отправьте текстом.'
        : locale === 'en'
        ? 'Voice transcription requires GEMINI_API_KEY. Please type your deal note.'
        : 'Ovozli xabar uchun GEMINI_API_KEY kerak. Iltimos, yozib yuboring.';
    return res.status(503).json({ reply: missingMsg, error: tr.error || 'NO_GEMINI_KEY' });
  }

  const processed = await handleBotTextMessage({
    firmaId: fid,
    userId: user.id,
    userName: user.ism,
    userRole: user.rol,
    locale,
    text: tr.text,
    voiceTranscript: tr.text,
    ip: clientIp(req),
  });
  res.json({ ...processed, transcript: tr.text });
});

app.get('/api/bot/kpi', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  res.json({ text: buildUserKpiSummary(fid, user.id, user.til || firm?.til || 'uz') });
});

app.post('/api/bot/menu-sync', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const token = resolveTgBotToken(0);
  if (!token) return res.status(400).json({ ok: false, error: 'NO_BOT_TOKEN' });
  const result = await syncBotMenuAndCommands(token);
  res.json(result);
});

app.get('/api/bot/subscribers', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const rows = db
    .prepare('SELECT chat_id, username, first_name, active, joined_at, updated_at FROM bot_subscribers ORDER BY updated_at DESC LIMIT 200')
    .all() as Array<{ active: number }>;
  const activeRow = db.prepare('SELECT COUNT(*) as c FROM bot_subscribers WHERE active = 1').get() as { c: number };
  const totalRow = db.prepare('SELECT COUNT(*) as c FROM bot_subscribers').get() as { c: number };
  res.json({ activeCount: activeRow.c, totalCount: totalRow.c, items: rows });
});

app.post('/api/bot/broadcast', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'EMPTY_TEXT' });
  const token = resolveTgBotToken(0);
  if (!token) return res.status(400).json({ error: 'NO_BOT_TOKEN' });
  const result = await broadcastToSubscribers(text.slice(0, 3900), token);
  logAudit({ firma_id: 1, kim_id: user.id, amal: 'broadcast', jadval: 'bot_subscribers', jadval_id: 0, yangi: { sent: result.sent, total: result.total }, ip: clientIp(req) });
  res.json({ ok: true, ...result });
});

// ---------------------------------------------------------------------------
// 9. KPI, REPORTS, HEALTH, REMINDERS
// ---------------------------------------------------------------------------

app.get('/api/kpi', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (!fid) return res.json({ rows: [], myRank: null, total: 0 });
  const period = String(req.query.period || 'month');
  const sortKey = String(req.query.sort || 'ball');
  const today = todayIso();
  const dateFilter = period === 'last_month'
    ? (() => {
        const d = new Date();
        d.setMonth(d.getMonth() - 1);
        return d.toISOString().slice(0, 7);
      })()
    : today.slice(0, 7);

  const employees = db
    .prepare(`SELECT id, ism, rol, oylik_maqsad, bonus_foiz FROM users WHERE firma_id = ? AND faol = 1 AND rol IN ('xodim','boshliq')`)
    .all(fid) as Array<{ id: number; ism: string; rol: string; oylik_maqsad: number; bonus_foiz: number }>;

  const extraByUser = new Map<number, { revenue: number; clientsCount: number; tasksDone: number; tasksTotal: number }>();

  const inputs = employees.map((emp) => {
    const deals = db
      .prepare(`SELECT bosqich, summa, xarajat FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?`)
      .all(fid, emp.id, `${dateFilter}%`) as Array<{ bosqich: string; summa: number; xarajat: number }>;
    const closed = deals.filter((d) => d.bosqich === 'yopildi');
    const profit = closed.reduce((s, d) => s + (d.summa - d.xarajat), 0);
    const revenue = closed.reduce((s, d) => s + Number(d.summa || 0), 0);
    const clientsCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM mijozlar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?`)
        .get(fid, emp.id, `${dateFilter}%`) as { c: number }
    ).c;
    const taskRow = db
      .prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN bajarildi = 1 THEN 1 ELSE 0 END) as done FROM vazifalar WHERE firma_id = ? AND masul_id = ? AND muddat LIKE ?`)
      .get(fid, emp.id, `${dateFilter}%`) as { total: number; done: number | null };
    extraByUser.set(emp.id, {
      revenue,
      clientsCount: Number(clientsCount || 0),
      tasksDone: Number(taskRow.done || 0),
      tasksTotal: Number(taskRow.total || 0),
    });

    const aiRows = db
      .prepare(
        `SELECT x.ball FROM xabarlar x JOIN suhbatlar s ON s.id = x.suhbat_id
         WHERE s.firma_id = ? AND s.masul_id = ? AND x.ball IS NOT NULL AND x.vaqt LIKE ?`
      )
      .all(fid, emp.id, `${dateFilter}%`) as Array<{ ball: number }>;
    const chatRows = db
      .prepare(`SELECT kelgan_vaqt, birinchi_javob_vaqt FROM suhbatlar WHERE firma_id = ? AND masul_id = ? AND kelgan_vaqt != '' AND birinchi_javob_vaqt != ''`)
      .all(fid, emp.id) as Array<{ kelgan_vaqt: string; birinchi_javob_vaqt: string }>;
    const replyMins = chatRows
      .map((c) => (new Date(c.birinchi_javob_vaqt.replace(' ', 'T') + 'Z').getTime() - new Date(c.kelgan_vaqt.replace(' ', 'T') + 'Z').getTime()) / 60000)
      .filter((m) => Number.isFinite(m) && m >= 0);

    return {
      userId: emp.id,
      name: emp.ism,
      target: emp.oylik_maqsad || 1500,
      bonusPct: emp.bonus_foiz || 10,
      profit,
      closedDeals: closed.length,
      totalDeals: deals.length,
      aiScores: aiRows.map((a) => a.ball),
      firstReplyMinutes: replyMins,
    };
  });

  const ranked = rankKpis(inputs).map((r) => ({
    ...r,
    ...(extraByUser.get(r.userId) || { revenue: 0, clientsCount: 0, tasksDone: 0, tasksTotal: 0 }),
  }));

  if (sortKey === 'foyda') ranked.sort((a, b) => b.profit - a.profit);
  else if (sortKey === 'savdo') ranked.sort((a, b) => b.closedDeals - a.closedDeals || b.totalDeals - a.totalDeals);
  else if (sortKey === 'aylanma') ranked.sort((a, b) => b.revenue - a.revenue);
  else if (sortKey === 'mijoz') ranked.sort((a, b) => b.clientsCount - a.clientsCount);
  else if (sortKey === 'vazifa') ranked.sort((a, b) => b.tasksDone - a.tasksDone);

  if (user.rol === 'xodim') {
    const mine = ranked.filter((r) => r.userId === user.id);
    return res.json({ rows: mine, myRank: mine[0]?.rank ?? null, total: ranked.length, period: dateFilter });
  }
  res.json({ rows: ranked, myRank: null, total: ranked.length, period: dateFilter });
});

app.get('/api/reports', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol === 'xodim') return res.status(403).json({ error: 'FORBIDDEN' });
  const sc = ownerViewScope('s', user, req.query.firma_id as string | undefined);
  const period = String(req.query.period || 'month');
  let start = `${todayIso().slice(0, 7)}-01`;
  if (period === 'today') start = todayIso();
  else if (period === 'last7') start = addDaysIso(-7);
  else if (period === 'all') start = '2000-01-01';

  const deals = db
    .prepare(
      `SELECT s.*, u.ism as masul_nom,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan
       FROM savdolar s LEFT JOIN users u ON u.id = s.masul_id
       WHERE ${sc.sql} AND substr(s.yaratilgan, 1, 10) >= ?`
    )
    .all(...sc.params, start) as Array<Record<string, unknown>>;

  const revenue = deals.reduce((s, d) => s + Number(d.summa || 0), 0);
  const cost = deals.reduce((s, d) => s + Number(d.xarajat || 0), 0);
  const profit = deals.filter((d) => d.bosqich === 'yopildi').reduce((s, d) => s + (Number(d.summa) - Number(d.xarajat)), 0);
  const debts = deals.reduce((s, d) => s + Math.max(0, Number(d.summa || 0) - Number(d.tolangan || 0)), 0);
  const closedCount = deals.filter((d) => d.bosqich === 'yopildi').length;
  const conversion = deals.length > 0 ? Math.round((closedCount / deals.length) * 100) : 0;

  const byEmpMap = new Map<string, { name: string; count: number; revenue: number; profit: number }>();
  const byStageMap = new Map<string, { stage: string; count: number; revenue: number }>();
  const byTypeMap = new Map<string, { type: string; count: number; revenue: number }>();

  for (const d of deals) {
    const emp = String(d.masul_nom || '—');
    const eRow = byEmpMap.get(emp) || { name: emp, count: 0, revenue: 0, profit: 0 };
    eRow.count += 1;
    eRow.revenue += Number(d.summa || 0);
    if (d.bosqich === 'yopildi') eRow.profit += Number(d.summa || 0) - Number(d.xarajat || 0);
    byEmpMap.set(emp, eRow);

    const st = String(d.bosqich || 'yangi');
    const sRow = byStageMap.get(st) || { stage: st, count: 0, revenue: 0 };
    sRow.count += 1;
    sRow.revenue += Number(d.summa || 0);
    byStageMap.set(st, sRow);

    const ty = String(d.tur || 'avia');
    const tRow = byTypeMap.get(ty) || { type: ty, count: 0, revenue: 0 };
    tRow.count += 1;
    tRow.revenue += Number(d.summa || 0);
    byTypeMap.set(ty, tRow);
  }

  res.json({
    summary: { revenue, cost, profit, debts, conversion, dealCount: deals.length, closedCount },
    byEmployee: Array.from(byEmpMap.values()),
    byStage: Array.from(byStageMap.values()),
    byType: Array.from(byTypeMap.values()),
  });
});

app.get('/api/health', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const scD = scopeSql('s', user);
  const scC = scopeSql('m', user);
  const scT = scopeSql('t', user);
  const scCh = personalChatScope('c', user);
  const fiveDaysAgo = addDaysIso(-5);
  const thirtyDaysAgo = addDaysIso(-30);
  const yesterday = `${addDaysIso(-1)} 23:59:59`;

  const stuckDeals = db
    .prepare(`SELECT s.id, s.yonalish, s.oxirgi_harakat FROM savdolar s WHERE ${scD.sql} AND s.bosqich IN ('yangi','jarayonda','taklif') AND substr(s.oxirgi_harakat,1,10) < ?`)
    .all(...scD.params, fiveDaysAgo);
  const overdueTasks = db
    .prepare(`SELECT t.id, t.matn, t.muddat FROM vazifalar t WHERE ${scT.sql} AND t.bajarildi = 0 AND t.muddat != '' AND t.muddat < ?`)
    .all(...scT.params, todayIso());
  const noDeadline = db
    .prepare(`SELECT s.id, s.yonalish FROM savdolar s WHERE ${scD.sql} AND s.bosqich IN ('yangi','jarayonda','taklif') AND (s.muddat IS NULL OR s.muddat = '')`)
    .all(...scD.params);
  const noPhone = db
    .prepare(`SELECT m.id, m.ism FROM mijozlar m WHERE ${scC.sql} AND (m.telefon IS NULL OR m.telefon = '')`)
    .all(...scC.params);
  const unread24h = (
    db
      .prepare(`SELECT c.id, c.firma_id, c.masul_id, c.kanal, c.tg_phone, c.ism, c.oxirgi_vaqt FROM suhbatlar c WHERE ${scCh.sql} AND c.oqilmagan > 0 AND c.oxirgi_vaqt < ?`)
      .all(...scCh.params, yesterday) as Array<{ id: number; firma_id: number; masul_id: number; kanal: string; tg_phone: string; ism: string; oxirgi_vaqt: string }>
  ).filter((c) => isChatOwnedByUser(c, user));
  const debtors30d = db
    .prepare(
      `SELECT s.id, s.yonalish, s.summa, s.muddat, COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as paid
       FROM savdolar s WHERE ${scD.sql} AND s.muddat != '' AND s.muddat < ?`
    )
    .all(...scD.params, thirtyDaysAgo)
    .filter((r: unknown) => {
      const row = r as { summa: number; paid: number };
      return row.summa - row.paid > 0;
    });

  const fid = effectiveFirmId(user);
  const aiUsage = fid ? getMonthlyUsage(fid) : { pct: 0, usedUsd: 0, limit: 6 };

  res.json({
    stuckDeals,
    overdueTasks,
    noDeadline,
    noPhone,
    unread24h,
    debtors30d,
    aiOver90: aiUsage.pct >= 90,
    aiUsage,
  });
});

app.get('/api/reminders', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'eslatmalar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = user.firma_id!;
  const rulesRaw = db.prepare(`SELECT kalit, qiymat FROM sozlamalar WHERE firma_id = ? AND kalit LIKE 'rule_%'`).all(fid) as Array<{
    kalit: string;
    qiymat: string;
  }>;
  const rules: Record<string, string> = {};
  for (const r of rulesRaw) rules[r.kalit] = r.qiymat;
  const log = db
    .prepare(`SELECT e.*, m.ism as mijoz_nom FROM eslatmalar e LEFT JOIN mijozlar m ON m.id = e.mijoz_id WHERE e.firma_id = ? ORDER BY e.id DESC LIMIT 50`)
    .all(fid);

  res.json({ enabled: Boolean(firm?.eslatma_yoqilgan), rules, log });
});

app.post('/api/reminders', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'eslatmalar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = user.firma_id!;
  const { enabled, rules } = req.body || {};
  db.prepare(`UPDATE firmalar SET eslatma_yoqilgan = ? WHERE id = ?`).run(enabled ? 1 : 0, fid);
  if (rules && typeof rules === 'object') {
    const ins = db.prepare(`INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)`);
    for (const [k, v] of Object.entries(rules as Record<string, unknown>)) {
      ins.run(fid, k, String(v));
    }
  }
  logAudit({ firma_id: fid, kim_id: user.id, amal: 'update', jadval: 'eslatmalar', jadval_id: fid, yangi: { enabled, rules }, ip: clientIp(req) });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 10. EMPLOYEES (BOSS), FIRMS & TARIFFS (EGA), AUDIT
// ---------------------------------------------------------------------------

app.get('/api/employees', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'xodimlar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const rows = db
    .prepare(
      `SELECT id, firma_id, ism, login, rol, token, tg_chat, telegram_raqam, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz
       FROM users WHERE firma_id = ? ORDER BY id ASC`
    )
    .all(user.firma_id!);
  res.json(rows);
});

app.post('/api/employees', requireAuth, requireWriteAllowed, (req, res) => {
  const { user, firm } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'xodimlar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const b = req.body || {};
  if (!b.ism || !b.login || !b.parol) return res.status(400).json({ error: 'common.required' });
  const cleanLogin = String(b.login).trim();
  const cleanPhone = String(b.telefon || '').trim();
  const exists = db.prepare(`SELECT id FROM users WHERE login = ?`).get(cleanLogin);
  if (exists) return res.status(400).json({ error: 'LOGIN_EXISTS' });
  if (cleanPhone && last9Digits(cleanPhone).length >= 9 && findTelegramPhoneConflict(cleanPhone)) {
    return res.status(409).json({ error: 'integ.phone_taken' });
  }

  const allowDirect = Number((firm as unknown as Record<string, unknown> | null)?.xodim_qoshish_ruxsat || 0) === 1;
  const parolHash = bcrypt.hashSync(String(b.parol), 8);

  if (!allowDirect) {
    const dupReq = db.prepare(`SELECT id FROM xodim_sorovlari WHERE login = ? AND holat = 'kutilmoqda'`).get(cleanLogin);
    if (dupReq) return res.status(400).json({ error: 'LOGIN_EXISTS' });
    const rr = db
      .prepare(
        `INSERT INTO xodim_sorovlari (firma_id, soragan_id, ism, login, parol_hash, telefon, rol, oylik_maqsad, bonus_foiz, holat, yaratilgan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'kutilmoqda', ?)`
      )
      .run(
        user.firma_id!,
        user.id,
        String(b.ism).trim(),
        cleanLogin,
        parolHash,
        String(b.telefon || ''),
        b.rol === 'boshliq' ? 'boshliq' : 'xodim',
        Number(b.oylik_maqsad || 1500),
        Number(b.bonus_foiz || 10),
        nowIso()
      );
    logAudit({ firma_id: user.firma_id, kim_id: user.id, amal: 'request_employee', jadval: 'xodim_sorovlari', jadval_id: Number(rr.lastInsertRowid), yangi: { ism: b.ism, login: cleanLogin }, ip: clientIp(req) });
    return res.status(202).json({ pending: true, requestId: Number(rr.lastInsertRowid) });
  }

  const token = randomToken(12);
  const r = db
    .prepare(
      `INSERT INTO users (firma_id, ism, login, parol, rol, token, telegram_raqam, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
    )
    .run(
      user.firma_id!,
      String(b.ism).trim(),
      cleanLogin,
      parolHash,
      b.rol === 'boshliq' ? 'boshliq' : 'xodim',
      token,
      cleanPhone,
      cleanPhone,
      nowIso(),
      normalizeLocale(b.til || user.til),
      Number(b.oylik_maqsad || 1500),
      Number(b.bonus_foiz || 10)
    );
  const id = Number(r.lastInsertRowid);
  logAudit({ firma_id: user.firma_id, kim_id: user.id, amal: 'create', jadval: 'users', jadval_id: id, yangi: { ism: b.ism, login: cleanLogin, rol: b.rol }, ip: clientIp(req) });
  res.status(201).json({ id, token, pending: false });
});

app.get('/api/employee-requests', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const rows =
    user.rol === 'ega'
      ? db
          .prepare(
            `SELECT r.id, r.firma_id, f.nom as firma_nom, r.ism, r.login, r.telefon, r.rol, r.oylik_maqsad, r.bonus_foiz, r.holat, r.yaratilgan, r.javob_vaqt, u.ism as soragan_nom
             FROM xodim_sorovlari r
             LEFT JOIN firmalar f ON f.id = r.firma_id
             LEFT JOIN users u ON u.id = r.soragan_id
             ORDER BY CASE WHEN r.holat = 'kutilmoqda' THEN 0 ELSE 1 END, r.id DESC`
          )
          .all()
      : db
          .prepare(
            `SELECT r.id, r.firma_id, f.nom as firma_nom, r.ism, r.login, r.telefon, r.rol, r.oylik_maqsad, r.bonus_foiz, r.holat, r.yaratilgan, r.javob_vaqt, u.ism as soragan_nom
             FROM xodim_sorovlari r
             LEFT JOIN firmalar f ON f.id = r.firma_id
             LEFT JOIN users u ON u.id = r.soragan_id
             WHERE r.firma_id = ?
             ORDER BY r.id DESC`
          )
          .all(user.firma_id!);
  res.json(rows);
});

app.post('/api/employee-requests/:id/approve', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const rq = db.prepare(`SELECT * FROM xodim_sorovlari WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!rq || rq.holat !== 'kutilmoqda') return res.status(404).json({ error: 'NOT_FOUND' });

  const exists = db.prepare(`SELECT id FROM users WHERE login = ?`).get(String(rq.login));
  if (exists) {
    db.prepare(`UPDATE xodim_sorovlari SET holat = 'rad', javob_vaqt = ? WHERE id = ?`).run(nowIso(), id);
    return res.status(400).json({ error: 'LOGIN_EXISTS' });
  }

  const token = randomToken(12);
  const rqPhone = String(rq.telefon || '').trim();
  const ur = db
    .prepare(
      `INSERT INTO users (firma_id, ism, login, parol, rol, token, telegram_raqam, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'uz', ?, ?)`
    )
    .run(
      Number(rq.firma_id),
      String(rq.ism),
      String(rq.login),
      String(rq.parol_hash),
      rq.rol === 'boshliq' ? 'boshliq' : 'xodim',
      token,
      rqPhone,
      rqPhone,
      nowIso(),
      Number(rq.oylik_maqsad || 1500),
      Number(rq.bonus_foiz || 10)
    );
  db.prepare(`UPDATE xodim_sorovlari SET holat = 'tasdiqlangan', javob_vaqt = ? WHERE id = ?`).run(nowIso(), id);
  logAudit({ firma_id: Number(rq.firma_id), kim_id: user.id, amal: 'approve_employee', jadval: 'users', jadval_id: Number(ur.lastInsertRowid), yangi: { login: rq.login }, ip: clientIp(req) });
  res.json({ ok: true, userId: Number(ur.lastInsertRowid) });
});

app.post('/api/employee-requests/:id/reject', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  db.prepare(`UPDATE xodim_sorovlari SET holat = 'rad', javob_vaqt = ? WHERE id = ? AND holat = 'kutilmoqda'`).run(nowIso(), id);
  res.json({ ok: true });
});

app.post('/api/firms/:id/toggle-emp-perm', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const f = db.prepare(`SELECT id, xodim_qoshish_ruxsat FROM firmalar WHERE id = ?`).get(id) as { id: number; xodim_qoshish_ruxsat: number } | undefined;
  if (!f) return res.status(404).json({ error: 'NOT_FOUND' });
  const next = f.xodim_qoshish_ruxsat ? 0 : 1;
  db.prepare(`UPDATE firmalar SET xodim_qoshish_ruxsat = ? WHERE id = ?`).run(next, id);
  res.json({ ok: true, xodim_qoshish_ruxsat: next });
});

app.put('/api/employees/:id/toggle', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'xodimlar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const target = db.prepare(`SELECT id, faol FROM users WHERE id = ? AND firma_id = ?`).get(id, user.firma_id!) as { id: number; faol: number } | undefined;
  if (!target) return res.status(404).json({ error: 'NOT_FOUND' });
  db.prepare(`UPDATE users SET faol = ? WHERE id = ?`).run(target.faol ? 0 : 1, id);
  res.json({ ok: true });
});

app.post('/api/employees/:id/regen-token', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'xodimlar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const token = randomToken(12);
  db.prepare(`UPDATE users SET token = ? WHERE id = ? AND firma_id = ?`).run(token, id, user.firma_id!);
  res.json({ ok: true, token });
});

app.get('/api/firms', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'firmalar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const rows = db
    .prepare(
      `SELECT f.*, t.nom as tarif_nom, t.narx_oy,
              (SELECT COUNT(*) FROM users u WHERE u.firma_id = f.id) as users_count,
              (SELECT COUNT(*) FROM savdolar s WHERE s.firma_id = f.id) as deals_count
       FROM firmalar f
       LEFT JOIN tariflar t ON t.id = f.tarif_id
       ORDER BY f.id ASC`
    )
    .all();
  res.json(rows);
});

app.post('/api/firms', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'firmalar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const b = req.body || {};
  if (!b.nom || !b.boss_login || !b.boss_password) return res.status(400).json({ error: 'common.required' });
  const bossPhone = String(b.telefon || '').trim();
  if (bossPhone && last9Digits(bossPhone).length >= 9 && findTelegramPhoneConflict(bossPhone)) {
    return res.status(409).json({ error: 'integ.phone_taken' });
  }
  const invite = randomToken(10).toUpperCase();
  const fr = db
    .prepare(
      `INSERT INTO firmalar (nom, telefon, holat, yaratilgan, taklif_kod, tarif_id, obuna_holati, obuna_tugashi)
       VALUES (?, ?, 'faol', ?, ?, ?, 'trial', ?)`
    )
    .run(String(b.nom).trim(), bossPhone, nowIso(), invite, Number(b.tarif_id || 1), addDaysIso(14));
  const firmId = Number(fr.lastInsertRowid);

  const bossToken = randomToken(12);
  db.prepare(
    `INSERT INTO users (firma_id, ism, login, parol, rol, token, telegram_raqam, telefon, faol, yaratilgan, til, oylik_maqsad, bonus_foiz)
     VALUES (?, ?, ?, ?, 'boshliq', ?, ?, ?, 1, ?, 'uz', 3000, 10)`
  ).run(firmId, String(b.boss_name || b.nom), String(b.boss_login).trim(), bcrypt.hashSync(String(b.boss_password), 8), bossToken, bossPhone, bossPhone, nowIso());

  logAudit({ firma_id: firmId, kim_id: user.id, amal: 'create', jadval: 'firmalar', jadval_id: firmId, yangi: { nom: b.nom, boss_login: b.boss_login }, ip: clientIp(req) });
  res.status(201).json({ id: firmId, invite, bossToken });
});

app.post('/api/firms/:id/extend', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'firmalar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const firm = db.prepare(`SELECT obuna_tugashi FROM firmalar WHERE id = ?`).get(id) as { obuna_tugashi: string } | undefined;
  if (!firm) return res.status(404).json({ error: 'NOT_FOUND' });
  const base = firm.obuna_tugashi && firm.obuna_tugashi > todayIso() ? new Date(firm.obuna_tugashi) : new Date();
  const nextExpiry = addDaysIso(30, base);
  db.prepare(`UPDATE firmalar SET obuna_holati = 'faol', obuna_tugashi = ? WHERE id = ?`).run(nextExpiry, id);
  res.json({ ok: true, obuna_tugashi: nextExpiry });
});

function revokeUserSessions(userIds: number[]) {
  if (userIds.length === 0) return;
  const set = new Set(userIds);
  for (const [sid, rec] of SESSIONS.entries()) {
    if ((rec.uid && set.has(rec.uid)) || (rec.pendingUid && set.has(rec.pendingUid))) {
      SESSIONS.delete(sid);
    }
  }
}

app.get('/api/firms/:id/users', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const firmId = Number(req.params.id);
  if (!Number.isInteger(firmId) || firmId <= 0) return res.status(400).json({ error: 'INVALID_ID' });
  const firm = db.prepare(`SELECT id, nom FROM firmalar WHERE id = ?`).get(firmId) as { id: number; nom: string } | undefined;
  if (!firm) return res.status(404).json({ error: 'NOT_FOUND' });
  const rows = db
    .prepare(
      `SELECT id, ism, login, rol, telefon, faol, yaratilgan, oylik_maqsad, bonus_foiz
       FROM users
       WHERE firma_id = ? AND rol != 'ega'
       ORDER BY CASE WHEN rol = 'boshliq' THEN 0 ELSE 1 END, id ASC`
    )
    .all(firmId);
  res.json({ firm, users: rows });
});

app.delete('/api/firms/:id/users/:userId', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const firmId = Number(req.params.id);
  const targetUserId = Number(req.params.userId);
  if (!Number.isInteger(firmId) || firmId <= 0 || !Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'INVALID_ID' });
  }
  const target = db
    .prepare(`SELECT id, ism, login, rol, firma_id FROM users WHERE id = ? AND firma_id = ?`)
    .get(targetUserId, firmId) as { id: number; ism: string; login: string; rol: string; firma_id: number } | undefined;
  if (!target) return res.status(404).json({ error: 'NOT_FOUND' });
  if (target.rol === 'ega') return res.status(403).json({ error: 'CANNOT_DELETE_OWNER' });

  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE mijozlar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE savdolar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE vazifalar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE suhbatlar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE aviabiletlar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE arxiv_yozuvlar SET masul_id = NULL WHERE firma_id = ? AND masul_id = ?`).run(firmId, targetUserId);
    db.prepare(`UPDATE xodim_sorovlari SET soragan_id = NULL WHERE firma_id = ? AND soragan_id = ?`).run(firmId, targetUserId);
    db.prepare(`DELETE FROM users WHERE id = ? AND firma_id = ? AND rol != 'ega'`).run(targetUserId, firmId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  revokeUserSessions([targetUserId]);
  logAudit({
    firma_id: firmId,
    kim_id: user.id,
    amal: 'delete',
    jadval: 'users',
    jadval_id: targetUserId,
    eski: { ism: target.ism, login: target.login, rol: target.rol },
    ip: clientIp(req),
  });
  res.json({ ok: true, deletedId: targetUserId });
});

app.delete('/api/firms/:id', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const firmId = Number(req.params.id);
  if (!Number.isInteger(firmId) || firmId <= 0) return res.status(400).json({ error: 'INVALID_ID' });
  const firm = db.prepare(`SELECT id, nom, taklif_kod FROM firmalar WHERE id = ?`).get(firmId) as
    | { id: number; nom: string; taklif_kod: string }
    | undefined;
  if (!firm) return res.status(404).json({ error: 'NOT_FOUND' });

  const firmUsers = db
    .prepare(`SELECT id FROM users WHERE firma_id = ? AND rol != 'ega'`)
    .all(firmId) as Array<{ id: number }>;
  const userIds = firmUsers.map((u) => u.id);

  db.exec('BEGIN');
  try {
    const tables = [
      'mijozlar',
      'savdolar',
      'tolovlar',
      'kassa',
      'vazifalar',
      'suhbatlar',
      'xabarlar',
      'fayllar',
      'eslatmalar',
      'tranzaksiyalar',
      'sozlamalar',
      'ai_sarf',
      'pochta_xatlari',
      'aviabiletlar',
      'bolimlar',
      'arxiv_yozuvlar',
      'xodim_sorovlari',
    ];
    for (const tbl of tables) {
      db.prepare(`DELETE FROM ${tbl} WHERE firma_id = ?`).run(firmId);
    }
    db.prepare(`DELETE FROM users WHERE firma_id = ? AND rol != 'ega'`).run(firmId);
    db.prepare(`UPDATE audit SET firma_id = NULL WHERE firma_id = ?`).run(firmId);
    db.prepare(`DELETE FROM firmalar WHERE id = ?`).run(firmId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  revokeUserSessions(userIds);

  // Clean up firm-specific uploaded files folder safely
  const firmUploadDir = path.resolve(UPLOAD_DIR, `f${firmId}`);
  if (firmUploadDir.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(firmUploadDir)) {
    fs.rmSync(firmUploadDir, { recursive: true, force: true });
  }

  logAudit({
    firma_id: null,
    kim_id: user.id,
    amal: 'delete',
    jadval: 'firmalar',
    jadval_id: firmId,
    eski: { nom: firm.nom, taklif_kod: firm.taklif_kod, deleted_users: userIds.length },
    ip: clientIp(req),
  });
  res.json({ ok: true, deletedId: firmId, deletedUsers: userIds.length });
});

app.get('/api/tariffs', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'tariflar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const tariffs = db.prepare(`SELECT * FROM tariflar ORDER BY narx_oy ASC`).all();
  const transactions = db
    .prepare(`SELECT tr.*, f.nom as firma_nom FROM tranzaksiyalar tr LEFT JOIN firmalar f ON f.id = tr.firma_id ORDER BY tr.id DESC LIMIT 50`)
    .all();
  res.json({ tariffs, transactions });
});

app.post('/api/tariffs', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'tariflar')) return res.status(403).json({ error: 'FORBIDDEN' });
  const b = req.body || {};
  const r = db
    .prepare(`INSERT INTO tariflar (nom, narx_oy, xodim_limiti, xususiyatlar) VALUES (?, ?, ?, ?)`)
    .run(String(b.nom || 'Custom'), Number(b.narx_oy || 49), Number(b.xodim_limiti || 10), String(b.xususiyatlar || ''));
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.get('/api/audit', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'audit')) return res.status(403).json({ error: 'FORBIDDEN' });
  const sc = user.rol === 'ega' ? { sql: '1=1', params: [] } : { sql: 'a.firma_id = ?', params: [user.firma_id!] };
  const rows = db
    .prepare(
      `SELECT a.*, u.ism as kim_nom, f.nom as firma_nom
       FROM audit a
       LEFT JOIN users u ON u.id = a.kim_id
       LEFT JOIN firmalar f ON f.id = a.firma_id
       WHERE ${sc.sql}
       ORDER BY a.id DESC LIMIT 150`
    )
    .all(...sc.params);
  res.json(rows);
});

app.delete('/api/audit/:id', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'audit')) return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'INVALID_INPUT' });
  if (user.rol === 'ega') {
    db.prepare(`DELETE FROM audit WHERE id = ?`).run(id);
  } else {
    db.prepare(`DELETE FROM audit WHERE id = ? AND firma_id = ?`).run(id, user.firma_id!);
  }
  res.json({ ok: true, id });
});

app.delete('/api/audit', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'audit')) return res.status(403).json({ error: 'FORBIDDEN' });
  const info =
    user.rol === 'ega'
      ? db.prepare(`DELETE FROM audit`).run()
      : db.prepare(`DELETE FROM audit WHERE firma_id = ?`).run(user.firma_id!);
  res.json({ ok: true, deleted: Number(info.changes || 0) });
});

// ---------------------------------------------------------------------------
// 11. SETTINGS & DESIGN (§4 & §9)
// ---------------------------------------------------------------------------

app.get('/api/settings', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  if (user.rol !== 'ega') {
    return res.json({ firm: null, usage: null, restricted: true });
  }
  const targetFirm = firm || (loadFirm(effectiveFirmId(user, req.query.firma_id) ?? 1));
  if (!targetFirm) return res.json({ firm: null, usage: null });
  res.json({
    firm: {
      ...targetFirm,
      bot_token_masked: targetFirm.bot_token ? `${targetFirm.bot_token.slice(0, 6)}...` : '',
    },
    usage: getMonthlyUsage(targetFirm.id),
  });
});

app.put('/api/settings', requireAuth, requireWriteAllowed, (req, res) => {
  const { user, firm } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const targetFirm = firm || loadFirm(effectiveFirmId(user, req.body?.firma_id) ?? 1);
  if (!targetFirm) return res.status(404).json({ error: 'NOT_FOUND' });
  const b = req.body || {};

  db.prepare(
    `UPDATE firmalar
     SET bot_token = ?, sms_raqam = ?, ig_account = ?, wa_raqam = ?, shartlar = ?, hujjat_checklist = ?, portal_kun = ?, eslatma_yoqilgan = ?
     WHERE id = ?`
  ).run(
    b.bot_token !== undefined ? String(b.bot_token) : targetFirm.bot_token,
    String(b.sms_raqam ?? targetFirm.sms_raqam),
    String(b.ig_account ?? targetFirm.ig_account),
    String(b.wa_raqam ?? targetFirm.wa_raqam),
    String(b.shartlar ?? targetFirm.shartlar),
    String(b.hujjat_checklist ?? targetFirm.hujjat_checklist),
    Math.max(1, Number(b.portal_kun ?? targetFirm.portal_kun)),
    b.eslatma_yoqilgan !== undefined ? (b.eslatma_yoqilgan ? 1 : 0) : targetFirm.eslatma_yoqilgan,
    targetFirm.id
  );
  logAudit({ firma_id: targetFirm.id, kim_id: user.id, amal: 'update', jadval: 'firmalar', jadval_id: targetFirm.id, yangi: { updated: true }, ip: clientIp(req) });
  res.json({ ok: true, firm: loadFirm(targetFirm.id) });
});

app.post('/api/settings/design', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const b = req.body || {};
  const mavzu = ['light', 'dark', 'fazo', 'auto'].includes(b.mavzu) ? b.mavzu : 'light';
  const rang = isValidHex(b.rang) ? b.rang.toUpperCase() : '#0146D1';
  const rang2 = b.rang2 && isValidHex(b.rang2) ? b.rang2.toUpperCase() : '';
  const fon = String(b.fon || 'none');
  const shaffoflik = Math.max(0, Math.min(90, Number(b.fon_shaffoflik ?? 72)));
  const blur = Math.max(0, Math.min(12, Number(b.fon_blur ?? 0)));
  const zichlik = b.zichlik === 'compact' ? 'compact' : 'comfortable';
  const radius = Number(b.radius) === 6 ? 6 : 14;

  // Save per user always; if boss, also persist firm-wide branding so PDF/portal match
  db.prepare(`UPDATE users SET mavzu = ?, rang = ?, rang2 = ?, fon = ? WHERE id = ?`).run(mavzu, rang, rang2, fon, user.id);
  if (firm && user.rol === 'boshliq') {
    db.prepare(
      `UPDATE firmalar SET mavzu = ?, rang = ?, rang2 = ?, fon = ?, fon_shaffoflik = ?, fon_blur = ?, zichlik = ?, radius = ? WHERE id = ?`
    ).run(mavzu, rang, rang2, fon, shaffoflik, blur, zichlik, radius, firm.id);
  }
  res.json({ ok: true, user: loadUserById(user.id), firm: loadFirm(user.firma_id) });
});

app.post('/api/settings/design/background', requireAuth, bgUpload.single('bg'), (req, res) => {
  const { user, firm } = getReqUser(req);
  if (!req.file) return res.status(400).json({ error: 'NO_FILE' });
  const ext = path.extname(req.file.originalname || '').toLowerCase();
  const isImage = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
  if (!isImage && !isVideo) {
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    return res.status(400).json({ error: 'INVALID_MEDIA' });
  }
  if (isImage && req.file.size > 4 * 1024 * 1024) {
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    return res.status(400).json({ error: 'BG_TOO_LARGE' });
  }
  if (isVideo && req.file.size > 40 * 1024 * 1024) {
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    return res.status(400).json({ error: 'BG_TOO_LARGE' });
  }

  const name = path.basename(req.file.path);
  const url = `/api/bg/${name}`;
  db.prepare(`UPDATE users SET fon = ? WHERE id = ?`).run(url, user.id);
  if (firm && user.rol === 'boshliq') {
    db.prepare(`UPDATE firmalar SET fon = ? WHERE id = ?`).run(url, firm.id);
  }
  res.json({ ok: true, url, mediaType: isVideo ? 'video' : 'image' });
});

app.get('/api/bg/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const abs = path.join(BG_UPLOAD_DIR, safeName);
  if (!fs.existsSync(abs)) return res.status(404).send('Not found');
  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };
  if (mimeMap[ext]) res.type(mimeMap[ext]);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(abs);
});

// ---------------------------------------------------------------------------
// 12. EXCEL EXPORTS & IMPORT WIZARD (§11)
// ---------------------------------------------------------------------------

function getExcelLocale(req: express.Request, user: { til?: string }): 'uz' | 'ru' | 'en' {
  const q = String(req.query.til || user?.til || 'uz').toLowerCase().slice(0, 2);
  if (q === 'ru' || q === 'en') return q;
  return 'uz';
}

function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

const EXCEL_LABELS = {
  uz: {
    dealsSheet: 'Savdolar',
    dealsFile: 'savdolar.xlsx',
    clientsSheet: 'Mijozlar',
    clientsFile: 'mijozlar.xlsx',
    debtsSheet: 'Qarzlar',
    debtsFile: 'qarzlar.xlsx',
    auditSheet: 'Audit',
    auditFile: 'audit.xlsx',
    expensesSheet: 'Rasxodlar',
    expensesFile: 'rasxodlar.xlsx',
    archiveSheet: 'Arxiv',
    archiveFile: 'arxiv.xlsx',
    archiveTplFile: 'arxiv_namuna.xlsx',
    sampleFile: 'namuna.xlsx',
    cols: {
      id: 'ID',
      date: 'Sana',
      client: 'Mijoz',
      type: 'Tur',
      route: "Yo'nalish",
      pax: 'Odam',
      netto: 'Netto (Tannarx)',
      brutto: 'Brutto (Sotuv)',
      paid: "To'langan",
      debt: 'Qarz',
      profit: 'Foyda / Zarar',
      currency: 'Valyuta',
      stage: 'Bosqich',
      responsible: "Mas'ul",
      name: 'Ism',
      phone: 'Telefon',
      telegram: 'Telegram',
      source: 'Manba',
      birthday: "Tug'ilgan kun",
      dueDate: 'Muddat',
      time: 'Vaqt',
      user: 'Foydalanuvchi',
      action: 'Amal',
      table: 'Jadval',
      before: 'Oldingi',
      after: 'Keyingi',
      firm: 'Firma',
      note: 'Sabab / Izoh',
      amount: 'Summa',
      month: 'Oy',
      title: 'Sarlavha',
      detail: 'Tafsilot',
    },
    stages: {
      yangi: 'Yangi',
      jarayonda: 'Jarayonda',
      taklif: 'Taklif',
      yopildi: 'Yopildi',
      bekor: 'Bekor',
    } as Record<string, string>,
    types: {
      avia: 'Aviabilet',
      tur: 'Tur paket',
      viza: 'Viza',
      visa: 'Viza',
      mehmonxona: 'Mehmonxona',
      savdo: 'Savdo',
      zarar: 'Zarar',
      mijoz: 'Mijoz',
      rasxod: 'Rasxod',
    } as Record<string, string>,
    summary: {
      totalDeals: 'Jami savdolar',
      totalProfit: 'Umumiy foyda (+)',
      totalLoss: 'Umumiy ziyon (-)',
      netProfit: 'Sof foyda (Savdolardan)',
      totalExpenses: 'Umumiy rasxod',
      overallNet: 'Yakuniy sof foyda (Rasxoddan keyin)',
      totalClients: 'Jami mijozlar',
      totalDebts: 'Jami qarzlar',
      totalAudit: 'Jami yozuvlar',
      totalRecords: 'Jami yozuvlar',
    },
  },
  ru: {
    dealsSheet: 'Сделки',
    dealsFile: 'sdelki.xlsx',
    clientsSheet: 'Клиенты',
    clientsFile: 'klienty.xlsx',
    debtsSheet: 'Долги',
    debtsFile: 'dolgi.xlsx',
    auditSheet: 'Аудит',
    auditFile: 'audit.xlsx',
    expensesSheet: 'Расходы',
    expensesFile: 'rashody.xlsx',
    archiveSheet: 'Архив',
    archiveFile: 'arhiv.xlsx',
    archiveTplFile: 'arhiv_shablon.xlsx',
    sampleFile: 'shablon.xlsx',
    cols: {
      id: 'ID',
      date: 'Дата',
      client: 'Клиент',
      type: 'Тип',
      route: 'Направление',
      pax: 'Чел.',
      netto: 'Нетто (Себест.)',
      brutto: 'Брутто (Продажа)',
      paid: 'Оплачено',
      debt: 'Долг',
      profit: 'Прибыль / Убыток',
      currency: 'Валюта',
      stage: 'Этап',
      responsible: 'Ответственный',
      name: 'Имя',
      phone: 'Телефон',
      telegram: 'Telegram',
      source: 'Источник',
      birthday: 'День рождения',
      dueDate: 'Срок',
      time: 'Время',
      user: 'Пользователь',
      action: 'Действие',
      table: 'Таблица',
      before: 'До',
      after: 'После',
      firm: 'Фирма',
      note: 'Причина / Комментарий',
      amount: 'Сумма',
      month: 'Месяц',
      title: 'Название',
      detail: 'Детали',
    },
    stages: {
      yangi: 'Новая',
      jarayonda: 'В работе',
      taklif: 'Предложение',
      yopildi: 'Закрыта',
      bekor: 'Отмена',
    } as Record<string, string>,
    types: {
      avia: 'Авиабилет',
      tur: 'Турпакет',
      viza: 'Виза',
      visa: 'Виза',
      mehmonxona: 'Отель',
      savdo: 'Сделка',
      zarar: 'Убыток',
      mijoz: 'Клиент',
      rasxod: 'Расход',
    } as Record<string, string>,
    summary: {
      totalDeals: 'Итого сделок',
      totalProfit: 'Общая прибыль (+)',
      totalLoss: 'Общий убыток (-)',
      netProfit: 'Чистая прибыль (от сделок)',
      totalExpenses: 'Итого расходы',
      overallNet: 'Итоговая чистая прибыль (после расходов)',
      totalClients: 'Всего клиентов',
      totalDebts: 'Итого долгов',
      totalAudit: 'Всего записей',
      totalRecords: 'Всего записей',
    },
  },
  en: {
    dealsSheet: 'Deals',
    dealsFile: 'deals.xlsx',
    clientsSheet: 'Clients',
    clientsFile: 'clients.xlsx',
    debtsSheet: 'Debts',
    debtsFile: 'debts.xlsx',
    auditSheet: 'Audit',
    auditFile: 'audit.xlsx',
    expensesSheet: 'Expenses',
    expensesFile: 'expenses.xlsx',
    archiveSheet: 'Archive',
    archiveFile: 'archive.xlsx',
    archiveTplFile: 'archive_template.xlsx',
    sampleFile: 'sample.xlsx',
    cols: {
      id: 'ID',
      date: 'Date',
      client: 'Client',
      type: 'Type',
      route: 'Route',
      pax: 'Pax',
      netto: 'Netto (Cost)',
      brutto: 'Brutto (Sale)',
      paid: 'Paid',
      debt: 'Debt',
      profit: 'Profit / Loss',
      currency: 'Currency',
      stage: 'Stage',
      responsible: 'Responsible',
      name: 'Name',
      phone: 'Phone',
      telegram: 'Telegram',
      source: 'Source',
      birthday: 'Birthday',
      dueDate: 'Due Date',
      time: 'Time',
      user: 'User',
      action: 'Action',
      table: 'Table',
      before: 'Before',
      after: 'After',
      firm: 'Firm',
      note: 'Reason / Note',
      amount: 'Amount',
      month: 'Month',
      title: 'Title',
      detail: 'Details',
    },
    stages: {
      yangi: 'New',
      jarayonda: 'In Progress',
      taklif: 'Proposal',
      yopildi: 'Closed',
      bekor: 'Cancelled',
    } as Record<string, string>,
    types: {
      avia: 'Flight Ticket',
      tur: 'Tour Package',
      viza: 'Visa',
      visa: 'Visa',
      mehmonxona: 'Hotel',
      savdo: 'Deal',
      zarar: 'Loss',
      mijoz: 'Client',
      rasxod: 'Expense',
    } as Record<string, string>,
    summary: {
      totalDeals: 'Total Deals',
      totalProfit: 'Total Profit (+)',
      totalLoss: 'Total Loss (-)',
      netProfit: 'Net Profit (Deals)',
      totalExpenses: 'Total Expenses',
      overallNet: 'Overall Net Profit (After Expenses)',
      totalClients: 'Total Clients',
      totalDebts: 'Total Debts',
      totalAudit: 'Total Records',
      totalRecords: 'Total Records',
    },
  },
};

app.get('/api/export/deals.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const sc = ownerViewScope('s', user, req.query.firma_id as string | undefined);
  const rows = db
    .prepare(
      `SELECT s.id, s.muddat, m.ism as mijoz, s.tur, s.yonalish, s.odam, s.xarajat, s.summa, s.valyuta,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as paid,
              s.bosqich, u.ism as masul
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN users u ON u.id = s.masul_id
       WHERE ${sc.sql} ORDER BY s.id DESC`
    )
    .all(...sc.params) as Array<Record<string, unknown>>;

  const expSc = ownerViewScope('r', user, req.query.firma_id as string | undefined);
  const expRows = db
    .prepare(`SELECT r.valyuta, COALESCE(SUM(r.summa), 0) as total FROM rasxodlar r WHERE ${expSc.sql} GROUP BY r.valyuta`)
    .all(...expSc.params) as Array<{ valyuta: string; total: number }>;
  const expByCur: Record<string, number> = {};
  for (const e of expRows) {
    const c = String(e.valyuta || 'UZS').toUpperCase() === 'USD' ? 'USD' : 'UZS';
    expByCur[c] = (expByCur[c] || 0) + Number(e.total || 0);
  }

  const byCur: Record<string, { count: number; pax: number; netto: number; brutto: number; paid: number; debt: number; profitPos: number; lossAbs: number }> = {};
  const mappedRows = rows.map((r) => {
    const cur = String(r.valyuta || 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD';
    const netto = Number(r.xarajat || 0);
    const brutto = Number(r.summa || 0);
    const paid = Number(r.paid || 0);
    const debt = Math.max(0, brutto - paid);
    const profit = brutto - netto;
    const pax = Number(r.odam || 1);
    if (!byCur[cur]) byCur[cur] = { count: 0, pax: 0, netto: 0, brutto: 0, paid: 0, debt: 0, profitPos: 0, lossAbs: 0 };
    byCur[cur].count += 1;
    byCur[cur].pax += pax;
    byCur[cur].netto += netto;
    byCur[cur].brutto += brutto;
    byCur[cur].paid += paid;
    byCur[cur].debt += debt;
    if (profit >= 0) byCur[cur].profitPos += profit;
    else byCur[cur].lossAbs += Math.abs(profit);

    const rawTur = String(r.tur || '').toLowerCase();
    const rawStage = String(r.bosqich || '').toLowerCase();
    return {
      id: Number(r.id),
      muddat: String(r.muddat || ''),
      mijoz: String(r.mijoz || ''),
      tur: L.types[rawTur] || String(r.tur || ''),
      yonalish: String(r.yonalish || ''),
      odam: pax,
      xarajat: roundMoney(netto),
      summa: roundMoney(brutto),
      paid: roundMoney(paid),
      debt: roundMoney(debt),
      profit: roundMoney(profit),
      valyuta: cur,
      bosqich: L.stages[rawStage] || String(r.bosqich || ''),
      masul: String(r.masul || ''),
    };
  });

  const currencies = Array.from(new Set([...Object.keys(byCur), ...Object.keys(expByCur)]));
  if (currencies.length === 0) currencies.push('USD');
  const summaryRows: Array<{ label: string; values: Record<string, string | number>; tone?: 'total' | 'profit' | 'loss' | 'debt' | 'expense' | 'net' }> = [];
  for (const cur of currencies) {
    const s = byCur[cur] || { count: 0, pax: 0, netto: 0, brutto: 0, paid: 0, debt: 0, profitPos: 0, lossAbs: 0 };
    const netDeals = s.profitPos - s.lossAbs;
    const expTotal = expByCur[cur] || 0;
    const overallNet = netDeals - expTotal;
    summaryRows.push({
      label: `${L.summary.totalDeals} (${cur}: ${s.count})`,
      values: {
        odam: s.pax,
        xarajat: roundMoney(s.netto),
        summa: roundMoney(s.brutto),
        paid: roundMoney(s.paid),
        debt: roundMoney(s.debt),
        profit: roundMoney(netDeals),
        valyuta: cur,
      },
      tone: 'total',
    });
    summaryRows.push({
      label: `${L.summary.totalProfit} (${cur})`,
      values: { profit: roundMoney(s.profitPos), valyuta: cur },
      tone: 'profit',
    });
    summaryRows.push({
      label: `${L.summary.totalLoss} (${cur})`,
      values: { profit: -roundMoney(s.lossAbs), valyuta: cur },
      tone: 'loss',
    });
    summaryRows.push({
      label: `${L.summary.totalExpenses} (${cur})`,
      values: { profit: -roundMoney(expTotal), valyuta: cur },
      tone: 'expense',
    });
    summaryRows.push({
      label: `${L.summary.overallNet} (${cur})`,
      values: { profit: roundMoney(overallNet), valyuta: cur },
      tone: overallNet >= 0 ? 'net' : 'loss',
    });
  }

  const buf = await buildStyledWorkbook({
    sheetName: L.dealsSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.id, key: 'id', width: 8 },
      { header: L.cols.date, key: 'muddat', width: 13 },
      { header: L.cols.client, key: 'mijoz', width: 22 },
      { header: L.cols.type, key: 'tur', width: 14 },
      { header: L.cols.route, key: 'yonalish', width: 28 },
      { header: L.cols.pax, key: 'odam', width: 8 },
      { header: L.cols.netto, key: 'xarajat', width: 16 },
      { header: L.cols.brutto, key: 'summa', width: 16 },
      { header: L.cols.paid, key: 'paid', width: 14 },
      { header: L.cols.debt, key: 'debt', width: 14 },
      { header: L.cols.profit, key: 'profit', width: 16 },
      { header: L.cols.currency, key: 'valyuta', width: 10 },
      { header: L.cols.stage, key: 'bosqich', width: 14 },
      { header: L.cols.responsible, key: 'masul', width: 20 },
    ],
    rows: mappedRows,
    summaryRows,
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.dealsFile}"`);
  res.send(buf);
});

app.get('/api/export/expenses.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const sc = scopeSql('r', user);
  const reqFirmId = user.rol === 'ega' ? Number(req.query.firma_id || 0) : 0;
  const from = String(req.query.from || '').trim();
  const to = String(req.query.to || '').trim();
  let sql = `SELECT r.id, r.sana, f.nom as firma_nom, u.ism as masul_nom, r.izoh, r.summa, r.valyuta
             FROM rasxodlar r
             LEFT JOIN users u ON u.id = r.masul_id
             LEFT JOIN firmalar f ON f.id = r.firma_id
             WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (user.rol === 'ega' && reqFirmId > 0) {
    sql += ` AND r.firma_id = ?`;
    params.push(reqFirmId);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    sql += ` AND r.sana >= ?`;
    params.push(from);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    sql += ` AND r.sana <= ?`;
    params.push(to);
  }
  sql += ` ORDER BY r.sana DESC, r.id DESC LIMIT 2000`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const totalsByCur: Record<string, { count: number; total: number }> = {};
  const mappedRows = rows.map((r) => {
    const cur = String(r.valyuta || 'UZS').toUpperCase() === 'USD' ? 'USD' : 'UZS';
    const amt = Number(r.summa || 0);
    if (!totalsByCur[cur]) totalsByCur[cur] = { count: 0, total: 0 };
    totalsByCur[cur].count += 1;
    totalsByCur[cur].total += amt;
    return {
      id: Number(r.id),
      sana: String(r.sana || ''),
      firma_nom: String(r.firma_nom || ''),
      masul_nom: String(r.masul_nom || ''),
      izoh: String(r.izoh || ''),
      summa: roundMoney(amt),
      valyuta: cur,
    };
  });

  const summaryRows = Object.entries(totalsByCur).map(([cur, t]) => ({
    label: `${L.summary.totalExpenses} (${cur}: ${t.count})`,
    values: { summa: roundMoney(t.total), valyuta: cur },
    tone: 'expense' as const,
  }));

  const buf = await buildStyledWorkbook({
    sheetName: L.expensesSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.id, key: 'id', width: 8 },
      { header: L.cols.date, key: 'sana', width: 13 },
      { header: L.cols.firm, key: 'firma_nom', width: 20 },
      { header: L.cols.responsible, key: 'masul_nom', width: 20 },
      { header: L.cols.note, key: 'izoh', width: 38 },
      { header: L.cols.amount, key: 'summa', width: 16 },
      { header: L.cols.currency, key: 'valyuta', width: 10 },
    ],
    rows: mappedRows,
    summaryRows:
      summaryRows.length > 0
        ? summaryRows
        : [{ label: `${L.summary.totalExpenses} (0)`, values: { summa: 0 }, tone: 'expense' }],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.expensesFile}"`);
  res.send(buf);
});

app.get('/api/export/clients.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const sc = scopeSql('m', user);
  const rows = db
    .prepare(`SELECT m.id, m.ism, m.telefon, m.telegram, m.manba, m.tugilgan_kun FROM mijozlar m WHERE ${sc.sql} ORDER BY m.id DESC`)
    .all(...sc.params) as Array<Record<string, unknown>>;
  const buf = await buildStyledWorkbook({
    sheetName: L.clientsSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.id, key: 'id', width: 8 },
      { header: L.cols.name, key: 'ism', width: 26 },
      { header: L.cols.phone, key: 'telefon', width: 18 },
      { header: L.cols.telegram, key: 'telegram', width: 20 },
      { header: L.cols.source, key: 'manba', width: 14 },
      { header: L.cols.birthday, key: 'tugilgan_kun', width: 14 },
    ],
    rows: rows.map((r) => ({
      id: Number(r.id),
      ism: String(r.ism || ''),
      telefon: String(r.telefon || ''),
      telegram: String(r.telegram || ''),
      manba: String(r.manba || ''),
      tugilgan_kun: String(r.tugilgan_kun || ''),
    })),
    summaryRows: [
      { label: `${L.summary.totalClients}: ${rows.length}`, values: {}, tone: 'total' },
    ],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.clientsFile}"`);
  res.send(buf);
});

app.get('/api/export/debts.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'qarzlar')) return res.status(403).send('Forbidden');
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const sc = scopeSql('s', user);
  const rows = db
    .prepare(
      `SELECT s.id, m.ism as mijoz, s.yonalish, s.summa, s.valyuta, s.muddat,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as paid
       FROM savdolar s LEFT JOIN mijozlar m ON m.id = s.mijoz_id WHERE ${sc.sql}`
    )
    .all(...sc.params) as Array<Record<string, unknown>>;

  const debtRows = rows.filter((r) => Number(r.summa) - Number(r.paid) > 0);
  const byCur: Record<string, { count: number; summa: number; paid: number; debt: number }> = {};
  const mappedRows = debtRows.map((r) => {
    const cur = String(r.valyuta || 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD';
    const summa = Number(r.summa || 0);
    const paid = Number(r.paid || 0);
    const debt = summa - paid;
    if (!byCur[cur]) byCur[cur] = { count: 0, summa: 0, paid: 0, debt: 0 };
    byCur[cur].count += 1;
    byCur[cur].summa += summa;
    byCur[cur].paid += paid;
    byCur[cur].debt += debt;
    return {
      id: Number(r.id),
      mijoz: String(r.mijoz || ''),
      yonalish: String(r.yonalish || ''),
      summa: roundMoney(summa),
      paid: roundMoney(paid),
      debt: roundMoney(debt),
      valyuta: cur,
      muddat: String(r.muddat || ''),
    };
  });

  const summaryRows = Object.entries(byCur).map(([cur, t]) => ({
    label: `${L.summary.totalDebts} (${cur}: ${t.count})`,
    values: {
      summa: roundMoney(t.summa),
      paid: roundMoney(t.paid),
      debt: roundMoney(t.debt),
      valyuta: cur,
    },
    tone: 'debt' as const,
  }));

  const buf = await buildStyledWorkbook({
    sheetName: L.debtsSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.id, key: 'id', width: 10 },
      { header: L.cols.client, key: 'mijoz', width: 24 },
      { header: L.cols.route, key: 'yonalish', width: 28 },
      { header: L.cols.amount, key: 'summa', width: 14 },
      { header: L.cols.paid, key: 'paid', width: 14 },
      { header: L.cols.debt, key: 'debt', width: 14 },
      { header: L.cols.currency, key: 'valyuta', width: 10 },
      { header: L.cols.dueDate, key: 'muddat', width: 14 },
    ],
    rows: mappedRows,
    summaryRows:
      summaryRows.length > 0
        ? summaryRows
        : [{ label: `${L.summary.totalDebts} (0)`, values: { summa: 0, paid: 0, debt: 0 }, tone: 'debt' }],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.debtsFile}"`);
  res.send(buf);
});

app.get('/api/export/audit.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'audit')) return res.status(403).send('Forbidden');
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const rows = db
    .prepare(
      user.rol === 'ega'
        ? `SELECT a.*, u.ism as kim_nom FROM audit a LEFT JOIN users u ON u.id = a.kim_id ORDER BY a.id DESC LIMIT 500`
        : `SELECT a.*, u.ism as kim_nom FROM audit a LEFT JOIN users u ON u.id = a.kim_id WHERE a.firma_id = ? ORDER BY a.id DESC LIMIT 500`
    )
    .all(...(user.rol === 'ega' ? [] : [user.firma_id!])) as Array<Record<string, unknown>>;

  const buf = await buildStyledWorkbook({
    sheetName: L.auditSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.time, key: 'vaqt', width: 20 },
      { header: L.cols.user, key: 'kim_nom', width: 20 },
      { header: L.cols.action, key: 'amal', width: 12 },
      { header: L.cols.table, key: 'jadval', width: 14 },
      { header: L.cols.id, key: 'jadval_id', width: 8 },
      { header: L.cols.before, key: 'eski', width: 32 },
      { header: L.cols.after, key: 'yangi', width: 32 },
    ],
    rows: rows.map((r) => ({
      vaqt: String(r.vaqt || ''),
      kim_nom: String(r.kim_nom || ''),
      amal: String(r.amal || ''),
      jadval: String(r.jadval || ''),
      jadval_id: Number(r.jadval_id || 0),
      eski: String(r.eski || ''),
      yangi: String(r.yangi || ''),
    })),
    summaryRows: [
      { label: `${L.summary.totalAudit}: ${rows.length}`, values: {}, tone: 'total' },
    ],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.auditFile}"`);
  res.send(buf);
});

app.get('/api/import/sample.xlsx', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const buf = await buildSampleImportWorkbook(loc);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.sampleFile}"`);
  res.send(buf);
});

app.post('/api/import/parse', requireAuth, upload.single('file'), async (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'import')) return res.status(403).json({ error: 'FORBIDDEN' });
  if (!req.file) return res.status(400).json({ error: 'NO_FILE' });

  const ext = path.extname(req.file.originalname || '').toLowerCase();
  if (ext === '.csv') {
    const text = req.file.buffer.toString('utf-8');
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const headers = (lines[0] || '').split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    const rows = lines.slice(1).map((line) => {
      const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => (obj[h] = vals[i] || ''));
      return obj;
    });
    return res.json({ headers, preview: rows.slice(0, 5), allRows: rows });
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(req.file.buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return res.status(400).json({ error: 'EMPTY_WORKBOOK' });

  const headers: string[] = [];
  ws.getRow(1).eachCell((cell, col) => {
    headers[col - 1] = String(cell.value ?? `Col${col}`).trim();
  });
  const rows: Array<Record<string, string>> = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      const v = row.getCell(idx + 1).value;
      obj[h] = v === null || v === undefined ? '' : String(v).trim();
    });
    if (Object.values(obj).some((v) => v !== '')) rows.push(obj);
  });

  res.json({ headers, preview: rows.slice(0, 5), allRows: rows });
});

app.post('/api/import/commit', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (!canAccessRoute(user.rol, 'import')) return res.status(403).json({ error: 'FORBIDDEN' });
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const { rows, mapping } = req.body as {
    rows: Array<Record<string, string>>;
    mapping: { name: string; phone: string; amount: string; date: string; stage: string; route: string };
  };

  let clientsAdded = 0;
  let dealsAdded = 0;
  let paymentsAdded = 0;
  let skipped = 0;

  for (const row of rows || []) {
    const name = String(row[mapping.name] || '').trim();
    const phone = String(row[mapping.phone] || '').trim();
    const route = String(row[mapping.route] || 'Imported deal').trim();
    const amount = Number(String(row[mapping.amount] || '0').replace(/[^\d.]/g, '')) || 0;
    const dateRaw = String(row[mapping.date] || todayIso()).slice(0, 10);
    const stage = String(row[mapping.stage] || 'yopildi').toLowerCase();

    if (!name && !phone) continue;

    // Dedupe client by last 9 digits of phone
    const last9 = last9Digits(phone);
    let clientId: number | null = null;
    if (last9) {
      const existing = db.prepare(`SELECT id, telefon FROM mijozlar WHERE firma_id = ?`).all(fid) as Array<{ id: number; telefon: string }>;
      const match = existing.find((e) => last9Digits(e.telefon) === last9);
      if (match) clientId = match.id;
    }
    if (!clientId && name) {
      const byName = db.prepare(`SELECT id FROM mijozlar WHERE firma_id = ? AND lower(ism) = lower(?)`).get(fid, name) as { id: number } | undefined;
      if (byName) clientId = byName.id;
    }
    if (!clientId) {
      const cr = db
        .prepare(`INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, manba, yaratilgan) VALUES (?, ?, ?, ?, 'Import', ?)`)
        .run(fid, user.id, name || phone, phone, nowIso());
      clientId = Number(cr.lastInsertRowid);
      clientsAdded++;
    }

    // Idempotent deal import check (client, amount, date)
    if (amount > 0) {
      const dup = db
        .prepare(`SELECT id FROM savdolar WHERE firma_id = ? AND mijoz_id = ? AND summa = ? AND muddat = ?`)
        .get(fid, clientId, amount, dateRaw);
      if (dup) {
        skipped++;
        continue;
      }
      const dr = db
        .prepare(
          `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, kanal, portal_token, portal_tugashi, yaratilgan)
           VALUES (?, ?, ?, ?, 'tur', ?, 1, ?, ?, 'USD', ?, ?, ?, 'import', ?, ?, ?)`
        )
        .run(fid, clientId, user.id, route, route, amount, Math.round(amount * 0.85), ['yangi', 'jarayonda', 'taklif', 'yopildi', 'sotilmadi'].includes(stage) ? stage : 'yopildi', dateRaw, nowIso(), `gt_${randomToken(24)}`, addDaysIso(30), nowIso());
      const dealId = Number(dr.lastInsertRowid);
      dealsAdded++;

      if (stage === 'yopildi' || stage === '') {
        db.prepare(`INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan) VALUES (?, ?, ?, ?, 'naqd', 'Imported payment', ?, 1, ?)`).run(
          fid,
          dealId,
          amount,
          dateRaw,
          user.id,
          nowIso()
        );
        paymentsAdded++;
      }
    }
  }

  logAudit({ firma_id: fid, kim_id: user.id, amal: 'import', jadval: 'savdolar', jadval_id: null, yangi: { clientsAdded, dealsAdded, paymentsAdded, skipped }, ip: clientIp(req) });
  res.json({ clients: clientsAdded, deals: dealsAdded, payments: paymentsAdded, skipped });
});

// ---------------------------------------------------------------------------
// 12B. PROFILE & ACTIVE SESSIONS
// ---------------------------------------------------------------------------

app.get('/api/profile/sessions', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const current = getSession(req);
  const list: Array<{ id: string; device: string; ip: string; lastActive: string; current: boolean }> = [];
  for (const [sid, data] of SESSIONS.entries()) {
    if (data.uid === user.id) {
      list.push({
        id: sid.slice(0, 10),
        device: parseDeviceLabel(data.ua),
        ip: data.ip || '127.0.0.1',
        lastActive: new Date(data.lastActive).toISOString().replace('T', ' ').slice(0, 16),
        current: sid === current?.sid,
      });
    }
  }
  res.json({ sessions: list.sort((a, b) => Number(b.current) - Number(a.current)) });
});

app.delete('/api/profile/sessions/:shortId', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const target = String(req.params.shortId);
  const current = getSession(req);
  for (const [sid, data] of SESSIONS.entries()) {
    if (data.uid === user.id && sid.startsWith(target) && sid !== current?.sid) {
      SESSIONS.delete(sid);
    }
  }
  res.json({ ok: true });
});

app.post('/api/profile/sessions/revoke-others', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const current = getSession(req);
  let removed = 0;
  for (const [sid, data] of SESSIONS.entries()) {
    if (data.uid === user.id && sid !== current?.sid) {
      SESSIONS.delete(sid);
      removed++;
    }
  }
  res.json({ ok: true, removed });
});

app.post('/api/profile/password', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'INVALID_PASSWORD' });
  }
  const row = db.prepare(`SELECT parol FROM users WHERE id = ?`).get(user.id) as { parol: string } | undefined;
  if (!row || !bcrypt.compareSync(String(oldPassword), row.parol)) {
    return res.status(400).json({ error: 'WRONG_OLD_PASSWORD' });
  }
  const hash = bcrypt.hashSync(String(newPassword), 10);
  db.prepare(`UPDATE users SET parol = ? WHERE id = ?`).run(hash, user.id);
  logAudit({ firma_id: user.firma_id, kim_id: user.id, amal: 'password_change', jadval: 'users', jadval_id: user.id, ip: clientIp(req) });
  res.json({ ok: true });
});

app.get('/api/profile/tg-info', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  const botToken = resolveBotTokenForUser(firm);
  const botUsername = botToken ? await resolveBotUsername(botToken) : '';
  const sessions = readTelegramSessions();
  const targetFirma = user.rol === 'ega' ? 0 : Number(user.firma_id || 0);
  const mySession = sessions.find((s) => s.userId === user.id && s.firmaId === targetFirma) || null;
  const effectivePhone = String(user.telegram_raqam || user.telefon || '').trim();
  const eskizConfigured = Boolean(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD);
  const twoFaActive = Boolean((botToken && user.tg_chat) || (eskizConfigured && effectivePhone));

  res.json({
    firmaId: targetFirma,
    userId: user.id,
    login: user.login,
    tgChat: String(user.tg_chat || ''),
    telegramRaqam: String(user.telegram_raqam || ''),
    telefon: String(user.telefon || ''),
    botConfigured: Boolean(botToken),
    botUsername,
    personalToken: String(user.token || ''),
    eskizConfigured,
    twoFaActive,
    sessionConnected: Boolean(mySession),
    sessionPhone: mySession?.phone || '',
    sessionName: mySession?.name || '',
    sessionUsername: mySession?.username || '',
  });
});

// ---------------------------------------------------------------------------
// 12C. POCHTA (EMAIL INBOX & COMPOSE)
// ---------------------------------------------------------------------------

function resolveMailFirmId(user: AuthUser, queryFirma?: unknown): number | null {
  if (user.rol === 'ega') {
    const requested = queryFirma !== undefined && queryFirma !== '' ? Number(queryFirma) : null;
    if (requested !== null && Number.isInteger(requested) && requested > 0) {
      const exists = db.prepare(`SELECT id FROM firmalar WHERE id = ?`).get(requested) as { id: number } | undefined;
      if (exists) return exists.id;
    }
    // Keep EGA's personal Gmail strictly isolated at firma_id = 0 (never leak into client firms)
    return 0;
  }
  const fid = effectiveFirmId(user, queryFirma);
  if (fid && fid > 0) {
    const exists = db.prepare(`SELECT id FROM firmalar WHERE id = ?`).get(fid) as { id: number } | undefined;
    if (exists) return exists.id;
  }
  return null;
}

const MAIL_SETTING_KEYS = [
  'pochta_email',
  'pochta_server',
  'pochta_smtp',
  'pochta_pass_enc',
  'pochta_last_sync',
] as const;

function getUserMailConfig(userId: number) {
  return db
    .prepare(
      `SELECT id, ism, firma_id, pochta_email, pochta_server, pochta_smtp, pochta_pass_enc, pochta_last_sync
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: number;
        ism: string;
        firma_id: number | null;
        pochta_email: string;
        pochta_server: string;
        pochta_smtp: string;
        pochta_pass_enc: string;
        pochta_last_sync: string;
      }
    | undefined;
}

function saveUserMailConfig(userId: number, patch: Partial<Record<(typeof MAIL_SETTING_KEYS)[number], string>>) {
  const cols: string[] = [];
  const vals: string[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined && (MAIL_SETTING_KEYS as readonly string[]).includes(k)) {
      cols.push(`${k} = ?`);
      vals.push(String(v));
    }
  }
  if (cols.length > 0) {
    db.prepare(`UPDATE users SET ${cols.join(', ')} WHERE id = ?`).run(...vals, userId);
  }
}

function isValidMailHost(host: string): boolean {
  const h = String(host || '').trim();
  if (!h || /\s/.test(h) || h.includes('://') || !h.includes('.')) return false;
  return /^[a-zA-Z0-9.-]+$/.test(h);
}

app.get('/api/mail', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const folder = String(req.query.folder || 'inbox');
  const q = String(req.query.q || '').trim().toLowerCase();

  let sql = `SELECT * FROM pochta_xatlari WHERE user_id = ?`;
  const params: Array<string | number> = [user.id];
  if (folder === 'unread') {
    sql += ` AND papka = 'inbox' AND oqildi = 0`;
  } else if (folder === 'sent') {
    sql += ` AND papka = 'sent'`;
  } else {
    sql += ` AND papka = 'inbox'`;
  }
  sql += ` ORDER BY vaqt DESC, id DESC`;
  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter((r) =>
      String(r.mavzu || '').toLowerCase().includes(q) ||
      String(r.kimdan || '').toLowerCase().includes(q) ||
      String(r.kimdan_ism || '').toLowerCase().includes(q) ||
      String(r.kimga || '').toLowerCase().includes(q) ||
      String(r.matn || '').toLowerCase().includes(q)
    );
  }
  const counts = {
    inbox: (db.prepare(`SELECT COUNT(*) as c FROM pochta_xatlari WHERE user_id = ? AND papka = 'inbox'`).get(user.id) as { c: number }).c,
    unread: (db.prepare(`SELECT COUNT(*) as c FROM pochta_xatlari WHERE user_id = ? AND papka = 'inbox' AND oqildi = 0`).get(user.id) as { c: number }).c,
    sent: (db.prepare(`SELECT COUNT(*) as c FROM pochta_xatlari WHERE user_id = ? AND papka = 'sent'`).get(user.id) as { c: number }).c,
  };
  const cfg = getUserMailConfig(user.id);
  res.json({
    account: String(cfg?.pochta_email || ''),
    server: String(cfg?.pochta_server || 'imap.gmail.com'),
    smtpServer: String(cfg?.pochta_smtp || 'smtp.gmail.com'),
    hasAppPassword: Boolean(cfg?.pochta_pass_enc),
    lastSync: String(cfg?.pochta_last_sync || ''),
    counts,
    messages: rows,
  });
});

app.post('/api/mail/sync', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = user.rol === 'ega' ? 0 : (user.firma_id ?? 0);
  const cfg = getUserMailConfig(user.id);
  const email = String(cfg?.pochta_email || '').trim();
  const appPassword = decryptMailSecret(String(cfg?.pochta_pass_enc || ''), SESSION_SECRET);
  if (!email || !appPassword) {
    return res.status(400).json({ error: 'MAIL_NOT_CONNECTED' });
  }
  try {
    const items = await syncImapInbox(
      {
        email,
        appPassword,
        host: String(cfg?.pochta_server || 'imap.gmail.com').trim(),
      },
      30
    );
    const existsStmt = db.prepare(`SELECT id FROM pochta_xatlari WHERE user_id = ? AND ext_uid = ? LIMIT 1`);
    const insertStmt = db.prepare(
      `INSERT INTO pochta_xatlari (firma_id, user_id, papka, kimdan, kimdan_ism, kimga, mavzu, matn, oqildi, biriktirma, vaqt, ext_uid)
       VALUES (?, ?, 'inbox', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    let synced = 0;
    const insertedIds: number[] = [];
    for (const m of items) {
      if (existsStmt.get(user.id, m.uid)) continue;
      const ir = insertStmt.run(
        fid,
        user.id,
        m.fromEmail,
        m.fromName,
        m.toEmail,
        m.subject,
        m.body,
        m.seen ? 1 : 0,
        m.attachmentNames,
        m.dateIso,
        m.uid
      );
      insertedIds.push(Number(ir.lastInsertRowid));
      synced += 1;
    }
    const lastSync = nowIso().slice(0, 16);
    saveUserMailConfig(user.id, { pochta_last_sync: lastSync });
    // Best-effort AI flight change analysis -> sends alert strictly to THIS user's own bot chat
    if (insertedIds.length > 0) {
      void analyzeFirmMailFlightChanges(fid, { userId: user.id, onlyMailIds: insertedIds }).catch(() => undefined);
    }
    res.json({ ok: true, synced, total: items.length, lastSync });
  } catch (err) {
    console.error('[mail sync]', err instanceof Error ? err.message : String(err));
    res.status(502).json({ error: 'MAIL_AUTH_FAILED' });
  }
});

app.post('/api/mail/analyze-flights', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = user.rol === 'ega' ? 0 : (user.firma_id ?? 0);
  try {
    const out = await analyzeFirmMailFlightChanges(fid, { userId: user.id, limit: 15 });
    res.json({ ok: true, ...out });
  } catch {
    res.status(500).json({ ok: false, error: 'AI_ANALYSIS_FAILED' });
  }
});

app.post('/api/mail/send', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = user.rol === 'ega' ? 0 : (user.firma_id ?? 0);
  const { kimga, mavzu, matn } = req.body || {};
  if (!kimga || !mavzu) return res.status(400).json({ error: 'VALIDATION' });

  const cfg = getUserMailConfig(user.id);
  const fromEmail = String(cfg?.pochta_email || '').trim();
  const appPassword = decryptMailSecret(String(cfg?.pochta_pass_enc || ''), SESSION_SECRET);
  if (!fromEmail || !appPassword) {
    return res.status(400).json({ error: 'MAIL_NOT_CONNECTED' });
  }

  try {
    await sendSmtpMail({
      email: fromEmail,
      appPassword,
      smtpHost: String(cfg?.pochta_smtp || 'smtp.gmail.com').trim(),
      fromName: user.ism || cfg?.ism || 'GrandTuran CRM',
      to: String(kimga).trim(),
      subject: String(mavzu).trim(),
      text: String(matn || ''),
    });
  } catch (err) {
    console.error('[mail send]', err instanceof Error ? err.message : String(err));
    return res.status(502).json({ error: 'MAIL_SEND_FAILED' });
  }

  const r = db.prepare(
    `INSERT INTO pochta_xatlari (firma_id, user_id, papka, kimdan, kimdan_ism, kimga, mavzu, matn, oqildi, biriktirma, vaqt)
     VALUES (?, ?, 'sent', ?, ?, ?, ?, ?, 1, '', ?)`
  ).run(fid, user.id, fromEmail, user.ism, String(kimga).trim(), String(mavzu).trim(), String(matn || ''), nowIso().slice(0, 16));
  res.json({ ok: true, id: Number(r.lastInsertRowid) });
});

app.post('/api/mail/:id/read', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  db.prepare(`UPDATE pochta_xatlari SET oqildi = 1 WHERE id = ? AND user_id = ?`).run(Number(req.params.id), user.id);
  res.json({ ok: true });
});

app.delete('/api/mail/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  db.prepare(`DELETE FROM pochta_xatlari WHERE id = ? AND user_id = ?`).run(Number(req.params.id), user.id);
  res.json({ ok: true });
});

app.post('/api/mail/connect', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = user.rol === 'ega' ? 0 : (user.firma_id ?? 0);
  const { email, server, smtpServer, appPassword } = req.body || {};
  const cleanEmail = String(email || '').trim();
  const cleanImap = String(server || '').trim() || 'imap.gmail.com';
  const cleanSmtp = String(smtpServer || '').trim() || 'smtp.gmail.com';
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'VALIDATION' });
  }
  if (!isValidMailHost(cleanImap) || !isValidMailHost(cleanSmtp)) {
    return res.status(400).json({ error: 'MAIL_INVALID_SERVER' });
  }

  const existing = getUserMailConfig(user.id);
  const newPass = normalizeAppPassword(String(appPassword || ''));
  const finalPass = newPass || decryptMailSecret(String(existing?.pochta_pass_enc || ''), SESSION_SECRET);
  if (!finalPass) {
    return res.status(400).json({ error: 'MAIL_NOT_CONNECTED' });
  }

  if (newPass) {
    try {
      await testImapConnection({ email: cleanEmail, appPassword: newPass, host: cleanImap });
    } catch (err) {
      console.error('[mail connect test]', err instanceof Error ? err.message : String(err));
      return res.status(400).json({ error: 'MAIL_AUTH_FAILED' });
    }
    const enc = encryptMailSecret(newPass, SESSION_SECRET);
    saveUserMailConfig(user.id, {
      pochta_email: cleanEmail,
      pochta_server: cleanImap,
      pochta_smtp: cleanSmtp,
      pochta_pass_enc: enc,
    });
  } else {
    saveUserMailConfig(user.id, {
      pochta_email: cleanEmail,
      pochta_server: cleanImap,
      pochta_smtp: cleanSmtp,
    });
  }

  logAudit({
    firma_id: fid || null,
    kim_id: user.id,
    amal: 'mail_connect',
    jadval: 'users',
    jadval_id: user.id,
    yangi: { email: cleanEmail, imap: cleanImap, smtp: cleanSmtp, verified: Boolean(finalPass) },
    ip: clientIp(req),
  });
  res.json({ ok: true, hasAppPassword: Boolean(finalPass) });
});

app.delete('/api/mail/disconnect', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = user.rol === 'ega' ? 0 : (user.firma_id ?? 0);
  saveUserMailConfig(user.id, { pochta_email: '', pochta_pass_enc: '', pochta_last_sync: '' });
  logAudit({
    firma_id: fid || null,
    kim_id: user.id,
    amal: 'mail_disconnect',
    jadval: 'users',
    jadval_id: user.id,
    ip: clientIp(req),
  });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 12D. AVIABILET (FLIGHT TICKETS & PNR TRACKER)
// ---------------------------------------------------------------------------

app.get('/api/tickets', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id) ?? 1;
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || 'all');

  let sql = `SELECT * FROM aviabiletlar WHERE firma_id = ?`;
  const params: Array<string | number> = [fid];
  if (status !== 'all') {
    sql += ` AND holat = ?`;
    params.push(status);
  }
  sql += ` ORDER BY id DESC`;
  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter((r) =>
      String(r.pnr || '').toLowerCase().includes(q) ||
      String(r.reys || '').toLowerCase().includes(q) ||
      String(r.qayerdan || '').toLowerCase().includes(q) ||
      String(r.qayerga || '').toLowerCase().includes(q) ||
      String(r.yulovchi || '').toLowerCase().includes(q) ||
      String(r.aviakompaniya || '').toLowerCase().includes(q)
    );
  }
  res.json({ tickets: rows });
});

app.post('/api/tickets', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id) ?? 1;
  const b = req.body || {};
  if (!b.pnr || !b.qayerdan || !b.qayerga || !b.yulovchi) {
    return res.status(400).json({ error: 'VALIDATION' });
  }
  const r = db.prepare(
    `INSERT INTO aviabiletlar (firma_id, masul_id, pnr, aviakompaniya, reys, qayerdan, qayerga, uchish_vaqt, qonish_vaqt, yulovchi, pasport, bagaj, klass, narx, xarajat, holat, yaratilgan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    fid,
    user.id,
    String(b.pnr).toUpperCase().trim(),
    String(b.aviakompaniya || 'Uzbekistan Airways'),
    String(b.reys || 'HY 271'),
    String(b.qayerdan),
    String(b.qayerga),
    String(b.uchish_vaqt || todayIso() + ' 08:00'),
    String(b.qonish_vaqt || todayIso() + ' 11:30'),
    String(b.yulovchi).toUpperCase(),
    String(b.pasport || ''),
    String(b.bagaj || '23 kg'),
    String(b.klass || 'Economy'),
    Number(b.narx || 0),
    Number(b.xarajat || 0),
    ['bron', 'yozilgan', 'bekor'].includes(b.holat) ? b.holat : 'bron',
    nowIso()
  );
  res.json({ ok: true, id: Number(r.lastInsertRowid) });
});

app.put('/api/tickets/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user) ?? 1;
  const { holat } = req.body || {};
  if (!['bron', 'yozilgan', 'bekor'].includes(holat)) return res.status(400).json({ error: 'VALIDATION' });
  db.prepare(`UPDATE aviabiletlar SET holat = ? WHERE id = ? AND firma_id = ?`).run(holat, Number(req.params.id), fid);
  res.json({ ok: true });
});

app.delete('/api/tickets/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user) ?? 1;
  db.prepare(`DELETE FROM aviabiletlar WHERE id = ? AND firma_id = ?`).run(Number(req.params.id), fid);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 12E. INTEGRATSIYALAR & BO'LIMLAR
// ---------------------------------------------------------------------------

app.get('/api/integrations', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const fid = effectiveFirmId(user);
  const departments = fid ? db.prepare(`SELECT * FROM bolimlar WHERE firma_id = ? ORDER BY id ASC`).all(fid) : [];
  const myPhone = String(user.telegram_raqam || '').trim();
  const expectedFirma = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  const sessions = readTelegramSessions();
  const mySession =
    sessions.find((s) => s.userId === user.id && s.firmaId === expectedFirma) ||
    sessions.find((s) => s.userId === user.id) ||
    null;
  const mySessionMismatch = Boolean(
    mySession && mySession.phone && myPhone && last9Digits(mySession.phone) !== last9Digits(myPhone)
  );
  const mailCfg = getUserMailConfig(user.id);
  const botToken = resolveBotTokenForUser(firm);
  const hasEskiz = Boolean(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD && user.telefon);
  const hasTgBot = Boolean(botToken && user.tg_chat);

  const igCfg = readChannelConfig(user, 'ig');
  const waCfg = readChannelConfig(user, 'wa');

  const extraFirm = fid
    ? (db.prepare(`SELECT tg_kanal, fb_ads_id, fb_ads_token FROM firmalar WHERE id = ?`).get(fid) as
        | { tg_kanal?: string; fb_ads_id?: string; fb_ads_token?: string }
        | undefined)
    : undefined;
  let tgChannel = String(extraFirm?.tg_kanal || '');
  let fbAdsId = String(extraFirm?.fb_ads_id || '');
  if (!fid && user.rol === 'ega') {
    const sRows = db
      .prepare(`SELECT kalit, qiymat FROM sozlamalar WHERE firma_id = 0 AND kalit IN ('tg_kanal', 'fb_ads_id')`)
      .all() as Array<{ kalit: string; qiymat: string }>;
    const sMap = new Map(sRows.map((r) => [r.kalit, String(r.qiymat || '')]));
    tgChannel = sMap.get('tg_kanal') || '';
    fbAdsId = sMap.get('fb_ads_id') || '';
  }
  const fbAdsConnected = Boolean(fbAdsId);

  const maskedBot = botToken ? `${botToken.slice(0, 6)}...${botToken.slice(-4)}` : '';
  const botCacheKey = botToken ? crypto.createHash('sha256').update(botToken).digest('hex').slice(0, 16) : '';
  const cachedBotUser = botCacheKey ? botUsernameCache.get(botCacheKey)?.username || '' : '';
  const canEditBotToken = user.rol === 'ega' || user.rol === 'boshliq';

  res.json({
    // Personal Telegram is strictly per-account (never marked connected merely because firm has a bot token)
    telegramConnected: Boolean(myPhone || user.tg_chat),
    telegramId: user.tg_chat || '',
    myTelegramPhone: myPhone,
    myTelegramLinked: Boolean(myPhone),
    myLogin: user.login,
    myRole: user.rol,
    myFirmaId: expectedFirma,
    myUserId: user.id,
    mySessionExists: Boolean(mySession),
    mySessionFile: mySession?.file || '',
    mySessionPhone: mySession?.phone || '',
    mySessionMismatch,
    twoFaActive: hasTgBot || hasEskiz,
    twoFaHasBot: hasTgBot,
    twoFaHasSms: hasEskiz,
    firmBotConfigured: Boolean(botToken),
    firmBotMasked: maskedBot,
    firmBotUsername: cachedBotUser,
    canEditBotToken,
    instagramConnected: Boolean(igCfg.account),
    instagramAccount: igCfg.account,
    instagramHasToken: Boolean(igCfg.hasToken),
    whatsappConnected: Boolean(waCfg.account),
    whatsappNumber: waCfg.account,
    whatsappHasToken: Boolean(waCfg.hasToken),
    telegramChannel: tgChannel,
    telegramChannelConnected: Boolean(tgChannel),
    facebookAdsId: fbAdsId,
    facebookAdsConnected: fbAdsConnected,
    emailConnected: Boolean(mailCfg?.pochta_email && mailCfg?.pochta_pass_enc),
    emailAddress: String(mailCfg?.pochta_email || ''),
    departments,
  });
});

app.post('/api/integrations/bot-token', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user, firm } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  const rawToken = String(req.body?.token || '').trim();
  if (!/^\d{6,14}:[A-Za-z0-9_-]{25,}$/.test(rawToken)) {
    return res.status(400).json({ error: 'INVALID_BOT_TOKEN_FORMAT' });
  }

  // Verify token against Telegram Bot API when reachable
  let botUsername = '';
  try {
    const r = await fetch(`https://api.telegram.org/bot${rawToken}/getMe`);
    const data = (await r.json().catch(() => null)) as { ok?: boolean; error_code?: number; result?: { username?: string } } | null;
    if (r.status === 401 || data?.error_code === 401 || data?.ok === false) {
      return res.status(400).json({ error: 'INVALID_BOT_TOKEN' });
    }
    if (data?.ok && data.result?.username) {
      botUsername = String(data.result.username);
      const hash = crypto.createHash('sha256').update(rawToken).digest('hex').slice(0, 16);
      botUsernameCache.set(hash, { username: botUsername, exp: Date.now() + 10 * 60 * 1000 });
    }
  } catch {
    // Allow saving if outbound network is temporarily blocked
  }

  const targetFirmId = user.rol === 'ega' ? effectiveFirmId(user, req.body?.firma_id) ?? firm?.id ?? 1 : user.firma_id;
  if (!targetFirmId) {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  const exists = db.prepare(`SELECT id FROM firmalar WHERE id = ?`).get(targetFirmId) as { id: number } | undefined;
  if (!exists) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }

  db.prepare(`UPDATE firmalar SET bot_token = ? WHERE id = ?`).run(rawToken, targetFirmId);
  logAudit({
    firma_id: targetFirmId,
    kim_id: user.id,
    amal: 'update_bot_token',
    jadval: 'firmalar',
    jadval_id: targetFirmId,
    yangi: { configured: true, username: botUsername },
    ip: clientIp(req),
  });

  // Automatically sync WebApp menu button & restart polling with new token
  void syncBotMenuAndCommands(rawToken).catch(() => undefined);
  restartBotPolling();

  res.json({
    ok: true,
    firmBotConfigured: true,
    firmBotMasked: `${rawToken.slice(0, 6)}...${rawToken.slice(-4)}`,
    firmBotUsername: botUsername,
  });
});

app.delete('/api/integrations/bot-token', requireAuth, requireWriteAllowed, (req, res) => {
  const { user, firm } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  const targetFirmId = user.rol === 'ega' ? effectiveFirmId(user, req.query?.firma_id) ?? firm?.id ?? 1 : user.firma_id;
  if (!targetFirmId) {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  db.prepare(`UPDATE firmalar SET bot_token = '' WHERE id = ?`).run(targetFirmId);
  logAudit({
    firma_id: targetFirmId,
    kim_id: user.id,
    amal: 'delete_bot_token',
    jadval: 'firmalar',
    jadval_id: targetFirmId,
    yangi: { configured: false },
    ip: clientIp(req),
  });
  restartBotPolling();
  res.json({ ok: true, firmBotConfigured: false, firmBotMasked: '', firmBotUsername: '' });
});

function resolvePythonBin(): string {
  const venvPy = path.resolve(process.cwd(), 'ubot', '.venv', 'bin', 'python');
  if (fs.existsSync(venvPy)) return venvPy;
  return 'python3';
}

function runUbotAuth(cmd: 'send-code' | 'verify' | 'unlink', payload: Record<string, unknown>, timeoutMs = 35000): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const py = resolvePythonBin();
    const script = path.resolve(process.cwd(), 'ubot_auth.py');
    if (!fs.existsSync(script)) {
      return resolve({ ok: false, error: 'SCRIPT_MISSING' });
    }
    const child = spawn(py, [script, cmd], {
      cwd: process.cwd(),
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, UB_FIRMA: String(payload.firma_id ?? ''), UB_USER: String(payload.user_id ?? '') },
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ ok: false, error: 'TG_TIMEOUT' });
      }
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, error: 'TELETHON_MISSING' });
      }
    });
    child.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const lastLine = stdout.trim().split('\n').filter(Boolean).pop() || '';
      try {
        resolve(JSON.parse(lastLine) as Record<string, unknown>);
      } catch {
        console.error('[ubot_auth]', cmd, stderr.slice(0, 300), stdout.slice(0, 300));
        resolve({ ok: false, error: 'TG_VERIFY_FAILED' });
      }
    });
    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch {
      // ignore closed pipe
    }
  });
}

function restartGtbridgeBg() {
  try {
    const child = spawn('pm2', ['restart', 'gtbridge', '--update-env'], {
      cwd: process.cwd(),
      stdio: 'ignore',
      detached: true,
    });
    child.on('error', () => {
      // pm2 not available locally
    });
    child.unref();
  } catch {
    // ignore
  }
}

function runUserChatSync(firmaId: number, userId: number, timeoutMs = 60000): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const py = resolvePythonBin();
    const script = path.resolve(process.cwd(), 'ubot.py');
    if (!fs.existsSync(script)) return resolve({ ok: false, output: 'SCRIPT_MISSING' });
    const child = spawn(py, [script, 'sync'], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, UB_FIRMA: String(firmaId), UB_USER: String(userId) },
    });
    let out = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ ok: false, output: 'TG_TIMEOUT' });
      }
    }, timeoutMs);
    child.stdout.on('data', (c) => {
      out += String(c);
    });
    child.stderr.on('data', (c) => {
      out += String(c);
    });
    child.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, output: 'TELETHON_MISSING' });
      }
    });
    child.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ ok: code === 0 && !out.includes('XATO:'), output: out.trim().slice(0, 240) });
      }
    });
  });
}

app.post('/api/telegram/link/start', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const expectedFirma = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  const phone = String(req.body?.phone || '').trim();
  if (!phone) return res.status(400).json({ error: 'TG_INVALID_PHONE' });
  const result = await runUbotAuth('send-code', {
    firma_id: expectedFirma,
    user_id: user.id,
    phone,
  });
  if (!result.ok) {
    return res.status(400).json({ error: String(result.error || 'TG_SEND_FAILED'), seconds: result.seconds, conflictLogin: result.conflictLogin });
  }
  res.json({ ok: true, phone: String(result.phone || phone) });
});

app.post('/api/telegram/link/verify', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const expectedFirma = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.password || '');
  const result = await runUbotAuth('verify', {
    firma_id: expectedFirma,
    user_id: user.id,
    code,
    password,
  });
  if (!result.ok) {
    const errKey = String(result.error || 'TG_VERIFY_FAILED');
    return res.status(errKey === 'TG_2FA_REQUIRED' ? 409 : 400).json({ error: errKey, conflictLogin: result.conflictLogin });
  }
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'tg_web_link',
    jadval: 'users',
    jadval_id: user.id,
    yangi: { phone: result.phone, firmaId: expectedFirma },
    ip: clientIp(req),
  });
  // Sync recent chats & reload gtbridge asynchronously so UI responds fast
  void runUserChatSync(expectedFirma, user.id).finally(() => restartGtbridgeBg());
  res.json({ ok: true, phone: String(result.phone || ''), name: String(result.name || ''), username: String(result.username || '') });
});

app.post('/api/telegram/link/sync', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  const expectedFirma = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  const synced = await runUserChatSync(expectedFirma, user.id);
  if (!synced.ok) return res.status(400).json({ error: 'TG_SYNC_FAILED', detail: synced.output });
  res.json({ ok: true, message: synced.output });
});

app.delete('/api/telegram/link', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const expectedFirma = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  await runUbotAuth('unlink', { firma_id: expectedFirma, user_id: user.id });
  restartGtbridgeBg();
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'tg_web_unlink',
    jadval: 'users',
    jadval_id: user.id,
    ip: clientIp(req),
  });
  res.json({ ok: true });
});

app.get('/api/admin/telegram-audit', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });

  const users = db
    .prepare(
      `SELECT u.id, u.firma_id, u.ism, u.login, u.rol, u.telegram_raqam, u.telefon, u.tg_chat,
              COALESCE(f.nom, 'Platform Owner') as firma_nom
       FROM users u
       LEFT JOIN firmalar f ON f.id = u.firma_id
       ORDER BY COALESCE(u.firma_id, 0) ASC, u.id ASC`
    )
    .all() as Array<{
    id: number;
    firma_id: number | null;
    ism: string;
    login: string;
    rol: string;
    telegram_raqam: string;
    telefon: string;
    tg_chat: string;
    firma_nom: string;
  }>;

  const sessions = readTelegramSessions();
  const chatCounts = db
    .prepare(
      `SELECT masul_id, COALESCE(tg_phone, '') as tg_phone, COUNT(*) as cnt
       FROM suhbatlar
       WHERE kanal = 'tg'
       GROUP BY masul_id, COALESCE(tg_phone, '')`
    )
    .all() as Array<{ masul_id: number; tg_phone: string; cnt: number }>;

  const serviceCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM suhbatlar WHERE tashqi_id IN ('777000','42777') OR ism IN ('Telegram','BotFather','Men')`)
      .get() as { cnt: number }
  ).cnt;

  const phoneOwners = new Map<string, number[]>();
  for (const s of sessions) {
    const p9 = last9Digits(s.phone);
    if (p9.length >= 9) {
      phoneOwners.set(p9, [...(phoneOwners.get(p9) || []), s.userId]);
    }
  }

  const rows = users.map((u) => {
    const expectedFirma = u.rol === 'ega' ? 0 : u.firma_id ?? 0;
    const sess =
      sessions.find((s) => s.userId === u.id && s.firmaId === expectedFirma) ||
      sessions.find((s) => s.userId === u.id) ||
      null;
    const dbP9 = last9Digits(u.telegram_raqam || u.telefon);
    const sessP9 = last9Digits(sess?.phone || '');
    const mismatch = Boolean(sess && sessP9.length >= 9 && dbP9.length >= 9 && sessP9 !== dbP9);
    const duplicate = Boolean(sessP9.length >= 9 && (phoneOwners.get(sessP9)?.length || 0) > 1);
    const wrongFirmaFile = Boolean(sess && sess.firmaId !== expectedFirma);
    const myChats = chatCounts.filter((c) => Number(c.masul_id) === u.id);
    const totalTgChats = myChats.reduce((acc, r) => acc + Number(r.cnt || 0), 0);

    return {
      id: u.id,
      firma_id: u.firma_id,
      expectedFirma,
      firma_nom: u.firma_nom,
      ism: u.ism,
      login: u.login,
      rol: u.rol,
      telegram_raqam: u.telegram_raqam || '',
      telefon: u.telefon || '',
      tg_chat: u.tg_chat || '',
      session: sess,
      mismatch,
      duplicate,
      wrongFirmaFile,
      totalTgChats,
      chatsByPhone: myChats,
    };
  });

  const orphanSessions = sessions.filter((s) => !users.some((u) => u.id === s.userId));
  res.json({ rows, orphanSessions, serviceCount });
});

app.post('/api/admin/telegram-audit/unlink-session', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const firmaId = Number(req.body?.firmaId);
  const userId = Number(req.body?.userId);
  if (!Number.isInteger(firmaId) || firmaId < 0 || !Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: 'INVALID_INPUT' });
  }
  const sessDir = path.resolve(process.cwd(), 'sessions');
  const baseName = `${firmaId}_${userId}`;
  const removed: string[] = [];
  for (const p of [
    path.join(sessDir, `${baseName}.session`),
    path.join(sessDir, `${baseName}.session-journal`),
    path.join(sessDir, `${baseName}.json`),
    path.resolve(process.cwd(), `outbox_base_${baseName}.txt`),
  ]) {
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
      removed.push(path.basename(p));
    }
  }
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'unlink_tg_session',
    jadval: 'users',
    jadval_id: userId,
    yangi: { removed },
    ip: clientIp(req),
  });
  res.json({ ok: true, removed });
});

app.post('/api/admin/telegram-audit/purge-chats', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });
  const serviceOnly = Boolean(req.body?.serviceOnly);
  const userId = Number(req.body?.userId || 0);
  const tgPhone = String(req.body?.tgPhone || '').trim();

  let ids: number[] = [];
  if (serviceOnly) {
    ids = (
      db
        .prepare(`SELECT id FROM suhbatlar WHERE tashqi_id IN ('777000','42777') OR ism IN ('Telegram','BotFather','Men')`)
        .all() as Array<{ id: number }>
    ).map((r) => r.id);
  } else if (Number.isInteger(userId) && userId > 0) {
    if (tgPhone) {
      ids = (
        db
          .prepare(`SELECT id FROM suhbatlar WHERE kanal = 'tg' AND masul_id = ? AND COALESCE(tg_phone,'') = ?`)
          .all(userId, tgPhone) as Array<{ id: number }>
      ).map((r) => r.id);
    } else {
      ids = (
        db.prepare(`SELECT id FROM suhbatlar WHERE kanal = 'tg' AND masul_id = ?`).all(userId) as Array<{ id: number }>
      ).map((r) => r.id);
    }
  } else {
    return res.status(400).json({ error: 'INVALID_INPUT' });
  }

  for (const sid of ids) {
    db.prepare(`DELETE FROM xabarlar WHERE suhbat_id = ?`).run(sid);
    db.prepare(`DELETE FROM suhbatlar WHERE id = ?`).run(sid);
  }
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'purge_tg_chats',
    jadval: 'suhbatlar',
    jadval_id: userId || 0,
    yangi: { serviceOnly, tgPhone, deleted: ids.length },
    ip: clientIp(req),
  });
  res.json({ ok: true, deleted: ids.length });
});

app.post('/api/integrations/my-telegram', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const rawPhone = String(req.body?.phone || '').trim();
  const p9 = last9Digits(rawPhone);
  if (p9.length < 9) {
    return res.status(400).json({ error: 'integ.invalid_phone' });
  }
  const conflict = findTelegramPhoneConflict(rawPhone, user.id);
  if (conflict) {
    return res.status(409).json({ error: 'integ.phone_taken' });
  }
  const digits = rawPhone.replace(/\D/g, '');
  const formatted = rawPhone.startsWith('+') ? `+${digits}` : `+${digits.length === 9 ? `998${digits}` : digits}`;
  const alreadySaved = last9Digits(user.telegram_raqam) === p9 && Boolean(user.telefon);
  if (alreadySaved) {
    return res.json({ ok: true, unchanged: true, myTelegramPhone: user.telegram_raqam || formatted, user: loadUserById(user.id) });
  }
  if (!user.telefon) {
    db.prepare(`UPDATE users SET telegram_raqam = ?, telefon = ? WHERE id = ?`).run(formatted, formatted, user.id);
  } else {
    db.prepare(`UPDATE users SET telegram_raqam = ? WHERE id = ?`).run(formatted, user.id);
  }
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'link_telegram_phone',
    jadval: 'users',
    jadval_id: user.id,
    yangi: { telegram_raqam: formatted },
    ip: clientIp(req),
  });
  res.json({ ok: true, myTelegramPhone: formatted, user: loadUserById(user.id) });
});

app.delete('/api/integrations/my-telegram', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  db.prepare(`UPDATE users SET telegram_raqam = '' WHERE id = ?`).run(user.id);
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'unlink_telegram_phone',
    jadval: 'users',
    jadval_id: user.id,
    ip: clientIp(req),
  });
  res.json({ ok: true, myTelegramPhone: '', user: loadUserById(user.id) });
});

function readChannelConfig(user: AuthUser, channel: 'ig' | 'wa'): { account: string; hasToken: boolean } {
  const fid = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  if (fid === 0) {
    const accKey = channel === 'ig' ? 'ig_account' : 'wa_raqam';
    const tokKey = channel === 'ig' ? 'ig_token_enc' : 'wa_token_enc';
    const rows = db
      .prepare(`SELECT kalit, qiymat FROM sozlamalar WHERE firma_id = 0 AND kalit IN (?, ?)`)
      .all(accKey, tokKey) as Array<{ kalit: string; qiymat: string }>;
    const map = new Map(rows.map((r) => [r.kalit, String(r.qiymat || '')]));
    return { account: map.get(accKey) || '', hasToken: Boolean(map.get(tokKey)) };
  }
  const f = db
    .prepare(`SELECT ig_account, ig_token, wa_raqam, wa_token FROM firmalar WHERE id = ?`)
    .get(fid) as { ig_account?: string; ig_token?: string; wa_raqam?: string; wa_token?: string } | undefined;
  if (!f) return { account: '', hasToken: false };
  return channel === 'ig'
    ? { account: String(f.ig_account || ''), hasToken: Boolean(f.ig_token) }
    : { account: String(f.wa_raqam || ''), hasToken: Boolean(f.wa_token) };
}

function saveChannelConfig(user: AuthUser, channel: 'ig' | 'wa', account: string, tokenPlain?: string) {
  const fid = user.rol === 'ega' ? 0 : user.firma_id ?? 0;
  const cleanAccount = String(account || '').trim();
  const cleanToken = String(tokenPlain || '').trim();
  if (fid === 0) {
    const accKey = channel === 'ig' ? 'ig_account' : 'wa_raqam';
    const tokKey = channel === 'ig' ? 'ig_token_enc' : 'wa_token_enc';
    const upsert = db.prepare(
      `INSERT INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, ?)
       ON CONFLICT(firma_id, kalit) DO UPDATE SET qiymat = excluded.qiymat`
    );
    upsert.run(accKey, cleanAccount);
    if (!cleanAccount) {
      upsert.run(tokKey, '');
    } else if (cleanToken) {
      upsert.run(tokKey, encryptMailSecret(cleanToken, SESSION_SECRET));
    }
    return;
  }
  if (channel === 'ig') {
    if (!cleanAccount) {
      db.prepare(`UPDATE firmalar SET ig_account = '', ig_token = '' WHERE id = ?`).run(fid);
    } else if (cleanToken) {
      db.prepare(`UPDATE firmalar SET ig_account = ?, ig_token = ? WHERE id = ?`).run(cleanAccount, cleanToken, fid);
    } else {
      db.prepare(`UPDATE firmalar SET ig_account = ? WHERE id = ?`).run(cleanAccount, fid);
    }
  } else {
    if (!cleanAccount) {
      db.prepare(`UPDATE firmalar SET wa_raqam = '', wa_token = '' WHERE id = ?`).run(fid);
    } else if (cleanToken) {
      db.prepare(`UPDATE firmalar SET wa_raqam = ?, wa_token = ? WHERE id = ?`).run(cleanAccount, cleanToken, fid);
    } else {
      db.prepare(`UPDATE firmalar SET wa_raqam = ? WHERE id = ?`).run(cleanAccount, fid);
    }
  }
}

app.post('/api/integrations/instagram', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const account = String(req.body?.account || '').trim().replace(/^@/, '');
  const token = String(req.body?.token || '').trim();
  if (!account) return res.status(400).json({ error: 'VALIDATION' });
  saveChannelConfig(user, 'ig', `@${account}`, token);
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'ig_connect',
    jadval: user.rol === 'ega' ? 'sozlamalar' : 'firmalar',
    jadval_id: user.firma_id ?? 0,
    yangi: { account: `@${account}`, hasToken: Boolean(token) },
    ip: clientIp(req),
  });
  res.json({ ok: true, account: `@${account}` });
});

app.delete('/api/integrations/instagram', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  saveChannelConfig(user, 'ig', '');
  res.json({ ok: true });
});

app.post('/api/integrations/whatsapp', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const phone = String(req.body?.phone || '').trim();
  const token = String(req.body?.token || '').trim();
  if (!phone || phone.replace(/\D/g, '').length < 9) return res.status(400).json({ error: 'VALIDATION' });
  const norm = '+' + phone.replace(/\D/g, '');
  saveChannelConfig(user, 'wa', norm, token);
  logAudit({
    firma_id: user.firma_id,
    kim_id: user.id,
    amal: 'wa_connect',
    jadval: user.rol === 'ega' ? 'sozlamalar' : 'firmalar',
    jadval_id: user.firma_id ?? 0,
    yangi: { phone: norm, hasToken: Boolean(token) },
    ip: clientIp(req),
  });
  res.json({ ok: true, phone: norm });
});

app.delete('/api/integrations/whatsapp', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  saveChannelConfig(user, 'wa', '');
  res.json({ ok: true });
});

app.post('/api/integrations/whatsapp/test', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const waCfg = readChannelConfig(user, 'wa');
  if (!waCfg.account) return res.status(400).json({ error: 'WA_NOT_CONNECTED' });
  const fid =
    user.rol === 'ega'
      ? effectiveFirmId(user, req.body?.firma_id) ??
        (db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ??
        null
      : user.firma_id;
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const now = nowIso();
  const ext = `wa:test_${user.id}`;
  const text = `WhatsApp ulanish testi (${waCfg.account}) — GrandTuran CRM ga xabar muvaffaqiyatli keldi.`;
  let chat = db.prepare(`SELECT id FROM suhbatlar WHERE firma_id = ? AND tashqi_id = ?`).get(fid, ext) as { id: number } | undefined;
  if (!chat) {
    const r = db
      .prepare(
        `INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan)
         VALUES (?, ?, 'wa', ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(fid, user.id, ext, `WhatsApp ${waCfg.account}`, text.slice(0, 120), now, now, now);
    chat = { id: Number(r.lastInsertRowid) };
  } else {
    db.prepare(`UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, oqilmagan = oqilmagan + 1 WHERE id = ?`).run(text.slice(0, 120), now, chat.id);
  }
  db.prepare(`INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?, ?, 'mijoz', ?, 1, ?, 'wa')`).run(
    fid,
    chat.id,
    text,
    now
  );
  res.json({ ok: true, chatId: chat.id, waLink: `https://wa.me/${waCfg.account.replace(/\D/g, '')}` });
});

app.post('/api/integrations/telegram-channel', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  const raw = String(req.body?.channel || '').trim();
  if (!raw) return res.status(400).json({ error: 'VALIDATION' });
  const clean = (raw.startsWith('@') || /^-?\d+$/.test(raw) ? raw : `@${raw.replace(/^https?:\/\/t\.me\//i, '').replace(/\/.*/, '')}`).slice(0, 120);
  if (fid) {
    db.prepare(`UPDATE firmalar SET tg_kanal = ? WHERE id = ?`).run(clean, fid);
  } else if (user.rol === 'ega') {
    db.prepare(`INSERT INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, 'tg_kanal', ?) ON CONFLICT(firma_id, kalit) DO UPDATE SET qiymat = excluded.qiymat`).run(clean);
  } else {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  res.json({ ok: true, channel: clean });
});

app.delete('/api/integrations/telegram-channel', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (fid) {
    db.prepare(`UPDATE firmalar SET tg_kanal = '' WHERE id = ?`).run(fid);
  } else if (user.rol === 'ega') {
    db.prepare(`INSERT INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, 'tg_kanal', '') ON CONFLICT(firma_id, kalit) DO UPDATE SET qiymat = excluded.qiymat`).run();
  } else {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  res.json({ ok: true });
});

app.post('/api/integrations/facebook-ads', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  const adId = String(req.body?.accountId || '').trim().slice(0, 120);
  const token = String(req.body?.token || '').trim();
  if (!adId) return res.status(400).json({ error: 'VALIDATION' });
  if (fid) {
    if (token) {
      db.prepare(`UPDATE firmalar SET fb_ads_id = ?, fb_ads_token = ? WHERE id = ?`).run(adId, encryptMailSecret(token, SESSION_SECRET), fid);
    } else {
      db.prepare(`UPDATE firmalar SET fb_ads_id = ? WHERE id = ?`).run(adId, fid);
    }
  } else if (user.rol === 'ega') {
    const upsert = db.prepare(`INSERT INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, ?) ON CONFLICT(firma_id, kalit) DO UPDATE SET qiymat = excluded.qiymat`);
    upsert.run('fb_ads_id', adId);
    if (token) upsert.run('fb_ads_token_enc', encryptMailSecret(token, SESSION_SECRET));
  } else {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  res.json({ ok: true, accountId: adId });
});

app.delete('/api/integrations/facebook-ads', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (fid) {
    db.prepare(`UPDATE firmalar SET fb_ads_id = '', fb_ads_token = '' WHERE id = ?`).run(fid);
  } else if (user.rol === 'ega') {
    const upsert = db.prepare(`INSERT INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, '') ON CONFLICT(firma_id, kalit) DO UPDATE SET qiymat = excluded.qiymat`);
    upsert.run('fb_ads_id');
    upsert.run('fb_ads_token_enc');
  } else {
    return res.status(400).json({ error: 'NO_FIRM' });
  }
  res.json({ ok: true });
});

app.post('/api/integrations/department', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const firstFirm = db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  const fid = effectiveFirmId(user) ?? firstFirm?.id ?? null;
  if (!fid) return res.status(400).json({ error: 'VALIDATION' });
  const nom = String(req.body?.nom || '').trim().toUpperCase();
  if (!nom) return res.status(400).json({ error: 'VALIDATION' });
  const r = db.prepare(`INSERT INTO bolimlar (firma_id, nom, telegram_holat, instagram_holat, yaratilgan) VALUES (?, ?, 'ulanmagan', 'ulanmagan', ?)`).run(fid, nom, nowIso());
  res.json({ ok: true, id: Number(r.lastInsertRowid) });
});

app.delete('/api/integrations/department/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const firstFirm = db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  const fid = effectiveFirmId(user) ?? firstFirm?.id ?? null;
  if (!fid) return res.json({ ok: true });
  db.prepare(`DELETE FROM bolimlar WHERE id = ? AND firma_id = ?`).run(Number(req.params.id), fid);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 12F. TRAINING COURSE MALE-VOICE TTS (UZ / RU / EN via Gemini 3.8 Flash-Lite)
// ---------------------------------------------------------------------------

app.post('/api/course/tts', requireAuth, async (req, res) => {
  const lessonId = Number(req.body?.lessonId);
  const lang = String(req.body?.lang || 'uz') as 'uz' | 'ru' | 'en';
  const text = String(req.body?.text || '').trim();

  if (!Number.isFinite(lessonId) || lessonId < 1 || lessonId > 50) {
    return res.status(400).json({ error: 'INVALID_LESSON' });
  }
  if (!['uz', 'ru', 'en'].includes(lang)) {
    return res.status(400).json({ error: 'INVALID_LANG' });
  }
  if (!text || text.length > 2000) {
    return res.status(400).json({ error: 'INVALID_TEXT' });
  }

  try {
    const wavPath = await synthesizeLessonSpeech({
      text,
      lang,
      cacheKey: `lesson-${lessonId}-${lang}`,
    });
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.sendFile(wavPath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[course/tts]', msg);
    return res.status(503).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// 12G. ARCHIVE DATABASE (ARXIV BAZA)
// ---------------------------------------------------------------------------

app.get('/api/archive', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const sc = scopeSql('a', user);
  const month = String(req.query.month || 'all').trim();
  const type = String(req.query.type || 'all').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  const reqFirmId = user.rol === 'ega' ? Number(req.query.firma_id || 0) : 0;

  let sql = `SELECT a.*, f.nom as firma_nom, u.ism as masul_nom
             FROM arxiv_yozuvlar a
             LEFT JOIN firmalar f ON f.id = a.firma_id
             LEFT JOIN users u ON u.id = a.masul_id
             WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (user.rol === 'ega' && Number.isFinite(reqFirmId) && reqFirmId > 0) {
    sql += ` AND a.firma_id = ?`;
    params.push(reqFirmId);
  }
  if (month && month !== 'all') {
    sql += ` AND a.oy = ?`;
    params.push(month);
  }
  if (type && type !== 'all') {
    sql += ` AND a.tur = ?`;
    params.push(type);
  }
  sql += ` ORDER BY a.oy DESC, a.id DESC`;

  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.sarlavha || '').toLowerCase().includes(q) ||
        String(r.tafsilot || '').toLowerCase().includes(q) ||
        String(r.firma_nom || '').toLowerCase().includes(q) ||
        String(r.masul_nom || '').toLowerCase().includes(q) ||
        String(r.oy || '').includes(q)
    );
  }

  const monthsRows = db
    .prepare(`SELECT DISTINCT oy FROM arxiv_yozuvlar a WHERE ${sc.sql} ORDER BY oy DESC`)
    .all(...sc.params) as Array<{ oy: string }>;

  const employees =
    user.rol === 'ega'
      ? (db.prepare(`SELECT id, ism, firma_id, rol FROM users WHERE faol = 1 ORDER BY ism ASC`).all() as Array<{
          id: number;
          ism: string;
          firma_id: number | null;
          rol: string;
        }>)
      : (db.prepare(`SELECT id, ism, firma_id, rol FROM users WHERE firma_id = ? AND faol = 1 ORDER BY ism ASC`).all(user.firma_id) as Array<{
          id: number;
          ism: string;
          firma_id: number | null;
          rol: string;
        }>);

  let totalSum = 0;
  let totalProfit = 0;
  let totalLoss = 0;
  for (const r of rows) {
    const tur = String(r.tur || 'savdo');
    const summa = Number(r.summa || 0);
    const foyda = Number(r.foyda || 0);
    if (tur === 'zarar') {
      totalLoss += Math.abs(foyda !== 0 ? foyda : summa);
    } else {
      totalSum += Math.max(0, summa);
      if (foyda >= 0) totalProfit += foyda;
      else totalLoss += Math.abs(foyda);
    }
  }

  res.json({
    items: rows.map((r) => ({ ...r, firma_nom: String(r.firma_nom || `Firma #${r.firma_id}`) })),
    months: monthsRows.map((m) => m.oy),
    employees,
    summary: {
      count: rows.length,
      totalSum,
      totalProfit,
      totalLoss,
      netProfit: totalProfit - totalLoss,
    },
  });
});

app.get('/api/archive/template.xlsx', requireAuth, async (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet(L.dealsSheet);
  s1.columns = [
    { header: L.cols.month, key: 'oy', width: 12 },
    { header: L.cols.title, key: 'sarlavha', width: 28 },
    { header: L.cols.detail, key: 'tafsilot', width: 32 },
    { header: L.cols.amount, key: 'summa', width: 14 },
    { header: L.cols.profit, key: 'foyda', width: 14 },
    { header: L.cols.currency, key: 'valyuta', width: 10 },
    { header: L.cols.phone, key: 'telefon', width: 18 },
    { header: L.cols.telegram, key: 'telegram', width: 18 },
  ];
  s1.addRow({ oy: '2026-11', sarlavha: '1ta saudia visa', tafsilot: 'Eski CRM', summa: 115, foyda: 7, valyuta: 'USD', telefon: '+998507000500', telegram: '@Biletchi_Amaki' });
  s1.getRow(1).font = { bold: true };

  const s2 = wb.addWorksheet(L.clientsSheet);
  s2.columns = [
    { header: L.cols.month, key: 'oy', width: 12 },
    { header: L.cols.name, key: 'ism', width: 26 },
    { header: L.cols.phone, key: 'telefon', width: 18 },
    { header: L.cols.telegram, key: 'telegram', width: 18 },
    { header: L.cols.note, key: 'izoh', width: 30 },
  ];
  s2.addRow({ oy: '2026-11', ism: 'Ali Valiyev', telefon: '+998901234567', telegram: '@ali_travel', izoh: 'VIP' });
  s2.getRow(1).font = { bold: true };

  const s3 = wb.addWorksheet(L.expensesSheet);
  s3.columns = [
    { header: L.cols.month, key: 'oy', width: 12 },
    { header: L.cols.title, key: 'sarlavha', width: 28 },
    { header: L.cols.amount, key: 'summa', width: 14 },
    { header: L.cols.currency, key: 'valyuta', width: 10 },
    { header: L.cols.note, key: 'izoh', width: 30 },
  ];
  s3.addRow({ oy: '2026-11', sarlavha: 'Office rent', summa: 450, valyuta: 'USD', izoh: 'November' });
  s3.getRow(1).font = { bold: true };

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.archiveTplFile}"`);
  await wb.xlsx.write(res);
  res.end();
});

app.get('/api/archive/export.xlsx', requireAuth, async (req, res) => {
  const { user, firm } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const loc = getExcelLocale(req, user);
  const L = EXCEL_LABELS[loc];
  const sc = scopeSql('a', user);
  const reqFirmId = user.rol === 'ega' ? Number(req.query.firma_id || 0) : 0;
  let sql = `SELECT a.*, f.nom as firma_nom, u.ism as masul_nom
             FROM arxiv_yozuvlar a
             LEFT JOIN firmalar f ON f.id = a.firma_id
             LEFT JOIN users u ON u.id = a.masul_id
             WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (user.rol === 'ega' && Number.isFinite(reqFirmId) && reqFirmId > 0) {
    sql += ` AND a.firma_id = ?`;
    params.push(reqFirmId);
  }
  sql += ` ORDER BY a.oy DESC, a.id DESC`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const byCur: Record<string, { count: number; totalSum: number; totalProfit: number; totalLoss: number; totalExp: number }> = {};
  const mappedRows = rows.map((r) => {
    const rawTur = String(r.tur || 'savdo').toLowerCase();
    const cur = String(r.valyuta || 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD';
    const summa = Number(r.summa || 0);
    const foyda = Number(r.foyda || 0);
    if (!byCur[cur]) byCur[cur] = { count: 0, totalSum: 0, totalProfit: 0, totalLoss: 0, totalExp: 0 };
    byCur[cur].count += 1;
    if (rawTur === 'zarar') {
      byCur[cur].totalLoss += Math.abs(foyda !== 0 ? foyda : summa);
    } else if (rawTur === 'rasxod') {
      byCur[cur].totalExp += Math.abs(summa);
    } else {
      byCur[cur].totalSum += Math.max(0, summa);
      if (foyda >= 0) byCur[cur].totalProfit += foyda;
      else byCur[cur].totalLoss += Math.abs(foyda);
    }
    return {
      oy: String(r.oy || ''),
      firma_nom: String(r.firma_nom || ''),
      masul_nom: String(r.masul_nom || ''),
      tur: L.types[rawTur] || rawTur,
      sarlavha: String(r.sarlavha || ''),
      tafsilot: String(r.tafsilot || ''),
      summa: roundMoney(summa),
      foyda: roundMoney(foyda),
      valyuta: cur,
      arxiv_vaqt: String(r.arxiv_vaqt || ''),
    };
  });

  const summaryRows: Array<{ label: string; values: Record<string, string | number>; tone?: 'total' | 'profit' | 'loss' | 'debt' | 'expense' | 'net' }> = [];
  for (const [cur, t] of Object.entries(byCur)) {
    const netProfit = t.totalProfit - t.totalLoss - t.totalExp;
    summaryRows.push({
      label: `${L.summary.totalRecords} (${cur}: ${t.count})`,
      values: { summa: roundMoney(t.totalSum), foyda: roundMoney(t.totalProfit - t.totalLoss), valyuta: cur },
      tone: 'total',
    });
    summaryRows.push({
      label: `${L.summary.totalProfit} (${cur})`,
      values: { foyda: roundMoney(t.totalProfit), valyuta: cur },
      tone: 'profit',
    });
    summaryRows.push({
      label: `${L.summary.totalLoss} (${cur})`,
      values: { foyda: -roundMoney(t.totalLoss), valyuta: cur },
      tone: 'loss',
    });
    summaryRows.push({
      label: `${L.summary.totalExpenses} (${cur})`,
      values: { summa: roundMoney(t.totalExp), valyuta: cur },
      tone: 'expense',
    });
    summaryRows.push({
      label: `${L.summary.overallNet} (${cur})`,
      values: { foyda: roundMoney(netProfit), valyuta: cur },
      tone: netProfit >= 0 ? 'net' : 'loss',
    });
  }

  const buf = await buildStyledWorkbook({
    sheetName: L.archiveSheet,
    accentHex: firm?.rang || '#1F5EFF',
    columns: [
      { header: L.cols.month, key: 'oy', width: 12 },
      { header: L.cols.firm, key: 'firma_nom', width: 20 },
      { header: L.cols.responsible, key: 'masul_nom', width: 20 },
      { header: L.cols.type, key: 'tur', width: 14 },
      { header: L.cols.title, key: 'sarlavha', width: 30 },
      { header: L.cols.detail, key: 'tafsilot', width: 34 },
      { header: L.cols.amount, key: 'summa', width: 14 },
      { header: L.cols.profit, key: 'foyda', width: 16 },
      { header: L.cols.currency, key: 'valyuta', width: 10 },
      { header: L.cols.date, key: 'arxiv_vaqt', width: 20 },
    ],
    rows: mappedRows,
    summaryRows,
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${L.archiveFile}"`);
  res.send(buf);
});

function parseFlexibleMonth(raw: unknown): string {
  const s = String(raw || '').trim();
  const ym = s.match(/(\d{4})-(\d{2})/);
  if (ym) return `${ym[1]}-${ym[2]}`;
  const dmy = s.match(/\d{1,2}[./](\d{1,2})[./](\d{4})/);
  if (dmy) return `${dmy[2]}-${String(dmy[1]).padStart(2, '0')}`;
  return todayIso().slice(0, 7);
}

function parseFlexibleNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  let s = String(raw || '').replace(/[$so'mUZS\s]/gi, '').trim();
  if (!s) return 0;
  if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

app.post('/api/archive/import', requireAuth, requireWriteAllowed, upload.single('file'), async (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  const targetFirmId =
    user.rol === 'ega'
      ? effectiveFirmId(user, req.body?.firma_id)
      : user.firma_id;
  if (!targetFirmId) return res.status(400).json({ error: 'NO_FIRM' });

  const alsoCreateActive = String(req.body?.alsoCreateActive || '') === 'true' || req.body?.alsoCreateActive === true;
  const defaultType = ['savdo', 'mijoz', 'zarar'].includes(String(req.body?.defaultType || ''))
    ? String(req.body?.defaultType)
    : 'savdo';

  type ImportRow = {
    tur: 'savdo' | 'mijoz' | 'zarar';
    oy: string;
    sarlavha: string;
    tafsilot: string;
    summa: number;
    foyda: number;
    valyuta: string;
    telefon?: string;
    telegram?: string;
  };
  const parsedRows: ImportRow[] = [];

  const normType = (raw: unknown, sheetHint = ''): 'savdo' | 'mijoz' | 'zarar' => {
    const s = `${String(raw || '')} ${sheetHint}`.toLowerCase();
    if (/(mijoz|client|клиент)/.test(s)) return 'mijoz';
    if (/(zarar|rasxod|chiqim|loss|expense|расход|убыток)/.test(s)) return 'zarar';
    if (/(savdo|bitim|deal|sotuv|сделк)/.test(s)) return 'savdo';
    return defaultType as 'savdo' | 'mijoz' | 'zarar';
  };

  const pushObject = (obj: Record<string, unknown>, sheetHint = '') => {
    const get = (...keys: string[]) => {
      for (const k of keys) {
        for (const ok of Object.keys(obj)) {
          if (ok.toLowerCase().trim() === k.toLowerCase()) {
            const v = obj[ok];
            if (v !== undefined && v !== null && String(v).trim() !== '') return v;
          }
        }
      }
      return '';
    };
    const tur = normType(get('tur', 'type', 'тип'), sheetHint);
    const title = String(get('sarlavha', 'nom', 'title', 'ism', 'name', 'yonalish', 'название', 'имя') || '').trim();
    if (!title) return;
    const summa = parseFlexibleNumber(get('summa', 'brutto', 'amount', 'price', 'сумма', 'брутто'));
    const foydaRaw = get('foyda', 'profit', 'прибыль');
    const netto = parseFlexibleNumber(get('netto', 'xarajat', 'cost', 'нетто'));
    const foyda =
      foydaRaw !== ''
        ? parseFlexibleNumber(foydaRaw)
        : tur === 'zarar'
        ? -Math.abs(summa)
        : netto > 0
        ? summa - netto
        : 0;
    const valyuta = String(get('valyuta', 'currency', 'валюта') || 'USD').toUpperCase().includes('UZS') ? 'UZS' : 'USD';
    const telefon = String(get('telefon', 'phone', 'tel', 'телефон') || '').trim();
    const telegram = String(get('telegram', 'tg', 'username') || '').trim();
    const extraInfo = [get('tafsilot', 'izoh', 'note', 'comment', 'описание'), telefon, telegram]
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .join(' · ');
    parsedRows.push({
      tur,
      oy: parseFlexibleMonth(get('oy', 'month', 'sana', 'date', 'дата')),
      sarlavha: title,
      tafsilot: extraInfo,
      summa: Math.abs(summa),
      foyda: tur === 'zarar' ? -Math.abs(foyda || summa) : foyda,
      valyuta,
      telefon,
      telegram,
    });
  };

  try {
    if (req.file) {
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      if (ext === '.xlsx' || ext === '.xls') {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(req.file.buffer as any);
        wb.eachSheet((ws) => {
          const headers: string[] = [];
          ws.eachRow((row, rowNum) => {
            const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
            if (rowNum === 1) {
              for (const v of vals) headers.push(String(v ?? '').trim());
              return;
            }
            const obj: Record<string, unknown> = {};
            headers.forEach((h, i) => {
              if (h) obj[h] = vals[i];
            });
            pushObject(obj, ws.name);
          });
        });
      } else if (ext === '.json') {
        const json = JSON.parse(req.file.buffer.toString('utf8'));
        const arr = Array.isArray(json)
          ? json
          : Array.isArray(json?.items)
          ? json.items
          : Array.isArray(json?.rows)
          ? json.rows
          : [];
        for (const item of arr) {
          if (item && typeof item === 'object') pushObject(item as Record<string, unknown>);
        }
      } else {
        // CSV / TSV
        const text = req.file.buffer.toString('utf8');
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
          const headers = lines[0].split(sep).map((h) => h.replace(/^"|"$/g, '').trim());
          const looksHeader = headers.some((h) => /oy|tur|sarlavha|ism|summa|foyda|title|name|amount/i.test(h));
          const start = looksHeader ? 1 : 0;
          for (let i = start; i < lines.length; i++) {
            const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
            if (looksHeader) {
              const obj: Record<string, unknown> = {};
              headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
              pushObject(obj);
            } else if (cols[0]) {
              parsedRows.push({
                tur: defaultType as 'savdo' | 'mijoz' | 'zarar',
                oy: /^\d{4}-\d{2}/.test(cols[0]) ? parseFlexibleMonth(cols[0]) : todayIso().slice(0, 7),
                sarlavha: cols[1] || cols[0],
                tafsilot: cols[4] || '',
                summa: Math.abs(parseFlexibleNumber(cols[2] || 0)),
                foyda: defaultType === 'zarar' ? -Math.abs(parseFlexibleNumber(cols[2] || 0)) : parseFlexibleNumber(cols[3] || 0),
                valyuta: 'USD',
              });
            }
          }
        }
      }
    } else if (Array.isArray(req.body?.rows)) {
      for (const item of req.body.rows) {
        if (item && typeof item === 'object') pushObject(item as Record<string, unknown>);
      }
    } else if (req.body?.pastedText) {
      const text = String(req.body.pastedText);
      const trimmedText = text.trim();
      if (trimmedText.startsWith('[') || trimmedText.startsWith('{')) {
        const json = JSON.parse(trimmedText);
        const arr = Array.isArray(json) ? json : Array.isArray(json?.items) ? json.items : [];
        for (const item of arr) {
          if (item && typeof item === 'object') pushObject(item as Record<string, unknown>);
        }
      } else {
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
          const firstCols = lines[0].split(sep).map((c) => c.trim());
          const looksHeader = firstCols.some((h) => /oy|tur|sarlavha|ism|summa|foyda|title|name|amount/i.test(h));
          const start = looksHeader ? 1 : 0;
          for (let i = start; i < lines.length; i++) {
            const cols = lines[i].split(sep).map((c) => c.trim());
            if (looksHeader) {
              const obj: Record<string, unknown> = {};
              firstCols.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
              pushObject(obj);
            } else if (cols.length >= 2) {
              // Simple paste: Sarlavha | Summa | Foyda | Oy | Tafsilot
              const summa = Math.abs(parseFlexibleNumber(cols[1] || 0));
              const foyda = cols[2] !== undefined ? parseFlexibleNumber(cols[2]) : defaultType === 'zarar' ? -summa : 0;
              parsedRows.push({
                tur: defaultType as 'savdo' | 'mijoz' | 'zarar',
                oy: cols[3] ? parseFlexibleMonth(cols[3]) : todayIso().slice(0, 7),
                sarlavha: cols[0],
                tafsilot: cols.slice(4).join(' · '),
                summa,
                foyda: defaultType === 'zarar' ? -Math.abs(foyda || summa) : foyda,
                valyuta: 'USD',
              });
            } else if (cols[0]) {
              parsedRows.push({
                tur: defaultType as 'savdo' | 'mijoz' | 'zarar',
                oy: todayIso().slice(0, 7),
                sarlavha: cols[0],
                tafsilot: '',
                summa: 0,
                foyda: 0,
                valyuta: 'USD',
              });
            }
          }
        }
      }
    }
  } catch (e) {
    return res.status(400).json({ error: 'PARSE_FAILED', detail: String((e as Error).message || e) });
  }

  if (parsedRows.length === 0) {
    return res.status(400).json({ error: 'NO_ROWS' });
  }

  let imported = 0;
  let skipped = 0;
  let activeCreated = 0;
  const now = nowIso();
  const insertArchive = db.prepare(
    `INSERT INTO arxiv_yozuvlar (firma_id, masul_id, tur, manba_id, sarlavha, tafsilot, summa, foyda, valyuta, oy, data_json, arxiv_vaqt)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const row of parsedRows.slice(0, 2000)) {
    if (!row.sarlavha) {
      skipped += 1;
      continue;
    }
    insertArchive.run(
      targetFirmId,
      user.id,
      row.tur,
      row.sarlavha.slice(0, 200),
      row.tafsilot.slice(0, 500),
      row.summa,
      row.foyda,
      row.valyuta,
      row.oy,
      JSON.stringify({
        tur: row.tur,
        yonalish: row.sarlavha,
        ism: row.sarlavha,
        telefon: row.telefon || '',
        telegram: row.telegram || '',
        summa: row.summa,
        foyda: row.foyda,
        xarajat: Math.max(0, row.summa - row.foyda),
        valyuta: row.valyuta,
        muddat: `${row.oy}-01`,
        izoh: row.tafsilot,
        migrated: true,
      }),
      now
    );
    imported += 1;

    if (alsoCreateActive) {
      if (row.tur === 'mijoz') {
        db.prepare(
          `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan)
           VALUES (?, ?, ?, ?, ?, 'Eski CRM', ?, ?)`
        ).run(targetFirmId, user.id, row.sarlavha.slice(0, 150), row.telefon || '', row.telegram || '', row.tafsilot.slice(0, 300), now);
        activeCreated += 1;
      } else if (row.tur === 'savdo') {
        db.prepare(
          `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
           VALUES (?, NULL, ?, ?, 'tur', ?, 1, ?, ?, ?, ?, 'yopildi', ?, ?, 1, 'crm', ?, ?, ?)`
        ).run(
          targetFirmId,
          user.id,
          row.sarlavha.slice(0, 200),
          row.sarlavha.slice(0, 200),
          row.telegram || '',
          row.summa,
          Math.max(0, row.summa - row.foyda),
          row.valyuta,
          `${row.oy}-01`,
          now,
          `gt_${randomToken(18)}`,
          addDaysIso(30),
          now
        );
        activeCreated += 1;
      }
    }
  }

  logAudit({
    firma_id: targetFirmId,
    kim_id: user.id,
    amal: 'archive_import',
    jadval: 'arxiv_yozuvlar',
    jadval_id: 0,
    yangi: { imported, skipped, activeCreated, alsoCreateActive },
    ip: clientIp(req),
  });

  res.json({ ok: true, imported, skipped, activeCreated, firma_id: targetFirmId });
});

app.post('/api/archive', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const fid =
    user.rol === 'ega'
      ? effectiveFirmId(user, req.body?.firma_id) ?? (db.prepare(`SELECT id FROM firmalar ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? null
      : user.firma_id;
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const { tur, manba_id, sarlavha, tafsilot, summa, foyda, oy, valyuta, masul_id, data } = req.body || {};
  const cleanTitle = String(sarlavha || '').trim();
  if (!cleanTitle) return res.status(400).json({ error: 'VALIDATION' });
  const safeTur = ['savdo', 'mijoz', 'zarar'].includes(String(tur)) ? String(tur) : 'savdo';
  const safeVal = String(valyuta || 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD';
  const numSum = Math.abs(parseFlexibleNumber(summa || 0));
  const rawProfit = foyda !== undefined && foyda !== '' ? parseFlexibleNumber(foyda) : safeTur === 'zarar' ? -numSum : 0;
  const safeProfit = safeTur === 'zarar' ? -Math.abs(rawProfit !== 0 ? rawProfit : numSum) : rawProfit;
  const safeMonth = parseFlexibleMonth(oy || todayIso().slice(0, 7));
  let safeOwnerId = user.id;
  if (masul_id) {
    const candidate = db.prepare(`SELECT id, firma_id FROM users WHERE id = ?`).get(Number(masul_id)) as { id: number; firma_id: number | null } | undefined;
    if (candidate && (user.rol === 'ega' || candidate.firma_id === fid)) safeOwnerId = candidate.id;
  }
  const payload = {
    ...(data && typeof data === 'object' ? data : {}),
    tur: safeTur,
    yonalish: cleanTitle,
    ism: cleanTitle,
    summa: numSum,
    foyda: safeProfit,
    xarajat: Math.max(0, numSum - safeProfit),
    valyuta: safeVal,
    muddat: `${safeMonth}-01`,
    izoh: String(tafsilot || ''),
  };
  const r = db
    .prepare(
      `INSERT INTO arxiv_yozuvlar (firma_id, masul_id, tur, manba_id, sarlavha, tafsilot, summa, foyda, valyuta, oy, data_json, arxiv_vaqt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      fid,
      safeOwnerId,
      safeTur,
      manba_id ? Number(manba_id) : null,
      cleanTitle.slice(0, 200),
      String(tafsilot || '').slice(0, 500),
      numSum,
      safeProfit,
      safeVal,
      safeMonth,
      JSON.stringify(payload),
      nowIso()
    );
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
});

app.put('/api/archive/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const existing = db.prepare(`SELECT * FROM arxiv_yozuvlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'NOT_FOUND' });

  const { tur, sarlavha, tafsilot, summa, foyda, oy, valyuta, masul_id } = req.body || {};
  const nextTur = ['savdo', 'mijoz', 'zarar'].includes(String(tur)) ? String(tur) : String(existing.tur || 'savdo');
  const nextTitle = String(sarlavha ?? existing.sarlavha ?? '').trim();
  if (!nextTitle) return res.status(400).json({ error: 'VALIDATION' });
  const nextDesc = String(tafsilot ?? existing.tafsilot ?? '').trim();
  const nextVal = String(valyuta ?? existing.valyuta ?? 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD';
  const nextSum = Math.abs(parseFlexibleNumber(summa ?? existing.summa ?? 0));
  const rawProfit = foyda !== undefined && foyda !== '' ? parseFlexibleNumber(foyda) : Number(existing.foyda || 0);
  const nextProfit = nextTur === 'zarar' ? -Math.abs(rawProfit !== 0 ? rawProfit : nextSum) : rawProfit;
  const nextMonth = parseFlexibleMonth(oy ?? existing.oy ?? todayIso().slice(0, 7));

  let nextOwnerId = Number(existing.masul_id || user.id);
  if (masul_id !== undefined && masul_id !== '') {
    const candidate = db.prepare(`SELECT id, firma_id FROM users WHERE id = ?`).get(Number(masul_id)) as { id: number; firma_id: number | null } | undefined;
    if (candidate && (user.rol === 'ega' || candidate.firma_id === Number(existing.firma_id))) {
      nextOwnerId = candidate.id;
    }
  }

  let prevJson: Record<string, unknown> = {};
  try {
    prevJson = JSON.parse(String(existing.data_json || '{}'));
  } catch {
    prevJson = {};
  }
  const nextJson = {
    ...prevJson,
    tur: nextTur,
    yonalish: nextTitle,
    ism: nextTitle,
    summa: nextSum,
    foyda: nextProfit,
    xarajat: Math.max(0, nextSum - nextProfit),
    valyuta: nextVal,
    muddat: `${nextMonth}-01`,
    izoh: nextDesc,
  };

  db.prepare(
    `UPDATE arxiv_yozuvlar
     SET masul_id = ?, tur = ?, sarlavha = ?, tafsilot = ?, summa = ?, foyda = ?, valyuta = ?, oy = ?, data_json = ?
     WHERE id = ? AND ${sc.sql}`
  ).run(
    nextOwnerId,
    nextTur,
    nextTitle.slice(0, 200),
    nextDesc.slice(0, 500),
    nextSum,
    nextProfit,
    nextVal,
    nextMonth,
    JSON.stringify(nextJson),
    id,
    ...sc.params
  );

  logAudit({
    firma_id: Number(existing.firma_id),
    kim_id: user.id,
    amal: 'archive_update',
    jadval: 'arxiv_yozuvlar',
    jadval_id: id,
    yangi: { sarlavha: nextTitle, tur: nextTur, summa: nextSum, foyda: nextProfit, valyuta: nextVal, oy: nextMonth },
    ip: clientIp(req),
  });
  res.json({ ok: true, id });
});

app.post('/api/archive/:id/restore', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const item = db.prepare(`SELECT * FROM arxiv_yozuvlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!item) return res.status(404).json({ error: 'NOT_FOUND' });

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(String(item.data_json || '{}'));
  } catch {
    payload = {};
  }

  if (item.tur === 'savdo') {
    db.prepare(
      `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'crm', ?, ?, ?)`
    ).run(
      Number(item.firma_id),
      Number(item.masul_id || user.id),
      String(payload.yonalish || item.sarlavha),
      String(payload.tur || 'tur'),
      String(payload.yonalish || item.sarlavha),
      Number(payload.odam || 1),
      String(payload.mijoz_tg || ''),
      Number(payload.summa || item.summa || 0),
      Number(payload.xarajat || Math.max(0, Number(item.summa || 0) - Number(item.foyda || 0))),
      String(payload.valyuta || 'USD'),
      String(payload.bosqich || 'yopildi'),
      String(payload.muddat || todayIso()),
      nowIso(),
      `gt_${randomToken(18)}`,
      addDaysIso(30),
      nowIso()
    );
  } else if (item.tur === 'mijoz') {
    db.prepare(
      `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      Number(item.firma_id),
      Number(item.masul_id || user.id),
      String(payload.ism || item.sarlavha),
      String(payload.telefon || ''),
      String(payload.telegram || ''),
      String(payload.manba || 'Arxiv'),
      String(payload.izoh || item.tafsilot || ''),
      nowIso()
    );
  } else if (item.tur === 'zarar') {
    return res.status(400).json({ error: 'CANNOT_RESTORE_LOSS' });
  }

  db.prepare(`DELETE FROM arxiv_yozuvlar WHERE id = ?`).run(id);
  logAudit({ firma_id: Number(item.firma_id), kim_id: user.id, amal: 'restore_archive', jadval: 'arxiv_yozuvlar', jadval_id: id, yangi: { sarlavha: item.sarlavha }, ip: clientIp(req) });
  res.json({ ok: true });
});

app.delete('/api/archive/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega' && user.rol !== 'boshliq') return res.status(403).json({ error: 'FORBIDDEN' });
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  db.prepare(`DELETE FROM arxiv_yozuvlar WHERE id = ? AND ${sc.sql}`).run(id, ...sc.params);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 12G-2. CALENDAR (/api/calendar), TOUR CATALOG (/api/tours), GOOGLE SHEETS & WIDGET
// ---------------------------------------------------------------------------

app.get('/api/calendar', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const rawMonth = String(req.query.month || todayIso().slice(0, 7)).trim();
  const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : todayIso().slice(0, 7);
  const mm = month.slice(5, 7);
  const reqFirmId = user.rol === 'ega' ? Number(req.query.firma_id || 0) : 0;

  const dealSc = scopeSql('s', user);
  const taskSc = scopeSql('t', user);
  const clientSc = scopeSql('m', user);
  const firmClauseS = user.rol === 'ega' && reqFirmId > 0 ? ' AND s.firma_id = ?' : '';
  const firmClauseT = user.rol === 'ega' && reqFirmId > 0 ? ' AND t.firma_id = ?' : '';
  const firmClauseM = user.rol === 'ega' && reqFirmId > 0 ? ' AND m.firma_id = ?' : '';
  const extraP = user.rol === 'ega' && reqFirmId > 0 ? [reqFirmId] : [];

  type CalEvent = {
    id: string;
    date: string;
    kind: 'birthday' | 'task' | 'departure' | 'debt' | 'reminder';
    title: string;
    subtitle: string;
    done?: boolean;
    href: string;
    firma_nom?: string;
  };
  const events: CalEvent[] = [];

  // Client birthdays in selected month
  const bdays = db
    .prepare(
      `SELECT m.id, m.ism, m.telefon, m.tugilgan_kun, f.nom as firma_nom
       FROM mijozlar m LEFT JOIN firmalar f ON f.id = m.firma_id
       WHERE ${clientSc.sql}${firmClauseM} AND TRIM(COALESCE(m.tugilgan_kun, '')) != ''`
    )
    .all(...clientSc.params, ...extraP) as Array<{ id: number; ism: string; telefon: string; tugilgan_kun: string; firma_nom: string }>;
  for (const c of bdays) {
    const raw = String(c.tugilgan_kun || '').trim();
    let day = '';
    const iso = raw.match(/^\d{4}-(\d{2})-(\d{2})/);
    const dmy = raw.match(/^(\d{2})[./](\d{2})/);
    if (iso && iso[1] === mm) day = iso[2];
    else if (dmy && dmy[2] === mm) day = dmy[1];
    if (day) {
      events.push({
        id: `bday-${c.id}`,
        date: `${month}-${day}`,
        kind: 'birthday',
        title: c.ism,
        subtitle: c.telefon || '',
        href: '/mijozlar',
        firma_nom: c.firma_nom || '',
      });
    }
  }

  // Tasks due this month
  const tasks = db
    .prepare(
      `SELECT t.id, t.matn, t.muddat, t.bajarildi, f.nom as firma_nom
       FROM vazifalar t LEFT JOIN firmalar f ON f.id = t.firma_id
       WHERE ${taskSc.sql}${firmClauseT} AND t.muddat LIKE ?`
    )
    .all(...taskSc.params, ...extraP, `${month}%`) as Array<{ id: number; matn: string; muddat: string; bajarildi: number; firma_nom: string }>;
  for (const tRow of tasks) {
    events.push({
      id: `task-${tRow.id}`,
      date: String(tRow.muddat).slice(0, 10),
      kind: 'task',
      title: tRow.matn,
      subtitle: '',
      done: Boolean(tRow.bajarildi),
      href: '/vazifalar',
      firma_nom: tRow.firma_nom || '',
    });
  }

  // Deals departure / deadline dates + debt due dates
  const deals = db
    .prepare(
      `SELECT s.id, s.yonalish, s.tur, s.muddat, s.qarz_muddat, s.summa, s.valyuta, s.bosqich, m.ism as mijoz_nom, f.nom as firma_nom,
              COALESCE((SELECT SUM(p.summa) FROM tolovlar p WHERE p.savdo_id = s.id), 0) as tolangan
       FROM savdolar s
       LEFT JOIN mijozlar m ON m.id = s.mijoz_id
       LEFT JOIN firmalar f ON f.id = s.firma_id
       WHERE ${dealSc.sql}${firmClauseS} AND (s.muddat LIKE ? OR s.qarz_muddat LIKE ?)`
    )
    .all(...dealSc.params, ...extraP, `${month}%`, `${month}%`) as Array<{
    id: number;
    yonalish: string;
    tur: string;
    muddat: string;
    qarz_muddat: string;
    summa: number;
    valyuta: string;
    bosqich: string;
    mijoz_nom: string;
    firma_nom: string;
    tolangan: number;
  }>;
  for (const d of deals) {
    if (d.muddat && d.muddat.startsWith(month)) {
      events.push({
        id: `deal-${d.id}`,
        date: d.muddat.slice(0, 10),
        kind: 'departure',
        title: d.yonalish || `#${d.id}`,
        subtitle: d.mijoz_nom || d.tur,
        done: d.bosqich === 'yopildi',
        href: `/savdolar/${d.id}`,
        firma_nom: d.firma_nom || '',
      });
    }
    const debt = Math.max(0, Number(d.summa || 0) - Number(d.tolangan || 0));
    if (d.qarz_muddat && d.qarz_muddat.startsWith(month) && debt > 0) {
      events.push({
        id: `debt-${d.id}`,
        date: d.qarz_muddat.slice(0, 10),
        kind: 'debt',
        title: `${d.yonalish || `#${d.id}`} (${debt} ${d.valyuta || 'USD'})`,
        subtitle: d.mijoz_nom || '',
        href: `/savdolar/${d.id}`,
        firma_nom: d.firma_nom || '',
      });
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  res.json({ month, events });
});

app.get('/api/tours', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const sc = scopeSql('t', user);
  const reqFirmId = user.rol === 'ega' ? Number(req.query.firma_id || 0) : 0;
  const q = String(req.query.q || '').trim().toLowerCase();
  const showAll = String(req.query.all || '') === '1';

  let sql = `SELECT t.*, f.nom as firma_nom FROM turlar t LEFT JOIN firmalar f ON f.id = t.firma_id WHERE ${sc.sql}`;
  const params: Array<string | number> = [...sc.params];
  if (user.rol === 'ega' && reqFirmId > 0) {
    sql += ` AND t.firma_id = ?`;
    params.push(reqFirmId);
  }
  if (!showAll) {
    sql += ` AND t.faol = 1`;
  }
  sql += ` ORDER BY t.id DESC`;
  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.nom || '').toLowerCase().includes(q) ||
        String(r.yonalish || '').toLowerCase().includes(q) ||
        String(r.tavsif || '').toLowerCase().includes(q)
    );
  }
  res.json(rows.map((r) => ({ ...r, firma_nom: String(r.firma_nom || `Firma #${r.firma_id}`) })));
});

app.post('/api/tours', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const b = req.body || {};
  const nom = String(b.nom || '').trim();
  if (!nom) return res.status(400).json({ error: 'common.required' });
  const safeImg = /^https?:\/\//i.test(String(b.rasm_url || '').trim()) ? String(b.rasm_url).trim().slice(0, 500) : '';
  const r = db
    .prepare(
      `INSERT INTO turlar (firma_id, masul_id, nom, yonalish, tur_turi, kecha, narx, valyuta, tavsif, rasm_url, faol, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      fid,
      user.id,
      nom.slice(0, 160),
      String(b.yonalish || '').trim().slice(0, 160),
      ['tur', 'viza', 'avia', 'transfer', 'mehmonxona'].includes(String(b.tur_turi)) ? String(b.tur_turi) : 'tur',
      Math.max(0, Number(b.kecha || 0)),
      Math.max(0, Number(b.narx || 0)),
      String(b.valyuta || 'USD').toUpperCase() === 'UZS' ? 'UZS' : 'USD',
      String(b.tavsif || '').trim().slice(0, 1000),
      safeImg,
      b.faol === false || b.faol === 0 ? 0 : 1,
      nowIso()
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/tours/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  const old = db.prepare(`SELECT * FROM turlar WHERE id = ? AND ${sc.sql}`).get(id, ...sc.params) as Record<string, unknown> | undefined;
  if (!old) return res.status(404).json({ error: 'NOT_FOUND' });
  const b = req.body || {};
  const safeImg =
    b.rasm_url !== undefined
      ? /^https?:\/\//i.test(String(b.rasm_url || '').trim())
        ? String(b.rasm_url).trim().slice(0, 500)
        : ''
      : String(old.rasm_url || '');
  db.prepare(
    `UPDATE turlar SET nom = ?, yonalish = ?, tur_turi = ?, kecha = ?, narx = ?, valyuta = ?, tavsif = ?, rasm_url = ?, faol = ? WHERE id = ? AND firma_id = ?`
  ).run(
    String(b.nom ?? old.nom).slice(0, 160),
    String(b.yonalish ?? old.yonalish).slice(0, 160),
    ['tur', 'viza', 'avia', 'transfer', 'mehmonxona'].includes(String(b.tur_turi ?? old.tur_turi)) ? String(b.tur_turi ?? old.tur_turi) : 'tur',
    Math.max(0, Number(b.kecha ?? old.kecha)),
    Math.max(0, Number(b.narx ?? old.narx)),
    String(b.valyuta ?? old.valyuta).toUpperCase() === 'UZS' ? 'UZS' : 'USD',
    String(b.tavsif ?? old.tavsif).slice(0, 1000),
    safeImg,
    b.faol !== undefined ? (b.faol ? 1 : 0) : Number(old.faol ?? 1),
    id,
    Number(old.firma_id)
  );
  res.json({ ok: true });
});

app.delete('/api/tours/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const sc = scopeSql('', user);
  db.prepare(`DELETE FROM turlar WHERE id = ? AND ${sc.sql}`).run(id, ...sc.params);
  res.json({ ok: true });
});

function extractGoogleSheetCsvUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null;
    const m = u.pathname.match(/\/spreadsheets\/d\/([A-Za-z0-9\-_]+)/);
    if (!m) return null;
    const gidMatch = u.searchParams.get('gid') || (u.hash.match(/gid=(\d+)/)?.[1] ?? '');
    return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gidMatch ? `&gid=${gidMatch}` : ''}`;
  } catch {
    return null;
  }
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === sep && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

async function syncGoogleSheetLeads(sheetId: number, firmaId: number, userId: number): Promise<{ imported: number; totalRows: number }> {
  const sheet = db.prepare('SELECT * FROM google_sheets WHERE id = ? AND firma_id = ?').get(sheetId, firmaId) as
    | { id: number; nom: string; url: string }
    | undefined;
  if (!sheet) throw new Error('NOT_FOUND');
  const csvUrl = extractGoogleSheetCsvUrl(sheet.url);
  if (!csvUrl) throw new Error('INVALID_SHEET_URL');

  const resp = await fetch(csvUrl, { redirect: 'follow', signal: AbortSignal.timeout(12000) });
  if (!resp.ok) throw new Error('SHEET_FETCH_FAILED');
  const text = await resp.text();
  if (/<!doctype html/i.test(text.slice(0, 200))) throw new Error('SHEET_NOT_PUBLIC');

  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    db.prepare('UPDATE google_sheets SET oxirgi_soni = 0, oxirgi_sinx = ? WHERE id = ?').run(nowIso(), sheetId);
    return { imported: 0, totalRows: 0 };
  }
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const pick = (cols: string[], patterns: RegExp[]) => {
    for (const pat of patterns) {
      const idx = headers.findIndex((h) => pat.test(h));
      if (idx >= 0 && cols[idx]) return cols[idx].trim();
    }
    return '';
  };

  const existingPhones = new Set(
    (db.prepare('SELECT telefon FROM mijozlar WHERE firma_id = ?').all(firmaId) as Array<{ telefon: string }>)
      .map((r) => last9Digits(r.telefon))
      .filter((p) => p.length >= 9)
  );
  const now = nowIso();
  let imported = 0;

  for (let i = 1; i < Math.min(lines.length, 501); i++) {
    const cols = splitCsvLine(lines[i], sep);
    const name = pick(cols, [/ism|name|full.?name|client|фио|имя|клиент/]) || cols[0] || '';
    const phone = pick(cols, [/tel|phone|raqam|номер|телефон/]) || '';
    const tg = pick(cols, [/telegram|tg|user/]) || '';
    const note = pick(cols, [/yonalish|tur|izoh|note|comment|dest|маршрут|коммент/]) || sheet.nom;
    if (!name && !phone) continue;
    const p9 = last9Digits(phone);
    if (p9.length >= 9 && existingPhones.has(p9)) continue;
    if (p9.length >= 9) existingPhones.add(p9);

    const cr = db
      .prepare('INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(firmaId, userId, (name || phone).slice(0, 140), phone.slice(0, 40), tg.slice(0, 80), 'Google Sheets', note.slice(0, 300), now);
    const clientId = Number(cr.lastInsertRowid);
    db.prepare(
      `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
       VALUES (?, ?, ?, ?, 'tur', ?, 1, ?, 0, 0, 'USD', 'yangi', ?, ?, 0, 'sheets', ?, ?, ?)`
    ).run(firmaId, clientId, userId, note.slice(0, 160), note.slice(0, 160), tg.slice(0, 80), todayIso(), now, `gt_${randomToken(18)}`, addDaysIso(30), now);
    imported++;
  }

  const totalRows = Math.max(0, lines.length - 1);
  db.prepare('UPDATE google_sheets SET oxirgi_soni = ?, oxirgi_sinx = ? WHERE id = ?').run(totalRows, now, sheetId);
  return { imported, totalRows };
}

app.get('/api/integrations/sheets', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (!fid) return res.json([]);
  res.json(db.prepare('SELECT * FROM google_sheets WHERE firma_id = ? ORDER BY id DESC').all(fid));
});

app.post('/api/integrations/sheets/test', requireAuth, async (req, res) => {
  const csvUrl = extractGoogleSheetCsvUrl(String(req.body?.url || ''));
  if (!csvUrl) return res.status(400).json({ ok: false, error: 'INVALID_SHEET_URL' });
  try {
    const resp = await fetch(csvUrl, { redirect: 'follow', signal: AbortSignal.timeout(10000) });
    if (!resp.ok) return res.status(400).json({ ok: false, error: 'SHEET_FETCH_FAILED' });
    const text = await resp.text();
    if (/<!doctype html/i.test(text.slice(0, 200))) return res.status(400).json({ ok: false, error: 'SHEET_NOT_PUBLIC' });
    const rows = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    res.json({ ok: true, count: Math.max(0, rows.length - 1), headers: rows[0] || '' });
  } catch {
    res.status(400).json({ ok: false, error: 'SHEET_FETCH_FAILED' });
  }
});

app.post('/api/integrations/sheets', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  const url = String(req.body?.url || '').trim();
  const nom = String(req.body?.nom || 'Google Sheets Lid').trim().slice(0, 120);
  const bolim = String(req.body?.bolim || '').trim().slice(0, 80);
  if (!extractGoogleSheetCsvUrl(url)) return res.status(400).json({ error: 'INVALID_SHEET_URL' });
  const r = db
    .prepare('INSERT INTO google_sheets (firma_id, nom, url, bolim, yaratilgan) VALUES (?, ?, ?, ?, ?)')
    .run(fid, nom, url, bolim, nowIso());
  const sheetId = Number(r.lastInsertRowid);
  let syncRes = { imported: 0, totalRows: 0 };
  try {
    syncRes = await syncGoogleSheetLeads(sheetId, fid, user.id);
  } catch {
    // keep saved; user can retry sync
  }
  res.status(201).json({ id: sheetId, ...syncRes });
});

app.post('/api/integrations/sheets/:id/sync', requireAuth, requireWriteAllowed, async (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const fid = effectiveFirmId(user, req.body?.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  try {
    const out = await syncGoogleSheetLeads(id, fid, user.id);
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(400).json({ ok: false, error: String((e as Error).message || 'SHEET_FETCH_FAILED') });
  }
});

app.delete('/api/integrations/sheets/:id', requireAuth, requireWriteAllowed, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const fid = effectiveFirmId(user, req.query.firma_id);
  if (!fid) return res.status(400).json({ error: 'NO_FIRM' });
  db.prepare('DELETE FROM google_sheets WHERE id = ? AND firma_id = ?').run(id, fid);
  res.json({ ok: true });
});

// Public website lead widget endpoint
app.post('/api/public/widget/:firmId', (req, res) => {
  const fid = Number(req.params.firmId);
  if (!Number.isFinite(fid) || fid <= 0) return res.status(400).json({ error: 'INVALID_FIRM' });
  const firmRow = db.prepare("SELECT id FROM firmalar WHERE id = ? AND holat = 'faol'").get(fid) as { id: number } | undefined;
  if (!firmRow) return res.status(404).json({ error: 'NOT_FOUND' });
  const name = String(req.body?.name || 'Sayt mijozi').trim().slice(0, 120);
  const phone = String(req.body?.phone || '').trim().slice(0, 40);
  const message = String(req.body?.message || '').trim().slice(0, 500);
  if (!phone && !message) return res.status(400).json({ error: 'REQUIRED' });
  const owner = db
    .prepare("SELECT id FROM users WHERE firma_id = ? AND faol = 1 ORDER BY CASE rol WHEN 'boshliq' THEN 0 ELSE 1 END, id ASC LIMIT 1")
    .get(fid) as { id: number } | undefined;
  const assignId = owner?.id ?? 1;
  const now = nowIso();
  const cr = db
    .prepare('INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan) VALUES (?, ?, ?, ?, \'\', \'Sayt\', ?, ?)')
    .run(fid, assignId, name, phone, message, now);
  db.prepare(
    `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
     VALUES (?, ?, ?, ?, 'tur', ?, 1, '', 0, 0, 'USD', 'yangi', ?, ?, 0, 'sayt', ?, ?, ?)`
  ).run(fid, Number(cr.lastInsertRowid), assignId, message.slice(0, 120) || 'Sayt murojaati', message.slice(0, 120) || 'Sayt murojaati', todayIso(), now, `gt_${randomToken(18)}`, addDaysIso(30), now);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 12H. PDF & IMAGE TEXT ANALYSIS (OCR via Gemini Multimodal)
// ---------------------------------------------------------------------------

app.post('/api/pdf/analyze-text', requireAuth, async (req, res) => {
  const imageBase64 = String(req.body?.imageBase64 || '').replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
  const mimeType = String(req.body?.mimeType || 'image/png');
  if (!imageBase64 || imageBase64.length < 40) {
    return res.status(400).json({ error: 'INVALID_IMAGE' });
  }
  try {
    const text = await analyzeImageText({ imageBase64, mimeType });
    res.json({ ok: true, text });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[pdf/analyze-text]', msg);
    res.status(503).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// 12I. OWNER-ONLY (EGA) PASSCODE-GATED PROJECT ZIP DOWNLOAD
// ---------------------------------------------------------------------------

const zipUnlockTokens = new Map<string, { userId: number; exp: number }>();

function safeEqualSecret(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

app.post('/api/owner/project-zip/unlock', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });

  const configuredCode = (process.env.PROJECT_ZIP_CODE || '').trim();
  if (!configuredCode) {
    return res.status(503).json({ error: 'ZIP_CODE_NOT_SET' });
  }

  const submitted = String(req.body?.code || '');
  if (!submitted || !safeEqualSecret(submitted, configuredCode)) {
    logAudit({ firma_id: null, kim_id: user.id, amal: 'zip_unlock_denied', jadval: 'system', jadval_id: 0, yangi: {}, ip: clientIp(req) });
    return res.status(403).json({ error: 'INVALID_CODE' });
  }

  // Purge expired tokens
  const now = Date.now();
  for (const [k, v] of zipUnlockTokens.entries()) {
    if (v.exp < now) zipUnlockTokens.delete(k);
  }

  const token = crypto.randomBytes(24).toString('hex');
  zipUnlockTokens.set(token, { userId: user.id, exp: now + 5 * 60_000 });
  logAudit({ firma_id: null, kim_id: user.id, amal: 'zip_unlock_ok', jadval: 'system', jadval_id: 0, yangi: {}, ip: clientIp(req) });
  res.json({ ok: true, token, expiresIn: 300 });
});

app.get('/api/owner/project-zip/download', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  if (user.rol !== 'ega') return res.status(403).json({ error: 'FORBIDDEN' });

  const token = String(req.query.token || '').trim();
  const entry = zipUnlockTokens.get(token);
  if (!entry || entry.exp < Date.now() || entry.userId !== user.id) {
    return res.status(403).json({ error: 'INVALID_OR_EXPIRED_TOKEN' });
  }
  zipUnlockTokens.delete(token);

  const rootDir = path.resolve(process.cwd());
  const tmpZip = path.join(os.tmpdir(), `gtcrm-${crypto.randomBytes(8).toString('hex')}.zip`);

  const pyScript = [
    'import os, sys, zipfile',
    'root = os.path.realpath(sys.argv[1])',
    'out = sys.argv[2]',
    'skip_dirs = {"node_modules", ".git", "data", "dist", ".playwright-cli", "__pycache__"}',
    'skip_exts = (".db", ".db-wal", ".db-shm", ".sqlite", ".sqlite3", ".wav", ".log")',
    'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:',
    '    for dirpath, dirnames, filenames in os.walk(root):',
    '        dirnames[:] = [d for d in dirnames if d not in skip_dirs and not os.path.islink(os.path.join(dirpath, d))]',
    '        for fn in filenames:',
    '            if fn == ".env" or (fn.startswith(".env.") and fn != ".env.example"):',
    '                continue',
    '            if fn.endswith(skip_exts):',
    '                continue',
    '            full = os.path.join(dirpath, fn)',
    '            if os.path.islink(full):',
    '                continue',
    '            rel = os.path.relpath(full, root)',
    '            zf.write(full, rel)',
  ].join('\n');

  const child = spawn('python3', ['-c', pyScript, rootDir, tmpZip], { shell: false });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += String(chunk);
  });
  child.on('error', (err) => {
    console.error('[project-zip] spawn error:', err.message);
    if (!res.headersSent) res.status(500).json({ error: 'ZIP_BUILD_FAILED' });
  });
  child.on('close', (code) => {
    if (code !== 0 || !fs.existsSync(tmpZip)) {
      console.error('[project-zip] failed:', code, stderr.slice(0, 200));
      fs.unlink(tmpZip, () => undefined);
      if (!res.headersSent) res.status(500).json({ error: 'ZIP_BUILD_FAILED' });
      return;
    }
    res.download(tmpZip, 'GrandTuranCRM-project.zip', (err) => {
      if (err) console.error('[project-zip] send error:', err.message);
      fs.unlink(tmpZip, () => undefined);
    });
  });
});

// ---------------------------------------------------------------------------
// 12B. NAV BADGES (amoCRM-style live counts) & OWNER SUPPORT MODE CHAT
// ---------------------------------------------------------------------------

// Live online USD/UZS rate (Central Bank of Uzbekistan official JSON + ER-API fallback + 30m DB cache)
let fxMemCache: { rate: number; diff: number; date: string; source: 'CBU' | 'ER-API' | 'cache' | 'fallback'; updatedAt: string; ts: number } | null = null;

app.get('/api/fx/usd-uzs', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  const TTL_MS = 30 * 60 * 1000;
  if (!forceRefresh && fxMemCache && Date.now() - fxMemCache.ts < TTL_MS) {
    return res.json({ pair: 'USD/UZS', ...fxMemCache });
  }

  let dbCached: { rate: number; diff: number; date: string; source: 'CBU' | 'ER-API' | 'cache'; updatedAt: string } | null = null;
  try {
    const row = db.prepare(`SELECT qiymat FROM sozlamalar WHERE firma_id = 0 AND kalit = 'fx_usd_uzs'`).get() as { qiymat: string } | undefined;
    if (row?.qiymat) {
      const parsed = JSON.parse(row.qiymat) as { rate?: number; diff?: number; date?: string; source?: string; updatedAt?: string };
      if (parsed.rate && Number(parsed.rate) > 1000) {
        dbCached = {
          rate: Number(parsed.rate),
          diff: Number(parsed.diff || 0),
          date: String(parsed.date || ''),
          source: 'cache',
          updatedAt: String(parsed.updatedAt || ''),
        };
        if (!forceRefresh && dbCached.updatedAt) {
          const age = Date.now() - new Date(dbCached.updatedAt).getTime();
          if (Number.isFinite(age) && age >= 0 && age < TTL_MS) {
            fxMemCache = { ...dbCached, ts: Date.now() };
            return res.json({ pair: 'USD/UZS', ...dbCached });
          }
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }

  const saveCache = (payload: { rate: number; diff: number; date: string; source: 'CBU' | 'ER-API'; updatedAt: string }) => {
    fxMemCache = { ...payload, ts: Date.now() };
    try {
      db.prepare(`INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, 'fx_usd_uzs', ?)`).run(JSON.stringify(payload));
    } catch {
      // ignore db cache write issue
    }
  };

  try {
    const cbuRes = await fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/', { signal: AbortSignal.timeout(4500) });
    if (cbuRes.ok) {
      const arr = (await cbuRes.json()) as Array<{ Rate?: string; Diff?: string; Date?: string }>;
      const usd = Array.isArray(arr) ? arr[0] : null;
      const rate = Number(usd?.Rate || 0);
      if (Number.isFinite(rate) && rate > 1000) {
        const payload = {
          rate,
          diff: Number(usd?.Diff || 0),
          date: String(usd?.Date || todayIso()),
          source: 'CBU' as const,
          updatedAt: new Date().toISOString(),
        };
        saveCache(payload);
        return res.json({ pair: 'USD/UZS', ...payload });
      }
    }
  } catch {
    // fall through to ER-API
  }

  try {
    const erRes = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(4500) });
    if (erRes.ok) {
      const data = (await erRes.json()) as { rates?: { UZS?: number }; time_last_update_utc?: string };
      const rate = Number(data?.rates?.UZS || 0);
      if (Number.isFinite(rate) && rate > 1000) {
        const payload = {
          rate: Math.round(rate * 100) / 100,
          diff: 0,
          date: todayIso(),
          source: 'ER-API' as const,
          updatedAt: new Date().toISOString(),
        };
        saveCache(payload);
        return res.json({ pair: 'USD/UZS', ...payload });
      }
    }
  } catch {
    // fall through to cached value
  }

  if (dbCached) {
    fxMemCache = { ...dbCached, ts: Date.now() };
    return res.json({ pair: 'USD/UZS', ...dbCached });
  }

  return res.json({
    pair: 'USD/UZS',
    rate: 12850,
    diff: 0,
    date: todayIso(),
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  });
});

app.get('/api/nav/badges', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const chatScope = personalChatScope('c', user);
  const taskScope = scopeSql('v', user);

  const unreadChatsRow = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN c.oqilmagan > 0 THEN c.oqilmagan ELSE 0 END), 0) as cnt
       FROM suhbatlar c
       WHERE ${chatScope.sql} AND COALESCE(c.tashqi_id,'') NOT IN ('777000','42777')`
    )
    .get(...chatScope.params) as { cnt: number } | undefined;

  const openTasksRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM vazifalar v WHERE ${taskScope.sql} AND v.bajarildi = 0`)
    .get(...taskScope.params) as { cnt: number } | undefined;

  const unreadSupportRow =
    user.rol === 'ega'
      ? (db.prepare(`SELECT COALESCE(SUM(unread_owner), 0) as cnt FROM support_threads`).get() as { cnt: number } | undefined)
      : (db
          .prepare(`SELECT COALESCE(SUM(unread_user), 0) as cnt FROM support_threads WHERE user_id = ?`)
          .get(user.id) as { cnt: number } | undefined);

  res.json({
    unreadChats: Number(unreadChatsRow?.cnt || 0),
    openTasks: Number(openTasksRow?.cnt || 0),
    unreadSupport: Number(unreadSupportRow?.cnt || 0),
  });
});

function notifyOwnerSupportTelegram(senderName: string, firmName: string, subject: string, text: string) {
  try {
    const owner = db
      .prepare(`SELECT tg_chat FROM users WHERE rol = 'ega' AND TRIM(COALESCE(tg_chat,'')) != '' ORDER BY id ASC LIMIT 1`)
      .get() as { tg_chat: string } | undefined;
    if (!owner?.tg_chat) return;
    const botToken =
      process.env.BOT_TOKEN ||
      ((db.prepare(`SELECT bot_token FROM firmalar WHERE TRIM(COALESCE(bot_token,'')) != '' ORDER BY id ASC LIMIT 1`).get() as { bot_token: string } | undefined)
        ?.bot_token ||
        '');
    if (!botToken) return;
    const body = `🆘 Support: ${senderName}${firmName ? ` (${firmName})` : ''}\n📌 ${subject.slice(0, 120)}\n\n${text.slice(0, 600)}`;
    void tgSendPlain(botToken, owner.tg_chat, body);
  } catch {
    // non-blocking notification
  }
}

app.get('/api/support/threads', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const statusFilter = String(req.query.status || 'all').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  let sql = `SELECT t.*, u.ism as user_name, u.login as user_login, u.rol as user_role,
                    COALESCE(u.avatar_url, '') as user_avatar,
                    COALESCE(f.nom, '') as firma_nom
             FROM support_threads t
             LEFT JOIN users u ON u.id = t.user_id
             LEFT JOIN firmalar f ON f.id = t.firma_id
             WHERE 1=1`;
  const params: Array<string | number> = [];

  if (user.rol !== 'ega') {
    sql += ` AND t.user_id = ?`;
    params.push(user.id);
  }
  if (statusFilter === 'open' || statusFilter === 'resolved') {
    sql += ` AND t.status = ?`;
    params.push(statusFilter);
  }
  sql += ` ORDER BY t.last_time DESC, t.id DESC`;

  let rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.subject || '').toLowerCase().includes(q) ||
        String(r.last_message || '').toLowerCase().includes(q) ||
        String(r.user_name || '').toLowerCase().includes(q) ||
        String(r.user_login || '').toLowerCase().includes(q) ||
        String(r.firma_nom || '').toLowerCase().includes(q)
    );
  }
  res.json(rows);
});

app.post('/api/support/threads', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const subject = String(req.body?.subject || '').trim().slice(0, 140);
  const message = String(req.body?.message || '').trim().slice(0, 3000);
  if (!subject || !message) return res.status(400).json({ error: 'INVALID_INPUT' });

  const now = new Date().toISOString();
  const unreadOwner = user.rol === 'ega' ? 0 : 1;
  const info = db
    .prepare(
      `INSERT INTO support_threads (user_id, firma_id, subject, status, unread_user, unread_owner, last_message, last_time, created_at)
       VALUES (?, ?, ?, 'open', 0, ?, ?, ?, ?)`
    )
    .run(user.id, user.firma_id, subject, unreadOwner, message.slice(0, 200), now, now);

  const threadId = Number(info.lastInsertRowid);
  db.prepare(
    `INSERT INTO support_messages (thread_id, sender_id, sender_role, text, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(threadId, user.id, user.rol, message, now);

  if (user.rol !== 'ega') {
    notifyOwnerSupportTelegram(user.ism, firm?.nom || '', subject, message);
  }
  res.status(201).json({ id: threadId });
});

app.get('/api/support/threads/:id/messages', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'INVALID_INPUT' });

  const thread = db
    .prepare(
      `SELECT t.*, u.ism as user_name, u.login as user_login, u.rol as user_role,
              COALESCE(f.nom, '') as firma_nom
       FROM support_threads t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN firmalar f ON f.id = t.firma_id
       WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!thread) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(thread.user_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  if (user.rol === 'ega') {
    db.prepare(`UPDATE support_threads SET unread_owner = 0 WHERE id = ?`).run(id);
    thread.unread_owner = 0;
  } else {
    db.prepare(`UPDATE support_threads SET unread_user = 0 WHERE id = ?`).run(id);
    thread.unread_user = 0;
  }

  const messages = db
    .prepare(
      `SELECT m.*, u.ism as sender_name, COALESCE(u.avatar_url, '') as sender_avatar
       FROM support_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.thread_id = ?
       ORDER BY m.id ASC`
    )
    .all(id);

  res.json({ thread, messages });
});

// Profile Avatar Upload / Serve / Delete (for all authenticated users)
const AVATAR_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true });
const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AVATAR_DIR),
    filename: (req, file, cb) => {
      const uid = getReqUser(req).user?.id || 'u';
      const rawExt = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
      const ext = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(rawExt) ? rawExt : '.png';
      cb(null, `av_${uid}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 4 * 1024 * 1024 },
});

app.post('/api/profile/avatar', requireAuth, (req, res) => {
  avatarUpload.single('avatar')(req, res, (err: unknown) => {
    if (err) return res.status(400).json({ error: 'UPLOAD_FAILED' });
    const f = req.file;
    if (!f) return res.status(400).json({ error: 'NO_FILE' });
    const mime = String(f.mimetype || '').toLowerCase();
    const validExt = /\.(jpe?g|png|webp|gif)$/i.test(f.originalname || '');
    if (!mime.startsWith('image/') && !validExt) {
      try { fs.unlinkSync(f.path); } catch { /* ignore */ }
      return res.status(400).json({ error: 'INVALID_FILE_TYPE' });
    }
    const { user } = getReqUser(req);
    const oldRow = db.prepare(`SELECT COALESCE(avatar_url, '') as avatar_url FROM users WHERE id = ?`).get(user.id) as { avatar_url: string } | undefined;
    if (oldRow?.avatar_url && oldRow.avatar_url.startsWith('/api/avatar/')) {
      const oldName = oldRow.avatar_url.slice('/api/avatar/'.length);
      if (isSafeMediaFilename(oldName)) {
        const oldPath = path.resolve(AVATAR_DIR, oldName);
        if (oldPath.startsWith(AVATAR_DIR + path.sep) && fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath); } catch { /* ignore */ }
        }
      }
    }
    const avatarUrl = `/api/avatar/${f.filename}`;
    db.prepare(`UPDATE users SET avatar_url = ? WHERE id = ?`).run(avatarUrl, user.id);
    res.json({ ok: true, avatar_url: avatarUrl });
  });
});

app.delete('/api/profile/avatar', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const oldRow = db.prepare(`SELECT COALESCE(avatar_url, '') as avatar_url FROM users WHERE id = ?`).get(user.id) as { avatar_url: string } | undefined;
  if (oldRow?.avatar_url && oldRow.avatar_url.startsWith('/api/avatar/')) {
    const oldName = oldRow.avatar_url.slice('/api/avatar/'.length);
    if (isSafeMediaFilename(oldName)) {
      const oldPath = path.resolve(AVATAR_DIR, oldName);
      if (oldPath.startsWith(AVATAR_DIR + path.sep) && fs.existsSync(oldPath)) {
        try { fs.unlinkSync(oldPath); } catch { /* ignore */ }
      }
    }
  }
  db.prepare(`UPDATE users SET avatar_url = '' WHERE id = ?`).run(user.id);
  res.json({ ok: true });
});

app.get('/api/avatar/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!isSafeMediaFilename(filename)) return res.status(400).json({ error: 'INVALID_FILENAME' });
  const fullPath = path.resolve(AVATAR_DIR, filename);
  if (!fullPath.startsWith(AVATAR_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.sendFile(fullPath);
});

const SUPPORT_MEDIA_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'support');
fs.mkdirSync(SUPPORT_MEDIA_DIR, { recursive: true });
const supportUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, SUPPORT_MEDIA_DIR),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
      const ext = rawExt && rawExt.length <= 6 ? rawExt : '.bin';
      cb(null, `sup_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 80 * 1024 * 1024 },
});

function safeRemoveSupportMedia(mediaUrl?: string | null) {
  if (!mediaUrl || !mediaUrl.startsWith('/api/support/media/')) return;
  const name = mediaUrl.slice('/api/support/media/'.length).split('?')[0];
  if (!isSafeMediaFilename(name)) return;
  const fullPath = path.resolve(SUPPORT_MEDIA_DIR, name);
  if (fullPath.startsWith(SUPPORT_MEDIA_DIR + path.sep) && fs.existsSync(fullPath)) {
    try { fs.unlinkSync(fullPath); } catch { /* ignore */ }
  }
}

function syncSupportThreadLastMessage(threadId: number) {
  const last = db
    .prepare(`SELECT text, created_at FROM support_messages WHERE thread_id = ? ORDER BY id DESC LIMIT 1`)
    .get(threadId) as { text: string; created_at: string } | undefined;
  if (last) {
    db.prepare(`UPDATE support_threads SET last_message = ?, last_time = ? WHERE id = ?`).run(
      String(last.text || '').slice(0, 200),
      last.created_at,
      threadId
    );
  } else {
    db.prepare(`UPDATE support_threads SET last_message = '' WHERE id = ?`).run(threadId);
  }
}

app.post('/api/support/upload', requireAuth, (req, res) => {
  supportUpload.single('file')(req, res, (err: unknown) => {
    if (err) {
      const code = (err as { code?: string })?.code;
      return res.status(400).json({ error: code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'UPLOAD_FAILED' });
    }
    const f = req.file;
    if (!f) return res.status(400).json({ error: 'NO_FILE' });
    const mime = String(f.mimetype || '').toLowerCase();
    const orig = String(f.originalname || '');
    const isImage = mime.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(orig);
    const isVideo = mime.startsWith('video/') || /\.(mp4|mov|m4v|avi|mkv)$/i.test(orig) || (mime === 'video/webm' && /\.webm$/i.test(orig));
    const isAudio =
      !isVideo &&
      (mime.startsWith('audio/') || /\.(ogg|opus|mp3|m4a|wav|aac|webm)$/i.test(orig));
    const isDoc =
      mime === 'application/pdf' ||
      mime === 'application/zip' ||
      mime === 'application/x-zip-compressed' ||
      mime === 'application/x-rar-compressed' ||
      mime === 'application/vnd.rar' ||
      mime === 'application/x-7z-compressed' ||
      /\.(pdf|zip|rar|7z|docx?|xlsx?|csv|txt)$/i.test(orig);
    if (!isImage && !isVideo && !isAudio && !isDoc) {
      try { fs.unlinkSync(f.path); } catch { /* ignore */ }
      return res.status(400).json({ error: 'INVALID_FILE_TYPE' });
    }
    const kind: 'image' | 'video' | 'audio' | 'file' = isImage ? 'image' : isVideo ? 'video' : isAudio ? 'audio' : 'file';
    const mediaUrl = `/api/support/media/${f.filename}`;
    const safeName = orig.slice(0, 120) || f.filename;
    res.json({
      ok: true,
      url: mediaUrl,
      type: kind,
      name: safeName,
      media_url: mediaUrl,
      media_type: kind,
      media_name: safeName,
    });
  });
});

app.get('/api/support/media/:filename', requireAuth, (req, res) => {
  const filename = String(req.params.filename || '');
  if (!isSafeMediaFilename(filename)) return res.status(400).json({ error: 'INVALID_FILENAME' });
  const fullPath = path.resolve(SUPPORT_MEDIA_DIR, filename);
  if (!fullPath.startsWith(SUPPORT_MEDIA_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'NOT_FOUND' });
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.webm': 'video/webm',
    '.ogg': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.wav': 'audio/wav',
    '.aac': 'audio/aac',
    '.pdf': 'application/pdf',
    '.zip': 'application/zip',
    '.rar': 'application/vnd.rar',
    '.7z': 'application/x-7z-compressed',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.csv': 'text/csv; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
  };
  if (mimeMap[ext]) res.setHeader('Content-Type', mimeMap[ext]);
  const attachmentExts = new Set(['.zip', '.rar', '.7z', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt']);
  res.setHeader('Content-Disposition', `${attachmentExts.has(ext) ? 'attachment' : 'inline'}; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(fullPath);
});

app.post('/api/support/threads/:id/messages', requireAuth, (req, res) => {
  const { user, firm } = getReqUser(req);
  const id = Number(req.params.id);
  const mediaUrl = String(req.body?.media_url || '').trim();
  const rawType = String(req.body?.media_type || '').trim();
  const mediaType = ['image', 'video', 'audio', 'voice', 'file'].includes(rawType) ? rawType : '';
  const mediaName = String(req.body?.media_name || '').trim().slice(0, 120);
  const rawText = String(req.body?.text || '').trim().slice(0, 3000);
  const defaultCaption =
    mediaType === 'image'
      ? '📷 Rasm'
      : mediaType === 'video'
      ? '🎬 Video'
      : mediaType === 'audio' || mediaType === 'voice'
      ? '🎤 Ovozli xabar'
      : mediaType === 'file'
      ? `📎 ${mediaName || 'Fayl'}`
      : '';
  const text = rawText || defaultCaption;
  if (!Number.isFinite(id) || id <= 0 || (!text && !mediaUrl)) return res.status(400).json({ error: 'INVALID_INPUT' });

  const thread = db.prepare(`SELECT * FROM support_threads WHERE id = ?`).get(id) as
    | { id: number; user_id: number; subject: string }
    | undefined;
  if (!thread) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(thread.user_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  const safeMediaUrl = mediaUrl.startsWith('/api/support/media/') ? mediaUrl : '';
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO support_messages (thread_id, sender_id, sender_role, text, media_url, media_type, media_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, user.id, user.rol, text, safeMediaUrl, safeMediaUrl ? mediaType : '', safeMediaUrl ? mediaName : '', now);

  if (user.rol === 'ega') {
    db.prepare(
      `UPDATE support_threads
       SET last_message = ?, last_time = ?, unread_user = unread_user + 1
       WHERE id = ?`
    ).run(text.slice(0, 200), now, id);

    const recipient = db
      .prepare(`SELECT tg_chat, firma_id FROM users WHERE id = ?`)
      .get(thread.user_id) as { tg_chat: string; firma_id: number | null } | undefined;
    if (recipient?.tg_chat) {
      const botToken =
        (recipient.firma_id
          ? (db.prepare(`SELECT bot_token FROM firmalar WHERE id = ?`).get(recipient.firma_id) as { bot_token: string } | undefined)
              ?.bot_token
          : '') ||
        process.env.BOT_TOKEN ||
        '';
      if (botToken) {
        void tgSendPlain(botToken, recipient.tg_chat, `📩 Dastur egasi (Support — ${thread.subject}):\n\n${text.slice(0, 700)}`);
      }
    }
  } else {
    db.prepare(
      `UPDATE support_threads
       SET last_message = ?, last_time = ?, unread_owner = unread_owner + 1, status = 'open'
       WHERE id = ?`
    ).run(text.slice(0, 200), now, id);
    notifyOwnerSupportTelegram(user.ism, firm?.nom || '', thread.subject, text);
  }

  res.status(201).json({ id: Number(info.lastInsertRowid), created_at: now });
});

app.patch('/api/support/messages/:msgId', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const msgId = Number(req.params.msgId);
  const text = String(req.body?.text || '').trim().slice(0, 3000);
  if (!Number.isFinite(msgId) || msgId <= 0 || !text) return res.status(400).json({ error: 'INVALID_INPUT' });

  const msg = db.prepare(`SELECT id, thread_id, sender_id FROM support_messages WHERE id = ?`).get(msgId) as
    | { id: number; thread_id: number; sender_id: number }
    | undefined;
  if (!msg) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(msg.sender_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  const now = new Date().toISOString();
  db.prepare(`UPDATE support_messages SET text = ?, edited_at = ? WHERE id = ?`).run(text, now, msgId);
  syncSupportThreadLastMessage(msg.thread_id);
  res.json({ ok: true, id: msgId, text, edited_at: now });
});

app.delete('/api/support/messages/:msgId', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const msgId = Number(req.params.msgId);
  if (!Number.isFinite(msgId) || msgId <= 0) return res.status(400).json({ error: 'INVALID_INPUT' });

  const msg = db
    .prepare(`SELECT id, thread_id, sender_id, COALESCE(media_url,'') as media_url FROM support_messages WHERE id = ?`)
    .get(msgId) as { id: number; thread_id: number; sender_id: number; media_url: string } | undefined;
  if (!msg) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(msg.sender_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  safeRemoveSupportMedia(msg.media_url);
  db.prepare(`DELETE FROM support_messages WHERE id = ?`).run(msgId);
  syncSupportThreadLastMessage(msg.thread_id);
  res.json({ ok: true, id: msgId });
});

app.delete('/api/support/threads/:id', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'INVALID_INPUT' });

  const thread = db.prepare(`SELECT id, user_id FROM support_threads WHERE id = ?`).get(id) as
    | { id: number; user_id: number }
    | undefined;
  if (!thread) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(thread.user_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  const medias = db
    .prepare(`SELECT COALESCE(media_url,'') as media_url FROM support_messages WHERE thread_id = ?`)
    .all(id) as Array<{ media_url: string }>;
  for (const m of medias) safeRemoveSupportMedia(m.media_url);
  db.prepare(`DELETE FROM support_messages WHERE thread_id = ?`).run(id);
  db.prepare(`DELETE FROM support_threads WHERE id = ?`).run(id);
  res.json({ ok: true, id });
});

app.patch('/api/support/threads/:id/status', requireAuth, (req, res) => {
  const { user } = getReqUser(req);
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  if (!Number.isFinite(id) || id <= 0 || (status !== 'open' && status !== 'resolved')) {
    return res.status(400).json({ error: 'INVALID_INPUT' });
  }

  const thread = db.prepare(`SELECT id, user_id FROM support_threads WHERE id = ?`).get(id) as
    | { id: number; user_id: number }
    | undefined;
  if (!thread) return res.status(404).json({ error: 'NOT_FOUND' });
  if (user.rol !== 'ega' && Number(thread.user_id) !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  db.prepare(`UPDATE support_threads SET status = ? WHERE id = ?`).run(status, id);
  res.json({ ok: true, status });
});

// ---------------------------------------------------------------------------
// 13. MOUNT VITE (DEV) OR STATIC DIST (PROD)
// ---------------------------------------------------------------------------

async function startServer() {
  app.use((req, res, next) => {
    const isHtmlRoot = req.path === '/' || req.path === '/index.html';
    const isDevCode =
      process.env.NODE_ENV !== 'production' &&
      req.path.startsWith('/src/') &&
      !/\.(?:jpe?g|png|webp|gif|svg|avif|mp4|webm|woff2?|ttf)$/i.test(req.path);
    if (req.path === '/sw.js' || isHtmlRoot || isDevCode) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'NOT_FOUND' });
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GrandTuran CRM server running on http://localhost:${PORT}`);
    startWatchers();
    startBotPolling();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
