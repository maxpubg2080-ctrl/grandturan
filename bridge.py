#!/usr/bin/env python3
"""Grand Turan CRM <-> Telegram bridge (ko'p akkauntli, qat'iy izolyatsiyali userbot).

  sessions/ ichidagi HAR BIR {firma}_{user}.session uchun alohida klient:
    - firma = 0 -> Platform Owner (ega, users.firma_id IS NULL)
    - CRM da yozilgan xabar -> FAQAT o'sha xodimning o'z akkauntidan mijozga ketadi
    - Mijoz javobi -> FAQAT o'sha xodimning o'z suhbatlariga (masul_id + tg_phone) tushadi
    - Telegram xizmat xabarlari (777000 login kod), botlar va o'z-o'ziga yozilgan chatlar saqlanmaydi
Token sarfi: 0.
"""
import asyncio
import json
import re
import sqlite3
import uuid
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
SESS = HERE / 'sessions'
CHAT_MEDIA_DIR = HERE / 'data' / 'uploads' / 'chat'
ZONE = ZoneInfo('Asia/Tashkent')
SERVICE_PEERS = {777000, 42777}
MAX_MEDIA_BYTES = 20 * 1024 * 1024
ALLOWED_MEDIA_EXT = {
    '.jpg', '.jpeg', '.png', '.webp', '.gif',
    '.mp4', '.mov', '.m4v', '.webm',
    '.ogg', '.opus', '.mp3', '.m4a', '.wav',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar',
}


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


