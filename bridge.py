#!/usr/bin/env python3
"""Grand Turan CRM <-> Telegram bridge (userbot).

  - CRM da yozilgan xabar -> shu akkaunt nomidan mijozga yuboriladi
  - Mijoz javobi -> darhol CRM bazasiga tushadi
Token sarfi: 0.
"""
import asyncio
import sqlite3
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
SESS = HERE / 'sessions'
BASE = HERE / 'outbox_base.txt'


def env(k, d=''):
    for p in [HERE.parent / '.env', HERE / '.env']:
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
    for p in [HERE.parent / 'data' / 'gtcrm.db', HERE / 'data' / 'gtcrm.db', Path('data/gtcrm.db')]:
        if p.exists():
            return str(p)
    raise SystemExit('XATO: gtcrm.db topilmadi')


def now():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


FIRMA = int(env('UB_FIRMA', '1') or 1)
USER = int(env('UB_USER', '1') or 1)


def con():
    c = sqlite3.connect(dbp(), timeout=15)
    c.row_factory = sqlite3.Row
    return c


def baseline():
    """Shu paytgacha bo'lgan xabarlar yuborilmaydi (dublikat bo'lmasin)."""
    if BASE.exists():
        try:
            return int(BASE.read_text().strip() or 0)
        except Exception:
            pass
    c = con()
    m = int(c.execute('SELECT COALESCE(MAX(id),0) m FROM xabarlar').fetchone()['m'])
    c.close()
    BASE.write_text(str(m))
    return m


def save_in(peer, name, text, dt):
    c = con()
    s = c.execute('SELECT id FROM suhbatlar WHERE firma_id=? AND tashqi_id=?',
                  (FIRMA, str(peer))).fetchone()
    if s:
        sid = s['id']
        c.execute('UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, '
                  'oqilmagan=COALESCE(oqilmagan,0)+1 WHERE id=?',
                  (text[:300], dt, sid))
    else:
        cur = c.execute('INSERT INTO suhbatlar (firma_id, kanal, tashqi_id, ism, '
                        'oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan) '
                        'VALUES (?,?,?,?,?,?,?,1,?)',
                        (FIRMA, 'telegram', str(peer), name, text[:300], dt, dt, dt))
        sid = cur.lastrowid
    c.execute('INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) '
              'VALUES (?,?,?,?,1,?,?)',
              (FIRMA, sid, 'mijoz', text[:2000], dt, 'telegram'))
    c.commit()
    c.close()


async def sender(client):
    base = baseline()
    print(f'OUTBOX tayyor, boshlangich id: {base}', flush=True)
    while True:
        try:
            c = con()
            rows = c.execute(
                "SELECT x.id, x.matn, s.tashqi_id FROM xabarlar x "
                "JOIN suhbatlar s ON s.id = x.suhbat_id "
                "WHERE x.firma_id=? AND x.id>? AND x.kim IN ('bot','xodim') "
                "AND COALESCE(x.yuborilgan,0)<>2 AND TRIM(COALESCE(x.matn,''))<>'' "
                "ORDER BY x.id LIMIT 20", (FIRMA, base)).fetchall()
            for r in rows:
                try:
                    await client.send_message(int(r['tashqi_id']), r['matn'])
                    print('YUBORILDI ->', r['tashqi_id'], r['matn'][:40], flush=True)
                    await asyncio.sleep(1.2)
                except Exception as e:
                    print('XATO yuborish', r['id'], e, flush=True)
                c.execute('UPDATE xabarlar SET yuborilgan=2 WHERE id=?', (r['id'],))
                base = int(r['id'])
                BASE.write_text(str(base))
                c.commit()
            c.close()
        except Exception as e:
            print('XATO outbox:', e, flush=True)
        await asyncio.sleep(2)


async def main():
    from telethon import TelegramClient, events

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        raise SystemExit('XATO: .env da TG_API_ID / TG_API_HASH yoq')

    client = TelegramClient(str(SESS / f'{FIRMA}_{USER}'), api_id, api_hash)
    await client.connect()
    if not await client.is_user_authorized():
        raise SystemExit('XATO: avval login qiling: ubot.py login')
    me = await client.get_me()
    print(f'BRIDGE ishga tushdi: {me.first_name} (@{me.username}) id={me.id}', flush=True)

    @client.on(events.NewMessage(incoming=True))
    async def _handler(event):
        try:
            if not event.is_private:
                return
            txt = (event.message.message or '').strip()
            if not txt:
                return
            who = await event.get_sender()
            name = ' '.join(filter(None, [getattr(who, 'first_name', None),
                                          getattr(who, 'last_name', None)]))
            if not name:
                name = getattr(who, 'username', '') or str(event.chat_id)
            save_in(event.chat_id, name, txt, now())
            print('KELDI <-', name, txt[:40], flush=True)
        except Exception as e:
            print('XATO kirish:', e, flush=True)

    await asyncio.gather(sender(client), client.run_until_disconnected())


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
