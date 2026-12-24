import { db, nowIso } from './db';
import { tgSend } from './tg';

function iso(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString().replace('T', ' ').slice(0, 19);
}

function staffChats(firmaId: number): string[] {
  const rows = db.prepare("SELECT tg_chat FROM users WHERE firma_id = ? AND tg_chat != ''").all(firmaId) as any[];
  return rows.map((r) => String(r.tg_chat)).filter(Boolean);
}

function firmToken(firmaId: number): string {
  const f = db.prepare('SELECT bot_token FROM firmalar WHERE id = ?').get(firmaId) as any;
  return f ? String(f.bot_token || '') : '';
}

function once(key: string): boolean {
  const f = db.prepare('SELECT 1 FROM sozlamalar WHERE firma_id = 0 AND kalit = ?').get(key);
  if (f) return false;
  db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (0, ?, ?)').run(key, nowIso());
  return true;
}

async function sendToStaff(firmaId: number, text: string) {
  const token = firmToken(firmaId);
  if (!token) return;
  for (const chat of staffChats(firmaId)) await tgSend(token, chat, text);
}

async function flightReminders() {
  const lo = iso(0);
  const hi = iso(26 * 3600 * 1000);
  const rows = db
    .prepare(
      `SELECT id, firma_id, yulovchi, reys, qayerdan, qayerga, uchish_vaqt, masul_id
       FROM aviabiletlar WHERE uchish_vaqt >= ? AND uchish_vaqt <= ?`
    )
    .all(lo, hi) as any[];
  for (const r of rows) {
    if (!once(`flight_${r.id}`)) continue;
    const matn = `✈️ <b>Eslatma: parvoz ertaga</b>\n👤 ${r.yulovchi}\n🛫 ${r.qayerdan} → ${r.qayerga}\n🕒 ${r.uchish_vaqt}\n🎫 ${r.reys}`;
    db.prepare(
      `INSERT OR REPLACE INTO eslatmalar (firma_id, tur, yuborilish, kanal, holat, matn, dedupe_key, yuborilgan_vaqt)
       VALUES (?, 'parvoz', ?, 'tg', 'yuborildi', ?, ?, ?)`
    ).run(r.firma_id, r.uchish_vaqt, matn, `flight_${r.id}`, nowIso());
    await sendToStaff(r.firma_id, matn);
  }
}

async function unansweredDigest() {
  const cutoff = iso(-30 * 60 * 1000);
  const rows = db
    .prepare(
      `SELECT id, firma_id, ism, oxirgi_matn, oxirgi_vaqt FROM suhbatlar
       WHERE oqilmagan > 0 AND oxirgi_vaqt != '' AND oxirgi_vaqt < ? ORDER BY oxirgi_vaqt ASC LIMIT 20`
    )
    .all(cutoff) as any[];
  if (!rows.length) return;
  const byFirm = new Map<number, any[]>();
  for (const r of rows) {
    const arr = byFirm.get(r.firma_id) || [];
    arr.push(r);
    byFirm.set(r.firma_id, arr);
  }
  for (const [firmaId, list] of byFirm) {
    const hourKey = `digest_${firmaId}_${nowIso().slice(0, 13)}`;
    if (!once(hourKey)) continue;
    const lines = list.slice(0, 10).map((r, i) => {
      const mins = Math.max(1, Math.round((Date.now() - new Date(r.oxirgi_vaqt.replace(' ', 'T')).getTime()) / 60000));
      return `${i + 1}) <b>${r.ism || 'Mijoz'}</b> — ${mins} daq javobsiz\n   «${String(r.oxirgi_matn || '').slice(0, 60)}»`;
    });
    await sendToStaff(firmaId, `⏳ <b>${list.length} ta javobsiz suhbat</b>\n\n${lines.join('\n')}\n\nCRM → Suhbatlar bo'limida javob bering.`);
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
    try {
      await unansweredDigest();
    } catch {}
  };
  setTimeout(run, 20000);
  setInterval(run, 10 * 60 * 1000);
}
