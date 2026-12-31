#!/bin/zsh
set -euo pipefail

# =============================================================================
# Vyutpatti 一鍵部署至 Google Cloud Run (24/7 跨設備雲端網站)
# - 使用 Cloud Run Gen2 原生掛載 Google Cloud Storage Bucket 作為 /data 永久書庫
# - 啟用存取密碼保護（VYUTPATTI_ACCESS_PASSWORD），保護您的書庫與 Gemini API Key
# - 支援自動將您現有的 Google Drive Vyutpatti-Library 書庫同步上傳至雲端
# =============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"
export PATH="/opt/homebrew/share/google-cloud-sdk/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

echo ""
echo "=============================================================="
echo "  ☁️  Vyutpatti · Google Cloud Run 24/7 雲端一鍵部署"
echo "=============================================================="
echo ""

# 1. 檢查 gcloud CLI
if ! command -v gcloud >/dev/null 2>&1; then
  echo "❌ 尚未安裝 Google Cloud CLI (gcloud)。"
  echo ""
  if command -v brew >/dev/null 2>&1; then
    echo "請先執行以下指令安裝 gcloud，然後重新執行本腳本："
    echo "  brew install --cask google-cloud-sdk"
    echo "  source \"\$(brew --prefix)/share/google-cloud-sdk/path.zsh.inc\""
  else
    echo "請前往下載安裝 Google Cloud CLI：https://cloud.google.com/sdk/docs/install"
  fi
  exit 1
fi

# 2. 確認登入與專案
ACCOUNT=$(gcloud auth list --filter=status:ACTIVE --format="value(account)" 2>/dev/null || true)
if [ -z "$ACCOUNT" ]; then
  echo "🔐 正在開啟瀏覽器登入您的 Google Cloud 帳號…"
  gcloud auth login
fi

CURRENT_PROJECT=$(gcloud config get-value project 2>/dev/null || true)
echo "目前 Google Cloud 專案：${CURRENT_PROJECT:-（尚未設定）}"
read -r "PROJECT_ID?請輸入要部署的 Google Cloud Project ID（直接按 Enter 沿用 ${CURRENT_PROJECT:-預設}）: "
PROJECT_ID="${PROJECT_ID:-$CURRENT_PROJECT}"

if [ -z "$PROJECT_ID" ]; then
  echo "❌ 必須提供 Google Cloud Project ID（可在 https://console.cloud.google.com 建立免費專案）。"
  exit 1
fi

gcloud config set project "$PROJECT_ID" >/dev/null

# 3. 選擇區域（歐洲漢堡推薦 europe-west3 法蘭克福，延遲最低；亞洲可選 asia-east1 台灣）
read -r "REGION?選擇伺服器區域 [直接按 Enter 預設 europe-west3，台灣請輸入 asia-east1]: "
REGION="${REGION:-europe-west3}"
REGION="${REGION%% *}"

SERVICE_NAME="vyutpatti"
BUCKET_NAME="vyutpatti-library-${PROJECT_ID}"

# 4. 設定雲端登入密碼與 Gemini API Key
echo ""
read -rs "ACCESS_PASSWORD?請設定您專屬的雲端登入密碼（用來保護跨設備存取，輸入時不顯示）: "
echo ""
if [ -z "$ACCESS_PASSWORD" ]; then
  echo "❌ 為了保護您的書庫與 API 額度，雲端模式必須設定存取密碼。"
  exit 1
fi

# 嘗試讀取目前本機設定中的 Gemini API Key（如有）
DEFAULT_KEY=""
DATA_DIR_LOCAL="$SCRIPT_DIR/data"
if [ -f "$SCRIPT_DIR/.vyutpatti_data_dir.json" ]; then
  PTR=$(python3 -c "import json; print(json.load(open('$SCRIPT_DIR/.vyutpatti_data_dir.json')).get('dataDir',''))" 2>/dev/null || true)
  if [ -n "$PTR" ] && [ -d "$PTR" ]; then
    DATA_DIR_LOCAL="$PTR"
  fi
