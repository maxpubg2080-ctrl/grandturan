#!/usr/bin/env python3
"""Grand Turan CRM tahlilchisi (AI).

  tahlil.py tozala        - bot/kanal chatlarini o'chiradi
  tahlil.py hisobot       - AI tahlil + kunlik hisobot
  tahlil.py hisobot --dry - faqat ekranga
"""
import json
import re
import sqlite3
import sys
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ZONE = ZoneInfo('Asia/Tashkent')
DRY = '--dry' in sys.argv
MAX_CHAT = 60
MAX_XABAR = 8
KAT = [('narx', '💰 Narx / taklif kutmoqda'), ('tayyor', '✈️ Uchishga tayyor'),
       ('savol', '❓ Javob kutayotgan savol'), ('rad', '⛔ Rad etdi'),
       ('jim', '😴 Jim qoldi'), ('boshqa', "· Boshqa (mazmunsiz)")]


def envs():
    d = {}
    for p in [HERE / '.env', HERE.parent / '.env']:
        try:
            if not p.exists():
                continue
            for line in p.read_text(encoding='utf-8', errors='ignore').splitlines():
                line = line.strip()
                if '=' in line and not line.startswith('#'):
                    k, v = line.split('=', 1)
                    d[k.strip()] = v.strip().strip('"').strip("'")
        except Exception:
            pass
    return d


ENV = envs()


def dbp():
    for p in [HERE / 'data' / 'gtcrm.db', HERE.parent / 'data' / 'gtcrm.db']:
        if p.exists():
            return str(p)
    raise SystemExit('XATO: gtcrm.db topilmadi')


def con():
    c = sqlite3.connect(dbp(), timeout=20)
    c.row_factory = sqlite3.Row
    return c


def or_key():
    for k, v in ENV.items():
        if v and ('KEY' in k) and ('OPENROUTER' in k or k in ('OR_KEY', 'OR_API_KEY')):
            return v
    return ENV.get('OR_KEY', '')


def or_model():
    return ENV.get('OR_MODEL_ANALIZ') or ENV.get('OR_MODEL_SMART') or 'deepseek/deepseek-v3.2'


SYS = ("Sen Grand Turan sayyohlik agentligi (Toshkent) CRM tahlilchisisan. "
       "Suhbatlar Telegram'dan olingan. 'MIJOZ' — mijoz, 'MEN' — bizning xodim. "
       "Faqat JSON qaytar.")


