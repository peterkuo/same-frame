# 換你拍 Same Frame 交接

## v006 REVIEW.md Top 3 與 UX 閉環修繕

2026-12-26 依 `docs/REVIEW.md` 完成 Top 3 高槓桿升級與互動閉環修繕，基準為已推送的 `v005`（`bad2170`）。

- **Top 1 拍前引導與消除 `#reset` 翻轉鏡頭誤會（`index.html`、`style.css`、`app.js`、`locales.js`）**：
  - `render()` 於相機就緒且尚無基準參考圖時，在 `#hint` 顯示拍前引導（`firstShot`：「先拍第一張作為對位底圖」）；進入對位狀態後合併提示長按暫隱底圖（`align`：「對準背景再拍・長按畫面暫隱底圖」），全 18 語系同步。
  - 將 `#reset` 的單一循環箭頭改為語意明確的「新取景框（四角框線＋十字）」SVG，並為 `#roll` 與 `#reset` 加上極簡微字標（`.key-label`：「照片」／「重新構圖」），手機端一眼看懂不誤認切換前後鏡頭。
- **Top 2 `#viewer` 單張閉環、內嵌兩段式刪除與可讀檔名（`index.html`、`style.css`、`app.js`、`locales.js`）**：
  - `#viewer` 新增頂部張數位置（`#viewerPos`）與底部操作條（`#prevPhoto`／`#nextPhoto` 上下張切換與鍵盤左右鍵、`#viewerSave` 單張下載、`#viewerShare` 單張分享、`#viewerRemove` 單張刪除）。
  - `#album` 為目前疊圖基準照片加上左上角「基準」角標（`.ref-badge`），刪除基準張時於 `#notice` 顯示提示（`guideRemoved`）。
  - 徹底移除原生 `window.confirm()`，改以按鈕內嵌兩段式確認（`#remove`／`#viewerRemove` 進入 `.armed` 狀態顯示「再點一次刪除」，3.5 秒自動復原，符合 R099）。
  - `fileOf()`／`filesOf()` 與 ZIP 匯出改用人類可讀時間戳記檔名（`same-frame-YYYYMMDD-HHmmss.jpg`／`.zip`，同秒自動加序號防撞名）。
- **Top 3 頂欄與 `#info` 80/20 減法（`index.html`、`style.css`、`locales.js`）**：
  - 將低頻語系選單 `#language` 從主畫面 `<header>` 收進 `#info` 的 `.pref` 偏好設定區，主頁頂欄只留品牌、版號與 `?`。
  - `#shareApp` 維持於說明頁頂端但改為低調薄荷綠幽靈按鈕，把視覺焦點還給 `.pref`；將離線版 HTML 與 iOS/Android 加入主畫面教學收進折疊 `<details>`（`#offlineSection`／`#installGuide`）。
- **驗收與封存**：
  - 透過 `node tools/prepare-preview.mjs` 編為 `v006` 並重建 `offline.html`；透過 `node tools/history.mjs` 封存 `v005` 至 `history/v005.html` 並更新 `history/index.json`。
  - `node --test tools/verify.mjs` **20/20 PASS**；`stability-lint.mjs same-frame` **0 error, 0 warn**；`stability-smoke.mjs same-frame` **5/5 gates PASS**。
  - 本輪未直接修改 `webApps` 公開清單，透過 `directory-queue.mjs` 排隊交由總控統一同步。

## v005 R2 規範升級、防禦性前端、UI 打磨與 CI

2026-12-25 依最新 `webapp-kit` 規範（`d6540e5`）完成全面升級、UI 打磨、封存 `v004` 與 CI 補齊，基準為已推送的 `v004`（`5586a2d`）。

- **防禦性前端與穩定性（`app.js`、`index.html`、`locales.js`）**：
  - `localStorage` 讀寫統一經 `readStore`／`writeStore`（全包 `try/catch` 且逐鍵呼叫以相容 `history.mjs` 隔離轉換），新增 `same-frame.prefs`（`schemaVersion: 1`）並與既有平鋪鍵雙軌相容；讀到損毀 JSON 安全降級預設值不白屏。
  - 新增全域 `window.onerror` 與 `unhandledrejection`（忽略 `AbortError`）逃生出口 `#crashBar`（18 語系：`fatalNotice`／`fatalReset`／`fatalReload`），提供 ≥ 44×44px「重設設定」（僅清偏好鍵、絕不刪 IndexedDB 照片）、「重新載入」（`history.go(0)` 相容 `offline.html`）與關閉鍵。
  - 補強防呆：`start()` 補空視訊軌道守衛、`fit()` 補零尺寸守衛、`#opacity.onchange` 寫入失敗同步顯示 `#settingWarning`、分享／匯出錯誤比對改 `error?.name === 'AbortError'`。
