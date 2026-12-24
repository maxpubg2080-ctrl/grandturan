import asyncio, json, os, re, sqlite3, sys, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT.parent / 'data' / 'gtcrm.db' if (ROOT.parent / 'data' / 'gtcrm.db').exists() else ROOT / 'data' / 'gtcrm.db'
SESS = ROOT / 'sessions'
SESS.mkdir(exist_ok=True)


def env(key, default=''):
    p = ROOT.parent / '.env'
    if not p.exists():
        p = ROOT / '.env'
    if p.exists():
        for line in p.read_text(errors='ignore').splitlines():
            if line.startswith(key + '='):
                return line.split('=', 1)[1].strip()
    return default


def now():
    return datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def db():
    return sqlite3.connect(str(DB))


def tg_send(token, chat_id, text):
    import urllib.request
    data = json.dumps({'chat_id': chat_id, 'text': text}).encode()
    req = urllib.request.Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=data, headers={'Content-Type': 'application/json'})
    try:
        urllib.request.urlopen(req, timeout=20)
    except Exception as e:
        print('send error', e)


def save_conv(con, firma_id, masul_id, peer_id, name, msgs):
    cur = con.cursor()
    row = cur.execute(
        "SELECT id FROM suhbatlar WHERE firma_id=? AND tashqi_id=? AND kanal='tg'",
        (firma_id, str(peer_id))).fetchone()
    last = msgs[-1] if msgs else None
    last_text = (last[1] or '')[:200] if last else ''
    last_out = last[2] if last else 1
    last_dt = last[0] or now()
    if row:
        sid = row[0]
        cur.execute("UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, oqilmagan=? WHERE id=?",
                    (last_text, last_dt, 0 if last_out else 1, sid))
    else:
        cur.execute("""INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism,
                       oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, yaratilgan)
                       VALUES (?,?, 'tg', ?,?,?,?,?,?,?)""",
                    (firma_id, masul_id, str(peer_id), name, last_text, last_dt, last_dt,
                     0 if last_out else 1, now()))
        sid = cur.lastrowid
    for dt, text, out in msgs:
        if not text:
            continue
        exists = cur.execute("SELECT 1 FROM xabarlar WHERE firma_id=? AND suhbat_id=? AND matn=? AND vaqt=?",
                             (firma_id, sid, text[:2000], dt)).fetchone()
        if exists:
            continue
        cur.execute("""INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal)
                       VALUES (?,?,?,?,?,?, 'tg')""",
                    (firma_id, sid, 'bot' if out else 'mijoz', text[:2000], 1 if out else 0, dt))
    con.commit()
    return sid


async def cmd_login(firma_id, user_id):
    from telethon import TelegramClient
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        print('XATO: .env da TG_API_ID / TG_API_HASH yoq. my.telegram.org dan oling.')
        return
    phone = input('Telefon (+998...): ').strip()
    client = TelegramClient(str(SESS / f'{firma_id}_{user_id}'), api_id, api_hash)
    await client.start(phone=phone)
    me = await client.get_me()
    print('OK ulandi:', me.first_name, '@' + (me.username or ''), 'id:', me.id)
    (SESS / f'{firma_id}_{user_id}.json').write_text(json.dumps({'tg_user_id': me.id, 'name': me.first_name or ''}))
    await client.disconnect()


async def cmd_sync(firma_id, user_id, limit=40, msgs=15):
    from telethon import TelegramClient
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    client = TelegramClient(str(SESS / f'{firma_id}_{user_id}'), api_id, api_hash)
    await client.connect()
    if not await client.is_user_authorized():
        print('XATO: avval login qiling: python3 ubot.py login')
        return
    con = db()
    n = 0
    async for d in client.iter_dialogs(limit=200):
        if not d.is_user:
            continue
        ent = d.entity
        name = ' '.join(filter(None, [getattr(ent, 'first_name', None), getattr(ent, 'last_name', None)])) or getattr(ent, 'title', '') or str(ent.id)
        buf = []
        async for m in client.iter_messages(ent, limit=msgs):
            dt = m.date.strftime('%Y-%m-%d %H:%M:%S') if m.date else now()
            buf.append((dt, m.message or '', 1 if m.out else 0))
        buf.reverse()
        if buf:
            save_conv(con, firma_id, user_id, ent.id, name, buf)
            n += 1
        await asyncio.sleep(0.6)
        if n >= limit:
            break
    con.close()
    await client.disconnect()
    print(f'OK: {n} ta suhbat CRM ga yozildi.')


async def cmd_send(firma_id, user_id, peer, text):
    from telethon import TelegramClient
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    client = TelegramClient(str(SESS / f'{firma_id}_{user_id}'), api_id, api_hash)
    await client.connect()
    await client.send_message(int(peer), text)
    await client.disconnect()
    print('OK yuborildi')


def cmd_digest(firma_id):
    con = db()
    rows = con.execute("""SELECT s.ism, s.oxirgi_matn, s.oxirgi_vaqt FROM suhbatlar s
        WHERE s.firma_id=? AND s.oqilmagan>0 ORDER BY s.oxirgi_vaqt DESC LIMIT 15""", (firma_id,)).fetchall()
    token = con.execute('SELECT bot_token FROM firmalar WHERE id=?', (firma_id,)).fetchone()
    chats = con.execute("SELECT tg_chat FROM users WHERE firma_id=? AND tg_chat!=''", (firma_id,)).fetchall()
    con.close()
    if not rows:
        print('Javobsiz suhbat yoq.')
        return
    lines = [f'{i+1}) {r[0]} — {r[2]}\n   {(r[1] or "")[:60]}' for i, r in enumerate(rows)]
    text = f'⏳ {len(rows)} ta javobsiz mijoz:\n\n' + '\n'.join(lines)
    print(text)
    if token and token[0]:
        for c in chats:
            tg_send(token[0], c[0], text)


def main():
    if len(sys.argv) < 2:
        print('buyruqlar: login | sync | digest | send <peer_id> "matn"')
        return
    cmd = sys.argv[1]
    firma = int(env('UB_FIRMA', '1'))
    user = int(env('UB_USER', '1'))
    if cmd == 'login':
        asyncio.run(cmd_login(firma, user))
    elif cmd == 'sync':
        asyncio.run(cmd_sync(firma, user))
    elif cmd == 'send':
        asyncio.run(cmd_send(firma, user, sys.argv[2], sys.argv[3]))
    elif cmd == 'digest':
        cmd_digest(firma)
    else:
        print('nomalum buyruq')


if __name__ == '__main__':
    main()
