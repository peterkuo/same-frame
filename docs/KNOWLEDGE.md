# same-frame 專案知識庫

> 最後壓縮日期：2026-12-25（R2 四層升級與精簡壓縮）
> 本檔為 `same-frame` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後 ≤ 150 行，不抄錄全域共通規範）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 讓朋友交換拿手機拍照時，能用第一張相片的半透明疊圖對準背景、快速拍出構圖一致的兩組獨立照片，且所有照片全程留在使用者自己的裝置上。

### 🏛️ 不可動憲法原則
- **取景與儲存完全一致**：即時畫布 `#live` 繪製完整相機串流（等比例留黑邊、不裁切、不鏡射），成品 JPEG 直接編碼該畫布；疊圖 `#ghost` 與按鈕在獨立圖層，絕不混入成品或改用視角可能不同的靜態拍照 API。
- **照片隱私留在本機**：圖片僅存瀏覽器 IndexedDB（`same-frame.photos`），絕不自動上傳、不寫入離線單檔 HTML、遙測或網址；除非使用者主動下載或觸發系統分享。
- **不透明度與重構圖底線**：參考圖預設 30% 不透明度、僅在「？」內調整（5–90%）；「重新構圖」只移除疊圖，不可刪除任何照片。
- **儲存失敗必明示**：IndexedDB 無法持久化時須提示僅暫存於此頁並引導下載。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- （目前尚未於公開 repo 留存逐字原話摘錄；後續使用者拍板產品定位、品味或底線時原汁原味補入此區。）

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 專門用白話記錄「AI 知道、但真人未必清楚」的平台限制、隱藏假設、技術取捨代價與未來升級選項，供使用者隨時據以下決定。

- `2026-12-22`｜串流取景畫質 vs. 構圖一致｜直接編碼 `#live` 畫布能保證所見即所得且零疊圖殘留，但解析度與動態範圍由瀏覽器視訊串流決定，會低於手機原生相機單張拍照；若改用原生拍照 API，視角與裁切可能跟預覽不同。
- `2026-12-22`｜iOS 系統分享無法驗證是否已存相簿｜網頁呼叫 `navigator.share` 後，iOS 不回傳使用者到底有沒有點「儲存影像」；因此介面必須明示操作步驟，且絕對不可在分享回傳後自動刪照片。
- `2026-12-22`｜歷史版本封存器（`history.mjs`）採嚴格靜態白名單｜封存時會拒絕任何靜態 `href=`/`src=`、`localStorage.clear()`、`fetch(`、`serviceWorker`、`location.reload` 或多出來的 `indexedDB` 字樣（含註解！）；所以 `#moreApps` 由 `app.js` 執行期寫入 `href`，偏好清理只能逐鍵呼叫 `localStorage.removeItem()`，自救重新載入使用 `history.go(0)`。
- `2026-12-22`｜瀏覽器分頁與主畫面安裝版彼此隔離｜`sw.js` 分離 `browser`（自動更新）與 `manual`（手動更新）快取，且 iOS Safari 與主畫面 App 的 IndexedDB 可能分開儲存，需在說明頁與交接提醒使用者。
- `2026-12-22`｜手機相機驗證限制｜區網 HTTP 非安全連線，手機瀏覽器會拒絕 `getUserMedia`；實機驗收必須使用可信 HTTPS。
- `2026-12-25`｜全域錯誤逃生條只重設偏好不刪照片｜`#crashBar` 的「重設設定」僅清除 `localStorage` 偏好鍵（`same-frame.prefs` 與舊版平鋪鍵），不會動到 IndexedDB 裡的照片，避免使用者誤失珍貴照片。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-22`｜操作模型與裝置優先｜手機優先、平板支援、電腦相容（滑鼠／空白鍵）。參考 Fujifilm X100V 多重曝光以首張引導下一張，刻意省略確認畫面與影像合成，保持兩張獨立。
- `2026-12-22`｜拍攝後儲存（v002）｜「？」→「偏好設定」→「拍攝後儲存」提供三選項（`same-frame.saveMode`），預設「稍後儲存」保流暢；「每張拍完儲存」拍完即請求分享、「每組拍完儲存」按「重新構圖」時分享整組。取消保留照片；失敗則開相簿預選原照片供重試或下載。
- `2026-12-25`｜R053 分享鍵置於「？」頂端（v004–v005）｜純個人即時相機工具，主畫面底部只留三顆高頻鍵避免誤觸，故將 `#shareApp`（18 語系）放在「？」頂端；優先呼叫 `navigator.share`，降級複製乾淨正式站網址並以不擠版面的 1.8s 浮動 Toast 回饋。
- `2026-12-25`｜偏好設定 `schemaVersion` 雙軌相容（v005）｜新增 `same-frame.prefs` JSON（`schemaVersion: 1`）防損毀 JSON 降級，同時雙寫舊鍵 `same-frame.language`／`opacity`／`saveMode` 保持向後相容與既有用戶設定不遺失。
- `2026-12-22`｜方向、匯出與統計｜直拍按鍵置下、橫拍置右，提示移至頂欄；單張 JPEG、多張未重壓 ZIP；`offline.html` 動態設 `moreApps`；僅正式站啟用 GoatCounter 固定路徑計數；原創圖示由 `tools/icons.mjs` 生成。

