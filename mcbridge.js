'use strict';
// TinyMC Online ↔ 原版 Minecraft Java 服务器（离线模式）网关
// 用 mineflayer（minecraft-protocol 多版本）连接目标服务器，把地形/聊天/玩家列表转成简化 JSON 推给浏览器客户端。
// 浏览器不能直连 TCP，所以由本服务（跑在 api.catmeowgo.top 那台服务器上）做桥：
//   - HTTP 会话模式（主用，走和 /api 一样的 HTTPS 长轮询，最稳）：/api/mc/session /api/mc/poll /api/mc/cmd
//   - WebSocket 模式（备用）：/mcws
const mineflayer = require('mineflayer');
const mc = require('minecraft-protocol');
const Vec3 = require('vec3');
const { WebSocketServer } = require('ws');

function parseAddr(s) {
  s = String(s || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
  let host = s, port = 25565;
  const m = /^\[([^\]]+)\](?::(\d+))?$/.exec(s) || /^([^:]+)(?::(\d+))?$/.exec(s);
  if (m) { host = m[1]; if (m[2]) port = +m[2]; }
  return { host, port };
}

function textOf(d) {
  if (!d) return '';
  if (typeof d === 'string') return d;
  let t = d.text || '';
  if (d.extra) for (const e of d.extra) t += textOf(e);
  return t;
}

function ping(host, port, cb) {
  try {
    mc.ping({ host, port: +port || 25565, closeTimeout: 8000 }, (err, res) => {
      if (err) return cb(err);
      cb(null, {
        ok: true,
        version: res.version && res.version.name,
        protocol: res.version && res.version.protocol,
        players: res.players ? { online: res.players.online, max: res.players.max } : null,
        motd: textOf(res.description).slice(0, 200),
        icon: res.favicon || null
      });
    });
  } catch (e) { cb(e); }
}

const RADIUS = 3; // 以出生点为中心推送 ±3 区块（7x7）的地形

// 根据服务器状态查询（ping）结果选择 mineflayer 要用的具体版本：
// 优先按协议号匹配 minecraft-data 的版本表，且必须是 minecraft-protocol 支持的版本；其次按版本名猜；都失败返回 false（交给 autoVersion）
function resolveVersion(host, port, cb) {
  let done = false;
  const finish = (v, info) => { if (done) return; done = true; cb(null, v, info); };
  try {
    mc.ping({ host, port: +port || 25565, closeTimeout: 6000 }, (err, res) => {
      if (err) { if (!done) { done = true; cb(err); } return; }
      let chosen = false, why = '';
      try {
        const md = require('minecraft-data');
        const supportedList = mc.supportedVersions || [];
        const supported = new Set(supportedList);
        const protocol = res.version && res.version.protocol;
        const name = String(res.version && res.version.name || '');
        const pcv = (md.versions && md.versions.pc) || [];
        let cands = pcv.filter(v => v && v.version === protocol && supported.has(v.minecraftVersion)).map(v => v.minecraftVersion);
        // 版本名里带的数字（如 "Paper 1.12.2" / "1.12.2"）也试一下
        const names = [name].concat(name.match(/(\d+\.)+\d+/g) || []);
        for (const n of names) {
          let vv = null; try { vv = md.versionsByMinecraftVersion.pc[n]; } catch (e) { }
          if (vv && supported.has(vv.minecraftVersion) && cands.indexOf(vv.minecraftVersion) < 0) cands.push(vv.minecraftVersion);
        }
        // 同大版本兜底：1.12.x → 1.12.2
        if (!cands.length) {
          const major = (name.match(/(\d+\.\d+)/) || [])[1];
          if (major) { const same = supportedList.filter(v => v.indexOf(major + '.') === 0); if (same.length) cands.push(same[same.length - 1]); }
        }
        chosen = cands[0] || false;
        why = 'protocol=' + protocol + ' name=' + name + ' → ' + chosen;
      } catch (e) { why = 'resolve err ' + (e && e.message); }
      finish(chosen, { info: res, why });
    });
  } catch (e) { if (!done) { done = true; cb(e); } }
}

