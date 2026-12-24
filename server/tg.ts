import express from 'express';
import { db, nowIso } from './db';
import { handleBotCallback, handleBotTextMessage } from './bot';
import { chatWithAssistant } from './ai';
import { parseAccountingNote } from '../src/shared/parser';

async function tgApi(token: string, method: string, body: Record<string, unknown>) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await r.json()) as any;
  } catch {
    return null;
  }
}

export function tgSend(token: string, chatId: string, text: string, extra: Record<string, unknown> = {}) {
  return tgApi(token, 'sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', ...extra });
}

export function tgSendPlain(token: string, chatId: string, text: string) {
  return tgApi(token, 'sendMessage', { chat_id: chatId, text });
}

async function ensurePin(token: string, firmaId: number, chatId: string) {
  const key = `pin_${chatId}`;
  const row = db.prepare('SELECT qiymat FROM sozlamalar WHERE firma_id = ? AND kalit = ?').get(firmaId, key) as any;
  if (row) return;
  const r = (await tgSend(token, chatId, "🤖 <b>Grand Turan CRM AI</b> bu suhbatda faol.\nTo'xtatish: /stop")) as any;
  const mid = r && r.result && r.result.message_id;
  if (mid) await tgApi(token, 'pinChatMessage', { chat_id: chatId, message_id: mid, disable_notification: true });
  db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(firmaId, key, String(mid || '1'));
}

function findUser(firmaId: number, chatId: string) {
  return db.prepare('SELECT id, ism, rol, til FROM users WHERE tg_chat = ? AND firma_id = ?').get(chatId, firmaId) as any;
}

function saveInbox(firmaId: number, userId: number, chatId: string, name: string, matn: string, kim: string) {
  const now = nowIso();
  let row = db.prepare('SELECT id FROM suhbatlar WHERE firma_id = ? AND tashqi_id = ? AND kanal = ?').get(firmaId, chatId, 'tg') as any;
  let sid = 0;
  if (!row) {
    const r = db.prepare('INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan) VALUES (?,?,?,?,?,?,?,?,?,?)').run(firmaId, userId, 'tg', chatId, name, matn, now, now, kim === 'mijoz' ? 1 : 0, now);
    sid = Number(r.lastInsertRowid);
  } else {
    sid = Number(row.id);
    db.prepare('UPDATE suhbatlar SET oxirgi_matn = ?, oxirgi_vaqt = ?, oqilmagan = oqilmagan + ? WHERE id = ?').run(matn, now, kim === 'mijoz' ? 1 : 0, sid);
  }
  db.prepare('INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?,?,?,?,?,?,?)').run(firmaId, sid, kim, matn, kim === 'mijoz' ? 0 : 1, now, 'tg');
  return sid;
}

