# Vyutpatti · 24/7 Google Cloud Run 雲端部署指南

部署完成後，您將獲得一個專屬的 **`https://vyutpatti-xxxx.run.app`** 雲端網址：
- **Mac 關機也能 24/7 使用**：在 iPad、iPhone、任何電腦的瀏覽器打開即可翻譯 PDF、閱讀雙語論文、查詢 NotebookLM 知識庫與同步 DW's Blogs。
- **永久雲端儲存（零本機空間佔用）**：使用 Cloud Run Gen2 原生掛載 **Google Cloud Storage Bucket**（`/data`），所有論文、PDF、收藏夾與 Gemini 筆記皆永久儲存在 Google 雲端。
- **專屬密碼保護**：只有輸入您設定的存取密碼（`VYUTPATTI_ACCESS_PASSWORD`）才能登入書庫，保護您的筆記與 Gemini API Key。
- **超低／近零成本**：Cloud Run 無人使用時自動休眠至 0 實例（不計費），個人學術閱讀用量通常落在 Google Cloud 免費額度內（每月 200 萬次請求 + 5 GB 標準儲存空間）。

---

## 首次部署三步驟（約 3 分鐘）

### 步驟 1：安裝 Google Cloud CLI（macOS 終端機）
```bash
brew install --cask google-cloud-sdk
source "$(brew --prefix)/share/google-cloud-sdk/path.zsh.inc"
```

### 步驟 2：建立／確認 Google Cloud 專案
前往 [Google Cloud Console](https://console.cloud.google.com/) 建立一個專案（例如 `vyutpatti-reader`）並確認專案已連結帳單帳戶（Cloud Run 需要啟用帳單才能部署，但個人閱讀量幾乎不會產生費用，建議順手設定一個每月 €5 的預算提醒）。

### 步驟 3：執行一鍵部署腳本
```bash
cd vyutpatti
./deploy_cloud_run.sh
```
腳本會依序引導您：
1. 登入 Google 帳號並輸入您的 Project ID
2. 選擇離您最近的區域（在漢堡建議直接按 Enter 用預設 `europe-west3` 法蘭克福，速度最快）
3. 設定您專屬的**雲端登入密碼**
4. 自動帶入您本機已存的 **Gemini API Key** 與現有 **Google Drive 書庫**（論文、筆記、DW's Blogs）並上傳至雲端
5. 自動建置 Docker 映像檔並輸出您的專屬 **`https://vyutpatti-xxxx.run.app`** 網址！

---

## 後續更新與書庫同步

- **把本機書庫同步到雲端**：`./sync_to_cloud.sh <PROJECT_ID> push`
- **把雲端最新筆記備份回 Google Drive**：`./sync_to_cloud.sh <PROJECT_ID> pull`
- **更新程式版本**：再次執行 `./deploy_cloud_run.sh` 即可無痛覆蓋升級（雲端書庫資料完全保留）。
