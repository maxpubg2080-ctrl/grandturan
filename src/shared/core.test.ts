import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAccountingNote, parseExpenseCommand, formatDealCard } from './parser';
import { computeKpiMetrics, rankKpis, median } from './kpi';
import {
  BACKGROUND_PRESETS,
  computePresetLayerOpacity,
  contrastTextFor,
  deriveAccentVars,
  isValidHex,
  MAX_COMBO_LAYERS,
  parseBackgroundLayers,
  resolveThemeMode,
  sanitizeBackgroundValue,
  serializeComboLayers,
} from './theme';
import { fmtDate, fmtMoney, resolveLocale, translateFromDicts } from './i18n-core';
import { scopeSql, personalChatScope, isChatOwnedByUser, normalizePhoneLast9, canAccessRoute } from './scope';
import { adjacentStage, summarizePipeline } from './pipeline';
import { computeDealsSummary, fmtRateNumber, fmtUsdFromUzs, fmtUzsFromUsd } from './fx';

test('parser handles standard 6-line Telegram accounting note', () => {
  const ref = new Date('2026-12-18T10:00:00Z');
  const note = `Tas ssh\n19.12\n9\n1800\n1890\n@Fayzulloh0505azhariy`;
  const res = parseAccountingNote(note, ref);
  assert.ok(res);
  assert.equal(res.yonalish, 'Tas ssh');
  assert.equal(res.tur, 'avia');
  assert.equal(res.sana, '2026-12-19');
  assert.equal(res.odam, 9);
  assert.equal(res.netto, 1800);
  assert.equal(res.brutto, 1890);
  assert.equal(res.foyda, 90);
  assert.equal(res.valyuta, 'USD');
  assert.equal(res.mijoz_tg, '@Fayzulloh0505azhariy');
});

test('parser handles Sharm tour, phone, explicit $, swapped values, and rejects short notes', () => {
  const ref = new Date('2026-12-18T10:00:00Z');
  const note = `Sharm tur paket\n05.01\n2\n$450\n$380\n+998 90 123 45 67`;
  const res = parseAccountingNote(note, ref);
  assert.ok(res);
  assert.equal(res.tur, 'tur');
  assert.equal(res.sana, '2027-01-05');
  assert.equal(res.odam, 2);
  assert.equal(res.netto, 380);
  assert.equal(res.brutto, 450);
  assert.equal(res.foyda, 70);
  assert.equal(res.valyuta, 'USD');
  assert.equal(res.mijoz_tel, '+998901234567');

  const somNote = `Dubai viza\n22.12\n1\n12 500 000\n13 200 000\n@ali_travel`;
  const somRes = parseAccountingNote(somNote, ref);
  assert.ok(somRes);
  assert.equal(somRes.tur, 'viza');
  assert.equal(somRes.valyuta, 'UZS');
  assert.equal(somRes.foyda, 700000);

  assert.equal(parseAccountingNote('Tas ssh\n19.12\n9', ref), null);
});

test('card formatter outputs exact localized templates', () => {
  const payload = {
    id: 416,
    sana: '2026-12-18',
    odam: 9,
    netto: 1800,
    brutto: 1890,
    foyda: 90,
    valyuta: 'USD',
    mijoz_tg: '@x',
    today_count: 5,
  };
  const uz = formatDealCard('uz', payload);
  assert.ok(uz.includes('✅ #416 saqlandi (2026-12-18)'));
  assert.ok(uz.includes('9 kishi · Netto $1 800 · Brutto $1 890'));
  assert.ok(uz.includes('Foyda: $90'));
  assert.ok(uz.includes("telefon yo'q"));
  assert.ok(uz.includes('Bugun jami: 5 ta savdo'));

  const ru = formatDealCard('ru', payload);
  assert.ok(ru.includes('✅ #416 сохранено'));
  assert.ok(ru.includes('9 чел.'));
  assert.ok(ru.includes('Прибыль: $90'));

  const en = formatDealCard('en', payload);
  assert.ok(en.includes('✅ #416 saved'));
  assert.ok(en.includes('9 pax'));
  assert.ok(en.includes('Profit: $90'));
});

