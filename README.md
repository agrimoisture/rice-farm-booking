# 稻田農務預約

給台灣稻作代耕班用的手機優先網頁。補上「農務 e 把抓」沒有的預約：插秧、機器水鴨除草、灑藥、收割。

資料放在**使用者自己的 Google 雲端硬碟**，或先用示範模式存在這台裝置。沒有自建資料庫，沒有地圖，沒有請款，也沒有 LINE 推播。

## 先看示範

不需要 Google 帳號。

```bash
npm install
npm run dev
```

瀏覽器打開 [http://localhost:4317/rice-farm-booking/](http://localhost:4317/rice-farm-booking/)，按「進入示範（不需登入）」。裡面是西螺稻作代耕班的範例：今天兩筆收割搶同一台機器、面積也超過日產能，林秋香還沒過安全採收期，陳水田南片的水鴨排得太早。

手機上的公開網址是 [https://agrimoisture.github.io/rice-farm-booking/](https://agrimoisture.github.io/rice-farm-booking/)。同樣不用登入就能進示範。

右上角可以切換身分。示範 PIN：

| 身分 | 姓名 | PIN |
| --- | --- | --- |
| 老闆 | 劉代耕 | 0000 |
| 操作員 | 阿財 | 1111 |
| 案主 | 吳田尾 | 2222 |

案主只看得到自己的田和預約。

設定裡可以勾「模擬沒有網路」，再去記一筆完工。畫面上會出現「待同步」，恢復連線後按同步，會寫回這台裝置。示範模式不會上傳到 Google。

## 這版有什麼

- 案主與田區：姓名、電話、地段、地號、參考面積與實際作業面積（公頃或分）、選填的 Google 地圖連結、照片、田間條件（水深、整平、田埂、道路近不近、福壽螺）。
- 畫面上會註明：地號查詢面積只供參考。本程式沒有連線地政資料。
- 預約：案主、田區、作業、日期、面積，加上每種作業自己的時段。水鴨會對插秧日期，灑藥和收割會提醒自己看天氣，收割會對安全採收期。每塊田會依 插秧 → 水鴨 → 灑藥 → 收割 建議下一步。
- 機具：每種作業設定名稱、台數、每台每天幾公頃。同一天面積超過日產能，或同時段台數不夠，會警告。有警告仍可存，但要勾已知悉。
- 老闆可以確認並鎖定。鎖定後不能改日期、面積、時段、台數，要先解除鎖定。修改會留在「修改紀錄」。
- 完工回報：可離線先記在這台裝置，連線再同步。可拍照。灑藥要填藥名、劑量、安全採收期。收割要填重量與含水率。程式不提供用藥建議，也不換算乾穀。
- 身分：老闆、操作員、案主。

## 指令

```bash
npm test          # 面積、產能、安全採收期、鎖定、合併
npm run dev       # http://localhost:4317/rice-farm-booking/
npm run build     # 靜態檔在 out/，網址前綴是 /rice-farm-booking/
npm start         # 用同樣的前綴預覽 out/
```

`npm test` 不需要瀏覽器，也不需要 Google。

## 接到自己的 Google 雲端硬碟

範圍只有 `https://www.googleapis.com/auth/drive.file`。App 只能看到它自己建立的檔案，或使用者用選擇器點開的檔案，看不到整顆雲端硬碟。

資料夾名稱是「稻田農務預約」。裡面有 `farm-data.json`，照片是另外的 JPEG。沒有用 Google 試算表 API，因為那是另一個範圍；需要表格時，用設定裡的「匯出行程 CSV」，再用試算表打開。

### 建立 OAuth 用戶端

1. 打開 [Google Cloud Console](https://console.cloud.google.com/)，建立或選一個專案。
2. 「API 和服務」→「程式庫」，啟用 **Google Drive API**。若要用選擇器開別人共用的檔，再啟用 **Google Picker API**。
3. 「API 和服務」→「OAuth 同意畫面」。
   - 使用者類型選「外部」（沒有 Workspace 就只能外部）。
   - 應用程式名稱填「稻田農務預約」。
   - 使用者支援電子郵件、開發人員聯絡信箱填你自己的。
   - 範圍只加 `https://www.googleapis.com/auth/drive.file`。不要加 `drive` 或 `drive.readonly`。
4. 同意畫面若留在「測試中」：只有你加入的測試使用者能登入（最多 100 人），對方會看到應用程式仍在測試的提示。把老闆、操作員、案主的 Gmail 加進測試使用者。
5. 「憑證」→「建立憑證」→「OAuth 用戶端 ID」→ 應用程式類型選 **網頁應用程式**。
6. 「已授權的 JavaScript 來源」只填協定和網域，**不要加路徑**。例如：
   - `http://localhost:4317`
   - `https://agrimoisture.github.io`
   - 自訂網域也要各加一筆，例如 `https://farm.example.com`
7. 這個 App 用 Google Identity Services 直接拿存取權杖，**不用填重新導向 URI**。
8. 複製用戶端 ID。要使用選擇器時，再建立一把 **API 金鑰**（可限制 HTTP 參照網址只允許你的網域）。

用戶端 ID 可以寫在建置環境變數，也可以之後在 App 設定頁貼上（只存在那台瀏覽器）：

```bash
cp .env.example .env.local
```

```
NEXT_PUBLIC_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
NEXT_PUBLIC_GOOGLE_API_KEY=你的金鑰
```

改了 `.env.local` 要重新執行 `npm run dev` 或 `npm run build`。設定頁貼上的值不用重編。

按「用 Google 連結雲端硬碟」後，同意畫面只會出現 drive.file。第一次會在你的雲端硬碟建立資料夾與 `farm-data.json`。

### 驗證時要準備什麼（本程式不代送審）

`drive.file` 是**非敏感**範圍。不需要受限範圍那種安全評估（CASA）。

- 開發階段維持「測試中」，把要用的 Gmail 加進測試使用者即可。
- 要讓任何 Google 帳號都能登入：在同意畫面把發布狀態改成「正式版」。
- 若要在同意畫面顯示你的應用程式名稱和標誌，需另外做**品牌驗證**。通常要準備：已驗證的網域、應用程式首頁、隱私權政策網址、標誌，以及這個範圍為什麼只需要碰 App 自己建立的檔案。
- 不要改去申請完整雲端硬碟範圍。那會變成受限範圍，要另外送審，也和這個 App 的設計不合。
- App 的設定頁和登入頁有同樣的提醒。

## 角色和共用，這版的限度

小代耕班最省事的用法：老闆的 Google 帳號放資料，工作用的那支手機或平板用 PIN 切換操作員、案主。資料已經在那台裝置上，不必每個人都走一次 OAuth。PIN 只是這台裝置的切換密碼，不是強認證。

若操作員或案主要用自己的手機：

1. 老闆在設定裡把 `farm-data.json` 和資料夾共用出去。操作員選「可編輯」，案主選「只能看」。對方會收到雲端硬碟信件。
2. 對方用自己的 Google 帳號登入後，因為 drive.file 看不到別人建立的檔，還要用選擇器點一次 `farm-data.json`（需要 API 金鑰）。沒有金鑰時，可以貼檔案 ID，但在對方還沒授權過的情況下，Google 通常會拒絕。
3. 檔案打開後，再用人員 PIN 對上自己的身分。案主的帳號要先在人員裡綁定到那位案主。
4. 案主若只有「只能看」，就算在畫面上把 PIN 切成老闆，寫回雲端硬碟仍會失敗。畫面過濾是方便，檔案權限才是界線。

多人同時改同一份檔，以較新的一筆為準，沒有即時鎖。完工回報若還沒同步，會在合併時保留。

## 離線

編輯和完工會先寫進這台瀏覽器的 IndexedDB。沒有網路，或設定裡模擬離線時，完工會標「待同步」。

`npm run build` 之後的正式版會註冊 Service Worker，把畫面快取下來，可以加到主畫面。`npm run dev` 不快取畫面，避免開發時吃到舊檔；離線「記一筆」在開發模式仍然有效。

## 部署到 GitHub Pages

公開網址是 [https://agrimoisture.github.io/rice-farm-booking/](https://agrimoisture.github.io/rice-farm-booking/)。程式用 `output: "export"`，所有畫面和靜態檔都掛在前綴 `/rice-farm-booking/`。`main` 有推送時，`.github/workflows/pages.yml` 會建置 `out/` 並發布。GitHub Pages 的來源要選 **GitHub Actions**。

不需要任何密鑰或環境變數。沒有 OAuth 用戶端 ID 時，首頁仍可進入示範；連雲端硬碟的按鈕會說明缺什麼。

若之後要在這個網址使用 Google 登入：

- 用戶端 ID 是公開的，可設成 GitHub Actions 的變數 `NEXT_PUBLIC_GOOGLE_CLIENT_ID`（選擇器才需要 `NEXT_PUBLIC_GOOGLE_API_KEY`），並在 workflow 的建置步驟傳進去。改完要重新發布。也可以不設變數，改在每台手機的設定頁貼上。
- 「已授權的 JavaScript 來源」填 `https://agrimoisture.github.io`。不要寫成 `https://agrimoisture.github.io/rice-farm-booking`，Google 不接受路徑。
- 不用填重新導向 URI。來源沒加時，只有 Google 登入失敗，示範不受影響。

本機預覽和正式站相同的路徑：

```bash
npm run build
npm start
```

## 提醒是怎麼算的

這些是代耕排程用的提醒，不是栽培或用藥建議。

- 水鴨：沒有插秧紀錄會警告。距插秧未滿 7 天會警告（建議約 10–20 天、秧苗立穩）。超過 25 天會提示雜草可能偏大。
- 灑藥、收割：請自己看天氣。沒有接氣象局。
- 收割：最近一次灑藥若填了安全採收期，日期未滿就警告。滿期當天可以排。
- 產能：當天該作業的面積（不含已取消）超過「台數 × 每台每日公頃」就警告。
- 搶機：時段重疊時，使用台數加總超過配置台數就警告。
- 每塊田以最近一次收割為上一輪結束，下一輪從插秧再建議。

## 不做的事

請款與收款、LINE 推播、地圖與圖層、氣象連線、地政查詢、農藥建議、代送 Google OAuth 驗證。
