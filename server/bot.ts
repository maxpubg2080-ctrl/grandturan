import crypto from 'node:crypto';
import { addDaysIso, db, last9Digits, logAudit, nowIso, randomToken, todayIso } from './db';
import { formatDealCard, parseAccountingNote, parseExpenseCommand, ParsedDealNote } from '../src/shared/parser';
import { fmtMoney, Locale } from '../src/shared/i18n-core';
import { computeKpiMetrics, rankKpis } from '../src/shared/kpi';
import { runAiTask } from './ai';

export interface BotActionResponse {
  reply: string;
  dealId?: number;
  card?: {
    dealId: number;
    confirmed: boolean;
    deleted: boolean;
    canUndo: boolean;
    createdAt: string;
  };
  routedToInbox?: boolean;
  usedAi?: boolean;
}

function getPendingEdit(firmaId: number, userId: number): number | null {
  const row = db
    .prepare(`SELECT qiymat FROM sozlamalar WHERE firma_id = ? AND kalit = ?`)
    .get(firmaId, `pending_edit_${userId}`) as { qiymat: string } | undefined;
  const id = row ? parseInt(row.qiymat, 10) : 0;
  return Number.isFinite(id) && id > 0 ? id : null;
}

function setPendingEdit(firmaId: number, userId: number, dealId: number | null) {
  const key = `pending_edit_${userId}`;
  if (!dealId) {
    db.prepare(`DELETE FROM sozlamalar WHERE firma_id = ? AND kalit = ?`).run(firmaId, key);
  } else {
    db.prepare(`INSERT OR REPLACE INTO sozlamalar (firma_id, kalit, qiymat) VALUES (?, ?, ?)`).run(firmaId, key, String(dealId));
  }
}

export function verifyTelegramInitData(initData: string, botToken: string): { valid: boolean; tgUserId?: string } {
  if (!initData || !botToken) return { valid: false };
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return { valid: false };
    params.delete('hash');
    const dataCheck = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computed = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
    if (computed !== hash) return { valid: false };

    const userRaw = params.get('user');
    if (!userRaw) return { valid: false };
    const userObj = JSON.parse(userRaw) as { id?: number | string };
    return { valid: true, tgUserId: String(userObj.id || '') };
  } catch {
    return { valid: false };
  }
}

function upsertClientFromNote(firmaId: number, userId: number, parsed: ParsedDealNote): number {
  const last9 = last9Digits(parsed.mijoz_tel);
  if (last9) {
    const existing = db
      .prepare(`SELECT id, telefon, telegram FROM mijozlar WHERE firma_id = ?`)
      .all(firmaId) as Array<{ id: number; telefon: string; telegram: string }>;
    const found = existing.find((c) => last9Digits(c.telefon) === last9);
    if (found) {
      if (parsed.mijoz_tg && !found.telegram) {
        db.prepare(`UPDATE mijozlar SET telegram = ? WHERE id = ? AND firma_id = ?`).run(parsed.mijoz_tg, found.id, firmaId);
      }
      return found.id;
    }
  }
  if (parsed.mijoz_tg) {
    const found = db
      .prepare(`SELECT id, telefon FROM mijozlar WHERE firma_id = ? AND lower(telegram) = lower(?)`)
      .get(firmaId, parsed.mijoz_tg) as { id: number; telefon: string } | undefined;
    if (found) {
      if (parsed.mijoz_tel && !found.telefon) {
        db.prepare(`UPDATE mijozlar SET telefon = ? WHERE id = ? AND firma_id = ?`).run(parsed.mijoz_tel, found.id, firmaId);
      }
      return found.id;
    }
  }

  const name = parsed.mijoz_tg ? parsed.mijoz_tg.replace(/^@/, '') : parsed.mijoz_tel || 'Telegram Client';
  const r = db
    .prepare(
      `INSERT INTO mijozlar (firma_id, masul_id, ism, telefon, telegram, manba, izoh, yaratilgan)
       VALUES (?, ?, ?, ?, ?, 'Telegram', '', ?)`
    )
    .run(firmaId, userId, name, parsed.mijoz_tel, parsed.mijoz_tg, nowIso());
  return Number(r.lastInsertRowid);
}

