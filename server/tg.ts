import express from 'express';
import bcrypt from 'bcryptjs';
import { db, nowIso } from './db';
import { handleBotCallback, handleBotTextMessage } from './bot';
import { buildEditedChatReport, chatWithAssistant } from './ai';
import { parseAccountingNote } from '../src/shared/parser';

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
  return db
    .prepare('SELECT id, firma_id, ism, rol, til, telegram_raqam, telefon FROM users WHERE tg_chat = ? AND faol = 1 AND (firma_id = ? OR rol = \'ega\')')
    .get(chatId, firmaId) as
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

export async function tgHandleUpdate(firmaId: number, update: Record<string, any>): Promise<void> {
  const firm = db.prepare('SELECT id, bot_token, nom FROM firmalar WHERE id = ?').get(firmaId) as
    | { id: number; bot_token: string; nom: string }
    | undefined;
  if (!firm || !firm.bot_token) return;
  const token = String(firm.bot_token);

  const cb = update?.callback_query;
  if (cb) {
    const chatId = String(cb.message?.chat?.id || '');
    const u = findUser(firmaId, chatId);
    if (!u) return;
    const parts = String(cb.data || '').split(':');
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
    if (target.rol === 'ega') {
      db.prepare('UPDATE users SET tg_chat = ? WHERE id = ?').run(chatId, target.id);
    } else if (target.firma_id === firmaId) {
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
    await tgSend(
      token,
      chatId,
      `Salom, <b>${tgName}</b>! 👋\nGrandTuran CRM botiga ulanish uchun:\n\n<code>/login LOGIN PAROL</code>`
    );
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

  // On-demand personal AI chat analysis + edited reply report directly to this user's own bot chat
  if (text === '/tahlil' || text.startsWith('/tahlil ')) {
    const report = await buildEditedChatReport({
      firmaId: scopeFirmId,
      userId: user.id,
      userName: user.ism,
      locale: (user.til || 'uz') as 'uz' | 'ru' | 'en',
    });
    await tgSendPlain(token, chatId, report.text);
    return;
  }

  saveInbox(scopeFirmId, user.id, userPhone, chatId, tgName, text, 'mijoz');

  const isCommand = text.startsWith('/');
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
  if (!Number.isFinite(fid) || fid <= 0) return res.status(400).json({ ok: false });
  res.json({ ok: true });
  tgHandleUpdate(fid, req.body).catch(() => undefined);
});