test('KPI calculation and ranking follow exact §16 formula', () => {
  assert.equal(median([10, 40, 20]), 20);
  assert.equal(median([10, 20, 30, 40]), 25);

  const m = computeKpiMetrics({
    userId: 1,
    name: 'Shamsiddin',
    target: 2000,
    bonusPct: 10,
    profit: 2000,
    closedDeals: 8,
    totalDeals: 10,
    aiScores: [80, 90],
    firstReplyMinutes: [10, 20, 30], // median 20 -> replyScore 90
  });
  // 0.50*100 + 0.20*85 + 0.20*90 + 0.10*80 = 50 + 17 + 18 + 8 = 93
  assert.equal(m.finalScore, 93);
  assert.equal(m.suggestedBonus, 200);

  const ranked = rankKpis([
    { userId: 2, name: 'Low', target: 1000, bonusPct: 5, profit: 200, closedDeals: 1, totalDeals: 5, aiScores: [50], firstReplyMinutes: [80] },
    { userId: 1, name: 'High', target: 1000, bonusPct: 5, profit: 1000, closedDeals: 5, totalDeals: 5, aiScores: [90], firstReplyMinutes: [5] },
  ]);
  assert.equal(ranked[0].userId, 1);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 2);
});

test('theme helpers enforce contrast and hex validation', () => {
  assert.equal(isValidHex('#1F5EFF'), true);
  assert.equal(isValidHex('#fff'), false);
  assert.equal(contrastTextFor('#1F5EFF'), '#FFFFFF');
  assert.equal(contrastTextFor('#FACC15'), '#0F172A');
  const vars = deriveAccentVars('#1F5EFF', false);
  assert.equal(vars.accent, '#1F5EFF');
  assert.ok(vars.accentWeak.startsWith('rgba('));
  assert.equal(resolveThemeMode('auto', true), 'dark');
  assert.equal(resolveThemeMode('auto', false), 'light');
});

test('i18n fallback and money/date formatters', () => {
  const dicts = {
    uz: { hello: 'Salom {name}', only_uz: 'O‘zbekcha' },
    ru: { hello: 'Привет {name}' },
    en: { hello: 'Hello {name}' },
  };
  assert.equal(translateFromDicts(dicts, 'ru', 'hello', { name: 'Ali' }), 'Привет Ali');
  assert.equal(translateFromDicts(dicts, 'en', 'only_uz'), 'O‘zbekcha');
  assert.equal(translateFromDicts(dicts, 'uz', 'missing.key'), 'missing.key');
  assert.equal(fmtMoney(1800000, 'UZS'), "1 800 000 so'm");
  assert.equal(fmtMoney(1800, 'USD'), '$1 800');
  assert.equal(fmtDate('2026-12-18'), '18.12.2026');
  assert.equal(resolveLocale(['', 'ru-RU']), 'ru');
});

test('scopeSql enforces strict multi-tenant isolation', () => {
  assert.deepEqual(scopeSql('s', { id: 1, firma_id: null, rol: 'ega' }), { sql: '1=1', params: [] });
  assert.deepEqual(scopeSql('s', { id: 2, firma_id: 7, rol: 'boshliq' }), { sql: 's.firma_id = ?', params: [7] });
  assert.deepEqual(scopeSql('s', { id: 5, firma_id: 7, rol: 'xodim' }), { sql: 's.firma_id = ? AND s.masul_id = ?', params: [7, 5] });
  assert.equal(canAccessRoute('xodim', 'audit'), false);
  assert.equal(canAccessRoute('boshliq', 'audit'), false);
  assert.equal(canAccessRoute('ega', 'audit'), true);
  assert.equal(canAccessRoute('boshliq', 'firmalar'), false);
  assert.equal(canAccessRoute('ega', 'kassa'), true);
  assert.equal(canAccessRoute('xodim', 'kassa'), false);
  assert.equal(canAccessRoute('xodim', 'qarzlar'), false);
  assert.equal(canAccessRoute('xodim', 'import'), false);
  assert.equal(canAccessRoute('xodim', 'arxiv'), false);
  assert.equal(canAccessRoute('boshliq', 'arxiv'), true);
  assert.equal(canAccessRoute('ega', 'arxiv'), true);
  assert.equal(canAccessRoute('xodim', 'hisobot'), true);
  assert.equal(canAccessRoute('boshliq', 'kassa'), true);
  assert.equal(canAccessRoute('ega', 'firmalar'), true);
  assert.equal(canAccessRoute('ega', 'sozlama'), true);
  assert.equal(canAccessRoute('boshliq', 'sozlama'), true);
  assert.equal(canAccessRoute('xodim', 'sozlama'), true);
});