// 一次连接会话：send(obj) 把消息发给浏览器端，handle(msg) 接收浏览器端指令，close() 结束
function createClient(send) {
  let bot = null, spawned = false, mcData = null, timer = null;
  let centerCx = 0, centerCz = 0;
  const sentCols = new Set();
  let lastEnt = '', lastInv = '', lastHp = '';
  const pushEntities = (b) => {
    if (!b || !spawned || !b.entities) return;
    const out = [];
    let self = b.entity;
    for (const id in b.entities) {
      const e = b.entities[id];
      if (!e || e === self || !e.position) continue;
      const p = e.position;
      let dx = p.x - (self && self.position ? self.position.x : 0), dz = p.z - (self && self.position ? self.position.z : 0);
      if (dx * dx + dz * dz > 96 * 96) continue;
      let kind = e.type === 'player' ? 'player' : (e.type === 'mob' ? 'mob' : e.type === 'object' ? 'object' : 'other');
      let nm = e.username || e.name || e.displayName || e.type || '?';
      out.push({ id: e.id, k: kind, n: String(nm).slice(0, 40), x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, z: Math.round(p.z * 10) / 10, yaw: Math.round((e.yaw || 0) * 10) / 10 });
    }
    const js = JSON.stringify(out);
    if (js !== lastEnt) { lastEnt = js; send({ t: 'entities', list: out }); }
  };
  const pushInv = (b) => {
    if (!b || !spawned || !b.inventory) return;
    let items = [];
    try { items = b.inventory.items().map(it => ({ slot: it.slot, name: it.name, n: it.count, d: String(it.displayName || it.name).slice(0, 40) })); } catch (e) { return; }
    const js = JSON.stringify(items);
    if (js !== lastInv) { lastInv = js; send({ t: 'inv', items }); }
  };

  const killBot = (why) => {
    if (timer) { clearInterval(timer); timer = null; }
    const b = bot; bot = null; spawned = false;
    if (b) { try { b.quit(why || 'quit'); } catch (e) { } }
  };

  const sendColumn = (b, cx, cz) => {
    const key = cx + ',' + cz;
    if (sentCols.has(key)) return;
    let col = null;
    try { col = b.world.getColumnAt(new Vec3(cx * 16, 0, cz * 16)); } catch (e) { col = null; }
    if (!col) return;
    sentCols.add(key);
    let y0 = 0, y1 = 255;
    try {
      const v = mcData && mcData.version;
      if (v && typeof v.minY === 'number') y0 = v.minY;
      if (v && typeof v.worldHeight === 'number') y1 = (v.minY || 0) + v.worldHeight - 1;
      else if (y0 < 0) y1 = y0 + 383;
    } catch (e) { }
    const pal = [], palMap = new Map(), data = [];
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        for (let y = y0; y <= y1; y++) {
          let st = 0;
          try { st = col.getBlockStateId(new Vec3(x, y, z)); } catch (e) { break; }
          if (!st) continue;
          const info = mcData && mcData.blocksByStateId && mcData.blocksByStateId[st];
          const nm = info && info.name;
          if (!nm || nm === 'air' || nm === 'cave_air' || nm === 'void_air') continue;
          let pi = palMap.get(nm);
          if (pi === undefined) { pi = pal.length; pal.push(nm); palMap.set(nm, pi); }
          data.push(cx * 16 + x, y, cz * 16 + z, pi);
        }
      }
    }
    if (data.length) send({ t: 'chunk', cx, cz, pal, data });
  };

  const scan = () => {
    const b = bot;
    if (!b || !spawned || !b.world) return;
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      for (let dz = -RADIUS; dz <= RADIUS; dz++) sendColumn(b, centerCx + dx, centerCz + dz);
    }
  };

  function handle(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      killBot('rejoin');
      sentCols.clear();
      const { host, port } = parseAddr(m.host);
      const name = (String(m.name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16)) || 'TinyPlayer';
      if (!host) return send({ t: 'error', msg: '服务器地址不对' });
      send({ t: 'log', msg: '正在连接 ' + host + ':' + port + '，查询服务器版本…' });
      resolveVersion(host, port, (perr, ver, extra) => {
        if (perr) return send({ t: 'error', msg: '连接失败（查不到服务器状态）：' + (perr.code || perr.message || perr) });
        let b;
        try {
          b = mineflayer.createBot({ host, port: +port || 25565, username: name, auth: 'offline', version: ver || false, hideErrors: true, logErrors: false, checkTimeoutInterval: 60000 });
        } catch (e) { return send({ t: 'error', msg: '创建连接失败：' + (e && e.message || e) }); }
        bot = b;
        if (extra && extra.why) send({ t: 'log', msg: '版本匹配：' + extra.why });
        attachBotHandlers(b);
      });
      return;
      // 以下旧逻辑由 attachBotHandlers 接管（保留 killBot/sentCols 状态）
      function attachBotHandlers(b) {
      b.once('login', () => { if (b === bot) send({ t: 'log', msg: '已登录（协议版本 ' + (b.version || '?') + '），正在进入世界…' }); });
      let ready = false;
      const becomeReady = () => {
        if (b !== bot || ready) return;
        ready = true; spawned = true;
        try { mcData = require('minecraft-data')(b.version); } catch (e) { mcData = null; }
        const pos = b.entity && b.entity.position || { x: 0, y: 64, z: 0 };
        centerCx = Math.floor(pos.x) >> 4; centerCz = Math.floor(pos.z) >> 4;
        send({
          t: 'spawn', x: pos.x, y: pos.y, z: pos.z, version: b.version,
          dimension: b.game && b.game.dimension,
          players: b.players ? Object.keys(b.players).filter(n => n !== b.username) : []
        });
        scan();
        timer = setInterval(() => {
          scan(); pushEntities(b); pushInv(b);
          try { const hp = JSON.stringify([b.health, b.food]); if (hp !== lastHp) { lastHp = hp; send({ t: 'state', health: b.health, food: b.food }); } } catch (e) { }
        }, 1500);
        try {
          b.world.on('chunkColumnLoad', (corner) => {
            if (b !== bot || !spawned) return;
            const cx = Math.floor(corner.x) >> 4, cz = Math.floor(corner.z) >> 4;
            if (Math.abs(cx - centerCx) <= RADIUS && Math.abs(cz - centerCz) <= RADIUS) sendColumn(b, cx, cz);
          });
        } catch (e) { }
      };
      b.once('spawn', becomeReady);
      b.once('game', () => setTimeout(becomeReady, 400));
      b.on('blockUpdate', (oldB, newB) => {
        if (b !== bot || !spawned || !newB) return;
        const p = newB.position;
        send({ t: 'block', x: p.x, y: p.y, z: p.z, name: newB.name || '' });
      });
      b.on('messagestr', (msg) => { if (b === bot) send({ t: 'chat', text: String(msg).slice(0, 500) }); });
      b.on('playerJoined', (p) => { if (b === bot && p && p.username !== b.username) send({ t: 'sys', text: p.username + ' 加入了游戏' }); });
      b.on('playerLeft', (p) => { if (b === bot && p) send({ t: 'sys', text: p.username + ' 离开了游戏' }); });
      b.on('kicked', (reason) => {
        if (b !== bot) return;
        let r = ''; try { r = typeof reason === 'string' ? reason : (JSON.stringify(reason) || ''); } catch (e) { r = String(reason); }
        send({ t: 'kicked', reason: r.slice(0, 300) });
      });
      b.on('error', (err) => {
        if (b !== bot) return;
        send({ t: 'error', msg: String(err && err.message || err).slice(0, 300) });
      });
      b.on('death', () => { if (b === bot) send({ t: 'death' }); });
      b.on('spawn', () => {
        if (b !== bot || !spawned) return;
        const p = b.entity && b.entity.position;
        if (p) send({ t: 'respawn', x: p.x, y: p.y, z: p.z });
      });
      b.on('end', (reason) => {
        if (b !== bot) return;
        if (timer) { clearInterval(timer); timer = null; }
        bot = null; spawned = false;
        send({ t: 'end', reason: String(reason || '') });
      });
      } // end attachBotHandlers
    } else if (m.t === 'chat') {
      const b = bot;
      if (b && spawned) { try { b.chat(String(m.text || '').slice(0, 256)); } catch (e) { } }
    } else if (m.t === 'dig') {
      const b = bot;
      if (b && spawned) {
        try {
          const x = Math.floor(+m.x), y = Math.floor(+m.y), z = Math.floor(+m.z);
          const blk = b.blockAt(new Vec3(x, y, z));
          if (blk && blk.name !== 'air' && blk.name !== 'cave_air' && blk.name !== 'bedrock') {
            Promise.resolve(b.dig(blk)).catch(() => send({ t: 'sys', text: '挖不动：' + blk.name + '（可能工具/权限不够）' }));
          }
        } catch (e) { }
      }
    } else if (m.t === 'place') {
      const b = bot;
      if (b && spawned) {
        try {
          const x = Math.floor(+m.x), y = Math.floor(+m.y), z = Math.floor(+m.z);
          const f = (+m.face) | 0;
          const dirs = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
          const d = dirs[f] || [0, 1, 0];
          const ref = b.blockAt(new Vec3(x, y, z));
          if (ref && b.inventory) {
            const items = b.inventory.items().filter(it => { try { const d2 = b.registry && b.registry.itemsByName && b.registry.itemsByName[it.name]; return d2 && d2.id < 4096 && /block|planks|stone|dirt|cobble|wool|log|glass|brick|sand|wood|leaves|concrete|terracotta/i.test(it.name); } catch (e) { return false; } });
            if (!items.length) { send({ t: 'sys', text: '背包里没有可放置的方块' }); return; }
            const it = items[0];
            Promise.resolve(b.equip(it, 'hand')).then(() => b.placeBlock(ref, new Vec3(d[0], d[1], d[2]))).catch(() => send({ t: 'sys', text: '放不上去（可能被挡住或没有权限）' }));
          }
        } catch (e) { }
      }
    } else if (m.t === 'quit') {
      killBot('quit');
      send({ t: 'end', reason: 'quit' });
    }
  }

  return { handle, close: () => killBot('bye') };
}

