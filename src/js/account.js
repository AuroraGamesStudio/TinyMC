'use strict';

// ---------------------------------------------------------------------------
// 离线账户（原版 Minecraft 的“离线模式”账户）：玩家名存在本机，不需要登录、不需要 B站。
//
//   - 玩家名：在「皮肤和装饰」或「账号」里直接填，3–16 位字母、数字或下划线（和原版一样）
//   - 皮肤：预设皮肤 / 自己上传的皮肤（PNG、JPG、WebP，64×64 或 64×32）
//   - 披风、帽子、宠物、前缀：全部直接可用，不再有“三连 / 关注”这类解锁条件
//   - 云存档：用玩家名当身份，走自建服务器（NET_CONFIG.cloud），换设备填同一个名字就能接着玩
//
// 这个文件以前是 B站 Toy 账号（登录、识别码、三连解锁、管理员后台），现在整块换掉了：
// 只保留界面上还用得到的部分（Account、LoginScreen、AccountScreen、UnlockScreen、FollowGateScreen）
// 和两个画卡片的小工具（drawCard / drawIcon）。
// ---------------------------------------------------------------------------

// 云存档 / 云端的基址（和联机信令同一台自建服务器）
const CloudService = {
  base() {
    const q = new URLSearchParams(location.search).get('cloud');
    const c = window.NET_CONFIG || {};
    return String(q || c.cloud || c.rooms || '').replace(/\/+$/, '');
  }
};

window.TMC_PASS_TOY_URL = window.TMC_PASS_TOY_URL || 'https://www.bilibili.com/toy/tinymc-pass/index.html';
const ACCOUNT_VIDEO_ID = 'BV1wtU7zZEGF';
const ACCOUNT_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const DEFAULT_NAME = 'Steve';
const OWNER_NICKS = ['猫猫虫出动喵'];
const isOwnerNick = n => OWNER_NICKS.includes(String(n || '').trim());

