import { db, nowIso } from './db';
import { tgSend } from './tg';

function iso(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString().replace('T', ' ').slice(0, 19);
}

function firmToken(firmaId: number | null): string {
  if (firmaId) {
    const f = db.prepare('SELECT bot_token FROM firmalar WHERE id = ?').get(firmaId) as { bot_token: string } | undefined;
    if (f?.bot_token) return String(f.bot_token);
  }
  const anyFirm = db.prepare("SELECT bot_token FROM firmalar WHERE bot_token != '' ORDER BY id ASC LIMIT 1").get() as
    | { bot_token: string }
    | undefined;
  return anyFirm?.bot_token || process.env.BOT_TOKEN || '';
}

function once(key: string): boolean {
  const f = db.prepare('SELECT 1 FROM sozlamalar WHERE firma_id = 0 AND kalit = ?').get(key);
  if (f) return false;
  db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, ?)').run(key, nowIso());
  return true;
}

function getUserTgChat(userId: number | null): string {
  if (!userId) return '';
  const u = db.prepare("SELECT tg_chat FROM users WHERE id = ? AND faol = 1").get(userId) as { tg_chat: string } | undefined;
  return String(u?.tg_chat || '').trim();
}

async function flightReminders() {
  const lo = iso(0);
  const hi = iso(26 * 3600 * 1000);
  const rows = db
    .prepare(
      `SELECT id, firma_id, yulovchi, reys, qayerdan, qayerga, uchish_vaqt, masul_id
       FROM aviabiletlar WHERE uchish_vaqt >= ? AND uchish_vaqt <= ?`
    )
    .all(lo, hi) as Array<{
      id: number;
      firma_id: number;
      yulovchi: string;
      reys: string;
      qayerdan: string;
      qayerga: string;
      uchish_vaqt: string;
      masul_id: number | null;
    }>;

  for (const r of rows) {
    if (!once(`flight_${r.id}`)) continue;
    const token = firmToken(r.firma_id);
    if (!token) continue;
    // Send strictly to the responsible user (or firm boss only when unassigned)
    let targetChat = getUserTgChat(r.masul_id);
    if (!targetChat && !r.masul_id) {
      const boss = db
        .prepare("SELECT tg_chat FROM users WHERE firma_id = ? AND rol = 'boshliq' AND tg_chat != '' LIMIT 1")
        .get(r.firma_id) as { tg_chat: string } | undefined;
      targetChat = boss?.tg_chat || '';
    }
    if (!targetChat) continue;

    const matn = `✈️ <b>Eslatma: parvoz ertaga</b>\n👤 ${r.yulovchi}\n🛫 ${r.qayerdan} → ${r.qayerga}\n🕒 ${r.uchish_vaqt}\n🎫 ${r.reys}`;
    db.prepare(
      `INSERT OR REPLACE INTO eslatmalar (firma_id, tur, yuborilish, kanal, holat, matn, dedupe_key, yuborilgan_vaqt)
       VALUES (?, 'parvoz', ?, 'tg', 'yuborildi', ?, ?, ?)`
    ).run(r.firma_id, r.uchish_vaqt, matn, `flight_${r.id}`, nowIso());
    await tgSend(token, targetChat, matn);
  }
}

let started = false;

export function startWatchers() {
  if (started) return;
  started = true;
  const run = async () => {
    try {
      await flightReminders();
    } catch {}
    // Unsolicited unanswered chat digest disabled per user request so the bot never spams chats on its own.
  };
  setTimeout(run, 20000);
  setInterval(run, 10 * 60 * 1000);
}
