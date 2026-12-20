// Where the room service is (multiplayer/rooms): its HTTPS address, e.g. 'https://mc.example.com'.
// share: the page address put into invite links (default: this page's own); ?rooms=<address> overrides rooms for testing.
// cloud: 云存档服务器（自建，和联机信令同一台）；?cloud=<address> 可以在页面地址里临时换掉，方便测试。
window.NET_CONFIG = {
  // 其它需要服务器的功能（公告、签到、股东名单、皮肤查询、反馈、公开房间列表…）也全部走自建服务器
  rooms: 'https://catmeowgo.top/tinymc',

  // 自建联机服务器（本地房间的信令）。只放这一个地址：wss/ws 都行。
  // catmeowgo.top 的 /tinymc 目录 → Cloudflare Pages Function 代理 → vip.zj.frp.one:31212 → 本机 8780
  p2p: 'wss://catmeowgo.top/tinymc',

  // 云存档：同一台自建服务器、同一个目录（server.js 里的 /api/cloud 系列接口）
  cloud: 'https://catmeowgo.top/tinymc',

  share: ''
};