def norm_phone(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    if not digits:
        return ''
    return '+' + digits


def last9(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    return digits[-9:] if len(digits) >= 9 else digits


def con():
    c = sqlite3.connect(dbp(), timeout=20)
    c.row_factory = sqlite3.Row
    return c


def ensure_tg_phone_col():
    CHAT_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    c = con()
    for sql in [
        "ALTER TABLE suhbatlar ADD COLUMN tg_phone TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN media_type TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN media_name TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN tg_msg_id INTEGER",
        "CREATE INDEX IF NOT EXISTS idx_xabarlar_tg_msg ON xabarlar(suhbat_id, tg_msg_id)",
    ]:
        try:
            c.execute(sql)
            c.commit()
        except Exception:
            pass
    c.close()


def safe_media_filename(name):
    if not name or '..' in name or '/' in name or '\\' in name:
        return False
    return bool(re.match(r'^[a-zA-Z0-9._-]+$', name))


def sessions():
    out = []
    if not SESS.exists():
        return out
    for p in sorted(SESS.glob('*.session')):
        m = re.match(r'^(\d+)_(\d+)$', p.stem)
        if m:
            out.append((int(m.group(1)), int(m.group(2))))
    return out


def base_fayl(firma, user):
    return HERE / f'outbox_base_{firma}_{user}.txt'


def baseline(firma, user):
    f = base_fayl(firma, user)
    if f.exists():
        try:
            return int(f.read_text().strip() or 0)
        except Exception:
            pass
    c = con()
    if firma == 0:
        m = int(c.execute(
            'SELECT COALESCE(MAX(x.id),0) m FROM xabarlar x '
            'JOIN suhbatlar s ON s.id = x.suhbat_id WHERE s.masul_id=?',
            (user,)
        ).fetchone()['m'])
    else:
        m = int(c.execute(
            'SELECT COALESCE(MAX(x.id),0) m FROM xabarlar x '
            'JOIN suhbatlar s ON s.id = x.suhbat_id WHERE s.firma_id=? AND s.masul_id=?',
            (firma, user)
        ).fetchone()['m'])
    c.close()
    f.write_text(str(m))
    return m


def find_or_create_suhbat(c, firma, user, tg_phone, peer, name, text, dt, is_outgoing=False):
    """Strict per-user lookup deduplicated by (masul_id, tashqi_id, kanal='tg') so a peer never splits into 2 rows."""
    s = c.execute(
        "SELECT id, oqilmagan FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
        (user, str(peer))
    ).fetchone()
    if s:
        sid = s['id']
        if is_outgoing:
            c.execute(
                "UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, tg_phone=?, oqilmagan=0 WHERE id=? AND masul_id=?",
                (text[:300], dt, tg_phone, sid, user)
            )
        else:
            c.execute(
                "UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=?, tg_phone=?, "
                "oqilmagan=COALESCE(oqilmagan,0)+1 WHERE id=? AND masul_id=?",
                (text[:300], dt, tg_phone, sid, user)
            )
        return sid
    store_firma = firma
    if firma == 0:
        row = c.execute('SELECT COALESCE(firma_id, 0) fid FROM users WHERE id=?', (user,)).fetchone()
        store_firma = int(row['fid']) if row else 0
    cur = c.execute(
        "INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, "
        "oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, tg_phone, yaratilgan) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (store_firma, user, 'tg', str(peer), name, text[:300], dt, dt, 0 if is_outgoing else 1, tg_phone, dt)
    )
    return cur.lastrowid


def save_msg(firma, user, tg_phone, peer, name, text, dt, fayl_yol='', media_type='', media_name='', is_outgoing=False, tg_msg_id=None):
    if int(peer) in SERVICE_PEERS:
        return
    c = con()
    # Deduplicate by tg_msg_id first (handles outgoing echo from CRM-sent messages & reconnect replays)
    existing_chat = c.execute(
        "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
        (user, str(peer))
    ).fetchone()
    if existing_chat and tg_msg_id is not None:
        dup = c.execute(
            "SELECT id FROM xabarlar WHERE suhbat_id=? AND tg_msg_id=? LIMIT 1",
            (existing_chat['id'], int(tg_msg_id))
        ).fetchone()
        if dup:
            c.close()
            return
        # Fallback echo guard for CRM-sent messages currently in flight before sender() writes tg_msg_id
        if is_outgoing:
            recent = c.execute(
                "SELECT id FROM xabarlar WHERE suhbat_id=? AND kim='xodim' AND tg_msg_id IS NULL "
                "AND yuborilgan IN (0, 2) AND matn=? ORDER BY id DESC LIMIT 1",
                (existing_chat['id'], text[:2000])
            ).fetchone()
            if recent:
                c.execute(
                    "UPDATE xabarlar SET tg_msg_id=?, yuborilgan=2 WHERE id=?",
                    (int(tg_msg_id), recent['id'])
                )
                c.execute(
                    "UPDATE suhbatlar SET oqilmagan=0, oxirgi_matn=?, oxirgi_vaqt=? WHERE id=?",
                    (text[:300], dt, existing_chat['id'])
                )
                c.commit()
                c.close()
                return

    sid = find_or_create_suhbat(c, firma, user, tg_phone, peer, name, text, dt, is_outgoing=is_outgoing)
    msg_firma = firma
    if firma == 0:
        row = c.execute('SELECT COALESCE(firma_id, 0) fid FROM users WHERE id=?', (user,)).fetchone()
        msg_firma = int(row['fid']) if row else 0
    kim = 'xodim' if is_outgoing else 'mijoz'
    yub = 2 if is_outgoing else 1
    c.execute(
        "INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal, fayl_yol, media_type, media_name, tg_msg_id) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (
            msg_firma, sid, kim, text[:2000], yub, dt, 'tg',
            fayl_yol or '', media_type or '', (media_name or '')[:120],
            int(tg_msg_id) if tg_msg_id is not None else None,
        )
    )
    c.commit()
    c.close()


def save_in(firma, user, tg_phone, peer, name, text, dt, fayl_yol='', media_type='', media_name='', tg_msg_id=None):
    save_msg(firma, user, tg_phone, peer, name, text, dt, fayl_yol, media_type, media_name, is_outgoing=False, tg_msg_id=tg_msg_id)


async def sender(firma, user, cl, bases):
    key = (firma, user)
    while True:
        try:
            c = con()
            if firma == 0:
                rows = c.execute(
                    "SELECT x.id, x.matn, x.fayl_yol, x.media_type, x.media_name, s.tashqi_id, s.masul_id "
                    "FROM xabarlar x JOIN suhbatlar s ON s.id = x.suhbat_id "
                    "WHERE s.masul_id=? AND s.kanal='tg' "
                    "AND x.kim = 'xodim' "
                    "AND COALESCE(x.yuborilgan,0) = 0 "
                    "AND (TRIM(COALESCE(x.matn,''))<>'' OR TRIM(COALESCE(x.fayl_yol,''))<>'') "
                    "ORDER BY x.id LIMIT 20",
                    (user,)
                ).fetchall()
            else:
                rows = c.execute(
                    "SELECT x.id, x.matn, x.fayl_yol, x.media_type, x.media_name, s.tashqi_id, s.masul_id "
                    "FROM xabarlar x JOIN suhbatlar s ON s.id = x.suhbat_id "
                    "WHERE s.firma_id=? AND s.masul_id=? AND s.kanal='tg' "
                    "AND x.kim = 'xodim' "
                    "AND COALESCE(x.yuborilgan,0) = 0 "
                    "AND (TRIM(COALESCE(x.matn,''))<>'' OR TRIM(COALESCE(x.fayl_yol,''))<>'') "
                    "ORDER BY x.id LIMIT 20",
                    (firma, user)
                ).fetchall()
            for r in rows:
                peer_raw = str(r['tashqi_id'] or '').strip()
                # Skip non-numeric external IDs (e.g. bot workbench messages)
                if not re.match(r'^-?\d+$', peer_raw):
                    c.execute('UPDATE xabarlar SET yuborilgan=2 WHERE id=?', (r['id'],))
                    bases[key] = int(r['id'])
                    base_fayl(firma, user).write_text(str(bases[key]))
                    c.commit()
                    continue
                try:
                    fayl_yol = str(r['fayl_yol'] or '').strip()
                    media_type = str(r['media_type'] or '').strip()
                    raw_text = str(r['matn'] or '').strip()
                    # Strictly send ONLY from this exact user's own session (no cross-user fallback!)
                    if fayl_yol and safe_media_filename(fayl_yol):
                        fpath = (CHAT_MEDIA_DIR / fayl_yol).resolve()
                        if fpath.is_file() and CHAT_MEDIA_DIR.resolve() in fpath.parents:
                            fallback_labels = {'[Rasm]', '[Ovozli xabar]', '[Video]', '[Fayl]'}
                            caption = '' if (raw_text in fallback_labels or raw_text.startswith('[Fayl: ')) else raw_text
                            sent = await cl.send_file(
                                int(peer_raw),
                                str(fpath),
                                caption=caption or None,
                                voice_note=(media_type == 'voice'),
                            )
                            sent_id = getattr(sent, 'id', None)
                            print(f'[{firma}/{user}] MEDIA YUBORILDI ->', peer_raw, media_type, fayl_yol, flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                        elif raw_text and raw_text not in {'[Rasm]', '[Ovozli xabar]', '[Video]', '[Fayl]'} and not raw_text.startswith('[Fayl: '):
                            sent = await cl.send_message(int(peer_raw), raw_text)
                            sent_id = getattr(sent, 'id', None)
                            print(f'[{firma}/{user}] YUBORILDI ->', peer_raw, raw_text[:40], flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                        else:
                            print(f'[{firma}/{user}] XATO media topilmadi:', fayl_yol, flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                    elif raw_text:
                        sent = await cl.send_message(int(peer_raw), raw_text)
                        sent_id = getattr(sent, 'id', None)
                        print(f'[{firma}/{user}] YUBORILDI ->', peer_raw, raw_text[:40], flush=True)
                        c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                    else:
                        c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                    await asyncio.sleep(0.4)
                except Exception as e:
                    print(f'[{firma}/{user}] XATO yuborish', r['id'], e, flush=True)
                    c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                bases[key] = int(r['id'])
                base_fayl(firma, user).write_text(str(bases[key]))
                c.commit()
            c.close()
        except Exception as e:
            print(f'[{firma}/{user}] XATO outbox:', e, flush=True)
        await asyncio.sleep(3)


async def main():
    from telethon import TelegramClient, events

    ensure_tg_phone_col()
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
    seen_phones = {}
    for firma, user in juftlar:
        cl = TelegramClient(str(SESS / f'{firma}_{user}'), api_id, api_hash)
        await cl.connect()
        if not await cl.is_user_authorized():
            print(f'[{firma}/{user}] sessiya yaroqsiz — otkazib yuborildi', flush=True)
            continue
        me = await cl.get_me()
        my_phone = norm_phone(getattr(me, 'phone', ''))
        p9 = last9(my_phone)

        # Persist real authenticated session metadata so CRM web UI can audit mismatches
        try:
            (SESS / f'{firma}_{user}.json').write_text(
                json.dumps({
                    'tg_user_id': me.id,
                    'name': me.first_name or '',
                    'username': getattr(me, 'username', '') or '',
                    'phone': my_phone,
                    'firma_id': firma,
                    'user_id': user,
                    'updated_at': now(),
                }, ensure_ascii=False),
                encoding='utf-8'
            )
        except Exception:
            pass

        # Guard 1: never allow the same Telegram phone in two different CRM user sessions
        if len(p9) >= 9 and p9 in seen_phones:
            prev_key = seen_phones[p9]
            print(f'[{firma}/{user}] XATO: TELEFON TAKROR ({my_phone}) — allaqachon {prev_key} ga ulangan! Bloklandi.', flush=True)
            await cl.disconnect()
            continue

        # Guard 2: verify against CRM user's saved telegram_raqam & other users before syncing!
        skip_mismatch = False
        try:
            c = con()
            u_row = c.execute(
                "SELECT id, login, telegram_raqam, telefon FROM users WHERE id=?", (user,)
            ).fetchone()
            if not u_row:
                print(f'[{firma}/{user}] XATO: user ID {user} bazada topilmadi! Bloklandi.', flush=True)
                skip_mismatch = True
            else:
                saved_p9 = last9(u_row['telegram_raqam'])
                if len(p9) >= 9 and len(saved_p9) >= 9 and saved_p9 != p9:
                    print(
                        f"[{firma}/{user}] XATO: TELEFON MOS EMAS! "
                        f"CRM ({u_row['login']}): {u_row['telegram_raqam']} != Sessiya: {my_phone}. "
                        f"Noto'g'ri chat tushmasligi uchun BLOKLANDI!",
                        flush=True
                    )
                    skip_mismatch = True
                elif len(p9) >= 9:
                    others = c.execute(
                        "SELECT id, login, telegram_raqam, telefon FROM users WHERE id != ?", (user,)
                    ).fetchall()
                    conflict = next(
                        (o for o in others if last9(o['telegram_raqam']) == p9 or last9(o['telefon']) == p9),
                        None
                    )
                    if conflict:
                        print(
                            f"[{firma}/{user}] XATO: Bu raqam ({my_phone}) boshqa akkauntga tegishli: "
                            f"{conflict['login']} (ID {conflict['id']}). BLOKLANDI!",
                            flush=True
                        )
                        skip_mismatch = True
                    elif not saved_p9:
                        c.execute("UPDATE users SET telegram_raqam=? WHERE id=?", (my_phone, user))
                        c.commit()
            c.close()
        except Exception as e:
            print(f'[{firma}/{user}] XATO tekshiruv:', e, flush=True)
            skip_mismatch = True

        if skip_mismatch:
            await cl.disconnect()
            continue

        if len(p9) >= 9:
            seen_phones[p9] = f'{firma}/{user}'
        clients[(firma, user)] = cl
        print(f'[{firma}/{user}] ulandi: {me.first_name} (@{me.username}) tel:{my_phone}', flush=True)

        def make_handlers(f, u, ph, my_uid):
            async def _on_new(event):
                try:
                    if not event.is_private:
                        return
                    peer_id = int(event.chat_id)
                    if peer_id in SERVICE_PEERS or peer_id == int(my_uid):
                        return
                    msg = event.message
                    is_out = bool(getattr(msg, 'out', False))
                    chat = await event.get_chat()
                    if getattr(chat, 'bot', False) or getattr(chat, 'is_self', False):
                        return

                    txt = (msg.message or '').strip()
                    fayl_yol = ''
                    media_type = ''
                    media_name = ''
                    ext = '.bin'

                    if getattr(msg, 'photo', None):
                        media_type = 'image'
                        ext = '.jpg'
                        media_name = f'photo{ext}'
                    elif getattr(msg, 'voice', None):
                        media_type = 'voice'
                        ext = '.ogg'
                        media_name = f'voice{ext}'
                    elif getattr(msg, 'video', None):
                        media_type = 'file'
                        orig = getattr(getattr(msg, 'file', None), 'name', '') or ''
                        raw_ext = Path(orig).suffix.lower()
                        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp4'
                        media_name = orig or f'video{ext}'
                    elif getattr(msg, 'audio', None):
                        media_type = 'voice'
                        orig = getattr(getattr(msg, 'file', None), 'name', '') or ''
                        raw_ext = Path(orig).suffix.lower()
                        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp3'
                        media_name = orig or f'audio{ext}'
                    elif getattr(msg, 'document', None):
                        orig = getattr(getattr(msg, 'file', None), 'name', '') or ''
                        raw_ext = Path(orig).suffix.lower()
                        f_mime = (getattr(getattr(msg, 'file', None), 'mime_type', '') or '').lower()
                        if f_mime.startswith('image/'):
                            media_type = 'image'
                            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.jpg'
                        elif f_mime.startswith('audio/'):
                            media_type = 'voice'
                            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.ogg'
                        else:
                            media_type = 'file'
                            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.bin'
                        media_name = orig or f'file{ext}'

                    if media_type:
                        file_size = getattr(getattr(msg, 'file', None), 'size', 0) or 0
                        if file_size <= MAX_MEDIA_BYTES:
                            try:
                                CHAT_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
                                ext_safe = ext if ext in ALLOWED_MEDIA_EXT else '.bin'
                                if ext_safe != '.bin':
                                    fname = f'{uuid.uuid4().hex}{ext_safe}'
                                    dest = CHAT_MEDIA_DIR / fname
                                    saved = await msg.download_media(file=str(dest))
                                    if saved and Path(saved).is_file():
                                        fayl_yol = Path(saved).name
                            except Exception as dl_err:
                                print(f'[{f}/{u}] XATO media yuklab olish:', dl_err, flush=True)
                        else:
                            media_name = f'{media_name} (>20MB)'

                    if not txt:
                        if media_type == 'image':
                            txt = '[Rasm]'
                        elif media_type == 'voice':
                            txt = '[Ovozli xabar]'
                        elif media_type == 'file':
                            txt = f'[Fayl: {media_name}]' if media_name else '[Fayl]'
                        else:
                            return

                    # Peer display name (always use chat peer, NOT sender, so outgoing messages stay inside client's thread)
                    name = ' '.join(filter(None, [getattr(chat, 'first_name', None),
                                                  getattr(chat, 'last_name', None)]))
                    if not name:
                        name = getattr(chat, 'username', '') or str(peer_id)
                    save_msg(
                        f, u, ph, peer_id, name, txt, now(),
                        fayl_yol, media_type, media_name,
                        is_outgoing=is_out,
                        tg_msg_id=getattr(msg, 'id', None),
                    )
                    tag = 'CHIQDI ->' if is_out else 'KELDI <-'
                    print(f'[{f}/{u}] {tag}', name, media_type or 'text', txt[:40], flush=True)
                except Exception as e:
                    print(f'[{f}/{u}] XATO sync:', e, flush=True)

            async def _on_edit(event):
                try:
                    if not event.is_private:
                        return
                    peer_id = int(event.chat_id)
                    msg = event.message
                    mid = getattr(msg, 'id', None)
                    txt = (msg.message or '').strip()
                    if not mid or not txt:
                        return
                    c = con()
                    chat = c.execute(
                        "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                        (u, str(peer_id))
                    ).fetchone()
                    if chat:
                        c.execute(
                            "UPDATE xabarlar SET matn=? WHERE suhbat_id=? AND tg_msg_id=?",
                            (txt[:2000], chat['id'], int(mid))
                        )
                        c.commit()
                    c.close()
                except Exception:
                    pass

            async def _on_read(event):
                try:
                    if not event.is_private:
                        return
                    # When owner reads incoming messages on phone/desktop, clear unread counter in CRM too
                    if getattr(event, 'inbox', False):
                        peer_id = int(event.chat_id)
                        c = con()
                        c.execute(
                            "UPDATE suhbatlar SET oqilmagan=0 WHERE masul_id=? AND tashqi_id=? AND kanal='tg'",
                            (u, str(peer_id))
                        )
                        c.commit()
                        c.close()
                except Exception:
                    pass

            async def _on_delete(event):
                try:
                    mids = [int(x) for x in (getattr(event, 'deleted_ids', None) or [])]
                    if not mids:
                        return
                    c = con()
                    ph_marks = ','.join(['?'] * len(mids))
                    if getattr(event, 'chat_id', None):
                        peer_id = int(event.chat_id)
                        chat = c.execute(
                            "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                            (u, str(peer_id))
                        ).fetchone()
                        if chat:
                            c.execute(
                                f"DELETE FROM xabarlar WHERE suhbat_id=? AND tg_msg_id IN ({ph_marks})",
                                [chat['id'], *mids]
                            )
                            c.commit()
                    c.close()
                except Exception:
                    pass

            return _on_new, _on_edit, _on_read, _on_delete

        h_new, h_edit, h_read, h_del = make_handlers(firma, user, my_phone, me.id)
        cl.add_event_handler(h_new, events.NewMessage())
        cl.add_event_handler(h_edit, events.MessageEdited())
        cl.add_event_handler(h_read, events.MessageRead())
        cl.add_event_handler(h_del, events.MessageDeleted())

    if not clients:
        raise SystemExit('XATO: hech bir sessiya ishlamadi')

    for (firma, user), cl in clients.items():
        bases[(firma, user)] = baseline(firma, user)
        tasks.append(asyncio.create_task(sender(firma, user, cl, bases)))

    print('BRIDGE tayyor. akkauntlar:', len(clients), flush=True)
    await asyncio.gather(*tasks, *(c.run_until_disconnected() for c in clients.values()))


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
