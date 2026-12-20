'use strict';

// ---------------------------------------------------------------------------
// Local rooms (multiplayer/ROOMS_TODO.md 房间政策「本地房间」): the host plays its own single-player world and up to
// 3 friends join it over WebRTC (the room service only does the matchmaking: multiplayer/rooms/p2p.js; with a TURN
// relay configured every connection goes through it, so nobody sees another player's address).
// A guest runs the normal game on a world of the same seed - generation is deterministic - and only what is shared
// travels: the chunks the host's world changed (asked for when the guest needs them), every block change both ways,
// chests / furnaces / other block entities (both ways, the newest wins), the host's mobs, dropped items and orbs
// (snapshots, drawn as mirrors), the players (where they are, what they hold, skins and capes), time, weather, chat,
// markers. A guest keeps its own inventory, crafting, health and hunger; what it hits goes to the host's mob, what
// hits it (the host's mobs pick their target among all players) comes back as damage. Its items dropped land in the
// host's world for anyone to pick up. Guests stay in the overworld; the host doesn't leave it while guests are in.
// The host's world is saved as always; a guest's inventory and place are kept in it for the next visit.
// ---------------------------------------------------------------------------
const P2P_MAX = 4;
// 联机信令单独一个地址：NET_CONFIG.p2p（自建服务器），没配就用房间服务的地址
const p2pBase = () => {
  const q = new URLSearchParams(location.search).get('rooms');
  const own = q || (window.NET_CONFIG && (NET_CONFIG.p2p || NET_CONFIG.roomsP2P)) || '';
  if (own) return String(own).replace(/\/+$/, '');
  // 在 localhost 上测试时 RoomService.base() 返回空：照样回退到本机
  const b = RoomService.base();
  return b || (location.protocol === 'https:' ? 'https://' : 'http://') + location.hostname;
};
const p2pUrl = () => p2pBase().replace(/^http/, 'ws') + '/p2p';
const p2pBlocks = {
  applying: 0
};
// the record of a chunk <-> bytes (the save format: RLE blocks and metas, waterlogged cells)
function p2pPackChunk(rec) {
  const b = new Uint8Array(rec.b.buffer, rec.b.byteOffset, rec.b.byteLength),
    m = new Uint8Array(rec.m.buffer, rec.m.byteOffset, rec.m.byteLength);
  const w = rec.w ? new Uint8Array(rec.w.buffer, rec.w.byteOffset, rec.w.byteLength) : new Uint8Array(0);
  const out = new Uint8Array(12 + b.length + m.length + w.length),
    dv = new DataView(out.buffer);
  dv.setUint32(0, rec.b.length);
  dv.setUint32(4, rec.m.length);
  dv.setUint32(8, rec.w ? rec.w.length : 0);
  out.set(b, 12);
  out.set(m, 12 + b.length);
  out.set(w, 12 + b.length + m.length);
  return out;
}
function p2pUnpackChunk(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength),
    nb = dv.getUint32(0),
    nm = dv.getUint32(4),
    nw = dv.getUint32(8);
  const copy = (o, n, T, sz) => {
    const a = new T(n);
    new Uint8Array(a.buffer).set(u8.subarray(o, o + n * sz));
    return a;
  };
  const rec = {
    b: copy(12, nb, Uint16Array, 2),
    m: copy(12 + nb * 2, nm, Uint16Array, 2)
  };
  if (nw) rec.w = copy(12 + nb * 2 + nm * 2, nw, Uint32Array, 4);
  return rec;
}
// binary frames: [u8 kind][u32 request id][payload] (kind 1: a chunk record)
function p2pFrame(kind, id, payload) {
  const out = new Uint8Array(5 + payload.length);
  out[0] = kind;
  new DataView(out.buffer).setUint32(1, id);
  out.set(payload, 5);
  return out;
}
// what a block entity is worth comparing (JSON without the parts that are only the client's)
const beJson = be => {
  try {
    return JSON.stringify(be, (k, v) => k === 'open' || k === 'lid' || k === 'viewers' ? undefined : v);
  } catch (e) {
    return '';
  }
};
const beKey = k => typeof k === 'string' && /^-?\d+,-?\d+,-?\d+$/.test(k);
// an item id from the other side, if this game has it: a phone still on an older (cached) or newer version sends ids
// missing here, and a held item or dropped item drawn with one threw every frame
const p2pItem = id => id != null && ITEMS[id] ? id : null;
// what a held or worn stack looks like beyond its id (enchantment glint, armour trim), and the stack drawn from both
const p2pLooks = s => {
  const g = !!s && typeof stackGlint === 'function' && stackGlint(s);
  return s && (g || s.trim) ? {
    g: g ? 1 : 0,
    trim: s.trim || null
  } : null;
};
const p2pArmx = list => {
  const x = list.map(p2pLooks);
  return x.some(v => v) ? x : undefined;
}; // (left out when plain)
const p2pStack = (id, x) => {
  if (p2pItem(id) == null) return null;
  const s = {
      id,
      count: 1,
      dmg: 0
    },
    t = x && x.trim,
    w = v => typeof v === 'string' && /^[a-z_]{1,32}$/.test(v);
  if (x && x.g) s.g = true;
  if (t && w(t.pattern) && w(t.material)) s.trim = {
    pattern: t.pattern,
    material: t.material
  };
  return s;
};
// a message's size on the wire: bytes as they are, a string as UTF-8 (at most 3 bytes a character: encoded only when
// that could matter)
const p2pBytes = d => typeof d !== 'string' ? d.length : d.length * 3 <= 65536 ? d.length * 3 : new TextEncoder().encode(d).length;
// a look from the other side as skins.js takes a room's (NetClient 'look'): a skin id that isn't one, or a cape this
// version doesn't have, is left out - an older (cached) or newer game sends what this one can't draw, and a player whose
// drawing throws is skipped: not seen at all (hats, pets and prefixes are looked up safely, cosmetics.js hasKey)
const p2pWord = v => typeof v === 'string' && /^[a-z0-9_]{2,20}$/.test(v) ? v : null;
const p2pLook = l => {
  if (!l || typeof l !== 'object') return null;
  const skin = typeof l.skin === 'string' && /^(p:[a-z_]{3,20}|m:[A-Za-z0-9_]{3,16}|u:[a-z0-9]{4,16})$/.test(l.skin) ? l.skin : null;
  const out = {
    skin,
    slim: !!l.slim,
    cape: p2pWord(l.cape) && typeof Capes !== 'undefined' && Capes.info(l.cape) ? l.cape : null,
    hat: p2pWord(l.hat),
    pet: p2pWord(l.pet),
    pre: p2pWord(l.pre)
  };
  // 自己上传的皮肤：连图一起带过来（只在 u: 编号下，且不超过 96 KB）
  if (skin && skin.startsWith('u:') && typeof l.png === 'string' && l.png.length <= 96 * 1024 && l.png.startsWith('data:image/')) {
    out.png = l.png;
    if (typeof Skins !== 'undefined' && Skins.remember) Skins.remember(skin, l.png);
  }
  return out;
};
// a list (block changes) in as many messages as the connection takes, each one standing alone: a /fill of some 13,000
// blocks is more than 256 KB, and the whole change was lost for the guests (measured with a 4 KB limit: 3,584 blocks,
// 60,946 bytes, 'message too large')
function p2pSendList(link, t, list) {
  const j = JSON.stringify({
    t,
    list
  });
  if (list.length < 2 || p2pBytes(j) <= link.maxSize() - 256) return link.send(j);
  const h = list.length >> 1;
  p2pSendList(link, t, list.slice(0, h));
  return p2pSendList(link, t, list.slice(h));
}
// a chunk reply larger than one message goes in pieces (frame kind 2: [2][u32 request id][u8 last][bytes]); an older
// guest ignores them and reads the chunk as it did when the send threw (its request times out)
function p2pFrames(id, payload, max) {
  if (payload.length + 5 <= max) return [p2pFrame(1, id, payload)];
  const out = [],
    n = max - 6;
  for (let o = 0; o < payload.length; o += n) {
    const part = payload.subarray(o, o + n),
      f = new Uint8Array(6 + part.length);
    f[0] = 2;
    new DataView(f.buffer).setUint32(1, id);
    f[5] = o + n >= payload.length ? 1 : 0;
    f.set(part, 6);
    out.push(f);
  }
  return out;
}

// ---- the matchmaking socket and one peer connection ----
class P2PLink {
  constructor(ice, onMsg, onState) {
    this.ice = ice;
    this.onMsg = onMsg;
    this.onState = onState;
    this.pending = [];
  }
  make(sendSignal) {
    const pc = this.pc = new RTCPeerConnection({
      iceServers: this.ice.iceServers || [],
      iceTransportPolicy: this.ice.relayOnly ? 'relay' : 'all'
    });
    pc.onicecandidate = e => {
      if (e.candidate) sendSignal({
        cand: e.candidate.toJSON()
      });
    };
    pc.onconnectionstatechange = () => this.onState(pc.connectionState);
    return pc;
  }
  wire(dc) {
    this.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => this.onState('open');
    dc.onclose = () => this.onState('closed');
    dc.onmessage = e => {
      try {
        this.onMsg(typeof e.data === 'string' ? JSON.parse(e.data) : new Uint8Array(e.data));
      } catch (err) {
        console.warn('p2p message', err);
      }
    };
  }
  async signal(d, sendSignal) {
    const pc = this.pc;
    if (d.sdp) {
      await pc.setRemoteDescription(d.sdp);
      for (const c of this.pending) await pc.addIceCandidate(c).catch(() => {});
      this.pending = [];
      if (d.sdp.type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer());
        sendSignal({
          sdp: pc.localDescription.toJSON()
        });
      }
    } else if (d.cand) {
      if (pc.remoteDescription) await pc.addIceCandidate(d.cand).catch(() => {});else this.pending.push(d.cand);
    }
  }
  // the largest message the connection takes (256 KB between two Chromes; 64 KB assumed where the browser doesn't say).
  // A larger one threw out of dc.send ("larger than max-message-size", measured 11-03): out of welcome() the guest never
  // got in (a world whose chests and signs hold Chinese text: 150,000 characters are up to 450 KB), out of tick() no
  // guest after it got another snapshot
  maxSize() {
    const s = this.pc && this.pc.sctp;
    return Math.min(s && s.maxMessageSize > 0 ? s.maxMessageSize : 65536, 262144);
  }
  backlog() {
    return this.dc ? this.dc.bufferedAmount : 0;
  }
  // o: an object (sent as JSON), its JSON already made, or bytes
  send(o) {
    const dc = this.dc;
    if (!dc || dc.readyState !== 'open') return false;
    if (dc.bufferedAmount > 8 << 20) return false;
    const data = o instanceof Uint8Array || typeof o === 'string' ? o : JSON.stringify(o);
    if (p2pBytes(data) > this.maxSize()) {
      console.warn('p2p: message too large', o && o.t, p2pBytes(data));
      return false;
    }
    try {
      dc.send(data);
      return true;
    } catch (e) {
      console.warn('p2p send', e);
      return false;
    }
  }
  close() {
    try {
      this.dc && this.dc.close();
    } catch (e) {}
    try {
      this.pc && this.pc.close();
    } catch (e) {}
  }
}

