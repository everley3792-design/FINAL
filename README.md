# OC Shimeji v4

原創 OC 生活模擬＋Android 懸浮桌寵。重建中，計畫見 `docs/00_REFACTOR_PLAN.md`，進度見 `docs/DEVLOG.md`。

```
npm install
npm run dev      # 開發伺服器
npm test         # 單元測試
npm run build    # 輸出 dist/index.html（單檔，可直接開啟）
npm run perf     # 對建置檔跑效能預算（需 Playwright）
```

`legacy/oc-shimeji_v3.3.html` 為舊版原檔，唯讀保留；新版首次啟動會自動匯入其資料並保留原始快照。
