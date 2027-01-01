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

async function unansweredDigest() {
  const cutoff = iso(-30 * 60 * 1000);
  const rows = db
    .prepare(
      `SELECT id, firma_id, masul_id, ism, oxirgi_matn, oxirgi_vaqt FROM suhbatlar
       WHERE oqilmagan > 0 AND masul_id IS NOT NULL
         AND tashqi_id NOT IN ('777000','42777')
         AND oxirgi_vaqt != '' AND oxirgi_vaqt < ?
       ORDER BY oxirgi_vaqt ASC LIMIT 60`
    )
    .all(cutoff) as Array<{
      id: number;
      firma_id: number;
      masul_id: number;
      ism: string;
      oxirgi_matn: string;
      oxirgi_vaqt: string;
    }>;
  if (!rows.length) return;

  // Group strictly per user (masul_id) — NEVER broadcast one user's private chats to another!
  const byUser = new Map<number, typeof rows>();
  for (const r of rows) {
    const arr = byUser.get(r.masul_id) || [];
    arr.push(r);
    byUser.set(r.masul_id, arr);
  }

  for (const [userId, list] of byUser) {
    const chat = getUserTgChat(userId);
    if (!chat) continue;
    const token = firmToken(list[0].firma_id || null);
    if (!token) continue;
    const hourKey = `digest_u${userId}_${nowIso().slice(0, 13)}`;
    if (!once(hourKey)) continue;
    const lines = list.slice(0, 8).map((r, i) => {
      const ts = new Date(r.oxirgi_vaqt.replace(' ', 'T') + '+05:00').getTime();
      const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
      return `${i + 1}) <b>${r.ism || 'Mijoz'}</b> — ${mins} daq javobsiz\n   «${String(r.oxirgi_matn || '').slice(0, 60)}»`;
    });
    await tgSend(
      token,
      chat,
      `⏳ <b>${list.length} ta javobsiz shaxsiy suhbatingiz</b>\n\n${lines.join('\n')}\n\n/tahlil yozsangiz AI tayyor javob tahririni yuboradi.`
    );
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