// ---- WebSocket relay fallback (used only when a direct WebRTC connection cannot be opened: strict NAT / UDP blocked) ----
// All traffic goes through the existing signaling socket on our server; the protocol seen by the room code is the same
// as a DataChannel (JSON objects and Uint8Array chunk frames).
function p2pB64Enc(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
function p2pB64Dec(str) {
  const bin = atob(str);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
class RelayLink {
  constructor(ws, to, onMsg) {
    this.ws = ws;
    this.to = to || null; // guest id when used on the host; null on the guest
    this.onMsg = onMsg;
    this.isRelay = true;
    this.closed = false;
  }
  maxSize() {
    // base64 adds 33%, and the signaling frame must stay well below the 1 MB WebSocket limit
    return 48 * 1024;
  }
  backlog() {
    return this.ws && this.ws.bufferedAmount ? Math.ceil(this.ws.bufferedAmount / 4) : 0;
  }
  send(o) {
    const ws = this.ws;
    if (this.closed || !ws || ws.readyState !== 1) return false;
    const data = o instanceof Uint8Array || typeof o === 'string' ? o : JSON.stringify(o);
    if (p2pBytes(data) > this.maxSize()) {
      console.warn('p2p relay: message too large', o && o.t, p2pBytes(data));
      return false;
    }
    let k = 'b',
      bytes;
    if (data instanceof Uint8Array) bytes = data;else {
      k = 's';
      bytes = new TextEncoder().encode(data);
    }
    const m = {
      t: 'rly',
      k,
      d: p2pB64Enc(bytes)
    };
    if (this.to) m.to = this.to;
    try {
      ws.send(JSON.stringify(m));
      return true;
    } catch (e) {
      return false;
    }
  }
  deliver(m) {
    if (this.closed || !m || typeof m.d !== 'string') return;
    let bytes;
    try {
      bytes = p2pB64Dec(m.d);
    } catch (e) {
      return;
    }
    if (m.k === 'b') {
      this.onMsg(bytes);
      return;
    }
    try {
      this.onMsg(JSON.parse(new TextDecoder().decode(bytes)));
    } catch (e) {}
  }
  close() {
    this.closed = true;
  }
}

// ---- a guest's stand-in on the host: drawn like another player, hit by the host's mobs (the damage goes to the guest) ----
class GuestAvatar extends NetPlayer {
  constructor(game, peer, x, y, z) {
    super(game, x, y, z, peer.name);
    this.peer = peer;
    this.remote = true;
    this.alwaysTick = true;
    this.persistent = false;
    this.creative = false;
    this.spectator = false;
    this.netPos = [x, y, z];
    this.lerpN = 0;
    this.tick = netEntityTick;
    // (netEntityTick turns toward netYaw: without one until the guest's first state - it is still loading - the yaw
    // became NaN for good, and the body with it once the guest walked: the host saw only its name tag)
    this.netYaw = this.netHead = this.yaw;
    // (what mob code reads of "the player")
    const self = this;
    this.inv = {
      get held() {
        return self.heldId != null ? {
          id: self.heldId,
          count: 1,
          dmg: 0
        } : null;
      },
      get slots() {
        return [...new Array(36).fill(null), ...(self.armorItems || [null, null, null, null])];
      },
      armorPoints: () => 0,
      armorToughness: () => 0
    };
  }
  eye() {
    return this.sneaking ? 1.27 : 1.62;
  }
  hurt(a, src) {
    const s = src || {};
    if ((this.creative || this.spectator) && !s.bypass) return false;
    if (this.deadGuest) return false;
    if (s.bypass) {
      try { this.peer.link.send({ t: 'admin', a: 'kill' }); } catch (e) {}
      this.hurtTime = 10;
      return true;
    }
    const from = s.attacker || s.entity || s.source;
    const _dmg = Number.isFinite(a) ? Math.max(0, Math.min(a, 1e9)) : 1e9;
    this.peer.link.send({
      t: 'hurt',
      dmg: _dmg,
      kind: s.type || 'mob',
      from: from && from.pos ? from.pos.map(v => +v.toFixed(2)) : null,
      name: from && (from.name || from.type)
    });
    this.hurtTime = 10;
    return true;
  }
  isSavedEntity() {
    return false;
  }
}
(() => {
  // (avatars are never saved with the world, nor counted as mobs)
  const ise = Game.prototype.isSavedEntity;
  Game.prototype.isSavedEntity = function (e) {
    return e instanceof GuestAvatar || e.p2pMirror ? false : ise.call(this, e);
  };
})();

// ================================== the host ==================================
// ---- 房主端执行管理员客人的命令（房主是世界权威，客人不可能直接改世界）----
function guestAdminCommand(host, p, text) {
  const g = host.g,
    a = p.avatar || host.avatarOf(p),
    raw = String(text || '').trim();
  if (!raw.startsWith('/')) return;
  const reply = (msg) => {
    g.ui.message(msg, '#55FF55');
    try { p.link.send({ t: 'chat', sys: true, text: msg }); } catch (e) {}
  };
  const fail = (msg) => {
    g.ui.message(msg, '#FF5555');
    try { p.link.send({ t: 'chat', sys: true, text: msg }); } catch (e) {}
  };
  const words = raw.slice(1).trim().split(/\s+/),
    cmd = String(words[0] || '').toLowerCase().replace(/^minecraft:/, ''),
    args = words.slice(1),
    low = args.map(w => String(w).toLowerCase());
  if (cmd === 'gamemode' || cmd === 'gm') {
    const modes = { survival: 'survival', s: 'survival', '0': 'survival', creative: 'creative', c: 'creative', '1': 'creative', adventure: 'adventure', a: 'adventure', '2': 'adventure', spectator: 'spectator', sp: 'spectator', '3': 'spectator' };
    const m = modes[low[0]];
    if (!m) return fail('用法：/gamemode <survival|creative|adventure|spectator>');
    const tgt = low[1];
    if (tgt && tgt !== '@s' && tgt !== String(p.name).toLowerCase() && tgt !== '@a') return fail('客人只能修改自己的游戏模式');
    a.creative = m === 'creative';
    a.spectator = m === 'spectator';
    a.flying = m === 'creative' || m === 'spectator' ? a.flying : false;
    try { p.link.send({ t: 'admin', a: 'mode', m }); } catch (e) {}
    reply(`已将 ${p.name} 的游戏模式设为 ${m}`);
    return;
  }
  if (cmd === 'give') {
    let rest = args.slice();
    if (rest[0] && (rest[0].toLowerCase() === '@s' || rest[0].toLowerCase() === String(p.name).toLowerCase())) rest = rest.slice(1);
    const name = rest[0];
    if (!name) return fail('用法：/give <物品> [数量]');
    let st;
    try { st = cmdItem(name); } catch (e) { return fail(e.message || '未知的物品'); }
    if (!st) return fail('未知的物品：' + name);
    let n = parseInt(rest[1] || '1', 10);
    if (!Number.isFinite(n) || n < 1) n = 1;
    n = Math.min(n, 6400);
    const ms = Math.max(1, maxStack(st.id) | 0 || 64);
    let left = n;
    while (left > 0) {
      const k = Math.min(left, ms);
      p.link.send({ t: 'give', stack: Object.assign({}, st, { count: k }) });
      left -= k;
    }
    reply(`已将 ${n} 个 ${ITEMS[st.id] && ITEMS[st.id].cn || st.id} 给予 ${p.name}`);
    return;
  }
  if (cmd === 'clear') {
    let item = null;
    if (args[0] && !['@s', String(p.name).toLowerCase()].includes(low[0])) item = args[0];
    else if (args[1]) item = args[1];
    if (item) {
      try { const st = cmdItem(item); if (!st) return fail('未知的物品：' + item); } catch (e) { return fail(e.message || '未知的物品'); }
    }
    p.link.send({ t: 'admin', a: 'clear', item });
    reply(`已清除 ${p.name} 的${item ? ' ' + item + ' ' : '背包'}物品`);
    return;
  }
  if (cmd === 'kill') {
    const tgt = low[0] || '@s';
    if (tgt === '@s' || tgt === String(p.name).toLowerCase()) {
      p.link.send({ t: 'admin', a: 'kill' });
      reply(`已杀死 ${p.name}`);
      return;
    }
  }
  if (cmd === 'tpdim' || cmd === 'dimension') {
    const d = { overworld: 'overworld', nether: 'nether', the_nether: 'nether', end: 'end', the_end: 'end' }[(args[0] || '').replace('minecraft:', '').toLowerCase()];
    if (!d) return fail('用法：/tpdim overworld|nether|end');
    if (d === g.dim) return fail('你已经在这个维度了');
    if (g.state !== 'play') return fail('房主正在切换维度，请稍等');
    reply(`正在前往${d === 'nether' ? '下界' : d === 'end' ? '末地' : '主世界'}…`);
    host.changeGuestDim(p, d);
    return;
  }
  if (cmd === 'help') {
    reply('管理员命令：/gamemode /tp /tpdim /give /clear /kill /time /weather /difficulty /gamerule /setblock /fill /summon /xp /effect /say 等');
    return;
  }
  const src = {
    pos: [...a.pos],
    rot: [a.yaw || 0, a.pitch || 0],
    entity: a,
    name: p.name,
    say: (msg) => reply(msg),
    fail: (msg) => fail(msg)
  };
  const before = [...a.pos];
  let ok = false;
  try { ok = cmdExec(g, raw, src); } catch (e) { return fail(e && e.message || String(e)); }
  if (cmd === 'tp' || cmd === 'teleport') {
    if (ok) {
      a.netPos = [...a.pos];
      try { p.link.send({ t: 'admin', a: 'tp', pos: [...a.pos], yaw: a.yaw, pitch: a.pitch }); } catch (e) {}
    }
  } else if (cmd === 'xp' || cmd === 'experience') {
    // (xp 的实体目标可能是客人化身：把经验同步给客人)
    const xpA = [...args];
    if (xpA.length >= 3 && Number.isFinite(parseInt(xpA[1], 10)) && (xpA[2] === 'points' || xpA[2] === 'levels')) {
      // cmdExec already applied to avatar if supported; guests track own xp: send directly
    }
  }
  if (before && !ok) return;
}

// 本地房间每个客人可以有自己的维度：房主只对自己所在维度跑完整模拟，
// 其他维度的区块 / 方块改动 / 方块实体 / 掉落物由房主按维度按需加载并保存
async function p2pEnsureChunk(g, d, cx, cz) {
  const w = d.world, k = ckey(cx, cz);
  let ch = w.chunks.get(k);
  if (ch) return ch;
  if (w.savedIndex && w.savedIndex.has(k) && !(w.savedChunks && w.savedChunks.has(k))) {
    try {
      const rec = await DB.getChunk(w.savedStore, cx, cz);
      if (rec) (w.savedChunks || (w.savedChunks = new Map())).set(k, rec);else w.savedIndex.delete(k);
    } catch (e) {}
  }
  const saved = w.savedChunks && w.savedChunks.get(k);
  if (saved) {
    ch = new Chunk(cx, cz);
    decodeChunk(saved, ch);
    try {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const c = w.flat ? { temp: 0.3, humid: 0.2, h: 60, river: 0, cont: 0.3, mount: 0 } : w.column(cx * 16 + x, cz * 16 + z);
        ch.biome[z * 16 + x] = w.biomeOf(c);
        w.tintFor(w.grassMap, c.temp, c.humid, ch.grass, (z * 16 + x) * 3);
        w.tintFor(w.foliageMap, c.temp, c.humid, ch.foliage, (z * 16 + x) * 3);
      }
      ch.recount();
    } catch (e) {}
  } else {
    ch = w.generate(cx, cz);
  }
  w.chunks.set(k, ch);
  try { ch.dirty = typeof ALL_SECTIONS !== 'undefined' ? ALL_SECTIONS : 0xFFFFFFFF; } catch (e) {}
  try { w.initLight(ch); } catch (e) {}
  return ch;
}

class LocalHost {
  constructor(g, code) {
    this.g = g;
    this.code = code;
    this.peers = new Map();
    this.nextEnt = 1;
    this.blocks = [];
    this.recentBlocks = [];
    this.beSent = new Map();
    this.dimPromises = new Map();
    this.blockQueue = Promise.resolve();
    this._hostLookCache = null;
    this._hostLookAt = 0;
    this.state = 'connecting';
    this.chunkLists = new Map();
  }
  open() {
    return new Promise((res, rej) => {
      const ws = this.ws = new WebSocket(p2pUrl());
      ws.onopen = () => ws.send(JSON.stringify({
        t: 'host',
        code: this.code,
        token: Account.token || undefined,
        name: Account.loggedIn && Account.name || this.g.settings.netName || 'Host'
      }));
      ws.onmessage = e => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch (err) {
          return;
        }
        if (m.t === 'hosted') {
          this.ice = m.ice;
          this.sponsor = m.sponsorText ? {
            text: m.sponsorText,
            seconds: m.sponsorSeconds
          } : null;
          this.state = 'open';
          res();
        } else if (m.t === 'error') {
          this.state = 'closed';
          rej(new Error(m.reason));
        } else if (m.t === 'peer') this.addPeer(m.id, m.name, !!m.admin);else if (m.t === 'signal') {
          const p = this.peers.get(m.from);
          if (p && p.link && p.link.signal) p.link.signal(m.data, d => this.sig(p.id, d)).catch(err => console.warn('p2p signal', err));
        } else if (m.t === 'relay_req') this.switchRelay(m.from);else if (m.t === 'rly') {
          const p = this.peers.get(m.from);
          if (p && p.link && p.link.deliver) p.link.deliver(m);
        } else if (m.t === 'gone') this.dropPeer(m.id, '离开了');
      };
      ws.onclose = () => {
        if (this.state === 'connecting') rej(new Error('游戏正在更新中…请稍后'));
        if (this.state === 'open') {
          this.state = 'closed';
          this.g.ui.message('游戏正在更新中…请稍后：已经在房间里的朋友不受影响，新的人暂时进不来', '#FFAA00');
        }
      };
    });
  }
  sig(id, data) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify({
      t: 'signal',
      to: id,
      data
    }));
  }
  async addPeer(id, name, admin) {
    const p = {
      id,
      name,
      admin: !!admin,
      avatar: null,
      state: null,
      look: null,
      joined: false,
      discTimer: null,
      failTimer: null
    };
    const clearTimers = () => {
      clearTimeout(p.discTimer);
      clearTimeout(p.failTimer);
      p.discTimer = p.failTimer = null;
    };
    const pcLink = new P2PLink(this.ice, m => this.onMsg(p, m), st => {
      // late events from a WebRTC link that has already been replaced by the relay fallback are ignored
      if (p.link !== pcLink) return;
      if (st === 'open') {
        clearTimers();
        if (!p.joined) this.welcome(p);
        return;
      }
      if (st === 'connected') {
        clearTimers();
        return;
      }
      // 'disconnected' is often transient while ICE checks recover (especially during heavy chunk loading):
      // wait a few seconds before giving the guest up
      if (st === 'disconnected') {
        if (!p.discTimer) p.discTimer = setTimeout(() => {
          p.discTimer = null;
          if (p.link === pcLink && this.peers.get(id) === p) this.dropPeer(id, '连接中断');
        }, 5000);
        return;
      }
      if (st === 'failed' || st === 'closed') {
        if (this.peers.get(id) !== p) return;
        // Don't drop at once: the guest may already be asking for the server relay (relay_req). If it arrives,
        // switchRelay replaces this link and cancels the timer; otherwise give up after a few seconds.
        if (!p.failTimer) p.failTimer = setTimeout(() => {
          p.failTimer = null;
          if (p.link === pcLink && this.peers.get(id) === p) this.dropPeer(id, st === 'failed' ? '没连上（网络不通）' : '离开了');
        }, 6500);
      }
    });
    p.link = pcLink;
    const pc = pcLink.make(d => this.sig(id, d));
    pcLink.wire(pc.createDataChannel('game', {
      ordered: true
    }));
    this.peers.set(id, p);
    await pc.setLocalDescription(await pc.createOffer());
    this.sig(id, {
      sdp: pc.localDescription.toJSON()
    });
    // (no answer within 30 s: let go)
    setTimeout(() => {
      if (this.peers.get(id) === p && !p.joined && p.link === pcLink) this.dropPeer(id, '没连上（网络不通）');
    }, 30000);
  }
  // The guest could not open the WebRTC channel (symmetric NAT / UDP blocked): carry this guest over our signaling socket.
  switchRelay(id) {
    const p = this.peers.get(id);
    if (!p || (p.link && p.link.isRelay)) return;
    const old = p.link;
    const relay = new RelayLink(this.ws, id, m => this.onMsg(p, m));
    p.link = relay;
    clearTimeout(p.discTimer);
    clearTimeout(p.failTimer);
    p.discTimer = p.failTimer = null;
    try {
      old && old.close();
    } catch (e) {}
    try {
      this.g.ui.message(`${p.name} 已通过服务器中转连接`, '#FFFF55');
    } catch (e) {}
    if (!p.joined) this.welcome(p);
  }
  dropPeer(id, why) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    clearTimeout(p.discTimer);
    clearTimeout(p.failTimer);
    p.discTimer = p.failTimer = null;
    p.link.close();
    if (p.avatar) p.avatar.dead = true;
    if (p.joined) {
      this.g.ui.message(`${p.name} ${why}`, '#FFFF55');
      this.toAll({
        t: 'chat',
        sys: true,
        text: `${p.name} ${why}`
      });
    }
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({
      t: 'leave',
      id
    }));
  }
  toAll(o, except) {
    for (const p of this.peers.values()) if (p.joined && p !== except) p.link.send(o);
  }
  // 房主自己切换了维度：客人留在各自维度不动，只把房主的活跃实体/广播队列在新旧维度间接好
  onHostDim(target) {
    const g = this.g;
    if (g.dim !== target) return;
    this.blocks.length = 0;
    this.recentBlocks.length = 0;
    this.beSent.clear();
    for (const p of this.peers.values()) {
      if (p.avatar) {
        p.avatar.dead = true;
        for (const list of [g.entities, ...Object.values(g.dimData || {}).map(d => d && d.entities)]) {
          if (Array.isArray(list)) {
            const i = list.indexOf(p.avatar);
            if (i >= 0) list.splice(i, 1);
          }
        }
        p.avatar = null;
      }
    }
  }
  async ensureDim(dim) {
    const g = this.g;
    if (dim === g.dim) return { dim, world: g.world, blockEntities: g.blockEntities, entities: g.entities, active: true, d: g.dimData[dim] };
    let d = g.dimData[dim];
    if (!d) {
      let pr = this.dimPromises.get(dim);
      if (!pr) {
        pr = Promise.resolve().then(() => g.loadDimData(dim));
        this.dimPromises.set(dim, pr);
      }
      try { d = await pr; } finally { if (this.dimPromises.get(dim) === pr) this.dimPromises.set(dim, null); }
      d = g.dimData[dim] || d;
    }
    return { dim, world: d.world, blockEntities: d.blockEntities, entities: d.entities, active: false, d };
  }
  entitiesOfDim(dim) {
    const g = this.g;
    if (dim === g.dim) return g.entities;
    const d = g.dimData && g.dimData[dim];
    return d && d.entities || [];
  }
  peersInDim(dim, except) {
    const out = [];
    for (const q of this.peers.values()) if (q !== except && q.joined && (q.dim || this.g.dim) === dim && q.avatar && !q.avatar.dead) out.push(q.avatar);
    return out;
  }
  setGuestDim(p, dim, clearAvatar) {
    const g = this.g;
    if (p.dim === dim && !clearAvatar) return;
    p.dim = dim;
    if (clearAvatar && p.avatar) {
      p.avatar.dead = true;
      for (const list of [g.entities, ...Object.values(g.dimData || {}).map(d => d && d.entities)]) {
        if (Array.isArray(list)) {
          const i = list.indexOf(p.avatar);
          if (i >= 0) list.splice(i, 1);
        }
      }
      p.avatar = null;
    }
  }
  // 客人单独请求切换维度：只改这个客人的维度，房主和其他客人不受影响
  async changeGuestDim(p, target) {
    const g = this.g;
    if (!p || !p.joined || !['overworld', 'nether', 'end'].includes(target)) return;
    const old = p.dim || g.dim;
    if (old === target) {
      try { p.link.send({ t: 'dim', dim: target, active: target === g.dim }); } catch (e) {}
      return;
    }
    let info;
    try { info = await this.ensureDim(target); } catch (e) {
      try { p.link.send({ t: 'chat', sys: true, text: '这个维度暂时无法进入' }); } catch (e2) {}
      return;
    }
    if (this.peers.get(p.id) !== p || !p.joined) return;
    this.setGuestDim(p, target, true);
    const bes = [];
    for (const [k, be] of info.blockEntities) if (beKey(k)) bes.push([k, JSON.parse(beJson(be) || 'null')]);
    for (let i = 0; i < bes.length; i += 800) try { p.link.send({ t: 'dimbes', dim: target, list: bes.slice(i, i + 800) }); } catch (e) {}
    if (!bes.length) try { p.link.send({ t: 'dimbes', dim: target, list: [] }); } catch (e) {}
    try { p.link.send({ t: 'dim', dim: target, active: target === g.dim }); } catch (e) {}
  }
  // 非房主当前维度的方块改动：按顺序写入那个维度的世界并保存到房主存档
  applyInactiveBlocks(p, list) {
    const job = () => this._applyInactiveBlocks(p, list);
    this.blockQueue = this.blockQueue.then(job, job).catch(e => console.warn('p2p blocks', e));
    return this.blockQueue;
  }
  async _applyInactiveBlocks(p, list) {
    const g = this.g;
    for (const [x, y, z, id, meta, wl, dm] of list || []) {
      const dim = dm || p.dim || g.dim;
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !BLOCKS[id]) continue;
      let info;
      try { info = await this.ensureDim(dim); } catch (e) { continue; }
      if (info.active) {
        p2pBlocks.from = p;
        try {
          info.world.setBlock(x, y, z, id, meta | 0, 3);
          if (wl !== undefined) info.world.setWaterlogged(x, y, z, !!wl);
        } finally { p2pBlocks.from = null; }
        continue;
      }
      const d = info.d, w = info.world, cx = x >> 4, cz = z >> 4;
      let ch;
      try { ch = await p2pEnsureChunk(g, d, cx, cz); } catch (e) { continue; }
      const oldL = w.listener;
      w.listener = null;
      try {
        w.setBlock(x, y, z, id, meta | 0, 3);
        if (wl !== undefined) w.setWaterlogged(x, y, z, !!wl);
      } catch (e) {} finally { w.listener = oldL; }
      this.onBlock(x, y, z, id, meta, wl, dim);
      try {
        const k = ckey(cx, cz), rec = encodeChunk(ch);
        if (w.savedIndex) w.savedIndex.add(k);
        (w.savedChunks || (w.savedChunks = new Map())).set(k, rec);
        if (d.dirtySaved) d.dirtySaved.add(k);
        ch.modified = false;
      } catch (e) {}
    }
  }
  applyInactiveBe(p, dim, m) {
    const job = async () => {
      if (!beKey(m.k) || !m.data || typeof m.data !== 'object') return;
      const g = this.g;
      let info;
      try { info = await this.ensureDim(dim); } catch (e) { return; }
      if (info.active) {
        const be = g.blockEntities.get(m.k);
        if (be) Object.assign(be, m.data);else g.blockEntities.set(m.k, m.data);
        this.beSent.set(m.k, beJson(g.blockEntities.get(m.k)));
      } else {
        const be = info.blockEntities.get(m.k);
        if (be) Object.assign(be, m.data);else info.blockEntities.set(m.k, m.data);
      }
      for (const q of this.peers.values()) if (q !== p && q.joined && (q.dim || g.dim) === dim) try { q.link.send({ t: 'be', k: m.k, data: m.data, dim }); } catch (e) {}
    };
    this.blockQueue = this.blockQueue.then(job, job).catch(e => console.warn('p2p be', e));
    return this.blockQueue;
  }
  // 房主外观缓存（皮肤/披风/宠物/前缀）：不必每 100ms 重新取一次，也避免上传皮肤的 base64 重复发给每个快照
  hostLook(g) {
    const now = performance.now();
    if (!this._hostLookCache || now - this._hostLookAt > 1000) {
      try { this._hostLookCache = Skins.mine(g); } catch (e) { this._hostLookCache = this._hostLookCache || null; }
      this._hostLookAt = now;
    }
    return this._hostLookCache;
  }
  hostSwitchDim(target) {
    const g = this.g;
    if (!['overworld', 'nether', 'end'].includes(target) || target === g.dim) return;
    if (g.state !== 'play') return;
    if (target === 'end') {
      if (g.dim === 'overworld') g.enterEndPortal();
      return;
    }
    if (target === 'nether') {
      if (g.dim === 'overworld') g.useNetherPortal();
      return;
    }
    if (g.dim === 'nether') g.useNetherPortal(); else if (g.dim === 'end') g.leaveEnd();
  }
  // the first message: the world (seed, settings, the host's changed chunks and its block entities), the guest's own
  // last visit, where to appear
  welcome(p) {
    const g = this.g,
      w = g.world,
      m = g.worldMeta;
    const keys = new Set(w.savedIndex || []);
    for (const ch of w.chunks.values()) if (ch.modified) keys.add(ckey(ch.cx, ch.cz));
    let saved = (m.guests || {})[p.name.toLowerCase()] || null;
    // (left while dead: back at the spawn point, alive)
    if (saved && !(saved.health > 0)) saved = {
      ...saved,
      health: 20,
      food: 20,
      sat: 5,
      pos: [...(g.player.spawn || m.spawn || g.player.pos)]
    };
    const sp = g.player.pos;
    if (saved && ((saved.dim && saved.dim !== g.dim) || (!saved.dim && g.dim !== 'overworld'))) saved = {
      ...saved,
      pos: [sp[0] + 1, sp[1] + 0.5, sp[2] + 1],
      dim: g.dim
    };
    const bes = [...g.blockEntities].filter(([k]) => beKey(k)).map(([k, be]) => [k, JSON.parse(beJson(be) || 'null')]),
      parts = [];
    // (in parts under the connection's message size, counted in bytes: see P2PLink.maxSize)
    const lim = Math.min(p.link.maxSize(), 65536) - 4096;
    for (let i = 0, cur = [], n = 0; i <= bes.length; i++) {
      const b = i < bes.length ? p2pBytes(JSON.stringify(bes[i])) + 1 : 0;
      if (i === bes.length || cur.length && n + b > lim) {
        if (cur.length) parts.push({
          t: 'wbes',
          list: cur
        });
        cur = [];
        n = 0;
        if (i === bes.length) break;
      }
      cur.push(bes[i]);
      n += b;
    }
    const kl = [...keys];
    for (let i = 0; i < kl.length; i += 4000) parts.push({
      t: 'wkeys',
      list: kl.slice(i, i + 4000)
    });
    for (const q of parts) p.link.send(q);
    // (flat and structures: what the guest's world generates from the seed - without them a superflat host's guests
    // walked on normal terrain, feedback 11-01 20:36 / 20:38)
    p.link.send({
      t: 'welcome',
      name: m.name,
      seed: m.seed,
      gen: m.gen,
      flat: !!m.flat,
      flatClassic: !!m.flatClassic,
      structures: m.structures !== false,
      mode: g.mode === 'spectator' ? 'survival' : g.mode,
      difficulty: g.difficulty,
      hardcore: !!g.hardcore,
      time: g.worldTime,
      weather: g.weather,
      rain: g.rainTarget,
      dim: g.dim,
      spawn: g.player.spawn || m.spawn,
      near: [sp[0], sp[1], sp[2]],
      host: Account.loggedIn && Account.name || 'Host',
      saved,
      sponsor: this.sponsor,
      players: [...this.peers.values()].filter(q => q.joined).map(q => q.name)
    });
    p.joined = true;
    p.dim = g.dim;
    p.avatar = new GuestAvatar(g, p, sp[0], sp[1], sp[2]);
    g.entities.push(p.avatar);
    g.ui.message(`${p.name} 加入了游戏`, '#FFFF55');
    this.toAll({
      t: 'chat',
      sys: true,
      text: `${p.name} 加入了游戏`
    }, p);
    Telemetry.count && Telemetry.count('p2p_guest');
  }
  // a guest's stand-in, made again when it is no longer in the world: one taken out (its tick threw 5 times running -
  // tickEntity drops those -, /kill ...) was kept, so nobody saw that guest again, mobs no longer chased it, and its
  // snapshots stayed centred where it was taken out (only what was there was sent to it)
  avatarOf(p) {
    const g = this.g,
      dim = p.dim || g.dim,
      active = dim === g.dim,
      a = p.avatar;
    if (a && !a.dead && (!active || g.entities.includes(a))) {
      if (!active) {
        const i = g.entities.indexOf(a);
        if (i >= 0) g.entities.splice(i, 1);
      }
      return a;
    }
    const at = a ? a.netPos || a.pos : (p.state && Array.isArray(p.state.pos) ? p.state.pos : g.player.pos),
      n = p.avatar = new GuestAvatar(g, p, at[0], at[1], at[2]);
    if (a) n.look = a.look;
    if (active) g.entities.push(n);
    return n;
  }
  onMsg(p, m) {
    const g = this.g;
    if (m instanceof Uint8Array || this.peers.get(p.id) !== p) return; // (a message still on its way from a guest that was let go)
    switch (m.t) {
      case 'cmd':
        {
          if (!p.admin) {
            p.link.send({ t: 'chat', sys: true, text: '只有管理员可以使用命令' });
            break;
          }
          guestAdminCommand(this, p, String(m.text || ''));
          break;
        }
      case 'state':
        {
          p.state = m;
          if (!p.joined || !Array.isArray(m.pos) || !m.pos.slice(0, 3).every(Number.isFinite)) return;
          if (m.dim && m.dim !== (p.dim || g.dim)) return;
          if (m.dim && !p.dim) p.dim = m.dim;
          const a = this.avatarOf(p);
          a.netPos = m.pos.slice(0, 3);
          if ((p.dim || g.dim) !== g.dim) {
            // 不在房主当前维度：房主不 tick 这个替身，位置直接跟上客人发来的状态
            a.pos = m.pos.slice(0, 3);
            a.prev = [...a.pos];
          }
          a.lerpN = 2;
          if (Number.isFinite(m.yaw)) a.netYaw = a.netHead = m.yaw;
          a.netPitch = Number.isFinite(m.pitch) ? m.pitch : 0;
          a.sneaking = !!m.sneak;
          if (m.swing) a.swingT = 6;
          a.heldId = p2pItem(m.held);
          a.hand = p2pStack(m.held, m.heldx);
          a.offhand = p2pStack(m.off, m.offx);
          a.armorItems = (Array.isArray(m.armor) ? m.armor : []).map((id, i) => p2pStack(id, Array.isArray(m.armx) ? m.armx[i] : null));
          a.creative = m.mode === 'creative';
          a.spectator = m.mode === 'spectator';
          a.deadGuest = !!m.dead;
          a.flying = !!m.flying;
          a.netSwim = !!m.swim;
          if (m.look) a.look = p2pLook(m.look);
          break;
        }
      case 'chunk':
        {
          const dim = ['overworld', 'nether', 'end'].includes(m.dim) ? m.dim : (p.dim || g.dim);
          // (a piece that didn't go: not the rest either - the guest's request times out, as for a reply that didn't go)
          const reply = rec => {
            for (const f of p2pFrames(m.id, rec ? p2pPackChunk(rec) : new Uint8Array(0), p.link.maxSize())) if (!p.link.send(f)) break;
          };
          if (dim === g.dim) {
            const w = g.world,
              k = ckey(m.cx, m.cz),
              ch = w.chunks.get(k);
            if (ch && ch.modified) reply(encodeChunk(ch));else if (w.savedChunks && w.savedChunks.has(k)) reply(w.savedChunks.get(k));else DB.getChunk(w.savedStore, m.cx, m.cz).then(r => reply(r || (ch ? encodeChunk(ch) : null)), () => reply(null));
          } else {
            this.ensureDim(dim).then(info => {
              const w = info.world,
                k = ckey(m.cx, m.cz),
                ch = w.chunks.get(k);
              if (ch && ch.modified) return reply(encodeChunk(ch));
              if (w.savedChunks && w.savedChunks.has(k)) return reply(w.savedChunks.get(k));
              if (w.savedIndex && w.savedIndex.has(k)) return DB.getChunk(w.savedStore, m.cx, m.cz).then(r => {
                if (r) {
                  (w.savedChunks || (w.savedChunks = new Map())).set(k, r);
                  reply(r);
                } else {
                  w.savedIndex.delete(k);
                  reply(ch ? encodeChunk(ch) : null);
                }
              }, () => reply(ch ? encodeChunk(ch) : null));
              return reply(ch ? encodeChunk(ch) : null);
            }).catch(() => reply(null));
          }
          break;
        }
      case 'b':
        {
          const activeList = [], otherList = [];
          for (const row of m.list || []) {
            const dm = row[6] || p.dim || g.dim;
            (dm === g.dim ? activeList : otherList).push(row);
          }
          for (const [x, y, z, id, meta, wl] of activeList) {
            if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !BLOCKS[id]) continue;
            p2pBlocks.from = p;
            try {
              g.world.setBlock(x, y, z, id, meta | 0, 3);
              if (wl !== undefined) g.world.setWaterlogged(x, y, z, !!wl);
            } finally { p2pBlocks.from = null; }
          }
          if (otherList.length) this.applyInactiveBlocks(p, otherList);
          break;
        }
      case 'be':
        {
          const dim = m.dim || p.dim || g.dim;
          if (!beKey(m.k) || !m.data || typeof m.data !== 'object') break;
          if (dim === g.dim) {
            const be = g.blockEntities.get(m.k);
            if (be) Object.assign(be, m.data);else g.blockEntities.set(m.k, m.data);
            this.beSent.set(m.k, beJson(g.blockEntities.get(m.k)));
            for (const q of this.peers.values()) if (q !== p && q.joined && (q.dim || g.dim) === dim) try { q.link.send({ t: 'be', k: m.k, data: m.data, dim }); } catch (e) {}
          } else this.applyInactiveBe(p, dim, m);
          break;
        }
      case 'dimready':
        if (m.dim === g.dim) {
          this.beSent.clear();
          if (this.recentBlocks.length) p2pSendList(p.link, 'B', this.recentBlocks);
        }
        break;
      case 'dimreq':
        {
          if (!p.joined) break;
          const target = ['overworld', 'nether', 'end'].includes(m.dim) ? m.dim : null;
          if (!target) break;
          this.changeGuestDim(p, target);
          break;
        }
      case 'drop':
        {
          if (!m.stack || !ITEMS[m.stack.id] || !Array.isArray(m.pos)) break;
          const dim = m.dim || p.dim || g.dim;
          if (dim === g.dim) {
            const e = g.dropItem(m.pos[0], m.pos[1], m.pos[2], fixSavedStack({ ...m.stack }), m.vel);
            if (e) e.pickup = 40;
          } else {
            this.ensureDim(dim).then(info => {
              if (info.active) {
                const e = g.dropItem(m.pos[0], m.pos[1], m.pos[2], fixSavedStack({ ...m.stack }), m.vel);
                if (e) e.pickup = 40;
                return;
              }
              const e = new ItemEntity(g, m.pos[0], m.pos[1], m.pos[2], fixSavedStack({ ...m.stack }), m.vel || [0, 0, 0]);
              e.pickup = 40;
              e.p2pId = this.nextEnt++;
              e.persistent = false;
              info.entities.push(e);
            }).catch(() => {});
          }
          break;
        }
      case 'pickup':
        {
          const dim = p.dim || g.dim,
            e = this.entitiesOfDim(dim).find(q => q.p2pId === m.id && !q.dead),
            a = p.avatar;
          // (an item just dropped waits its pickup delay, as for the host)
          const ap = a && (a.netPos || a.pos);
          if (!e || !ap || e.pickup > 0 || Math.hypot(e.pos[0] - ap[0], e.pos[1] - ap[1], e.pos[2] - ap[2]) > 4) break;
          // (taken only once the give went: send no longer throws, and a stack too large for the connection, or behind
          // 8 MB still to go, was taken off the ground and lost - it stays there now)
          if (e instanceof ItemEntity && e.stack) {
            if (p.link.send({
              t: 'give',
              stack: e.stack
            })) {
              e.dead = true;
              Sound.ev && Sound.ev('entity.item.pickup', e.pos, 0.2, 1.5);
            }
          } else if (e instanceof ExperienceOrb) {
            if (p.link.send({
              t: 'xp',
              n: e.value || e.v || 1
            })) e.dead = true;
          }
          break;
        }
      case 'hit':
        {
          const e = this.entitiesOfDim(p.dim || g.dim).find(q => q.p2pId === m.id && !q.dead);
          if (e && e.hurt && typeof m.dmg === 'number' && m.dmg > 0 && m.dmg < 100) e.hurt(m.dmg, {
            type: 'player',
            attacker: p.avatar,
            player: true,
            kb: m.kb
          });
          break;
        }
      case 'chat':
        {
          const t = String(m.text || '').slice(0, 256);
          if (!t) break;
          g.ui.message(typeof tmcChatLine === 'function' ? tmcChatLine(g, p.name, t) : `<${p.name}> ${t}`);
          this.toAll({
            t: 'chat',
            name: p.name,
            text: t
          }, p);
          break;
        }
      case 'mark':
        if (Array.isArray(m.pos)) {
          Marks.add(p.name, m.pos.map(v => v | 0));
          g.ui.message(`${p.name} 标记了一个位置`, '#FFD24A');
          this.toAll({
            t: 'mark',
            name: p.name,
            pos: m.pos
          }, p);
        }
        break;
      case 'pstate':
        {
          const M = g.worldMeta;
          if (M && m.data) {
            (M.guests || (M.guests = {}))[p.name.toLowerCase()] = m.data;
          }
          break;
        }
    }
  }
  // every tick: block changes out; every other tick: what each guest sees; every half second: block entities that changed
  tick() {
    const g = this.g;
    if (!this.peers.size) {
      this.blocks.length = 0;
      return;
    }
    if (this.blocks.length) {
      const list = this.blocks.splice(0);
      this.recentBlocks.push(...list);
      if (this.recentBlocks.length > 4000) this.recentBlocks.splice(0, this.recentBlocks.length - 4000);
      for (const p of this.peers.values()) if (p.joined) p2pSendList(p.link, 'B', list);
    }
    // (a snapshot is the latest state: none while the guest's connection is still sending older data. They went into
    // the queue regardless, up to 8 MB - over a slow or relayed connection minutes of them, so every player and mob was
    // seen where it had been long ago, or not at all. One a second still goes: a browser whose count of what waits never
    // came down would otherwise have shown that guest nobody at all)
    if (g.tickCount % 2 === 0) for (const p of this.peers.values()) if (p.joined && p.avatar && (p.link.backlog() < 128 << 10 || g.tickCount % 20 === 0)) g.guard('p2p snapshot', () => this.sendSnapshot(p));
    if (g.tickCount % 10 === 0) {
      for (const [k, be] of g.blockEntities) {
        if (!beKey(k)) continue;
        const j = beJson(be);
        if (this.beSent.get(k) !== j) {
          this.beSent.set(k, j);
          this.toAll({
            t: 'be',
            k,
            data: JSON.parse(j),
            dim: g.dim
          });
        }
      }
    }
    if (g.tickCount % 40 === 0) this.toAll({
      t: 'env',
      time: g.worldTime,
      weather: g.weather,
      rain: g.rainTarget,
      difficulty: g.difficulty
    });
  }
  // a snapshot in as many messages as the connection's message size needs (all but the last say more: 1; the guest
  // puts them together). One too large for it threw, and that guest got none
  sendSnapshot(p) {
    const s = this.snapshot(p),
      j = JSON.stringify(s),
      lim = p.link.maxSize() - 256;
    if (p2pBytes(j) <= lim) {
      p.link.send(j);
      return;
    }
    const parts = [],
      cut = l => {
        if (l.length < 2 || p2pBytes(JSON.stringify(l)) <= lim) parts.push(l);else {
          const h = l.length >> 1;
          cut(l.slice(0, h));
          cut(l.slice(h));
        }
      };
    cut(s.list);
    parts.forEach((l, i) => p.link.send(i < parts.length - 1 ? {
      t: 'E',
      list: l,
      more: 1
    } : {
      t: 'E',
      list: l
    }));
  }
  // the entities near a guest: mobs, items, orbs (within 64 blocks), and the other players wherever they are (vanilla
  // tracks players out to the view distance; at 64 blocks two guests apart lost sight of each other)
  snapshot(p) {
    const g = this.g,
      dim = p.dim || g.dim,
      active = dim === g.dim,
      dd = active ? null : g.dimData && g.dimData[dim],
      a = p.avatar,
      center = (a && (a.netPos || a.pos)) || (p.state && p.state.pos) || g.player.pos,
      R2 = 64 * 64,
      ents = [];
    const pushPlayer = (e, ep) => {
      if (!e.p2pId) e.p2pId = this.nextEnt++;
      ents.push([e.p2pId, 'player', +ep[0].toFixed(2), +ep[1].toFixed(2), +ep[2].toFixed(2), +(e.yaw || 0).toFixed(2), {
        name: e.name,
        look: e.look || null,
        held: e.heldId != null ? e.heldId : null,
        heldx: p2pLooks(e.hand),
        off: e.offhand && e.offhand.id != null ? e.offhand.id : null,
        offx: p2pLooks(e.offhand),
        armor: (e.armorItems || []).map(s => s && s.id),
        armx: p2pArmx(e.armorItems || []),
        sneak: !!e.sneaking,
        swing: e.swingT > 0,
        pitch: e.netPitch || 0,
        swim: !!e.netSwim
      }]);
    };
    for (const e of (active ? g.entities : (dd && dd.entities) || [])) {
      if (e.dead || e === a) continue;
      const ep = e instanceof GuestAvatar ? (e.netPos || e.pos) : e.pos;
      const dx = ep[0] - center[0],
        dz = ep[2] - center[2];
      if (dx * dx + dz * dz > R2 && !(e instanceof GuestAvatar)) continue;
      if (!e.p2pId) e.p2pId = this.nextEnt++;
      const r = [e.p2pId, 0, +ep[0].toFixed(2), +ep[1].toFixed(2), +ep[2].toFixed(2), +(e.yaw || 0).toFixed(2)];
      if (e instanceof GuestAvatar) {
        pushPlayer(e, ep);
        continue;
      } else if (e instanceof ItemEntity) {
        if (!e.stack) continue;
        r[1] = 'item';
        r.push({
          id: e.stack.id,
          n: e.stack.count
        });
      } else if (e instanceof ExperienceOrb) {
        r[1] = 'xp';
        r.push({
          v: e.value || e.v || 1
        });
      } else if (e instanceof Mob && e.type) {
        var _ref2, _e$bodyYaw, _e$heldId2;
        r[1] = e.type;
        r.push({
          b: +((_ref2 = (_e$bodyYaw = e.bodyYaw) !== null && _e$bodyYaw !== void 0 ? _e$bodyYaw : e.yaw) !== null && _ref2 !== void 0 ? _ref2 : 0).toFixed(2),
          h: +(e.headYaw || 0).toFixed(2),
          p: +(e.pitch || 0).toFixed(2),
          ls: +(e.limbSwing || 0).toFixed(2),
          la: +(e.limbAmt || 0).toFixed(2),
          baby: e.baby ? 1 : 0,
          sh: e.sheared ? 1 : 0,
          wc: e.woolColor || 0,
          sz: typeof e.size === 'number' ? e.size : undefined,
          fuse: e.fuse,
          ht: e.hurtTime || 0,
          dt: e.deathTime || 0,
          sw: e.swingT || 0,
          held: (_e$heldId2 = e.heldId) !== null && _e$heldId2 !== void 0 ? _e$heldId2 : e.hand && e.hand.id,
          name: e.customName,
          // (a wither's boss bar: filling while it charges, then its health - the guest's mirror has neither)
          boss: typeof Wither !== 'undefined' && e instanceof Wither ? +(e.invulT > 0 ? 1 - e.invulT / 220 : e.health / e.maxHealth).toFixed(3) : undefined
        });
      } else continue;
      ents.push(r);
    }
    if (active) {
      // the host itself, as a player
      const hp = g.player;
      let hlook = this.hostLook(g);
      if (hlook && hlook.png) {
        if (p._hostLookPngSent) { hlook = Object.assign({}, hlook); delete hlook.png; }
        else p._hostLookPngSent = true;
      }
      ents.push([-1, 'player', +hp.pos[0].toFixed(2), +hp.pos[1].toFixed(2), +hp.pos[2].toFixed(2), +hp.yaw.toFixed(2), {
        name: Account.loggedIn && Account.name || 'Host',
        look: hlook,
        held: hp.inv.held ? hp.inv.held.id : null,
        heldx: p2pLooks(hp.inv.held),
        off: hp.inv.slots[40] ? hp.inv.slots[40].id : null,
        offx: p2pLooks(hp.inv.slots[40]),
        armor: hp.inv.slots.slice(36, 40).map(s => s && s.id),
        armx: p2pArmx(hp.inv.slots.slice(36, 40)),
        sneak: !!hp.sneaking,
        swing: hp.swingT > 0,
        pitch: hp.pitch,
        swim: !!hp.swimming
      }]);
    } else {
      // 其他在同一个非房主维度的客人，互相可见
      for (const q of this.peers.values()) {
        if (q === p || !q.joined || (q.dim || g.dim) !== dim || !q.avatar || q.avatar.dead) continue;
        const e = q.avatar, ep = e.netPos || e.pos;
        const dx = ep[0] - center[0], dz = ep[2] - center[2];
        if (dx * dx + dz * dz > R2) continue;
        pushPlayer(e, ep);
      }
    }
    return {
      t: 'E',
      list: ents
    };
  }
  // a block changed in the host's world (game play, not generation): to the guests, and the chunk marked changed
  onBlock(x, y, z, id, meta, wl, dim) {
    if (this.peers.size) this.blocks.push([x, y, z, id, meta, wl, dim || this.g.dim]);
  }
  kick(id) {
    const p = this.peers.get(id);
    if (!p) return;
    p.link.send({
      t: 'kicked',
      reason: '房主请你离开了房间'
    });
    setTimeout(() => this.dropPeer(id, '被房主请出了房间'), 300);
  }
  close() {
    this.state = 'closed';
    for (const p of this.peers.values()) {
      p.link.send({
        t: 'closed'
      });
      p.link.close();
      if (p.avatar) p.avatar.dead = true;
    }
    this.peers.clear();
    try {
      this.ws && this.ws.close();
    } catch (e) {}
    if (this.g.p2pHost === this) this.g.p2pHost = null;
  }
}