const Account = {
  // 账户数据（本地）：{ name, skin: {skin, slim, cape, hat, pet, pre}, settings: {...}, createdAt }
  data: null,
  // 云端身份：'off:<玩家名>'（云存档服务器按这个认人；改名等于换身份，界面上有说明）
  token: '',
  offline: true,
  gate: null,
  checking: false,
  lastCheck: 0,
  get unlocks() {
    if (this.data && this.data.unlocks) return this.data.unlocks;
    return { triple: false, follow: false, like: false, coin: false, fav: false };
  },
  set unlocks(v) {
    if (this.data) this.data.unlocks = v;
  },
  appliedFor: '',

  load() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem('mcjs-offline-account') || 'null');
    } catch (e) {}
    if (s && s.name) {
      this.data = s;
    } else {
      // 从旧版（B站 账号）迁移一次名字，别的都不要
      let old = null;
      try {
        old = JSON.parse(localStorage.getItem('mcjs-account') || 'null');
      } catch (e) {}
      const n = old && old.account && ACCOUNT_NAME_RE.test(String(old.account.name || '')) ? old.account.name : '';
      this.data = {
        name: n || DEFAULT_NAME,
        skin: old && old.account && old.account.skin ? old.account.skin : {},
        settings: old && old.account && old.account.settings ? old.account.settings : {},
        createdAt: Date.now()
      };
    }
    if (!this.data.skin) this.data.skin = {};
    if (!this.data.settings) this.data.settings = {};
    const vid = ACCOUNT_VIDEO_ID;
    if (!this.data.unlocks || typeof this.data.unlocks !== 'object') this.data.unlocks = { follow: false, triple: false, like: false, coin: false, fav: false };
    if (this.data.unlockVideo !== vid) {
      this.data.unlocks = { follow: false, triple: false, like: false, coin: false, fav: false };
      this.data.unlockVideo = vid;
    }
    if (isOwnerNick(this.data.name) || (this.data.bili && isOwnerNick(this.data.bili.nickname))) {
      this.data.admin = true;
      this.data.super = true;
      this.data.unlocks = { follow: true, triple: true, like: true, coin: true, fav: true, video: vid, charge: true };
      this._tripleParts = { like: true, coin: true, fav: true, all: true, video: vid };
    }
    // 云端身份用的纯 ASCII 名字：B站昵称可能是中文，云存档 / 联机 token 用别名（老的离线玩家沿用原来的名字）
    if (!this.data.tokenName || !ACCOUNT_NAME_RE.test(String(this.data.tokenName))) {
      const n = String(this.data.name || '');
      this.data.tokenName = ACCOUNT_NAME_RE.test(n) ? n : (this.data.bili && this.data.bili.openId ? this.biliTokenName(this.data.bili.openId) : DEFAULT_NAME);
    }
    this.syncToken();
    this.save();
  },
  save() {
    try {
      localStorage.setItem('mcjs-offline-account', JSON.stringify(this.data));
    } catch (e) {}
  },
  syncToken() {
    this.token = this.data && this.data.tokenName ? 'off:' + this.data.tokenName : '';
  },
  get loggedIn() {
    return !!(this.data && this.data.name);
  },
  // 云端身份可用（离线名字也有 off:<名字> 的稳定身份，云存档 / 玩家档案都存服务器）
  get biliLoggedIn() {
    return !!(this.token && this.data && this.data.name);
  },
  // 管理员标记由服务器按 B站 账号 token 判定，客户端只读（/api/player/state 返回 admin: true）
  get isAdmin() {
    if (!this.data) return false;
    if (this.data.admin === true || this.data.super === true) return true;
    if (isOwnerNick(this.data.name) || (this.data.bili && isOwnerNick(this.data.bili.nickname))) return true;
    return false;
  },
  get name() {
    return this.data && this.data.name ? this.data.name : DEFAULT_NAME;
  },
  device() {
    const u = navigator.userAgent;
    return (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : '其他') + ' · ' + (/Edg\//.test(u) ? 'Edge' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : /Firefox/.test(u) ? 'Firefox' : '浏览器');
  },

  // ---- B站授权登录（用 B站 昵称；自己改名字的功能已经删掉）----
  // B站昵称可能是中文 / 特殊字符：云存档和联机的身份 token 用纯 ASCII 别名（按 toyOpenId 算，固定不变，换设备也认得出）
  biliTokenName(openId) {
    const str = String(openId || 'unknown');
    let h1 = 5381, h2 = 52711;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = ((h1 * 33) ^ c) >>> 0;
      h2 = ((h2 * 37) + c) >>> 0;
    }
    let t = (h1.toString(36) + h2.toString(36)).toUpperCase().replace(/[^A-Z0-9]/g, '');
    while (t.length < 8) t += 'X';
    return ('Bili_' + t).slice(0, 16);
  },
  // 写回授权资料：显示 / 游戏内名 = B站 昵称；云端 token = ASCII 别名
  useBiliProfile(p) {
    const nick = String(p && p.nickname || '').trim().slice(0, 24);
    if (!nick) throw new Error('没有拿到 B站 昵称，请先在 B站 登录并同意授权');
    const oid = String(p && p.toyOpenId || '');
    const tc = String(p && p.tokenName || '');
    const name = nick.slice(0, 16);
    this.data.bili = { openId: oid, nickname: nick, avatar: String(p && p.avatar || '') };
    if (p && p.code && /^[A-Z0-9]{8,12}$/.test(String(p.code))) this.data.bili.code = String(p.code);
    this.data.name = name;
    const old = String(this.data.tokenName || '');
    if (tc && ACCOUNT_NAME_RE.test(tc)) this.data.tokenName = tc;
    else if (!ACCOUNT_NAME_RE.test(old) || old === DEFAULT_NAME) this.data.tokenName = this.biliTokenName(oid || nick);
    this.syncToken();
    this.save();
    this.appliedFor = '';
    if (typeof game !== 'undefined' && game) { game.playerName = name; if (game.player) game.player.name = name; }
    if (typeof game !== 'undefined' && game && game.net && game.net.sendLook) {
      try {
        game.net.sendLook();
      } catch (e) {}
    }
    // B站 授权登录后自动向服务器登记/取回该账号的 8 位识别码（不再展示旧的 TM1 长码）
    if (!this.data.bili.code) { try { this.ensureCode().catch(() => {}); } catch (e) {} }
    return this.data;
  },
  // 取这个账号的 8 位短识别码：服务器按 token 查已有码，没有就生成一个并保存（同一账号固定不变）
  ensureCode(force) {
    try {
      const b = this.data && this.data.bili;
      if (!b) return Promise.reject(new Error('还没有登录'));
      if (!force && b.code && /^[A-Z0-9]{8}$/.test(String(b.code))) return Promise.resolve(String(b.code));
      if (this._codeAsk) return this._codeAsk;
      const token = String(this.data.tokenName || '');
      const name = String(b.nickname || this.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24);
      if (!/^[A-Za-z0-9_]{3,16}$/.test(token)) return Promise.reject(new Error('账号身份不对，不能生成识别码'));
      const base = (typeof CloudService !== 'undefined' && CloudService.base()) || '';
      if (!base) return Promise.reject(new Error('没有配置服务器'));
      this._codeAsk = fetch(base + '/api/code/ensure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, name })
      }).then(r => r.json()).then(j => {
        const c = String(j && j.code || '').toUpperCase();
        if (!j || !j.ok || !/^[A-Z0-9]{8}$/.test(c)) throw new Error((j && j.error) || '服务器没有返回 8 位识别码');
        this.data.bili.code = c;
        // 服务器同步下来的主识别码可能和本机旧缓存不同（同一账号在通行证 Toy / 游戏里生成过两条），用服务器的
        if (j.name) this.data.bili.nickname = this.data.bili.nickname || String(j.name);
        this.save();
        return c;
      }).finally(() => { this._codeAsk = null; });
      return this._codeAsk;
    } catch (e) { return Promise.reject(e); }
  },
  // 识别码登录：8 位字母数字短识别码（存在服务器里：识别码 Toy / 授权登录登记 code → {B站昵称, 云身份}）
  // 也兼容老格式长识别码：TM1.<base64url(B站昵称)>.<云身份>
  async useBiliCode(raw) {
    const code = String(raw || '').trim().replace(/\s+/g, '').toUpperCase();
    if (/^[A-Z0-9]{8}$/.test(code)) {
      let r;
      try {
        const base = (typeof CloudService !== 'undefined' && CloudService.base()) || '';
        if (!base) throw new Error('没有配置服务器');
        const f = await fetch(base + '/api/code/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
        r = await f.json();
      } catch (e) {
        throw new Error('连不上服务器，识别码登录失败：' + ((e && e.message) || e));
      }
      if (!r || !r.ok) throw new Error((r && r.error) || '没有这个识别码');
      if (!r.name || !r.token) throw new Error('服务器上的识别码数据不对');
      const prof = this.useBiliProfile({ nickname: r.name, toyOpenId: r.openId || '', tokenName: String(r.token), avatar: r.avatar || '', code: r.code || code });
      this.applyServerStatus(r);
      return prof;
    }
    const m = /^TM1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_]{3,16})$/.exec(String(raw || '').trim());
    if (!m) throw new Error('识别码不对：应该是 8 位字母数字（在「TinyMC 通行证」Toy 里获取）');
    let nick = '';
    try {
      let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      const bin = atob(b), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      nick = new TextDecoder('utf-8').decode(bytes).trim();
    } catch (e) { nick = ''; }
    if (!nick) throw new Error('识别码里没有读出昵称，请重新复制完整的识别码');
    return this.useBiliProfile({ nickname: nick, toyOpenId: m[2], avatar: '', tokenName: m[2] });
  },
  // 网页里直接输入 B站 用户名登录：按名字算出 8 位识别码 → 登记到服务器（撞码会换发新码）→ 用这个码登录
  async nameCodeLogin(nameRaw) {
    const nick = String(nameRaw || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!nick) throw new Error('先输入你的 B站 用户名');
    const token = this.biliTokenName('name:' + nick.toLowerCase());
    // 由名字确定性生成 12 位（字母+数字）
    const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let h1 = 2166136261, h2 = 123456789;
    const str = 'tinymc-name:' + nick.toLowerCase();
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = (Math.imul(h2, 31) + c) >>> 0; }
    let out = '', x1 = h1, x2 = h2;
    for (let i = 0; i < 8; i++) {
      out += CH[((i % 2 ? x2 : x1) >>> 0) % 32];
      x1 = (Math.imul(x1, 1103515245) + 12345) >>> 0;
      x2 = (Math.imul(x2, 22695477) + 1) >>> 0;
    }
    if (!/[0-9]/.test(out)) out = out.slice(0, 7) + '7';
    if (!/[A-Z]/.test(out)) out = 'A' + out.slice(1);
    let code = out;
    try {
      const base = (typeof CloudService !== 'undefined' && CloudService.base()) || '';
      if (base && typeof fetch === 'function') {
        const f = await fetch(base + '/api/code/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name: nick, token }) });
        const j = await f.json();
        if (j && j.ok && /^[A-Z0-9]{8,12}$/.test(String(j.code || ''))) code = String(j.code);
      }
    } catch (e) {}
    return this.useBiliProfile({ nickname: nick, toyOpenId: '', tokenName: token, avatar: '', code });
  },
  // 当前账号的识别码：只展示服务器登记的 8 位短码（没有时由 ensureCode() 自动生成；不再拼 TM1 长码）
  biliCode() {
    try {
      const b = this.data && this.data.bili;
      if (!b) return '';
      const c = String(b.code || '').toUpperCase();
      return /^[A-Z0-9]{8}$/.test(c) ? c : '';
    } catch (e) { return ''; }
  },
  // 改名已经删掉：玩家名只能用 B站 授权登录后的昵称
  setName() {
    throw new Error('玩家名由 B站 授权决定，不能自己改');
  },
  // 离线登录：必须自己起一个名字（不能用默认的 Steve），没有云存档
  setOfflineName(name) {
    const n = String(name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
    if (!ACCOUNT_NAME_RE.test(n)) throw new Error('离线名字要 3–16 位，只能用英文字母、数字和下划线');
    this.data.name = n;
    this.data.tokenName = n;
    this.data.bili = null;
    this.syncToken();
    this.save();
    this.appliedFor = '';
    if (typeof game !== 'undefined' && game) { game.playerName = n; if (game.player) game.player.name = n; }
    return n;
  },

  // ---- 皮肤 ----
  get skin() {
    return this.data && this.data.skin ? this.data.skin : {};
  },

  // ---- 解锁：玩具 SDK 读取 B站「关注 / 点赞 / 投币 / 收藏」状态 ----
  // 关注 UP 主 → 动态披风；点赞+投币+收藏（三连）→ 静态披风 + 高级预设皮肤；
  // 关注 + 三连 → 多人联机 + 模组商店；AI 大肥鱼 → B站充电（Toy.chargeUnlock）单独解锁。
  has(what) {
    if (!this.loggedIn) return false;
    if (this.isAdmin) return true;
    const u = this.unlocks || {};
    if (what === 'anim') return !!u.follow;
    if (what === 'static' || what === 'skin') return this.tripleOk();
    if (what === 'online') return !!u.follow && this.tripleOk();
    if (what === 'jing') return !!u.follow && this.tripleOk();
    if (what === 'like') return !!u.like;
    if (what === 'coin') return !!u.coin;
    if (what === 'fav') return !!u.fav;
    if (what === 'follow') return !!u.follow;
    return false;
  },
  allUnlocked() {
    return this.has('anim') && this.has('static') && this.has('online');
  },
  tripleOk() {
    if (this.isAdmin) return true;
    const u = this.unlocks || {};
    return !!u.triple || !!(u.like && u.coin && u.fav);
  },
  tripleParts() {
    const u = this.unlocks || {};
    return this._tripleParts || {
      all: this.tripleOk(),
      like: !!u.like,
      coin: !!u.coin,
      fav: !!u.fav,
      video: ACCOUNT_VIDEO_ID
    };
  },
  // 把服务器返回的解锁状态写入本机账号（识别码登录 / 刷新解锁状态共用）
  applyServerStatus(s) {
    if (!s || typeof s !== 'object') return false;
    const d = this.data || (this.data = {});
    const raw = s.unlocks && typeof s.unlocks === 'object' ? s.unlocks : null;
    if (raw) {
      const like = !!raw.like, coin = !!raw.coin, fav = !!raw.fav, follow = !!raw.follow;
      const triple = !!(raw.triple || (like && coin && fav));
      d.unlocks = { follow, triple, like, coin, fav, video: ACCOUNT_VIDEO_ID, charge: !!(s.charge || raw.charge) };
      this._tripleParts = { like, coin, fav, all: triple, video: ACCOUNT_VIDEO_ID };
      d.unlockVideo = ACCOUNT_VIDEO_ID;
    }
    if (s.name && isOwnerNick(s.name)) s.admin = true;
    if (s.admin !== undefined) { d.admin = !!s.admin; if (d.admin) d.super = true; else delete d.super; }
    if (d.admin || isOwnerNick(d.name) || (d.bili && isOwnerNick(d.bili.nickname))) {
      d.admin = true; d.super = true;
      d.unlocks = { follow: true, triple: true, like: true, coin: true, fav: true, video: ACCOUNT_VIDEO_ID, charge: true };
      this._tripleParts = { like: true, coin: true, fav: true, all: true, video: ACCOUNT_VIDEO_ID };
    }
    if (s.charge !== undefined) d.charge = !!s.charge;
    if (!d.bili) d.bili = {};
    if (s.avatar !== undefined) d.bili.avatar = String(s.avatar || '');
    if (s.openId) d.bili.openId = String(s.openId);
    this.lastCheck = Date.now();
    try { this.save(); } catch (e) {}
    return true;
  },
  async loadGate(force) {
    if (this.gate && !force) return this.gate;
    this.gate = { follow: true, triple: true, videos: [ACCOUNT_VIDEO_ID], requireAccount: false, jump: {} };
    return this.gate;
  },
  // 解锁状态由服务器（TinyMC 通行证 Toy 登记的三连/关注结果）提供，不再调用 Toy SDK
  async checkUnlocks(quiet) {
    if (this.checking) return null;
    this.checking = true;
    try {
      if (!this.loggedIn) return { ok: false, inToy: true, error: '请先用识别码登录' };
      const base = (typeof CloudService !== 'undefined' && CloudService.base()) || '';
      if (!base) return { ok: false, inToy: true, error: '还没有配置服务器地址' };
      const before = {
        follow: !!this.unlocks.follow, triple: this.tripleOk(), online: this.has('online'),
        like: !!this.unlocks.like, coin: !!this.unlocks.coin, fav: !!this.unlocks.fav
      };
      let r = null;
      try {
        const code = this.biliCode();
        const f = await fetch(base + '/api/unlock/status', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code || undefined, _t: this.token })
        });
        r = await f.json();
      } catch (e) {
        return { ok: false, inToy: true, error: '连不上服务器：' + ((e && e.message) || e) };
      }
      if (!r || !r.ok) return { ok: false, inToy: true, error: (r && r.error) || '服务器没有返回解锁状态' };
      this.applyServerStatus(r);
      const u = this.data.unlocks;
      const got = [];
      if (!before.follow && u.follow) got.push('关注');
      if (!before.like && u.like) got.push('点赞');
      if (!before.coin && u.coin) got.push('投币');
      if (!before.fav && u.fav) got.push('收藏');
      if (!before.triple && this.tripleOk()) got.push('三连');
      if (!before.online && this.has('online')) got.push('联机/模组');
      if (got.length && !quiet && typeof game !== 'undefined' && typeof unlockCelebrate === 'function') unlockCelebrate(game, got);
      const lost = (before.online && !this.has('online')) || (before.triple && !this.tripleOk()) || (before.follow && !u.follow);
      if (lost && !quiet && typeof game !== 'undefined' && game.ui && game.ui.toast) game.ui.toast('解锁已收回', '关注 / 三连取消后，对应功能会重新锁上');
      return { ok: true, inToy: true, follow: !!u.follow, triple: this.tripleOk(), parts: this.tripleParts(),
        charge: !!(u.charge || (this.data && this.data.charge)), got, lost, error: null };
    } finally { this.checking = false; }
  },
  pickVideo() { return ACCOUNT_VIDEO_ID; },

  // ---- 数据更新（本地）----
  took(j) {
    if (j && j.account) this.data = Object.assign({}, this.data, j.account);
    this.syncToken();
    this.save();
    this.applySettings();
    return j || {};
  },
  async update(fields) {
    if (fields && typeof fields === 'object') {
      for (const k in fields) {
        if (k === 'name') continue; // 改名已经删掉（B站授权决定）
        if (k === 'skin') this.data.skin = Object.assign({}, this.data.skin, fields.skin);
        else this.data[k] = fields[k];
      }
    }
    this.save();
    this.applySettings();
    return this.data;
  },
  async refresh() {
    this.load();
    return this.data;
  },
  // 只为了让旧代码能编译/调用：登录已改成上面的 B站 授权登录，其余仍是占位
  async loginCode() {
    return this.data;
  },
  async logout() {
    return true;
  },
  async resetCode() {
    return '';
  },
  chooseOffline() {
    this.offline = true;
  },
  async remove() {
    try {
      localStorage.removeItem('mcjs-offline-account');
      localStorage.removeItem('mcjs-account');
    } catch (e) {}
    this.data = {
      name: DEFAULT_NAME,
      tokenName: DEFAULT_NAME,
      skin: {},
      settings: {},
      createdAt: Date.now()
    };
    this.syncToken();
    this.save();
  },
  ownBili() {
    return false;
  },

  // ---- 设置跟着账户走（这里是本机存储）----
  applySettings() {
    const s = this.data && this.data.settings;
    if (!s || typeof game === 'undefined' || !game || !game.settings || this.appliedFor === this.name) return;
    this.appliedFor = this.name;
    // 名下同步的键位也过滤一次同源其它游戏（猫猫激战）写进去的那套键位，避免把 E/T 又盖坏
    const fk = s.keys;
    if (fk && typeof fk === 'object' && ((fk.inventory === 'KeyI' ? 1 : 0) + (fk.chat === 'Enter' ? 1 : 0) + (fk.swapOffhand === 'KeyG' ? 1 : 0) + (fk.companion === 'KeyJ' ? 1 : 0)) >= 2) delete s.keys;
    for (const k of ACCOUNT_SETTINGS) if (s[k] !== undefined) game.settings[k] = s[k];
    game.saveSettings && game.saveSettings();
  },
  settingsChanged() {
    if (typeof game === 'undefined' || !game || !game.settings) return;
    clearTimeout(this.setT);
    this.setT = setTimeout(() => {
      const s = {};
      for (const k of ACCOUNT_SETTINGS) if (game.settings[k] !== undefined) s[k] = game.settings[k];
      this.data.settings = s;
      this.save();
    }, 1000);
  },

  // ---- 请求：云端（云存档）走自建服务器；别的走原来内置的房间服务 ----
  async api(path, body) {
    const cloud = String(path || '').startsWith('/api/cloud');
    if (cloud && !this.biliLoggedIn) throw new Error('离线登录不能用云存档：请先用识别码登录');
    const base = cloud ? CloudService.base() : (typeof RoomService !== 'undefined' ? RoomService.base() : '');
    if (!base) throw new Error(cloud ? '还没有配置云存档服务器地址' : '还没有配置游戏服务器地址');
    const send = body || this.token ? JSON.stringify(this.token ? {
      ...(body || {}),
      _t: this.token
    } : body) : undefined;
    let r;
    try {
      const f = await fetch(base + path, {
        method: send ? 'POST' : 'GET',
        body: send
      });
      r = {
        status: f.status,
        ok: f.ok,
        text: await f.text()
      };
    } catch (e) {
      throw new Error(cloud ? '连不上云存档服务器，检查一下网络' : '连不上服务器，检查一下网络');
    }
    let j;
    try {
      j = JSON.parse(r.text);
    } catch (e) {
      j = {
        error: '服务器返回的内容看不懂（HTTP ' + r.status + '）'
      };
    }
    if (!r.ok || j && j.error) throw Object.assign(new Error(j && j.error || 'HTTP ' + r.status), {
      status: r.status,
      body: j
    });
    return j;
  }
};