export async function tgHandleUpdate(firmaId: number, update: any): Promise<void> {
  const firm = db.prepare('SELECT id, bot_token, nom FROM firmalar WHERE id = ?').get(firmaId) as any;
  if (!firm || !firm.bot_token) return;
  const token = String(firm.bot_token);

  const cb = update && update.callback_query;
  if (cb) {
    const chatId = String((cb.message && cb.message.chat && cb.message.chat.id) || '');
    const u = findUser(firmaId, chatId);
    if (!u) return;
    const parts = String(cb.data || '').split(':');
    const res = handleBotCallback({ firmaId, userId: u.id, userRole: u.rol, locale: (u.til || 'uz') as any, dealId: Number(parts[1]), action: parts[0] as any, ip: 'telegram' });
    await tgApi(token, 'answerCallbackQuery', { callback_query_id: cb.id });
    await tgSend(token, chatId, String((res && (res as any).reply) || '✅'));
    return;
  }

  const msg = update && update.message;
  if (!msg) return;
  const chatId = String((msg.chat && msg.chat.id) || '');
  const text = String(msg.text || '').trim();
  if (!chatId || !text) return;
  const tgName = [msg.from && msg.from.first_name, msg.from && msg.from.last_name].filter(Boolean).join(' ') || 'Telegram';

  if (text.startsWith('/login')) {
    const login = text.replace('/login', '').trim();
    const u = db.prepare('SELECT id, ism, rol FROM users WHERE lower(login) = lower(?)').get(login) as any;
    if (!u) {
      await tgSend(token, chatId, '❌ Login topilmadi. CRM loginingizni yozing: /login LOGIN');
      return;
    }
    db.prepare('UPDATE users SET tg_chat = ?, firma_id = COALESCE(firma_id, ?) WHERE id = ?').run(chatId, firmaId, u.id);
    await tgSend(token, chatId, `✅ <b>${u.ism}</b> ulandi!\n\n/savdo 500 Mijoz ismi — savdo kiritish\n/qarz — qarzdorlar\n/kpi — ko'rsatkichlar\n/yordam — yordam`);
    return;
  }

  const user = findUser(firmaId, chatId);
  if (!user) {
    await tgSend(token, chatId, `Salom, <b>${tgName}</b>! 👋\nGrandTuran CRM botiga ulanish uchun loginingizni yuboring:\n\n<code>/login LOGIN</code>`);
    return;
  }

  if (text === '/stop' || text === '/ai off') {
    db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(firmaId, `ai_off_${user.id}`, '1');
    db.prepare('DELETE FROM sozlamalar WHERE firma_id = ? AND kalit = ?').run(firmaId, `pin_${chatId}`);
    await tgApi(token, 'unpinChatMessage', { chat_id: chatId });
    await tgSend(token, chatId, "⏸ <b>Grand Turan CRM AI to'xtatildi.</b>\nQayta yoqish: /ai on");
    return;
  }

  if (text === '/ai' || text === '/ai on') {
    db.prepare('DELETE FROM sozlamalar WHERE firma_id = ? AND kalit = ?').run(firmaId, `ai_off_${user.id}`);
    await tgSend(token, chatId, '▶️ <b>AI yoqildi.</b> Erkin savollaringizga javob beraman.\nTo\'xtatish: /stop');
    return;
  }

  saveInbox(firmaId, user.id, chatId, tgName, text, 'mijoz');

  const isCommand = text.startsWith('/');
  const isNote = !isCommand && Boolean(parseAccountingNote(text));
  if (!isCommand && !isNote) {
    const off = db.prepare('SELECT 1 FROM sozlamalar WHERE firma_id = ? AND kalit = ?').get(firmaId, `ai_off_${user.id}`);
    if (off) {
      await tgSend(token, chatId, "⏸ AI to'xtatilgan. Yoqish: /ai on");
      return;
    }
    try {
      const conv = db.prepare("SELECT id FROM suhbatlar WHERE firma_id = ? AND tashqi_id = ? AND kanal = 'tg'").get(firmaId, chatId) as any;
      const hist = conv
        ? (db.prepare('SELECT kim, matn FROM xabarlar WHERE firma_id = ? AND suhbat_id = ? ORDER BY id DESC LIMIT 8').all(firmaId, conv.id) as any[])
        : [];
      const messages = hist.reverse().map((m) => ({
        role: (m.kim === 'bot' ? 'assistant' : 'user') as 'user' | 'assistant',
        text: String(m.matn || ''),
      }));
      const ai = await chatWithAssistant({
        firmaId,
        userRole: user.rol,
        userName: user.ism,
        locale: (user.til || 'uz') as any,
        messages,
        mode: 'auto',
      } as any);
      const out = ai && ai.ok ? '🤖 Grand Turan CRM AI:\n\n' + String(ai.text || '').trim() : '⚠️ AI javob bera olmadi: ' + String((ai && ai.error) || '');
      saveInbox(firmaId, user.id, chatId, tgName, out, 'bot');
      await ensurePin(token, firmaId, chatId);
      await tgSendPlain(token, chatId, out);
    } catch (e) {
      await tgSend(token, chatId, '⚠️ ' + String((e as Error).message || e).slice(0, 150));
    }
    return;
  }

  try {
    const res = await handleBotTextMessage({
      firmaId,
      userId: user.id,
      userName: user.ism,
      userRole: user.rol,
      locale: (user.til || 'uz') as any,
      text,
      ip: 'telegram',
    });
    const reply = String((res && (res as any).reply) || '✅');
    saveInbox(firmaId, user.id, chatId, tgName, reply, 'bot');
    const card = (res as any) && (res as any).card;
    if (card && card.dealId) {
      await tgSend(token, chatId, reply, {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Tasdiq', callback_data: `ok:${card.dealId}` },
            { text: '✏️ Tahrir', callback_data: `edit:${card.dealId}` },
            { text: '🗑 O\'chirish', callback_data: `del:${card.dealId}` },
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

tgRouter.post('/webhook/:firmaId', async (req: any, res: any) => {
  const fid = Number(req.params.firmaId);
  const secret = process.env.TG_WEBHOOK_SECRET || '';
  if (secret && req.header('x-telegram-bot-api-secret-token') !== secret) return res.status(403).json({ ok: false });
  if (!Number.isFinite(fid)) return res.status(400).json({ ok: false });
  res.json({ ok: true });
  tgHandleUpdate(fid, req.body).catch(() => undefined);
});
