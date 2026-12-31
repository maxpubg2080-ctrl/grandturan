import express from 'express';
import bcrypt from 'bcryptjs';
import { db, nowIso, todayIso } from './db';
import { getUnansweredChatsSummary, handleBotCallback, handleBotTextMessage } from './bot';
import { buildEditedChatReport, chatWithAssistant } from './ai';
import { analyzeFirmMailFlightChanges } from './mail-ai';
import { parseAccountingNote, parseExpenseCommand } from '../src/shared/parser';
import { fmtMoney } from '../src/shared/i18n-core';

export const PUBLIC_WELCOME_MESSAGE =
  "Assalomu alaykum! GRAND TURAN TRAVEL ga obuna bo'ldingiz ✈️\n" +
  'Aksiyalar, arzon chiptalar va yangi turlar haqida shu yerda xabar beramiz.\n\n' +
  'Savol yoki buyurtma uchun: +998 77 418 57 57 / +998 77 393 57 57, grandturanuz@gmail.com\n' +
  "Obunani to'xtatish: /stop";

function upsertBotSubscriber(chatId: string, username: string, firstName: string, active: 0 | 1 = 1) {
  const now = nowIso();
  const existing = db.prepare('SELECT chat_id FROM bot_subscribers WHERE chat_id = ?').get(chatId) as { chat_id: string } | undefined;
  if (existing) {
    db.prepare('UPDATE bot_subscribers SET username = ?, first_name = ?, active = ?, updated_at = ? WHERE chat_id = ?').run(
      username,
      firstName,
      active,
      now,
      chatId
    );
  } else {
    db.prepare('INSERT INTO bot_subscribers (chat_id, firma_id, first_name, username, active, joined_at, updated_at) VALUES (?, 0, ?, ?, ?, ?, ?)').run(
      chatId,
      firstName,
      username,
      active,
      now,
      now
    );
  }
}

export async function syncBotMenuAndCommands(tokenOverride?: string): Promise<{ ok: boolean; appUrl: string }> {
  const token = tokenOverride || resolveTgBotToken(0);
  const appUrl = (process.env.APP_URL || 'https://grandturancrm.com').replace(/\/$/, '');
  if (!token) return { ok: false, appUrl };
  const [menuRes, cmdRes] = await Promise.all([
    tgApi(token, 'setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: 'GrandTuran CRM',
        web_app: { url: appUrl },
      },
    }),
    tgApi(token, 'setMyCommands', {
      commands: [
        { command: 'start', description: 'Boshlash / Obuna' },
        { command: 'hisobot', description: 'Bugungi hisobot, varonka va javobsizlar' },
        { command: 'savdo', description: "Oxirgi 5 ta savdo ro'yxati" },
        { command: 'varonka', description: 'Varonka bosqichlari statistikasi' },
        { command: 'javobsiz', description: 'Javob berilmagan chatlar' },
        { command: 'tahlil', description: 'AI chat va Gmail parvoz tahlili' },
        { command: 'tasdiq', description: 'Kunlik savdolarni tasdiqlash' },
        { command: 'reyting', description: 'KPI va reyting' },
        { command: 'rasxod', description: 'Rasxod kiritish (#rasxod)' },
        { command: 'stop', description: "Obuna yoki AI ni to'xtatish" },
      ],
    }),
  ]);
  return { ok: Boolean(menuRes?.ok && cmdRes?.ok), appUrl };
}

export async function broadcastToSubscribers(text: string, tokenOverride?: string): Promise<{ sent: number; failed: number; total: number }> {
  const token = tokenOverride || resolveTgBotToken(0);
  if (!token) return { sent: 0, failed: 0, total: 0 };
  const rows = db
    .prepare('SELECT chat_id FROM bot_subscribers WHERE active = 1 ORDER BY joined_at ASC')
    .all() as Array<{ chat_id: string }>;
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const res = await tgSendPlain(token, String(row.chat_id), text);
    if (res?.ok) {
      sent += 1;
    } else {
      failed += 1;
      if (res?.error_code === 403) {
        db.prepare('UPDATE bot_subscribers SET active = 0, updated_at = ? WHERE chat_id = ?').run(nowIso(), row.chat_id);
      }
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  return { sent, failed, total: rows.length };
}

async function tgApi(token: string, method: string, body: Record<string, unknown>) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await r.json()) as Record<string, any>;
  } catch {
    return null;
  }
}

export function tgSend(token: string, chatId: string, text: string, extra: Record<string, unknown> = {}) {
  return tgApi(token, 'sendMessage', { chat_id: chatId, text: text.slice(0, 4000), parse_mode: 'HTML', ...extra });
}

