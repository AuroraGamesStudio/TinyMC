// 猫猫激战（本地自带版本）：账号 / 签到 / 公告 / 皮肤 / 排位资料等服务统一走自己的服务器代理
// （代理补 B站 Toy 来源头，服务器地址见 TinyMC server.js 的 /catfight-api）
// p2p：真人联机的本地房间信令直接用自建联机服务，画面与数据在玩家之间 WebRTC 直连。
window.NET_CONFIG = {
  rooms: 'https://api.catmeowgo.top/tinymc/catfight-api',
  p2p: 'wss://api.catmeowgo.top/tinymc',
  pm: 'https://api.catmeowgo.top/tinymc/catfight-api/potato',
  share: '',
  probe: { a: 'https://api.catmeowgo.top/tinymc/catfight-api/probe', b: 'https://api.catmeowgo.top/tinymc/catfight-api/probe' }
};