// ---------------- WebSocket 模式 ----------------
function attach(server, opts = {}) {
  const path = opts.path || '/mcws';
  const wss = opts.wss || new WebSocketServer({ server, path, maxPayload: 1 << 20 });
  wss.on('connection', (ws) => {
    const send = (o) => { try { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } catch (e) { } };
    const cli = createClient(send);
    ws.on('close', () => cli.close());
    ws.on('error', () => cli.close());
    ws.on('message', (buf) => { let m; try { m = JSON.parse(String(buf)); } catch (e) { return; } cli.handle(m); });
  });
  return wss;
}

// ---------------- HTTP 长轮询会话模式（主用） ----------------
const sessions = new Map();
function httpSession(host, name) {
  const sid = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const q = [], waiters = [];
  let lastSeen = Date.now();
  const send = (o) => {
    q.push(o);
    lastSeen = Date.now();
    while (waiters.length) { try { waiters.shift()(); } catch (e) { } }
  };
  const cli = createClient(send);
  sessions.set(sid, { q, waiters, cli, lastSeen });
  cli.handle({ t: 'join', host, name });
  return sid;
}
function httpPoll(sid, since, waitMs, cb) {
  const ses = sessions.get(sid);
  if (!ses) return cb([], true);
  ses.lastSeen = Date.now();
  const sinceN = Math.max(0, Math.floor(since) || 0);
  if (ses.q.length > sinceN) return cb(ses.q.slice(sinceN), false);
  let done = false;
  const finish = (msgs, gone) => { if (done) return; done = true; clearTimeout(t); cb(msgs, gone); };
  const w = () => finish(ses.q.slice(sinceN), false);
  const t = setTimeout(() => {
    const i = ses.waiters.indexOf(w); if (i >= 0) ses.waiters.splice(i, 1);
    finish([], false);
  }, waitMs);
  ses.waiters.push(w);
}
function httpCmd(sid, msg) {
  const ses = sessions.get(sid);
  if (!ses) return false;
  ses.lastSeen = Date.now();
  ses.cli.handle(msg);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [sid, ses] of sessions) {
    if (now - ses.lastSeen > 60000) { try { ses.cli.close(); } catch (e) { } sessions.delete(sid); }
  }
}, 15000).unref();

module.exports = { attach, ping, parseAddr, httpSession, httpPoll, httpCmd };