// the settings that follow the account to other devices (not the ones about this device's screen or speed)
const ACCOUNT_SETTINGS = ['fov', 'sens', 'volume', 'gamma', 'bobbing', 'advTooltips', 'keys', 'autoJump', 'invertY', 'subtitles', 'chatOpacity', 'tutorialOff', 'minimap', 'deathMarker', 'recipeHints', 'vibrate', 'quickChat'];
Account.load();

// ---------------------------------------------------------------------------
// 玩家档案上云：账号、皮肤/装饰/设置、上传的自定义皮肤等全部按 off:<名字> 存到服务器
// 换设备 / 清浏览器缓存后用同一个名字回来，服务器上的数据会自动恢复
// ---------------------------------------------------------------------------
(function () {
  if (typeof CloudService === 'undefined') return;
  const SYNC_PATH = '/api/player/state';
  let applying = false, pulledToken = '', pullingTok = '', pushT = 0, lastSnap = '';
  function syncBase() { try { return CloudService.base(); } catch (e) { return ''; } }
  function syncToken() { return Account.token || ''; }
  function tinyKv() {
    const kv = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k === 'mcjs-skin-ups' || k.indexOf('mcjs-skin-up:') === 0) {
          const v = localStorage.getItem(k);
          if (v && v.length < 600000) kv[k] = v;
        }
      }
    } catch (e) {}
    return kv;
  }
  function tinySnapshot() {
    const d = Account.data || {};
    return {
      account: {
        name: d.name || '',
        tokenName: d.tokenName || '',
        skin: Object.assign({}, d.skin || {}),
        settings: Object.assign({}, d.settings || {}),
        owned: Array.isArray(d.owned) ? d.owned.slice() : [],
        createdAt: d.createdAt || 0,
        bili: d.bili || null
      },
      kv: tinyKv(),
      at: Date.now()
    };
  }
  function applyTiny(doc) {
    const t = doc && doc.data && doc.data.tiny;
    if (!t || !t.account) return false;
    const acc = t.account;
    applying = true;
    try {
      const d = Account.data || (Account.data = {});
      if (acc.name) d.name = String(acc.name).slice(0, 16);
      if (acc.tokenName && ACCOUNT_NAME_RE.test(String(acc.tokenName))) d.tokenName = String(acc.tokenName);
      if (acc.skin && typeof acc.skin === 'object') d.skin = Object.assign({}, d.skin || {}, acc.skin);
      if (acc.settings && typeof acc.settings === 'object') d.settings = Object.assign({}, d.settings || {}, acc.settings);
      if (Array.isArray(acc.owned)) d.owned = Array.from(new Set([].concat(Array.isArray(d.owned) ? d.owned : [], acc.owned)));
      if (acc.createdAt) d.createdAt = acc.createdAt;
      if (acc.bili) d.bili = acc.bili;
      const adm = doc && doc.admin === true;
      d.admin = adm;
      if (adm) d.super = true; else if (d.super) delete d.super;
      if (t.kv && typeof t.kv === 'object') {
        for (const k of Object.keys(t.kv)) {
          if (k === 'mcjs-skin-ups' || k.indexOf('mcjs-skin-up:') === 0) {
            try { localStorage.setItem(k, String(t.kv[k])); } catch (e) {}
          }
        }
      }
      Account.syncToken();
      try { localStorage.setItem('mcjs-offline-account', JSON.stringify(Account.data)); } catch (e) {}
      Account.appliedFor = '';
      try { Account.applySettings(); } catch (e) {}
      try { if (typeof game !== 'undefined' && game) { game.playerName = Account.name; if (game.player) game.player.name = Account.name; } } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('tmc-account-synced', { detail: { name: Account.name } })); } catch (e) {}
    } finally { applying = false; }
    return true;
  }
  function pullTiny(tok) {
    const base = syncBase();
    if (!base || !tok) return Promise.resolve(null);
    return fetch(base + SYNC_PATH + '?t=' + encodeURIComponent(tok), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) { return j && j.ok ? j : null; })
      .catch(function () { return null; });
  }
  function pushTiny(force) {
    const base = syncBase(), tok = syncToken();
    if (!base || !tok || applying) return;
    if (pullingTok && pullingTok === tok) return;
    const snap = tinySnapshot();
    const key = JSON.stringify(snap);
    if (!force && key === lastSnap) return;
    lastSnap = key;
    try {
      fetch(base + SYNC_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _t: tok, patch: { tiny: snap } }),
        keepalive: JSON.stringify(snap).length < 60000
      }).catch(function () {});
    } catch (e) {}
  }
  function syncNow(delay) {
    if (applying) return;
    clearTimeout(pushT);
    pushT = setTimeout(function () {
      const tok = syncToken();
      if (!tok || !syncBase()) return;
      if (tok !== pulledToken) {
        const seqTok = tok;
        pulledToken = seqTok;
        pullingTok = seqTok;
        pullTiny(seqTok).then(function (doc) {
          if (pullingTok === seqTok) pullingTok = '';
          if (seqTok !== syncToken()) return;
          if (doc && doc.data && doc.data.tiny && doc.data.tiny.account) {
            applyTiny(doc);
            lastSnap = '';
            setTimeout(function () { pushTiny(); }, 300);
          } else {
            if (doc && doc.admin === true) {
              const d = Account.data || (Account.data = {});
              if (!d.admin) { d.admin = true; d.super = true; try { rawSave(); } catch (e) {} }
            }
            pushTiny(true);
          }
        });
      } else {
        pushTiny();
      }
    }, delay == null ? 650 : delay);
  }
  const rawSave = Account.save.bind(Account);
  Account.save = function () {
    const r = rawSave.apply(Account, arguments);
    if (!applying) { try { syncNow(650); } catch (e) {} }
    return r;
  };
  window.__tmcPlayerSync = { pull: function () { return pullTiny(syncToken()); }, push: function () { pushTiny(true); }, snapshot: tinySnapshot, token: syncToken, pulled: function () { return pulledToken; } };
  // 启动时：服务器有档案就用服务器的；没有就把本机这份传上去
  setTimeout(function () {
    try { pulledToken = ''; syncNow(50); } catch (e) {}
  }, 250);
  window.addEventListener('pagehide', function () {
    try {
      const base = syncBase(), tok = syncToken();
      if (!applying && base && tok && navigator.sendBeacon) {
        const payload = JSON.stringify({ _t: tok, patch: { tiny: tinySnapshot() } });
        navigator.sendBeacon(base + SYNC_PATH, new Blob([payload], { type: 'application/json' }));
      }
    } catch (e) {}
  });
  // 定期兜底同步（比如活动奖励写进 Account.data.owned 后没有经过 save）
  setInterval(function () {
    try { const tok = syncToken(); if (tok && tok === pulledToken && !applying) pushTiny(); } catch (e) {}
  }, 8000);
})();

