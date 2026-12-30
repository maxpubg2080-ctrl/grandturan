#!/usr/bin/env bash
# Grand Turan CRM: ega / boshliq / xodim Telegram akkauntini ulash.
# Ishlatish:  bash ulash.sh
set -e
cd "$(dirname "$0")"

PY=ubot/.venv/bin/python
DB=data/gtcrm.db

echo ""
echo "=================================================="
echo "  Grand Turan CRM — akkaunt ulash"
echo "=================================================="
echo ""

if [ ! -x "$PY" ]; then
  echo "XATO: $PY topilmadi. Avval:"
  echo "  python3 -m venv ubot/.venv && ubot/.venv/bin/pip install telethon"
  exit 1
fi

echo "Mavjud firmalar:"
"$PY" - "$DB" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
print("    0 | Platform Owner (EGA — shaxsiy hisob)")
for r in c.execute("SELECT id, nom FROM firmalar ORDER BY id").fetchall():
    print(f"  {r[0]:>3} | {r[1]}")
PY
echo ""

read -rp "Firma ID (Ega uchun 0 kiriting): " F
F=${F:-0}

echo ""
echo "Bu bo'limdagi foydalanuvchilar:"
"$PY" - "$F" "$DB" <<'PY'
import sqlite3, sys
f, db = int(sys.argv[1]), sys.argv[2]
c = sqlite3.connect(db)
if f == 0:
    rows = c.execute("SELECT id, ism, login, rol, COALESCE(telegram_raqam,'') FROM users WHERE firma_id IS NULL OR rol='ega' ORDER BY id").fetchall()
else:
    rows = c.execute("SELECT id, ism, login, rol, COALESCE(telegram_raqam,'') FROM users WHERE firma_id=? ORDER BY id", (f,)).fetchall()
if not rows:
    print("  (foydalanuvchi yoq)")
for r in rows:
    print(f"  {r[0]:>3} | {r[1] or ''} | login: {r[2] or ''} | {r[3] or ''} | tel: {r[4] or '—'}")
PY
echo ""

read -rp "Foydalanuvchi ID yoki login: " U
if [ -z "$U" ]; then echo "XATO: foydalanuvchi kiritilmadi"; exit 1; fi

INFO="$("$PY" - "$F" "$U" "$DB" <<'PY'
import sqlite3, sys
f, key, db = int(sys.argv[1]), sys.argv[2], sys.argv[3]
c = sqlite3.connect(db)
if f == 0:
    r = c.execute(
        "SELECT id, ism, login, rol FROM users WHERE (firma_id IS NULL OR rol='ega') AND (CAST(id AS TEXT)=? OR lower(login)=lower(?))",
        (key, key)
    ).fetchone()
else:
    r = c.execute(
        "SELECT id, ism, login, rol FROM users WHERE firma_id=? AND (CAST(id AS TEXT)=? OR lower(login)=lower(?))",
        (f, key, key)
    ).fetchone()
if r:
    print(f"{r[0]}|{r[1] or ''}|{r[2] or ''}|{r[3] or ''}")
PY
)"

if [ -z "$INFO" ]; then
  echo "XATO: firma $F da bunday foydalanuvchi topilmadi."
  exit 1
fi

UID_="$(echo "$INFO" | cut -d'|' -f1)"
UNAME_="$(echo "$INFO" | cut -d'|' -f2)"
ULOGIN_="$(echo "$INFO" | cut -d'|' -f3)"
UROL_="$(echo "$INFO" | cut -d'|' -f4)"

echo ""
echo "DIQQAT! Siz quyidagi akkauntni ulayapsiz:"
echo "  Firma ID : $F"
echo "  ID       : $UID_"
echo "  Ism      : $UNAME_ ($ULOGIN_ — $UROL_)"
echo "Keyin AYNAN shu odamning telefon raqamini kiritasiz, Telegram'dan kod keladi."
echo ""
read -rp "To'g'rimi, davom etamizmi? (ha/yoq): " OK
if [ "$OK" != "ha" ]; then echo "Bekor qilindi."; exit 0; fi

if [ -f "sessions/${F}_${UID_}.session" ]; then
  echo "OGOHLANTIRISH: sessions/${F}_${UID_}.session allaqachon mavjud!"
  read -rp "Eski sessiyani o'chirib yangidan ulaymizmi? (ha/yoq): " REPL
  if [ "$REPL" != "ha" ]; then echo "Bekor qilindi."; exit 0; fi
  rm -f "sessions/${F}_${UID_}.session" "sessions/${F}_${UID_}.json" "outbox_base_${F}_${UID_}.txt"
fi

UB_FIRMA="$F" UB_USER="$UID_" "$PY" ubot.py login

if [ ! -f "sessions/${F}_${UID_}.json" ]; then
  echo "XATO: Sessiya yaratilmadi. Yuqoridagi xabarlarni tekshiring."
  exit 1
fi

echo ""
echo "Sessiya tayyor: sessions/${F}_${UID_}.session"

read -rp "Eski shaxsiy chatlarni ham CRM ga tortamizmi? (ha/yoq): " SY
if [ "$SY" = "ha" ]; then
  UB_FIRMA="$F" UB_USER="$UID_" "$PY" ubot.py sync
fi

echo ""
echo "Bridge qayta ishga tushirilmoqda..."
pm2 restart gtbridge --update-env
pm2 save >/dev/null 2>&1 || true
echo ""
echo "TAYYOR. Log: pm2 logs gtbridge --lines 20 --nostream"
