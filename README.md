# TinyMC Online（开源版）

网页上的 Minecraft 风格沙盒游戏：单页加载、完整音效、**离线账户**、可以上传自己的皮肤，联机和云存档都走自建服务器。

这一版是从 [AuroraGamesStudio/TinyMC](https://github.com/AuroraGamesStudio/TinyMC) 二创而来，按 **GPL-3.0** 开源。

## 和原版的区别

| | 原版 | 这一版 |
| --- | --- | --- |
| 登录 | B站 Toy 账号 | **不需要登录**：在「皮肤和装饰」里填个玩家名就行（和原版 MC 的离线账户一样） |
| 皮肤 | 预设皮肤 + 按名字查正版皮肤 | 上面这些 **+ 上传自己的皮肤**（PNG / JPG / WebP，64×64 或旧版 64×32，高清 128/256 也行，Steve 经典手臂 / Alex 纤细手臂都能选） |
| 解锁 | 三连、关注 UP 主才能拿披风 / 联机 / 模组 | **B站 Toy SDK 读取**：关注 UP 主 → 动态披风；给视频 `BV1wtU7zZEGF` 三连（点赞+投币+收藏）→ 静态披风 + 正版皮肤；关注 + 三连 → 联机 + 模组；B站充电 → 大肥鱼宠物 / AI 大肥鱼 |
| B站 SDK | 页面里加载 `toy-sdk.js` | 已加载 `toy-sdk.js`：读取关注、三连（点赞/投币/收藏）与充电状态 |
| 联机 | 信令走第三方 frp 地址 | **自建服务器** `wss://api.catmeowgo.top/tinymc`（`server.js`，WebRTC 直连 + 信令） |
| 云存档 | 依赖 B站 账号 | **自建服务器**，按玩家名分区，换设备填同一个名字就能接着玩 |
| 模组 | 匠魂、农夫乐事等 | 这些都在 **+ 7 个自带玩法模组**（见下） |

### 自带的玩法模组（新增，全部可开关 / 直接生效）

| 模组 | 类型 | 说明 |
| --- | --- | --- |
| 信息 HUD | 辅助 | `F9` 开关：坐标、朝向、时间、附近生物数 |
| 常亮夜视 | 辅助 | `F10` 开关：不用火把也看得见 |
| 水下呼吸 | 辅助 | 泡在水里自动续上水下呼吸 |
| 吸血 | 玩法 | 每击杀一个生物回复 2 点生命 |
| 幸运矿工 | 玩法 | 挖矿石有 20% 概率多掉一份材料 |
| 精英掉落 | 玩法 | 打死生物有 8% 概率掉金锭或钻石 |
| 缓降 | 玩法 | `F7`：8 秒缓降，冷却 30 秒 |

游戏里输入 `/tmmods` 可以看到这张清单。模组全部走游戏自己的模组接口（`src/js/modapi.js` 的 `TinyMC.code`），出错只会记一条日志，不会影响游戏。

## 怎么玩

**在线玩**：打开 Pages 地址即可（首次加载约 46 MB，稍等）。

**本地运行**：

```bash
# 1. 构建（需要仓库里的 payload.original.bin 模板）
python3 build_payload.py     # 生成 payload.bin + toy_pkg/
python3 pack_for_toy.py      # 生成 payload_pkg.zip（网页版上传包）

# 2. 起本地静态服务（不能直接双击 file://）
cd payload_pkg && python3 -m http.server 8000
```

然后访问 <http://127.0.0.1:8000/>。

## 服务器（联机 + 云存档）

`server.js` 一个文件同时做两件事，只有一个依赖 `ws`：

```bash
npm i ws
PORT=8780 HOST=127.0.0.1 node server.js
```

| 接口 | 用途 |
| --- | --- |
| `wss://<域名>/p2p` | 本地房间的信令（房主 / 客人配对，世界内容走 WebRTC 点对点） |
| `GET /api/p2p/has?code=XXXX` | 邀请码是否存在 |
| `GET /api/health` | 运行状态 |
| `POST /api/cloud` | 云端存档列表 |
| `POST /api/cloud/push` | 上传改动过的区块（二进制，`OMCC` 容器） |
| `POST /api/cloud/<wid>` | 下载某个世界（`since` 之后的新区块） |
| `POST /api/cloud/<wid>/delete`、`/touch` | 删除 / 记一次“最近打开” |

云存档按**玩家名**分区（`off:<玩家名>`），每人默认 100 MB，7 天没打开自动清除；实际存在 `clouddata/` 下，可用 `CLOUD_DIR`、`CLOUD_QUOTA`、`CLOUD_EXPIRE_DAYS` 改。

客户端地址都在 `src/js/netconfig.js`：

```js
window.NET_CONFIG = {
  rooms: 'https://xz.honghemc.cn:8443',        // 原来的房间服务（皮肤查询等，可留空）
  p2p:   'wss://api.catmeowgo.top/tinymc',     // 联机信令
  cloud: 'https://api.catmeowgo.top/tinymc',   // 云存档
  share: ''
};
```

换个服务器只改这两行；临时测试可以在页面地址后面加 `?cloud=...`。

生产部署：`systemd` 托管 `node server.js`（`Restart=always`），前面挂 Cloudflare Tunnel / Nginx / Caddy 做 HTTPS，把域名下的 `/p2p`、`/api/*` 指到 8780。

## 联机怎么用

1. 进单人世界，按 `Esc` →「开房间」，得到一个邀请码（世界由房主设备提供，朋友之间 P2P 同步）；
2. 朋友在标题界面「多人游戏」里输入邀请码，或者在地址后面加 `?room=邀请码`；
3. 跨网络打洞失败时，可以在 `server.js` 里配自己的 TURN（`ICE_SERVERS` / `RELAY_ONLY`）。

> 原版的“公开房间”走的是官方房间服务（要账号），这一版保留入口但提示改用本地房间；想自己搭公开房间，用 `server.js` 再加一层大厅即可。

## 云存档怎么用

1. 「皮肤和装饰」里填玩家名（云存档就是这个身份）；
2. 玩单人世界，退出 / 每 10 分钟 / 关页面时自动上传；
3. 换设备用同一个玩家名 → 存档列表 →「云存档」→ 下载。

两台设备都改过同一个世界时不会合并，会问你想保留哪一份。

## 目录

```
src/js/            游戏主体脚本（97 个）
src/misc/          内联模组与辅助脚本（7 个）
soundpack/sfx/     音效（m4a），sounds.json 是事件表
index.html         加载器：取 payload.bin → 解压 → 写入整页
build_payload.py   主构建脚本（外壳 + src/ → payload.bin）
pack_for_toy.py    打网页上传包
pages/prepare.py   组装 Pages 站点
server.js          自建服务器（联机信令 + 云存档）
payload.original.bin  构建用的页面外壳模板
```

## 环境要求

- Python 3.9+（构建脚本只用标准库）
- Node.js 18+（服务器需要 `npm i ws`）
- 现代浏览器：WebGL2 + `DecompressionStream`（Chrome/Edge 80+、Firefox 113+、Safari 16.4+）

## 许可

GPL-3.0（见 `LICENSE`）。

- 游戏代码、界面改动：本项目作者，GPL-3.0
- 原始 TinyMC：AuroraGamesStudio（MIT → 本版按 GPL-3.0 发布）
- Minecraft 的名称、商标和部分原版素材版权归 Mojang Studios / 微软所有，本项目是非官方粉丝作品，永久免费、不盈利；权利人要求下架会立即配合。