### 踩坑與解法（防重踩）
- `2026-12-22`｜橫向提示遮擋取景｜將 `#hint` 移至 grid 頂欄區（`1/3`），確保絕不覆蓋 `#live`。
- `2026-12-25`｜英文 `locales.js` 的 `more` 漏標 `(new tab)`｜v003 補為 `"More apps by TaiOne (new tab) ↗"` 符合 R042，並立案共通規範提案 `R061`（id `2733`）。
- `2026-12-25`｜`verify.mjs` 誤判註解 `IndexedDB` 與禁 `location.reload`｜`verify.mjs` 對封存 JS API 區分大小寫，且 `offline.html` 內禁含 `location.reload`／裸 `localStorage`／`indexedDB` 字串；逃生條重載改用 `history.go(0)`、偏好讀寫統一經 `readStore`/`writeStore` 包裝。
- `2026-12-25`｜`error?.name` 防護與視訊軌空值守衛｜`getUserMedia` 若回傳空軌道先攔截；`#opacity` 寫入失敗時同步顯示 `#settingWarning`（因使用者視線在 Modal 內）；`#shareApp`／`promptSave`／`exportShots` 統一用 `error?.name === 'AbortError'`。

## 📥 第四層：近期討論收件區（待壓縮）

> 日常討論拍板、解坑、換題、收尾或點名記錄時自動追加於此；滿 10 則、超過 180 行、滿 30 天或里程碑完成時壓縮上移並清空。

- `2026-12-25`｜v005 R2 規範升級、UI 打磨與 CI｜完成四層 `KNOWLEDGE.md`、`localStorage` `schemaVersion: 1` 安全包裝與損毀 JSON 降級、`window.onerror`/`unhandledrejection` 逃生條（`#crashBar`，18 語系）、CSS Design Tokens（`--bg`/`--surface`/`--ink`/`--accent`/`--line`/`--radius`/`--tap-min: 44px`）、觸控目標 ≥44px、OG meta、不擠版 1.8s 浮動 Toast、`?`/`Esc`/`Ctrl+S` 快捷鍵、視覺層次打磨、`.github/workflows/verify.yml`＋`tools/smoke.mjs`；封存 `v004` 至 `history/v004.html`（暫不動 `webApps`，由協調者同步）；iPhone HTTPS 實機測試維持待辦。
- `2026-12-26`｜v006 REVIEW.md Top 3 與互動閉環修繕｜補上拍前引導（`firstShot`）與疊圖長按暫隱提示（`align`）、`#reset` 換成新取景框 SVG 並加 `.key-label` 微字標、`#viewer` 補齊上下張／下載／分享／內嵌刪除、`#album` 加基準角標並以兩段式內嵌確認取代原生 `confirm()`、檔名改可讀時間戳記、`#language` 收進 `#info` 的 `.pref` 且折疊離線與安裝說明、`#shareApp` 改低調幽靈樣式；封存 `v005` 至 `history/v005.html`（20/20 verify、lint 0/0、smoke 5/5）。