export function saveOrUpdateDealFromNote(params: {
  firmaId: number;
  userId: number;
  locale: Locale;
  parsed: ParsedDealNote;
  voiceTranscript?: string;
  ip?: string;
}): BotActionResponse {
  const { firmaId, userId, locale, parsed, voiceTranscript, ip } = params;
  const now = nowIso();
  const today = todayIso();
  const editDealId = getPendingEdit(firmaId, userId);

  if (editDealId) {
    const existing = db
      .prepare(`SELECT * FROM savdolar WHERE id = ? AND firma_id = ?`)
      .get(editDealId, firmaId) as Record<string, unknown> | undefined;
    setPendingEdit(firmaId, userId, null);

    if (existing) {
      const clientId = upsertClientFromNote(firmaId, userId, parsed);
      const clientName = parsed.mijoz_tg ? parsed.mijoz_tg.replace(/^@/, '') : '';
      db.prepare(
        `UPDATE savdolar
         SET mijoz_id = ?, tur = ?, yonalish = ?, nom = ?, odam = ?, mijoz_tg = ?, mijoz_ism = ?, mijoz_tel = ?, summa = ?, xarajat = ?, valyuta = ?, muddat = ?, oxirgi_harakat = ?
         WHERE id = ? AND firma_id = ?`
      ).run(
        clientId,
        parsed.tur,
        parsed.yonalish,
        parsed.yonalish,
        parsed.odam,
        parsed.mijoz_tg,
        clientName,
        parsed.mijoz_tel || '',
        parsed.brutto,
        parsed.netto,
        parsed.valyuta,
        parsed.sana,
        now,
        editDealId,
        firmaId
      );

      // Recalculate matching cash row & payment
      db.prepare(`UPDATE kassa SET summa = ?, izoh = ? WHERE savdo_id = ? AND firma_id = ? AND tur = 'kirim'`).run(
        parsed.brutto,
        `Savdo #${editDealId} — ${parsed.yonalish}`,
        editDealId,
        firmaId
      );
      db.prepare(`UPDATE tolovlar SET summa = ? WHERE savdo_id = ? AND firma_id = ? AND migratsiya = 0`).run(
        parsed.brutto,
        editDealId,
        firmaId
      );

      logAudit({
        firma_id: firmaId,
        kim_id: userId,
        amal: 'edit',
        jadval: 'savdolar',
        jadval_id: editDealId,
        eski: { summa: existing.summa, xarajat: existing.xarajat, odam: existing.odam, yonalish: existing.yonalish },
        yangi: { summa: parsed.brutto, xarajat: parsed.netto, odam: parsed.odam, yonalish: parsed.yonalish },
        ip,
      });

      const todayCount = (
        db.prepare(`SELECT COUNT(*) as c FROM savdolar WHERE firma_id = ? AND yaratilgan LIKE ?`).get(firmaId, `${today}%`) as { c: number }
      ).c;

      const reply = formatDealCard(locale, {
        id: editDealId,
        sana: parsed.sana,
        tur: parsed.tur,
        yonalish: parsed.yonalish,
        odam: parsed.odam,
        netto: parsed.netto,
        brutto: parsed.brutto,
        foyda: parsed.foyda,
        valyuta: parsed.valyuta,
        mijoz_tg: parsed.mijoz_tg,
        mijoz_tel: parsed.mijoz_tel,
        today_count: todayCount,
        voice_transcript: voiceTranscript,
      });
      return {
        reply,
        dealId: editDealId,
        card: { dealId: editDealId, confirmed: false, deleted: false, canUndo: true, createdAt: String(existing.yaratilgan) },
      };
    }
  }

  const firm = db.prepare(`SELECT portal_kun FROM firmalar WHERE id = ?`).get(firmaId) as { portal_kun: number } | undefined;
  const portalDays = firm?.portal_kun ?? 30;
  const clientId = upsertClientFromNote(firmaId, userId, parsed);
  const portalToken = `gt_${randomToken(24)}`;

  const clientName = parsed.mijoz_tg ? parsed.mijoz_tg.replace(/^@/, '') : '';
  const res = db
    .prepare(
      `INSERT INTO savdolar (firma_id, mijoz_id, masul_id, nom, tur, yonalish, odam, mijoz_tg, mijoz_ism, mijoz_tel, summa, xarajat, valyuta, bosqich, muddat, oxirgi_harakat, tasdiq, kanal, portal_token, portal_tugashi, yaratilgan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'yopildi', ?, ?, 0, 'bot', ?, ?, ?)`
    )
    .run(
      firmaId,
      clientId,
      userId,
      parsed.yonalish,
      parsed.tur,
      parsed.yonalish,
      parsed.odam,
      parsed.mijoz_tg,
      clientName,
      parsed.mijoz_tel || '',
      parsed.brutto,
      parsed.netto,
      parsed.valyuta,
      parsed.sana,
      now,
      portalToken,
      addDaysIso(portalDays),
      now
    );

  const dealId = Number(res.lastInsertRowid);
  const payRes = db
    .prepare(
      `INSERT INTO tolovlar (firma_id, savdo_id, summa, sana, tur, izoh, kim_id, migratsiya, yaratilgan)
       VALUES (?, ?, ?, ?, 'naqd', 'Bot auto-payment', ?, 0, ?)`
    )
    .run(firmaId, dealId, parsed.brutto, today, userId, now);
  const payId = Number(payRes.lastInsertRowid);

  db.prepare(
    `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
     VALUES (?, 'kirim', ?, ?, ?, ?, ?, ?, ?)`
  ).run(firmaId, parsed.brutto, `Savdo #${dealId} — ${parsed.yonalish}`, dealId, payId, userId, today, now);

  logAudit({
    firma_id: firmaId,
    kim_id: userId,
    amal: 'create',
    jadval: 'savdolar',
    jadval_id: dealId,
    yangi: { yonalish: parsed.yonalish, summa: parsed.brutto, xarajat: parsed.netto, odam: parsed.odam, kanal: 'bot' },
    ip,
  });

  const todayCount = (
    db.prepare(`SELECT COUNT(*) as c FROM savdolar WHERE firma_id = ? AND yaratilgan LIKE ?`).get(firmaId, `${today}%`) as { c: number }
  ).c;

  const reply = formatDealCard(locale, {
    id: dealId,
    sana: parsed.sana,
    tur: parsed.tur,
    yonalish: parsed.yonalish,
    odam: parsed.odam,
    netto: parsed.netto,
    brutto: parsed.brutto,
    foyda: parsed.foyda,
    valyuta: parsed.valyuta,
    mijoz_tg: parsed.mijoz_tg,
    mijoz_tel: parsed.mijoz_tel,
    today_count: todayCount,
    voice_transcript: voiceTranscript,
  });

  const phoneTip =
    !parsed.mijoz_tel
      ? locale === 'ru'
        ? '\n💡 Совет: добавьте телефон клиента (например +998901234567) для быстрой связи.'
        : locale === 'en'
        ? '\n💡 Tip: include client phone (e.g. +998901234567) for quick follow-up.'
        : "\n💡 Maslahat: keyingi safar mijoz telefonini ham qo'shing (+998901234567)."
      : '';

  return {
    reply: reply + phoneTip,
    dealId,
    card: { dealId, confirmed: false, deleted: false, canUndo: true, createdAt: now },
  };
}