export function tgSendPlain(token: string, chatId: string, text: string) {
  return tgApi(token, 'sendMessage', { chat_id: chatId, text: text.slice(0, 4000) });
}

async function ensurePin(token: string, firmaId: number, chatId: string) {
  const key = `pin_${chatId}`;
  const row = db.prepare('SELECT qiymat FROM sozlamalar WHERE firma_id = ? AND kalit = ?').get(firmaId, key) as
    | { qiymat: string }
    | undefined;
  if (row) return;
  const r = await tgSend(token, chatId, "🤖 <b>Grand Turan CRM AI</b> bu suhbatda faol.\nTo'xtatish: /stop");
  const mid = r?.result?.message_id;
  if (mid) await tgApi(token, 'pinChatMessage', { chat_id: chatId, message_id: mid, disable_notification: true });
  db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(firmaId, key, String(mid || '1'));
}

function findUser(firmaId: number, chatId: string) {
  if (firmaId > 0) {
    return db
      .prepare("SELECT id, firma_id, ism, rol, til, telegram_raqam, telefon FROM users WHERE tg_chat = ? AND faol = 1 AND (firma_id = ? OR rol = 'ega') LIMIT 1")
      .get(chatId, firmaId) as
      | { id: number; firma_id: number | null; ism: string; rol: string; til: string; telegram_raqam?: string; telefon?: string }
      | undefined;
  }
  return db
    .prepare('SELECT id, firma_id, ism, rol, til, telegram_raqam, telefon FROM users WHERE tg_chat = ? AND faol = 1 ORDER BY id ASC LIMIT 1')
    .get(chatId) as
    | { id: number; firma_id: number | null; ism: string; rol: string; til: string; telegram_raqam?: string; telefon?: string }
    | undefined;
}

