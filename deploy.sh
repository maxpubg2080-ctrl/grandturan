#!/usr/bin/env bash
# Grand Turan CRM — serverga xavfsiz yangilanish (deploy)
# Ishlatish:  bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

SANA=$(date +%F_%H%M)
echo "=================================================="
echo "  Grand Turan CRM — Deploy ($SANA)"
echo "=================================================="

echo "1/6  Zaxira (DB va .env)..."
mkdir -p /root/bk
[ -f data/gtcrm.db ] && cp data/gtcrm.db "/root/bk/gtcrm.db.$SANA"
[ -f .env ] && cp .env "/root/bk/.env.$SANA"

echo "2/6  GitHub'dan oxirgi kodni olish..."
if [ -n "$(git status --porcelain server.ts src/ ubot.py bridge.py ulash.sh package.json package-lock.json 2>/dev/null || true)" ]; then
  echo "  Lokal o'zgarishlar stash qilinmoqda..."
  git stash push -m "auto-deploy-$SANA" -- server.ts src/ ubot.py bridge.py ulash.sh package.json package-lock.json || true
fi
git pull --ff-only origin main
echo "  Oxirgi commit: $(git log -1 --oneline)"

echo "3/6  Muhim fayllarni tekshirish..."
if ! grep -q "app_password" src/pages/MailPage.tsx; then
  echo "OGOHLANTIRISH: src/pages/MailPage.tsx da yangi Gmail App Password kodi topilmadi!"
fi
if ! grep -q "os.environ.get('UB_FIRMA'" ubot.py; then
  echo "OGOHLANTIRISH: ubot.py da yangi UB_FIRMA tuzatmasi topilmadi!"
fi
python3 -m py_compile ubot.py ubot_auth.py bridge.py tahlil.py eslat.py
bash -n ulash.sh
if [ -f .env ] && grep -qE "^(UB_FIRMA|UB_USER)=" .env; then
  echo "OGOHLANTIRISH: .env da eski UB_FIRMA / UB_USER qatorlari bor (o'chirish tavsiya etiladi)."
fi

echo "4/6  Kutubxonalar va build..."
npm install --legacy-peer-deps
npm ls react-is >/dev/null 2>&1 || npm install react-is --legacy-peer-deps
npm run build

echo "5/6  PM2 servislarni qayta yuklash..."
pm2 restart gtcrm --update-env
pm2 restart gtbridge --update-env || true
pm2 save >/dev/null 2>&1 || true

echo "6/6  Holat:"
pm2 ls
echo ""
echo "TAYYOR! Zaxira: /root/bk/"
echo "Agar Telegram sessiyani qayta ulash kerak bo'lsa: bash ulash.sh"