export function handleBotCallback(params: {
  firmaId: number;
  userId: number;
  userRole: string;
  locale: Locale;
  dealId: number;
  action: 'ok' | 'edit' | 'del';
  ip?: string;
}): BotActionResponse {
  const { firmaId, userId, userRole, locale, dealId, action, ip } = params;
  const deal = db.prepare(`SELECT * FROM savdolar WHERE id = ? AND firma_id = ?`).get(dealId, firmaId) as
    | Record<string, unknown>
    | undefined;

  if (!deal) {
    return { reply: locale === 'ru' ? 'Сделка не найдена.' : locale === 'en' ? 'Deal not found.' : 'Savdo topilmadi.' };
  }

  if (action === 'ok') {
    db.prepare(`UPDATE savdolar SET tasdiq = 1 WHERE id = ? AND firma_id = ?`).run(dealId, firmaId);
    logAudit({ firma_id: firmaId, kim_id: userId, amal: 'update', jadval: 'savdolar', jadval_id: dealId, eski: { tasdiq: 0 }, yangi: { tasdiq: 1 }, ip });
    return {
      reply: locale === 'ru' ? `✅ #${dealId} подтверждено.` : locale === 'en' ? `✅ #${dealId} confirmed.` : `✅ #${dealId} tasdiqlandi.`,
      dealId,
      card: { dealId, confirmed: true, deleted: false, canUndo: true, createdAt: String(deal.yaratilgan) },
    };
  }

  if (action === 'edit') {
    setPendingEdit(firmaId, userId, dealId);
    return {
      reply:
        locale === 'ru'
          ? `✏️ Отправьте исправленные 6 строк для #${dealId} (или /bekor)`
          : locale === 'en'
          ? `✏️ Send the corrected 6-line note for #${dealId} (or /bekor)`
          : `✏️ #${dealId} uchun tuzatilgan 6 qatorni yuboring (yoki /bekor)`,
      dealId,
    };
  }

  // Delete (10-minute window unless boss)
  const createdMs = new Date(String(deal.yaratilgan).replace(' ', 'T') + 'Z').getTime();
  const ageMin = (Date.now() - createdMs) / 60000;
  if (userRole !== 'boshliq' && ageMin > 10) {
    return {
      reply:
        locale === 'ru'
          ? 'Удаление возможно только в течение 10 минут. Обратитесь к директору.'
          : locale === 'en'
          ? 'Delete is only allowed within 10 minutes. Ask your manager.'
          : "Faqat 10 daqiqa ichida o'chirish mumkin. Boshliqqa ayting.",
      dealId,
      card: { dealId, confirmed: Boolean(deal.tasdiq), deleted: false, canUndo: false, createdAt: String(deal.yaratilgan) },
    };
  }

  db.prepare(`DELETE FROM tolovlar WHERE savdo_id = ? AND firma_id = ?`).run(dealId, firmaId);
  db.prepare(`DELETE FROM kassa WHERE savdo_id = ? AND firma_id = ?`).run(dealId, firmaId);
  db.prepare(`DELETE FROM eslatmalar WHERE savdo_id = ? AND firma_id = ? AND holat = 'kutilmoqda'`).run(dealId, firmaId);
  db.prepare(`DELETE FROM savdolar WHERE id = ? AND firma_id = ?`).run(dealId, firmaId);
  logAudit({ firma_id: firmaId, kim_id: userId, amal: 'undo', jadval: 'savdolar', jadval_id: dealId, eski: deal, ip });

  return {
    reply: locale === 'ru' ? `🗑 #${dealId} удалено.` : locale === 'en' ? `🗑 #${dealId} deleted.` : `🗑 #${dealId} o'chirildi.`,
    dealId,
    card: { dealId, confirmed: false, deleted: true, canUndo: false, createdAt: String(deal.yaratilgan) },
  };
}