def ai(prompt):
    key = or_key()
    if not key:
        return None
    body = json.dumps({
        'model': or_model(),
        'temperature': 0.1,
        'max_tokens': 2000,
        'messages': [{'role': 'system', 'content': SYS},
                     {'role': 'user', 'content': prompt}],
    }).encode()
    req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions',
                                data=body,
                                headers={'Authorization': 'Bearer ' + key,
                                         'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.loads(r.read().decode())
        return d['choices'][0]['message']['content']
    except Exception as e:
        print('AI xato:', e)
        return None


def tg_send(token, chat, text):
    body = json.dumps({'chat_id': chat, 'text': text[:4000],
                       'disable_web_page_preview': True}).encode()
    req = urllib.request.Request(f'https://api.telegram.org/bot{token}/sendMessage',
                                data=body, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read().decode()).get('ok', False)
    except Exception as e:
        print('TG xato:', e)
        return False


def cmd_tozala():
    c = con()
    rows = c.execute("SELECT id, ism FROM suhbatlar WHERE lower(ism) LIKE '%bot%' "
                     "OR ism IN ('BotFather','Men','Telegram','GrandTuran')").fetchall()
    for r in rows:
        c.execute('DELETE FROM xabarlar WHERE suhbat_id=?', (r['id'],))
        c.execute('DELETE FROM suhbatlar WHERE id=?', (r['id'],))
        print('OCHIRILDI:', r['id'], '|', r['ism'])
    c.commit()
    c.close()
    print('TAYYOR.')


def xodim_ismlari(c, firma):
    n = set()
    for r in c.execute("SELECT ism FROM users WHERE firma_id=? AND ism IS NOT NULL",
                       (firma,)).fetchall():
        n.add(re.sub(r'[^0-9a-z]', '', (r['ism'] or '').lower()))
    return n


def shortlist(c, firma):
    staff = xodim_ismlari(c, firma)
    rows = c.execute(
        "SELECT id, ism, oxirgi_vaqt, oqilmagan FROM suhbatlar "
        "WHERE firma_id=? AND oxirgi_vaqt > datetime('now','-7 days') "
        "AND lower(COALESCE(ism,'')) NOT LIKE '%bot%' "
        "AND lower(COALESCE(ism,'')) NOT LIKE '%grand turan%' "
        "ORDER BY oqilmagan DESC, oxirgi_vaqt DESC LIMIT ?", (firma, MAX_CHAT)).fetchall()
    out = []
    for r in rows:
        key = re.sub(r'[^0-9a-z]', '', (r['ism'] or '').lower())
        if key in staff:
            continue
        ms = c.execute("SELECT kim, matn, vaqt FROM xabarlar WHERE suhbat_id=? "
                       "AND TRIM(COALESCE(matn,''))<>'' ORDER BY id DESC LIMIT ?",
                       (r['id'], MAX_XABAR)).fetchall()
        if not ms:
            continue
        ms = list(reversed(ms))
        if ms[-1]['kim'] != 'mijoz':
            continue
        mazmunli = [m for m in ms if m['kim'] == 'mijoz' and len(re.sub(r'[^\w]', '', m['matn'] or '')) > 3]
        if not mazmunli:
            continue
        txt = '\n'.join(f"{'MIJOZ' if m['kim'] == 'mijoz' else 'MEN'}: {(m['matn'] or '').strip()[:100]}"
                        for m in ms)
        out.append({'ism': r['ism'] or '', 'vaqt': (r['oxirgi_vaqt'] or '')[:16], 'txt': txt})
    return out


def prompt(tor):
    blok = []
    for i, t in enumerate(tor, 1):
        blok.append(f"### CHAT {i}: {t['ism']} (oxirgi xabar {t['vaqt']})\n{t['txt']}")
    return ("Har bir CHAT ni tahlil qilib AYNAN BITTA kategoriyaga ajrat.\n\n"
            "Kategoriyalar:\n"
            "narx — mijoz chipta/xizmat narxini so'radi, taklif kutmoqda\n"
            "tayyor — uchish sanasi yaqin yoki hujjat/to'lov tayyor, amal kerak\n"
            "savol — mijoz aniq savol berdi, javob berilmagan\n"
            "rad — mijoz rad etdi, boshqa joydan oldi, voz kechdi\n"
            "jim — mijoz yozgan, bizdan javob yo'q (1 kundan ko'p)\n"
            "boshqa — salom, rahmat, raqam, emoji, mazmunsiz xabar\n\n"
            "QAT'IY QOIDALAR:\n"
            "1) Har chat faqat BITTA kategoriyada bo'ladi.\n"
            "2) 'MEN' xabarlaridan xulosa chiqarma — faqat mijozning niyatini yoz.\n"
            "3) Ismni o'zgartirmang, aynan chat sarlavhasini yoz.\n"
            "4) Izoh — 1 qisqa gap, faqat chatdagi aniq fakt (narx, sana, yo'nalish).\n"
            "5) Chatda aniq niyat ko'rinmasa — 'boshqa'.\n"
            "6) Hech narsa o'ylab topmang.\n\n"
            + "\n\n".join(blok) +
            "\n\nJSON:\n"
            '{"chats":[{"ism":"","kategoriya":"","izoh":""}],'
            '"tavsiya":"bugun eng muhim 3 ish, raqamlangan, qisqa"}')


def format_ai(d):
    chats = d.get('chats') or []
    L = [f"🤖 AI tahlil — {datetime.now(ZONE).strftime('%d.%m %H:%M')}", '']
    for key, nom in KAT:
        items = [x for x in chats if (x.get('kategoriya') or '').lower() == key]
        if not items or key == 'boshqa':
            continue
        L.append(f'{nom} ({len(items)})')
        for it in items[:8]:
            L.append(f" · {(it.get('ism') or '')[:26]} — {(it.get('izoh') or '')[:75]}")
        L.append('')
    if len(L) <= 2:
        L.append("Bugun e'tibor talab qiladigan chat yo'q.")
    tav = (d.get('tavsiya') or '').strip()
    if tav:
        L.append('📌 ' + tav[:500])
    boshqa = sum(1 for x in chats if (x.get('kategoriya') or '') == 'boshqa')
    L.append(f"\nTahlil qilindi: {len(chats)} chat · mazmunsiz: {boshqa}")
    return '\n'.join(L)


def cmd_hisobot():
    c = con()
    for f in c.execute('SELECT id, nom, bot_token FROM firmalar').fetchall():
        firma = f['id']
        tor = shortlist(c, firma)
        print('firma', firma, 'chatlar:', len(tor))
        if not tor:
            continue
        raw = ai(prompt(tor))
        text = None
        if raw:
            raw = re.sub(r'^```[a-z]*|```$', '', raw.strip()).strip()
            try:
                text = format_ai(json.loads(raw))
            except Exception as e:
                print('JSON xato:', e, raw[:200])
        if not text:
            L = [f"📊 Hisobot — {datetime.now(ZONE).strftime('%d.%m %H:%M')} (AI javob bermadi)", '']
            for t in tor[:15]:
                L.append(f"· {t['ism']} — {t['txt'].splitlines()[-1][:60]}")
            text = '\n'.join(L)
        if DRY:
            print(text)
            continue
        staff = c.execute("SELECT tg_chat FROM users WHERE firma_id=? AND tg_chat IS NOT NULL "
                          "AND tg_chat<>''", (firma,)).fetchall()
        for s in staff:
            tg_send(f['bot_token'], s['tg_chat'], text)
        print('yuborildi: xodim', len(staff))
    c.close()


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'hisobot'
    if cmd == 'tozala':
        cmd_tozala()
    else:
        cmd_hisobot()
