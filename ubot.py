import asyncio
import datetime
import json
import re
import sqlite3
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
DB = ROOT.parent / 'data' / 'gtcrm.db' if (ROOT.parent / 'data' / 'gtcrm.db').exists() else ROOT / 'data' / 'gtcrm.db'
SESS = ROOT / 'sessions'
SESS.mkdir(exist_ok=True)
ZONE = ZoneInfo('Asia/Tashkent')
SERVICE_PEERS = {777000, 42777}


def env(key, default=''):
    for p in [ROOT / '.env', ROOT.parent / '.env']:
        if p.exists():
            for line in p.read_text(encoding='utf-8', errors='ignore').splitlines():
                line = line.strip()
                if line.startswith(key + '='):
                    return line.split('=', 1)[1].strip().strip('"').strip("'")
    return default


def now():
    return datetime.datetime.now(ZONE).strftime('%Y-%m-%d %H:%M:%S')


def norm_phone(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    return ('+' + digits) if digits else ''


def last9(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    return digits[-9:] if len(digits) >= 9 else digits


def db():
    c = sqlite3.connect(str(DB), timeout=20)
    try:
        c.execute("ALTER TABLE suhbatlar ADD COLUMN tg_phone TEXT DEFAULT ''")
        c.commit()
    except Exception:
        pass
    return c


def tg_send(token, chat_id, text):
    import urllib.request
    data = json.dumps({'chat_id': chat_id, 'text': text[:4000]}).encode()
    req = urllib.request.Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=data, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode()).get('ok', False)
    except Exception as e:
        print('send error', e)
        return False


def save_conv(con, firma_id, masul_id, tg_phone, peer_id, name, msgs):
    if int(peer_id) in SERVICE_PEERS:
        return None
    cur = con.cursor()
    # Strict per-user isolation: match BOTH (masul_id, tashqi_id)
    if firma_id == 0:
        row = cur.execute(
            "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg'",
            (masul_id, str(peer_id))).fetchone()
    else:
        row = cur.execute(
            "SELECT id FROM suhbatlar WHERE firma_id=? AND masul_id=? AND tashqi_id=? AND kanal='tg'",
            (firma_id, masul_id, str(peer_id))).fetchone()
    last = msgs[-1] if msgs else None
    last_text = (last[1] or '')[:200] if last else ''
    last_out = last[2] if last else 1
    last_dt = last[0] or now()
    if row:
        sid = row[0]
        cur.execute(
            "UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, oqilmagan=?, tg_phone=? "
            "WHERE id=? AND masul_id=?",
            (last_text, last_dt, 0 if last_out else 1, tg_phone, sid, masul_id))
    else:
        store_firma = firma_id
        if firma_id == 0:
            ur = cur.execute('SELECT COALESCE(firma_id, 0) FROM users WHERE id=?', (masul_id,)).fetchone()
            store_firma = int(ur[0]) if ur else 0
        cur.execute(
            """INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism,
               oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, tg_phone, yaratilgan)
               VALUES (?,?, 'tg', ?,?,?,?,?,?,?,?)""",
            (store_firma, masul_id, str(peer_id), name, last_text, last_dt, last_dt,
             0 if last_out else 1, tg_phone, now()))
        sid = cur.lastrowid
    msg_firma = firma_id
    if firma_id == 0:
        ur = cur.execute('SELECT COALESCE(firma_id, 0) FROM users WHERE id=?', (masul_id,)).fetchone()
        msg_firma = int(ur[0]) if ur else 0
    for dt, text, out in msgs:
        if not text:
            continue
        exists = cur.execute(
            "SELECT 1 FROM xabarlar WHERE suhbat_id=? AND matn=? AND vaqt=?",
            (sid, text[:2000], dt)).fetchone()
        if exists:
            continue
        cur.execute(
            """INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal)
               VALUES (?,?,?,?,?,?, 'tg')""",
            (msg_firma, sid, 'xodim' if out else 'mijoz', text[:2000], 2 if out else 1, dt))
    con.commit()
    return sid


async def cmd_login(firma_id, user_id):
    from telethon import TelegramClient
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        print('XATO: .env da TG_API_ID / TG_API_HASH yoq. my.telegram.org dan oling.')
        return
    raw_phone = input('Telefon (+998...): ').strip()
    digits = re.sub(r'\D', '', raw_phone)
    if len(digits) == 9:
        phone = '+998' + digits
    elif digits.startswith('998') and len(digits) == 12:
        phone = '+' + digits
    elif digits:
        phone = '+' + digits
    else:
        print('XATO: Telefon raqami noto‘g‘ri.')
        return
    print(f'Ulanayotgan raqam: {phone}')
    client = TelegramClient(str(SESS / f'{firma_id}_{user_id}'), api_id, api_hash)
    await client.start(phone=phone)
    me = await client.get_me()
    real_phone = norm_phone(getattr(me, 'phone', '') or phone)
    p9 = last9(real_phone)

    # Save session metadata + sync users.telegram_raqam safely (prevent duplicates across accounts)
    con = db()
    conflict = None
    if len(p9) >= 9:
        others = con.execute("SELECT id, login, telegram_raqam, telefon FROM users WHERE id != ?", (user_id,)).fetchall()
        for o in others:
            if last9(o[2]) == p9 or last9(o[3]) == p9:
                conflict = o
                break
    if conflict:
        print(f'OGOHLANTIRISH: Bu raqam ({real_phone}) allaqachon boshqa akkauntga boglangan: {conflict[1]} (ID {conflict[0]})!')
        await client.disconnect()
        con.close()
        sess_file = SESS / f'{firma_id}_{user_id}.session'
        if sess_file.exists() and not (SESS / f'{firma_id}_{user_id}.json').exists():
            try:
                sess_file.unlink()
            except Exception:
                pass
        sys.exit(1)

    con.execute("UPDATE users SET telegram_raqam=? WHERE id=?", (real_phone, user_id))
    con.commit()
    con.close()

    print('OK ulandi:', me.first_name, '@' + (me.username or ''), 'tel:', real_phone, 'id:', me.id)
    (SESS / f'{firma_id}_{user_id}.json').write_text(
        json.dumps({'tg_user_id': me.id, 'name': me.first_name or '', 'phone': real_phone})
    )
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
    me = await client.get_me()
    my_phone = norm_phone(getattr(me, 'phone', ''))
    p9 = last9(my_phone)
    con = db()
    u_row = con.execute("SELECT id, login, telegram_raqam FROM users WHERE id=?", (user_id,)).fetchone()
    if not u_row:
        print(f'XATO: user ID {user_id} bazada topilmadi.')
        await client.disconnect()
        con.close()
        return
    saved_p9 = last9(u_row[2])
    if len(p9) >= 9 and len(saved_p9) >= 9 and saved_p9 != p9:
        print(f'XATO: TELEFON MOS EMAS! CRM ({u_row[1]}): {u_row[2]} != Sessiya: {my_phone}. Sinxronlash bloklandi!')
        await client.disconnect()
        con.close()
        return
    n = 0
    async for d in client.iter_dialogs(limit=200):
        if not d.is_user:
            continue
        ent = d.entity
        if getattr(ent, 'id', 0) in SERVICE_PEERS or getattr(ent, 'id', 0) == me.id:
            continue
        if getattr(ent, 'bot', False):
            continue
        name = ' '.join(filter(None, [getattr(ent, 'first_name', None), getattr(ent, 'last_name', None)])) or getattr(ent, 'title', '') or str(ent.id)
        buf = []
        async for m in client.iter_messages(ent, limit=msgs):
            if m.date:
                dt = m.date.astimezone(ZONE).strftime('%Y-%m-%d %H:%M:%S')
            else:
                dt = now()
            buf.append((dt, m.message or '', 1 if m.out else 0))
        buf.reverse()
        if buf:
            save_conv(con, firma_id, user_id, my_phone, ent.id, name, buf)
            n += 1
        await asyncio.sleep(0.5)
        if n >= limit:
            break
    con.close()
    await client.disconnect()
    print(f'OK: {n} ta shaxsiy suhbat ({my_phone}) CRM ga yozildi.')


async def cmd_send(firma_id, user_id, peer, text):
    from telethon import TelegramClient
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    client = TelegramClient(str(SESS / f'{firma_id}_{user_id}'), api_id, api_hash)
    await client.connect()
    if not await client.is_user_authorized():
        print('XATO: avval login qiling')
        return
    await client.send_message(int(peer), text)
    await client.disconnect()
    print('OK yuborildi')


def cmd_digest(firma_id):
    """Har bir xodimga FAQAT O'ZINING javobsiz chatlarini yuboradi (izolyatsiyalangan)."""
    con = db()
    token_row = con.execute('SELECT bot_token FROM firmalar WHERE id=?', (firma_id,)).fetchone()
    token = token_row[0] if token_row and token_row[0] else env('BOT_TOKEN', '')
    if not token:
        print('XATO: bot_token topilmadi.')
        con.close()
        return

    users = con.execute(
        "SELECT id, ism, tg_chat FROM users WHERE firma_id=? AND tg_chat!=''",
        (firma_id,)
    ).fetchall()
    for uid, ism, tg_chat in users:
        rows = con.execute(
            """SELECT s.ism, s.oxirgi_matn, s.oxirgi_vaqt FROM suhbatlar s
               WHERE s.firma_id=? AND s.masul_id=? AND s.oqilmagan>0
               ORDER BY s.oxirgi_vaqt DESC LIMIT 15""",
            (firma_id, uid)
        ).fetchall()
        if not rows:
            continue
        lines = [f'{i+1}) {r[0]} — {r[2]}\n   {(r[1] or "")[:60]}' for i, r in enumerate(rows)]
        text = f'⏳ {ism}, {len(rows)} ta javobsiz mijozingiz:\n\n' + '\n'.join(lines)
        ok = tg_send(token, tg_chat, text)
        print(f'{ism}: {"yuborildi" if ok else "xato"} ({len(rows)} chat)')
    con.close()


def main():
    import os
    if len(sys.argv) < 2:
        print('buyruqlar: login | sync | digest | send <peer_id> "matn"')
        return
    cmd = sys.argv[1]
    raw_firma = os.environ.get('UB_FIRMA', '').strip()
    raw_user = os.environ.get('UB_USER', '').strip()
    if cmd == 'digest':
        firma = int(raw_firma or env('UB_FIRMA', '') or '1')
        cmd_digest(firma)
        return
    if raw_firma == '':
        raw_firma = env('UB_FIRMA', '').strip()
    if raw_user == '':
        raw_user = env('UB_USER', '').strip()
    if raw_firma == '' or raw_user == '':
        print('XATO: UB_FIRMA va UB_USER korsatilmagan. Xavfsizlik uchun: bash ulash.sh dan foydalaning!')
        return
    firma = int(raw_firma)
    user = int(raw_user)
    if cmd == 'login':
        asyncio.run(cmd_login(firma, user))
    elif cmd == 'sync':
        asyncio.run(cmd_sync(firma, user))
    elif cmd == 'send':
        asyncio.run(cmd_send(firma, user, sys.argv[2], sys.argv[3]))
    else:
        print('nomalum buyruq')


if __name__ == '__main__':
    main()
