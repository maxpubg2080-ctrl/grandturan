#!/usr/bin/env bash
# Grand Turan CRM — serverga xavfsiz yangilanish (deploy)
# Ma'lumotlar bazasi (data/), Telegram sessiyalar (sessions/) va .env HECH QACHON o'chmaydi!
# Ishlatish:  bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

SANA=$(date +%F_%H%M)
KEEP="/tmp/gtcrm_keep_$$"
echo "=================================================="
echo "  Grand Turan CRM — Deploy ($SANA)"
echo "=================================================="

echo "1/6  Xizmatlarni vaqtincha to'xtatib, DB va sessiyalarni zaxiralash..."
mkdir -p /root/bk "$KEEP"
pm2 stop gtcrm gtbridge >/dev/null 2>&1 || true

[ -f .env ] && cp -a .env "/root/bk/.env.$SANA" && cp -a .env "$KEEP/.env"
[ -d data ] && cp -a data "/root/bk/data.$SANA" && cp -a data "$KEEP/data"
[ -d sessions ] && cp -a sessions "/root/bk/sessions.$SANA" && cp -a sessions "$KEEP/sessions"

echo "2/6  GitHub'dan oxirgi kodni olish (baza va sessiyalar saqlanadi)..."
git fetch origin main
git reset --hard origin/main
echo "  Oxirgi commit: $(git log -1 --oneline)"

# Haqiqiy VPS bazasi, yuklamalar, sessiyalar va .env ni qayta tiklash
# (agar GitHub repo ichiga eski data/ tushib qolgan bo'lsa ham, VPS bazasi buzilmaydi!)
if [ -d "$KEEP/data" ]; then
  rm -rf data
  cp -a "$KEEP/data" data
fi
if [ -d "$KEEP/sessions" ]; then
  rm -rf sessions
  cp -a "$KEEP/sessions" sessions
fi
if [ -f "$KEEP/.env" ]; then
  cp -a "$KEEP/.env" .env
fi
rm -rf "$KEEP"

echo "3/6  Kod va muhim fayllarni tekshirish..."
python3 -m py_compile ubot.py ubot_auth.py bridge.py tahlil.py eslat.py
bash -n ulash.sh deploy.sh
if ! grep -q "FxRateBadge" src/components/Layout.tsx; then
  echo "OGOHLANTIRISH: src/components/Layout.tsx da FxRateBadge topilmadi!"
fi
if ! grep -q "unpaid_title" src/pages/DealsPage.tsx; then
  echo "OGOHLANTIRISH: src/pages/DealsPage.tsx da yangi Savdolar dizayni topilmadi!"
fi

echo "4/6  Kutubxonalar va build..."
npm install --legacy-peer-deps
npm ls react-is >/dev/null 2>&1 || npm install react-is --legacy-peer-deps
npm run build

echo "5/6  PM2 servislarni qayta yuklash..."
pm2 restart gtcrm --update-env || pm2 start npm --name gtcrm -- start
pm2 restart gtbridge --update-env || true
pm2 save >/dev/null 2>&1 || true

echo "6/6  Holat:"
pm2 ls
echo ""
echo "TAYYOR! Oxirgi commit: $(git log -1 --oneline)"
echo "Zaxira: /root/bk/data.$SANA"