export function buildUserKpiSummary(firmaId: number, userId: number, locale: Locale): string {
  const monthPrefix = todayIso().slice(0, 7);
  const employees = db
    .prepare(`SELECT id, ism, oylik_maqsad, bonus_foiz FROM users WHERE firma_id = ? AND faol = 1 AND rol IN ('xodim','boshliq')`)
    .all(firmaId) as Array<{ id: number; ism: string; oylik_maqsad: number; bonus_foiz: number }>;

  const inputs = employees.map((emp) => {
    const deals = db
      .prepare(`SELECT bosqich, summa, xarajat FROM savdolar WHERE firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?`)
      .all(firmaId, emp.id, `${monthPrefix}%`) as Array<{ bosqich: string; summa: number; xarajat: number }>;
    const closed = deals.filter((d) => d.bosqich === 'yopildi');
    const profit = closed.reduce((acc, d) => acc + (d.summa - d.xarajat), 0);
    const aiRows = db
      .prepare(
        `SELECT x.ball FROM xabarlar x JOIN suhbatlar s ON s.id = x.suhbat_id
         WHERE s.firma_id = ? AND s.masul_id = ? AND x.ball IS NOT NULL AND x.vaqt LIKE ?`
      )
      .all(firmaId, emp.id, `${monthPrefix}%`) as Array<{ ball: number }>;
    const chatRows = db
      .prepare(
        `SELECT kelgan_vaqt, birinchi_javob_vaqt FROM suhbatlar
         WHERE firma_id = ? AND masul_id = ? AND kelgan_vaqt != '' AND birinchi_javob_vaqt != ''`
      )
      .all(firmaId, emp.id) as Array<{ kelgan_vaqt: string; birinchi_javob_vaqt: string }>;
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
      aiScores: aiRows.map((r) => r.ball),
      firstReplyMinutes: replyMins,
    };
  });

  const ranked = rankKpis(inputs);
  const mine = ranked.find((r) => r.userId === userId) || computeKpiMetrics(inputs[0] || { userId, name: '-', target: 1500, bonusPct: 10, profit: 0, closedDeals: 0, totalDeals: 0, aiScores: [], firstReplyMinutes: [] });
  const rankNum = 'rank' in mine ? mine.rank : 1;

  if (locale === 'ru') {
    return `🏆 Ваш рейтинг: ${rankNum} / ${ranked.length}\nПрибыль: ${fmtMoney(mine.profit, 'USD')} (${mine.targetProgressPct}% плана)\nИИ-оценка: ${mine.aiBall} · Скорость: ${mine.replyMedianMin} мин\nИтоговый балл: ${mine.finalScore}`;
  }
  if (locale === 'en') {
    return `🏆 Your rank: ${rankNum} / ${ranked.length}\nProfit: ${fmtMoney(mine.profit, 'USD')} (${mine.targetProgressPct}% of target)\nAI score: ${mine.aiBall} · Reply: ${mine.replyMedianMin} min\nFinal score: ${mine.finalScore}`;
  }
  return `🏆 O'rningiz: ${rankNum} / ${ranked.length}\nFoyda: ${fmtMoney(mine.profit, 'USD')} (${mine.targetProgressPct}% reja)\nAI baho: ${mine.aiBall} · Tezlik: ${mine.replyMedianMin} daq\nYakuniy ball: ${mine.finalScore}`;
}

