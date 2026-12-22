# 換你拍 Same Frame 交接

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