function saveInbox(firmaId: number, userId: number, tgPhone: string, chatId: string, name: string, matn: string, kim: string) {
  const now = nowIso();
  // Strict per-user isolation: match BOTH masul_id AND tashqi_id
  const row = db
    .prepare('SELECT id FROM suhbatlar WHERE masul_id = ? AND tashqi_id = ? AND kanal = ?')
    .get(userId, chatId, 'tg') as { id: number } | undefined;
  let sid = 0;
  if (!row) {
    const r = db
      .prepare(
        `INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, tg_phone, yaratilgan)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(firmaId, userId, 'tg', chatId, name, matn.slice(0, 300), now, now, kim === 'mijoz' ? 1 : 0, tgPhone, now);
    sid = Number(r.lastInsertRowid);
  } else {
    sid = Number(row.id);
    db.prepare('UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, tg_phone = ?, oqilmagan = oqilmagan + ? WHERE id = ? AND masul_id = ?').run(
      matn.slice(0, 300),
      now,
      tgPhone,
      kim === 'mijoz' ? 1 : 0,
      sid,
      userId
    );
  }
  db.prepare('INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?,?,?,?,?,?,?)').run(
    firmaId,
    sid,
    kim,
    matn.slice(0, 2000),
    kim === 'mijoz' ? 0 : 1,
    now,
    'tg'
  );
  return sid;
}

export function resolveTgBotToken(firmaId: number): string {
  if (firmaId > 0) {
    const firm = db.prepare('SELECT bot_token FROM firmalar WHERE id = ?').get(firmaId) as
      | { bot_token: string }
      | undefined;
    if (firm?.bot_token) return String(firm.bot_token).trim();
  }
  const envTok = String(process.env.BOT_TOKEN || '').trim();
  if (envTok) return envTok;
  const anyFirm = db
    .prepare("SELECT bot_token FROM firmalar WHERE TRIM(COALESCE(bot_token,'')) != '' ORDER BY id ASC LIMIT 1")
    .get() as { bot_token: string } | undefined;
  return String(anyFirm?.bot_token || '').trim();
}

export async function tgHandleUpdate(firmaId: number, update: Record<string, any>, explicitToken?: string): Promise<void> {
  const token = explicitToken || resolveTgBotToken(firmaId);
  if (!token) return;

  const cb = update?.callback_query;
  if (cb) {
    const chatId = String(cb.message?.chat?.id || '');
    const u = findUser(firmaId, chatId);
    if (!u) return;
    const cbData = String(cb.data || '');
    if (cbData.startsWith('fl_xa:') || cbData.startsWith('fl_yoq:')) {
      const approve = cbData.startsWith('fl_xa:');
      const rid = Number(cbData.split(':')[1] || 0);
      const rem = db
        .prepare('SELECT * FROM parvoz_eslatma WHERE id = ? AND masul_id = ?')
        .get(rid, u.id) as
        | { id: number; mijoz_ism: string; mijoz_tel: string; mijoz_tg: string; yonalish: string; uchish_sana: string }
        | undefined;
      if (!rem) {
        await tgApi(token, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Topilmadi' });
        return;
      }
      db.prepare('UPDATE parvoz_eslatma SET holat = ?, javob_vaqt = ? WHERE id = ?').run(approve ? 'xa' : 'yoq', nowIso(), rem.id);
      await tgApi(token, 'answerCallbackQuery', { callback_query_id: cb.id, text: approve ? '✅ Tasdiqlandi' : '❌ Bekor qilindi' });
      const contactLine = [rem.mijoz_tel, rem.mijoz_tg].filter(Boolean).join(' · ') || 'aloqa kiritilmagan';
      const outMsg = approve
        ? `✅ <b>Tasdiqlandi!</b>\n${rem.mijoz_ism}\n${rem.yonalish} · ${rem.uchish_sana}\nMijozga eslatma tayyorlandi (${contactLine}).`
        : `❌ Bekor qilindi: ${rem.mijoz_ism} (${rem.yonalish}) ga eslatma yuborilmaydi.`;
      await tgSend(token, chatId, outMsg);
      return;
    }
    const parts = cbData.split(':');
    const res = handleBotCallback({
      firmaId: u.firma_id ?? firmaId,
      userId: u.id,
      userRole: u.rol as any,
      locale: (u.til || 'uz') as any,
      dealId: Number(parts[1]),
      action: parts[0] as any,
      ip: 'telegram',
    });
    await tgApi(token, 'answerCallbackQuery', { callback_query_id: cb.id });
    await tgSend(token, chatId, String((res as any)?.reply || '✅'));
    return;
  }

  const msg = update?.message;
  if (!msg) return;
  const chatId = String(msg.chat?.id || '');
  const text = String(msg.text || '').trim();
  if (!chatId || !text) return;
  const tgName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Telegram';

  // Verified bot account linking: require EITHER /login LOGIN PAROL OR /login TOKEN (prevents hijacking!)
  if (text.startsWith('/login')) {
    const args = text.replace(/^\/login\s*/i, '').trim().split(/\s+/).filter(Boolean);
    let target: { id: number; firma_id: number | null; ism: string; rol: string; parol: string; token: string } | undefined;

    if (args.length === 1) {
      // Allow secret personal token binding
      target = db
        .prepare('SELECT id, firma_id, ism, rol, parol, token FROM users WHERE token = ? AND faol = 1')
        .get(args[0]) as typeof target;
      if (!target) {
        await tgSend(
          token,
          chatId,
          '🔐 Xavfsizlik uchun parol yoki shaxsiy token kerak:\n<code>/login LOGIN PAROL</code>\nyoki\n<code>/login SHAXSIY_TOKEN</code>'
        );
        return;
      }
    } else if (args.length >= 2) {
      const login = args[0];
      const password = args.slice(1).join(' ');
      const found = db
        .prepare('SELECT id, firma_id, ism, rol, parol, token FROM users WHERE lower(login) = lower(?) AND faol = 1')
        .get(login) as typeof target;
      if (!found || !bcrypt.compareSync(password, found.parol)) {
        await tgSend(token, chatId, '❌ Login yoki parol noto‘g‘ri.');
        return;
      }
      target = found;
    } else {
      await tgSend(token, chatId, '🔐 Ulanish uchun:\n<code>/login LOGIN PAROL</code>\nyoki\n<code>/login SHAXSIY_TOKEN</code>');
      return;
    }

    // Do NOT overwrite Owner (ega) firma_id!
    if (target.rol === 'ega' || firmaId === 0 || target.firma_id === firmaId) {
      db.prepare('UPDATE users SET tg_chat = ? WHERE id = ?').run(chatId, target.id);
    } else {
      await tgSend(token, chatId, '❌ Bu hisob boshqa firmaga tegishli.');
      return;
    }
    await tgSend(
      token,
      chatId,
      `✅ <b>${target.ism}</b> xavfsiz ulandi!\n\n/tahlil — AI tahlil va javob tahriri (faqat o‘z chatlaringiz)\n/kpi — ko‘rsatkichlar\n/stop — AI to‘xtatish`
    );
    return;
  }

  const user = findUser(firmaId, chatId);
  if (!user) {
    const username = String(msg.from?.username || '').trim();
    if (text === '/stop' || text.startsWith('/stop ')) {
      upsertBotSubscriber(chatId, username, tgName, 0);
      await tgSendPlain(token, chatId, "Obuna to'xtatildi. Qayta obuna bo'lish uchun /start yuboring.");
      return;
    }
    if (/^\/(hisobot|total|javobsiz|kutayotgan|tasdiq|reyting|rasxod|savdo|varonka|tahlil|ai|kim|xa|ha|yes|yoq|yo'q|no|ochir|bekor)\b/i.test(text)) {
      await tgSend(
        token,
        chatId,
        '🔐 Ushbu buyruq faqat CRM ga ulangan xodimlar uchun.\n\nUlash uchun:\n<code>/login LOGIN PAROL</code>'
      );
      return;
    }
    upsertBotSubscriber(chatId, username, tgName, 1);
    await tgSendPlain(token, chatId, PUBLIC_WELCOME_MESSAGE);
    return;
  }

  const scopeFirmId = user.firma_id ?? firmaId;
  const userPhone = String(user.telegram_raqam || user.telefon || '').trim();

  if (text === '/stop' || text === '/ai off') {
    db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(scopeFirmId, `ai_off_${user.id}`, '1');
    db.prepare('DELETE FROM sozlamalar WHERE firma_id = ? AND kalit = ?').run(scopeFirmId, `pin_${chatId}`);
    await tgApi(token, 'unpinChatMessage', { chat_id: chatId });
    await tgSend(token, chatId, "⏸ <b>Grand Turan CRM AI to'xtatildi.</b>\nQayta yoqish: /ai on");
    return;
  }

  if (text === '/ai' || text === '/ai on') {
    db.prepare('DELETE FROM sozlamalar WHERE firma_id = ? AND kalit = ?').run(scopeFirmId, `ai_off_${user.id}`);
    await tgSend(token, chatId, "▶️ <b>AI yoqildi.</b> Erkin savollaringizga javob beraman.\nTo'xtatish: /stop");
    return;
  }

  // /xa and /yoq — approve or skip latest pending 1-day-before flight reminder
  if (/^\/(xa|ha|yes)\b/i.test(text) || /^\/(yoq|yo'q|no)\b/i.test(text)) {
    const approve = /^\/(xa|ha|yes)\b/i.test(text);
    const pending = db
      .prepare("SELECT * FROM parvoz_eslatma WHERE firma_id = ? AND masul_id = ? AND holat = 'pending' ORDER BY id DESC LIMIT 1")
      .get(scopeFirmId, user.id) as
      | { id: number; mijoz_ism: string; mijoz_tel: string; mijoz_tg: string; yonalish: string; uchish_sana: string }
      | undefined;
    if (!pending) {
      await tgSendPlain(token, chatId, 'Hozircha tasdiqlash kutilayotgan uchish eslatmasi yo‘q.');
      return;
    }
    db.prepare('UPDATE parvoz_eslatma SET holat = ?, javob_vaqt = ? WHERE id = ?').run(approve ? 'xa' : 'yoq', nowIso(), pending.id);
    if (approve) {
      const contactLine = [pending.mijoz_tel, pending.mijoz_tg].filter(Boolean).join(' · ') || 'aloqa kiritilmagan';
      await tgSendPlain(
        token,
        chatId,
        `✅ Tasdiqlandi!\n${pending.mijoz_ism}\n${pending.yonalish} · ${pending.uchish_sana}\nMijozga eslatma yuborish uchun tayyor (${contactLine}).`
      );
    } else {
      await tgSendPlain(token, chatId, `❌ Bekor qilindi: ${pending.mijoz_ism} (${pending.yonalish}) ga eslatma yuborilmaydi.`);
    }
    return;
  }

  // On-demand personal AI chat + Gmail flight analysis report strictly for this user
  if (text === '/tahlil' || text.startsWith('/tahlil ')) {
    const report = await buildEditedChatReport({
      firmaId: scopeFirmId,
      userId: user.id,
      userName: user.ism,
      locale: (user.til || 'uz') as 'uz' | 'ru' | 'en',
    });
    let fullText = report.text;
    try {
      const mailRow = db
        .prepare('SELECT pochta_email FROM users WHERE id = ?')
        .get(user.id) as { pochta_email?: string } | undefined;
      if (mailRow?.pochta_email) {
        const mailCheck = await analyzeFirmMailFlightChanges(scopeFirmId, { userId: user.id, limit: 10 });
        if (mailCheck.alerts.length > 0) {
          const lines = mailCheck.alerts.slice(0, 5).map((a) => `• ${a.subject}: ${a.summary}`);
          fullText += `\n\n📧 Gmail parvoz o'zgarishlari (${mailCheck.alerts.length}):\n${lines.join('\n')}`;
        } else {
          fullText += `\n\n📧 Gmail tekshirildi (${mailCheck.checked} ta xat): parvoz o'zgarishi topilmadi.`;
        }
      }
    } catch {
      // ignore mail AI errors during on-demand report
    }
    await tgSendPlain(token, chatId, fullText);
    return;
  }

  saveInbox(scopeFirmId, user.id, userPhone, chatId, tgName, text, 'mijoz');

  const isCommand = text.startsWith('/') || Boolean(parseExpenseCommand(text));
  const isNote = !isCommand && Boolean(parseAccountingNote(text));
  if (!isCommand && !isNote) {
    const off = db.prepare('SELECT 1 FROM sozlamalar WHERE firma_id = ? AND kalit = ?').get(scopeFirmId, `ai_off_${user.id}`);
    if (off) {
      await tgSend(token, chatId, "⏸ AI to'xtatilgan. Yoqish: /ai on");
      return;
    }
    try {
      const conv = db
        .prepare("SELECT id FROM suhbatlar WHERE masul_id = ? AND tashqi_id = ? AND kanal = 'tg'")
        .get(user.id, chatId) as { id: number } | undefined;
      const hist = conv
        ? (db.prepare('SELECT kim, matn FROM xabarlar WHERE suhbat_id = ? ORDER BY id DESC LIMIT 6').all(conv.id) as Array<{
            kim: string;
            matn: string;
          }>)
        : [];
      const messages = hist.reverse().map((m) => ({
        role: (m.kim === 'bot' ? 'assistant' : 'user') as 'user' | 'assistant',
        text: String(m.matn || ''),
      }));
      const ai = await chatWithAssistant({
        firmaId: scopeFirmId,
        userRole: user.rol,
        userName: user.ism,
        locale: (user.til || 'uz') as 'uz' | 'ru' | 'en',
        messages,
      });
      const out = ai.ok ? '🤖 Grand Turan CRM AI:\n\n' + ai.text.trim() : '⚠️ AI javob bera olmadi: ' + String(ai.error || '');
      saveInbox(scopeFirmId, user.id, userPhone, chatId, tgName, out, 'bot');
      await ensurePin(token, scopeFirmId, chatId);
      await tgSendPlain(token, chatId, out);
    } catch (e) {
      await tgSend(token, chatId, '⚠️ ' + String((e as Error).message || e).slice(0, 150));
    }
    return;
  }

  try {
    const res = await handleBotTextMessage({
      firmaId: scopeFirmId,
      userId: user.id,
      userName: user.ism,
      userRole: user.rol as any,
      locale: (user.til || 'uz') as any,
      text,
      ip: 'telegram',
    });
    const reply = String((res as any)?.reply || '✅');
    saveInbox(scopeFirmId, user.id, userPhone, chatId, tgName, reply, 'bot');
    const card = (res as any)?.card;
    if (card?.dealId) {
      await tgSend(token, chatId, reply, {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Tasdiq', callback_data: `ok:${card.dealId}` },
            { text: '✏️ Tahrir', callback_data: `edit:${card.dealId}` },
            { text: "🗑 O'chirish", callback_data: `del:${card.dealId}` },
          ]],
        },
      });
    } else {
      await tgSend(token, chatId, reply);
    }
  } catch (e) {
    await tgSend(token, chatId, '⚠️ Xatolik: ' + String((e as Error).message || e).slice(0, 120));
  }
}