test('personalChatScope and isChatOwnedByUser isolate Telegram chats per user and phone for every role', () => {
  // Even ega and boshliq are strictly limited to their own masul_id
  assert.deepEqual(personalChatScope('c', { id: 1, firma_id: null, rol: 'ega' }), { sql: 'c.masul_id = ?', params: [1] });
  assert.deepEqual(personalChatScope('c', { id: 2, firma_id: 7, rol: 'boshliq' }), { sql: 'c.firma_id = ? AND c.masul_id = ?', params: [7, 2] });
  assert.deepEqual(personalChatScope('c', { id: 5, firma_id: 7, rol: 'xodim' }), { sql: 'c.firma_id = ? AND c.masul_id = ?', params: [7, 5] });

  assert.equal(normalizePhoneLast9('+998 90 123 45 67'), '901234567');
  assert.equal(normalizePhoneLast9('901234567'), '901234567');

  const owner = { id: 1, firma_id: null, rol: 'ega' as const, telegram_raqam: '+998901112233' };
  const boss = { id: 2, firma_id: 7, rol: 'boshliq' as const, telegram_raqam: '+998904445566' };
  const emp = { id: 5, firma_id: 7, rol: 'xodim' as const, telegram_raqam: '+998907778899' };

  const ownerChat = { firma_id: 7, masul_id: 1, kanal: 'tg', tg_phone: '+998 90 111 22 33' };
  const bossChat = { firma_id: 7, masul_id: 2, kanal: 'tg', tg_phone: '+998 90 444 55 66' };
  const empChat = { firma_id: 7, masul_id: 5, kanal: 'tg', tg_phone: '+998 90 777 88 99' };
  const wrongPhoneChat = { firma_id: 7, masul_id: 2, kanal: 'tg', tg_phone: '+998 90 111 22 33' };

  assert.equal(isChatOwnedByUser(ownerChat, owner), true);
  assert.equal(isChatOwnedByUser(ownerChat, boss), false);
  assert.equal(isChatOwnedByUser(ownerChat, emp), false);

  assert.equal(isChatOwnedByUser(bossChat, boss), true);
  assert.equal(isChatOwnedByUser(bossChat, owner), false);
  assert.equal(isChatOwnedByUser(empChat, boss), false);
  assert.equal(isChatOwnedByUser(empChat, owner), false);
  assert.equal(isChatOwnedByUser(empChat, emp), true);

  // Defense-in-depth: even if masul_id was mistakenly stamped as boss, foreign tg_phone blocks display
  assert.equal(isChatOwnedByUser(wrongPhoneChat, boss), false);
});

test('summarizePipeline keeps currencies separate and adjacentStage moves cleanly', () => {
  const res = summarizePipeline([
    { bosqich: 'yangi', summa: 500, valyuta: 'USD' },
    { bosqich: 'yangi', summa: 1200000, valyuta: 'UZS' },
    { bosqich: 'taklif', summa: 850, valyuta: 'USD' },
    { bosqich: 'yopildi', summa: 1400, valyuta: 'USD' },
  ]);
  assert.equal(res.totalCount, 4);
  assert.deepEqual(res.totalsByCurrency, { USD: 2750, UZS: 1200000 });
  assert.equal(res.stages.find((s) => s.stage === 'yangi')?.count, 2);
  assert.deepEqual(res.stages.find((s) => s.stage === 'yangi')?.totalsByCurrency, { USD: 500, UZS: 1200000 });
  assert.equal(res.stages.find((s) => s.stage === 'jarayonda')?.count, 0);

  assert.equal(adjacentStage('yangi', -1), null);
  assert.equal(adjacentStage('yangi', 1), 'jarayonda');
  assert.equal(adjacentStage('taklif', -1), 'jarayonda');
  assert.equal(adjacentStage('sotilmadi', 1), null);
});

