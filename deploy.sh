#!/usr/bin/env bash
# Grand Turan CRM — serverga yangilanish (deploy)
# Ishlatish: bash deploy.sh
set -e
cd /var/www/grandturan

SANA=$(date +%F_%H%M)

echo "1/7  Zaxira..."
mkdir -p /root/bk
cp server.ts "/root/bk/server.ts.$SANA" 2>/dev/null || true
cp data/gtcrm.db "/root/bk/gtcrm.db.$SANA" 2>/dev/null || true

echo "2/7  GitHub'dan olish..."
git stash || true
git pull

echo "3/7  Patch: chatlar filtri (masul_id)..."
if grep -q "masul_id = ?" server.ts; then
  echo "  allaqachon bor"
else
  L=$(awk 'f && /const params/ {print NR; exit} /api\/chats/ {f=1}' server.ts)
  printf "%s\n" "  sql += ' AND c.masul_id = ?'; params.push(user.id);" > /tmp/ins.txt
  sed -i "${L}r /tmp/ins.txt" server.ts
  echo "  qo'yildi: qator $L"
fi

echo "4/7  Patch: ZIP kod tekshiruvi..."
if grep -q "submitted.trim()" server.ts; then
  echo "  allaqachon bor"
else
  sed -i 's/^.*if (!submitted.*$/  if (submitted.trim() !== configuredCode) {/' server.ts
  echo "  qo'yildi"
fi

echo "5/7  Patch: SupportPage default export..."
if [ -f src/pages/SupportPage.tsx ] && ! grep -q "export default SupportPage" src/pages/SupportPage.tsx; then
  printf "%s\n" "export default SupportPage;" >> src/pages/SupportPage.tsx
  echo "  qo'yildi"
fi

echo "6/7  npm install + build..."
npm install --legacy-peer-deps
npm ls react-is >/dev/null 2>&1 || npm install react-is --legacy-peer-deps
npm run build

echo "7/7  Qayta yuklash..."
pm2 restart gtcrm --update-env
pm2 save

echo ""
echo "TAYYOR ✅  (zaxira: /root/bk/)"
pm2 ls