// ================================== the guest ==================================
// 本地房间里房间整体切换维度时，客人自己在新维度里的落点（和单人版 useNetherPortal / enterEndPortal 对应）
function guestDimPlan(g, target, anchor) {
  const p = g.player,
    from = g.dim,
    m = g.worldMeta || {};
  if (!p) return null;
  const hasAnchor = Array.isArray(anchor) && anchor.slice(0, 3).every(Number.isFinite);
  // 在目的地附近找现成的下界传送门方块，找不到就在锚点造一座（和房主用同一个落点，房间的人不会走散）
  const portalPlan = (listName, range, tx, tz, ay) => ({
    pos: hasAnchor ? [anchor[0], anchor[1], anchor[2]] : [tx + 0.5, ay, tz + 0.5],
    place: () => {
      const w = g.world;
      if (hasAnchor) {
        const bx = Math.floor(anchor[0]), by = Math.floor(anchor[1]) + 1, bz = Math.floor(anchor[2]);
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -3; dy <= 3; dy++) {
          if (w.getBlock(bx + dx, by + dy, bz + dz) === 170) {
            const axis = w.getBlock(bx + dx - 1, by + dy, bz + dz) === 170 || w.getBlock(bx + dx + 1, by + dy, bz + dz) === 170 ? 0 : 1;
            g.placeAtPortal([bx + dx, by + dy, bz + dz, axis]);
            return;
          }
        }
      }
      const list = (m.portals && m.portals[listName]) || [];
      let best = null, bd = 1e9;
      for (const q of list) {
        const d = Math.hypot(q[0] - tx, q[2] - tz);
        if (d < range && d < bd) { bd = d; best = q; }
      }
      if (best && w.getBlock(best[0], best[1], best[2]) === 170) g.placeAtPortal(best);
      else g.placeAtPortal(g.buildPortalNear(best ? best[0] : tx, best ? best[2] : tz));
    }
  });
  if (hasAnchor && target === 'nether' && from === 'overworld') return portalPlan('nether', 16, Math.floor(anchor[0]), Math.floor(anchor[2]), 70);
  if (hasAnchor && target === 'overworld' && from === 'nether') return portalPlan('overworld', 128, Math.floor(anchor[0]), Math.floor(anchor[2]), 80);
  if (target === 'end') return {
    pos: [100.5, 49, 0.5],
    place: () => {
      const w = g.world;
      for (let x = 98; x <= 102; x++) for (let z = -2; z <= 2; z++) {
        w.setBlock(x, 48, z, 28, 0, 0);
        for (let y = 49; y <= 51; y++) w.setBlock(x, y, z, 0, 0, 0);
      }
      p.pos = [100.5, 49, 0.5];
      p.prev = [...p.pos];
      p.yaw = Math.PI / 2;
    }
  };
  if (target === 'nether' && from === 'overworld') {
    const tx = Math.floor(p.pos[0] / 8),
      tz = Math.floor(p.pos[2] / 8);
    return {
      pos: [tx + 0.5, 70, tz + 0.5],
      place: () => {
        const w = g.world,
          list = (m.portals && m.portals.nether) || [];
        let best = null,
          bd = 1e9;
        for (const q of list) {
          const d = Math.hypot(q[0] - tx, q[2] - tz);
          if (d < 16 && d < bd) { bd = d; best = q; }
        }
        if (best && w.getBlock(best[0], best[1], best[2]) === 170) g.placeAtPortal(best);
        else {
          g.placeAtPortal(g.buildPortalNear(best ? best[0] : tx, best ? best[2] : tz));
        }
      }
    };
  }
  if (target === 'overworld' && from === 'nether') {
    const tx = Math.floor(p.pos[0] * 8),
      tz = Math.floor(p.pos[2] * 8);
    return {
      pos: [tx + 0.5, 80, tz + 0.5],
      place: () => {
        const w = g.world,
          list = (m.portals && m.portals.overworld) || [];
        let best = null,
          bd = 1e9;
        for (const q of list) {
          const d = Math.hypot(q[0] - tx, q[2] - tz);
          if (d < 128 && d < bd) { bd = d; best = q; }
        }
        if (best && w.getBlock(best[0], best[1], best[2]) === 170) g.placeAtPortal(best);
        else {
          g.placeAtPortal(g.buildPortalNear(best ? best[0] : tx, best ? best[2] : tz));
        }
      }
    };
  }
  if (target === 'overworld') {
    const s = p.spawn || m.spawn || [0, 80, 0];
    return {
      pos: [s[0] + 0.5, s[1], s[2] + 0.5],
      place: () => {
        p.respawnGround = true;
        try { if (g.respawnSettle) g.respawnSettle(); } catch (e) {}
      }
    };
  }
  return null;
}

