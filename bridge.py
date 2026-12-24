#!/usr/bin/env python3
"""Grand Turan CRM <-> Telegram bridge (ko'p akkauntli userbot).

  sessions/ ichidagi HAR BIR {firma}_{user}.session uchun alohida klient:
    - CRM da yozilgan xabar -> o'sha xodimning nomidan mijozga ketadi
    - Mijoz javobi -> darhol CRM bazasiga tushadi
Token sarfi: 0.
"""
import asyncio
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
SESS = HERE / 'sessions'
ZONE = ZoneInfo('Asia/Tashkent')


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


def now():
    return datetime.now(ZONE).strftime('%Y-%m-%d %H:%M:%S')


def con():
    c = sqlite3.connect(dbp(), timeout=20)
    c.row_factory = sqlite3.Row
    return c


def sessions():
    out = []
    if not SESS.exists():
        return out
    for p in sorted(SESS.glob('*.session')):
        m = re.match(r'^(\d+)_(\d+)$', p.stem)
        if m:
            out.append((int(m.group(1)), int(m.group(2))))
    return out


def base_fayl(firma):
    return HERE / f'outbox_base_{firma}.txt'


def baseline(firma):
    f = base_fayl(firma)
    if f.exists():
        try:
            return int(f.read_text().strip() or 0)
        except Exception:
            pass
    c = con()
    m = int(c.execute('SELECT COALESCE(MAX(id),0) m FROM xabarlar WHERE firma_id=?',
                      (firma,)).fetchone()['m'])
    c.close()
    f.write_text(str(m))
    return m


def save_in(firma, user, peer, name, text, dt):
    c = con()
    s = c.execute('SELECT id FROM suhbatlar WHERE firma_id=? AND tashqi_id=?',
                  (firma, str(peer))).fetchone()
    if s:
        sid = s['id']
        c.execute('UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, '
                  'oqilmagan=COALESCE(oqilmagan,0)+1 WHERE id=?', (text[:300], dt, sid))
    else:
        cur = c.execute('INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, '
                        'oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan) '
                        'VALUES (?,?,?,?,?,?,?,?,1,?)',
                        (firma, user, 'tg', str(peer), name, text[:300], dt, dt, dt))
        sid = cur.lastrowid
    c.execute('INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal) '
              'VALUES (?,?,?,?,1,?,?)', (firma, sid, 'mijoz', text[:2000], dt, 'tg'))
    c.commit()
    c.close()


async def sender(firma, clients, bases):
    while True:
        try:
            c = con()
            rows = c.execute(
                "SELECT x.id, x.matn, s.tashqi_id, s.masul_id FROM xabarlar x "
                "JOIN suhbatlar s ON s.id = x.suhbat_id "
                "WHERE x.firma_id=? AND x.id>? AND x.kim IN ('bot','xodim') "
                "AND COALESCE(x.yuborilgan,0)<>2 AND TRIM(COALESCE(x.matn,''))<>'' "
                "ORDER BY x.id LIMIT 20", (firma, bases[firma])).fetchall()
            for r in rows:
                k = clients.get((firma, r['masul_id']))
                if k is None:
                    k = next((v for (f, _), v in clients.items() if f == firma), None)
                try:
                    if k is not None:
                        await k.send_message(int(r['tashqi_id']), r['matn'])
                        print(f'[{firma}] YUBORILDI ->', r['tashqi_id'], r['matn'][:40], flush=True)
                        await asyncio.sleep(1.2)
                    c.execute('UPDATE xabarlar SET yuborilgan=2 WHERE id=?', (r['id'],))
                except Exception as e:
                    print(f'[{firma}] XATO yuborish', r['id'], e, flush=True)
                    c.execute('UPDATE xabarlar SET yuborilgan=2 WHERE id=?', (r['id'],))
                bases[firma] = int(r['id'])
                base_fayl(firma).write_text(str(bases[firma]))
                c.commit()
            c.close()
        except Exception as e:
            print('XATO outbox:', e, flush=True)
        await asyncio.sleep(3)


async def main():
    from telethon import TelegramClient, events

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        raise SystemExit('XATO: .env da TG_API_ID / TG_API_HASH yoq')

    juftlar = sessions()
    if not juftlar:
        raise SystemExit("XATO: sessions/ bo'sh. Avval: bash ulash.sh")

    clients = {}
    bases = {}
    tasks = []
    for firma, user in juftlar:
        cl = TelegramClient(str(SESS / f'{firma}_{user}'), api_id, api_hash)
        await cl.connect()
        if not await cl.is_user_authorized():
            print(f'[{firma}/{user}] sessiya yaroqsiz — otkazib yuborildi', flush=True)
            continue
        me = await cl.get_me()
        clients[(firma, user)] = cl
        print(f'[{firma}/{user}] ulandi: {me.first_name} (@{me.username})', flush=True)

        def make_handler(f, u):
            async def _h(event):
                try:
                    if not event.is_private:
                        return
                    snd = await event.get_sender()
                    if getattr(snd, 'bot', False) or getattr(snd, 'is_self', False):
                        return
                    txt = (event.message.message or '').strip()
                    if not txt:
                        return
                    name = ' '.join(filter(None, [getattr(snd, 'first_name', None),
                                                  getattr(snd, 'last_name', None)]))
                    if not name:
                        name = getattr(snd, 'username', '') or str(event.chat_id)
                    save_in(f, u, event.chat_id, name, txt, now())
                    print(f'[{f}/{u}] KELDI <-', name, txt[:40], flush=True)
                except Exception as e:
                    print('XATO kirish:', e, flush=True)
            return _h

        cl.add_event_handler(make_handler(firma, user), events.NewMessage(incoming=True))

    if not clients:
        raise SystemExit('XATO: hech bir sessiya ishlamadi')

    for firma in {f for f, _ in clients}:
        bases[firma] = baseline(firma)
        tasks.append(asyncio.create_task(sender(firma, clients, bases)))

    print('BRIDGE tayyor. akkauntlar:', len(clients), flush=True)
    await asyncio.gather(*tasks, *(c.run_until_disconnected() for c in clients.values()))


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