// 进游戏后，把本机的设置同步给引擎（原来这里会去查三连状态）
setTimeout(() => {
  try {
    Account.applySettings();
  } catch (e) {}
}, 1500);
(() => {
  if (typeof Game === 'undefined') return;
  const save = Game.prototype.saveSettings;
  Game.prototype.saveSettings = function () {
    save.call(this);
    Account.settingsChanged();
  };
})();

// ---- drawing helpers for the account screens ----
// a rounded dark card with a gold or grey edge
function drawCard(c, x, y, w, h, gold) {
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fillRect(x, y, w, h);
  c.strokeStyle = gold ? '#E8B830' : '#555555';
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (gold) {
    c.fillStyle = 'rgba(232,184,48,0.10)';
    c.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}
// little pixel icons: check, lock, star
const ICON_PIX = {
  like: ['..##....', '..##....', '.###....', '########', '#.######', '#.######', '#.#####.', '#.####..'],
  coin: ['..####..', '.#....#.', '#..##..#', '#.#..#.#', '#.#..#.#', '#..##..#', '.#....#.', '..####..'],
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '.#....#.', '........'],
  follow: ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...', '........'],
  check: ['.......#', '......##', '.....##.', '#...##..', '##.##...', '.###....', '..#.....', '........'],
  lock: ['..####..', '.#....#.', '.#....#.', '########', '###..###', '###..###', '########', '########']
};
function drawIcon(c, name, x, y, s, col) {
  const p = ICON_PIX[name];
  if (!p) return;
  c.fillStyle = col;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (p[j][i] === '#') c.fillRect(x + i * s, y + j * s, s, s);
}
// 解锁动画在这版里没用了，但别的代码还会调用
function unlockCelebrate(g, got) {
  if (g && g.ui && g.ui.message) g.ui.message('已解锁：' + (got || []).join('、'), '#FFD24A');
}