test('bot and bot-qollanma routes are owner-only while support route is available to all roles', () => {
  assert.equal(canAccessRoute('ega', 'bot'), true);
  assert.equal(canAccessRoute('boshliq', 'bot'), false);
  assert.equal(canAccessRoute('xodim', 'bot'), false);

  assert.equal(canAccessRoute('ega', 'bot-qollanma'), true);
  assert.equal(canAccessRoute('boshliq', 'bot-qollanma'), false);
  assert.equal(canAccessRoute('xodim', 'bot-qollanma'), false);

  assert.equal(canAccessRoute('ega', 'support'), true);
  assert.equal(canAccessRoute('boshliq', 'support'), true);
  assert.equal(canAccessRoute('xodim', 'support'), true);
});

test('parser and formatter handle labeled Saudia visa format with brutto/netto, @username, and phone', () => {
  const ref = new Date('2026-12-29T10:00:00Z');
  const note = `1ta saudia visa\nbrutto 115$\nnetto 108$\n\n@Biletchi_Amaki\n+998507000500`;
  const res = parseAccountingNote(note, ref);
  assert.ok(res);
  assert.equal(res.tur, 'viza');
  assert.equal(res.yonalish, '1ta saudia visa');
  assert.equal(res.sana, '2026-12-29');
  assert.equal(res.odam, 1);
  assert.equal(res.netto, 108);
  assert.equal(res.brutto, 115);
  assert.equal(res.foyda, 7);
  assert.equal(res.valyuta, 'USD');
  assert.equal(res.mijoz_tg, '@Biletchi_Amaki');
  assert.equal(res.mijoz_tel, '+998507000500');

  const card = formatDealCard('uz', {
    id: 491,
    sana: res.sana,
    tur: res.tur,
    yonalish: `${res.yonalish} brutto`,
    odam: res.odam,
    netto: res.netto,
    brutto: res.brutto,
    foyda: res.foyda,
    valyuta: res.valyuta,
    mijoz_tg: res.mijoz_tg,
    mijoz_tel: res.mijoz_tel,
    today_count: 1,
  });
  assert.ok(card.includes('✅ #491 saqlandi (2026-12-29)'));
  assert.ok(card.includes('Viza · 1ta saudia visa brutto'));
  assert.ok(card.includes('1 kishi · Netto $108 · Brutto $115'));
  assert.ok(card.includes('Foyda: $7'));
  assert.ok(card.includes('Mijoz: @Biletchi_Amaki · +998507000500'));
});

test('fx helpers format USD/UZS conversions and summarize deals KPIs accurately', () => {
  assert.equal(fmtRateNumber(12850.4), '12 850');
  assert.equal(fmtUzsFromUsd(100, 12850), "1 285 000 so'm");
  assert.equal(fmtUsdFromUzs(1_285_000, 12850), '$100');

  const sum = computeDealsSummary([
    { odam: 1, xarajat: 108, summa: 115, valyuta: 'USD', qarz: 0 },
    { odam: 2, xarajat: 216, summa: 230, valyuta: 'USD', qarz: 30 },
  ]);
  assert.equal(sum.count, 2);
  assert.equal(sum.passengers, 3);
  assert.equal(sum.profitByCurrency.USD, 21);
  assert.equal(sum.bruttoByCurrency.USD, 345);
  assert.equal(sum.unpaidCount, 1);
  assert.equal(sum.debtByCurrency.USD, 30);
});

