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

const ACCOUNT_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const DEFAULT_NAME = 'Steve';

const Account = {
  // 账户数据（本地）：{ name, skin: {skin, slim, cape, hat, pet, pre}, settings: {...}, createdAt }
  data: null,
  // 云端身份：'off:<玩家名>'（云存档服务器按这个认人；改名等于换身份，界面上有说明）
  token: '',
  offline: true,
  gate: null,
  checking: false,
  lastCheck: 0,
  unlocks: {
    triple: true,
    follow: true,
    online: true,
    jing: true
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
    this.syncToken();
    this.save();
  },
  save() {
    try {
      localStorage.setItem('mcjs-offline-account', JSON.stringify(this.data));
    } catch (e) {}
  },
  syncToken() {
    this.token = this.data && this.data.name ? 'off:' + this.data.name : '';
  },
  get loggedIn() {
    return !!(this.data && this.data.name);
  },
  get name() {
    return this.data && this.data.name ? this.data.name : DEFAULT_NAME;
  },
  device() {
    const u = navigator.userAgent;
    return (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : '其他') + ' · ' + (/Edg\//.test(u) ? 'Edge' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : /Firefox/.test(u) ? 'Firefox' : '浏览器');
  },

  // ---- 玩家名 ----
  // 改名字：先检查格式，再写回本地（云存档按名字认人，所以界面上会提醒改名 = 换云端身份）
  setName(name) {
    const n = String(name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
    if (!ACCOUNT_NAME_RE.test(n)) throw new Error('玩家名要 3–16 位，只能用英文字母、数字和下划线');
    this.data.name = n;
    this.syncToken();
    this.save();
    if (typeof game !== 'undefined' && game && game.player) game.player.name = n;
    if (typeof game !== 'undefined' && game && game.net && game.net.sendLook) {
      try {
        game.net.sendLook();
      } catch (e) {}
    }
    return n;
  },

  // ---- 皮肤 ----
  get skin() {
    return this.data && this.data.skin ? this.data.skin : {};
  },

  // ---- 解锁：全部放开（没有三连 / 关注这回事了）----
  has() {
    return true;
  },
  allUnlocked() {
    return true;
  },
  tripleOk() {
    return true;
  },
  tripleParts() {
    return {
      all: true,
      like: true,
      coin: true,
      fav: true
    };
  },
  async loadGate() {
    this.gate = {};
    return {};
  },
  async checkUnlocks() {
    return {
      triple: true,
      follow: true,
      online: true,
      jing: true,
      own: true,
      inToy: false
    };
  },
  pickVideo() {
    return '';
  },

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
        if (k === 'name') {
          this.setName(fields[k]);
          continue;
        }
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
  // 只为了让旧代码能编译/调用：离线账户没有登录、退出这些流程
  async loginBili() {
    return this.data;
  },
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

// ---- 玩家名：任何一处要“登录”的地方，都变成填离线玩家名 ----
class LoginScreen extends FormScreen {
  constructor(game, then) {
    super(game, '离线账户');
    this.then = then;
    this.titleY = 24;
    this.name = Account.name;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.fields = {};
    this.widgets = [];
    this.addField('name', cx - 100, Math.floor(u.h / 2) - 20, 200, '玩家名（3–16 位，字母 / 数字 / 下划线）', 16, v => v.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16));
    this.widgets.push({
      x: cx - 100,
      y: Math.floor(u.h / 2) + 16,
      w: 200,
      h: 20,
      gold: true,
      label: '开始游戏',
      onClick: () => this.ok()
    }, {
      x: cx - 100,
      y: u.h - 30,
      w: 200,
      h: 20,
      label: '返回',
      onClick: () => this.back()
    });
  }
  ok() {
    try {
      Account.setName(this.name);
    } catch (e) {
      this.say(e.message, true);
      return;
    }
    const t = this.then;
    this.game.ui.hideInput();
    if (t) t();else this.game.ui.open(new TitleScreen(this.game));
  }
  drawExtra(ui) {
    this.drawFields(ui);
    Font.center(ui.ctx, '这一版不需要登录：填个名字就能玩，存档保存在这台设备上', ui.w / 2, Math.floor(ui.h / 2) - 44, '#A0A0A0');
  }
  back() {
    this.game.ui.hideInput();
    this.game.ui.open(new TitleScreen(this.game));
  }
}

class AccountScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '账号（离线）');
    this.parent = parent;
    this.name = Account.name;
    this.confirm = null;
    this.titleY = 20;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game;
    this.fields = {};
    this.widgets = [];
    this.addField('name', cx - 100, 64, 200, '玩家名（3–16 位，字母 / 数字 / 下划线）', 16, v => v.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16));
    this.widgets.push({
      x: cx - 100,
      y: 96,
      w: 96,
      h: 20,
      gold: this.name !== Account.name,
      enabled: this.name !== Account.name,
      label: '保存名字',
      onClick: () => this.saveName()
    }, {
      x: cx + 4,
      y: 96,
      w: 96,
      h: 20,
      label: '皮肤和装饰',
      onClick: () => g.ui.open(new WardrobeScreen(g, this))
    }, {
      x: cx - 100,
      y: 124,
      w: 200,
      h: 20,
      label: '云端存档…',
      onClick: () => g.ui.open(new CloudScreen(g, this))
    }, {
      x: cx - 100,
      y: 152,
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
    });
  }
  saveName() {
    const old = Account.name;
    try {
      Account.setName(this.name);
    } catch (e) {
      this.say(e.message, true);
      return;
    }
    this.say(old !== Account.name ? '已改名为 ' + Account.name + '（云存档按名字区分，改名后是另一份云端存档）' : '名字没变');
    this.layout();
  }
  async wipe() {
    if (this.confirm !== 'del') {
      this.confirm = 'del';
      this.layout();
      return;
    }
    this.confirm = null;
    await Account.remove();
    this.name = Account.name;
    this.say('已清空：账户名回到默认，皮肤选择也清掉了（存档不受影响）');
    this.layout();
  }
  drawExtra(ui) {
    this.drawFields(ui);
    Font.center(ui.ctx, '离线账户：不需要登录，没有三连 / 关注这些门槛', ui.w / 2, 44, '#A0A0A0');
  }
  back() {
    this.game.ui.hideInput();
    this.game.ui.open(this.parent || new TitleScreen(this.game));
  }
}

