#!/usr/bin/env python3
"""Grand Turan CRM tahlilchisi (AI) — HAR XODIM UCHUN ALOHIDA.

  tahlil.py tozala        - bot/kanal chatlarini o'chiradi
  tahlil.py hisobot       - har xodimga faqat o'z chatlari bo'yicha AI hisobot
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
KAT = [('narx', "💰 Narx / taklif kutmoqda"), ('tayyor', '✈️ Uchishga tayyor'),
       ('savol', "❓ Javob kutayotgan savol"), ('rad', '⛔ Rad etdi'),
       ('jim', '😴 Jim qoldi')]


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
    c = sqlite3.connect(dbp(), timeout=30)
    c.row_factory = sqlite3.Row
    return c


def or_key():
    for k, v in ENV.items():
        if v and 'KEY' in k and ('OPENROUTER' in k or k in ('OR_KEY', 'OR_API_KEY')):
            return v
    return ENV.get('OR_KEY', '')


def or_model():
    return ENV.get('OR_MODEL_ANALIZ') or ENV.get('OR_MODEL_SMART') or 'deepseek/deepseek-v3.2'


SYS = ("Sen Grand Turan sayyohlik agentligining CRM tahlilchisisan. "
       "Suhbatlar Telegram'dan: 'MIJOZ' — mijoz, 'MEN' — bizning xodim. Faqat JSON qaytar.")


def ai(prompt):
    key = or_key()
    if not key:
        return None
    body = json.dumps({
        'model': or_model(), 'temperature': 0.1, 'max_tokens': 2000,
        'messages': [{'role': 'system', 'content': SYS},
                     {'role': 'user', 'content': prompt}],
    }).encode()
    req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', data=body,
                                headers={'Authorization': 'Bearer ' + key,
                                         'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read().decode())['choices'][0]['message']['content']
    except Exception as e:
        print('AI xato:', e)
        return None


def tg_send(token, chat, text):
    body = json.dumps({'chat_id': chat, 'text': text[:4000],
                       'disable_web_page_preview': True}).encode()
    req = urllib.request.Request(f'https://api.telegram.org/bot{token}/sendMessage', data=body,
                                headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read().decode()).get('ok', False)
    except Exception as e:
        print('TG xato:', e)
        return False


def cmd_tozala():
    c = con()
    rows = c.execute("SELECT id, ism FROM suhbatlar WHERE lower(ism) LIKE '%bot%' "
                     "OR ism IN ('BotFather','Men','Telegram')").fetchall()
    for r in rows:
        c.execute('DELETE FROM xabarlar WHERE suhbat_id=?', (r['id'],))
        c.execute('DELETE FROM suhbatlar WHERE id=?', (r['id'],))
        print('OCHIRILDI:', r['id'], '|', r['ism'])
    c.commit()
    c.close()
    print('TAYYOR.')


def xodimlar(c, firma):
    rows = c.execute("SELECT id, ism, login, rol, tg_chat FROM users WHERE firma_id=? "
                     "ORDER BY id", (firma,)).fetchall()
    return [{'id': r['id'], 'ism': r['ism'] or r['login'] or f"user{r['id']}",
             'rol': r['rol'] or '', 'tg_chat': (r['tg_chat'] or '').strip()} for r in rows]


def shortlist(c, firma, uid):
    rows = c.execute(
        "SELECT id, ism, oxirgi_vaqt, oqilmagan FROM suhbatlar "
        "WHERE firma_id=? AND masul_id=? AND oxirgi_vaqt > datetime('now','-14 days') "
        "AND lower(COALESCE(ism,'')) NOT LIKE '%bot%' "
        "ORDER BY oqilmagan DESC, oxirgi_vaqt DESC LIMIT ?", (firma, uid, MAX_CHAT)).fetchall()
    out = []
    for r in rows:
        ms = c.execute("SELECT kim, matn FROM xabarlar WHERE suhbat_id=? "
                       "AND TRIM(COALESCE(matn,''))<>'' ORDER BY id DESC LIMIT ?",
                       (r['id'], MAX_XABAR)).fetchall()
        if not ms:
            continue
        ms = list(reversed(ms))
        if ms[-1]['kim'] != 'mijoz':
            continue
        if not [m for m in ms if m['kim'] == 'mijoz'
                and len(re.sub(r'[^\w]', '', m['matn'] or '')) > 3]:
            continue
        txt = '\n'.join(("%s: %s" % ('MIJOZ' if m['kim'] == 'mijoz' else 'MEN',
                                    (m['matn'] or '').strip()[:100])) for m in ms)
        out.append({'ism': r['ism'] or '', 'vaqt': (r['oxirgi_vaqt'] or '')[:16], 'txt': txt})
    return out


def prompt(tor):
    blok = [f"### CHAT {i}: {t['ism']} (oxirgi xabar {t['vaqt']})\n{t['txt']}"
            for i, t in enumerate(tor, 1)]
    return ("Har bir CHAT ni tahlil qilib AYNAN BITTA kategoriyaga ajrat.\n\n"
            "narx — mijoz chipta/xizmat narxini so'radi, taklif kutmoqda\n"
            "tayyor — uchish sanasi yaqin yoki hujjat/to'lov tayyor, amal kerak\n"
            "savol — mijoz aniq savol berdi, javob berilmagan\n"
            "rad — mijoz rad etdi, boshqa joydan oldi, voz kechdi\n"
            "jim — mijoz yozgan, bizdan javob yo'q (1 kundan ko'p)\n"
            "boshqa — salom, rahmat, raqam, emoji, mazmunsiz\n\n"
            "QOIDALAR: 1) har chat faqat bitta kategoriyada; 2) 'MEN' xabaridan xulosa chiqarma; "
            "3) ismni aynan chat sarlavhasidan ol; 4) izoh 1 qisqa gap, faqat aniq fakt; "
            "5) niyat ko'rinmasa 'boshqa'; 6) hech narsa o'ylab topma.\n\n"
            + "\n\n".join(blok) +
            '\n\nJSON: {"chats":[{"ism":"","kategoriya":"","izoh":""}],'
            '"tavsiya":"bugun eng muhim 3 ish, raqamlangan"}')


def format_ai(d, ism):
    chats = d.get('chats') or []
    L = [f"🤖 AI tahlil — {ism} — {datetime.now(ZONE).strftime('%d.%m %H:%M')}", '']
    bor = False
    for key, nom in KAT:
        items = [x for x in chats if (x.get('kategoriya') or '').lower() == key]
        if not items:
            continue
        bor = True
        L.append(f'{nom} ({len(items)})')
        for it in items[:8]:
            L.append(f" · {(it.get('ism') or '')[:26]} — {(it.get('izoh') or '')[:75]}")
        L.append('')
    if not bor:
        L.append("E'tibor talab qiladigan chat yo'q.")
    tav = (d.get('tavsiya') or '').strip()
    if tav:
        L.append('📌 ' + tav[:500])
    return '\n'.join(L)


def cmd_hisobot():
    c = con()
    for f in c.execute('SELECT id, nom, bot_token FROM firmalar').fetchall():
        firma, btok = f['id'], f['bot_token'] or ''
        for u in xodimlar(c, firma):
            tor = shortlist(c, firma, u['id'])
            if not tor:
                continue
            print(f"firma {firma} · {u['ism']} · chatlar: {len(tor)}")
            raw = ai(prompt(tor))
            text = None
            if raw:
                raw = re.sub(r'^```[a-z]*|```$', '', raw.strip()).strip()
                try:
                    text = format_ai(json.loads(raw), u['ism'])
                except Exception as e:
                    print('JSON xato:', e)
            if not text:
                text = (f"📊 Hisobot — {u['ism']} — {datetime.now(ZONE).strftime('%d.%m %H:%M')}\n\n"
                        f"Javob kutayotgan chatlar: {len(tor)}")
            if DRY:
                print(text)
                print('---')
                continue
            if not u['tg_chat']:
                print(f"  → {u['ism']}: tg_chat yoq (botga /login yozilmagan), otkazildi")
                continue
            tg_send(btok, u['tg_chat'], text)
            print(f"  → yuborildi: {u['ism']}")
    c.close()


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'hisobot'
    if cmd == 'tozala':
        cmd_tozala()
    else:
        cmd_hisobot()
