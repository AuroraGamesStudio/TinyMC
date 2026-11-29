# webmc-bhv.pages.dev 整站源码备份

抓取时间：2026-11-28　来源：https://webmc-bhv.pages.dev/

## 站点其实只有两个文件

这个站是 Cloudflare Pages 上部署的单页游戏（YYMC，Minecraft 粉丝二创），做法很特别：

- `index.html` 只是个加载器（约 2 KB），负责 `fetch('payload.bin')` 并判断是否 gzip，然后 `document.write` 把真正的页面写进当前文档。
- `payload.bin` 才是整个网站的全部源码（gzip 压缩 13.8 MB，解开是 48 MB 的单个 HTML）。
- 页面里 1588 张贴图、59 段音频全部以 `data:` URL 内嵌在这份 HTML 里，所以没有别的图片/JS/CSS 目录可供下载。

结论：**扒下来的就是 index.html + payload.bin 两个文件，已全部在内；此外我把解压后的页面和拆分的分文件源码也一并整理好了。**

## 目录内容

| 文件/目录 | 说明 |
| --- | --- |
| `index.html` | 原始加载器，原样保存（2.1 KB） |
| `payload.bin` | 由 `src/` 重新打包的 TinyMC 版（gzip，13.2 MB），`index.html` 直接加载 |
| `payload.original.bin` | 原站原始压缩包备份（13.8 MB，外壳模板） |
| `webmc-standalone.html` | 解开后的完整页面（48 MB），所有素材内嵌，双击即可离线打开 |
| `src/` | 从页面里还原的分文件源码，104 个文件（40 MB），全部通过 `node --check` 语法校验 |
| `文件清单.txt` | src/ 下每个文件的大小与路径 |
| `运行截图.png` | 本地跑起来的截图（首次进入的协议页） |

`src/` 是按页面里的分段注释 `/* ==== js/xxx.js ==== */` 切出来的，路径与作者工程里的路径一致：

- `src/js/` 97 个文件：引擎与玩法主体，例如 `world.js`（世界与区块）、`render.js` / `render2.js`（渲染）、`blocks.js` / `blockdata.js` / `itemdata.js`（方块物品数据）、`assets.js`（1.9 MB 贴图字典）、`sound.js`、`ui.js`、`net.js`（联机）、`p2p.js`、`account.js`、`ai.js`（AI 同伴）、`worldgen*.js`（地形生成）等。
- `src/misc/` 7 个文件：`tconstruct_bundle_inline.js`（匠魂）、`farmersdelight_bundle_inline.js`（农夫乐事）两个模组的内联打包版，`mods_data.js`、`mods_code.js`，以及标题背景动画、fflate 解包、模组导入等。

注意：线上跑的就是那份 48 MB 单文件，`src/` 只是为读改方便切出来的**还原版**，不会自动和单文件同步——改完要重新塞回 `webmc-standalone.html` 才生效。

## 怎么跑

1. 完整复刻线上行为（推荐）：把 `index.html` 和 `payload.bin` 放在同一个目录，起一个本地 HTTP 服务，访问 `index.html`。
   ```
   python3 -m http.server 8000
   ```
   已在本地验证：标题变为 YYMC、渲染出 3 个 canvas，与原站一致。
2. 纯离线：直接双击 `webmc-standalone.html`。素材全内嵌，能进游戏；但 `file://` 下浏览器禁止 fetch 和 Worker，区块线程与音效会退回降级模式，建议还是用上面的 HTTP 方式。

## 重新打包（TinyMC 版）

- 现在的 `payload.bin` 不再是原站原包：它是 `build_payload.py` 把 `src/` 按 `/* ==== 名称 ==== */` 分段塞回原始外壳后 gzip 出来的，品牌名已统一为 TinyMC。
- 改完 `src/` 后执行 `python3 build_payload.py` 就会重新生成；原始页面外壳取自 `payload.original.bin`，不会被覆盖。
- 打包时还会：美化页内启动加载条（`#boot` 深色样式）；剥掉原文末「粉丝修复补丁」里全解锁/去登录/去门槛那几条，只保留移除 AIGC 提示——登录、关注、三连恢复游戏原样，走真实流程。
- 改名时跳过 base64 数据块，避免把贴图里的随机字符串改坏。

## TinyMC 的设定

- **品牌名**：页面标题、启动页、水印、日志统一为 TinyMC；模组包扩展名 `.tinymc`，存储键 `tinymc-usermods`（旧键 `yymc-usermods`、`TinyMC-usermods` 里的模组会自动并进来）。
- **作者**：UP 主「猫猫虫出动喵」，B站 UID `3461582916946644`（`js/toy.js` 的 `AUTHOR_MID`，关注跳转/主页都在这里）。
- **Toy SDK**：`index.html` 的 `<head>` 加载官方 `toy-sdk.js`（`window.toy`）；`js/toy.js` 优先用官方 SDK（用户资料、关注、三连、导航、二维码、分享、容器模式、页面关闭、输入检测都走它），SDK 没有或没回应时才退回原来的 `postMessage` 宿主协议。本地测试可加 `?toymock=1` 用模拟面板切换登录/关注/三连。
- **加载页**：`index.html` 是新的加载器，带下载进度、解压进度、轮播小提示、失败重试按钮；`webmc-standalone.html` 由当前 payload 直接解压生成（`zcat payload.bin > webmc-standalone.html` 即可同步）。
## 上传到 B站 Toy 平台

- 跑 `python3 build_payload.py` 会同时生成 `toy_pkg/` 和 `toy_pkg.zip`（`index.html` 在 zip 根目录，11 KB，远低于单页 1 MB 上限）。
- `index.html` 只留结构；所有脚本拆成同目录 `js/*.js`（文件名已 ASCII 化）。
- 脚本由一个很小的加载器（`js/loader.js`）按原顺序逐个取回、再按原顺序执行，然后触发 `load` 让游戏启动；所以单个 JS 文件即使超过 1 MB 也不影响（平台限制只认解压后的 `index.html`）。
- 上传时选「选择文件」直接选 `toy_pkg.zip` 即可。


## 原站本身就缺的 3 个文件

页面还会请求这几个文件，但服务器上**根本没有发布**（任何请求都返回那个 2 KB 的加载器页），线上也一样 404：

- `js/chunk_worker.js`（区块装饰/网格化线程，缺失后控制台报 `[区块线程出错]`，退回主线程）
- `js/sound_events.js`（HTTP 下的音效事件表；`file://` 时才用的 `js/sounds.js` 也没发布）
- `js/emoji.webp`（游戏内彩色 emoji 图集，缺失后改用系统字体渲染）

这三样在源码里没有内联备份，所以扒不下来，属于作者部署时漏传。要完全修好只能自己补。

## 归属

内容为 Minecraft 粉丝二创（作者署名见游戏内协议页），工程里的匠魂、农夫乐事模组为 MIT 协议。这份备份建议只作本地研究、学习和存档用，对外分发请遵守原作者声明与 Minecraft 相关素材的版权要求。