// ---- 登录：粘贴识别码登录（识别码来自公开 Toy「TinyMC 识别码」，玩家名＝识别码里的 B站 昵称；不能自己改名）----
class LoginScreen extends FormScreen {
  constructor(game, then, cancel) {
    super(game, '识别码登录');
    this.then = then;
    this.cancel = cancel;
    this.code = '';
    this.titleY = 24;
    this.note = '';
    this.noteColor = '#A0A0A0';
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2);
    this.fields = {};
    this.widgets = [{
      x: cx - 132, y: hy + 18, w: 132, h: 22, gold: true,
      label: '用识别码登录', onClick: () => this.useCode()
    }, {
      x: cx + 12, y: hy + 18, w: 120, h: 22,
      label: '去通行证获取', onClick: () => this.openPass()
    }, {
      x: cx - 132, y: u.h - 30, w: 120, h: 18,
      label: '返回', onClick: () => this.back()
    }];
    this.addField('code', cx - 132, hy - 16, 264, '识别码（8 位，在 B站 Toy「TinyMC 通行证」里获取）', 12,
      v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12));
  }
  openPass() {
    const url = window.TMC_PASS_TOY_URL || 'https://www.bilibili.com/toy/tinymc-pass/index.html';
    let w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) { w = null; }
    if (!w) { try { location.href = url; return; } catch (e) {} }
    this.note = '在通行证 Toy 里复制 8 位识别码，回到这里粘贴登录';
    this.noteColor = '#FFD24A';
    this.layout();
  }
  submit() { this.useCode(); }
  async useCode() {
    try {
      await Account.useBiliCode(this.code);
    } catch (e) {
      this.note = (e && e.message) || '识别码不对'; this.noteColor = '#FF6060'; this.layout();
      return;
    }
    if (this.game.ui.hideInput) this.game.ui.hideInput();
    const t = this.then;
    if (t) t(); else this.game.ui.open(new TitleScreen(this.game));
  }
  drawExtra(ui) {
    const u = this.note; this.note = ''; this.drawFields(ui); this.note = u;
    Font.center(ui.ctx, '登录后用识别码里的 B站 昵称当玩家名，并自动同步关注/三连解锁', ui.w / 2, 40, '#FB7299');
    Font.center(ui.ctx, '① 点「去通行证获取」→ B站 Toy「TinyMC 通行证」授权并复制 8 位识别码', ui.w / 2, 58, '#A0A0A0');
    Font.center(ui.ctx, '② 回到这里粘贴识别码 → 点「用识别码登录」', ui.w / 2, 72, '#A0A0A0');
    if (this.note) Font.center(ui.ctx, fitText(this.note, ui.w - 12), ui.w / 2, ui.h - 48, this.noteColor || '#FFD24A');
  }
  back() {
    if (this.game.ui.hideInput) this.game.ui.hideInput();
    if (this.cancel) this.cancel(); else this.game.ui.open(new TitleScreen(this.game));
  }
}

