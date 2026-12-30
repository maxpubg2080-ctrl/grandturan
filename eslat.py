#!/usr/bin/env python3
"""Uchishdan 1 kun oldin eslatmani FAQAT CRM BOT ga yuboradi (mijozlarga userbot orqali YOZMAYDI!).

  eslat.py         - haqiqiy yuborish (mas'ul xodim / boshliq / ega bot chatiga)
  eslat.py --dry   - faqat ekranga chiqarish
"""
import json
import sqlite3
import sys
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ZONE = ZoneInfo('Asia/Tashkent')
DRY = '--dry' in sys.argv


def env(k, d=''):
    for p in [HERE / '.env', HERE.parent / '.env']:
        try:
            if not p.exists():
                continue
            for line in p.read_text(encoding='utf-8', errors='ignore').splitlines():
                line = line.strip()
                if line.startswith(k + '='):
                    return line.split('=', 1)[1].strip().strip('"').strip("'")
        except Exception:
            pass
    return d


def dbp():
    for p in [HERE / 'data' / 'gtcrm.db', HERE.parent / 'data' / 'gtcrm.db']:
        if p.exists():
            return str(p)
    raise SystemExit('XATO: gtcrm.db topilmadi')


def con():
    c = sqlite3.connect(dbp(), timeout=20)
    c.row_factory = sqlite3.Row
    return c


def tg_bot_send(token, chat_id, text):
    if not token or not chat_id:
        return False
    data = json.dumps({'chat_id': chat_id, 'text': text[:4000]}).encode()
    req = urllib.request.Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=data,
        headers={'Content-Type': 'application/json'},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return bool(json.loads(r.read().decode()).get('ok', False))
    except Exception as e:
        print('BOT XATO:', e, flush=True)
        return False


def format_reminder(r):
    d = dict(r)
    sev = (d.get('qayerdan') or '').strip()
    dst = (d.get('qayerga') or '').strip()
    yo = f'{sev} → {dst}' if (sev or dst) else (d.get('reys') or '')
    sana = (d.get('uchish_vaqt') or '')[:16]
    return (
        f"✈️ Eslatma: parvoz ertaga ({sana})\n"
        f"👤 Yo‘lovchi: {d.get('yulovchi') or '—'}\n"
        f"🛫 Yo‘nalish: {yo}\n"
        f"🎫 Reys: {d.get('reys') or '—'}\n\n"
        f"Bu xabar faqat CRM botga yuborildi (mijozning shaxsiy chatiga yozilmadi)."
    )


def main():
    c = con()
    ertasiga = (datetime.now(ZONE) + timedelta(days=1)).strftime('%Y-%m-%d')
    print(f'ESLAT -> CRM BOT (dry={DRY}) ertaga={ertasiga}', flush=True)

    firm_tokens = {
        r['id']: (r['bot_token'] or '').strip()
        for r in c.execute('SELECT id, bot_token FROM firmalar').fetchall()
    }
    env_token = env('BOT_TOKEN', '')
    default_token = env_token or next((t for t in firm_tokens.values() if t), '')

    reyslar = c.execute(
        "SELECT * FROM aviabiletlar WHERE substr(uchish_vaqt,1,10)=? "
        "AND lower(COALESCE(holat,'')) NOT LIKE '%bekor%'",
        (ertasiga,),
    ).fetchall()
    print('ertangi reyslar:', len(reyslar), flush=True)

    ok = 0
    for r in reyslar:
        key = f"uchish:{r['id']}"
        if c.execute('SELECT 1 FROM eslatmalar WHERE dedupe_key=?', (key,)).fetchone():
            continue
        firma = int(r['firma_id'] or 0)
        masul_id = r['masul_id']
        tg_chat = ''
        if masul_id:
            u = c.execute("SELECT tg_chat FROM users WHERE id=? AND faol=1", (int(masul_id),)).fetchone()
            tg_chat = (u['tg_chat'] or '').strip() if u else ''
        if not tg_chat:
            boss = c.execute(
                "SELECT tg_chat FROM users WHERE firma_id=? AND rol='boshliq' AND faol=1 AND TRIM(COALESCE(tg_chat,''))<>'' LIMIT 1",
                (firma,),
            ).fetchone()
            tg_chat = (boss['tg_chat'] or '').strip() if boss else ''
        if not tg_chat:
            owner = c.execute(
                "SELECT tg_chat FROM users WHERE rol='ega' AND faol=1 AND TRIM(COALESCE(tg_chat,''))<>'' ORDER BY id ASC LIMIT 1"
            ).fetchone()
            tg_chat = (owner['tg_chat'] or '').strip() if owner else ''

        token = firm_tokens.get(firma, '') or default_token
        text = format_reminder(r)
        if DRY:
            print('---', r['yulovchi'], '-> BOT', tg_chat or '(tg_chat yoq)', '\n', text, flush=True)
            continue
        if not token or not tg_chat:
            print('OTKAZILDI (bot_token yoki tg_chat yoq):', r['yulovchi'], flush=True)
            continue
        if tg_bot_send(token, tg_chat, text):
            c.execute(
                "INSERT INTO eslatmalar (firma_id, savdo_id, mijoz_id, tur, yuborilish, "
                "kanal, holat, matn, dedupe_key, yuborilgan_vaqt) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (firma, None, None, 'uchish', ertasiga, 'tg_bot', 'yuborildi',
                 text, key, datetime.now(ZONE).strftime('%Y-%m-%d %H:%M:%S')),
            )
            c.commit()
            ok += 1
            print('BOTGA YUBORILDI:', r['yulovchi'], flush=True)

    c.close()
    print(f'TAYYOR. botga yuborildi: {ok}')


if __name__ == '__main__':
    main()
