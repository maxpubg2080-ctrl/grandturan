#!/usr/bin/env python3
"""Grand Turan CRM — In-browser Telethon account linking helper (stdin JSON).

Reads JSON from stdin so phone/code/2FA password never appear in process argv.
Always uses explicit firma_id and user_id from stdin — NEVER reads UB_FIRMA/UB_USER from .env.
Prints exactly one JSON line to stdout.
"""
import asyncio
import datetime
import json
import re
import shutil
import sqlite3
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
DB = ROOT.parent / 'data' / 'gtcrm.db' if (ROOT.parent / 'data' / 'gtcrm.db').exists() else ROOT / 'data' / 'gtcrm.db'
SESS = ROOT / 'sessions'
SESS.mkdir(exist_ok=True)
ZONE = ZoneInfo('Asia/Tashkent')


def out(obj):
    print(json.dumps(obj, ensure_ascii=False), flush=True)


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
    if len(digits) == 9:
        return '+998' + digits
    if digits.startswith('998') and len(digits) == 12:
        return '+' + digits
    return ('+' + digits) if digits else ''


def last9(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    return digits[-9:] if len(digits) >= 9 else digits


def cleanup_prefix(base: Path):
    for suffix in ('.session', '.session-journal', '.json'):
        p = base.with_name(base.name + suffix)
        if p.exists():
            try:
                p.unlink()
            except Exception:
                pass


def find_phone_conflict(user_id: int, phone: str):
    p9 = last9(phone)
    if len(p9) < 9:
        return None
    con = sqlite3.connect(str(DB), timeout=15)
    try:
        rows = con.execute("SELECT id, login, telegram_raqam, telefon FROM users WHERE id != ?", (user_id,)).fetchall()
        for r in rows:
            if last9(r[2]) == p9 or last9(r[3]) == p9:
                return {'id': r[0], 'login': r[1]}
    finally:
        con.close()
    return None


def update_user_phone(user_id: int, phone: str):
    con = sqlite3.connect(str(DB), timeout=15)
    try:
        con.execute("UPDATE users SET telegram_raqam=? WHERE id=?", (phone, user_id))
        con.commit()
    finally:
        con.close()


async def cmd_send_code(payload):
    try:
        from telethon import TelegramClient
        from telethon.errors import FloodWaitError, PhoneNumberBannedError, PhoneNumberInvalidError
    except Exception:
        return out({'ok': False, 'error': 'TELETHON_MISSING'})

    firma_id = int(payload['firma_id'])
    user_id = int(payload['user_id'])
    phone = norm_phone(payload.get('phone', ''))
    if len(last9(phone)) < 9:
        return out({'ok': False, 'error': 'TG_INVALID_PHONE'})

    conflict = find_phone_conflict(user_id, phone)
    if conflict:
        return out({'ok': False, 'error': 'PHONE_ALREADY_LINKED', 'conflictLogin': conflict['login']})

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        return out({'ok': False, 'error': 'TG_API_MISSING'})

    pending_base = SESS / f'.pending_{firma_id}_{user_id}'
    cleanup_prefix(pending_base)

    client = TelegramClient(str(pending_base), api_id, api_hash)
    try:
        await client.connect()
        sent = await client.send_code_request(phone)
        pending_base.with_name(pending_base.name + '.json').write_text(
            json.dumps({
                'firma_id': firma_id,
                'user_id': user_id,
                'phone': phone,
                'phone_code_hash': sent.phone_code_hash,
                'created_at': now(),
            }, ensure_ascii=False),
            encoding='utf-8'
        )
        return out({'ok': True, 'phone': phone})
    except PhoneNumberInvalidError:
        cleanup_prefix(pending_base)
        return out({'ok': False, 'error': 'TG_INVALID_PHONE'})
    except PhoneNumberBannedError:
        cleanup_prefix(pending_base)
        return out({'ok': False, 'error': 'TG_PHONE_BANNED'})
    except FloodWaitError as e:
        cleanup_prefix(pending_base)
        return out({'ok': False, 'error': 'TG_FLOOD_WAIT', 'seconds': int(getattr(e, 'seconds', 60))})
    except Exception as e:
        cleanup_prefix(pending_base)
        return out({'ok': False, 'error': 'TG_SEND_FAILED', 'detail': str(e)[:180]})
    finally:
        try:
            await client.disconnect()
        except Exception:
            pass


async def cmd_verify(payload):
    try:
        from telethon import TelegramClient
        from telethon.errors import (
            PasswordHashInvalidError,
            PhoneCodeExpiredError,
            PhoneCodeInvalidError,
            SessionPasswordNeededError,
        )
    except Exception:
        return out({'ok': False, 'error': 'TELETHON_MISSING'})

    firma_id = int(payload['firma_id'])
    user_id = int(payload['user_id'])
    code = re.sub(r'\D', '', str(payload.get('code', '')))
    password = str(payload.get('password', '') or '')

    pending_base = SESS / f'.pending_{firma_id}_{user_id}'
    meta_path = pending_base.with_name(pending_base.name + '.json')
    if not meta_path.exists():
        return out({'ok': False, 'error': 'TG_CODE_EXPIRED'})

    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    phone = norm_phone(meta.get('phone', ''))
    phone_code_hash = str(meta.get('phone_code_hash', ''))
    need_2fa = bool(meta.get('need_2fa', False))

    api_id = int(env('TG_API_ID', '0') or 0)
    api_hash = env('TG_API_HASH', '')
    if not api_id or not api_hash:
        return out({'ok': False, 'error': 'TG_API_MISSING'})

    client = TelegramClient(str(pending_base), api_id, api_hash)
    try:
        await client.connect()
        if not await client.is_user_authorized():
            try:
                if need_2fa:
                    if not password:
                        return out({'ok': False, 'error': 'TG_2FA_REQUIRED'})
                    await client.sign_in(password=password)
                elif code:
                    await client.sign_in(phone=phone, code=code, phone_code_hash=phone_code_hash)
                elif password:
                    await client.sign_in(password=password)
                else:
                    return out({'ok': False, 'error': 'TG_CODE_INVALID'})
            except SessionPasswordNeededError:
                meta['need_2fa'] = True
                meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding='utf-8')
                if not password:
                    return out({'ok': False, 'error': 'TG_2FA_REQUIRED'})
                await client.sign_in(password=password)
            except PhoneCodeInvalidError:
                return out({'ok': False, 'error': 'TG_CODE_INVALID'})
            except PhoneCodeExpiredError:
                cleanup_prefix(pending_base)
                return out({'ok': False, 'error': 'TG_CODE_EXPIRED'})
            except PasswordHashInvalidError:
                return out({'ok': False, 'error': 'TG_2FA_INVALID'})

        me = await client.get_me()
        real_phone = norm_phone(getattr(me, 'phone', '') or phone)
        conflict = find_phone_conflict(user_id, real_phone)
        if conflict:
            await client.disconnect()
            cleanup_prefix(pending_base)
            return out({'ok': False, 'error': 'PHONE_ALREADY_LINKED', 'conflictLogin': conflict['login']})

        info = {
            'tg_user_id': me.id,
            'name': me.first_name or '',
            'username': getattr(me, 'username', '') or '',
            'phone': real_phone,
            'firma_id': firma_id,
            'user_id': user_id,
            'updated_at': now(),
        }
        await client.disconnect()

        # Move pending session atomically into final {firma_id}_{user_id}.session
        final_base = SESS / f'{firma_id}_{user_id}'
        cleanup_prefix(final_base)
        src_sess = pending_base.with_name(pending_base.name + '.session')
        dst_sess = final_base.with_name(final_base.name + '.session')
        shutil.move(str(src_sess), str(dst_sess))
        final_base.with_name(final_base.name + '.json').write_text(
            json.dumps(info, ensure_ascii=False),
            encoding='utf-8'
        )
        cleanup_prefix(pending_base)
        # Clear stale outbox baseline so bridge starts cleanly for this fresh session
        outbox_file = ROOT / f'outbox_base_{firma_id}_{user_id}.txt'
        if outbox_file.exists():
            try:
                outbox_file.unlink()
            except Exception:
                pass
        update_user_phone(user_id, real_phone)
        return out({'ok': True, **info})
    except PasswordHashInvalidError:
        return out({'ok': False, 'error': 'TG_2FA_INVALID'})
    except Exception as e:
        return out({'ok': False, 'error': 'TG_VERIFY_FAILED', 'detail': str(e)[:180]})
    finally:
        try:
            await client.disconnect()
        except Exception:
            pass


def cmd_unlink(payload):
    firma_id = int(payload['firma_id'])
    user_id = int(payload['user_id'])
    cleanup_prefix(SESS / f'{firma_id}_{user_id}')
    cleanup_prefix(SESS / f'.pending_{firma_id}_{user_id}')
    outbox_file = ROOT / f'outbox_base_{firma_id}_{user_id}.txt'
    if outbox_file.exists():
        try:
            outbox_file.unlink()
        except Exception:
            pass
    update_user_phone(user_id, '')
    return out({'ok': True})


def main():
    if len(sys.argv) < 2:
        return out({'ok': False, 'error': 'MISSING_CMD'})
    cmd = sys.argv[1]
    raw = sys.stdin.read() or '{}'
    payload = json.loads(raw)
    if cmd == 'send-code':
        asyncio.run(cmd_send_code(payload))
    elif cmd == 'verify':
        asyncio.run(cmd_verify(payload))
    elif cmd == 'unlink':
        cmd_unlink(payload)
    else:
        out({'ok': False, 'error': 'UNKNOWN_CMD'})


if __name__ == '__main__':
    main()
