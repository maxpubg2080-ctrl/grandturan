#!/usr/bin/env python3
"""Uchishdan 1 kun oldin mijozga eslatma (userbot orqali, o'z nomingizdan).

  eslat.py         - haqiqiy yuborish
  eslat.py --dry   - faqat ko'rsatish (hech narsa yuborilmaydi)
"""
import asyncio
import sqlite3
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
SESS = HERE / 'sessions'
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


def matn(r):
    sev = (r['qayderdan'] or '').strip()
    dst = (r['qayerga'] or '').strip()
    yo = f'{sev} - {dst}' if sev or dst else (r['reys'] or '')
    sana = (r['uchish_vaqt'] or '')[:16]
    return (f"Assalomu alaykum, {r['yolovchi']}!\n\n"
            f"✈️ Eslatma: sizning {yo} reysingiz ertaga — {sana}.\n"
            f"Reys: {r['reys'] or ''}\n\n"
            f"Yaxshi yo'l tilaymiz! 🌍\nGrand Turan")


def peer_top(c, firma, yolovchi):
    """Reys egasini chat bilan bog'lash: avval mijozlar.telegram, keyin suhbatlar.ism."""
    ism = (yolovchi or '').strip()
    if not ism:
        return None
    m = c.execute("SELECT telegram FROM mijozlar WHERE firma_id=? AND telegram IS NOT NULL "
                  "AND telegram<>'' AND lower(ism)=lower(?) LIMIT 1", (firma, ism)).fetchone()
    if m and m['telegram']:
        t = m['telegram'].strip()
        return ('tg', t if t.startswith('@') else '@' + t.lstrip('@'))
    s = c.execute("SELECT tashqi_id FROM suhbatlar WHERE firma_id=? AND lower(trim(ism))=lower(?) "
                  "ORDER BY id DESC LIMIT 1", (firma, ism)).fetchone()
    if s and s['tashqi_id']:
        return ('id', s['tashqi_id'])
    return None


async def main():
    from telethon import TelegramClient

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        raise SystemExit('XATO: .env da TG_API_ID / TG_API_HASH yoq')

    c = con()
    bugun = datetime.now(ZONE).strftime('%Y-%m-%d')
    print(f'ESLAT (dry={DRY}) {bugun}', flush=True)

    reyslar = c.execute(
        "SELECT * FROM aviabiletlar WHERE date(uchish_vaqt)=date('now','+1 day') "
        "AND lower(COALESCE(holat,'')) NOT LIKE '%bekor%'").fetchall()
    print('ertangi reyslar:', len(reyslar), flush=True)

    clientlar = {}

    async def cl(user):
        key = user
        if key in clientlar:
            return clientlar[key]
        p = SESS / f"{env('UB_FIRMA', '1') or 1}_{user}"
        cl_ = TelegramClient(str(p), api_id, api_hash)
        await cl_.connect()
        clientlar[key] = cl_ if await cl_.is_user_authorized() else None
        return clientlar[key]

    ok = 0
    for r in reyslar:
        key = f"uchish:{r['id']}"
        bor = c.execute('SELECT 1 FROM eslatmalar WHERE dedupe_key=?', (key,)).fetchone()
        if bor:
            continue
        p = peer_top(c, r['firma_id'], r['yolovchi'])
        if not p:
            print('chat topilmadi:', r['yolovchi'], flush=True)
            continue
        user = r['masul_id'] or int(env('UB_USER', '1') or 1)
        k = await cl(user)
        if not k:
            print('sessiya yoq: user', user, flush=True)
            continue
        text = matn(r)
        if DRY:
            print('---', r['yolovchi'], p, '\n', text, flush=True)
            continue
        try:
            await k.send_message(int(p[1]) if p[0] == 'id' else p[1], text)
            c.execute("INSERT INTO eslatmalar (firma_id, savdo_id, mijoz_id, tur, yuborilish, "
                      "kanal, holat, matn, dedupe_key, yuborilgan_vaqt) "
                      "VALUES (?,?,?,?,?,?,?,?,?,?)",
                      (r['firma_id'], None, None, 'uchish', bugun, 'telegram', 'yuborildi',
                       text, key, datetime.now(ZONE).strftime('%Y-%m-%d %H:%M:%S')))
            c.commit()
            ok += 1
            print('YUBORILDI:', r['yolovchi'], flush=True)
            await asyncio.sleep(2)
        except Exception as e:
            print('XATO:', r['yolovchi'], e, flush=True)

    for k in clientlar.values():
        if k:
            await k.disconnect()
    c.close()
    print(f'TAYYOR. yuborildi: {ok}')


if __name__ == '__main__':
    asyncio.run(main())
