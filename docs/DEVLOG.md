# DEVLOG

## 2026-12-09 · Session 1 — 盤點與計畫
- 匯入 v3.3 單檔為 `legacy/oc-shimeji_v3.3.html`（唯讀基準、遷移來源）。
- 實測：首頁 300 幀中 11.3% 長幀（最差 66.8 ms）；`.actor/.cd/.a-shadow` 每幀約 8 次樣式寫入；57 個存活 setInterval；7,151 DOM 節點。
- 任務領取：乾淨存檔可領；根因判定為 5 套任務系統＋3 層 questTap 包裝＋收據與完成旗標分屬不同 store 導致不同步且無錯誤提示。
- 產出 `docs/00_REFACTOR_PLAN.md`。尚未修改任何遊戲程式碼，等待使用者確認三項衝突後開始 P1。
