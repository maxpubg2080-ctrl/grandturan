#!/usr/bin/env python3
"""Grand Turan CRM AI tahlilchi va javob tahrirchisi — HAR XODIM UCHUN ALOHIDA.

  tahlil.py tozala        - faqat Telegram xizmat chatlarini (777000, BotFather) o'chiradi
  tahlil.py hisobot       - har xodim va ega uchun o'z chatlari tahlili + tayyor tahrir javobini botga yuboradi
  tahlil.py hisobot --dry - faqat ekranga chiqaradi (Telegramga yubormaydi)

Tejamkor OpenRouter sozlamasi (~$0.10 / 1M kirish tokeni, $1 = oyiga ~9 000 so'rov):
  Standart model: google/gemini-2.5-flash-lite (zaxira: openai/gpt-4.1-nano)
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
MAX_CHAT = 25
MAX_XABAR = 6
KAT = [
    ('narx', "💰 Narx / taklif kutmoqda"),
    ('tayyor', '✈️ Uchishga tayyor'),
    ('savol', "❓ Javob kutayotgan savol"),
    ('rad', '⛔ Rad etdi'),
    ('jim', '😴 Jim qoldi'),
]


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
    for k in ('OPENROUTER_API_KEY', 'OR_KEY', 'OR_API_KEY'):
        if ENV.get(k):
            return ENV[k]
    for k, v in ENV.items():
        if v and 'KEY' in k and 'OPENROUTER' in k:
            return v
    return ''


def or_models():
    primary = ENV.get('OR_MODEL_ANALIZ') or ENV.get('OR_MODEL') or 'google/gemini-2.5-flash-lite'
    fallback = ENV.get('OR_MODEL_FALLBACK') or 'openai/gpt-4.1-nano'
    return [primary] if fallback == primary else [primary, fallback]


SYS = (
    "Sen Grand Turan sayyohlik agentligining qisqa, tejamkor AI tahlilchisisan. "
    "Suhbatlar: M=mijoz, X=xodim. Faqat ixcham JSON qaytar. "
    "Har chat uchun tayyor, muloyim, qisqa tahrir javob (javob) yoz."
)


def ai(prompt):
    key = or_key()
    if not key:
        print('XATO: .env da OPENROUTER_API_KEY / OR_KEY yoq')
        return None
    for model in or_models():
        body = json.dumps({
            'model': model,
            'temperature': 0.2,
            'max_tokens': 850,
            'messages': [
                {'role': 'system', 'content': SYS},
                {'role': 'user', 'content': prompt},
            ],
        }).encode()
        req = urllib.request.Request(
            'https://openrouter.ai/api/v1/chat/completions',
            data=body,
            headers={
                'Authorization': 'Bearer ' + key,
                'Content-Type': 'application/json',
                'X-Title': 'GrandTuran CRM',
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.loads(r.read().decode())
                txt = data['choices'][0]['message']['content']
                if txt:
                    return txt
        except Exception as e:
            print(f'AI xato ({model}):', e)
    return None


def tg_send(token, chat, text):
    if not token or not chat:
        return False
    body = json.dumps({
        'chat_id': chat,
        'text': text[:4000],
        'disable_web_page_preview': True,
    }).encode()
    req = urllib.request.Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=body,
        headers={'Content-Type': 'application/json'},
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return bool(json.loads(r.read().decode()).get('ok', False))
    except Exception as e:
        print('TG xato:', e)
        return False


def cmd_tozala():
    """Faqat Telegram xizmat/login-kod chatlarini o'chiradi (oddiy mijozlarga tegmaydi)."""
    c = con()
    rows = c.execute(
        "SELECT id, ism, tashqi_id FROM suhbatlar "
        "WHERE tashqi_id IN ('777000','42777') "
        "OR ism IN ('Telegram','BotFather','Men')"
    ).fetchall()
    for r in rows:
        c.execute('DELETE FROM xabarlar WHERE suhbat_id=?', (r['id'],))
        c.execute('DELETE FROM suhbatlar WHERE id=?', (r['id'],))
        print('OCHIRILDI:', r['id'], '|', r['ism'], '|', r['tashqi_id'])
    c.commit()
    c.close()
    print(f'TAYYOR. Jami o‘chirildi: {len(rows)}')