- **系列一致性與 UI／互動打磨（`style.css`、`index.html`、`app.js`）**：
  - 補齊共用 CSS Design Tokens（`--bg`、`--surface`、`--ink`、`--accent`、`--line`、`--radius`、`--tap-min: 44px`），維持原有深色相機美學與 WCAG AA/AAA 對比。
  - `#shareApp`（R053，維持置於「？」說明頁頂端 `help-top`）補分享 SVG 圖示並改用不擠動版面的浮動膠囊 Toast（`#shareAppStatus.toast`，約 1.8 秒自動淡出）。
  - 統一快捷鍵：`?` 開說明、`Esc` 關彈窗（原生 `<dialog>`）、`Ctrl/⌘+S` 下載離線單檔、`Space` 拍照。
  - 補齊 Open Graph（`og:type`、`og:title`、`og:description`，以及線上版 `og:url`／`og:image`）。
  - 升級 `prefers-reduced-motion: reduce`、`:focus-visible`、桌機 `@media (hover: hover)` 微回饋、`#opacity`／`.tile label`／`summary`／`footer a`／`#pastVersions a` 皆 ≥ 44×44px，並優化歷史版本按鈕與對話框陰影層次。
- **文件與自動化 CI**：
  - `docs/KNOWLEDGE.md` 升級為四層黃金結構並精簡壓縮（≤ 150 行）。
  - 新增 `tools/smoke.mjs`、`tools/preview.mjs` 匯出 `isAllowedPreviewFile` 並加上主程式守衛，以及 `.github/workflows/verify.yml`（push/PR 自動跑 `tools/verify.mjs`＋無頭 Playwright 煙霧測試＋線上 Pages 巡檢）。
  - `tools/verify.mjs` 新增 R2 防禦底線、OG、Design Tokens、reduced motion 與 CI 靜態檢查（共 19 項）。
- **驗收與封存**：
  - 透過 `node tools/prepare-preview.mjs` 編為 `v005` 並重建 `offline.html`；透過 `node tools/history.mjs 5586a2d665a016f5618b5134e913916e4974b80d` 封存 `v004` 至 `history/v004.html` 並更新 `history/index.json`；驗證 `v005` 亦通過 `fixedHTML()` 封存自檢。
  - `node --test tools/verify.mjs` **19/19 PASS**；暫存 Edge CDP 無頭測試通過桌面 `1280×800`、手機 `390×844`、橫向 `844×390`、RTL `ar`、損毀 JSON 降級、`?`/`Esc`/`Ctrl+S`、R053 浮動 Toast（0 位移、1.8s 淡出）、歷史展開 `v004..v001`、拍攝與 `schemaVersion: 1` 重載還原、`#crashBar` 觸發與關閉、`file://` 離線單檔，0 `console.error`/`pageerror`/失敗請求、0 溢位。
- **未修改與待辦**：
  - 本輪未修改 `webApps` 公開清單（交由協調者統一批次同步）；`same-frame` 非 Beta 試作版。
  - 既有待實機：iPhone HTTPS Safari／主畫面連拍、重新構圖、多張分享、取消、直橫向與回前景；待 GitHub Actions 首次執行確認綠燈。

## v004 R053 說明頁頂端分享鍵、穩定性防禦與規範快照同步

2026-12-25 依專家判斷完成不影響主相機流程的穩定性補強與 R053 補齊，基準為已推送的 v003（`93beb86`）。

