#!/usr/bin/env bash
# Grand Turan CRM: xodim / firma Telegram akkauntini ulash.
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

read -rp "Firma ID (standart 1): " F
F=${F:-1}

echo ""
echo "Bu firmadagi xodimlar:"
"$PY" - "$F" "$DB" <<'PY'
import sqlite3, sys
f, db = int(sys.argv[1]), sys.argv[2]
c = sqlite3.connect(db)
rows = c.execute("SELECT id, ism, login, rol FROM users WHERE firma_id=? ORDER BY id", (f,)).fetchall()
if not rows:
    print("  (xodim yoq — CRM: Firmalar -> Xodim qoshish)")
for r in rows:
    print(f"  {r[0]:>3} | {r[1] or ''} | login: {r[2] or ''} | {r[3] or ''}")
PY
echo ""

read -rp "Xodim ID yoki login: " U
if [ -z "$U" ]; then echo "XATO: xodim kiritilmadi"; exit 1; fi

UID_="$("$PY" - "$F" "$U" "$DB" <<'PY'
import sqlite3, sys
f, key, db = sys.argv[1], sys.argv[2], sys.argv[3]
c = sqlite3.connect(db)
r = c.execute("SELECT id FROM users WHERE firma_id=? AND (CAST(id AS TEXT)=? OR login=?)",
              (f, key, key)).fetchone()
print(r[0] if r else "")
PY
)"

if [ -z "$UID_" ]; then
  echo "XATO: firma $F da bunday xodim topilmadi."
  exit 1
fi

echo ""
echo "Xodim ID: $UID_ (firma $F)"
echo "Keyin telefon raqamini kiritasiz, Telegram'dan KOD keladi."
echo ""
read -rp "Davom etamizmi? (ha/yoq): " OK
if [ "$OK" != "ha" ]; then echo "Bekor qilindi."; exit 0; fi

UB_FIRMA="$F" UB_USER="$UID_" "$PY" ubot.py login

echo ""
echo "Sessiya tayyor: sessions/${F}_${UID_}.session"

read -rp "Eski chatlarni ham CRM ga tortamizmi? (ha/yoq): " SY
if [ "$SY" = "ha" ]; then
  UB_FIRMA="$F" UB_USER="$UID_" "$PY" ubot.py sync
fi

echo ""
echo "Bridge qayta ishga tushirilmoqda..."
pm2 restart gtbridge --update-env
pm2 save >/dev/null 2>&1 || true
echo ""
echo "TAYYOR. Log: pm2 logs gtbridge --lines 20 --nostream"