def shortlist(c, uid, firma_id):
    if firma_id is None:
        rows = c.execute(
            "SELECT id, ism, oxirgi_vaqt, oqilmagan FROM suhbatlar "
            "WHERE masul_id=? AND kanal='tg' "
            "AND tashqi_id NOT IN ('777000','42777') "
            "AND oxirgi_vaqt > datetime('now','-14 days') "
            "ORDER BY oqilmagan DESC, oxirgi_vaqt DESC LIMIT ?",
            (uid, MAX_CHAT)
        ).fetchall()
    else:
        rows = c.execute(
            "SELECT id, ism, oxirgi_vaqt, oqilmagan FROM suhbatlar "
            "WHERE firma_id=? AND masul_id=? AND kanal='tg' "
            "AND tashqi_id NOT IN ('777000','42777') "
            "AND oxirgi_vaqt > datetime('now','-14 days') "
            "ORDER BY oqilmagan DESC, oxirgi_vaqt DESC LIMIT ?",
            (firma_id, uid, MAX_CHAT)
        ).fetchall()

    out = []
    for r in rows:
        ms = c.execute(
            "SELECT kim, matn FROM xabarlar WHERE suhbat_id=? "
            "AND TRIM(COALESCE(matn,''))<>'' ORDER BY id DESC LIMIT ?",
            (r['id'], MAX_XABAR)
        ).fetchall()
        if not ms:
            continue
        ms = list(reversed(ms))
        if ms[-1]['kim'] != 'mijoz':
            continue
        if not [m for m in ms if m['kim'] == 'mijoz' and len(re.sub(r'[^\w]', '', m['matn'] or '')) > 2]:
            continue
        txt = '\n'.join(
            f"{'M' if m['kim'] == 'mijoz' else 'X'}: {(m['matn'] or '').strip()[:90]}"
            for m in ms
        )
        out.append({'ism': r['ism'] or '', 'vaqt': (r['oxirgi_vaqt'] or '')[:16], 'txt': txt})
    return out


def prompt(tor):
    blok = [f"[{i}] {t['ism']} ({t['vaqt']})\n{t['txt']}" for i, t in enumerate(tor, 1)]
    return (
        "Har chatga bitta kategoriya (narx/tayyor/savol/rad/jim/boshqa), "
        "1 qisqa fakt (izoh) va mijozga yuborishga tayyor tahrir javob (javob) yoz.\n\n"
        + "\n\n".join(blok)
        + '\n\nJSON: {"chats":[{"ism":"","kategoriya":"","izoh":"","javob":""}],'
          '"tavsiya":"eng muhim 3 ish"}'
    )


def format_ai(d, ism):
    chats = d.get('chats') or []
    L = [f"🤖 AI tahlil va javob tahriri — {ism} — {datetime.now(ZONE).strftime('%d.%m %H:%M')}", '']
    bor = False
    for key, nom in KAT:
        items = [x for x in chats if (x.get('kategoriya') or '').lower() == key]
        if not items:
            continue
        bor = True
        L.append(f'{nom} ({len(items)})')
        for it in items[:6]:
            nm = (it.get('ism') or '')[:26]
            iz = (it.get('izoh') or '')[:70]
            jv = (it.get('javob') or '').strip()[:160]
            L.append(f" • {nm} — {iz}")
            if jv:
                L.append(f"   ✏️ Tayyor javob: {jv}")
        L.append('')
    if not bor:
        L.append("E'tibor talab qiladigan chat yo'q.")
    tav = (d.get('tavsiya') or '').strip()
    if tav:
        L.append('📌 ' + tav[:350])
    return '\n'.join(L)


def cmd_hisobot():
    c = con()
    firm_tokens = {
        r['id']: (r['bot_token'] or '').strip()
        for r in c.execute('SELECT id, bot_token FROM firmalar').fetchall()
    }
    default_bot = ENV.get('BOT_TOKEN', '') or next((t for t in firm_tokens.values() if t), '')

    users = c.execute(
        "SELECT id, firma_id, ism, login, rol, tg_chat FROM users WHERE faol = 1 ORDER BY id"
    ).fetchall()

    for u in users:
        uid = u['id']
        fid = u['firma_id']
        ism = u['ism'] or u['login'] or f'user{uid}'
        tg_chat = (u['tg_chat'] or '').strip()
        btok = firm_tokens.get(fid, '') if fid is not None else default_bot
        if not btok:
            btok = default_bot

        tor = shortlist(c, uid, fid)
        if not tor:
            continue
        print(f"user {uid} ({ism}, rol={u['rol']}) · chatlar: {len(tor)}")
        raw = ai(prompt(tor))
        text = None
        if raw:
            cleaned = re.sub(r'^```[a-zA-Z]*|```$', '', raw.strip()).strip()
            m = re.search(r'\{[\s\S]*\}', cleaned)
            try:
                text = format_ai(json.loads(m.group(0) if m else cleaned), ism)
            except Exception as e:
                print('JSON xato:', e)
        if not text:
            text = (
                f"📊 Hisobot — {ism} — {datetime.now(ZONE).strftime('%d.%m %H:%M')}\n\n"
                f"Javob kutayotgan shaxsiy chatlar: {len(tor)}"
            )
        if DRY:
            print(text)
            print('---')
            continue
        if not tg_chat:
            print(f"  → {ism}: tg_chat yoq (botga /login LOGIN PAROL yuborilmagan), otkazildi")
            continue
        if not btok:
            print(f"  → {ism}: bot_token yoq, otkazildi")
            continue
        sent_ok = tg_send(btok, tg_chat, text)
        print(f"  → {'yuborildi' if sent_ok else 'XATO yuborilmadi'}: {ism}")
    c.close()


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'hisobot'
    if cmd == 'tozala':
        cmd_tozala()
    else:
        cmd_hisobot()