- **R053 分享此工具連結**：歸類為純個人即時工具，於「？」說明頁頂端加入 `#shareApp`（18 語系同步：`shareApp`／`shareCopied`／`shareAppFailed`），優先呼叫系統 `navigator.share({ title, url })`，不支援或失敗時回退複製正式站網址 `https://peterkuo.github.io/same-frame/?lang=<code>`（取消分享不報錯；離線單檔亦可用，不帶本機路徑或照片，不增加主畫面按鈕）。
- **底層穩定性補強（`app.js`）**：`paint()` 與 `shutter.onclick` 加上 `stream?.getVideoTracks()[0]` 軌道空值守衛、`stop()` 清理 `startTimer` 計時器、`persist()` 改用 `reference?.shots.size` 防競態、`viewer.onclose` 僅在 `blob:` URL 時撤銷物件網址。
- **決策拍板與同步**：維持 `moreApps` 帶 `?lang=<code>`（僅帶目前介面語系，不轉傳原網址其他參數／片段）；同步 `docs/WEBAPP-RULES.md` 與 `.webapp-kit` 快照至 `b580bef6604c`。
- 測試：透過 `node tools/prepare-preview.mjs` 編為 `v004` 並重建 `offline.html`；發布時封存 `v003` 至 `history/v003.html` 與 `history/index.json`；18 項 `tools/verify.mjs` 通過；無頭 Edge CDP 驗收桌面 `1280x800`、手機 `390x844`、橫向 `844x390`、說明頁頂端 `#shareApp`（原生分享、取消不報錯與剪貼簿回退）、拍攝與重載還原及 `offline.html` 均通過，0 筆 `console.error`/`pageerror`/失敗請求。
- 下一步：已獲准發布並推送 `v004`，同步 `webApps` 公開清單與 Local 清單並確認 Pages 部署；iPhone HTTPS 實機測試維持待辦。

## v003 規範檢查、R042 英文補齊與專案知識庫

2026-12-25 核對共用規範 `813e773d1ae3`（`webapp-kit` `1f48c91`），基準為已發布的 v002（`260ed35`）。

- 修正 `locales.js` 英文 `more` 為 `"More apps by TaiOne (new tab) ↗"`，與其餘 17 語系一致並符合 R042 無障礙說明另開分頁要求。
- 透過 `node tools/prepare-preview.mjs` 編為 `v003` 並重建 `offline.html`；發布時封存 `v002` 至 `history/v002.html` 與 `history/index.json`。
- 新增 `docs/KNOWLEDGE.md`（依範本精簡彙整本專案憲法原則、現行決策與踩坑）。
- 已向共通規範立案提案 `R061`（回條 id `2733`：於 `verify.mjs` 自動檢查全 18 語系 `more` 筆名與另開分頁提示，並於 R042 釐清 `?lang=` 參數）。
- 測試：18 項 `tools/verify.mjs` 通過；無頭 Edge CDP 煙霧測試涵蓋桌面 `1280x800`、手機 `390x844`（`zh-TW`/`de`/`ar` RTL/`th`/`ru` 與 `offline.html` `en`）、橫向 `844x390`、拍攝與按住隱藏、偏好記憶與重載還原、歷史版本展開、群組分享失敗回退、檢視器、刪除取消與確認及 `offline.html`（HTTP／`file://`）；0 筆 `console.error`/`pageerror`/失敗請求，無水平或垂直溢位，主按鍵與 `v003 by TaiOne` 可見。
- 下一步與待討論：R053 分享工具連結歸類（建議放「？」說明頁頂端，目前僅有相簿內照片分享）、R042 `moreApps` 是否維持帶 `?lang=<code>`、`docs/WEBAPP-RULES.md` 快照是否同步；公開目錄 `webApps` 同步與線上 Pages 驗收於推送後執行。
- 既有待實機：iPhone HTTPS Safari／主畫面連拍、重新構圖、多張分享、取消、直橫向與回前景（延續 v002）。

## v002 拍攝後儲存

2026-12-22 核對共用規範 472bb8434422，基準為已發布的 v001（10c40fc）。本版延續相同的取景畫布及 JPEG 編碼。

- 「？」→「偏好設定」→「拍攝後儲存」提供三種選項，18 語系同步。預設「稍後儲存」。偏好以 same-frame.saveMode 記在本機，不能寫入時僅當次有效。
- 「每張拍完儲存」在 JPEG 完成後立即請求分享，同時寫入 IndexedDB。「每組拍完儲存」在按下「重新構圖」時分享這次構圖保留的照片，包含首張。刪除參考圖和重載只結束該組。取消分享會保留照片。無法啟動分享則開啟照片頁並勾選原照片，可重試或下載。
- Edge 合成鏡頭與模擬分享驗證預設、選項記憶、單張及整組內容、刪除排除、取消、權限失敗重試和無分享能力時下載。保留直橫向四角、疊圖不入成品、18 語系及離線測試。
- iPhone 實機待驗。用 HTTPS 在 Safari 及主畫面測試連拍、重新構圖、多張分享、取消及回前景，並核對「照片」中的張數與構圖。iOS 需在分享選單點「儲存影像」，網頁無法確認系統是否已存檔。
- 發布沿用本機驗收的 v002，透過共用發布工具封存 v001，核對 history/index.json、歷史版另頁開啟及下載、正式站與兩份清單。主畫面獨立啟動時，從問號手動檢查更新。