class LocalGuest {
  constructor(g, code, name) {
    this.g = g;
    this.code = code;
    this.name = name;
    this.reqs = new Map();
    this.reqInfo = new Map();
    this.nextReq = 1;
    this.mirrors = new Map();
    this.picks = new Map();
    this.beSnap = new Map();
    this.outBlocks = [];
    this.admin = false;
    this.state = 'connecting';
    this.dimPending = null;
    this.pendingDim = null;
    this.players = [];
    this.dimBes = {};
    this.lookKey = '';
    this.lookCache = null;
    this.lookDirty = true;
    this.lookSentPng = '';
    this.stateN = 0;
  }
  join() {
    return new Promise((res, rej) => {
      this.res = res;
      this.rej = rej;
      const ws = this.ws = new WebSocket(p2pUrl());
      ws.onopen = () => ws.send(JSON.stringify({
        t: 'join',
        code: this.code,
        token: Account.token || undefined,
        name: this.name
      }));
      ws.onmessage = e => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch (err) {
          return;
        }
        if (m.t === 'joined') {
          this.hostName = m.host;
          this.admin = !!m.admin;
          const pcLink = this.link = new P2PLink(m.ice, x => this.onMsg(x), st => {
            // ignore events from a link already replaced by the relay fallback
            if (this.link !== pcLink || this.state === 'left') return;
            if (st === 'open') {
              this.connOK = true;
              clearTimeout(this.relayTimer);
              this.relayTimer = null;
              clearTimeout(this.discTimer);
              this.discTimer = null;
              return;
            }
            if (st === 'connected') {
              clearTimeout(this.discTimer);
              this.discTimer = null;
              return;
            }
            // ICE 'disconnected' is often temporary (network switch / busy CPU during chunk load):
            // give it a few seconds to recover before falling back
            if (st === 'disconnected') {
              if (!this.discTimer) this.discTimer = setTimeout(() => {
                this.discTimer = null;
                if (this.link === pcLink && this.state !== 'left') this.useRelay('连接中断');
              }, 4000);
              return;
            }
            if (st === 'failed' || st === 'closed') {
              if (this.state === 'left') return;
              this.useRelay(st === 'failed' ? '连接失败' : '连接关闭');
            }
          });
          const pc = pcLink.make(d => ws.send(JSON.stringify({
            t: 'signal',
            data: d
          })));
          pc.ondatachannel = ev => {
            if (this.link === pcLink) pcLink.wire(ev.channel);
          };
          // P2P did not open in time (symmetric NAT / UDP blocked): automatically carry the session over the
          // signaling WebSocket on our server, so loading chunks never ends in "没连上房主"
          this.relayTimer = setTimeout(() => {
            this.relayTimer = null;
            if (!this.connOK && this.link === pcLink && this.state !== 'left') this.useRelay('连接超时');
          }, 8000);
        } else if (m.t === 'signal') {
          if (this.link && this.link.signal) this.link.signal(m.data, d => ws.send(JSON.stringify({
            t: 'signal',
            data: d
          }))).catch(err => console.warn('p2p', err));
        } else if (m.t === 'rly') {
          if (this.link && this.link.deliver) this.link.deliver(m);
        } else if (m.t === 'error') {
          this.state = 'left';
          rej(new Error(m.reason));
        } else if (m.t === 'closed') this.lost('房主关闭了房间');
      };
      ws.onerror = () => {
        if (this.state === 'connecting') {
          this.state = 'left';
          rej(new Error('游戏正在更新中…请稍后'));
        }
      };
    });
  }
  // Fallback when WebRTC cannot connect: relay messages through /p2p (the host switches its side when it gets relay_req)
  useRelay(why) {
    if (this.state === 'left' || (this.link && this.link.isRelay)) return;
    clearTimeout(this.relayTimer);
    this.relayTimer = null;
    clearTimeout(this.discTimer);
    this.discTimer = null;
    const old = this.link;
    const ws = this.ws;
    const relay = this.link = new RelayLink(ws, null, x => this.onMsg(x));
    try {
      old && old.close();
    } catch (e) {}
    try {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({
        t: 'relay_req'
      }));
    } catch (e) {}
    // If the link dropped while chunks were loading, ask again for the chunk replies still outstanding.
    // (Sent after relay_req on the same socket, so the host has already switched this peer to the relay.)
    if (this.reqInfo && this.reqInfo.size) {
      for (const [id, info] of this.reqInfo) {
        if (!this.reqs.has(id)) continue;
        if (this.pieces) this.pieces.delete(id);
        this.send({ t: 'chunk', id, cx: info.cx, cz: info.cz, dim: info.dim || this.g.dim });
      }
    }
    if (this.state === 'connecting') {
      clearTimeout(this.relayFailTimer);
      this.relayFailTimer = setTimeout(() => {
        if (this.state === 'connecting' && this.link === relay) this.lost('连接超时：房主的网络可能不通');
      }, 15000);
    }
  }
  lost(why) {
    if (this.state === 'left') return;
    const was = this.state;
    this.state = 'left';
    clearTimeout(this.relayTimer);
    clearTimeout(this.discTimer);
    clearTimeout(this.relayFailTimer);
    this.relayTimer = this.discTimer = this.relayFailTimer = null;
    try {
      this.link && this.link.close();
    } catch (e) {}
    try {
      this.ws && this.ws.close();
    } catch (e) {}
    const g = this.g;
    if (was === 'connecting') {
      this.rej && this.rej(new Error(why));
      return;
    }
    if (g.p2pGuest === this) {
      g.p2pGuest = null;
      g.worldMeta = null;
      g.startTitle();
      g.ui.open(new ConfirmScreen(g, '离开了本地房间', why, '返回标题画面', () => g.ui.open(new TitleScreen(g))));
    }
  }
  leave() {
    if (this.state === 'left') return;
    this.sendState(true);
    this.state = 'left';
    setTimeout(() => {
      try {
        this.link && this.link.close();
      } catch (e) {}
      try {
        this.ws && this.ws.close();
      } catch (e) {}
    }, 300);
  }
  send(o) {
    return this.link && this.link.send(o);
  }
  // the host's world, as a world of this game: its store id makes the chunk reads go to the host
  async onWelcome(m) {
    const g = this.g,
      id = 'p2p~' + this.code;
    this.players = Array.isArray(m.players) ? m.players.slice() : [];
    const startDim = ['overworld', 'nether', 'end'].includes(m.dim) ? m.dim : 'overworld';
    const dims = {
      overworld: { blockEntities: {}, mobs: [] },
      nether: { blockEntities: {}, mobs: [] },
      end: { blockEntities: {}, mobs: [] }
    };
    dims[startDim].blockEntities = Object.fromEntries(this.wbes || []);
    this.meta = {
      id,
      name: m.name + '（本地房间）',
      seed: String(m.seed),
      gen: m.gen || 2,
      mode: m.mode,
      flat: !!m.flat,
      ...(m.flatClassic ? { flatClassic: true } : {}),
      structures: m.structures !== false,
      difficulty: m.difficulty,
      hardcore: m.hardcore,
      cheats: false,
      time: m.time,
      weather: m.weather,
      rainTarget: m.rain,
      dim: startDim,
      spawn: m.spawn,
      tutorial: -1,
      dims,
      end: { dragonKilled: false, dragonSpawned: false, credits: false, podium2: true },
      player: m.saved || null,
      created: Date.now(),
      lastPlayed: Date.now()
    };
    this.keys = new Set(this.wkeys || []);
    for (const [k, be] of this.wbes || []) this.beSnap.set(k, beJson(be));
    g.p2pGuest = this;
    if (m.admin !== undefined) this.admin = !!m.admin;
    this.state = 'joined';
    await g.loadWorld(id);
    // a first visit: next to the host
    if (!m.saved && m.near) {
      const p = g.player;
      p.pos = [m.near[0] + 1, m.near[1] + 0.5, m.near[2] + 1];
      p.prev = [...p.pos];
      p.spawn = m.spawn;
    }
    if (m.sponsor && m.sponsor.text) g.pendingPin = {
      text: String(m.sponsor.text).slice(0, 80),
      ms: clamp(+m.sponsor.seconds || 30, 0, 300) * 1000
    };
    clearTimeout(this.relayFailTimer);
    this.relayFailTimer = null;
    g.ui.message(`已进入 ${m.host} 的本地房间` + (m.players && m.players.length ? `（还有 ${m.players.join('、')}）` : ''), '#55FF55');
    this.res && this.res();
  }
  onMsg(m) {
    const g = this.g;
    if (m instanceof Uint8Array) {
      const id = m.length >= 5 ? new DataView(m.buffer, m.byteOffset).getUint32(1) : -1,
        r = this.reqs.get(id);
      if (m[0] === 1) {
        if (r) {
          this.reqs.delete(id);
          this.reqInfo.delete(id);
          r(m.length > 5 ? p2pUnpackChunk(m.subarray(5)) : null);
        }
      }
      // a chunk in pieces (p2pFrames): put together at the last one
      else if (m[0] === 2 && r && m.length > 6) {
        const ps = this.pieces || (this.pieces = new Map()),
          l = ps.get(id) || [];
        l.push(m.slice(6));
        if (!m[5]) {
          ps.set(id, l);
          return;
        }
        ps.delete(id);
        this.reqs.delete(id);
        this.reqInfo.delete(id);
        const all = new Uint8Array(l.reduce((s, b) => s + b.length, 0));
        let o = 0;
        for (const b of l) {
          all.set(b, o);
          o += b.length;
        }
        // (its length as its header says, or nothing: a piece lost on the way gave a chunk of shifted blocks)
        const dv = all.length >= 12 ? new DataView(all.buffer) : null;
        r(dv && 12 + dv.getUint32(0) * 2 + dv.getUint32(4) * 2 + dv.getUint32(8) * 4 === all.length ? p2pUnpackChunk(all) : null);
      }
      return;
    }
    switch (m.t) {
      case 'wkeys':
        (this.wkeys || (this.wkeys = [])).push(...m.list);
        break;
      case 'wbes':
        (this.wbes || (this.wbes = [])).push(...m.list);
        break;
      case 'welcome':
        this.onWelcome(m).catch(e => this.lost('进入失败：' + e.message));
        break;
      case 'B':
        {
          const w = g.world;
          if (!w || g.worldMeta !== this.meta) break;
          p2pBlocks.applying++;
          try {
            for (const [x, y, z, id, meta, wl, dm] of m.list) {
              if (dm && dm !== g.dim) continue;
              const k = ckey(x >> 4, z >> 4);
              this.keys.add(k);
              if (w.savedIndex) w.savedIndex.add(k);
              if (w.chunks.has(k)) {
                w.setBlock(x, y, z, id, meta, 3);
                if (wl !== undefined) w.setWaterlogged(x, y, z, !!wl);
              } else if (w.savedChunks) w.savedChunks.delete(k); // (read again from the host when it loads)
            }
          } finally {
            p2pBlocks.applying--;
          }
          break;
        }
      case 'be':
        if (m.dim && m.dim !== g.dim) break;
        if (beKey(m.k) && m.data) {
          const be = g.blockEntities.get(m.k);
          if (be) {
            for (const k in m.data) be[k] = m.data[k];
          } else g.blockEntities.set(m.k, m.data);
          this.beSnap.set(m.k, beJson(g.blockEntities.get(m.k)));
        }
        break;
      case 'E':
        {
          if (!Array.isArray(m.list)) break;
          if (m.more) {
            (this.eParts || (this.eParts = [])).push(...m.list);
            break;
          }
          const list = this.eParts ? this.eParts.concat(m.list) : m.list;
          this.eParts = null;
          this.onEntities(list);
          break;
        }
      case 'env':
        g.worldTime = m.time;
        g.weather = m.weather;
        g.rainTarget = m.rain;
        g.difficulty = m.difficulty;
        break;
      case 'hurt':
        {
          const p = g.player;
          if (!p || p.deathTime > 0) break;
          const from = m.from ? {
            pos: m.from,
            type: 'mob',
            name: m.name
          } : null;
          try {
            p.hurt(m.dmg, {
              type: m.kind === 'player' ? 'player' : m.kind || 'mob',
              attacker: from,
              entity: from
            });
          } catch (e) {
            p.hurt(m.dmg, {
              type: 'generic'
            });
          }
          break;
        }
      // what didn't fit goes back to the host's world (inv.add returns the count left: the old check, left.count, was
      // never true - the rest was lost); an item this game doesn't have goes back whole
      case 'give':
        {
          if (!m.stack || typeof m.stack !== 'object') break;
          const st = knownStack({
              ...m.stack
            }, g, 'p2p give'),
            left = st ? g.player.inv.add(st) : m.stack.count | 0;
          if (st && left < st.count) Sound.ev && Sound.ev('entity.item.pickup', null, 0.2, 1.5);
          if (left > 0) this.send({
            t: 'drop',
            stack: {
              ...(st || m.stack),
              count: left
            },
            pos: g.player.pos.slice(0, 3)
          });
          break;
        }
      case 'xp':
        g.addXp(m.n | 0);
        Sound.ev && Sound.ev('entity.experience_orb.pickup', null, 0.1, 1);
        break;
      case 'admin':
        {
          const p = g.player;
          if (!p) break;
          if (m.a === 'mode') {
            try { g.setMode(m.m, true); } catch (e) {}
            g.ui.message('房主已将你的游戏模式设置为 ' + ({ survival: '生存模式', creative: '创造模式', adventure: '冒险模式', spectator: '旁观模式' }[m.m] || m.m), '#55FF55');
          } else if (m.a === 'tp') {
            if (!Array.isArray(m.pos) || m.pos.length < 3) break;
            p.pos = m.pos.slice(0, 3).map(Number);
            p.prev = [...p.pos];
            if (p.vel) p.vel = [0, 0, 0];
            p.fallDist = 0;
            if (Number.isFinite(m.yaw)) p.yaw = m.yaw;
            if (Number.isFinite(m.pitch)) p.pitch = m.pitch;
            g.ui.message('房主已将你传送', '#55FF55');
          } else if (m.a === 'clear') {
            let fid = null;
            if (m.item) {
              try { const st = cmdItem(m.item); fid = st ? st.id : null; } catch (e) { fid = null; }
              if (fid == null) break;
            }
            for (let i = 0; i < p.inv.slots.length; i++) {
              const s = p.inv.slots[i];
              if (s && (fid == null || s.id === fid)) p.inv.slots[i] = null;
            }
            g.ui.message('房主清除了你的部分背包物品', '#55FF55');
          } else if (m.a === 'kill') {
            try {
              if (g.mode === 'creative' || g.mode === 'spectator') { p.health = 0; p.die({ type: 'void' }); }
              else p.hurt(1e9, { type: 'outOfWorld' });
            } catch (e) { try { p.hurt(20, { type: 'generic' }); } catch (e2) {} }
          }
          break;
        }
      case 'chat':
        g.ui.message(m.sys ? m.text : (typeof tmcChatLine === 'function' ? tmcChatLine(g, m.name, m.text) : `<${m.name}> ${m.text}`), m.sys ? '#FFFF55' : '#FFFFFF');
        break;
      case 'mark':
        Marks.add(String(m.name).slice(0, 16), (m.pos || []).map(v => v | 0));
        g.ui.message(`${m.name} 标记了一个位置`, '#FFD24A');
        break;
      case 'dimbes':
        {
          const dim = ['overworld', 'nether', 'end'].includes(m.dim) ? m.dim : null;
          if (!dim) break;
          this.dimBes = this.dimBes || {};
          (this.dimBes[dim] || (this.dimBes[dim] = [])).push(...(Array.isArray(m.list) ? m.list : []));
          break;
        }
      case 'dim':
        {
          const target = ['overworld', 'nether', 'end'].includes(m.dim) ? m.dim : null;
          if (!target) break;
          this.applyHostDimBes(target);
          this._hostInTarget = !!m.active;
          if (g.state !== 'play') {
            this.pendingDim = target;
            this.pendingAnchor = m.anchor;
            break;
          }
          this.switchDim(target, m.anchor).catch(e => console.warn('p2p dim', e));
          break;
        }
      case 'kicked':
        this.lost(m.reason || '房主请你离开了房间');
        break;
      case 'closed':
        this.lost('房主关闭了房间');
        break;
    }
  }
  // the host's entities, as mirrors: made, moved, removed
  onEntities(list) {
    const g = this.g,
      seen = new Set(),
      live = new Set(g.entities);
    for (const r of list) {
      if (!Array.isArray(r)) continue;
      const [id, type, x, y, z, yaw, d] = r;
      if (![x, y, z].every(Number.isFinite) || type === 'player' && !(d && typeof d === 'object')) continue;
      // (a dropped item as this game has it, or not at all: the mirror's stack was taken as sent, with no check -
      // an item of a newer version threw wherever it was drawn or read)
      const st = type === 'item' ? d && knownStack({
        id: d.id,
        count: d.n || 1,
        dmg: 0
      }, g, 'p2p item') : null;
      if (type === 'item' && !st) continue;
      seen.add(id);
      let e = this.mirrors.get(id);
      // a mirror no longer in the world (its tick threw 5 times running - tickEntity drops those -, or it finished
      // dying): made again. It was kept and moved, never drawn - a player seen once and then never again
      if (e && (e.dead || !live.has(e) || e.mirrorType !== type)) {
        if (e.mirrorType === type && e.deathTime > 0 && d && d.dt) continue;
        e.dead = true;
        e = null;
      }
      if (!e) {
        if (type === 'player') e = new NetPlayer(g, x, y, z, d.name);else if (type === 'item') {
          e = new ItemEntity(g, x, y, z, st, [0, 0, 0]);
          e.tick = netItemTick;
          e.pickup = 1e9;
        } else if (type === 'xp') {
          e = new ExperienceOrb(g, x, y, z, d.v || 1);
          e.tick = netItemTick;
        } else {
          try {
            e = createMob(g, type, x, y, z);
          } catch (err) {
            e = null;
          }
          if (!e) continue;
        }
        e.p2pMirror = true;
        e.p2pId = id;
        e.mirrorType = type;
        e.remote = true;
        e.alwaysTick = true;
        e.persistent = false;
        if (type !== 'item' && type !== 'xp') e.tick = netEntityTick;
        e.netPos = [x, y, z];
        e.lerpN = 0;
        e.netYaw = e.yaw = e.bodyYaw = e.prevBodyYaw = yaw;
        // hitting a mirror hits the host's mob
        if (type !== 'item' && type !== 'xp') e.hurt = (dmg, src) => {
          if (type === 'player') return false;
          const p = g.player,
            k = [e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]];
          this.send({
            t: 'hit',
            id,
            dmg,
            kb: k
          });
          e.hurtTime = 10;
          return true;
        };
        g.entities.push(e);
        this.mirrors.set(id, e);
      }
      e.netPos = [x, y, z];
      e.lerpN = 3;
      e.netYaw = yaw;
      if (type === 'player') {
        e.name = String(d.name || '?').slice(0, 32);
        e.look = p2pLook(d.look);
        e.heldId = p2pItem(d.held);
        e.hand = p2pStack(d.held, d.heldx);
        e.offhand = p2pStack(d.off, d.offx);
        e.armorItems = (Array.isArray(d.armor) ? d.armor : []).map((i, k) => p2pStack(i, Array.isArray(d.armx) ? d.armx[k] : null));
        e.sneaking = d.sneak;
        if (d.swing && !(e.swingT > 0)) e.swingT = 6;
        e.netPitch = d.pitch;
        e.netHead = yaw;
        e.netSwim = d.swim;
      } else if (d && type !== 'item' && type !== 'xp') {
        e.netHead = yaw + (d.h || 0);
        e.netPitch = d.p;
        e.limbSwing = d.ls;
        e.limbAmt = d.la;
        e.prevLimb = d.ls;
        if (d.baby) e.baby = true;
        e.sheared = !!d.sh;
        e.woolColor = d.wc;
        if (d.sz !== undefined) e.size = d.sz;
        if (d.fuse !== undefined) e.fuse = d.fuse;
        if (d.ht > (e.hurtTime || 0)) e.hurtTime = d.ht;
        if (d.dt && !e.deathTime) e.deathTime = 1;
        if (d.sw) e.swingT = d.sw;
        e.heldId = p2pItem(d.held);
        if (d.name) e.customName = d.name;
        if (Number.isFinite(d.boss)) e.bossProg = d.boss;
      } else if (type === 'item' && (!e.stack || e.stack.id !== st.id || e.stack.count !== st.count)) e.stack = st;
    }
    for (const [id, e] of this.mirrors) if (!seen.has(id)) {
      if (!(e.deathTime > 0)) e.dead = true;
      this.mirrors.delete(id);
      this.picks.delete(id);
    }
  }
  // this player, ten times a second
  sendState(final) {
    const g = this.g,
      p = g.player;
    if (!p) return;
    this.stateN = (this.stateN || 0) + 1;
    // 外观（含自己上传的皮肤 base64）不用每 100ms 重新拼一遍：0.5s 核对一次，换装会立刻发现
    if (this.lookDirty || this.stateN === 1 || this.stateN % 10 === 1) {
      let lookNow = null;
      try { lookNow = Skins.mine(g); } catch (e) { lookNow = null; }
      let lookKey = '';
      try { lookKey = JSON.stringify(lookNow); } catch (e) { lookKey = String(Date.now()); }
      if (lookKey !== this.lookKey) { this.lookKey = lookKey; this.lookCache = lookNow; this.lookDirty = true; }
    }
    const includeLook = this.lookDirty || this.stateN === 1 || this.stateN % 20 === 0;
    let sendLook = this.lookCache;
    if (includeLook && sendLook && sendLook.png) {
      if (this.lookSentPng === sendLook.png) { sendLook = Object.assign({}, sendLook); delete sendLook.png; }
      else this.lookSentPng = sendLook.png;
    }
    if (includeLook) this.lookDirty = false;
    this.send({
      t: 'state',
      dim: g.dim,
      pos: p.pos.map(v => +v.toFixed(2)),
      yaw: +p.yaw.toFixed(3),
      pitch: +p.pitch.toFixed(3),
      sneak: !!p.sneaking,
      swing: p.swingT > 0,
      held: p.inv.held ? p.inv.held.id : null,
      heldx: p2pLooks(p.inv.held),
      off: p.inv.slots[40] ? p.inv.slots[40].id : null,
      offx: p2pLooks(p.inv.slots[40]),
      armor: p.inv.slots.slice(36, 40).map(s => s && s.id),
      armx: p2pArmx(p.inv.slots.slice(36, 40)),
      mode: g.mode,
      dead: p.deathTime > 0,
      flying: !!p.flying,
      swim: !!p.swimming,
      ...(includeLook && sendLook ? { look: sendLook } : {})
    });
    if (final || g.tickCount % 200 === 0) this.send({
      t: 'pstate',
      data: {
        pos: [...p.pos],
        yaw: p.yaw,
        pitch: p.pitch,
        health: p.health,
        food: p.food,
        sat: p.saturation,
        xp: p.xp,
        inv: p.inv.slots,
        sel: p.inv.sel,
        flying: p.flying,
        dim: g.dim,
        effects: []
      }
    });
  }
  // the guest's own tick: the player and the mirrors; the host simulates the world
  tick() {
    const g = this.g,
      p = g.player;
    // (each part on its own: a throw in one skipped the rest of the tick - the dead mirrors stayed in the world, as
    // game.js's tick returns before its own clean-up for a guest)
    if (g.tickCount % 2 === 0) g.guard('p2p state', () => this.sendState());
    for (const e of g.entities) if (!e.dead) g.tickEntity(e);
    g.entities = g.entities.filter(e => !e.dead);
    g.guard('particles', () => g.particles.tick());
    if (g.dim === 'overworld' && g.weather > 0.2 && g.tickCount % 2 === 0) g.guard('rain', () => g.rainParticles());
    // items and orbs within reach: asked for (the host gives them if they are still there); an item only with room for
    // it (vanilla: a full inventory leaves it on the ground - asked for anyway it came, went back, and came again)
    const fits = st => {
      const ms = maxStack(st.id);
      for (let i = 0; i < 36; i++) {
        const s = p.inv.slots[i];
        if (!s || sameKind(s, st) && s.count < ms && !ITEMS[s.id].durability) return true;
      }
      return false;
    };
    for (const [id, e] of this.mirrors) {
      if (!(e instanceof ItemEntity || e instanceof ExperienceOrb) || e.dead || p.deathTime > 0 || g.mode === 'spectator') continue;
      if (Math.hypot(e.pos[0] - p.pos[0], e.pos[1] + 0.25 - (p.pos[1] + 0.9), e.pos[2] - p.pos[2]) > 1.6) continue;
      if (e instanceof ItemEntity && !(e.stack && ITEMS[e.stack.id] && fits(e.stack))) continue;
      const t = this.picks.get(id) || 0;
      if (performance.now() - t < 600) continue;
      this.picks.set(id, performance.now());
      this.send({
        t: 'pickup',
        id
      });
    }
    if (this.outBlocks.length && this.link) p2pSendList(this.link, 'b', this.outBlocks.splice(0));
    // block entities this player changed (a chest it put things in): to the host
    if (g.tickCount % 10 === 0) for (const [k, be] of g.blockEntities) {
      if (!beKey(k)) continue;
      const j = beJson(be);
      if (this.beSnap.get(k) !== j) {
        this.beSnap.set(k, j);
        this.send({
          t: 'be',
          k,
          data: JSON.parse(j),
          dim: g.dim
        });
      }
    }
  }
  // 房主下发目标维度的方块实体（箱子/熔炉等）：更新这个维度的数据，首次进入或再次进入都用它
  applyHostDimBes(dim) {
    const g = this.g, list = this.dimBes && this.dimBes[dim];
    if (!list) return;
    delete this.dimBes[dim];
    const map = Object.fromEntries(list);
    const meta = this.meta;
    if (meta) {
      meta.dims = meta.dims || {};
      const md = meta.dims[dim] || (meta.dims[dim] = { blockEntities: {}, mobs: [] });
      md.blockEntities = map;
      if (!md.mobs) md.mobs = [];
    }
    const cached = g.dimData && g.dimData[dim];
    if (cached) cached.blockEntities = new Map(Object.entries(map));
    else if (g.blockEntities && g.dim === dim) g.blockEntities = new Map(Object.entries(map));
  }
  // 客人自己切换维度：清掉旧维度的同步状态，再按原来的 changeDimension 切到目标维度
  switchDim(target, anchor) {
    const g = this.g,
      cd = this._changeDimension;
    if (anchor === undefined && this._nextAnchor !== undefined) { anchor = this._nextAnchor; this._nextAnchor = undefined; }
    if (!cd || !['overworld', 'nether', 'end'].includes(target) || g.dim === target) {
      if (g.dim === target && this.dimPending && this.dimPending.target === target) this.dimPending = null;
      return Promise.resolve();
    }
    if (g.state !== 'play') {
      this.pendingDim = target;
      this.pendingAnchor = anchor;
      return Promise.resolve();
    }
    const pending = this.dimPending && this.dimPending.target === target ? this.dimPending : null;
    this.dimPending = null;
    let plan;
    if (pending) plan = pending;
    else if (Array.isArray(anchor) && anchor.slice(0, 3).every(Number.isFinite)) plan = guestDimPlan(g, target, anchor);
    else plan = guestDimPlan(g, target);
    if (!plan) return Promise.resolve();
    // 旧维度里还没回完的区块请求和方块改动都作废，免得落到新维度
    for (const [id, res] of this.reqs) { try { res(null); } catch (e) {} }
    this.reqs.clear();
    this.reqInfo.clear();
    if (this.pieces) this.pieces.clear();
    this.eParts = null;
    this.outBlocks.length = 0;
    for (const [id, e] of this.mirrors) e.dead = true;
    this.mirrors.clear();
    this.picks.clear();
    this.beSnap.clear();
    if (Array.isArray(g.entities)) for (let i = g.entities.length - 1; i >= 0; i--) if (g.entities[i] && g.entities[i].p2pMirror) g.entities.splice(i, 1);
    this.needDimReady = true;
    this.lookDirty = true; // 换维度后房主会重建玩家替身，把外观（含宠物）重新发一次
    g.__p2pSkipDragon = !!this._hostInTarget; // 房主已经在这个维度时由房主同步末影龙，客人不再本地生成一条
    return cd.call(g, target, plan.pos, plan.place);
  }
  // a chunk the host's world changed: read from the host
  requestChunk(cx, cz) {
    return new Promise(res => {
      const id = this.nextReq++;
      this.reqs.set(id, res);
      const dim = this.g.dim;
      this.reqInfo.set(id, { cx, cz, dim });
      if (!this.send({
        t: 'chunk',
        id,
        cx,
        cz,
        dim
      })) {
        this.reqs.delete(id);
        this.reqInfo.delete(id);
        res(null);
      }
      setTimeout(() => {
        if (this.reqs.has(id)) {
          this.reqs.delete(id);
          this.reqInfo.delete(id);
          if (this.pieces) this.pieces.delete(id);
          res(null);
        }
      }, 20000); // (with the pieces that came)
    });
  }
}

