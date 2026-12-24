#!/usr/bin/env python3
"""Grand Turan CRM yordamchi skript.

  tozala   - bot / kanal / o'z-o'ziga chatlarni bazadan o'chiradi
  hisobot  - kunlik hisobotni Telegram'ga yuboradi (AI token: 0)
"""
import json
import sqlite3
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent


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


FIRMA = int(env('UB_FIRMA', '1') or 1)


def con():
    c = sqlite3.connect(dbp(), timeout=20)
    c.row_factory = sqlite3.Row
    return c


def tg_send(token, chat, text):
    data = json.dumps({'chat_id': chat, 'text': text,
                       'disable_web_page_preview': True}).encode()
    req = urllib.request.Request(f'https://api.telegram.org/bot{token}/sendMessage',
                                data=data,
                                headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode()).get('ok', False)
    except Exception as e:
        print('XATO yuborish:', e)
        return False


def cmd_tozala():
    c = con()
    rows = c.execute(
        "SELECT id, ism FROM suhbatlar WHERE firma_id=? AND ("
        "lower(ism) LIKE '%bot%' OR ism IN ('BotFather','Men','Telegram','GrandTuran'))",
        (FIRMA,)).fetchall()
    if not rows:
        print('Tozalanadigan chat yoq.')
        return
    for r in rows:
        c.execute('DELETE FROM xabarlar WHERE suhbat_id=?', (r['id'],))
        c.execute('DELETE FROM suhbatlar WHERE id=?', (r['id'],))
        print('OCHIRILDI:', r['id'], '|', r['ism'])
    c.commit()
    n = c.execute('SELECT COUNT(*) n FROM suhbatlar WHERE firma_id=?', (FIRMA,)).fetchone()['n']
    c.close()
    print(f'TAYYOR. Qoldi: {n} ta suhbat.')


def sana_ustuni(c):
    try:
        cols = [r['name'] for r in c.execute('PRAGMA table_info(aviabiletlar)').fetchall()]
    except Exception:
        return None
    for want in ('sana', 'uchish_sana', 'reys_sana', 'date', 'departure'):
        if want in cols:
            return want
    for col in cols:
        if 'sana' in col or 'date' in col:
            return col
    return None


def cmd_hisobot():
    c = con()

    def q(s, p=()):
        return c.execute(s, p).fetchall()

    kutil = q("SELECT ism, oxirgi_matn, oxirgi_vaqt FROM suhbatlar "
              "WHERE firma_id=? AND oxirgi_vaqt < datetime('now','-2 hours') "
              "AND (SELECT kim FROM xabarlar WHERE suhbat_id=suhbatlar.id "
              "ORDER BY id DESC LIMIT 1)='mijoz' "
              "ORDER BY oxirgi_vaqt LIMIT 12", (FIRMA,))

    jim = q("SELECT ism, oqilmagan FROM suhbatlar WHERE firma_id=? AND oqilmagan>0 "
            "ORDER BY oqilmagan DESC LIMIT 10", (FIRMA,))

    rad = q("SELECT s.ism, x.matn FROM xabarlar x JOIN suhbatlar s ON s.id=x.suhbat_id "
            "WHERE x.firma_id=? AND x.kim='mijoz' "
            "AND (lower(x.matn) LIKE '%kerak emas%' OR lower(x.matn) LIKE '%qimmat%' "
            "OR lower(x.matn) LIKE '%rad et%' OR lower(x.matn) LIKE '%kerakmas%') "
            "ORDER BY x.id DESC LIMIT 8", (FIRMA,))

    bugun = q("SELECT COUNT(*) n FROM suhbatlar WHERE firma_id=? "
              "AND date(oxirgi_vaqt)=date('now')", (FIRMA,))[0]['n']
    jami = q("SELECT COUNT(*) n FROM suhbatlar WHERE firma_id=?", (FIRMA,))[0]['n']
    yangi = q("SELECT COUNT(*) n FROM xabarlar WHERE firma_id=? AND kim='mijoz' "
              "AND date(vaqt)=date('now')", (FIRMA,))[0]['n']

    reys = []
    col = sana_ustuni(c)
    if col:
        try:
            reys = q(f"SELECT * FROM aviabiletlar WHERE firma_id=? "
                     f"AND date({col}) BETWEEN date('now') AND date('now','+7 days') "
                     f"LIMIT 10", (FIRMA,))
        except Exception as e:
            print('reys xato:', e)

    L = [f'📊 Grand Turan CRM — {datetime.now().strftime("%d.%m.%Y %H:%M")}', '']
    L.append(f'Suhbatlar: {jami} | Bugun faol: {bugun} | Bugun mijozdan: {yangi} xabar')
    L.append('')
    L.append(f"🔴 Javob kutilmoqda (2 soatdan ko'p): {len(kutil)}")
    for r in kutil[:8]:
        L.append(f"  · {r['ism']} — {(r['oxirgi_matn'] or '')[:45]}")
    if jim:
        L.append('')
        L.append(f"🟡 O'qilmagan xabar: {len(jim)} chat")
        for r in jim[:6]:
            L.append(f"  · {r['ism']} — {r['oqilmagan']} ta")
    if rad:
        L.append('')
        L.append(f"🚫 Rad etishga o'xshash: {len(rad)}")
        for r in rad[:5]:
            L.append(f"  · {r['ism']}: {(r['matn'] or '')[:40]}")
    if reys:
        L.append('')
        L.append(f'✈️ Reysga yaqin (7 kun): {len(reys)}')
        for r in reys[:8]:
            d = dict(r)
            nom = d.get('ism') or d.get('mijoz') or d.get('fio') or ''
            L.append(f"  · {nom} — {d.get(col) or ''}")
    L.append('')
    L.append('Batafsil: grandturancrm.com/suhbatlar')
    text = '\n'.join(L)

    f = q("SELECT bot_token FROM firmalar WHERE id=?", (FIRMA,))
    token = (f[0]['bot_token'] if f else '') or env('BOT_TOKEN', '')
    staff = q("SELECT tg_chat FROM users WHERE firma_id=? AND tg_chat IS NOT NULL "
              "AND tg_chat<>''", (FIRMA,))
    if not token or not staff:
        print('DIQQAT: token yoki xodim tg_chat yoq. Hisobot:\n')
        print(text)
        c.close()
        return
    ok = 0
    for s in staff:
        if tg_send(token, s['tg_chat'], text):
            ok += 1
    print(f'HISOBOT yuborildi: {ok}/{len(staff)} xodimga')
    c.close()


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'hisobot'
    if cmd == 'tozala':
        cmd_tozala()
    else:
        cmd_hisobot()
