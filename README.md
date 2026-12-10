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

## Android

```
npm run build                 # 先產生 dist/index.html
cd android && ./gradlew assembleDebug    # → app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest   # 桌寵行為與資料驗證的單元測試
```

需要 JDK 17 以上與 Android SDK（platform 36、build-tools 36），並設定 `ANDROID_HOME`。

- 遊戲本體：用 WebView 載入 APK 內的 `dist/index.html`。網址是 `https://appassets.androidplatform.net`，因此 IndexedDB 與存檔的行為和網頁版相同。
- 桌面寵物：原生 Kotlin 懸浮視窗（`OverlayService`），播放遊戲匯出的角色動畫圖集。
  - 在遊戲「設定 → 桌面寵物」選角色後啟動。
  - 打開 App 時寵物會先回家；離開 App 後再出來。
  - 在桌面上摸、拋、叫醒寵物，都會在回到遊戲時寫進日誌與心情。
