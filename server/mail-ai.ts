import { db, nowIso } from './db';
import { runAiTask } from './ai';
import { resolveTgBotToken, tgSendPlain } from './tg';

const FLIGHT_KEYWORDS_RE =
  /\b(flight|airline|airways|rebook|reschedul|schedule\s*change|delay|cancel|boarding|terminal|gate|baggage|luggage|pnr|booking|e-?ticket|itinerary|departure|arrival|reyis|reys|bilet|bagaj|parvoz|uchish|перенос|задерж|вылет|прилет|рейс|билет|багаж|бронь|отмен)\b/i;

export interface FlightAlertResult {
  checked: number;
  alerts: Array<{
    mailId: number;
    subject: string;
    summary: string;
    sent: boolean;
  }>;
}

/**
 * Analyzes recent airline / booking emails strictly within ONE firm against that firm's
 * upcoming deals, and sends a clear Uzbek alert ONLY to that firm's linked Telegram bot users.
 */
export async function analyzeFirmMailFlightChanges(
  firmaId: number,
  options?: { userId?: number; onlyMailIds?: number[]; limit?: number }
): Promise<FlightAlertResult> {
  const userId = options?.userId ? Number(options.userId) : 0;
  if ((!firmaId || firmaId <= 0) && userId <= 0) return { checked: 0, alerts: [] };

  const limit = Math.min(20, Math.max(1, options?.limit ?? 10));
  let mails: Array<{ id: number; kimdan: string; mavzu: string; matn: string; vaqt: string }> = [];

  if (options?.onlyMailIds && options.onlyMailIds.length > 0) {
    const placeholders = options.onlyMailIds.map(() => '?').join(',');
    mails = userId > 0
      ? (db
          .prepare(
            `SELECT id, kimdan, mavzu, matn, vaqt
             FROM pochta_xatlari
             WHERE user_id = ? AND papka = 'inbox' AND id IN (${placeholders})
             ORDER BY id DESC`
          )
          .all(userId, ...options.onlyMailIds) as typeof mails)
      : (db
          .prepare(
            `SELECT id, kimdan, mavzu, matn, vaqt
             FROM pochta_xatlari
             WHERE firma_id = ? AND papka = 'inbox' AND id IN (${placeholders})
             ORDER BY id DESC`
          )
          .all(firmaId, ...options.onlyMailIds) as typeof mails);
  } else {
    mails = userId > 0
      ? (db
          .prepare(
            `SELECT id, kimdan, mavzu, matn, vaqt
             FROM pochta_xatlari
             WHERE user_id = ? AND papka = 'inbox'
             ORDER BY id DESC
             LIMIT ?`
          )
          .all(userId, limit) as typeof mails)
      : (db
          .prepare(
            `SELECT id, kimdan, mavzu, matn, vaqt
             FROM pochta_xatlari
             WHERE firma_id = ? AND papka = 'inbox'
             ORDER BY id DESC
             LIMIT ?`
          )
          .all(firmaId, limit) as typeof mails);
  }

  const candidateMails = mails.filter((m) => FLIGHT_KEYWORDS_RE.test(`${m.mavzu} ${m.matn}`));
  if (candidateMails.length === 0) {
    return { checked: 0, alerts: [] };
  }

  const upcomingDeals = firmaId > 0
    ? (db
        .prepare(
          `SELECT s.id, s.yonalish, s.nom, s.muddat, s.masul_id,
                  COALESCE(NULLIF(m.ism,''), s.mijoz_ism, s.mijoz_tg, '') as mijoz_ism,
                  COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel
           FROM savdolar s
           LEFT JOIN mijozlar m ON m.id = s.mijoz_id
           WHERE s.firma_id = ? AND s.bosqich IN ('yangi','jarayonda','taklif','yopildi')
           ORDER BY s.muddat DESC, s.id DESC
           LIMIT 30`
        )
        .all(firmaId) as Array<{
        id: number;
        yonalish: string;
        nom: string;
        muddat: string;
        masul_id: number;
        mijoz_ism: string;
        mijoz_tel: string;
      }>)
    : [];

  const dealCtx = upcomingDeals
    .map((d) => `#${d.id} | ${d.mijoz_ism || 'Mijoz'} | ${d.yonalish} | Sana: ${d.muddat || '—'} | Izoh: ${d.nom || '—'}`)
    .join('\n');

  const botToken = resolveTgBotToken(firmaId);
  const recipients = userId > 0
    ? (db
        .prepare("SELECT id, tg_chat FROM users WHERE id = ? AND faol = 1 AND TRIM(COALESCE(tg_chat,'')) != ''")
        .all(userId) as Array<{ id: number; tg_chat: string }>)
    : (db
        .prepare(
          "SELECT id, tg_chat FROM users WHERE firma_id = ? AND faol = 1 AND rol = 'boshliq' AND TRIM(COALESCE(tg_chat,'')) != ''"
        )
        .all(firmaId) as Array<{ id: number; tg_chat: string }>);

  const alerts: FlightAlertResult['alerts'] = [];

  for (const mail of candidateMails) {
    const alreadyKey = userId > 0 ? `mail_ai_alert_u_${userId}_${mail.id}` : `mail_ai_alert_${firmaId}_${mail.id}`;
    const already = db
      .prepare('SELECT 1 FROM sozlamalar WHERE firma_id = ? AND kalit = ?')
      .get(firmaId, alreadyKey);
    if (already) continue;

    const prompt = [
      `Quyidagi kiruvchi aviakompaniya/bron xatini tahlil qil va mavjud savdolar bilan solishtir.`,
      `Agar xatda REYS O'ZGARISHI (sana, uchish/qo'nish vaqti, bagaj kg, terminal/gate, bekor qilish yoki kechikish) bo'lsa, O'zbek tilida qisqa va ANIQ xabar yoz:`,
      `- Oldingi ma'lumot (agar savdoda bo'lsa)`,
      `- Yangi ma'lumot (xatdan)`,
      `- Qaysi mijoz / yo'nalishga tegishli`,
      `Agar hech qanday o'zgarish yoki muhim parvoz xabari bo'lmasa, faqatgina "NO_CHANGE" deb javob ber.`,
      ``,
      `MAVJUD SAVDOLAR:`,
      dealCtx || '(hozircha savdo yo‘q)',
      ``,
      `EMAIL:`,
      `Kimdan: ${mail.kimdan}`,
      `Mavzu: ${mail.mavzu}`,
      `Sana: ${mail.vaqt}`,
      `Matn:\n${String(mail.matn || '').slice(0, 2500)}`,
    ].join('\n');

    const aiRes = await runAiTask(firmaId, 'xulosa', prompt, { locale: 'uz', skipCache: false });
    if (!aiRes.ok || !aiRes.text) continue;
    const summary = aiRes.text.trim();
    if (/^NO_CHANGE\b/i.test(summary)) {
      db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(
        firmaId,
        alreadyKey,
        `none:${nowIso()}`
      );
      continue;
    }

    let sent = false;
    const alertMsg = `📧✈️ AI Pochta ogohlantirishi!\nMavzu: ${mail.mavzu}\n\n${summary.slice(0, 1800)}`;
    if (botToken && recipients.length > 0) {
      for (const rec of recipients) {
        try {
          await tgSendPlain(botToken, rec.tg_chat, alertMsg);
          sent = true;
        } catch {
          // ignore individual send failure
        }
      }
    }

    db.prepare('INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)').run(
      firmaId,
      alreadyKey,
      `alert:${nowIso()}`
    );
    alerts.push({ mailId: mail.id, subject: mail.mavzu, summary, sent });
  }

  return { checked: candidateMails.length, alerts };
}