// 本地房间客人用的“待向房主确认”区块索引：每个区块问一次房主有没有改动，问过且没有就记住不再问
class P2PChunkIndex {
  constructor() { this.missing = new Set(); }
  has(k) { return !this.missing.has(k); }
  add(k) { this.missing.delete(k); }
  delete(k) { this.missing.add(k); }
  get size() { return 0; }
  [Symbol.iterator]() { return [][Symbol.iterator](); }
}

// ---- the game around them ----
(() => {
  // the guest's world lives in the host: its store reads go there, nothing of it is saved here
  const isP2P = id => typeof id === 'string' && id.startsWith('p2p~');
  const gw = DB.getWorld.bind(DB),
    pw = DB.putWorld.bind(DB),
    pc = DB.putChunks.bind(DB),
    gc = DB.getChunk.bind(DB),
    ck = DB.chunkKeys.bind(DB);
  DB.getWorld = id => isP2P(id) ? Promise.resolve(game.p2pGuest && game.p2pGuest.meta) : gw(id);
  DB.putWorld = w => isP2P(w && w.id) ? Promise.resolve() : pw(w);
  DB.putChunks = (id, list) => isP2P(id) ? Promise.resolve() : pc(id, list);
  // 本地房间客人的每个维度都先问房主拿该维度的改动区块：没改过的房主回空，客人再用相同种子本地生成
  DB.chunkKeys = id => {
    if (!isP2P(id)) return ck(id);
    return Promise.resolve(new P2PChunkIndex());
  };
  DB.getChunk = (id, cx, cz) => isP2P(id) ? game.p2pGuest ? game.p2pGuest.requestChunk(cx, cz) : Promise.resolve(undefined) : gc(id, cx, cz);
  // block changes: the host's go to the guests; the guest's to the host (unless they came from there)
  const sb = World.prototype.setBlock,
    sm = World.prototype.setMeta,
    swl = World.prototype.setWaterlogged;
  const relay = (w, x, y, z) => {
    const g = typeof game !== 'undefined' && game;
    if (!g || g.world !== w) return;
    const id = w.getBlock(x, y, z),
      meta = w.getMeta(x, y, z),
      wl = w.isWaterlogged(x, y, z) ? 1 : 0;
    if (g.p2pHost) g.p2pHost.onBlock(x, y, z, id, meta, wl, g.dim);else if (g.p2pGuest && !p2pBlocks.applying && g.p2pGuest.state === 'joined') g.p2pGuest.outBlocks.push([x, y, z, id, meta, wl, g.dim]);
  };
  World.prototype.setBlock = function (x, y, z, ...a) {
    const r = sb.call(this, x, y, z, ...a);
    if (r !== false) relay(this, x, y, z);
    return r;
  };
  World.prototype.setMeta = function (x, y, z, meta) {
    const before = this.getMeta(x, y, z);
    const r = sm.call(this, x, y, z, meta);
    if (before !== meta) relay(this, x, y, z);
    return r;
  };
  World.prototype.setWaterlogged = function (x, y, z, v) {
    const r = swl.call(this, x, y, z, v);
    relay(this, x, y, z);
    return r;
  };
  // a guest's dropped items land in the host's world (anyone may pick them up)
  const di = Game.prototype.dropItem;
  Game.prototype.dropItem = function (x, y, z, stack, vel) {
    if (this.p2pGuest && this.p2pGuest.state === 'joined' && stack && stack.count > 0) {
      this.p2pGuest.send({
        t: 'drop',
        dim: this.dim,
        stack: {
          ...stack
        },
        pos: [x, y, z],
        vel
      });
      return null;
    }
    return di.call(this, x, y, z, stack, vel);
  };
  // the host's hostile mobs: each one's tick sees its nearest player as "the player" (who it chases, hits, and whose
  // distance keeps it from despawning)
  const te = Game.prototype.tickEntity;
  Game.prototype.tickEntity = function (e) {
    const H = this.p2pHost;
    if (!H || !H.peers.size || !(e instanceof Mob) || e instanceof GuestAvatar || !(e.T && e.T.hostile)) return te.call(this, e);
    let best = this.player,
      bd = e.distTo(this.player);
    for (const p of H.peers.values()) {
      const a = p.avatar;
      if (a && !a.dead && !a.deadGuest && !a.creative && !a.spectator) {
        const d = e.distTo(a);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
    }
    if (best === this.player) return te.call(this, e);
    const hp = this.player;
    this.player = best;
    try {
      return te.call(this, e);
    } finally {
      this.player = hp;
    }
  };
  // while a room is open nothing pauses the world (the others go on playing). For the tick the screen's pauses is an
  // own property false, put back as it was after: a screen whose pauses is a getter only (物品图鉴) can't be assigned -
  // the throw skipped the whole tick, so the host's world stood still for everyone while it was open (telemetry
  // 11-02/03: 94 devices, 21,464 times; iOS 'Attempted to assign to readonly property', 18)
  const tick = Game.prototype.tick;
  Game.prototype.tick = function () {
    const sc = this.ui && this.ui.screen;
    tick.call(this);
    // 多人房间（本地房间 / 联机服务器）：打开暂停菜单时后面的世界继续运行，不能像单人那样停住
    if (this.p2pHost && this.state === 'play') this.guard('p2p host', () => this.p2pHost.tick());
    if (this.p2pGuest && this.state === 'play' && this.p2pGuest.pendingDim) {
      const d = this.p2pGuest.pendingDim, an = this.p2pGuest.pendingAnchor;
      this.p2pGuest.pendingDim = null;
      this.p2pGuest.pendingAnchor = undefined;
      this.guard('p2p guest dim', () => this.p2pGuest.switchDim(d, an));
    }
    if (this.p2pGuest && this.state === 'play' && this.p2pGuest.needDimReady) {
      this.p2pGuest.needDimReady = false;
      this.p2pGuest.send({ t: 'dimready', dim: this.dim });
    }
  };
  // chat: a guest's goes to the host; the host's (not commands) to the guests
  const rc = runCommand;
  runCommand = function (g, text) {
    if (g.p2pGuest) {
      if (text.startsWith('/')) {
        if (g.p2pGuest.admin) {
          g.p2pGuest.send({ t: 'cmd', text });
          return;
        }
        g.ui.message('本地房间里客人不能用命令', '#FF5555');
        return;
      }
      g.ui.message(typeof tmcChatLine === 'function' ? tmcChatLine(g, g.p2pGuest.name, text) : `<${g.p2pGuest.name}> ${text}`);
      g.p2pGuest.send({
        t: 'chat',
        text
      });
      return;
    }
    if (g.p2pHost && !text.startsWith('/')) {
      const n = Account.loggedIn && Account.name || '房主';
      g.ui.message(typeof tmcChatLine === 'function' ? tmcChatLine(g, n, text) : `<${n}> ${text}`);
      g.p2pHost.toAll({
        t: 'chat',
        name: n,
        text
      });
      return;
    }
    return rc(g, text);
  };
  // markers in a local room go through the host
  const mp = Marks.place;
  Marks.place = function (g) {
    if (g.p2pGuest || g.p2pHost) {
      const t = g.target,
        pos = t ? [...t.pos] : g.player.pos.map(Math.floor),
        me = g.p2pGuest ? g.p2pGuest.name : Account.loggedIn && Account.name || '房主';
      if (g.p2pGuest) g.p2pGuest.send({
        t: 'mark',
        pos
      });else g.p2pHost.toAll({
        t: 'mark',
        name: me,
        pos
      });
      Marks.add(me, pos, '#55FF55');
      return;
    }
    return mp.call(this, g);
  };
  // 本地房间的其他维度：整个房间一起走（房主是权威，切换完成后广播给所有客人一起切到同一维度）
  const cd = Game.prototype.changeDimension;
  LocalGuest.prototype._changeDimension = cd;
  // 客人在房主已经在的末地时不本地生成第二条末影龙（由房主的实体快照同步过来）
  if (Game.prototype.setupDragonFight) {
    const sdf = Game.prototype.setupDragonFight;
    Game.prototype.setupDragonFight = function (...a) {
      if (this.p2pGuest && this.__p2pSkipDragon) return;
      return sdf.apply(this, a);
    };
  }
  Game.prototype.changeDimension = function (...a) {
    const target = a[0];
    if (!['overworld', 'nether', 'end'].includes(target)) return cd.apply(this, a);
    if (this.p2pGuest) {
      if (this.state !== 'play' || this.p2pGuest.state !== 'joined') return Promise.resolve();
      this.p2pGuest.dimPending = { target, pos: Array.isArray(a[1]) ? [...a[1]] : a[1], place: a[2] };
      this.p2pGuest.send({ t: 'dimreq', dim: target });
      this.ui.pinMessage('正在请房主一起前往' + (target === 'nether' ? '下界' : target === 'end' ? '末地' : '主世界') + '…', 2500, '#55FF55');
      return Promise.resolve();
    }
    if (this.p2pHost && this.p2pHost.peers.size && this.state === 'play') {
      const res = cd.apply(this, a);
      Promise.resolve(res).then(() => {
        if (this.p2pHost) this.p2pHost.onHostDim(target);
      });
      return res;
    }
    return cd.apply(this, a);
  };
  // leaving: the host closes the room, a guest leaves it (its inventory stays with the host's world)
  const q = Game.prototype.quitToTitle;
  Game.prototype.quitToTitle = async function () {
    if (this.p2pGuest) {
      const G = this.p2pGuest;
      G.leave();
      this.p2pGuest = null;
      this.worldMeta = null;
      this.startTitle();
      return;
    }
    if (this.p2pHost) this.p2pHost.close();
    return q.call(this);
  };
  // the other players' names over their heads, as on a server (vanilla's name tags: a fixed size, faint through walls,
  // dimmed while sneaking - net.js drawNames). A local room drew none: a friend behind a hill or a wall was nowhere to
  // be found ("玩家进入不会显示模型看不到名字", "房主看不到房间成员名字和实体", feedback 11-01 / 11-02)
  const den = Game.prototype.drawEntities;
  Game.prototype.drawEntities = function (a, env) {
    const r = den.call(this, a, env);
    if ((this.p2pHost || this.p2pGuest) && !this.net && !this.ui.hideHud && this.state === 'play') try {
      NetClient.prototype.drawNames.call({
        g: this
      }, a);
    } catch (err) {
      this.reportError('name tags', err, true);
    }
    return r;
  };
  // a guest's own tick (the world is the host's): in game.js tick, where the server branch is
  // saving a guest's world does nothing here (the host keeps it)
  const sw = Game.prototype.saveWorld;
  Game.prototype.saveWorld = async function (quiet) {
    if (this.p2pGuest) {
      this.p2pGuest.sendState(true);
      return;
    }
    return sw.call(this, quiet);
  };
})();

// ================================== the screens ==================================
// 开本地房间: the warning, the device check, the invite code
class LocalRoomScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '开本地房间', parent);
    this.pauses = false;
    this.titleY = 8;
    this.code = '';
    this.busy = false;
    const fps = game.fps || 0,
      mem = navigator.deviceMemory || 8;
    this.weak = fps && fps < 30 || mem <= 2 || TouchDevice.kind === 'phone';
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.fields = {};
    this.addField('code', cx - 100, u.h - 82, 200, '邀请码（6–12 位英文字母或数字，朋友输入它来加入）', 12, v => v.replace(/[^A-Za-z0-9]/g, '').slice(0, 12));
    this.widgets = [{
      x: cx - 100,
      y: u.h - 54,
      w: 98,
      h: 20,
      gold: true,
      label: () => this.busy ? '正在开房间…' : '我知道了，开房间',
      enabled: !this.busy,
      onClick: () => this.submit()
    }, {
      x: cx + 2,
      y: u.h - 54,
      w: 98,
      h: 20,
      label: '随机邀请码',
      onClick: () => {
        const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        let s = '';
        for (let i = 0; i < 8; i++) s += A[Math.random() * A.length | 0];
        this.code = s;
        this.layout();
      }
    }, {
      x: cx - 100,
      y: u.h - 28,
      w: 200,
      h: 20,
      label: '返回',
      onClick: () => this.back()
    }];
    this.focus('code');
  }
  async submit() {
    const g = this.game;
    if (!/^[A-Za-z0-9]{6,12}$/.test(this.code)) {
      this.say('邀请码要 6–12 位英文字母或数字', true);
      return;
    }
    if (!RoomService.base()) {
      this.say('还没有配置游戏服务器', true);
      return;
    }
    this.busy = true;
    this.say('正在开房间…');
    this.layout();
    const h = new LocalHost(g, this.code);
    try {
      await h.open();
      g.p2pHost = h;
      g.ui.hideInput();
      g.ui.close();
      g.ui.message(`本地房间已经开好：邀请码 ${this.code}（暂停 → 本地房间 可以复制邀请、查看在场的人）`, '#55FF55');
      Telemetry.count && Telemetry.count('p2p_host');
    } catch (e) {
      this.busy = false;
      this.say(e.message, true);
      this.layout();
    }
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2,
      w = Math.min(340, ui.w - 16),
      x = Math.floor(cx - w / 2);
    drawCard(c, x, 22, w, 92, true);
    const lines = [['本地房间会用你的设备运行整个世界：', '#FFD24A'], ['手机 / 电脑会更耗电、发热，人多时可能卡顿；你的网络不好时，其他人也会卡；', '#FFFFFF'], ['你关掉游戏、切到后台或者断网，房间里所有人都会被断开。', '#FF8080'], ['建议：用电脑 + 有线或稳定的 Wi-Fi。本地房间最多 4 人（含你）。', '#A0A0A0'], ['朋友在时你不能去下界 / 末地；朋友的背包会保存在你的存档里。', '#A0A0A0']];
    let y = 28;
    for (const [t, col] of lines) {
      let s = t;
      while (s.length) {
        let n = s.length;
        while (n > 1 && Font.width(s.slice(0, n)) > w - 12) n--;
        Font.draw(c, s.slice(0, n), x + 6, y, col);
        s = s.slice(n);
        y += 10;
      }
    }
    if (this.weak) Font.center(c, fitText(TouchDevice.kind === 'phone' ? '在手机上开房间不太推荐：发热和后台断开都很常见' : '你的设备现在帧率偏低，不太推荐开本地房间', ui.w - 8), cx, 118, '#FF8080');
    this.drawFields(ui);
  }
}
// 本地房间 (pause menu, hosting): the code, who is in, sending someone away, closing the room
class LocalRoomStatusScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '本地房间');
    this.parent = parent;
    this.pauses = false;
    this.titleY = 10;
    this.note = '';
  }
  get H() {
    return this.game.p2pHost;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      H = this.H;
    this.widgets = [];
    if (H) {
      [...H.peers.values()].filter(p => p.joined).forEach((p, i) => this.widgets.push({
        x: cx + 80,
        y: 66 + i * 22,
        w: 60,
        h: 18,
        label: '请离开',
        onClick: () => {
          H.kick(p.id);
          setTimeout(() => this.layout(), 400);
        }
      }));
      this.widgets.push({
        x: cx - 152,
        y: 30,
        w: 98,
        h: 20,
        gold: true,
        label: '复制邀请',
        onClick: async () => {
          this.note = (await copyText(`来我的 TinyMC 本地房间玩：多人游戏 → 输入邀请码 ${H.code}`)) ? '已复制，发给朋友吧' : '复制失败：邀请码 ' + H.code;
        }
      }, {
        x: cx - 50,
        y: 30,
        w: 98,
        h: 20,
        label: '复制邀请码',
        onClick: async () => {
          this.note = (await copyText(H.code)) ? '邀请码已复制' : '复制失败';
        }
      }, {
        x: cx + 52,
        y: 30,
        w: 100,
        h: 20,
        label: '关闭房间',
        onClick: () => {
          H.close();
          this.game.ui.message('本地房间已关闭', '#AAAAAA');
          this.game.ui.open(this.parent);
        }
      });
    }
    this.widgets.push({
      x: cx - 100,
      y: u.h - 28,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.game.ui.open(this.parent)
    });
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2,
      H = this.H;
    if (!H) {
      Font.center(c, '没有开本地房间', cx, 50, '#A0A0A0');
      return;
    }
    const ps = [...H.peers.values()].filter(p => p.joined);
    Font.draw(c, `邀请码 ${H.code}　·　${ps.length + 1} / ${P2P_MAX} 人`, cx - 152, 54, '#FFFF55');
    const rows = [{
      name: (Account.loggedIn && Account.name || '你') + '（房主）'
    }, ...ps];
    rows.forEach((p, i) => {
      const y = 66 + i * 22;
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(cx - 152, y, 290, 18);
      Font.draw(c, p.name, cx - 148, y + 5, '#FFFFFF');
    });
    if (!ps.length) Font.draw(c, '还没有人进来：把邀请码发给朋友，他们在「多人游戏」里输入', cx - 152, 66 + 26, '#A0A0A0');
    if (this.note) Font.center(c, this.note, cx, ui.h - 40, '#80FF80');
  }
  onEsc() {
    this.game.ui.open(this.parent);
  }
}
// 原来的 TinyMC 房间界面：邀请码加入 + 公开房间列表 + 创建房间 / 我的房间 / 刷新列表
class TinyRoomsScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '房间', parent);
    this.parent = parent;
    this.titleY = 10;
    const s = game.settings;
    this.name = typeof Account !== 'undefined' && Account.loggedIn && Account.name || s.netName || 'Steve' + Math.floor(Math.random() * 900 + 100);
    this.code = '';
    this.list = null;
    this.page = 0;
    this.loading = false;
    this.field = null;
    this.fields = {};
    this.note = ''; this.noteColor = '#A0A0A0';
    this.load();
  }
  async load() {
    this.loading = true;
    try {
      const r = await RoomService.api('/api/public');
      this.list = (typeof window.__tmcExtRooms === 'function' ? window.__tmcExtRooms() : []).concat(r.rooms || []);
    } catch (e) {
      this.list = typeof window.__tmcExtRooms === 'function' ? window.__tmcExtRooms() : [];
      this.say(e.message || String(e), true);
    }
    this.loading = false;
    if (this.game.ui.screen === this) this.layout();
  }
  reload() { this.list = null; this.loading = true; this.layout(); this.load(); }
  rows() { return Math.max(2, Math.floor((this.game.ui.h - 82 - 62) / 24)); }
  say(t, bad) { this.note = String(t || ''); this.noteColor = bad ? '#FF6060' : '#A0A0A0'; }
  okName() {
    const n = typeof Account !== 'undefined' && Account.loggedIn && Account.name ? Account.name : nameOnly(this.name);
    if (!n || n.length < 1) { this.say('先输入名字', true); this.focus('name'); return null; }
    this.game.settings.netName = n; this.game.saveSettings();
    return n;
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, n = this.rows(), list = this.list || [];
    this.fields = {};
    if (!(typeof Account !== 'undefined' && Account.loggedIn)) this.addField('name', cx - 152, 42, 148, '你的名字（英文、数字、下划线）', 16, nameOnly);
    else this.name = Account.name;
    this.addField('code', cx + 4, 42, 98, '邀请码', 12, v => String(v || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12));
    const pages = Math.max(1, Math.ceil(list.length / n));
    this.page = clamp(this.page, 0, pages - 1);
    this.widgets = [{
      x: cx + 106, y: 42, w: 46, h: 20, label: '加入', onClick: () => this.submit()
    }, {
      x: cx + 106, y: 66, w: 22, h: 14, label: '<', enabled: this.page > 0,
      onClick: () => { this.page--; this.layout(); }
    }, {
      x: cx + 130, y: 66, w: 22, h: 14, label: '>', enabled: this.page < pages - 1,
      onClick: () => { this.page++; this.layout(); }
    }];
    list.slice(this.page * n, this.page * n + n).forEach((r, i) => {
      const full = r.max > 0 && r.players >= r.max;
      const mine = typeof Account !== 'undefined' && !!Account.name && String(r.owner || '').toLowerCase() === Account.name.toLowerCase();
      this.widgets.push({
        x: cx + 106, y: 84 + i * 24, w: 46, h: 20,
        label: full && !mine ? '已满' : '进入',
        enabled: !full || mine,
        blue: mine,
        tip: [r.name || ((r.owner || '?') + ' 的世界'), '房主 ' + (r.owner || '?') + '，' + (r.players || 1) + '/' + (r.max || 4) + ' 人'],
        onClick: () => this.joinRow(r)
      });
    });
    this.widgets.push({
      x: cx - 152, y: u.h - 52, w: 98, h: 20, label: '创建房间',
      onClick: () => this.goCreate()
    }, {
      x: cx - 50, y: u.h - 52, w: 98, h: 20, label: '我的房间',
      onClick: () => this.openMyRoom()
    }, {
      x: cx + 52, y: u.h - 52, w: 100, h: 20, label: this.loading ? '正在刷新…' : '刷新列表',
      enabled: !this.loading, onClick: () => this.reload()
    }, {
      x: cx - 152, y: u.h - 28, w: 150, h: 20, label: '返回', onClick: () => this.back()
    });
  }
  back() { this.game.ui.hideInput(); this.game.ui.open(this.parent || new MultiplayerScreen(this.game, null)); }
  onEsc() { this.back(); }
  submit() { return this.joinCode(this.code); }
  joinCode(code) {
    const n = this.okName();
    if (!n) return;
    const c = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (c.length < 4) { this.say('输入朋友给你的邀请码，或者从下面的公开房间里选一个', true); this.focus('code'); return; }
    this.game.ui.hideInput();
    return joinLocalRoom(this.game, c, this);
  }
  joinRow(r) {
    if (r.ext) { this.game.ui.hideInput(); return this.game.joinServer ? this.game.joinServer(r.ext, this.okName() || this.name) : null; }
    return this.joinCode(r.code);
  }
  goCreate() {
    const n = this.okName();
    if (!n) return;
    this.game.ui.hideInput();
    openHostPicker(this.game, this);
  }
  openMyRoom() {
    this.game.ui.hideInput();
    if (this.game.p2pHost) this.game.ui.open(new LocalRoomStatusScreen(this.game, this));
    else this.game.ui.open(new MyRoomEmptyScreen(this.game, this));
  }
  mouseDown(ui, mx, my, b) { super.mouseDown(ui, mx, my, b); }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2, n = this.rows(), list = this.list || [];
    const nt = this.note; this.note = '';
    this.drawFields(ui);
    this.note = nt;
    if (typeof Account !== 'undefined' && Account.loggedIn) {
      Font.draw(c, '你的名字', cx - 152, 31, '#A0A0A0');
      Font.draw(c, fitText(Account.name, 146), cx - 150, 48, '#FFFFFF');
    }
    Font.draw(c, '公开房间' + (list.length ? '（' + list.length + '）' : ''), cx - 152, 69, '#FFFFFF');
    if (!this.list) Font.center(c, '正在读取公开房间…', cx, 100, '#A0A0A0');
    else if (!list.length) Font.center(c, '现在还没有公开房间，创建一个吧', cx, 100, '#A0A0A0');
    list.slice(this.page * n, this.page * n + n).forEach((r, i) => {
      const y = 84 + i * 24;
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(cx - 152, y, 254, 20);
      Font.draw(c, fitText(r.name || ((r.owner || '?') + ' 的世界'), 248), cx - 149, y + 2, '#FFFFFF');
      Font.draw(c, fitText('房主 ' + (r.owner || '?') + ' · ' + (r.players || 1) + '/' + (r.max || 4) + ' 人', 248), cx - 149, y + 11, '#90C890');
    });
    if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 74, this.noteColor);
  }
}
window.TinyRoomsScreen = TinyRoomsScreen;
// 没有开房间时的「我的房间」：给可用的创建房间 / 返回按钮，不再出现点了没反应的弹窗
class MyRoomEmptyScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '我的房间');
    this.parent = parent;
    this.titleY = 20;
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2;
    this.widgets = [{
      x: cx - 100, y: u.h - 54, w: 98, h: 20, label: '创建房间', gold: true,
      onClick: () => { this.game.ui.hideInput(); openHostPicker(this.game, this.parent); }
    }, {
      x: cx + 2, y: u.h - 54, w: 98, h: 20, label: '返回',
      onClick: () => this.back()
    }];
  }
  back() { this.game.ui.open(this.parent || new TinyRoomsScreen(this.game, new MultiplayerScreen(this.game, null))); }
  onEsc() { this.back(); }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    Font.center(c, '你还没有开本地房间', cx, 70, '#FFFFFF');
    Font.center(c, fitText('点下面「创建房间」选一个单人存档，就能开房间请朋友进来（最多 4 人）', ui.w - 16), cx, 90, '#A0A0A0');
  }
}
window.MyRoomEmptyScreen = MyRoomEmptyScreen;
(() => {
  // the pause menu: open a local room (single player), or see it (hosting)
  const lay = PauseScreen.prototype.layout;
  PauseScreen.prototype.layout = function () {
    lay.call(this);
    const g = this.game;
    if (window.__tmcExternal && window.__tmcExternal.active) return;
    if (g.net || g.p2pGuest) return;
    const b = this.widgets.find(w => typeof w.label === 'function' && String(w.label()).startsWith('模式：'));
    if (!b) return;
    // (the game-mode button gives up half of its width)
    b.w = 48;
    this.widgets.push({
      x: b.x + 50,
      y: b.y,
      w: 48,
      h: 20,
      gold: !g.p2pHost,
      label: g.p2pHost ? '房间…' : '开房间',
      tip: g.p2pHost ? ['本地房间：邀请码、在场的人'] : ['开一个本地房间，朋友用邀请码加入你的世界（最多 4 人）'],
      onClick: () => onlineGate(g, () => g.ui.open(g.p2pHost ? new LocalRoomStatusScreen(g, this) : new LocalRoomScreen(g, this)), this)
    });
  };
  // 多人游戏界面的「房间」按钮 → 原来的 TinyMC 房间界面（本地房间 / 公开房间 / 我的房间）
  const lay2 = MultiplayerScreen.prototype.layout;
  MultiplayerScreen.prototype.layout = function () {
    const r = lay2.call(this);
    const rw = (this.widgets || []).find(w => w.label === '房间');
    if (rw) rw.onClick = () => { this.game.ui.hideInput(); this.game.ui.open(new TinyRoomsScreen(this.game, this)); };
    return r;
  };
})();
// 在多人游戏界面直接创建房间：先选一个单人存档（或新建世界），进入世界后自动弹出「开本地房间」邀请码界面
function randomHostCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += A[Math.random() * A.length | 0];
  return s;
}
// 开房间的待办：进入世界后要弹出「开本地房间」。也存 localStorage，世界带模组触发整页重载时不会丢
const HOST_PENDING_KEY = 'tmc-host-after-load';
function markHostAfterLoad(g, parent) {
  try { g.__tmcHostAfterLoad = { parent: parent || null, t: Date.now() }; } catch (e) {}
  try { localStorage.setItem(HOST_PENDING_KEY, JSON.stringify({ t: Date.now() })); } catch (e) {}
}
function clearHostAfterLoad(g) {
  try { if (g) g.__tmcHostAfterLoad = null; } catch (e) {}
  try { localStorage.removeItem(HOST_PENDING_KEY); } catch (e) {}
}
function hostAfterLoadPending(g) {
  try { if (g && g.__tmcHostAfterLoad) return true; } catch (e) {}
  try {
    const v = JSON.parse(localStorage.getItem(HOST_PENDING_KEY) || 'null');
    return !!(v && v.t && Date.now() - v.t < 180000);
  } catch (e) { return false; }
}
function openHostPicker(g, parent) {
  clearHostAfterLoad(g);
  const ws = new WorldListScreen(g);
  ws.hostMode = true;
  ws.hostParent = parent || null;
  ws.title = '创建房间 · 选存档';
  g.ui.hideInput();
  g.ui.open(ws);
  return ws;
}
if (typeof WorldListScreen !== 'undefined' && WorldListScreen.prototype) {
  const wlLayout = WorldListScreen.prototype.layout;
  WorldListScreen.prototype.layout = function () {
    const r = wlLayout.call(this);
    if (!this.hostMode) return r;
    try {
      const g = this.game, u = g.ui, cx = u.w / 2;
      this.widgets = (this.widgets || []).filter(w => !w || !['导入原版存档（文件夹）', '导入原版存档（.zip）', '编辑', '删除', '重建'].includes(w.label));
      for (const w of this.widgets) {
        if (w.label === '进入选中的世界') {
          w.label = '用这个存档开房间';
          w.tip = ['用这个单人存档开本地房间（P2P 直连，最多 4 人）', '进入世界后会弹出邀请码界面'];
        }
        if (w.label === '创建新的世界') {
          w.onClick = () => {
            const hostParent = this.hostParent || null;
            const cs = new CreateWorldScreen(g, this);
            const oc = cs.create;
            cs.create = function () {
              markHostAfterLoad(g, hostParent);
              return oc.apply(this, arguments);
            };
            const ob = cs.back;
            cs.back = function () {
              clearHostAfterLoad(g);
              return ob.apply(this, arguments);
            };
            cs.onEsc = function () { this.back(); };
            g.ui.hideInput();
            g.ui.open(cs);
          };
        }
        if (w.label === '取消') {
          w.x = cx - 75; w.y = u.h - 28; w.w = 150; w.h = 20;
        }
      }
    } catch (e) {}
    return r;
  };
  const wlPlay = WorldListScreen.prototype.play;
  WorldListScreen.prototype.play = function () {
    if (!this.hostMode) return wlPlay.apply(this, arguments);
    const w = this.shown()[this.sel];
    if (!w) return;
    const g = this.game;
    g.ui.hideInput();
    markHostAfterLoad(g, this.hostParent || null);
    g.loadWorld(w.id);
  };
  const wlEsc = WorldListScreen.prototype.onEsc;
  WorldListScreen.prototype.onEsc = function () {
    if (!this.hostMode) return wlEsc.apply(this, arguments);
    clearHostAfterLoad(this.game);
    this.game.ui.hideInput();
    this.game.ui.open(this.hostParent || new MultiplayerScreen(this.game, null));
  };
}
// 世界加载完成后：自动打开「开本地房间」，邀请码已随机填好（可改），点一下「我知道了，开房间」即可
setInterval(() => {
  try {
    const g = typeof game !== 'undefined' ? game : window.game;
    if (!g || !hostAfterLoadPending(g)) return;
    if (g.state !== 'play') {
      // 选了缺模组的存档、或退回普通列表/模组页时清掉待办，避免之后进入其它世界误弹开房界面
      try {
        const sc = g.ui && g.ui.screen, cn = sc && sc.constructor && sc.constructor.name;
        if (cn === 'ConfirmScreen' || cn === 'ModsScreen' || (cn === 'WorldListScreen' && !sc.hostMode)) clearHostAfterLoad(g);
      } catch (e) {}
      return;
    }
    if (!g.world || !g.worldMeta) return;
    clearHostAfterLoad(g);
    if (g.p2pHost || g.p2pGuest || g.net) return;
    const sc = new LocalRoomScreen(g, new PauseScreen(g));
    if (!sc.code) sc.code = randomHostCode();
    g.ui.open(sc);
  } catch (e) {}
}, 200);

async function joinLocalRoom(g, code, parent) {
  const name = Account.loggedIn && Account.name || nameOnly(g.settings.netName || '') || 'Steve' + Math.floor(Math.random() * 900 + 100);
  g.ui.hideInput();
  g.ui.open(new LoadingScreen(g, '正在连接本地房间 ' + code + '…'));
  const G = new LocalGuest(g, code, name);
  try {
    await G.join();
  } catch (e) {
    g.ui.open(new ConfirmScreen(g, '没能进入本地房间', e.message, '返回', () => g.ui.open(parent || new TitleScreen(g))));
  }
}