test('parser handles dan/ga sotildi, comma/dot foyda, unknown profile nick, one-line, and #rasxod', () => {
  const ref = new Date('2026-10-13T10:00:00Z');

  const d1 = parseAccountingNote(
    `13.10\n3ta medical india visa\n100$ dan sotildi\nfoyda:38,60$\n@Shamsiddin_GrandTuran`,
    ref
  );
  assert.ok(d1);
  assert.equal(d1.tur, 'viza');
  assert.equal(d1.sana, '2026-10-13');
  assert.equal(d1.odam, 3);
  assert.equal(d1.brutto, 300);
  assert.equal(d1.netto, 261.4);
  assert.equal(d1.foyda, 38.6);
  assert.equal(d1.valyuta, 'USD');
  assert.equal(d1.mijoz_tg, '@Shamsiddin_GrandTuran');

  const d2 = parseAccountingNote(
    `13.10\n1ta india 1 oylik visa\n39$ ga sotildi\nfoyda:11,7$\n@Shamsiddin_GrandTuran`,
    ref
  );
  assert.ok(d2);
  assert.equal(d2.odam, 1);
  assert.equal(d2.brutto, 39);
  assert.equal(d2.netto, 27.3);
  assert.equal(d2.foyda, 11.7);

  const d3 = parseAccountingNote(
    `13.10\n1ta saudia visa\n115$ ga sotildi\nfoyda 6.7$\nnomalum profil, niki:🐫`,
    ref
  );
  assert.ok(d3);
  assert.equal(d3.brutto, 115);
  assert.equal(d3.netto, 108.3);
  assert.equal(d3.foyda, 6.7);
  assert.equal(d3.mijoz_tg, '🐫');

  const oneLine = parseAccountingNote('TAS-DXB 26.10 2 300 320 Ali 998901234567', ref);
  assert.ok(oneLine);
  assert.equal(oneLine.yonalish, 'TAS-DXB');
  assert.equal(oneLine.sana, '2026-10-26');
  assert.equal(oneLine.odam, 2);
  assert.equal(oneLine.netto, 300);
  assert.equal(oneLine.brutto, 320);
  assert.equal(oneLine.foyda, 20);
  assert.equal(oneLine.mijoz_tg, 'Ali');
  assert.equal(oneLine.mijoz_tel, '+998901234567');

  const expUzs = parseExpenseCommand('#rasxod 414000 ofis taksi');
  assert.ok(expUzs);
  assert.equal(expUzs.summa, 414000);
  assert.equal(expUzs.valyuta, 'UZS');
  assert.equal(expUzs.izoh, 'ofis taksi');

  const expUsd = parseExpenseCommand('#rasxod 50$ reklama');
  assert.ok(expUsd);
  assert.equal(expUsd.summa, 50);
  assert.equal(expUsd.valyuta, 'USD');
  assert.equal(expUsd.izoh, 'reklama');
});

test('background catalog has exact 50 presets, zero removed promo names, max-3 combo cap, and vivid opacity floor', () => {
  assert.equal(BACKGROUND_PRESETS.length, 50);
  assert.equal(MAX_COMBO_LAYERS, 3);
  const ids = new Set(BACKGROUND_PRESETS.map((p) => p.id));
  for (const kept of ['none', 'cosmos', 'horizon', 'routes', 'grid']) {
    assert.equal(ids.has(kept as any), true, `Missing kept preset ${kept}`);
  }
  for (const scenic of [
    'eclipse',
    'galaxy',
    'lightning',
    'rain_glass',
    'embers',
    'lanterns',
    'aurora_curtain',
    'dandelion',
    'birds',
    'caustics',
    'waterfall',
    'mountains',
    'lake',
    'fireworks',
    'bokeh',
    'forest',
    'desert',
    'moonlight',
    'volcano',
    'canyon',
    'coral',
    'milkyway',
    'bamboo',
    'thundercloud',
    'sunrise_sea',
  ]) {
    assert.equal(ids.has(scenic as any), true, `Missing new scenic preset ${scenic}`);
  }
  for (const removed of ['samarkand', 'silkroad', 'ocean', 'emerald', 'royal', 'matrix', 'nebula', 'marble', 'prism']) {
    assert.equal(ids.has(removed as any), false, `Removed preset should not exist: ${removed}`);
  }

  // Max 3 combo layers enforced in both parser and serializer
  assert.deepEqual(parseBackgroundLayers('combo:cosmos+horizon+routes+snow'), ['cosmos', 'horizon', 'routes']);
  assert.equal(serializeComboLayers(['cosmos', 'horizon', 'routes', 'snow', 'rain']), 'combo:cosmos+horizon+routes');
  assert.equal(serializeComboLayers(['snow']), 'snow');
  assert.equal(serializeComboLayers([]), 'none');

  // Legacy removed presets sanitize cleanly to cosmos
  assert.equal(sanitizeBackgroundValue('samarkand'), 'cosmos');
  assert.equal(sanitizeBackgroundValue('marble'), 'cosmos');
  assert.equal(sanitizeBackgroundValue('combo:samarkand+spring+rain'), 'combo:spring+rain');
  assert.equal(sanitizeBackgroundValue('spring'), 'spring');

  // Even at 90% slider value, animated presets stay >= 0.64 opacity (vivid and alive)
  assert.ok(computePresetLayerOpacity(90) >= 0.64);
  assert.ok(computePresetLayerOpacity(20) > 0.9);
});