fi
if [ -f "$DATA_DIR_LOCAL/settings.json" ]; then
  DEFAULT_KEY=$(python3 -c "import json; print(json.load(open('$DATA_DIR_LOCAL/settings.json')).get('apiKey',''))" 2>/dev/null || true)
fi

if [ -n "$DEFAULT_KEY" ]; then
  echo "✓ 已從本機設定偵測到 Gemini API Key（${DEFAULT_KEY:0:6}••••）"
  read -rs "GEMINI_KEY?直接按 Enter 沿用偵測到的 Key，或輸入新的 Gemini API Key: "
  echo ""
  GEMINI_KEY="${GEMINI_KEY:-$DEFAULT_KEY}"
else
  read -rs "GEMINI_KEY?請貼上您的 Gemini API Key（也可留空，部署後於網頁設定輸入）: "
  echo ""
fi

echo ""
echo "🚀 [1/4] 啟用必要的 Google Cloud API（Cloud Run / Cloud Build / Artifact Registry / Storage）…"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com

echo ""
echo "🪣 [2/4] 確認永久雲端書庫 Bucket：gs://${BUCKET_NAME} …"
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --location="${REGION}" \
    --uniform-bucket-level-access
  echo "✓ 已建立永久書庫 Bucket：gs://${BUCKET_NAME}"
else
  echo "✓ 已存在 Bucket：gs://${BUCKET_NAME}"
fi

# 詢問是否同步現有書庫到雲端 Bucket
echo ""
echo "偵測到您目前的書庫目錄：$DATA_DIR_LOCAL"
read -r "SYNC_NOW?是否將目前書庫（論文、筆記、收藏夾）同步上傳至雲端 Bucket？ [Y/n]: "
SYNC_NOW="${SYNC_NOW:-Y}"
if [[ "$SYNC_NOW" =~ ^[Yy]$ ]] && [ -d "$DATA_DIR_LOCAL" ]; then
  echo "📤 [3/4] 正在同步現有書庫至 gs://${BUCKET_NAME} …"
  gcloud storage rsync "$DATA_DIR_LOCAL" "gs://${BUCKET_NAME}" \
    --recursive \
    --exclude='\.DS_Store$|vyutpatti_server\.log$'
  echo "✓ 同步完成！"
else
  echo "⏭️  [3/4] 略過初始書庫同步（之後隨時可執行 ./sync_to_cloud.sh）。"
fi

echo ""
echo "☁️  [4/4] 正在建置容器並部署至 Google Cloud Run (${REGION})…"
ENV_VARS="VYUTPATTI_DATA_DIR=/data,VYUTPATTI_ACCESS_PASSWORD=${ACCESS_PASSWORD},GCP_PROJECT_ID=${PROJECT_ID},CLOUD_RUN_REGION=${REGION}"
if [ -n "$GEMINI_KEY" ]; then
  ENV_VARS="${ENV_VARS},GEMINI_API_KEY=${GEMINI_KEY}"
fi

# Single instance required: GCS FUSE (/data) lacks cross-instance POSIX locking
# and keeps in-memory login rate limiting consistent across requests.
gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --region "$REGION" \
  --execution-environment gen2 \
  --allow-unauthenticated \
  --memory 1Gi \
  --cpu 1 \
  --timeout 300 \
  --max-instances 1 \
  --set-env-vars "$ENV_VARS" \
  --add-volume "name=vyutpatti-data,type=cloud-storage,bucket=${BUCKET_NAME}" \
  --add-volume-mount "volume=vyutpatti-data,mount-path=/data"

SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region "$REGION" --format="value(status.url)")

echo ""
echo "=============================================================="
echo "  🎉 部署成功！您的 24/7 雲端 Vyutpatti 網站已上線："
echo ""
echo "  🌐 網址：$SERVICE_URL"
echo "  🔐 登入密碼：您剛才設定的存取密碼"
echo "  🪣 永久書庫：gs://${BUCKET_NAME}"
echo ""
echo "  現在即可在 iPad、手機、Windows 或任何電腦瀏覽器開啟！"
echo "=============================================================="
echo ""
