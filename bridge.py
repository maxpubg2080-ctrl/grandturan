#!/usr/bin/env python3
"""Grand Turan CRM <-> Telegram bridge (ko'p akkauntli, qat'iy izolyatsiyali userbot — 1:1 sinxron).

  sessions/ ichidagi HAR BIR {firma}_{user}.session uchun alohida klient:
    - firma = 0 -> Platform Owner (ega, users.firma_id IS NULL)
    - CRM da yozilgan xabar -> FAQAT o'sha xodimning o'z akkauntidan mijozga ketadi
    - Telefondan yozilgan chiquvchi xabarlar -> CRM da shu mijoz chatida darhol ko'rinadi
    - Kiruvchi/chiquvchi/o'tkazib yuborilgan qo'ng'iroqlar (MessageActionPhoneCall) -> CRM chatda ko'rinadi
    - Ikki tomonlama o'qilganlik (CRM <-> Telegram read receipts + ✓✓ ko'k galochka)
    - Xabarlarni tahrirlash, o'chirish, javob (reply), video, rasm, ovoz va fayllar 1:1 sinxronlanadi
    - Boshlanishda so'nggi shaxsiy dialoglar va ularning tarixi + o'qilmagan soni yuklanadi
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
INITIAL_SYNC_MAX_MEDIA_BYTES = 5 * 1024 * 1024
ALLOWED_MEDIA_EXT = {
    '.jpg', '.jpeg', '.png', '.webp', '.gif',
    '.mp4', '.mov', '.m4v', '.webm',
    '.ogg', '.opus', '.mp3', '.m4a', '.wav',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar',
}
FALLBACK_LABELS = {
    '[Rasm]', '[Ovozli xabar]', '[Video]', '[Video xabar]', '[Fayl]',
    '[Stiker]', '[GIF]',
}


def is_stale_generic_label(text):
    t = str(text or '').strip()
    if not t:
        return True
    if t in {'[Rasm]', '[Video]', '[Fayl]'}:
        return True
    if t.startswith('[Fayl: ') and t.endswith(']'):
        return True
    return False


def classify_tg_media(msg):
    """Pure classification helper for Telegram message media (sticker, GIF, video note, photo, voice, video, doc)."""
    sticker = getattr(msg, 'sticker', None)
    gif = getattr(msg, 'gif', None)
    video_note = getattr(msg, 'video_note', None)
    photo = getattr(msg, 'photo', None)
    voice = getattr(msg, 'voice', None)
    video = getattr(msg, 'video', None)
    audio = getattr(msg, 'audio', None)
    document = getattr(msg, 'document', None)

    orig = getattr(getattr(msg, 'file', None), 'name', '') or ''
    raw_ext = Path(orig).suffix.lower()
    f_mime = (getattr(getattr(msg, 'file', None), 'mime_type', '') or '').lower()
    doc_attrs = getattr(document, 'attributes', None) or []

    # Check document attributes for stickers/animations/round video notes even when convenience flags are absent
    attr_names = {type(a).__name__ for a in doc_attrs}
    sticker_alt = ''
    for a in doc_attrs:
        if type(a).__name__ == 'DocumentAttributeSticker':
            sticker_alt = (getattr(a, 'alt', '') or '').strip()
            break

    if sticker or 'DocumentAttributeSticker' in attr_names or f_mime in ('application/x-tgsticker', 'application/x-bad-tgsticker'):
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.webp'
        label = f'{sticker_alt} Stiker' if sticker_alt else '[Stiker]'
        return 'sticker', ext, orig or f'sticker{ext}', label

    if gif or 'DocumentAttributeAnimated' in attr_names or f_mime == 'image/gif':
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp4'
        return 'gif', ext, orig or f'animation{ext}', '[GIF]'

    if video_note:
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp4'
        return 'video', ext, orig or f'video_note{ext}', '[Video xabar]'

    if photo:
        return 'image', '.jpg', 'photo.jpg', '[Rasm]'

    if voice:
        return 'voice', '.ogg', 'voice.ogg', '[Ovozli xabar]'

    if video:
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp4'
        return 'video', ext, orig or f'video{ext}', '[Video]'

    if audio:
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp3'
        return 'voice', ext, orig or f'audio{ext}', '[Ovozli xabar]'

    if document:
        if f_mime.startswith('image/'):
            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.jpg'
            return 'image', ext, orig or f'image{ext}', '[Rasm]'
        if f_mime.startswith('audio/'):
            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.ogg'
            return 'voice', ext, orig or f'audio{ext}', '[Ovozli xabar]'
        if f_mime.startswith('video/'):
            ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.mp4'
            return 'video', ext, orig or f'video{ext}', '[Video]'
        ext = raw_ext if raw_ext in ALLOWED_MEDIA_EXT else '.bin'
        name = orig or f'file{ext}'
        return 'file', ext, name, f'[Fayl: {name}]' if name else '[Fayl]'

    return '', '.bin', '', ''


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


def fmt_tg_dt(dt_obj):
    if dt_obj is None:
        return now()
    try:
        return dt_obj.astimezone(ZONE).strftime('%Y-%m-%d %H:%M:%S')
    except Exception:
        return now()


def fmt_call_dur(seconds):
    total = max(0, int(seconds or 0))
    if total == 0:
        return ''
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    if h > 0:
        return f'{h}:{m:02d}:{s:02d}'
    return f'{m}:{s:02d}'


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


def ensure_schema():
    CHAT_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    c = con()
    stmts = [
        "ALTER TABLE suhbatlar ADD COLUMN tg_phone TEXT DEFAULT ''",
        "ALTER TABLE suhbatlar ADD COLUMN tg_username TEXT DEFAULT ''",
        "ALTER TABLE suhbatlar ADD COLUMN tg_peer_phone TEXT DEFAULT ''",
        "ALTER TABLE suhbatlar ADD COLUMN tg_last_synced_at TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN media_type TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN media_name TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN tg_msg_id INTEGER",
        "ALTER TABLE xabarlar ADD COLUMN edited_at TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN reply_to_tg_id INTEGER",
        "ALTER TABLE xabarlar ADD COLUMN reply_preview TEXT DEFAULT ''",
        "ALTER TABLE xabarlar ADD COLUMN call_duration INTEGER DEFAULT 0",
        "ALTER TABLE xabarlar ADD COLUMN call_video INTEGER DEFAULT 0",
        "ALTER TABLE xabarlar ADD COLUMN call_status TEXT DEFAULT ''",
        """CREATE TABLE IF NOT EXISTS tg_actions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            firma_id INTEGER DEFAULT 0,
            user_id INTEGER NOT NULL,
            suhbat_id INTEGER,
            tashqi_id TEXT DEFAULT '',
            action TEXT NOT NULL,
            tg_msg_id INTEGER,
            xabar_id INTEGER,
            payload TEXT DEFAULT '',
            status TEXT DEFAULT 'pending',
            error TEXT DEFAULT '',
            created_at TEXT DEFAULT ''
        )""",
        "CREATE INDEX IF NOT EXISTS idx_xabarlar_tg_msg ON xabarlar(suhbat_id, tg_msg_id)",
        "CREATE INDEX IF NOT EXISTS idx_tg_actions_pending ON tg_actions(user_id, status, id)",
    ]
    for sql in stmts:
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


def parse_call_action(action, is_out):
    """Parse Telethon MessageActionPhoneCall into (status, duration_sec, is_video, label)."""
    if action is None or type(action).__name__ != 'MessageActionPhoneCall':
        return None
    duration = int(getattr(action, 'duration', 0) or 0)
    is_video = bool(getattr(action, 'video', False))
    reason = getattr(action, 'reason', None)
    reason_name = type(reason).__name__ if reason is not None else ''
    dur_str = fmt_call_dur(duration)
    kind = "video qo'ng'iroq" if is_video else "qo'ng'iroq"

    if duration > 0:
        status = 'outgoing' if is_out else 'incoming'
        prefix = 'Chiquvchi' if is_out else 'Kiruvchi'
        label = f"{prefix} {kind} ({dur_str})"
    elif 'Missed' in reason_name:
        status = 'missed'
        label = f"Bekor qilingan {kind}" if is_out else f"O'tkazib yuborilgan {kind}"
    elif 'Busy' in reason_name:
        status = 'busy'
        label = f"Band ({kind})"
    elif 'Disconnect' in reason_name:
        status = 'missed' if not is_out else 'declined'
        label = f"Uzilgan {kind}"
    else:
        status = 'declined'
        label = f"Rad etilgan {kind}" if not is_out else f"Javob berilmagan {kind}"

    return status, duration, (1 if is_video else 0), label


def peer_display(chat, peer_id):
    name = ' '.join(filter(None, [getattr(chat, 'first_name', None), getattr(chat, 'last_name', None)])).strip()
    username = (getattr(chat, 'username', '') or '').strip()
    peer_phone = norm_phone(getattr(chat, 'phone', ''))
    if not name:
        name = f'@{username}' if username else str(peer_id)
    return name, username, peer_phone


def recompute_chat_preview(c, suhbat_id):
    last = c.execute(
        "SELECT matn, vaqt FROM xabarlar WHERE suhbat_id=? ORDER BY vaqt DESC, id DESC LIMIT 1",
        (suhbat_id,)
    ).fetchone()
    if last:
        c.execute(
            "UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=? WHERE id=?",
            ((last['matn'] or '')[:300], last['vaqt'] or now(), suhbat_id)
        )
    else:
        c.execute("UPDATE suhbatlar SET oxirgi_matn='' WHERE id=?", (suhbat_id,))


def user_store_firma(c, firma, user):
    if firma != 0:
        return firma
    row = c.execute('SELECT COALESCE(firma_id, 0) fid FROM users WHERE id=?', (user,)).fetchone()
    return int(row['fid']) if row else 0


def find_or_create_suhbat(
    c, firma, user, tg_phone, peer, name, text, dt,
    is_outgoing=False, username='', peer_phone='', unread_override=None, update_preview_if_newer=True,
    synced_at=''
):
    """Strict per-user lookup deduplicated by (masul_id, tashqi_id, kanal='tg')."""
    s = c.execute(
        "SELECT id, oqilmagan, oxirgi_vaqt, ism, tg_username, tg_peer_phone "
        "FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
        (user, str(peer))
    ).fetchone()
    if s:
        sid = s['id']
        prev_dt = str(s['oxirgi_vaqt'] or '')
        should_update_preview = update_preview_if_newer and (not prev_dt or dt >= prev_dt)
        new_name = name or s['ism']
        new_user = username if username else (s['tg_username'] or '')
        new_pphone = peer_phone if peer_phone else (s['tg_peer_phone'] or '')

        if unread_override is not None:
            new_unread = max(0, int(unread_override))
        elif is_outgoing:
            new_unread = 0
        else:
            new_unread = int(s['oqilmagan'] or 0) + 1

        if should_update_preview:
            c.execute(
                "UPDATE suhbatlar SET ism=?, oxirgi_matn=?, oxirgi_vaqt=?, tg_phone=?, "
                "tg_username=?, tg_peer_phone=?, oqilmagan=?, tg_last_synced_at=COALESCE(NULLIF(?,''), tg_last_synced_at) "
                "WHERE id=? AND masul_id=?",
                (new_name, text[:300], dt, tg_phone, new_user, new_pphone, new_unread, synced_at, sid, user)
            )
        else:
            c.execute(
                "UPDATE suhbatlar SET ism=?, tg_phone=?, tg_username=?, tg_peer_phone=?, "
                "oqilmagan=?, tg_last_synced_at=COALESCE(NULLIF(?,''), tg_last_synced_at) "
                "WHERE id=? AND masul_id=?",
                (new_name, tg_phone, new_user, new_pphone, new_unread, synced_at, sid, user)
            )
        return sid

    store_firma = user_store_firma(c, firma, user)
    init_unread = max(0, int(unread_override)) if unread_override is not None else (0 if is_outgoing else 1)
    cur = c.execute(
        "INSERT INTO suhbatlar (firma_id, masul_id, kanal, tashqi_id, ism, "
        "oxirgi_matn, oxirgi_vaqt, kelgan_vaqt, oqilmagan, tg_phone, tg_username, tg_peer_phone, tg_last_synced_at, yaratilgan) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            store_firma, user, 'tg', str(peer), name, text[:300], dt, dt,
            init_unread, tg_phone, username or '', peer_phone or '', synced_at or '', dt
        )
    )
    return cur.lastrowid


def lookup_reply_preview(c, suhbat_id, reply_to_tg_id):
    if not suhbat_id or not reply_to_tg_id:
        return ''
    row = c.execute(
        "SELECT matn FROM xabarlar WHERE suhbat_id=? AND tg_msg_id=? LIMIT 1",
        (suhbat_id, int(reply_to_tg_id))
    ).fetchone()
    if not row:
        return ''
    return str(row['matn'] or '').strip()[:120]


def save_msg(
    firma, user, tg_phone, peer, name, text, dt,
    fayl_yol='', media_type='', media_name='', is_outgoing=False, tg_msg_id=None,
    username='', peer_phone='', reply_to_tg_id=None, call_duration=0, call_video=0,
    call_status='', is_read_by_peer=False, unread_override=None, is_backfill=False, synced_at=''
):
    if int(peer) in SERVICE_PEERS:
        return None
    c = con()
    existing_chat = c.execute(
        "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
        (user, str(peer))
    ).fetchone()
    if existing_chat and tg_msg_id is not None:
        dup = c.execute(
            "SELECT id, yuborilgan, call_status FROM xabarlar WHERE suhbat_id=? AND tg_msg_id=? LIMIT 1",
            (existing_chat['id'], int(tg_msg_id))
        ).fetchone()
        if dup:
            # Refresh outgoing read receipt status if Telegram confirms peer read it
            if is_outgoing and is_read_by_peer and int(dup['yuborilgan'] or 0) < 3:
                c.execute("UPDATE xabarlar SET yuborilgan=3 WHERE id=?", (dup['id'],))
                c.commit()
            c.close()
            return dup['id']
        # Fallback echo guard for CRM-sent messages currently in flight before sender() writes tg_msg_id
        if is_outgoing and media_type != 'call':
            recent = c.execute(
                "SELECT id FROM xabarlar WHERE suhbat_id=? AND kim='xodim' AND tg_msg_id IS NULL "
                "AND yuborilgan IN (0, 2) AND matn=? ORDER BY id DESC LIMIT 1",
                (existing_chat['id'], text[:2000])
            ).fetchone()
            if recent:
                new_yub = 3 if is_read_by_peer else 2
                c.execute(
                    "UPDATE xabarlar SET tg_msg_id=?, yuborilgan=? WHERE id=?",
                    (int(tg_msg_id), new_yub, recent['id'])
                )
                if not is_backfill:
                    c.execute(
                        "UPDATE suhbatlar SET oqilmagan=0, oxirgi_matn=?, oxirgi_vaqt=?, tg_username=COALESCE(NULLIF(?,''), tg_username), tg_peer_phone=COALESCE(NULLIF(?,''), tg_peer_phone) WHERE id=?",
                        (text[:300], dt, username or '', peer_phone or '', existing_chat['id'])
                    )
                c.commit()
                c.close()
                return recent['id']

    sid = find_or_create_suhbat(
        c, firma, user, tg_phone, peer, name, text, dt,
        is_outgoing=is_outgoing,
        username=username,
        peer_phone=peer_phone,
        unread_override=unread_override,
        update_preview_if_newer=(not is_backfill),
        synced_at=synced_at,
    )
    msg_firma = user_store_firma(c, firma, user)
    kim = 'xodim' if is_outgoing else 'mijoz'
    if is_outgoing:
        yub = 3 if is_read_by_peer else 2
    else:
        yub = 1
    reply_preview = lookup_reply_preview(c, sid, reply_to_tg_id)
    cur = c.execute(
        "INSERT INTO xabarlar (firma_id, suhbat_id, kim, matn, yuborilgan, vaqt, kanal, "
        "fayl_yol, media_type, media_name, tg_msg_id, reply_to_tg_id, reply_preview, "
        "call_duration, call_video, call_status) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            msg_firma, sid, kim, text[:2000], yub, dt, 'tg',
            fayl_yol or '', media_type or '', (media_name or '')[:120],
            int(tg_msg_id) if tg_msg_id is not None else None,
            int(reply_to_tg_id) if reply_to_tg_id else None,
            reply_preview,
            int(call_duration or 0),
            int(call_video or 0),
            call_status or '',
        )
    )
    c.commit()
    mid = cur.lastrowid
    c.close()
    return mid


async def extract_msg_payload(msg, max_media_bytes=MAX_MEDIA_BYTES, download_media=True):
    """Extract normalized message payload (text, media, video, voice, file, or phone call)."""
    is_out = bool(getattr(msg, 'out', False))
    txt = (getattr(msg, 'message', None) or '').strip()
    fayl_yol = ''
    media_type = ''
    media_name = ''
    ext = '.bin'
    call_duration = 0
    call_video = 0
    call_status = ''
    reply_to_obj = getattr(msg, 'reply_to', None)
    reply_to_tg_id = getattr(reply_to_obj, 'reply_to_msg_id', None) if reply_to_obj else None

    # 1) Phone calls (MessageService -> MessageActionPhoneCall)
    action = getattr(msg, 'action', None)
    call_info = parse_call_action(action, is_out)
    if call_info is not None:
        call_status, call_duration, call_video, txt = call_info
        media_type = 'call'
        return {
            'txt': txt,
            'fayl_yol': '',
            'media_type': 'call',
            'media_name': '',
            'is_out': is_out,
            'reply_to_tg_id': reply_to_tg_id,
            'call_duration': call_duration,
            'call_video': call_video,
            'call_status': call_status,
        }

    # Skip other service events without text/media
    if action is not None and not txt:
        return None

    # 2) Media detection (stickers, GIFs, video notes checked before generic photo/video/document)
    media_type, ext, media_name, fallback_label = classify_tg_media(msg)

    if media_type and download_media:
        file_size = getattr(getattr(msg, 'file', None), 'size', 0) or 0
        is_sticker_tgs = media_type == 'sticker' and ext == '.tgs'
        size_cap = 1024 * 1024 if media_type == 'sticker' else max_media_bytes
        if not is_sticker_tgs and 0 < file_size <= size_cap:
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
                print('XATO media yuklab olish:', dl_err, flush=True)
        elif file_size > max_media_bytes:
            mb = max_media_bytes // (1024 * 1024)
            media_name = f'{media_name} (>{mb}MB)'

    if not txt:
        if fallback_label:
            txt = fallback_label
        else:
            return None

    return {
        'txt': txt,
        'fayl_yol': fayl_yol,
        'media_type': media_type,
        'media_name': media_name,
        'is_out': is_out,
        'reply_to_tg_id': reply_to_tg_id,
        'call_duration': call_duration,
        'call_video': call_video,
        'call_status': call_status,
    }


async def initial_dialog_sync(firma, user, cl, my_phone, my_uid, max_dialogs=120, msgs_per_dialog=45):
    """Pull recent private dialogs (including calls, stickers, GIFs, phone-sent messages, read receipts, exact unread counts)."""
    print(f'[{firma}/{user}] Dialog sinxronizatsiya boshlandi...', flush=True)
    sync_stamp = now()
    synced_chats = 0
    synced_msgs = 0
    synced_unread = {}
    try:
        async for dialog in cl.iter_dialogs(limit=max_dialogs):
            if not dialog.is_user:
                continue
            entity = dialog.entity
            if entity is None or getattr(entity, 'bot', False) or getattr(entity, 'is_self', False):
                continue
            peer_id = int(dialog.id)
            if peer_id in SERVICE_PEERS or peer_id == int(my_uid):
                continue

            name, username, peer_phone = peer_display(entity, peer_id)
            raw_dialog = getattr(dialog, 'dialog', None)
            read_outbox_max = int(getattr(raw_dialog, 'read_outbox_max_id', 0) or 0)
            unread_count = max(0, int(getattr(dialog, 'unread_count', 0) or 0))
            synced_unread[str(peer_id)] = unread_count

            try:
                hist = await cl.get_messages(entity, limit=msgs_per_dialog)
            except Exception as e:
                print(f'[{firma}/{user}] XATO dialog tarix {peer_id}:', e, flush=True)
                continue

            # Insert oldest -> newest so reply previews resolve cleanly
            hist_sorted = sorted(hist, key=lambda m: getattr(m, 'id', 0) or 0)
            last_text = ''
            last_dt = ''
            for msg in hist_sorted:
                mid = getattr(msg, 'id', None)
                if not mid:
                    continue
                c_chk = con()
                chat_row = c_chk.execute(
                    "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                    (user, str(peer_id))
                ).fetchone()
                if chat_row:
                    existing = c_chk.execute(
                        "SELECT id, yuborilgan, matn, vaqt, media_type FROM xabarlar WHERE suhbat_id=? AND tg_msg_id=? LIMIT 1",
                        (chat_row['id'], int(mid))
                    ).fetchone()
                    if existing:
                        changed = False
                        if bool(getattr(msg, 'out', False)) and int(mid) <= read_outbox_max and int(existing['yuborilgan'] or 0) < 3:
                            c_chk.execute("UPDATE xabarlar SET yuborilgan=3 WHERE id=?", (existing['id'],))
                            changed = True
                        # Refresh stale generic labels (e.g. old [Rasm] for sticker, [Fayl: video.mp4] for GIF)
                        old_txt = str(existing['matn'] or '')
                        old_type = str(existing['media_type'] or '')
                        refreshed_type, _, refreshed_name, refreshed_label = classify_tg_media(msg)
                        if is_stale_generic_label(old_txt) or (refreshed_type in ('sticker', 'gif') and old_type != refreshed_type):
                            if refreshed_type:
                                new_txt = refreshed_label if (is_stale_generic_label(old_txt) or not old_txt) else old_txt
                                c_chk.execute(
                                    "UPDATE xabarlar SET matn=?, media_type=?, media_name=? WHERE id=?",
                                    (new_txt, refreshed_type, (refreshed_name or '')[:120], existing['id'])
                                )
                                last_text = new_txt
                                changed = True
                            else:
                                last_text = old_txt or last_text
                        else:
                            last_text = old_txt or last_text
                        if changed:
                            c_chk.commit()
                        last_dt = existing['vaqt'] or last_dt
                        c_chk.close()
                        continue
                c_chk.close()

                payload = await extract_msg_payload(
                    msg, max_media_bytes=INITIAL_SYNC_MAX_MEDIA_BYTES, download_media=True
                )
                if not payload:
                    continue
                msg_dt = fmt_tg_dt(getattr(msg, 'date', None))
                is_out = payload['is_out']
                is_read_by_peer = bool(is_out and int(mid) <= read_outbox_max)
                save_msg(
                    firma, user, my_phone, peer_id, name, payload['txt'], msg_dt,
                    fayl_yol=payload['fayl_yol'],
                    media_type=payload['media_type'],
                    media_name=payload['media_name'],
                    is_outgoing=is_out,
                    tg_msg_id=int(mid),
                    username=username,
                    peer_phone=peer_phone,
                    reply_to_tg_id=payload['reply_to_tg_id'],
                    call_duration=payload['call_duration'],
                    call_video=payload['call_video'],
                    call_status=payload['call_status'],
                    is_read_by_peer=is_read_by_peer,
                    unread_override=unread_count,
                    is_backfill=True,
                    synced_at=sync_stamp,
                )
                last_text = payload['txt']
                last_dt = msg_dt
                synced_msgs += 1

            # Sync exact preview & unread count from real Telegram dialog.message
            c_fin = con()
            chat_fin = c_fin.execute(
                "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                (user, str(peer_id))
            ).fetchone()
            if chat_fin:
                c_fin.execute(
                    "UPDATE suhbatlar SET ism=?, oqilmagan=?, tg_username=COALESCE(NULLIF(?,''), tg_username), "
                    "tg_peer_phone=COALESCE(NULLIF(?,''), tg_peer_phone), tg_last_synced_at=? WHERE id=?",
                    (name, unread_count, username or '', peer_phone or '', sync_stamp, chat_fin['id'])
                )
                if read_outbox_max > 0:
                    c_fin.execute(
                        "UPDATE xabarlar SET yuborilgan=3 WHERE suhbat_id=? AND kim IN ('xodim','bot') "
                        "AND tg_msg_id IS NOT NULL AND tg_msg_id <= ? AND COALESCE(yuborilgan,0) >= 1 AND COALESCE(yuborilgan,0) < 3",
                        (chat_fin['id'], read_outbox_max)
                    )
                d_msg = getattr(dialog, 'message', None)
                if d_msg is not None:
                    d_mid = getattr(d_msg, 'id', None)
                    if d_mid is not None:
                        has_d = c_fin.execute(
                            "SELECT id FROM xabarlar WHERE suhbat_id=? AND tg_msg_id=? LIMIT 1",
                            (chat_fin['id'], int(d_mid))
                        ).fetchone()
                        if not has_d:
                            c_fin.close()
                            d_payload = await extract_msg_payload(
                                d_msg, max_media_bytes=INITIAL_SYNC_MAX_MEDIA_BYTES, download_media=True
                            )
                            if d_payload:
                                save_msg(
                                    firma, user, my_phone, peer_id, name, d_payload['txt'],
                                    fmt_tg_dt(getattr(d_msg, 'date', None)),
                                    fayl_yol=d_payload['fayl_yol'],
                                    media_type=d_payload['media_type'],
                                    media_name=d_payload['media_name'],
                                    is_outgoing=d_payload['is_out'],
                                    tg_msg_id=int(d_mid),
                                    username=username,
                                    peer_phone=peer_phone,
                                    reply_to_tg_id=d_payload['reply_to_tg_id'],
                                    call_duration=d_payload['call_duration'],
                                    call_video=d_payload['call_video'],
                                    call_status=d_payload['call_status'],
                                    is_read_by_peer=bool(d_payload['is_out'] and int(d_mid) <= read_outbox_max),
                                    unread_override=unread_count,
                                    is_backfill=False,
                                    synced_at=sync_stamp,
                                )
                            c_fin = con()
                    d_txt = (getattr(d_msg, 'message', None) or '').strip()
                    if not d_txt:
                        _, _, _, d_txt = classify_tg_media(d_msg)
                    if d_txt:
                        c_fin.execute(
                            "UPDATE suhbatlar SET oxirgi_matn=?, oxirgi_vaqt=? WHERE id=?",
                            (d_txt[:300], fmt_tg_dt(getattr(d_msg, 'date', None)), chat_fin['id'])
                        )
                    else:
                        recompute_chat_preview(c_fin, chat_fin['id'])
                else:
                    recompute_chat_preview(c_fin, chat_fin['id'])
                c_fin.commit()
            elif last_text:
                find_or_create_suhbat(
                    c_fin, firma, user, my_phone, peer_id, name, last_text, last_dt or sync_stamp,
                    username=username, peer_phone=peer_phone, unread_override=unread_count, synced_at=sync_stamp
                )
                c_fin.commit()
            c_fin.close()
            synced_chats += 1
            await asyncio.sleep(0.04)

        # CRITICAL: clear phantom unread flags for any CRM TG chat not unread in real Telegram
        c_rst = con()
        existing_unread = c_rst.execute(
            "SELECT id, tashqi_id FROM suhbatlar WHERE masul_id=? AND kanal='tg' AND COALESCE(oqilmagan,0) > 0",
            (user,)
        ).fetchall()
        cleared = 0
        for row in existing_unread:
            ext_id = str(row['tashqi_id'] or '')
            if synced_unread.get(ext_id, 0) == 0:
                c_rst.execute("UPDATE suhbatlar SET oqilmagan=0 WHERE id=?", (row['id'],))
                cleared += 1
        if cleared:
            c_rst.commit()
            print(f'[{firma}/{user}] {cleared} ta eskirgan soxta oqilmagan belgi tozalandi', flush=True)
        c_rst.close()
    except Exception as e:
        print(f'[{firma}/{user}] XATO initial_dialog_sync:', e, flush=True)
    print(f'[{firma}/{user}] Sinxron tayyor: {synced_chats} chat, {synced_msgs} yangi xabar', flush=True)


async def sender(firma, user, cl, bases):
    key = (firma, user)
    while True:
        try:
            c = con()
            if firma == 0:
                rows = c.execute(
                    "SELECT x.id, x.matn, x.fayl_yol, x.media_type, x.media_name, x.reply_to_tg_id, s.tashqi_id, s.masul_id "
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
                    "SELECT x.id, x.matn, x.fayl_yol, x.media_type, x.media_name, x.reply_to_tg_id, s.tashqi_id, s.masul_id "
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
                if not re.match(r'^-?\d+$', peer_raw):
                    c.execute('UPDATE xabarlar SET yuborilgan=2 WHERE id=?', (r['id'],))
                    bases[key] = int(r['id'])
                    base_fayl(firma, user).write_text(str(bases[key]))
                    c.commit()
                    continue
                reply_to_id = int(r['reply_to_tg_id']) if r['reply_to_tg_id'] else None
                try:
                    fayl_yol = str(r['fayl_yol'] or '').strip()
                    media_type = str(r['media_type'] or '').strip()
                    raw_text = str(r['matn'] or '').strip()
                    if fayl_yol and safe_media_filename(fayl_yol):
                        fpath = (CHAT_MEDIA_DIR / fayl_yol).resolve()
                        if fpath.is_file() and CHAT_MEDIA_DIR.resolve() in fpath.parents:
                            caption = '' if (raw_text in FALLBACK_LABELS or raw_text.startswith('[Fayl: ')) else raw_text
                            sent = await cl.send_file(
                                int(peer_raw),
                                str(fpath),
                                caption=caption or None,
                                voice_note=(media_type == 'voice'),
                                supports_streaming=(media_type == 'video'),
                                reply_to=reply_to_id,
                            )
                            sent_id = getattr(sent, 'id', None)
                            print(f'[{firma}/{user}] MEDIA YUBORILDI ->', peer_raw, media_type, fayl_yol, flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                        elif raw_text and raw_text not in FALLBACK_LABELS and not raw_text.startswith('[Fayl: '):
                            sent = await cl.send_message(int(peer_raw), raw_text, reply_to=reply_to_id)
                            sent_id = getattr(sent, 'id', None)
                            print(f'[{firma}/{user}] YUBORILDI ->', peer_raw, raw_text[:40], flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                        else:
                            print(f'[{firma}/{user}] XATO media topilmadi:', fayl_yol, flush=True)
                            c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                    elif raw_text:
                        sent = await cl.send_message(int(peer_raw), raw_text, reply_to=reply_to_id)
                        sent_id = getattr(sent, 'id', None)
                        print(f'[{firma}/{user}] YUBORILDI ->', peer_raw, raw_text[:40], flush=True)
                        c.execute('UPDATE xabarlar SET yuborilgan=2, tg_msg_id=? WHERE id=?', (sent_id, r['id']))
                    else:
                        c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                    await asyncio.sleep(0.15)
                except Exception as e:
                    print(f'[{firma}/{user}] XATO yuborish', r['id'], e, flush=True)
                    c.execute('UPDATE xabarlar SET yuborilgan=-1 WHERE id=?', (r['id'],))
                bases[key] = int(r['id'])
                base_fayl(firma, user).write_text(str(bases[key]))
                c.commit()
            c.close()
        except Exception as e:
            print(f'[{firma}/{user}] XATO outbox:', e, flush=True)
        await asyncio.sleep(0.6)


async def action_worker(firma, user, cl, my_phone, my_uid):
    """Execute CRM -> Telegram actions: read_ack, edit_msg, delete_msg, sync_dialogs."""
    while True:
        try:
            c = con()
            rows = c.execute(
                "SELECT * FROM tg_actions WHERE user_id=? AND status='pending' ORDER BY id ASC LIMIT 20",
                (user,)
            ).fetchall()
            for r in rows:
                aid = r['id']
                act = str(r['action'] or '')
                peer_raw = str(r['tashqi_id'] or '').strip()
                tg_mid = int(r['tg_msg_id']) if r['tg_msg_id'] else None
                payload = str(r['payload'] or '')
                try:
                    if act == 'sync_dialogs':
                        c.execute("UPDATE tg_actions SET status='running' WHERE id=?", (aid,))
                        c.commit()
                        await initial_dialog_sync(firma, user, cl, my_phone, my_uid)
                        c.execute("UPDATE tg_actions SET status='done', error='' WHERE id=?", (aid,))
                    elif not re.match(r'^-?\d+$', peer_raw):
                        c.execute("UPDATE tg_actions SET status='skipped', error='NON_NUMERIC_PEER' WHERE id=?", (aid,))
                    elif act == 'read_ack':
                        peer_id = int(peer_raw)
                        await cl.send_read_acknowledge(peer_id, max_id=(tg_mid or 0), clear_mentions=True)
                        c.execute("UPDATE tg_actions SET status='done', error='' WHERE id=?", (aid,))
                        print(f'[{firma}/{user}] READ ACK -> {peer_id} (max_id={tg_mid})', flush=True)
                    elif act == 'edit_msg' and tg_mid and payload.strip():
                        peer_id = int(peer_raw)
                        await cl.edit_message(peer_id, tg_mid, payload.strip())
                        c.execute("UPDATE tg_actions SET status='done', error='' WHERE id=?", (aid,))
                        print(f'[{firma}/{user}] EDITED -> {peer_id} msg={tg_mid}', flush=True)
                    elif act == 'delete_msg' and tg_mid:
                        peer_id = int(peer_raw)
                        await cl.delete_messages(peer_id, [tg_mid], revoke=True)
                        c.execute("UPDATE tg_actions SET status='done', error='' WHERE id=?", (aid,))
                        print(f'[{firma}/{user}] DELETED -> {peer_id} msg={tg_mid}', flush=True)
                    else:
                        c.execute("UPDATE tg_actions SET status='skipped', error='UNSUPPORTED_ACTION' WHERE id=?", (aid,))
                except Exception as e:
                    print(f'[{firma}/{user}] XATO action {act} #{aid}:', e, flush=True)
                    c.execute("UPDATE tg_actions SET status='failed', error=? WHERE id=?", (str(e)[:240], aid))
                c.commit()
            c.close()
        except Exception as e:
            print(f'[{firma}/{user}] XATO action_worker:', e, flush=True)
        await asyncio.sleep(0.6)


async def main():
    from telethon import TelegramClient, events

    ensure_schema()
    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        raise SystemExit('XATO: .env da TG_API_ID / TG_API_HASH yoq')

    juftlar = sessions()
    if not juftlar:
        raise SystemExit("XATO: sessions/ bo'sh. Avval: bash ulash.sh")

    clients = {}
    client_meta = {}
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
        client_meta[(firma, user)] = (my_phone, me.id)
        print(f'[{firma}/{user}] ulandi: {me.first_name} (@{me.username}) tel:{my_phone}', flush=True)

        def make_handlers(f, u, ph, my_uid):
            async def _on_new(event):
                try:
                    if not event.is_private:
                        return
                    peer_id = int(event.chat_id)
                    if peer_id in SERVICE_PEERS or peer_id == int(my_uid):
                        return
                    chat = await event.get_chat()
                    if getattr(chat, 'bot', False) or getattr(chat, 'is_self', False):
                        return
                    msg = event.message
                    payload = await extract_msg_payload(msg, max_media_bytes=MAX_MEDIA_BYTES, download_media=True)
                    if not payload:
                        return

                    name, username, peer_phone = peer_display(chat, peer_id)
                    msg_dt = fmt_tg_dt(getattr(msg, 'date', None))
                    save_msg(
                        f, u, ph, peer_id, name, payload['txt'], msg_dt,
                        fayl_yol=payload['fayl_yol'],
                        media_type=payload['media_type'],
                        media_name=payload['media_name'],
                        is_outgoing=payload['is_out'],
                        tg_msg_id=getattr(msg, 'id', None),
                        username=username,
                        peer_phone=peer_phone,
                        reply_to_tg_id=payload['reply_to_tg_id'],
                        call_duration=payload['call_duration'],
                        call_video=payload['call_video'],
                        call_status=payload['call_status'],
                    )
                    tag = 'CHIQDI ->' if payload['is_out'] else 'KELDI <-'
                    print(f'[{f}/{u}] {tag}', name, payload['media_type'] or 'text', payload['txt'][:40], flush=True)
                except Exception as e:
                    print(f'[{f}/{u}] XATO sync:', e, flush=True)

            async def _on_edit(event):
                try:
                    if not event.is_private:
                        return
                    peer_id = int(event.chat_id)
                    msg = event.message
                    mid = getattr(msg, 'id', None)
                    txt = (getattr(msg, 'message', None) or '').strip()
                    if not mid or not txt:
                        return
                    edit_dt = fmt_tg_dt(getattr(msg, 'edit_date', None))
                    c = con()
                    chat = c.execute(
                        "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                        (u, str(peer_id))
                    ).fetchone()
                    if chat:
                        c.execute(
                            "UPDATE xabarlar SET matn=?, edited_at=? WHERE suhbat_id=? AND tg_msg_id=?",
                            (txt[:2000], edit_dt, chat['id'], int(mid))
                        )
                        recompute_chat_preview(c, chat['id'])
                        c.commit()
                    c.close()
                except Exception as e:
                    print(f'[{f}/{u}] XATO edit:', e, flush=True)

            async def _on_read(event):
                try:
                    if not event.is_private:
                        return
                    peer_id = int(event.chat_id)
                    max_id = int(getattr(event, 'max_id', 0) or 0)
                    c = con()
                    chat = c.execute(
                        "SELECT id FROM suhbatlar WHERE masul_id=? AND tashqi_id=? AND kanal='tg' ORDER BY id DESC LIMIT 1",
                        (u, str(peer_id))
                    ).fetchone()
                    if chat:
                        if getattr(event, 'inbox', False):
                            # Owner read incoming messages on phone/desktop -> clear unread in CRM too
                            c.execute(
                                "UPDATE suhbatlar SET oqilmagan=0 WHERE id=? AND masul_id=?",
                                (chat['id'], u)
                            )
                            c.commit()
                        if getattr(event, 'outbox', False) and max_id > 0:
                            # Peer read owner's outgoing messages -> mark as double-accent read (yuborilgan = 3)
                            c.execute(
                                "UPDATE xabarlar SET yuborilgan=3 WHERE suhbat_id=? "
                                "AND kim IN ('xodim','bot') AND tg_msg_id IS NOT NULL "
                                "AND tg_msg_id <= ? AND COALESCE(yuborilgan,0) >= 1 AND COALESCE(yuborilgan,0) < 3",
                                (chat['id'], max_id)
                            )
                            c.commit()
                    c.close()
                except Exception as e:
                    print(f'[{f}/{u}] XATO read:', e, flush=True)

            async def _on_delete(event):
                try:
                    mids = [int(x) for x in (getattr(event, 'deleted_ids', None) or [])]
                    if not mids:
                        return
                    c = con()
                    ph_marks = ','.join(['?'] * len(mids))
                    affected_chats = []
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
                            affected_chats.append(chat['id'])
                    else:
                        rows = c.execute(
                            f"SELECT DISTINCT x.suhbat_id FROM xabarlar x "
                            f"JOIN suhbatlar s ON s.id = x.suhbat_id "
                            f"WHERE s.masul_id=? AND s.kanal='tg' AND x.tg_msg_id IN ({ph_marks})",
                            [u, *mids]
                        ).fetchall()
                        for row in rows:
                            sid = row['suhbat_id']
                            c.execute(
                                f"DELETE FROM xabarlar WHERE suhbat_id=? AND tg_msg_id IN ({ph_marks})",
                                [sid, *mids]
                            )
                            affected_chats.append(sid)
                    for sid in set(affected_chats):
                        recompute_chat_preview(c, sid)
                    if affected_chats:
                        c.commit()
                    c.close()
                except Exception as e:
                    print(f'[{f}/{u}] XATO delete:', e, flush=True)

            return _on_new, _on_edit, _on_read, _on_delete

        h_new, h_edit, h_read, h_del = make_handlers(firma, user, my_phone, me.id)
        cl.add_event_handler(h_new, events.NewMessage())
        cl.add_event_handler(h_edit, events.MessageEdited())
        cl.add_event_handler(h_read, events.MessageRead())
        cl.add_event_handler(h_del, events.MessageDeleted())

    if not clients:
        raise SystemExit('XATO: hech bir sessiya ishlamadi')

    for (firma, user), cl in clients.items():
        my_phone, my_uid = client_meta[(firma, user)]
        bases[(firma, user)] = baseline(firma, user)
        # Initial catch-up sync runs in background so realtime handlers stay responsive immediately
        tasks.append(asyncio.create_task(initial_dialog_sync(firma, user, cl, my_phone, my_uid)))
        tasks.append(asyncio.create_task(sender(firma, user, cl, bases)))
        tasks.append(asyncio.create_task(action_worker(firma, user, cl, my_phone, my_uid)))

    print('BRIDGE tayyor (1:1 Telegram sinxron). akkauntlar:', len(clients), flush=True)
    await asyncio.gather(*tasks, *(c.run_until_disconnected() for c in clients.values()))


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