export const tgRouter = express.Router();

tgRouter.post('/webhook/:firmaId', async (req, res) => {
  const fid = Number(req.params.firmaId);
  const secret = process.env.TG_WEBHOOK_SECRET || '';
  if (secret && req.header('x-telegram-bot-api-secret-token') !== secret) return res.status(403).json({ ok: false });
  if (!Number.isFinite(fid) || fid < 0) return res.status(400).json({ ok: false });
  res.json({ ok: true });
  tgHandleUpdate(fid, req.body).catch(() => undefined);
});

let botPollingStarted = false;
let botSchedulerStarted = false;

function tashkentNowParts(): { dateStr: string; hour: number; minute: number } {
  const shifted = new Date(Date.now() + 5 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return { dateStr: `${y}-${m}-${d}`, hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes() };
}

function alreadySentSchedule(key: string): boolean {
  return Boolean(db.prepare('SELECT 1 FROM sozlamalar WHERE firma_id = 0 AND kalit = ?').get(key));
}

function markSentSchedule(key: string) {
  db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, ?)').run(key, nowIso());
}

export function startBotDailyScheduler(): void {
  if (botSchedulerStarted) return;
  botSchedulerStarted = true;

  const tick = async () => {
    const token = resolveTgBotToken(0);
    if (!token) return;
    const { dateStr, hour, minute } = tashkentNowParts();

    // 09:00 — 1-day-before flight reminders asking manager /xa or /yoq (strictly per user/firm)
    if (hour >= 9 && hour < 21) {
      const tomorrowDt = new Date(`${dateStr}T12:00:00Z`);
      tomorrowDt.setUTCDate(tomorrowDt.getUTCDate() + 1);
      const tomorrowStr = tomorrowDt.toISOString().slice(0, 10);
      const key = `bot_flight_1d_${dateStr}`;
      if (!alreadySentSchedule(key)) {
        markSentSchedule(key);
        const flights = db
          .prepare(
            `SELECT s.id, s.firma_id, s.masul_id, s.yonalish, s.muddat, s.nom,
                    COALESCE(NULLIF(m.ism,''), s.mijoz_ism, s.mijoz_tg, 'Mijoz') as mijoz_ism,
                    COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel,
                    COALESCE(s.mijoz_tg, m.telegram, '') as mijoz_tg,
                    u.tg_chat
             FROM savdolar s
             LEFT JOIN mijozlar m ON m.id = s.mijoz_id
             JOIN users u ON u.id = s.masul_id
             WHERE s.bosqich = 'yopildi'
               AND s.muddat LIKE ?
               AND u.faol = 1
               AND TRIM(COALESCE(u.tg_chat,'')) != ''`
          )
          .all(`${tomorrowStr}%`) as Array<{
          id: number;
          firma_id: number;
          masul_id: number;
          yonalish: string;
          muddat: string;
          nom: string;
          mijoz_ism: string;
          mijoz_tel: string;
          mijoz_tg: string;
          tg_chat: string;
        }>;
        for (const fl of flights) {
          const exists = db
            .prepare('SELECT id FROM parvoz_eslatma WHERE savdo_id = ? AND uchish_sana = ? LIMIT 1')
            .get(fl.id, tomorrowStr);
          if (exists) continue;
          const timeHint = fl.nom || fl.yonalish || '';
          const msgText =
            `✈️ <b>Ertaga uchish eslatmasi!</b>\n` +
            `<b>${fl.mijoz_ism}</b>\n` +
            `Ertaga (${tomorrowStr})\n` +
            `${timeHint}\n\n` +
            `Mijozni ogohlantirib eslatma yuboraymi?\n` +
            `✅ /xa — ha, tasdiqlayman\n` +
            `❌ /yoq — hozircha shart emas`;
          const ins = db
            .prepare(
              `INSERT INTO parvoz_eslatma (firma_id, masul_id, savdo_id, mijoz_ism, mijoz_tel, mijoz_tg, yonalish, uchish_sana, xabar, holat, yaratilgan)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
            )
            .run(fl.firma_id, fl.masul_id, fl.id, fl.mijoz_ism, fl.mijoz_tel, fl.mijoz_tg, fl.yonalish || fl.nom, tomorrowStr, msgText, nowIso());
          const remId = Number(ins.lastInsertRowid);
          await tgSend(token, fl.tg_chat, msgText, {
            reply_markup: {
              inline_keyboard: [[
                { text: '✅ Ha (/xa)', callback_data: `fl_xa:${remId}` },
                { text: '❌ Yo‘q (/yoq)', callback_data: `fl_yoq:${remId}` },
              ]],
            },
          });
        }
      }
    }

    // 18:00 — Reminder to linked staff with 0 deals today + unanswered count
    if (hour === 18 && minute < 5) {
      const key = `bot_sched_18_${dateStr}`;
      if (!alreadySentSchedule(key)) {
        markSentSchedule(key);
        const linked = db
          .prepare("SELECT id, firma_id, ism, rol, til, tg_chat FROM users WHERE faol = 1 AND TRIM(COALESCE(tg_chat,'')) != ''")
          .all() as Array<{ id: number; firma_id: number | null; ism: string; rol: string; til: string; tg_chat: string }>;
        for (const u of linked) {
          const fid = u.firma_id ?? 1;
          const cnt = (
            db
              .prepare('SELECT COUNT(*) as c FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?')
              .get(fid, u.id, `${dateStr}%`) as { c: number }
          ).c;
          const unanswered = getUnansweredChatsSummary(fid, u.id, (u.til || 'uz') as 'uz' | 'ru' | 'en', 5);
          if (cnt === 0 || unanswered.count > 0) {
            const msg =
              `Eslatma: bugungi savdolaringizni kiriting.\n` +
              `Botga shunchaki yozsangiz bo'ladi, masalan:\n` +
              `TAS-DXB 26.10 2 300 320 Ali 998901234567\n` +
              `Rasxod bo'lsa: #rasxod 414000 izoh` +
              (cnt === 0 ? `\n\nBugungi savdolar: 0 ta.` : `\n\nBugungi savdolar: ${cnt} ta.`) +
              (unanswered.count > 0 ? `\n${unanswered.text}` : '');
            await tgSendPlain(token, u.tg_chat, msg);
          }
        }
      }
    }

    // 21:00 — Closing summary + /tasdiq prompt
    if (hour === 21 && minute < 5) {
      const key = `bot_sched_21_${dateStr}`;
      if (!alreadySentSchedule(key)) {
        markSentSchedule(key);
        const linked = db
          .prepare("SELECT id, firma_id, ism, rol, til, tg_chat FROM users WHERE faol = 1 AND TRIM(COALESCE(tg_chat,'')) != ''")
          .all() as Array<{ id: number; firma_id: number | null; ism: string; rol: string; til: string; tg_chat: string }>;
        for (const u of linked) {
          const fid = u.firma_id ?? 1;
          const row = db
            .prepare('SELECT COUNT(*) as cnt, COALESCE(SUM(summa - xarajat), 0) as profit FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?')
            .get(fid, u.id, `${dateStr}%`) as { cnt: number; profit: number };
          const unanswered = getUnansweredChatsSummary(fid, u.id, (u.til || 'uz') as 'uz' | 'ru' | 'en', 5);
          const text =
            row.cnt === 0
              ? `Bugungi yakuningiz · ${dateStr}\nBugun savdo kiritilmagan.\nTo'g'rimi? Tasdiqlang. Esdan chiqqan savdo bo'lsa — hozir kiriting,\nsoat 23:00 gacha vaqt bor, keyin rahbarga yuboriladi.` +
                (unanswered.count > 0 ? `\n\n${unanswered.text}` : '')
              : `Bugungi yakuningiz · ${dateStr}\n${row.cnt} ta savdo · foyda ${fmtMoney(row.profit, 'USD')}.\nTo'g'rimi? Tasdiqlang: /tasdiq\nSoat 23:00 gacha vaqt bor, keyin rahbarga yuboriladi.` +
                (unanswered.count > 0 ? `\n\n${unanswered.text}` : '');
          await tgSendPlain(token, u.tg_chat, text);
        }
      }
    }

    // 22:00 — Follow-up if still unconfirmed before 23:00 boss report
    if (hour === 22 && minute < 5) {
      const key = `bot_sched_22_${dateStr}`;
      if (!alreadySentSchedule(key)) {
        markSentSchedule(key);
        const linked = db
          .prepare("SELECT id, firma_id, ism, rol, til, tg_chat FROM users WHERE faol = 1 AND TRIM(COALESCE(tg_chat,'')) != ''")
          .all() as Array<{ id: number; firma_id: number | null; ism: string; rol: string; til: string; tg_chat: string }>;
        for (const u of linked) {
          const fid = u.firma_id ?? 1;
          const total = (
            db
              .prepare('SELECT COUNT(*) as c FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?')
              .get(fid, u.id, `${dateStr}%`) as { c: number }
          ).c;
          const confirmed = (
            db
              .prepare('SELECT COUNT(*) as c FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ? AND tasdiq = 1')
              .get(fid, u.id, `${dateStr}%`) as { c: number }
          ).c;
          if (total === 0 || confirmed < total) {
            const line =
              total === 0
                ? 'Bugun savdo kiritilmagan.'
                : `${total} ta savdodan ${total - confirmed} tasi tasdiqlanmagan (/tasdiq).`;
            await tgSendPlain(token, u.tg_chat, `Hali tasdiqlamadingiz · ${dateStr}\n${line}\nSoat 23:00 da rahbarga shu holatda ketadi.`);
          }
        }
      }
    }

    // 23:00 — Boss summary strictly per firm
    if (hour === 23 && minute < 5) {
      const key = `bot_sched_23_${dateStr}`;
      if (!alreadySentSchedule(key)) {
        markSentSchedule(key);
        const bosses = db
          .prepare("SELECT id, firma_id, ism, til, tg_chat FROM users WHERE faol = 1 AND rol = 'boshliq' AND TRIM(COALESCE(tg_chat,'')) != ''")
          .all() as Array<{ id: number; firma_id: number; ism: string; til: string; tg_chat: string }>;
        for (const b of bosses) {
          const firmRow = db.prepare('SELECT nom FROM firmalar WHERE id = ?').get(b.firma_id) as { nom: string } | undefined;
          const empRows = db
            .prepare(
              `SELECT u.ism, COUNT(s.id) as cnt, COALESCE(SUM(s.summa - s.xarajat), 0) as profit
               FROM users u
               LEFT JOIN savdolar s ON s.masul_id = u.id AND s.firma_id = ? AND s.yaratilgan LIKE ?
               WHERE u.firma_id = ? AND u.faol = 1 AND u.rol IN ('xodim','boshliq')
               GROUP BY u.id
               ORDER BY profit DESC`
            )
            .all(b.firma_id, `${dateStr}%`, b.firma_id) as Array<{ ism: string; cnt: number; profit: number }>;
          const totalDeals = empRows.reduce((s, r) => s + Number(r.cnt || 0), 0);
          const totalProfit = empRows.reduce((s, r) => s + Number(r.profit || 0), 0);
          const expRows = db
            .prepare('SELECT valyuta, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM rasxodlar WHERE firma_id = ? AND sana = ? GROUP BY valyuta')
            .all(b.firma_id, dateStr) as Array<{ valyuta: string; cnt: number; total: number }>;
          const expCount = expRows.reduce((s, r) => s + Number(r.cnt || 0), 0);
          const expParts = expRows.map((r) => fmtMoney(Number(r.total || 0), r.valyuta === 'USD' ? 'USD' : 'UZS'));
          const empLines = empRows.map((r) => `• ${r.ism}: ${r.cnt} ta · ${fmtMoney(r.profit, 'USD')}`);
          const msg =
            `🏢 ${firmRow?.nom || 'Firma'} — kunlik hisobot (${dateStr})\n` +
            `Jami: ${totalDeals} ta savdo · Foyda: ${fmtMoney(totalProfit, 'USD')}\n` +
            (expCount > 0 ? `Rasxod: ${expCount} ta (${expParts.join(' + ')})\n` : '') +
            `\n${empLines.join('\n')}`;
          await tgSendPlain(token, b.tg_chat, msg);
        }
      }
    }
  };

  setInterval(() => {
    void tick().catch(() => undefined);
  }, 60_000);
}