// ---- 账号：显示识别码登录后的资料（不能自己改名，只能换识别码 / 清空）----
class AccountScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '账号');
    this.parent = parent;
    this.confirm = null;
    this.msg = '';
    this.titleY = 20;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game;
    this.fields = {};
    this.widgets = [{
      x: cx - 100,
      y: 84,
      w: 200,
      h: 20,
      gold: true,
      label: '用识别码登录…',
      onClick: () => g.ui.open(new LoginScreen(g, () => g.ui.open(new AccountScreen(g, this.parent)), () => g.ui.open(this)))
    }, {
      x: cx - 100,
      y: 110,
      w: 200,
      h: 20,
      label: '皮肤和装饰',
      onClick: () => g.ui.open(new WardrobeScreen(g, this))
    }, {
      x: cx - 100,
      y: 136,
      w: 200,
      h: 20,
      gold: true,
      label: 'AI 大肥鱼（AI 伙伴 / 充电领取）',
      tip: ['B站 Toy 充电领取大肥鱼宠物，自动解锁 AI 对话', '拥有后按 V 和它聊天'],
      onClick: () => g.ui.open(new CompanionScreen(g, this))
    }, {
      x: cx - 100,
      y: 162,
      w: 200,
      h: 20,
      label: '云端存档…',
      onClick: () => g.ui.open(new CloudScreen(g, this))
    }, {
      x: cx - 100,
      y: 188,
      w: 200,
      h: 20,
      label: this.confirm === 'del' ? '真的要清空？点一下确定' : '清空本机的账户数据',
      onClick: () => this.wipe()
    }, {
      x: cx - 100,
      y: u.h - 30,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.back()
    }];
  }
  async wipe() {
    if (this.confirm !== 'del') {
      this.confirm = 'del';
      this.layout();
      return;
    }
    this.confirm = null;
    await Account.remove();
    this.msg = '已清空本机的账户数据（存档不受影响）';
    this.layout();
  }
  drawExtra(ui) {
    const b = Account.data && Account.data.bili;
    if (b) {
      Font.center(ui.ctx, 'B站昵称：' + b.nickname, ui.w / 2, 44, '#FB7299');
      Font.center(ui.ctx, '玩家名：' + Account.name + '（由识别码决定，不能自己改）', ui.w / 2, 62, '#A0A0A0');
    } else {
      Font.center(ui.ctx, '还没有用识别码登录，现在用的是默认名字 ' + Account.name, ui.w / 2, 44, '#A0A0A0');
      Font.center(ui.ctx, '点「用识别码登录…」，粘贴从「TinyMC 识别码」Toy 复制的识别码', ui.w / 2, 62, '#A0A0A0');
    }
    if (this.msg) Font.center(ui.ctx, String(this.msg).slice(0, 48), ui.w / 2, 192, '#E8B830');
  }
  back() {
    if (this.game.ui.hideInput) this.game.ui.hideInput();
    this.game.ui.open(this.parent || new TitleScreen(this.game));
  }
}

