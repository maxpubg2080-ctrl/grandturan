#!/usr/bin/env python3
"""Grand Turan CRM tahlilchisi.

  tahlil.py tozala        - bot/kanal chatlarini o'chiradi
  tahlil.py hisobot       - AI tahlil + kunlik hisobotni Telegram'ga yuboradi
  tahlil.py hisobot --dry - faqat ekranga chiqaradi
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
MODEL = 'deepseek/deepseek-v3.2'
MAX_CHAT = 20
MAX_XABAR = 6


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
        if v and (('OPENROUTER' in k or k in ('OR_KEY', 'OR_API_KEY')) and 'KEY' in k):
            return v
    return ''


def or_model():
    return ENV.get('OR_MODEL_SMART') or ENV.get('OR_MODEL') or MODEL


def ai(prompt):
    key = or_key()
    if not key:
        return None
    body = json.dumps({
        'model': or_model(),
        'temperature': 0.2,
        'max_tokens': 900,
        'messages': [
            {'role': 'system', 'content': 'Sen Grand Turan sayyohlik agentligi CRM tahlilchisisan. '
                                         'Faqat JSON qaytar, boshqa matn yozma.'},
            {'role': 'user', 'content': prompt},
        ],
    }).encode()
    req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions',
                                data=body,
                                headers={'Authorization': 'Bearer ' + key,
                                         'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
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
    n = c.execute('SELECT COUNT(*) n FROM suhbatlar').fetchone()['n']
    c.close()
    print('TAYYOR. Qoldi:', n)


def shortlist(c, firma):
    """Oxirgi 7 kunda faol, javob kutilayotgan chatlar."""
    rows = c.execute(
        "SELECT id, ism, oxirgi_vaqt, oqilmagan FROM suhbatlar "
        "WHERE firma_id=? AND oxirgi_vaqt > datetime('now','-7 days') "
        "AND lower(COALESCE(ism,'')) NOT LIKE '%bot%' "
        "ORDER BY oqilmagan DESC, oxirgi_vaqt DESC LIMIT ?", (firma, MAX_CHAT)).fetchall()
    out = []
    for r in rows:
        ms = c.execute("SELECT kim, matn FROM xabarlar WHERE suhbat_id=? "
                       "AND TRIM(COALESCE(matn,''))<>'' ORDER BY id DESC LIMIT ?",
                       (r['id'], MAX_XABAR)).fetchall()
        if not ms:
            continue
        ms = list(reversed(ms))
        last = ms[-1]['kim']
        if last != 'mijoz':
            continue
        txt = ' / '.join(f"{'MIJOZ' if m['kim'] == 'mijoz' else 'MEN'}: {(m['matn'] or '').strip()[:90]}"
                         for m in ms)
        out.append({'id': r['id'], 'ism': r['ism'] or '', 'vaqt': (r['oxirgi_vaqt'] or '')[:16],
                    'txt': txt})
    return out


def prompt(tor):
    lines = []
    for i, t in enumerate(tor, 1):
        lines.append(f"{i}. {t['ism']} | {t['vaqt']}\n   {t['txt']}")
    return (
        "Quyida mijozlar bilan Telegram suhbatlar bor. Har birini tahlil qil.\n\n"
        + "\n".join(lines) +
        "\n\nQuyidagi JSON sxemada javob ber (boshqa matn yoq):\n"
        '{"narx":[{"ism":"","izoh":"nima so\'radi, qancha narx"}],'
        '"tayyor":[{"ism":"","izoh":"qachon, qayerga uchmoqchi"}],'
        '"rad":[{"ism":"","izoh":"sababi"}],'
        '"jim":[{"ism":"","izoh":"necha kun javob yoq, nima kerak"}],'
        '"tavsiya":"bugun eng muhim 2-3 ish, qisqa"}\n'
        "Faqat haqiqiy mijoz niyatini yoz. 'rahmat', 'salom', emoji kabi bo'sh xabarlarni jim ro'yxatiga qo'sh."
    )


def format_ai(d):
    L = [f"🤖 AI tahlil — {datetime.now(ZONE).strftime('%d.%m %H:%M')}", '']
    bolim = [('narx', '💰 Narx / taklif kutmoqda'),
             ('tayyor', '✈️ Uchishga tayyor'),
             ('rad', '⛔ Rad etdi'),
             ('jim', '😴 Jim qoldi')]
    bor = False
    for key, nom in bolim:
        items = d.get(key) or []
        if not items:
            continue
        bor = True
        L.append(f'{nom} ({len(items)})')
        for it in items[:6]:
            ism = (it.get('ism') or '')[:28]
            izoh = (it.get('izoh') or '')[:70]
            L.append(f' · {ism} — {izoh}')
        L.append('')
    if not bor:
        L.append("Bugun e'tibor talab qiladigan chat topilmadi.")
    tav = (d.get('tavsiya') or '').strip()
    if tav:
        L.append('📌 ' + tav[:400])
    return '\n'.join(L)


def cmd_hisobot():
    c = con()
    firmalar = c.execute('SELECT id, nom, bot_token FROM firmalar').fetchall()
    for f in firmalar:
        firma = f['id']
        tor = shortlist(c, firma)
        if not tor:
            print('firma', firma, 'uchun chat yoq')
            continue
        raw = ai(prompt(tor))
        if raw:
            raw = re.sub(r'^```[a-z]*|```$', '', raw.strip()).strip()
            try:
                text = format_ai(json.loads(raw))
            except Exception as e:
                print('JSON xato:', e)
                text = None
        else:
            text = None
        if not text:
            L = [f"📊 Hisobot — {datetime.now(ZONE).strftime('%d.%m %H:%M')} (AI yoq)", '']
            for t in tor[:12]:
                L.append(f"· {t['ism']} — {(t['txt'].split(' / ')[-1])[:60]}")
            text = '\n'.join(L)
        if DRY:
            print(text)
            continue
        staff = c.execute("SELECT tg_chat FROM users WHERE firma_id=? AND tg_chat IS NOT NULL "
                          "AND tg_chat<>''", (firma,)).fetchall()
        for s in staff:
            tg_send(f['bot_token'], s['tg_chat'], text)
        print('hisobot yuborildi: firma', firma, 'xodim', len(staff))
    c.close()


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'hisobot'
    if cmd == 'tozala':
        cmd_tozala()
    else:
        cmd_hisobot()