// “解锁”界面已经没用了：所有装饰都是直接可用的。留着这个类是为了其他界面还能打开它
class UnlockScreen extends MenuScreen {
  constructor(game, parent, reason, then) {
    super(game, '全部解锁');
    this.parent = parent;
    this.reason = reason || '';
    this.then = then || null;
    this.pauses = false;
    this.titleY = 30;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.widgets = [{
      x: cx - 100,
      y: Math.floor(u.h / 2) + 10,
      w: 200,
      h: 20,
      label: '好了',
      onClick: () => this.back()
    }];
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2,
      y = Math.floor(ui.h / 2) - 40;
    Font.center(c, '这一版没有解锁条件', cx, y, '#FFFFFF');
    Font.center(c, '披风、帽子、宠物、前缀和联机都是直接可用的，不再需要三连或关注', cx, y + 18, '#A0A0A0');
    if (this.reason) Font.center(c, this.reason, cx, y + 36, '#FFFF55');
  }
  back() {
    if (this.then) this.then();else this.game.ui.open(this.parent || new TitleScreen(this.game));
  }
  onEsc() {
    this.back();
  }
}

// 原来是“关注 UP 主才能进”，现在直接放行
class FollowGateScreen extends MenuScreen {
  constructor(game, parent, then, msg) {
    super(game, '');
    this.parent = parent;
    this.then = then;
    this.msg = msg;
  }
  layout() {
    this.widgets = [];
    setTimeout(() => {
      if (this.then) this.then();else this.game.ui.open(this.parent || new TitleScreen(this.game));
    }, 0);
  }
  drawExtra() {}
  back() {
    this.game.ui.open(this.parent || new TitleScreen(this.game));
  }
  onEsc() {
    this.back();
  }
}
// ---- 进游戏的入口（这一版没有任何门禁：没有登录、没有关注/三连校验、没有解锁）----
// screens.js / p2p.js 里的「单人游戏」「多人游戏」按钮都走这两个函数
async function singleGate(g, then) { return then(); }
async function onlineGate(g, then) { return then(); }
// ui.js 每帧用 typeof 判断后调用；这一版没有「刚解锁」的粒子，留个空实现
class UnlockSparks { static draw() {} }