## v001 首次發布

2026-12-22 依同層 webapp-kit 五份原文及新專案快照查核，摘要 472bb8434422。特別核對低頻偏好置於問號、R015～R018 手持裝置條件、R020、R022、R034、R037、R042。由 tools/common.mjs 建立，v001 為首版。正式站 https://peterkuo.github.io/same-frame/ ，公開儲存庫 peterkuo/same-frame，以 main 根目錄發布。

## 操作和取捨

- 手機交換拍攝為主，平板及有鏡頭的桌機可用，桌面支援滑鼠和空白鍵。模仿傻瓜相機，參考 [Fujifilm X100V 說明第 95 頁](https://app.fujifilm-dsc.com/en-int/manual/x100v/x100v_omw_en_s_f.pdf#page=115) 用第一張引導下一張的操作。省略確認及影像合成，保持兩張獨立。
- 最高優先為保留取景範圍。全尺寸畫布繪製相機串流，等比例縮放並留黑邊，不裁切、不鏡射。直接編碼顯示畫布為 JPEG，疊圖和提示獨立。避開使用不同視角的靜態拍攝。解析度、低光表現及動態延遲由裝置決定，沒有獨立原生畫質比較。構圖靠人眼對準，無自動校準。
- 首張當參考，按住暫時隱藏，放開或取消恢復，問號中設不透明度 5～90%，預設 30%。新構圖保留照片。影像比例改變會暫停快門，原方向可接續。直拍按鍵在下方，橫拍右側，提示移到頂欄以免遮住畫面。觸控選字僅限取景操作區。進背景停用相機，回前景重新開啟。
- app.js 控制取景和本機照片。IndexedDB same-frame.photos 暫存 JPEG 和縮圖，清除網站資料可能遺失，儲存失敗提示下載。重整不自動恢復疊圖。單張下載 JPEG，多張下載不重新壓縮的 ZIP，分享依系統能力，按下分享不代表已存入相簿。可勾選刪除，須確認。相片不得進入下載的 HTML、遙測或網址。
- 語言和偏好寫入 localStorage，沿用上次調整。單一主畫面入口，不提供 Siri、拍攝網址參數、多套設定或多份安裝流程。無實體鍵盤或文字輸入必要，不使用無聲音訊。支援 18 語系，locales.js、各 manifest 和 tools/directory-names.json 須一致。
- 網頁自動更新、主畫面手動更新、清單入口優先瀏覽器模式。sw.js 分離兩種快取，site.js 保護拍攝進度。Ctrl+S、⌘S 和問號下載 offline.html，單檔無統計，不自動更新。history/index.json 首發為空，tools/history.mjs 依版本隔離偏好及資料庫，未知儲存呼叫拒絕封存。授權見 docs/RIGHTS.md。

## 驗證和重現

在本專案執行下列指令。設定選用的 Playwright 模組目錄及 Edge 測試環境見 README。預覽服務在另一個視窗執行。

```powershell
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

```powershell
$env:TEST_ORIGIN='http://127.0.0.1:4173/'
node tools/camera-test.mjs
```

- Local 清單已加入 same-frame。從本機清單服務的回送網址 /same-frame/ 驗證 v001。區網 HTTP 不是手機的安全連線，需可信 HTTPS 才能驗相機。
- 17 項 Node 測試通過，含快取、歷史隔離、版本、統計範圍和在地安裝名。Windows Edge 無頭合成鏡頭 3840×2160 可啟動。用 900×1200 及 1200×900 色塊測試直橫向相片四角、成品顏色、JPEG 及 ZIP、疊圖不入成品、按住隱藏、固定首張、旋轉保護與重新構圖。驗證 18 語系窄螢幕和橫向、相簿檢視、刪除取消與確認、重載保留、儲存不可用仍可匯出、拒絕權限、快取斷網重開和單檔離線拍攝。橫向提示移到頂欄後已驗不蓋住取景。
- 未實機驗證 iPhone、iPad、Android、真實 WebCam、連續握持、主畫面加入與更新、分享結果、鏡頭視角及效能。需在 HTTPS 核對 iPhone Safari 和主畫面切換方向、回前景、四角和延遲。瀏覽器本機檔案的相機和持久化權限各異。
- 首發使用同層 webapp-kit 的 tools/publish-app.mjs same-frame --publish 並同步 webApps。之後每次提交和發布分別取得當次同意。正式網站與 18 語系入口收錄於 sitemap.xml，未設定個別搜尋驗證。部署、目錄與納管結果以當次驗收紀錄為準。
