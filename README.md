<div align="center">
<img src="docs/icon-180.png" alt="" width="76" />

# Live Poker Ledger

現場撲克記帳、手牌回放與 All-in EV

**[下載 Android 版](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk)　｜　[在 iPhone 上開啟](https://hailiangloo.github.io/live-poker-ledger/)　｜　[最新版本與更新說明](https://github.com/HailiangLoo/live-poker-ledger/releases/latest)**

繁體中文（臺灣）預設　·　简体中文　·　English

</div>

## 選擇你的裝置

| 裝置 | 安裝方式 |
| --- | --- |
| Android | [下載已簽署的 APK](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk)，點開安裝。已安裝「牌帳」的使用者請先匯出備份，直接更新即可。支援 Android 9 以上，建議使用新版 Android System WebView。 |
| iPhone | 用 Safari 開啟[安裝頁面](https://hailiangloo.github.io/live-poker-ledger/)，加入主畫面。建議使用 iOS 17 以上。這是可離線使用的網頁 App，無須下載 ZIP。 |
| 電腦 | 用瀏覽器開啟[網頁版](https://hailiangloo.github.io/live-poker-ledger/)，可用自己的備份在大螢幕上複盤。 |

### iPhone 加入主畫面

<img src="docs/install.png" alt="用 iPhone 相機掃描，開啟安裝頁面" width="144" align="right" />

1. 用相機掃描 QR Code，或在 Safari 打開上方連結。若從通訊軟體點開，請先切到 Safari。
2. 點「分享」，往下找到「加入主畫面」。找不到時，可從選單底部的「編輯動作」加入。
3. 如果有「打開為網頁 App」選項，請保持開啟，再點「加入」。
4. 連網點開主畫面的 **Poker Ledger** 圖示。看到「可離線使用」後就能斷網記帳。

請從主畫面圖示開始記第一筆。若已在 Safari 試記，請先匯出備份，再從主畫面開啟並匯入。兩邊的資料不會自動同步。

<br clear="right" />

## 介面預覽

| 戰績總覽 | 賽後補記 | 手牌回放 |
| :--: | :--: | :--: |
| <img src="media/overview.png" width="245" alt="本月淨利、行政費與走勢" /> | <img src="media/session.png" width="245" alt="修改時長、估算實領及評分" /> | <img src="format/replay.png" width="245" alt="從翻前逐步回放到河牌" /> |

畫面使用虛構資料。首次開啟時，帳本與玩家庫皆為空白。

## 第一場怎麼記

| 想做的事 | 操作 |
| --- | --- |
| 打完才記帳 | 點下方「＋」選擇檔位，填實領，按右上角時長即可固定結束時間、倒推入座時間。可順手評分，例如 B+。 |
| 邊打邊記 | 到「牌桌」安排座位、本人與 BTN。可先排人，選擇檔位開桌才計時。 |
| 複盤一手牌 | 從「玩家庫」進入「手牌歷史」，記錄盲注、後手、底牌和各街行動，再逐步回放。獨立手牌不影響損益。 |
| 補記跑馬 | 到「明細」點開牌局，新增或編輯 All-in EV。可選填各家碼量及死錢，主池與邊池分別計算權益和淨 EV。 |
| 看長期結果 | 從「總覽」切換日期、檔位與牌日，查看淨利、行政費、All-in EV 和 EV Diff。 |

預設以新臺幣計價，時間採臺北時間，每天 08:00 切換牌日。限時桌有 2,300、6,600、11,000 三個檔位。估算實領採用固定場規，請以現場實領金額為準。

填齊各家碼量時，程式假設各家全下，最大碼只跟到第二大碼，未跟注部分退回。死錢只加進主池。若有人保留後手，請改用手動分池。

## 備份與換機

初次使用是空帳本。牌局、玩家資料和筆記保存在裝置上，程式不會將帳本傳至 GitHub。網頁版連網時會向 GitHub Pages 取得程式與更新。使用分析預設關閉，啟用後僅在本機統計，另行匯出。

- **備份**　從右上角設定選「匯出完整備份 · JSON」，iPhone 可選「儲存到『檔案』」。定期將備份保存在 App 以外的位置，尤其在刪除 App、清除網站資料和換機前。
- **換機**　在新裝置匯入完整備份。整本還原會取代現有帳本，想保留本機資料時請選合併匯入。
- **外部牌譜**　請先看[手牌歷史格式與轉檔指南](format/README.md)。只匯入行動線的範例不會新增帳目。

請勿在公開的 Issues、討論或程式碼中上傳個人備份或真實玩家資料。

## 給開發者與資料整理 Agent

[格式說明](format/README.md)　·　[JSON Schema](format/hand-history.schema.json)　·　[虛構範例](format/example.json)　·　[離線檢查工具](format/check-hands.cjs)

`docs/` 是可獨立部署的靜態網站。使用 HTTPS 並保留相對路徑及 `sw.js`。Release 中的 Web ZIP 供自行部署。`android/` 提供本機 WebView 容器、AndroidManifest 和向量圖示，打包時將 `docs/` 的程式檔放入 APK 的 `assets/` 根目錄。簽署金鑰不隨原始碼散布。
