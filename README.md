# Live Poker Ledger

现场扑克记账与手牌复盘。默认使用台湾繁体中文，可在设置切换为简体中文或 English。

**[Android 下载 APK](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk)　·　[iPhone 打开安装页](https://hailiangloo.github.io/live-poker-ledger/)　·　[查看最新 Release](https://github.com/HailiangLoo/live-poker-ledger/releases/latest)**

## 安装

**Android**　下载 APK，点开安装。已经安装牌账的用户先导出完整备份，再覆盖安装，保留原有数据。最低支持 Android 9，建议使用更新的系统 WebView。

**iPhone**　用 Safari 打开上面的安装页，或扫描下方二维码。建议使用 iOS 17 或更高版本。

1. 点「分享」，向下找到「添加到主屏幕」。如果没看到，可在「编辑操作」中添加。
2. 如有「作为网页 App 打开」，保持开启，点「添加」。
3. 联网点开主屏幕的 Poker Ledger 图标，看到「可离线使用」后就能断网记账。建议从图标开始记第一笔，Safari 试用数据不会自动转到主屏幕版。

<img alt="用 iPhone 扫码打开安装页" src="docs/install.png" width="176" />

iPhone 使用主屏幕网页 App（PWA），无需下载 ZIP。安装菜单可参考 [Apple 的操作说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios)。

## 开始记账

- 打完牌点底部「＋」，选择档位，填写实领和时长，保存后在「明细」查看。时长可以直接改，结束时间保持固定。
- 实时记录可在「牌桌」选座和 BTN。独立的手牌历史与跑马分别记录。
- 在牌局中补记 All-in EV，可选填码量和死钱。填齐码量默认按各家全下分池。最大码超出第二大码的部分退回。主池、边池分别计算各家权益和净 EV，也支持手填。
- 现有档位按新台币、台北时间和固定场规计算。估算值请用实际结算金额核对。

## 数据和迁移

初次打开是空账本。牌局、玩家资料和笔记保存在本机，应用不会把账本发给网站或其他用户。网页版联网时会向 GitHub Pages 获取程序和更新。使用分析默认关闭，开启后只在本地统计，单独导出。

请定期在右上角设置选择「导出完整备份 · JSON」，iPhone 可选择「存储到『文件』」。清除网站数据、删除应用或设备存储紧张可能导致本地记录丢失。换设备时用「从完整备份恢复整本」，会替换当前账本。两端不会自动同步。请不要将备份上传至公开仓库或 Issues。

## 项目结构

- `docs/` 为可独立部署的静态页面。用 HTTPS 提供服务，保留相对路径和 `sw.js`。下载的 Web ZIP 适合自己部署。
- `android/` 包含本地 WebView 容器、AndroidManifest 和矢量图标，打包时将 `docs/` 文件放在 APK 的 `assets/` 根目录。签名私钥不随源码分发。