export function isClosingOrEmptyMessage(text?: string | null): boolean {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return true;
  // Pure punctuation, symbols, emojis, or single-letter noise
  if (!/[\p{L}\p{N}]/u.test(s)) return true;
  const low = s.toLowerCase().replace(/[.!?,;:()"'«»`~]+/g, '').trim();
  if (!low || low.length <= 2) {
    return /^(ha|xa|ok|no|da|ok|yo|yoq|yes|ok)$/i.test(low) || low.length <= 1;
  }
  const closingRe =
    /^(raxmat|rahmat|raxmat\s+akam|rahmat\s+akam|katta\s+rahmat|katta\s+raxmat|tashakkur|spasibo|спасибо|большое\s+спасибо|благодарю|thanks|thank\s+you|hop|xop|xo'p|mayli|yaxshi|tushundim|хорошо|ладно|понял|поняла|принято|okay|ok|ha|xa|да|ок|ага|угу|super|zur|zo'r|zor|inoyat|greys\s*uka)$/i;
  if (closingRe.test(low)) return true;
  // Short greeting-only or promo broadcast signatures
  if (/^(hurmatli\s+hamkasblar|уважаемые\s+коллеги)/i.test(low)) return true;
  return false;
}

export function getUnansweredChatsSummary(
  firmaId: number,
  userId: number,
  locale: Locale,
  limit: number = 10
): { count: number; lines: string[]; text: string } {
  const rows = db
    .prepare(
      `SELECT id, ism, oxirgi_matn, oqilmagan
       FROM suhbatlar
       WHERE firma_id = ? AND masul_id = ? AND oqilmagan > 0
         AND COALESCE(tashqi_id, '') NOT IN ('777000', '42777')
       ORDER BY oxirgi_vaqt DESC
       LIMIT 60`
    )
    .all(firmaId, userId) as Array<{ id: number; ism: string; oxirgi_matn: string; oqilmagan: number }>;

  const realUnanswered = rows.filter((r) => {
    if (isClosingOrEmptyMessage(r.oxirgi_matn)) return false;
    const lastMsg = db
      .prepare(`SELECT kim, matn FROM xabarlar WHERE suhbat_id = ? ORDER BY id DESC LIMIT 1`)
      .get(r.id) as { kim: string; matn: string } | undefined;
    if (lastMsg) {
      if (lastMsg.kim !== 'mijoz') return false;
      if (isClosingOrEmptyMessage(lastMsg.matn)) return false;
    }
    return true;
  });

  const count = realUnanswered.length;

  if (count === 0) {
    const empty =
      locale === 'ru'
        ? '✅ Неотвеченных чатов нет — всем ответили!'
        : locale === 'en'
        ? '✅ No unanswered chats — all caught up!'
        : "✅ Javob berilmagan chatlar yo'q — hammaga javob berilgan!";
    return { count: 0, lines: [], text: empty };
  }

  const lines = realUnanswered.slice(0, limit).map((r, idx) => {
    const name = (r.ism || 'Mijoz').slice(0, 40);
    const preview = (r.oxirgi_matn || '').replace(/\s+/g, ' ').slice(0, 60);
    return `${idx + 1}. ${name} (${r.oqilmagan}): ${preview}`;
  });
  const header =
    locale === 'ru'
      ? `📩 Неотвеченных чатов: ${count}`
      : locale === 'en'
      ? `📩 Unanswered chats: ${count}`
      : `📩 Javob berilmagan chatlar: ${count} ta`;

  return { count, lines, text: `${header}\n${lines.join('\n')}` };
}

export async function handleBotTextMessage(params: {
  firmaId: number;
  userId: number;
  userName: string;
  userRole: string;
  locale: Locale;
  text: string;
  voiceTranscript?: string;
  ip?: string;
}): Promise<BotActionResponse> {
  const { firmaId, userId, userName, userRole, locale, text, voiceTranscript, ip } = params;
  const trimmed = (text || '').trim();
  const today = todayIso();

  if (trimmed === '/bekor') {
    setPendingEdit(firmaId, userId, null);
    return { reply: locale === 'ru' ? 'Редактирование отменено.' : locale === 'en' ? 'Edit cancelled.' : 'Tahrirlash bekor qilindi.' };
  }

  if (trimmed.startsWith('/start')) {
    return {
      reply:
        locale === 'ru'
          ? `GrandTuran CRM бот готов, ${userName}.\n\nПримеры ввода сделки:\n1) TAS-DXB 26.10 2 300 320 Ali 998901234567\n2) 13.10\n3ta medical india visa\n100$ dan sotildi\nfoyda:38,60$\n@username\n3) 1ta saudia visa\nbrutto 115$\nnetto 108$\n@username\n+998507000500\n\nРасход: #rasxod 414000 комментарий\nКоманды: /hisobot · /savdo · /varonka · /tahlil · /tasdiq · /reyting`
          : locale === 'en'
          ? `GrandTuran CRM bot ready, ${userName}.\n\nDeal examples:\n1) TAS-DXB 26.10 2 300 320 Ali 998901234567\n2) 13.10\n3ta medical india visa\n100$ dan sotildi\nfoyda:38,60$\n@username\n3) 1ta saudia visa\nbrutto 115$\nnetto 108$\n@username\n+998507000500\n\nExpense: #rasxod 414000 note\nCommands: /hisobot · /savdo · /varonka · /tahlil · /tasdiq · /reyting`
          : `GrandTuran CRM bot tayyor, ${userName}.\n\nSavdo yozish usullari:\n1) Qisqa: TAS-DXB 26.10 2 300 320 Ali 998901234567\n2) Foyda bilan:\n13.10\n3ta medical india visa\n100$ dan sotildi\nfoyda:38,60$\n@username\n3) Brutto/Netto:\n1ta saudia visa\nbrutto 115$\nnetto 108$\n@Biletchi_Amaki\n+998507000500\n\nRasxod: #rasxod 414000 izoh\nBuyruqlar: /hisobot · /savdo · /varonka · /tahlil · /tasdiq · /reyting`,
    };
  }

  if (trimmed.startsWith('/kim')) {
    return { reply: `${userName} · ${userRole} · firma #${firmaId}` };
  }

  if (trimmed.startsWith('/reyting')) {
    return { reply: buildUserKpiSummary(firmaId, userId, locale) };
  }

  if (trimmed.startsWith('/savdo')) {
    const isBoss = userRole === 'boshliq' || userRole === 'ega';
    const sql = isBoss
      ? `SELECT s.id, s.yonalish, s.summa, s.xarajat, s.valyuta, s.bosqich, s.muddat,
                COALESCE(NULLIF(m.ism,''), s.mijoz_ism, s.mijoz_tg, '') as mijoz_nom,
                COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel
         FROM savdolar s LEFT JOIN mijozlar m ON m.id = s.mijoz_id
         WHERE s.firma_id = ? ORDER BY s.id DESC LIMIT 5`
      : `SELECT s.id, s.yonalish, s.summa, s.xarajat, s.valyuta, s.bosqich, s.muddat,
                COALESCE(NULLIF(m.ism,''), s.mijoz_ism, s.mijoz_tg, '') as mijoz_nom,
                COALESCE(NULLIF(m.telefon,''), s.mijoz_tel, '') as mijoz_tel
         FROM savdolar s LEFT JOIN mijozlar m ON m.id = s.mijoz_id
         WHERE s.firma_id = ? AND s.masul_id = ? ORDER BY s.id DESC LIMIT 5`;
    const rows = (isBoss ? db.prepare(sql).all(firmaId) : db.prepare(sql).all(firmaId, userId)) as Array<{
      id: number;
      yonalish: string;
      summa: number;
      xarajat: number;
      valyuta: string;
      bosqich: string;
      muddat: string;
      mijoz_nom: string;
      mijoz_tel: string;
    }>;
    if (rows.length === 0) {
      return { reply: "Hozircha savdolar yo'q." };
    }
    const lines = rows.map((r) => {
      const foyda = Number(r.summa || 0) - Number(r.xarajat || 0);
      const client = [r.mijoz_nom, r.mijoz_tel].filter(Boolean).join(' · ') || '—';
      return `#${r.id} · ${r.yonalish || 'Savdo'} (${r.bosqich})\n   ${fmtMoney(r.summa, r.valyuta || 'USD')} (foyda ${fmtMoney(foyda, r.valyuta || 'USD')}) · ${client}`;
    });
    return { reply: `🧾 Oxirgi ${rows.length} ta savdo:\n\n${lines.join('\n\n')}` };
  }

  if (trimmed.startsWith('/varonka')) {
    const isBoss = userRole === 'boshliq' || userRole === 'ega';
    const sql = isBoss
      ? `SELECT bosqich, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM savdolar WHERE firma_id = ? GROUP BY bosqich`
      : `SELECT bosqich, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM savdolar WHERE firma_id = ? AND masul_id = ? GROUP BY bosqich`;
    const rows = (isBoss ? db.prepare(sql).all(firmaId) : db.prepare(sql).all(firmaId, userId)) as Array<{
      bosqich: string;
      cnt: number;
      total: number;
    }>;
    const map = new Map(rows.map((r) => [r.bosqich, r]));
    const stages: Array<[string, string]> = [
      ['yangi', '🆕 Yangi'],
      ['jarayonda', '⏳ Jarayonda'],
      ['taklif', '📨 Taklif'],
      ['yopildi', '✅ Yopildi'],
      ['sotilmadi', '❌ Sotilmadi'],
    ];
    const lines = stages.map(([k, label]) => {
      const r = map.get(k);
      return `${label}: ${r?.cnt || 0} ta · ${fmtMoney(Number(r?.total || 0), 'USD')}`;
    });
    return { reply: `📊 Varonka holati:\n\n${lines.join('\n')}` };
  }

  if (trimmed === '/rasxod' || trimmed === '#rasxod') {
    return {
      reply:
        locale === 'ru'
          ? 'Пример расхода:\n#rasxod 414000 такси / офис\nили #rasxod 50$ реклама'
          : locale === 'en'
          ? 'Expense example:\n#rasxod 414000 office\nor #rasxod 50$ ads'
          : "Rasxod kiritish:\n#rasxod 414000 izoh\nyoki #rasxod 50$ reklama",
    };
  }

  // Deterministic expense command: #rasxod 414000 izoh (saved to BOTH rasxodlar and kassa!)
  const exp = parseExpenseCommand(trimmed);
  if (exp) {
    const now = nowIso();
    const expValyuta = exp.valyuta === 'USD' ? 'USD' : 'UZS';
    const expRow = db
      .prepare(
        `INSERT INTO rasxodlar (firma_id, masul_id, summa, valyuta, izoh, sana, yaratilgan)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(firmaId, userId, exp.summa, expValyuta, exp.izoh, today, now);
    const expenseId = Number(expRow.lastInsertRowid);
    const r = db
      .prepare(
        `INSERT INTO kassa (firma_id, tur, summa, izoh, savdo_id, tolov_id, kim_id, sana, yaratilgan)
         VALUES (?, 'chiqim', ?, ?, NULL, NULL, ?, ?, ?)`
      )
      .run(firmaId, exp.summa, `${exp.izoh} (${expValyuta})`, userId, today, now);
    const cashId = Number(r.lastInsertRowid);
    logAudit({
      firma_id: firmaId,
      kim_id: userId,
      amal: 'create',
      jadval: 'rasxodlar',
      jadval_id: expenseId,
      yangi: { tur: 'chiqim', summa: exp.summa, valyuta: expValyuta, izoh: exp.izoh, kassa_id: cashId, kanal: 'bot' },
      ip,
    });
    const amtText = fmtMoney(exp.summa, expValyuta);
    return {
      reply:
        locale === 'ru'
          ? `💸 Расход #${expenseId} сохранён (${today})\nСумма: ${amtText}\nКомментарий: ${exp.izoh}`
          : locale === 'en'
          ? `💸 Expense #${expenseId} saved (${today})\nAmount: ${amtText}\nNote: ${exp.izoh}`
          : `💸 Rasxod #${expenseId} saqlandi (${today})\nSumma: ${amtText}\nIzoh: ${exp.izoh}`,
    };
  }

  if (trimmed.startsWith('/total') || trimmed.startsWith('/hisobot')) {
    const isBoss = userRole === 'boshliq' || userRole === 'ega';
    const dealScopeSql = isBoss
      ? `firma_id = ? AND yaratilgan LIKE ?`
      : `firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?`;
    const dealScopeParams = isBoss ? [firmaId, `${today}%`] : [firmaId, userId, `${today}%`];
    const row = db
      .prepare(`SELECT COUNT(*) as cnt, COALESCE(SUM(summa - xarajat), 0) as profit, COALESCE(SUM(summa), 0) as brutto FROM savdolar WHERE ${dealScopeSql}`)
      .get(...dealScopeParams) as { cnt: number; profit: number; brutto: number };
    const expScopeSql = isBoss
      ? `firma_id = ? AND sana = ?`
      : `firma_id = ? AND masul_id = ? AND sana = ?`;
    const expScopeParams = isBoss ? [firmaId, today] : [firmaId, userId, today];
    const expRows = db
      .prepare(`SELECT valyuta, COUNT(*) as cnt, COALESCE(SUM(summa), 0) as total FROM rasxodlar WHERE ${expScopeSql} GROUP BY valyuta`)
      .all(...expScopeParams) as Array<{ valyuta: string; cnt: number; total: number }>;
    const expCount = expRows.reduce((s, r) => s + Number(r.cnt || 0), 0);
    const expParts = expRows.map((r) => fmtMoney(Number(r.total || 0), r.valyuta === 'USD' ? 'USD' : 'UZS'));
    const expLine = expCount > 0 ? `\n💸 Rasxod: ${expCount} ta (${expParts.join(' + ')})` : '';

    const stageRows = (isBoss
      ? db.prepare(`SELECT bosqich, COUNT(*) as cnt FROM savdolar WHERE firma_id = ? GROUP BY bosqich`).all(firmaId)
      : db.prepare(`SELECT bosqich, COUNT(*) as cnt FROM savdolar WHERE firma_id = ? AND masul_id = ? GROUP BY bosqich`).all(firmaId, userId)) as Array<{
      bosqich: string;
      cnt: number;
    }>;
    const sm = new Map(stageRows.map((r) => [r.bosqich, r.cnt]));
    const funnelLine = `\n🧭 Varonka: yangi ${sm.get('yangi') || 0} · jarayonda ${sm.get('jarayonda') || 0} · taklif ${sm.get('taklif') || 0} · yopildi ${sm.get('yopildi') || 0}`;

    return {
      reply:
        locale === 'ru'
          ? `📊 ${today}: ${row.cnt} сделок · Брутто ${fmtMoney(row.brutto, 'USD')} · Прибыль ${fmtMoney(row.profit, 'USD')}${expLine}${funnelLine}`
          : locale === 'en'
          ? `📊 ${today}: ${row.cnt} deals · Gross ${fmtMoney(row.brutto, 'USD')} · Profit ${fmtMoney(row.profit, 'USD')}${expLine}${funnelLine}`
          : `📊 ${today}: ${row.cnt} ta savdo · Brutto ${fmtMoney(row.brutto, 'USD')} · Foyda ${fmtMoney(row.profit, 'USD')}${expLine}${funnelLine}`,
    };
  }

  if (trimmed.startsWith('/tasdiq')) {
    const scope = userRole === 'boshliq' || userRole === 'ega'
      ? { sql: `firma_id = ? AND yaratilgan LIKE ?`, params: [firmaId, `${today}%`] }
      : { sql: `firma_id = ? AND masul_id = ? AND yaratilgan LIKE ?`, params: [firmaId, userId, `${today}%`] };
    const row = db
      .prepare(`SELECT COUNT(*) as cnt, COALESCE(SUM(summa - xarajat), 0) as profit FROM savdolar WHERE ${scope.sql}`)
      .get(...scope.params) as { cnt: number; profit: number };
    db.prepare(`UPDATE savdolar SET tasdiq = 1 WHERE ${scope.sql}`).run(...scope.params);
    return {
      reply:
        locale === 'ru'
          ? `✅ ${today} · total подтверждён: ${row.cnt} сделок · прибыль ${fmtMoney(row.profit, 'USD')}.\nЕсли позже добавите ещё сделки — потребуется повторное подтверждение.`
          : locale === 'en'
          ? `✅ ${today} · total confirmed: ${row.cnt} deals · profit ${fmtMoney(row.profit, 'USD')}.\nIf you add more deals later, re-confirmation will be requested.`
          : `✅ ${today} · total tasdiqlandi: ${row.cnt} ta savdo · foyda ${fmtMoney(row.profit, 'USD')}.\nAgar keyin yana savdo kiritsangiz — qayta tasdiqlash so'raladi.`,
    };
  }

  if (trimmed.startsWith('/ochir ')) {
    const id = parseInt(trimmed.replace('/ochir', '').trim(), 10);
    if (Number.isFinite(id) && id > 0) {
      return handleBotCallback({ firmaId, userId, userRole, locale, dealId: id, action: 'del', ip });
    }
  }

  // Deterministic multi-format parser (ZERO AI for normal text!)
  const parsed = parseAccountingNote(trimmed);
  if (parsed) {
    return saveOrUpdateDealFromNote({ firmaId, userId, locale, parsed, voiceTranscript, ip });
  }

  // Fallback AI parsing ONLY for voice transcripts when deterministic parser returned null
  if (voiceTranscript) {
    const aiRes = await runAiTask(
      firmaId,
      'hisob',
      `Extract JSON {"yonalish","sana","odam","netto","brutto","mijoz","tur"} from: ${trimmed}`
    );
    if (aiRes.ok && aiRes.text) {
      try {
        const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const obj = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
          const netto = Number(obj.netto || 0);
          const brutto = Number(obj.brutto || 0);
          if (netto > 0 || brutto > 0) {
            const p: ParsedDealNote = {
              yonalish: String(obj.yonalish || 'Tour'),
              tur: (['avia', 'tur', 'viza', 'transfer', 'mehmonxona'].includes(String(obj.tur)) ? String(obj.tur) : 'avia') as ParsedDealNote['tur'],
              sana: /^\d{4}-\d{2}-\d{2}$/.test(String(obj.sana)) ? String(obj.sana) : today,
              odam: Math.max(1, Number(obj.odam || 1)),
              netto: Math.min(netto, brutto),
              brutto: Math.max(netto, brutto),
              foyda: Math.abs(brutto - netto),
              valyuta: Math.max(netto, brutto) < 100000 ? 'USD' : 'UZS',
              mijoz_tg: String(obj.mijoz || ''),
              mijoz_tel: '',
            };
            const saved = saveOrUpdateDealFromNote({ firmaId, userId, locale, parsed: p, voiceTranscript, ip });
            return { ...saved, usedAi: true };
          }
        }
      } catch {
        // fall through to friendly message
      }
    }
    return {
      reply:
        locale === 'ru'
          ? `Сделка не распознана из голоса. Текст: «${voiceTranscript}». Напишите в 6 строк или отредактируйте.`
          : locale === 'en'
          ? `Could not detect a deal from voice. Transcript: «${voiceTranscript}». Use the 6-line format or edit.`
          : `Ovozdan savdo aniqlanmadi. Matn: «${voiceTranscript}». 6 qatorli shaklda yozing yoki tahrirlang.`,
    };
  }

  // Otherwise route to unified client inbox (no AI!)
  const now = nowIso();
  const senderUser = db
    .prepare(`SELECT telegram_raqam, telefon FROM users WHERE id = ?`)
    .get(userId) as { telegram_raqam?: string; telefon?: string } | undefined;
  const senderPhone = String(senderUser?.telegram_raqam || senderUser?.telefon || '').trim();
  const chatRes = db
    .prepare(
      `INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, tg_phone, yaratilgan)
       VALUES (?, ?, 'tg', ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run(firmaId, userId, `tg:bot:${userId}:${Date.now()}`, userName, trimmed.slice(0, 120), now, now, senderPhone, now);
  const chatId = Number(chatRes.lastInsertRowid);
  db.prepare(`INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) VALUES (?, ?, 'mijoz', ?, 1, ?, 'tg')`).run(
    firmaId,
    chatId,
    trimmed,
    now
  );

  return {
    reply:
      locale === 'ru'
        ? '6-строчная сделка не найдена — сообщение передано в чаты клиентов.'
        : locale === 'en'
        ? 'Not a 6-line deal — routed to the client inbox.'
        : "6 qatorli savdo topilmadi — xabar mijozlar suhbatiga yuborildi.",
    routedToInbox: true,
  };
}
