# DEVLOG

## 2026-12-09 · Session 1 — 盤點與計畫
- 匯入 v3.3 單檔為 `legacy/oc-shimeji_v3.3.html`（唯讀基準、遷移來源）。
- 實測：首頁 300 幀中 11.3% 長幀（最差 66.8 ms）；`.actor/.cd/.a-shadow` 每幀約 8 次樣式寫入；57 個存活 setInterval；7,151 DOM 節點。
- 任務領取：乾淨存檔可領；根因判定為 5 套任務系統＋3 層 questTap 包裝＋收據與完成旗標分屬不同 store 導致不同步且無錯誤提示。
- 產出 `docs/00_REFACTOR_PLAN.md`。尚未修改任何遊戲程式碼，等待使用者確認三項衝突後開始 P1。

## 2026-12-09 · Session 1 — Phase 1（地基）第一批
使用者確認：2D 引擎＋2.5D 外觀、依計畫重建、雲端建置 APK。

**新增**
- 專案：Vite 5 + TypeScript 5（strict）+ PixiJS 8 + Preact/Signals，輸出單一 HTML（`dist/index.html`，可獨立遊玩、亦作為 Android assets）。
- `src/core/clock.ts` GameClock：唯一時鐘；可調時刻、流速（暫停／1–8×）、天氣、季節；遊戲日序號 `dayIndex()` 供所有每日系統使用（修正 B5 的結構根因）。
- `src/core/save.ts`：IndexedDB `ocs4`，整份存檔單一交易寫入；`applyGrant()` 為唯一發獎／扣款入口，收據、金幣、庫存、任務旗標同一次變更（修正 B3 的結構根因）；遷移鏈與欄位補齊。
- `src/core/legacy.ts`：讀取 v3.x 全部 `ocs.*` localStorage 與 3 個 IndexedDB，完整快照進 `doc.legacy`，舊資料不刪除；目前已對映金幣、主題、震動、首次遊玩旗標。
- `src/core/quality.ts`：高畫質／平衡／省電／自訂效能預算，即時套用（FPS、解析度、粒子、環境動態）。
- `src/render/*`：單一渲染迴圈；天空時段漸層、日月軌跡、星空、雲、海浪、低多邊形小島／樹／房屋（暫代美術）、夜晚窗光、雨雪粒子、環境色乘算；時間跳轉以緩動過渡不閃爍；分頁隱藏時停止渲染。
- `src/ui/*`：設計 token（淺／深色）、HUD 四角、底部 5 入口導覽、唯一 Sheet 元件（下滑關閉、返回鍵、Esc）、時間天氣季節控制面板、設定面板。尚未重建的區塊明確標示所屬階段，不放假按鈕。
- `tests/core.test.ts`：9 項（時鐘連續性、暫停、同日調時、天氣穩定、收據去重、防超支與負庫存、存檔往返、遷移補欄位、舊資料對映）。
- `tools/perf-budget.mjs`：建置檔效能預算（長幀 < 5%、DOM < 800、閒置每幀 DOM 突變 ≈ 0、無 console error）。

**驗證**
- `npm test`：9/9 通過。`tsc --noEmit` 無錯。
- 效能預算（headless Chromium，412×900）：長幀 0.3%（v3.3 為 11.3%）、DOM 45 節點（v3.3 為 7,151）、閒置 DOM 突變 0／幀、0 錯誤。
- 截圖檢查：黃昏、清晨、深夜、雨天、時間面板皆正常。

**尚未完成（P1 剩餘 → 下一個 Session）**
- 將 legacy 角色（`oc-shimeji/chars`）、物品、關係對映至新 schema（需配合 P2 角色資料結構）。
- 備份匯出／匯入檔案 UI。
- 4× CPU 節流下的效能預算；Android WebView 實測。
- 接著進入 P2：分件骨架角色 rig、步態、次級動畫、三隻預設貓重建、點選切換操控＋環狀選單、上下滑摸摸。
