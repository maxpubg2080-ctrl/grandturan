#!/usr/bin/env python3
"""Uchishdan 1 kun oldin mijozga eslatma (userbot orqali, mas'ul xodimning o'z nomidan).

  eslat.py         - haqiqiy yuborish
  eslat.py --dry   - faqat ko'rsatish (hech narsa yuborilmaydi)
"""
import asyncio
import re
import sqlite3
import sys
from datetime import datetime, timedelta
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


def norm(s):
    return re.sub(r'[^0-9a-z]', '', (s or '').lower())


def digits(s):
    return re.sub(r'[^0-9]', '', s or '')


def matn(r):
    d = dict(r)
    sev = (d.get('qayerdan') or '').strip()
    dst = (d.get('qayerga') or '').strip()
    yo = f'{sev} - {dst}' if (sev or dst) else (d.get('reys') or '')
    sana = (d.get('uchish_vaqt') or '')[:16]
    return (
        f"Assalomu alaykum, {d.get('yulovchi')}!\n\n"
        f"✈️ Eslatma: sizning {yo} reysingiz ertaga — {sana}.\n"
        f"Reys: {d.get('reys') or ''}\n\n"
        f"Yaxshi yo'l tilaymiz! 🌍\nGrand Turan"
    )


def chatlar(c, firma, user_id):
    rows = c.execute(
        "SELECT id, ism, tashqi_id FROM suhbatlar "
        "WHERE firma_id=? AND masul_id=? AND kanal='tg' "
        "AND tashqi_id IS NOT NULL AND tashqi_id<>'' AND tashqi_id NOT IN ('777000','42777')",
        (firma, user_id)
    ).fetchall()
    return [{'id': r['id'], 'ism': r['ism'] or '', 'peer': r['tashqi_id'], 'n': norm(r['ism'])} for r in rows]


def mijozlar(c, firma, user_id):
    rows = c.execute(
        "SELECT ism, telefon, telegram FROM mijozlar WHERE firma_id=? AND masul_id=?",
        (firma, user_id)
    ).fetchall()
    return [{'ism': r['ism'] or '', 'tel': digits(r['telefon']), 'tg': (r['telegram'] or '').strip(), 'n': norm(r['ism'])} for r in rows]


def peer_top(chat_list, mijoz_list, yulovchi, telefon=''):
    n = norm(yulovchi)
    tel = digits(telefon)
    if not n and not tel:
        return None
    if n:
        for ch in chat_list:
            if ch['n'] == n and re.match(r'^-?\d+$', str(ch['peer'])):
                return ('id', ch['peer'])
    for m in mijoz_list:
        if m['tg'] and ((n and m['n'] == n) or (tel and len(tel) >= 9 and m['tel'] and m['tel'][-9:] == tel[-9:])):
            t = m['tg']
            return ('tg', t if t.startswith('@') else '@' + t.lstrip('@'))
    if n and len(n) >= 4:
        for ch in chat_list:
            if re.match(r'^-?\d+$', str(ch['peer'])) and (n in ch['n'] or (len(ch['n']) >= 4 and ch['n'] in n)):
                return ('id', ch['peer'])
    return None


async def main():
    from telethon import TelegramClient

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        raise SystemExit('XATO: .env da TG_API_ID / TG_API_HASH yoq')

    c = con()
    ertasiga = (datetime.now(ZONE) + timedelta(days=1)).strftime('%Y-%m-%d')
    print(f'ESLAT (dry={DRY}) ertaga={ertasiga}', flush=True)

    reyslar = c.execute(
        "SELECT * FROM aviabiletlar WHERE substr(uchish_vaqt,1,10)=? "
        "AND lower(COALESCE(holat,'')) NOT LIKE '%bekor%'",
        (ertasiga,)
    ).fetchall()
    print('ertangi reyslar:', len(reyslar), flush=True)

    clientlar = {}

    async def cl(firma_id, user_id):
        key = (firma_id, user_id)
        if key in clientlar:
            return clientlar[key]
        p = SESS / f"{firma_id}_{user_id}"
        if not Path(str(p) + '.session').exists():
            clientlar[key] = None
            return None
        k = TelegramClient(str(p), api_id, api_hash)
        await k.connect()
        clientlar[key] = k if await k.is_user_authorized() else None
        return clientlar[key]

    ok = 0
    for r in reyslar:
        key = f"uchish:{r['id']}"
        if c.execute('SELECT 1 FROM eslatmalar WHERE dedupe_key=?', (key,)).fetchone():
            continue
        firma = int(r['firma_id'] or 0)
        user = r['masul_id']
        if not user:
            print('masul_id yoq (otkazildi):', r['yulovchi'], flush=True)
            continue
        user = int(user)
        d = dict(r)
        p = peer_top(chatlar(c, firma, user), mijozlar(c, firma, user), d.get('yulovchi'), '')
        if not p:
            print('chat topilmadi:', d.get('yulovchi'), flush=True)
            continue
        k = await cl(firma, user)
        if not k:
            print(f'sessiya yoq: firma={firma} user={user}', flush=True)
            continue
        text = matn(r)
        if DRY:
            print('---', d.get('yulovchi'), '->', p, '\n', text, flush=True)
            continue
        try:
            await k.send_message(int(p[1]) if p[0] == 'id' else p[1], text)
            c.execute(
                "INSERT INTO eslatmalar (firma_id, savdo_id, mijoz_id, tur, yuborilish, "
                "kanal, holat, matn, dedupe_key, yuborilgan_vaqt) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (firma, None, None, 'uchish', ertasiga, 'telegram', 'yuborildi',
                 text, key, datetime.now(ZONE).strftime('%Y-%m-%d %H:%M:%S'))
            )
            c.commit()
            ok += 1
            print('YUBORILDI:', d.get('yulovchi'), flush=True)
            await asyncio.sleep(2)
        except Exception as e:
            print('XATO:', d.get('yulovchi'), e, flush=True)

    for k in clientlar.values():
        if k:
            await k.disconnect()
    c.close()
    print(f'TAYYOR. yuborildi: {ok}')


if __name__ == '__main__':
    asyncio.run(main())