let activePollCancel: (() => void) | null = null;

export function restartBotPolling(): void {
  if (activePollCancel) {
    activePollCancel();
    activePollCancel = null;
  }
  botPollingStarted = false;
  startBotPolling();
}

export function startBotPolling(): void {
  if (botPollingStarted) return;
  if (process.env.TG_USE_WEBHOOK === '1') return;
  const token = resolveTgBotToken(0);
  if (!token) return;
  botPollingStarted = true;

  let offset = 0;
  let active = true;
  activePollCancel = () => {
    active = false;
  };

  // Automatically wire Telegram left-side Web App CRM hook + command list + daily reminders
  void syncBotMenuAndCommands(token).catch(() => undefined);
  startBotDailyScheduler();

  const loop = async () => {
    try {
      // Clear any stale webhook silently so getUpdates can receive /login, /tahlil, /kpi
      const info = await tgApi(token, 'getWebhookInfo', {});
      if (info?.result?.url && process.env.TG_KEEP_WEBHOOK !== '1') {
        await tgApi(token, 'deleteWebhook', { drop_pending_updates: false });
      }
    } catch {
      // ignore startup check failure
    }
    while (active) {
      try {
        const res = await tgApi(token, 'getUpdates', {
          offset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query'],
        });
        if (!active) break;
        if (!res || res.ok === false) {
          // Avoid tight spin if another instance is polling (409) or token invalid (401)
          if (res?.error_code === 401 || res?.error_code === 409) {
            console.warn('[tg-bot polling stopped]', res?.error_code, res?.description || '');
            active = false;
            break;
          }
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }
        const updates = Array.isArray(res.result) ? res.result : [];
        for (const upd of updates) {
          offset = Math.max(offset, Number(upd.update_id || 0) + 1);
          await tgHandleUpdate(0, upd, token).catch(() => undefined);
        }
      } catch {
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };
  void loop();
}
