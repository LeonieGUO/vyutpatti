#!/bin/zsh
set -euo pipefail

# 將本機 / Google Drive 書庫與 Google Cloud Run 的 GCS Bucket 雙向或單向同步
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/share/google-cloud-sdk/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PROJECT_ID="${1:-$(gcloud config get-value project 2>/dev/null || true)}"

if [ -z "$PROJECT_ID" ]; then
  echo "用法：./sync_to_cloud.sh <GOOGLE_CLOUD_PROJECT_ID> [push|pull]"
  exit 1
fi

MODE="${2:-push}"
BUCKET_NAME="vyutpatti-library-${PROJECT_ID}"

DATA_DIR_LOCAL="$SCRIPT_DIR/data"
if [ -f "$SCRIPT_DIR/.vyutpatti_data_dir.json" ]; then
  PTR=$(python3 -c "import json; print(json.load(open('$SCRIPT_DIR/.vyutpatti_data_dir.json')).get('dataDir',''))" 2>/dev/null || true)
  if [ -n "$PTR" ] && [ -d "$PTR" ]; then
    DATA_DIR_LOCAL="$PTR"
  fi
fi

if [ "$MODE" = "pull" ]; then
  echo "📥 正在從雲端 gs://${BUCKET_NAME} 下載最新論文與筆記至 $DATA_DIR_LOCAL …"
  gcloud storage rsync "gs://${BUCKET_NAME}" "$DATA_DIR_LOCAL" --recursive --exclude='\.DS_Store$|vyutpatti_server\.log$'
else
  echo "📤 正在從 $DATA_DIR_LOCAL 同步上傳至雲端 gs://${BUCKET_NAME} …"
  gcloud storage rsync "$DATA_DIR_LOCAL" "gs://${BUCKET_NAME}" --recursive --exclude='\.DS_Store$|vyutpatti_server\.log$'
fi

echo "✓ 同步完成！"