// ---- 解锁界面：关注 UP 主 + 给视频三连（点赞 / 投币 / 收藏） ----
class UnlockScreen extends MenuScreen {
  constructor(game, parent, reason, then) {
    super(game, '解锁');
    this.parent = parent;
    this.reason = reason || '';
    this.then = then || null;
    this.pauses = false;
    this.titleY = 12;
    this.note = '';
    this.noteColor = '#A0A0A0';
    this.inToy = null;
    this.retries = 3;
    this.went = null;
    Account.loadGate().then(() => { if (this.game.ui.screen === this) this.layout(); });
    setTimeout(() => { if (this.game.ui.screen === this && Account.loggedIn) this.check(true); }, 120);
    this.onBack = () => {
      if (document.visibilityState === 'visible' && this.went && this.game.ui.screen === this) {
        this.went = null;
        this.retries = 3;
        setTimeout(() => this.check(), 600);
      }
    };
    document.addEventListener('visibilitychange', this.onBack);
    window.addEventListener('focus', this.onBack);
  }
  close() {
    document.removeEventListener('visibilitychange', this.onBack);
    window.removeEventListener('focus', this.onBack);
  }
  back() {
    if (this.then) this.then(); else this.game.ui.open(this.parent || new TitleScreen(this.game));
  }
  onEsc() { this.back(); }
  say(t, bad) { this.note = t; this.noteColor = bad ? '#FF6060' : '#A0A0A0'; this.layout(); }
  cards() {
    const u = this.game.ui,
      cx = u.w / 2,
      w = Math.min(170, Math.floor((u.w - 24) / 2)),
      h = 132,
      y = 46;
    const t = Account.tripleParts();
    return [{
      x: cx - w - 4, y, w, h, kind: 'triple',
      on: true,
      done: Account.tripleOk(),
      title: '给视频三连',
      sub: '点赞 + 投币 + 收藏（BV1wtU7zZEGF）',
      status: Account.tripleOk() ? '已完成' : ('点赞' + (t.like ? '✓' : '✗') + ' 投币' + (t.coin ? '✓' : '✗') + ' 收藏' + (t.fav ? '✓' : '✗')),
      gives: ['静态披风（4 款）', '高级预设皮肤', ''].filter(Boolean)
    }, {
      x: cx + 4, y, w, h, kind: 'follow',
      on: true,
      done: !!Account.unlocks.follow,
      title: '关注 UP 主',
      sub: '猫猫虫出动喵',
      status: Account.unlocks.follow ? '已完成' : '未关注',
      gives: ['动态披风（3 款）']
    }];
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game;
    this.widgets = [];
    for (const k of this.cards()) {
      if (k.done || !k.on) continue;
      this.widgets.push({
        x: k.x + 10, y: k.y + k.h - 28, w: k.w - 20, h: 20, gold: true,
        label: '去通行证完成',
        tip: ['打开 B站 Toy「TinyMC 通行证」，在里面点「打开视频去三连」或「关注 UP 主」'],
        onClick: () => this.go(k.kind)
      });
    }
    const canStart = Account.has('online') && (this.then || g.state !== 'play');
    this.widgets.push({
      x: cx - 100, y: 196, w: 98, h: 20,
      gold: canStart,
      label: canStart ? '开始联机' : (Account.checking ? '正在检查…' : (Account.loggedIn ? '刷新解锁状态' : '去识别码登录')),
      enabled: !Account.checking,
      onClick: () => canStart ? this.start() : (Account.loggedIn ? this.check(false) : this.toLogin())
    }, {
      x: cx + 2, y: 196, w: 98, h: 20,
      label: '返回',
      onClick: () => this.back()
    });
  }
  start() {
    const g = this.game, t = this.then;
    if (t) { this.then = null; return t(); }
    g.ui.open(new MultiplayerScreen(g, this.parent instanceof TitleScreen ? this.parent : new TitleScreen(g)));
  }
  toLogin() {
    try { this.game.ui.hideInput(); } catch (e) {}
    this.game.ui.open(new LoginScreen(this.game, () => { this.game.ui.open(this); this.check(true); }, () => this.game.ui.open(this)));
  }
  async go(kind) {
    this.went = kind;
    const url = window.TMC_PASS_TOY_URL || 'https://www.bilibili.com/toy/tinymc-pass/index.html';
    let w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) { w = null; }
    if (!w) { try { location.href = url; return; } catch (e) {} }
    this.say('在「TinyMC 通行证」Toy 里完成授权 / 三连 / 关注后复制识别码，回来用识别码登录即可自动同步');
    setTimeout(() => { if (this.game.ui.screen === this) this.check(true); }, 5000);
  }
  async check(quiet) {
    if (this.game.ui.screen === this) this.layout();
    try {
      const r = await Account.checkUnlocks(quiet);
      if (!r) return;
      if (!Account.loggedIn) { if (!quiet) this.say('先在「TinyMC 通行证」Toy 获取识别码，再用识别码登录', true); }
      else if (!r.ok) this.say(r.error || '连不上服务器，稍后再试', true);
      else if (!quiet) {
        const t = Account.tripleParts(), miss = [];
        if (!Account.unlocks.follow) miss.push('关注');
        if (!Account.tripleOk()) {
          if (t && !t.all) {
            if (!t.like) miss.push('点赞');
            if (!t.coin) miss.push('投币');
            if (!t.fav) miss.push('收藏');
          } else miss.push('三连');
        }
        this.say(miss.length ? '还差：' + miss.join('、') + '（在通行证 Toy 里完成后点「重新检测并刷新」）' : (Account.has('online') ? '已全部解锁，可以开始联机了' : '已解锁披风和皮肤；联机需要关注 + 三连'), !!miss.length);
      }
    } catch (e) {
      this.say((e && e.message) || '检查失败', true);
    }
    if (this.game.ui.screen === this) this.layout();
  }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    if (this.reason) Font.center(c, fitText(this.reason, ui.w - 8), cx, 26, '#FFD24A');
    else Font.center(c, fitText('在「TinyMC 通行证」Toy 里完成关注 + 三连，再用识别码登录解锁', ui.w - 8), cx, 26, '#E0E0E0');
    for (const k of this.cards()) {
      drawCard(c, k.x, k.y, k.w, k.h, !k.done && k.on);
      if (k.kind === 'triple') {
        drawIcon(c, 'like', k.x + 8, k.y + 8, 1, '#FB7299');
        drawIcon(c, 'coin', k.x + 18, k.y + 8, 1, '#FFD24A');
        drawIcon(c, 'star', k.x + 28, k.y + 8, 1, '#FFD24A');
      } else drawIcon(c, 'follow', k.x + 8, k.y + 8, 1, '#FB7299');
      Font.draw(c, k.title, k.x + (k.kind === 'triple' ? 40 : 20), k.y + 8, '#FFFFFF');
      Font.draw(c, fitText(k.sub, k.w - 16), k.x + 8, k.y + 22, '#A0A0A0');
      Font.draw(c, fitText(k.status, k.w - 16), k.x + 8, k.y + 34, k.done ? '#55FF55' : '#FFD24A');
      Font.draw(c, '解锁：', k.x + 8, k.y + 46, '#FFD24A');
      k.gives.forEach((t, i) => Font.draw(c, fitText(t, k.w - 16), k.x + 8, k.y + 58 + i * 11, '#E0E0E0'));
      if (typeof Capes !== 'undefined' && Capes.drawFlat) {
        const list = Capes.list.filter(p => k.kind === 'triple' ? !p.anim && !p.admin && !p.ev : p.anim && !p.admin && !p.ev).slice(0, 4);
        list.forEach((p, i) => Capes.drawFlat(c, p.id, k.x + 8 + i * 26, k.y + 80, 2, !k.done));
      }
      if (k.done) {
        drawIcon(c, 'check', k.x + k.w - 30, k.y + k.h - 26, 2, '#55FF55');
        Font.draw(c, '已完成', k.x + 10, k.y + k.h - 22, '#55FF55');
      }
    }
    const y = 46 + 132 + 5;
    if (Account.has('online')) Font.center(c, fitText('✓ 联机、模组、披风和皮肤已解锁', ui.w - 8), cx, y, '#55FF55');
    else Font.center(c, fitText('联机和模组：需要 关注 + 三连（点赞 + 投币 + 收藏）', ui.w - 8), cx, y, '#A0A0A0');
    if (this.note) Font.center(c, fitText(this.note, ui.w - 8), cx, ui.h - 22, this.noteColor);
    else if (!Account.loggedIn) Font.center(c, fitText('现在还没用识别码登录：去「TinyMC 通行证」Toy 获取识别码后登录', ui.w - 8), cx, ui.h - 22, '#FFAA00');
  }
}

// 老入口：现在直接从解锁界面检查，全都通过就放行
class FollowGateScreen extends MenuScreen {
  constructor(game, parent, then, msg) {
    super(game, '');
    this.parent = parent;
    this.then = then;
    this.msg = msg;
  }
  layout() {
    this.widgets = [];
    setTimeout(async () => {
      try { await Account.checkUnlocks(true); } catch (e) {}
      if (Account.unlocks.follow) { if (this.then) this.then(); else this.game.ui.open(this.parent || new TitleScreen(this.game)); }
      else this.game.ui.open(new UnlockScreen(this.game, this.parent, this.msg, this.then));
    }, 0);
  }
  drawExtra() {}
  back() { this.game.ui.open(this.parent || new TitleScreen(this.game)); }
  onEsc() { this.back(); }
}

// 单人模式不设门槛（保持原来的一直开放）
async function singleGate(g, then) { return then(); }
// 联机 / 模组：需要 关注 UP 主 + 三连（Toy SDK 实时读取）
async function onlineGate(g, then, parent) {
  if (!Account.loggedIn) return then();
  try { await Account.checkUnlocks(true); } catch (e) {}
  if (Account.has('online')) return then();
  g.ui.open(new UnlockScreen(g, parent, '联机需要关注 UP 主并给视频三连（在「TinyMC 通行证」Toy 里完成后用识别码登录）', then));
}
class UnlockSparks { static draw() {} }

// 启动 / 回到游戏页时自动向服务器查一次关注和三连
(function () {
  if (typeof window === 'undefined') return;
  const run = (quiet) => { try { if (typeof Account !== 'undefined' && Account.loggedIn) Account.checkUnlocks(quiet).catch(() => {}); } catch (e) {} };
  setTimeout(() => run(true), 1200);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(true); });
  window.addEventListener('focus', () => {
    if (typeof Account !== 'undefined' && Date.now() - (Account.lastCheck || 0) > 8000) run(true);
  });
})();
