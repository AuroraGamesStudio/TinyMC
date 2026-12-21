(function () {
  if (window.__TinyMC_IMPORT__) return;
  window.__TinyMC_IMPORT__ = true;

  function guessId(name) {
    var s = String(name || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    s = s.replace(/^[^a-z]+/, '');
    return s || 'mymod';
  }

  function parsePack(zip, fallbackId) {
    var dec = new TextDecoder('utf-8');
    var out = { id: fallbackId, name: fallbackId, dataJs: '', codeJs: '', textures: {} };
    for (var path in zip) {
      var u8 = zip[path];
      if (/(^|\/)mod\.json$/i.test(path)) {
        try {
          var j = JSON.parse(dec.decode(u8));
          if (j.id) out.id = guessId(j.id);
          if (j.name) out.name = j.name;
        } catch (e) {}
      } else if (/(^|\/)data\.js$/i.test(path)) {
        out.dataJs = dec.decode(u8);
      } else if (/(^|\/)code\.js$/i.test(path)) {
        out.codeJs = dec.decode(u8);
      } else if (/\.png$/i.test(path)) {
        var bin = '', i;
        for (i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
        out.textures[path.split('/').pop()] = 'data:image/png;base64,' + btoa(bin);
      }
    }
    return out;
  }

  // 存储键：tinymc-usermods（全小写）。改名前（.TinyMC，以及更早的 .yymc）导入的模组包还在旧的键里，
  // 存的时候并到新键下，旧的照常能用
  var MOD_KEY = 'tinymc-usermods';
  // 不读旧键 TinyMC-usermods：www.bilibilitoy.com 同源上那是「猫猫激战」的内置模组
  var OLD_KEYS = [MOD_KEY];
  function legacyMods() {
    var all = [];
    for (var i = 0; i < OLD_KEYS.length; i++) {
      try { all = all.concat(JSON.parse(localStorage.getItem(OLD_KEYS[i]) || '[]') || []); } catch (e) {}
    }
    return all;
  }

  function save(mod) {
    var list = legacyMods();
    list = list.filter(function (m) { return m.id !== mod.id; });
    list.push(mod);
    try {
      localStorage.setItem(MOD_KEY, JSON.stringify(list));
    } catch (e) {
      alert('保存失败：模组太大（贴图超过约 4MB）。减少贴图后再试。');
      return;
    }
    alert('已导入「' + mod.name + '」。已加入「我的模组」，点「重新加载生效」后启用（可一次导入多个再重载）。');
  }

  window.__TinyMC_IMPORT = function () {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.tinymc,.zip,.js,.jar';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      if (/\.jar$/i.test(f.name)) {
        if (window.TinyMCModConvert && window.TinyMCModConvert.openWithFile) window.TinyMCModConvert.openWithFile(window.game || (typeof game !== 'undefined' ? game : null), f);
        else alert('AI 模组转换器还没加载完成，请稍后再试');
        return;
      }
      var rd = new FileReader();
      if (/\.js$/i.test(f.name)) {
        rd.onload = function () {
          var nm = f.name.replace(/\.js$/i, '');
          save({ id: guessId(nm), name: nm, dataJs: '', codeJs: String(rd.result), textures: {} });
        };
        rd.readAsText(f);
      } else {
        rd.onload = function () {
          try {
            var zip = fflate.unzipSync(new Uint8Array(rd.result));
            var mod = parsePack(zip, guessId(f.name.replace(/\.[^.]+$/, '')));
            if (!mod.dataJs && !mod.codeJs) throw new Error('包里没有 data.js 或 code.js');
            save(mod);
          } catch (e) {
            alert('导入失败：' + (e && e.message || e));
          }
        };
        rd.readAsArrayBuffer(f);
      }
    };
    inp.click();
  };

  function hook() {
    if (typeof ModsScreen === 'undefined' || !ModsScreen.prototype || !ModsScreen.prototype.layout) {
      return setTimeout(hook, 300);
    }
    var lay = ModsScreen.prototype.layout;
    ModsScreen.prototype.layout = function () {
      var r = lay.call(this);
      var self = this;
      try {
        var u = self.game.ui, cx = u.w / 2;
        // 列表的拖拽命中区会吞掉落在区域内的按钮点击：把列表高度收窄，给底部三个按钮留出区域外的条带
        if (self.area && self.area.h != null) self.area.h = Math.max(60, self.area.h - 64);
        var has = false;
        for (var i = 0; i < self.widgets.length; i++) if (self.widgets[i].__TinyMC) has = true;
        if (!has) {
          self.widgets.push({
            x: cx - 110, y: u.h - 90, w: 220, h: 20, gold: true, __TinyMC: true,
            label: 'AI 转换原版模组（.jar）',
            tip: ['上传 Fabric / Forge / NeoForge 模组 jar，AI 自动转换成 .tinymc 模组', '消耗 10 积分，每日签到 +20 积分'],
            onClick: function () {
              if (window.TinyMCModConvert && window.TinyMCModConvert.open) window.TinyMCModConvert.open(self.game);
              else alert('AI 模组转换器还没加载完成，请稍后再试');
            }
          });
          self.widgets.push({
            x: cx - 110, y: u.h - 68, w: 220, h: 20, glowBlue: true, __TinyMC: true,
            label: '模组商店',
            tip: ['玩家们上传的模组：浏览、安装、上传自己的模组'],
            onClick: function () { self.game.ui.open(new (window.ModStoreScreen || ModStoreScreen)(self.game, self)); }
          });
          self.widgets.push({
            x: cx - 110, y: u.h - 48, w: 220, h: 20, glowBlue: true, __TinyMC: true,
            label: '导入模组包（.tinymc / .js / .jar）',
            onClick: function () { window.__TinyMC_IMPORT(); }
          });
        }
      } catch (e) {}
      return r;
    };
  }
  if (typeof ModsScreen !== 'undefined' && ModsScreen.prototype && ModsScreen.prototype.layout) hook();
  else if (typeof window !== 'undefined') window.addEventListener('load', function () { hook(); });
})();

// ===========================================================================
// 模组商店 + 我的模组（启用 / 禁用 / 卸载）
//   - 模组数据存 localStorage 的 tinymc-usermods（数组），禁用的 id 存 tinymc-usermods-off
//   - 商店在自建服务器：GET /api/mods 列表，GET /api/mods/<id>/download 下载，POST /api/mods 上传
// ===========================================================================
(function () {
  if (window.__TinyMC_STORE__) return;
  window.__TinyMC_STORE__ = true;

  var MOD_KEY = 'tinymc-usermods', OFF_KEY = 'tinymc-usermods-off';

  function readList() {
    try { var a = JSON.parse(localStorage.getItem(MOD_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeList(list) {
    try { localStorage.setItem(MOD_KEY, JSON.stringify(list)); return true; }
    catch (e) { alert('保存失败：本地存储空间不足（模组贴图太大了）'); return false; }
  }
  function readOff() {
    try { var a = JSON.parse(localStorage.getItem(OFF_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeOff(list) { try { localStorage.setItem(OFF_KEY, JSON.stringify(list)); } catch (e) {} }
  function isOff(id) { return readOff().indexOf(id) >= 0; }
  function hasMod(id) { return readList().some(function (m) { return m && m.id === id; }); }

  function storeBase() {
    try { if (typeof RoomService !== 'undefined' && RoomService.base && RoomService.base()) return RoomService.base(); } catch (e) {}
    return String((window.NET_CONFIG && NET_CONFIG.rooms) || '').replace(/\/+$/, '');
  }
  function storeApi(path, body) {
    var base = storeBase();
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    var opts = { method: body ? 'POST' : 'GET' };
    if (body) {
      var b = {};
      for (var k in body) b[k] = body[k];
      try { if (typeof Account !== 'undefined' && Account.token) b._t = Account.token; } catch (e) {}
      opts.body = JSON.stringify(b);
    }
    return fetch(base + path, opts).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        if (!j) j = { error: 'HTTP ' + r.status };
        if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
        return j;
      });
    }, function () { throw new Error('连不上服务器，检查一下网络'); });
  }

  function guessId(name) {
    var s = String(name || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    s = s.replace(/^[^a-z]+/, '');
    return s || 'mymod';
  }
  function parseModPack(zip, fallbackId) {
    var dec = new TextDecoder('utf-8');
    var out = { id: fallbackId, name: fallbackId, dataJs: '', codeJs: '', textures: {} };
    for (var path in zip) {
      var u8 = zip[path];
      if (/(^|\/)mod\.json$/i.test(path)) {
        try {
          var j = JSON.parse(dec.decode(u8));
          if (j.id) out.id = guessId(j.id);
          if (j.name) out.name = j.name;
          if (j.desc) out.desc = j.desc;
          if (j.version) out.version = j.version;
          if (j.author) out.author = j.author;
        } catch (e) {}
      } else if (/(^|\/)data\.js$/i.test(path)) {
        out.dataJs = dec.decode(u8);
      } else if (/(^|\/)code\.js$/i.test(path)) {
        out.codeJs = dec.decode(u8);
      } else if (/\.png$/i.test(path)) {
        var bin = '', i;
        for (i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
        out.textures[path.split('/').pop()] = 'data:image/png;base64,' + btoa(bin);
      }
    }
    return out;
  }

  // ---- 模组商店 ----
  class ModStoreScreen extends ModListScreen {
    constructor(game, parent) {
      super(game, '模组商店');
      this.parent = parent;
      this.list = null;
      this.allList = null;
      this.query = '';
      this.filter = 'all';
      this.searching = false;
      this.note = '正在读取商店…';
      this.noteColor = '#A0A0A0';
      this.busy = null;
      this.load();
    }
    load() {
      var self = this;
      return storeApi('/api/mods').then(function (r) {
        self.allList = r.mods || [];
        self.applyFilter(false);
        self.note = '';
        self.t0 = performance.now();
        if (self.game.ui.screen === self) self.layout();
      }, function (e) {
        self.allList = [];
        self.list = [];
        self.note = '商店连不上：' + (e && e.message || e);
        self.noteColor = '#FF5555';
        if (self.game.ui.screen === self) self.layout();
      });
    }
    applyFilter(relayout) {
      var src = this.allList || [], q = String(this.query || '').trim().toLowerCase(), f = this.filter, me = '';
      try { me = String((typeof Account !== 'undefined' && Account.name) || '').toLowerCase(); } catch (e) {}
      this.list = src.filter(function (m) {
        if (f === 'installed' && !hasMod(m.id)) return false;
        if (f === 'notinstalled' && hasMod(m.id)) return false;
        if (f === 'mine' && !(me && String(m.by || '').toLowerCase() === me)) return false;
        if (q) {
          var hay = [m.name, m.desc, m.author, m.id, m.version].join(' ').toLowerCase();
          if (hay.indexOf(q) < 0) return false;
        }
        return true;
      });
      if (relayout !== false) { this.sc.y = 0; this.sc.v = 0; this.layout(); }
    }
    openSearch() {
      var u = this.game.ui, r = this.searchRect, self = this;
      if (!r) return;
      this.searching = true;
      u.showInput(r.x + 2, r.y + 2, r.w - 4, r.h - 4, this.query, function (v) {
        self.query = v; self.searching = false; u.hideInput(); self.applyFilter();
      }, {
        onInput: function (v) { self.query = v; self.applyFilter(false); },
        onEsc: function () { u.hideInput(); self.searching = false; self.layout(); },
        max: 24
      });
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 340);
      this.area = { x: Math.floor(cx - W / 2), y: 54, w: W, h: u.h - 54 - 52 };
      this.textW = W - 45 - 62;
      this.rows = (this.list || []).map(function (m) { return { m: m, h: 44 }; });
      this.place();
      var self = this, bw = Math.min(96, Math.floor((W - 12) / 4)), x0 = Math.floor(cx - (bw * 4 + 12) / 2);
      var chipW = 34, chipGap = 2, sw = Math.max(72, W - 4 * chipW - 3 * chipGap - 4), sx = Math.floor(cx - W / 2), sy = 31, sh = 17;
      this.searchRect = { x: sx, y: sy, w: sw, h: sh };
      this.widgets = [{
        x: sx, y: sy, w: sw, h: sh,
        label: function () { return self.searching ? '输入搜索词…' : (self.query ? ('搜索：' + self.query) : '搜索模组名称 / 简介 / 作者…'); },
        tip: ['按模组名称、简介、作者、ID 搜索'],
        onClick: function () { self.openSearch(); }
      }];
      var filters = [['all', '全部'], ['notinstalled', '未装'], ['installed', '已装'], ['mine', '我的']];
      filters.forEach(function (f, i) {
        self.widgets.push({
          x: sx + sw + 4 + i * (chipW + chipGap), y: sy, w: chipW, h: sh, label: f[1],
          gold: self.filter === f[0],
          tip: [f[0] === 'all' ? '显示商店里的全部模组' : f[0] === 'installed' ? '只看已经安装的模组' : f[0] === 'notinstalled' ? '只看还没安装的模组' : '只看我上传到商店的模组'],
          onClick: function () { self.filter = f[0]; self.searching = false; self.game.ui.hideInput(); self.applyFilter(); }
        });
      });
      this.widgets.push({
        x: x0, y: u.h - 30, w: bw, h: 20, label: '上传模组…',
        onClick: function () { self.game.ui.open(new ModUploadScreen(self.game, self)); }
      }, {
        x: x0 + bw + 4, y: u.h - 30, w: bw, h: 20, label: '我的模组',
        onClick: function () { self.game.ui.open(new MyModsScreen(self.game, self)); }
      }, {
        x: x0 + 2 * (bw + 4), y: u.h - 30, w: bw, h: 20, label: '重新加载生效', gold: true,
        onClick: function () { self.reload(); }
      }, {
        x: x0 + 3 * (bw + 4), y: u.h - 30, w: bw, h: 20, label: '返回',
        onClick: function () { self.back(); }
      });
    }
    reload() {
      try { sessionStorage.setItem('tmc-resume-mod', 'store'); } catch (e2) {}
      try { localStorage.setItem('tmc-resume-mod-ls', JSON.stringify({ v: 'store', t: Date.now() })); } catch (e2) {}
      (typeof tmcReloadPage === 'function' ? tmcReloadPage() : location.reload());
    }
    back() { this.searching = false; this.game.ui.hideInput && this.game.ui.hideInput(); this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    action(r, y) {
      var m = r.m, a = this.area, got = hasMod(m.id), busy = this.busy === m.id;
      return {
        x: a.x + a.w - 56, y: y + Math.floor((r.h - 18) / 2), w: 50, h: 18,
        enabled: !this.busy, glowBlue: !got && !busy,
        label: busy ? '…' : got ? '卸载' : '安装',
        act: got ? () => this.uninstall(m) : () => this.install(m)
      };
    }
    uninstall(m) {
      writeList(readList().filter(function (x) { return x && x.id !== m.id; }));
      writeOff(readOff().filter(function (id) { return id !== m.id; }));
      this.note = '已卸载「' + (m.name || m.id) + '」——点「重新加载生效」后生效';
      this.noteColor = '#FFD24A';
      this.applyFilter();
    }
    install(m) {
      if (this.busy) return;
      var self = this;
      this.busy = m.id;
      this.note = '正在下载安装「' + (m.name || m.id) + '」…';
      this.noteColor = '#A0A0A0';
      this.layout();
      storeApi('/api/mods/' + encodeURIComponent(m.id) + '/download').then(function (r) {
        if (!r.mod || !r.mod.id) throw new Error('商店返回的数据不对');
        var mod = r.mod;
        var list = readList().filter(function (x) { return x && x.id !== mod.id; });
        list.push(mod);
        if (!writeList(list)) throw new Error('本地存储空间不足');
        writeOff(readOff().filter(function (id) { return id !== mod.id; }));
        self.busy = null;
        self.note = '已安装「' + (mod.name || mod.id) + '」——点底部「重新加载生效」后启用（可继续安装其它模组）';
        self.noteColor = '#80FF80';
        self.applyFilter();
      }).catch(function (e) {
        self.busy = null;
        self.note = '安装失败：' + (e && e.message || e);
        self.noteColor = '#FF5555';
        self.layout();
      });
    }
    clickRow(r, mx, ry) {
      var b = this.action(r, 0);
      if (b && b.enabled && mx >= b.x && mx < b.x + b.w && ry >= b.y - 1 && ry < b.y + b.h + 1) {
        Sound.init(); Sound.click();
        b.act();
      }
    }
    drawRow(ui, r, y) {
      var c = ui.ctx, a = this.area, m = r.m, hov = this.hover(ui, r, y), x = a.x, W = a.w;
      c.fillStyle = hov ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.42)';
      c.fillRect(x, y, W, r.h);
      c.fillStyle = hov ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.13)';
      modFrame(c, x, y, W, r.h);
      drawModIcon(ui, { id: m.id, name: m.name }, x + 6, y + Math.floor((r.h - 34) / 2), 32);
      var tx = x + 45, tw = this.textW;
      drawModName(c, { name: m.name || m.id, en: m.author ? 'by ' + m.author : '' }, tx, y + 6, tw);
      Font.draw(c, fitText(m.desc || '（没有简介）', tw), tx, y + 18, '#C8C8C8');
      var meta = (m.version ? 'v' + m.version + ' · ' : '') + (m.downloads || 0) + ' 次下载' + (m.size ? ' · ' + modMB(m.size) : '');
      Font.draw(c, fitText(meta, tw), tx, y + 30, '#7F7F7F');
      ui.button(this.action(r, y));
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2, total = (this.allList || []).length, shown = (this.list || []).length;
      var head = total !== shown ? ('模组商店 · 显示 ' + shown + ' / 共 ' + total + ' 个 · 安装后点「重新加载生效」') : ('模组商店 · 共 ' + total + ' 个 · 安装 / 卸载后点「重新加载生效」启用');
      Font.center(c, fitText(head, ui.w - 16), cx, 21, '#A0A0A0');
      this.drawList(ui);
      if (this.list && !this.list.length && !this.note) {
        Font.center(c, this.allList && this.allList.length ? '没有符合条件的模组，换个搜索词或点「全部」试试' : '商店里还没有模组，点「上传模组…」来发第一个吧', cx, this.area.y + 20, '#A0A0A0');
      }
      if (this.note) Font.center(c, fitText(this.note, ui.w - 16), cx, ui.h - 42, this.noteColor);
    }
  }

  // ---- 我的模组：已安装的玩家模组 → 启用 / 禁用 / 卸载 ----
  class MyModsScreen extends ModListScreen {
    constructor(game, parent) {
      super(game, '我的模组');
      this.parent = parent;
      this.allList = readList();
      this.filter = 'all';
      this.list = this.allList;
      this.note = '';
      this.noteColor = '#A0A0A0';
      this.applyFilter();
    }
    applyFilter() {
      var f = this.filter;
      this.list = (this.allList || []).filter(function (m) {
        var off = isOff(m.id);
        return f === 'all' || (f === 'on' && !off) || (f === 'off' && off);
      });
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 340);
      this.area = { x: Math.floor(cx - W / 2), y: 54, w: W, h: u.h - 54 - 52 };
      this.textW = W - 45 - 112;
      this.rows = (this.list || []).map(function (m) { return { m: m, h: 44 }; });
      this.place();
      var self = this, bw = Math.min(100, Math.floor((W - 8) / 3)), x0 = Math.floor(cx - (bw * 3 + 8) / 2);
      var chipW = Math.min(74, Math.floor((W - 12) / 3)), chipGap = 4, cx0 = Math.floor(cx - (chipW * 3 + chipGap * 2) / 2);
      this.widgets = [];
      [['all', '全部'], ['on', '已启用'], ['off', '已禁用']].forEach(function (f, i) {
        self.widgets.push({
          x: cx0 + i * (chipW + chipGap), y: 31, w: chipW, h: 17, label: f[1],
          gold: self.filter === f[0],
          tip: [f[0] === 'all' ? '显示全部已安装模组' : f[0] === 'on' ? '只看启用中的模组' : '只看禁用中的模组'],
          onClick: function () { self.filter = f[0]; self.sc.y = 0; self.sc.v = 0; self.applyFilter(); }
        });
      });
      this.widgets.push({
        x: x0, y: u.h - 30, w: bw, h: 20, label: '重新加载生效',
        onClick: function () {
          try { sessionStorage.setItem('tmc-resume-mod', 'mine'); } catch (e2) {}
          try { localStorage.setItem('tmc-resume-mod-ls', JSON.stringify({ v: 'mine', t: Date.now() })); } catch (e2) {}
          (typeof tmcReloadPage === 'function' ? tmcReloadPage() : location.reload());
        }
      }, {
        x: x0 + bw + 4, y: u.h - 30, w: bw, h: 20, label: '模组商店',
        onClick: function () { self.game.ui.open(new ModStoreScreen(self.game, self)); }
      }, {
        x: x0 + 2 * bw + 8, y: u.h - 30, w: bw, h: 20, label: '返回',
        onClick: function () { self.back(); }
      });
    }
    back() { this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    btns(r, y) {
      var a = this.area, self = this, off = isOff(r.m.id), by = y + Math.floor((r.h - 18) / 2);
      return {
        toggle: { x: a.x + a.w - 106, y: by, w: 50, h: 18, label: off ? '启用' : '禁用', gold: off, act: function () { self.toggle(r.m); } },
        del: { x: a.x + a.w - 52, y: by, w: 46, h: 18, label: '卸载', act: function () { self.uninstall(r.m); } }
      };
    }
    toggle(m) {
      var off = readOff();
      if (off.indexOf(m.id) >= 0) off = off.filter(function (id) { return id !== m.id; });
      else off.push(m.id);
      writeOff(off);
      this.note = (off.indexOf(m.id) >= 0 ? '已禁用「' : '已启用「') + (m.name || m.id) + '」——点「重新加载生效」后生效';
      this.noteColor = '#FFD24A';
      this.applyFilter();
    }
    uninstall(m) {
      writeList(readList().filter(function (x) { return x && x.id !== m.id; }));
      writeOff(readOff().filter(function (id) { return id !== m.id; }));
      this.allList = readList();
      this.note = '已卸载「' + (m.name || m.id) + '」——点「重新加载生效」后生效';
      this.noteColor = '#FFD24A';
      this.applyFilter();
    }
    clickRow(r, mx, ry) {
      var bs = this.btns(r, 0), arr = [bs.toggle, bs.del];
      for (var i = 0; i < arr.length; i++) {
        var b = arr[i];
        if (mx >= b.x && mx < b.x + b.w && ry >= b.y - 1 && ry < b.y + b.h + 1) {
          Sound.init(); Sound.click();
          b.act();
          return;
        }
      }
    }
    drawRow(ui, r, y) {
      var c = ui.ctx, a = this.area, m = r.m, hov = this.hover(ui, r, y), x = a.x, W = a.w, off = isOff(m.id);
      c.fillStyle = hov ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.42)';
      c.fillRect(x, y, W, r.h);
      c.fillStyle = hov ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.13)';
      modFrame(c, x, y, W, r.h);
      if (off) c.globalAlpha *= 0.55;
      drawModIcon(ui, { id: m.id, name: m.name }, x + 6, y + Math.floor((r.h - 34) / 2), 32);
      var tx = x + 45, tw = this.textW;
      drawModName(c, { name: m.name || m.id, id: m.id }, tx, y + 6, tw);
      Font.draw(c, fitText('ID: ' + m.id, tw), tx, y + 18, '#8C8C8C');
      Font.draw(c, off ? '已禁用' : '已启用', tx, y + 30, off ? '#FF9090' : '#7FD87F');
      if (off) c.globalAlpha /= 0.55;
      var bs = this.btns(r, y);
      ui.button(bs.toggle);
      ui.button(bs.del);
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2, total = (this.allList || []).length, shown = (this.list || []).length;
      var head = total !== shown ? ('我的模组 · 显示 ' + shown + ' / 共 ' + total + ' 个 · 启用 / 禁用后点「重新加载生效」') : ('我的模组 · 共 ' + total + ' 个 · 可以禁用 / 启用 / 卸载（点「重新加载生效」后生效）');
      Font.center(c, fitText(head, ui.w - 16), cx, 21, '#A0A0A0');
      this.drawList(ui);
      if (this.list && !this.list.length) Font.center(c, this.allList && this.allList.length ? '当前筛选下没有模组，点「全部」看看' : '还没有安装玩家模组：去「模组商店」逛逛，或在「模组」界面点「导入模组包」', cx, this.area.y + 20, '#A0A0A0');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 16), cx, ui.h - 42, this.noteColor);
    }
  }

  // ---- 上传模组到商店 ----
  class ModUploadScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '上传模组到商店', parent);
      this.titleY = 14;
      this.mod = null;
      this.fileName = '';
      this.name = '';
      this.id = '';
      this.version = '1.0';
      this.author = (typeof Account !== 'undefined' && Account.name) || '';
      this.desc = '';
      this.busy = false;
      this.note = '';
      this.noteColor = '#A0A0A0';
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(240, u.w - 24), x = Math.floor(cx - W / 2);
      this.fields = {};
      var self = this;
      // 紧凑排布：游戏界面只有约 240 高（按缩放算），要保证 5 个输入框 + 3 个按钮都在屏幕内
      var rowH = u.h < 300 ? 26 : 30;
      var y = 26;
      this.addField('name', x, y, W, '模组名称（必填）', 30); y += rowH;
      this.addField('id', x, y, W, '模组 ID（小写字母开头，a-z 0-9 _）', 32, function (v) { return v.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32); }); y += rowH;
      this.addField('version', x, y, W, '版本（如 1.0）', 12); y += rowH;
      this.addField('author', x, y, W, '作者', 16); y += rowH;
      this.addField('desc', x, y, W, '简介', 100); y += rowH + 2;
      var bh = u.h < 300 ? 18 : 20, gap = u.h < 300 ? 3 : 5;
      this.widgets = [
        { x: x, y: y, w: W, h: bh, label: this.mod ? '已选：' + fitText(this.fileName, W - 16) + '（换一个）' : '选择模组文件（.tinymc / .zip / .js）', onClick: function () { self.pick(); } },
        { x: x, y: y + bh + gap, w: W, h: bh, gold: true, label: this.busy ? '正在上传…' : '上传到模组商店', onClick: function () { self.submit(); } },
        { x: x, y: y + (bh + gap) * 2, w: W, h: bh, label: '返回', onClick: function () { self.back(); } }
      ];
      this.fileY = y;
    }
    pick() {
      var self = this;
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.tinymc,.zip,.js';
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var rd = new FileReader();
        if (/\.js$/i.test(f.name)) {
          rd.onload = function () {
            var nm = f.name.replace(/\.js$/i, '');
            self.mod = { id: guessId(nm), name: nm, dataJs: '', codeJs: String(rd.result), textures: {} };
            self.fileName = f.name;
            self.afterPick();
          };
          rd.readAsText(f);
        } else {
          rd.onload = function () {
            try {
              var zip = fflate.unzipSync(new Uint8Array(rd.result));
              var mod = parseModPack(zip, guessId(f.name.replace(/\.[^.]+$/, '')));
              if (!mod.dataJs && !mod.codeJs) throw new Error('包里没有 data.js 或 code.js');
              self.mod = mod;
              self.fileName = f.name;
              self.afterPick();
            } catch (e) {
              self.say('读取失败：' + (e && e.message || e), true);
            }
          };
          rd.readAsArrayBuffer(f);
        }
      };
      inp.click();
    }
    afterPick() {
      var m = this.mod || {};
      if (!this.name) this.name = m.name || '';
      if (!this.id) this.id = m.id || '';
      if (m.version) this.version = m.version;
      if (m.desc && !this.desc) this.desc = m.desc;
      this.say('已读取 ' + this.fileName + '，填好信息后点「上传到模组商店」');
      this.layout();
    }
    submit() {
      if (this.busy) return;
      if (!this.mod) return this.say('先选择一个模组文件（.tinymc / .zip / .js）', true);
      var name = String(this.name || '').trim();
      if (!name) return this.say('请填写模组名称', true);
      var id = String(this.id || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!/^[a-z][a-z0-9_]{1,31}$/.test(id)) return this.say('模组 ID 要小写字母开头，只能有 a-z 0-9 _（2-32 位）', true);
      var self = this;
      this.busy = true;
      this.say('正在上传…');
      this.layout();
      storeApi('/api/mods', {
        id: id, name: name, desc: String(this.desc || ''), version: String(this.version || '1.0'),
        author: String(this.author || ''), dataJs: this.mod.dataJs || '', codeJs: this.mod.codeJs || '',
        textures: this.mod.textures || {}
      }).then(function (r) {
        self.busy = false;
        self.say('上传成功！模组已发布到商店');
        if (self.game && self.game.ui && self.parent) {
          try { self.game.ui.open(new ModStoreScreen(self.game, self.parent)); } catch (e) {}
        }
      }).catch(function (e) {
        self.busy = false;
        self.say('上传失败：' + (e && e.message || e), true);
        self.layout();
      });
    }
    drawExtra(ui) {
      // 提示文字画在最底下一行（drawFields 自己的 note 位置会压到按钮，先藏起来）
      var note = this.note, col = this.noteColor;
      this.note = '';
      this.drawFields(ui);
      this.note = note; this.noteColor = col;
      if (note) Font.center(ui.ctx, fitText(note, ui.w - 16), ui.w / 2, ui.h - 11, col);
    }
    back() { this.game.ui.hideInput && this.game.ui.hideInput(); this.game.ui.open(this.parent || new ModsScreen(this.game, null)); }
    onEsc() { this.back(); }
  }

  window.ModStoreScreen = ModStoreScreen;
  window.MyModsScreen = MyModsScreen;
  window.ModUploadScreen = ModUploadScreen;
  window.__TinyMC_STORE_API__ = storeApi;
})();
// ===========================================================================
// 打开存档不再重过加载界面：没有记录模组列表（或列表为空）的旧存档按默认内置模组处理
// （游戏只有「页面加载时的模组 == 世界的模组」时才不刷新页面；旧存档的模组列表是空的，
//   和现在默认加载的模组对不上，于是每次打开都整页刷新重走一遍加载界面）
// ===========================================================================
(function () {
  function hook() {
    if (typeof Game === 'undefined' || !Game.prototype || typeof DB === 'undefined' || !DB.getWorld) return setTimeout(hook, 300);
    if (Game.prototype.__tmcLoadWorldPatched) return;
    Game.prototype.__tmcLoadWorldPatched = true;
    var OFF = Array.isArray(window.__OFFLINE_MODS) ? window.__OFFLINE_MODS.slice() : [];
    var lw = Game.prototype.loadWorld;
    Game.prototype.loadWorld = async function (id) {
      try {
        if (OFF.length && DB.getWorld) {
          var meta = await DB.getWorld(id);
          if (meta && (!Array.isArray(meta.mods) || !meta.mods.length)) {
            meta.mods = OFF.slice();
            if (DB.putWorld) await DB.putWorld(meta);
          }
        }
      } catch (e) {}
      return lw.call(this, id);
    };
  }
  hook();
})();

// 内嵌在包装页（/mc/）时主动把键盘焦点抢回游戏窗口，避免按键落到外层 iframe 父页面
(function () {
  function steal() {
    try { window.focus(); } catch (e) {}
  }
  window.addEventListener('load', steal);
  window.addEventListener('mousedown', steal, true);
  window.addEventListener('touchstart', steal, true);
  window.addEventListener('pointerdown', steal, true);
  setTimeout(steal, 300);
  setTimeout(steal, 1200);
})();

// ===========================================================================
// 好友系统 UI —— 沿用「猫猫激战」的好友服务器（catmeowgo.top/tinymc 的 /api/friends/*、/api/chat/*）
// 只给 TinyMC 客户端加界面：身份用离线账户的玩家名（openId = tinymc:<玩家名>，同一名字任何设备同一好友码）
// ===========================================================================
(function () {
  if (window.__TMC_FRIENDS__) return;
  window.__TMC_FRIENDS__ = true;
  var BASE = 'https://api.catmeowgo.top/tinymc';

  function identity() {
    var name = (typeof Account !== 'undefined' && Account.name) || 'Steve';
    return { openId: 'tinymc:' + name, name: name };
  }
  function fapi(path, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    var opt = { method: body ? 'POST' : 'GET', cache: 'no-store' };
    if (body) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
    if (ctl) opt.signal = ctl.signal;
    return fetch(BASE + path, opt).then(function (r) {
      return r.text().then(function (t) {
        var d = {};
        try { d = JSON.parse(t || '{}'); } catch (e) {}
        if (!r.ok || d.ok === false) throw new Error(d.error || ('HTTP ' + r.status));
        return d;
      });
    }, function (e) {
      if (e && e.name === 'AbortError') throw new Error('好友服务器超时');
      throw new Error('好友服务器连不上：' + (e && e.message || e));
    });
  }
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    } catch (e) {}
    return Promise.resolve(false);
  }
  function hhmm(at) {
    var d = new Date(at || Date.now());
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  // ------------------------------------------------------------------ 好友主页
  class FriendsScreen extends MenuScreen {
    constructor(game, parent) {
      super(game, '好友');
      this.parent = parent || null;
      this.titleY = 6;
      this.blurBg = false;
      this.bgDim = 0.7;
      this.loading = true;
      this.error = '';
      this.note = '';
      this.me = identity();
      this.code = '';
      this.friends = [];
      this.invites = [];
      this.requests = [];
      this.sent = [];
      this.inputCode = '';
      this.focusOn = false;
      this.busy = false;
      this.layout();
      this.load();
    }
    back() {
      this.stopBeat();
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(this.parent || new TitleScreen(this.game));
    }
    onEsc() { this.back(); }
    stopBeat() { if (this._beat) { clearInterval(this._beat); this._beat = null; } }
    close() { this.stopBeat(); }
    load(silent) {
      var self = this;
      if (!silent) { this.loading = true; this.error = ''; this.layout(); }
      var id = this.me;
      return fapi('/api/friends/profile', { openId: id.openId, name: id.name }).then(function (d) {
        self.code = d.me && d.me.code || '';
        self.friends = d.friends || [];
        self.invites = d.invites || [];
        self.requests = d.requests || [];
        self.sent = d.sent || [];
        self.error = '';
      }, function (e) {
        if (!silent) self.error = e && e.message || String(e);
      }).then(function () {
        self.loading = false;
        if (self.game.ui.screen === self) self.layout();
        if (!self._beat) self._beat = setInterval(function () {
          try { if (self.game.ui.screen === self && !self.busy) self.load(true); } catch (e) {}
        }, 25000);
      });
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 16, 340), x = Math.floor(cx - W / 2);
      this.x = x; this.W = W;
      var self = this;
      this.inputRect = { x: x, y: 36, w: W - 58, h: 18 };
      this.copyBtn = { x: x + W - 46, y: 16, w: 46, h: 16, label: '复制', onClick: function () { self.copyCode(); } };
      this.addBtn = { x: x + W - 54, y: 36, w: 54, h: 18, label: self.busy ? '…' : '添加', glowBlue: true, onClick: function () { self.addFriend(); } };
      var by = u.h - 24, bh = 18;
      this.widgets = [this.copyBtn, this.addBtn, {
        x: x, y: by, w: 54, h: bh, label: '刷新', onClick: function () { self.load(); }
      }, {
        x: x + 58, y: by, w: W - 116, h: bh, glowBlue: self.requests.length > 0,
        label: '好友申请' + (self.requests.length ? ' (' + self.requests.length + ')' : '') + (self.sent.length ? ' · 已发 ' + self.sent.length : ''),
        onClick: function () { self.game.ui.hideInput(); self.game.ui.open(new FriendRequestsScreen(self.game, self)); }
      }, {
        x: x + W - 54, y: by, w: 54, h: bh, label: '返回', onClick: function () { self.back(); }
      }];
      // 列表：先申请邀请，再好友
      var top = 60, bottom = by - 4, rowH = 26, gap = 2;
      var rows = [];
      for (var i = 0; i < this.invites.length; i++) {
        var inv = this.invites[i];
        rows.push({
          kind: 'inv', inv: inv, h: rowH,
          joinBtn: { x: x + W - 50, y: top + rows.length * (rowH + gap) + 4, w: 46, h: 18, label: '加入', gold: true, onClick: (function (v) { return function () { self.joinInvite(v); }; })(inv) }
        });
      }
      var maxFriends = Math.max(1, Math.floor((bottom - top) / (rowH + gap)) - rows.length);
      this.friendRows = [];
      for (var j = 0; j < Math.min(this.friends.length, maxFriends); j++) {
        var f = this.friends[j], ry = top + rows.length * (rowH + gap);
        var row = {
          kind: 'friend', f: f, y: ry, h: rowH,
          invBtn: { x: x + W - 104, y: ry + 4, w: 44, h: 18, label: '邀请', onClick: (function (v) { return function () { self.invite(v); }; })(f) },
          chatBtn: { x: x + W - 57, y: ry + 4, w: 36, h: 18, label: '聊天', onClick: (function (v) { return function () { self.openChat(v); }; })(f) },
          delBtn: { x: x + W - 18, y: ry + 4, w: 18, h: 18, label: '×', tip: ['删除好友'], onClick: (function (v) { return function () { self.removeFriend(v); }; })(f) }
        };
        rows.push(row); this.friendRows.push(row);
      }
      for (var k = 0; k < rows.length; k++) {
        var r = rows[k];
        if (r.joinBtn) this.widgets.push(r.joinBtn);
        if (r.invBtn) { this.widgets.push(r.invBtn); this.widgets.push(r.chatBtn); this.widgets.push(r.delBtn); }
      }
    }
    copyCode() {
      if (!this.code) return;
      var self = this;
      copyText(this.code).then(function (ok) {
        self.note = ok ? ('好友码 ' + self.code + ' 已复制，发给朋友吧') : ('好友码：' + self.code);
      });
    }
    focusInput() {
      var u = this.game.ui, r = this.inputRect, self = this;
      this.focusOn = true;
      u.showInput(r.x + 4, r.y + 4, r.w - 8, 12, this.inputCode, function () { self.addFriend(); }, {
        onInput: function (v) { self.inputCode = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); },
        onEsc: function () { self.back(); },
        max: 12
      });
    }
    addFriend() {
      var self = this;
      if (this.busy) return;
      var code = String(this.inputCode || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (code.length < 6) { this.note = '好友码至少 6 位'; return; }
      this.busy = true; this.note = '正在添加…'; this.layout();
      fapi('/api/friends/add', { openId: this.me.openId, name: this.me.name, code: code }).then(function (d) {
        self.friends = d.friends || self.friends;
        self.invites = d.invites || self.invites;
        self.requests = d.requests || self.requests;
        self.sent = d.sent || self.sent;
        var who = (d.friend && d.friend.name) || code;
        self.note = d.already ? ('你们已经是好友：' + who) : d.pending ? ('好友申请已发给 ' + who + '，等对方同意') : ('已经加上 ' + who);
        self.inputCode = '';
        try { self.game.ui.hideInput(); } catch (e) {}
        self.focusOn = false;
      }, function (e) {
        self.note = '添加失败：' + (e && e.message || e);
      }).then(function () { self.busy = false; if (self.game.ui.screen === self) self.layout(); });
    }
    openChat(f) {
      this.game.ui.hideInput();
      this.game.ui.open(new FriendChatScreen(this.game, this, f, this.me));
    }
    invite(f) {
      var self = this, g = this.game;
      if (!f) return;
      if (!g.p2pHost) {
        this.note = '还没开房间：进一个单人世界 → 按 Esc →「开房间」，再回来点「邀请」';
        return;
      }
      this.busy = true; this.note = '正在邀请…';
      fapi('/api/friends/invite', { openId: this.me.openId, name: this.me.name, to: f.code, code: g.p2pHost.code }).then(function (d) {
        self.note = '已邀请 ' + (f.name || '好友') + ' · 房间 ' + (d.code || g.p2pHost.code);
      }, function (e) {
        self.note = '邀请失败：' + (e && e.message || e);
      }).then(function () { self.busy = false; if (self.game.ui.screen === self) self.layout(); });
    }
    joinInvite(inv) {
      if (!inv || !inv.code) return;
      this.stopBeat();
      try { this.game.ui.hideInput(); } catch (e) {}
      fapi('/api/friends/decline', { openId: this.me.openId, name: this.me.name, from: inv.from }).catch(function () {});
      if (typeof joinLocalRoom === 'function') joinLocalRoom(this.game, inv.code, this.parent || this);
    }
    removeFriend(f) {
      var self = this;
      if (!f) return;
      fapi('/api/friends/remove', { openId: this.me.openId, name: this.me.name, code: f.code }).then(function (d) {
        self.friends = (d.friends || []).filter ? (d.friends || []) : self.friends.filter(function (x) { return x.code !== f.code; });
        self.note = '已删除好友 ' + (f.name || f.code);
        if (self.game.ui.screen === self) self.layout();
      }, function (e) { self.note = '删除失败：' + (e && e.message || e); });
    }
    mouseDown(ui, mx, my, b) {
      var r = this.inputRect;
      if (b === 0 && r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) {
        this.focusInput();
        return;
      }
      super.mouseDown(ui, mx, my, b);
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, cx = ui.w / 2, self = this;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      // 好友码
      Font.draw(c, '我的好友码：' + (this.code || (this.loading ? '读取中…' : '未连接')) + '（' + this.me.name + '）', x, 20, '#FFFF55');
      // 输入框
      var r = this.inputRect;
      ui.nine(this.focusOn ? 'text_field_hl' : 'text_field', r.x, r.y, r.w, r.h, 1);
      if (!this.focusOn && !this.inputCode) Font.draw(c, '输入好友码，点「添加」…', r.x + 4, r.y + 5, '#808080');
      // 列表
      var rows = this.friendRows || [];
      for (var i = 0; i < this.invites.length; i++) {
        var inv = this.invites[i], iy = 60 + i * 28;
        c.fillStyle = 'rgba(80,120,255,0.25)';
        c.fillRect(x - 2, iy, W + 4, 26);
        Font.draw(c, fitText((inv.name || '好友') + ' 邀请你加入房间 ' + (inv.code || ''), W - 56), x + 2, iy + 8, '#9FDCFF');
      }
      var off = this.invites.length;
      for (var j = 0; j < rows.length; j++) {
        var row = rows[j], f = row.f, ry = row.y;
        var hov = ui.mouse.x >= x && ui.mouse.x < x + W && ui.mouse.y >= ry && ui.mouse.y < ry + row.h;
        c.fillStyle = hov ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.35)';
        c.fillRect(x - 2, ry, W + 4, row.h);
        c.fillStyle = f.online ? '#55FF55' : '#777777';
        c.fillRect(x + 2, ry + 10, 6, 6);
        Font.draw(c, fitText(f.name || '好友', W - 128), x + 13, ry + 4, f.online ? '#FFFFFF' : '#B0B0B0');
        Font.draw(c, f.online ? '在线' : '离线', x + 13, ry + 15, f.online ? '#7FD87F' : '#808080');
      }
      if (!this.loading && !this.error && !this.friends.length && !this.invites.length) {
        Font.center(c, '还没有好友：把上面的好友码发给朋友，或输入朋友的码', cx, 120, '#A0A0A0');
      }
      if (this.loading && !this.code) Font.center(c, '正在读取好友列表…', cx, 120, '#A0A0A0');
      if (this.error) Font.center(c, fitText(this.error, W), cx, 120, '#FF8080');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 36, this.note.indexOf('失败') >= 0 || this.note.indexOf('还没') === 0 ? '#FF8080' : '#FFD24A');
    }
  }

  // ------------------------------------------------------------------ 好友申请
  class FriendRequestsScreen extends MenuScreen {
    constructor(game, parent) {
      super(game, '好友申请');
      this.parent = parent || null;
      this.titleY = 6;
      this.blurBg = false;
      this.bgDim = 0.7;
      this.loading = true;
      this.error = '';
      this.note = '';
      this.me = identity();
      this.requests = [];
      this.busy = false;
      this.layout();
      this.load();
    }
    back() {
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(this.parent || new FriendsScreen(this.game, null));
    }
    onEsc() { this.back(); }
    load() {
      var self = this;
      this.loading = true; this.error = ''; this.layout();
      fapi('/api/friends/profile', { openId: this.me.openId, name: this.me.name }).then(function (d) {
        self.requests = d.requests || [];
        if (self.parent) { self.parent.requests = self.requests; self.parent.friends = d.friends || self.parent.friends; }
      }, function (e) { self.error = e && e.message || String(e); }).then(function () {
        self.loading = false;
        if (self.game.ui.screen === self) self.layout();
      });
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 16, 340), x = Math.floor(cx - W / 2), self = this;
      this.x = x; this.W = W;
      this.widgets = [{
        x: x, y: u.h - 24, w: 54, h: 18, label: '刷新', onClick: function () { self.load(); }
      }, {
        x: x + W - 54, y: u.h - 24, w: 54, h: 18, label: '返回', onClick: function () { self.back(); }
      }];
      this.rows = [];
      var top = 26, rowH = 28;
      for (var i = 0; i < this.requests.length && top + i * rowH < u.h - 30; i++) {
        var r = this.requests[i], ry = top + i * rowH;
        this.rows.push({ r: r, y: ry, h: rowH,
          ok: { x: x + W - 96, y: ry + 5, w: 44, h: 18, label: '同意', glowBlue: true, onClick: (function (v) { return function () { self.accept(v); }; })(r) },
          no: { x: x + W - 48, y: ry + 5, w: 44, h: 18, label: '拒绝', onClick: (function (v) { return function () { self.decline(v); }; })(r) }
        });
        this.widgets.push(this.rows[i].ok, this.rows[i].no);
      }
    }
    accept(r) {
      var self = this;
      if (this.busy) return;
      this.busy = true; this.note = '正在同意…';
      fapi('/api/friends/accept', { openId: this.me.openId, name: this.me.name, from: r.from }).then(function (d) {
        self.requests = d.requests || self.requests.filter(function (x) { return x.from !== r.from; });
        self.note = '已同意 ' + ((d.friend && d.friend.name) || r.name || '好友');
        if (self.parent) { self.parent.friends = d.friends || self.parent.friends; self.parent.requests = self.requests; }
      }, function (e) { self.note = '同意失败：' + (e && e.message || e); }).then(function () {
        self.busy = false; if (self.game.ui.screen === self) self.layout();
      });
    }
    decline(r) {
      var self = this;
      if (this.busy) return;
      this.busy = true; this.note = '正在拒绝…';
      fapi('/api/friends/decline', { openId: this.me.openId, name: this.me.name, from: r.from }).then(function (d) {
        self.requests = d.requests || self.requests.filter(function (x) { return x.from !== r.from; });
        self.note = '已拒绝 ' + (r.name || '好友申请');
        if (self.parent) self.parent.requests = self.requests;
      }, function (e) { self.note = '拒绝失败：' + (e && e.message || e); }).then(function () {
        self.busy = false; if (self.game.ui.screen === self) self.layout();
      });
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, cx = ui.w / 2;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      if (this.loading) Font.center(c, '正在读取申请…', cx, 110, '#A0A0A0');
      else if (this.error) Font.center(c, fitText(this.error, W), cx, 110, '#FF8080');
      else if (!this.rows.length) Font.center(c, '没有新的好友申请', cx, 110, '#A0A0A0');
      for (var i = 0; i < this.rows.length; i++) {
        var row = this.rows[i], r = row.r;
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(x - 2, row.y, W + 4, row.h);
        Font.draw(c, fitText(r.name || '玩家', W - 104), x + 4, row.y + 4, '#FFFFFF');
        Font.draw(c, '好友码 ' + (r.from || ''), x + 4, row.y + 15, '#909090');
      }
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 36, this.note.indexOf('失败') >= 0 ? '#FF8080' : '#FFD24A');
    }
  }

  // ------------------------------------------------------------------ 好友聊天
  class FriendChatScreen extends MenuScreen {
    constructor(game, parent, friend, me) {
      super(game, '聊天');
      this.parent = parent || null;
      this.friend = friend || {};
      this.me = me || identity();
      this.titleY = 6;
      this.blurBg = false;
      this.bgDim = 0.7;
      this.msgs = [];
      this.text = '';
      this.lastAt = 0;
      this.loading = true;
      this.note = '';
      this.focusOn = false;
      this.busy = false;
      var self = this;
      this.layout();
      this.load(true);
      this._poll = setInterval(function () { try { if (game.ui.screen === self) self.load(false); } catch (e) {} }, 3500);
    }
    back() {
      this.stopPoll();
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(this.parent || new FriendsScreen(this.game, null));
    }
    onEsc() { this.back(); }
    stopPoll() { if (this._poll) { clearInterval(this._poll); this._poll = null; } }
    close() { this.stopPoll(); }
    load(first) {
      var self = this;
      if (!this.me.openId || !this.friend.code) return;
      var q = '/api/chat/list?openId=' + encodeURIComponent(this.me.openId) + '&name=' + encodeURIComponent(this.me.name) + '&with=' + encodeURIComponent(this.friend.code) + '&after=' + (this.lastAt || 0);
      return fapi(q).then(function (d) {
        if (d && Array.isArray(d.messages)) {
          for (var i = 0; i < d.messages.length; i++) {
            var m = d.messages[i], dup = false;
            for (var j = 0; j < self.msgs.length; j++) if (self.msgs[j].id === m.id) { dup = true; break; }
            if (!dup) self.msgs.push(m);
            if ((m.at || 0) > (self.lastAt || 0)) self.lastAt = m.at || 0;
          }
          self.msgs.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
          if (d.friend) { self.friend.online = d.friend.online; self.friend.name = d.friend.name || self.friend.name; }
        }
      }, function (e) { if (first) self.note = '聊天服务器连不上：' + (e && e.message || e); }).then(function () {
        self.loading = false;
      });
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 16, 340), x = Math.floor(cx - W / 2), self = this;
      this.x = x; this.W = W;
      this.inputRect = { x: x, y: u.h - 22, w: W - 50, h: 18 };
      this.sendBtn = { x: x + W - 46, y: u.h - 22, w: 46, h: 18, label: '发送', glowBlue: true, onClick: function () { self.send(); } };
      this.backBtn = { x: x + W - 42, y: 14, w: 42, h: 16, label: '返回', onClick: function () { self.back(); } };
      this.widgets = [this.sendBtn, this.backBtn];
    }
    focusInput() {
      var u = this.game.ui, r = this.inputRect, self = this;
      this.focusOn = true;
      u.showInput(r.x + 4, r.y + 4, r.w - 8, 12, this.text, function () { self.send(); }, {
        onInput: function (v) { self.text = String(v || '').slice(0, 120); },
        onEsc: function () { self.back(); },
        max: 120
      });
    }
    send() {
      var self = this;
      var text = String(this.text || '').trim();
      if (!text || this.busy || !this.me.openId || !this.friend.code) return;
      this.busy = true;
      fapi('/api/chat/send', { openId: this.me.openId, name: this.me.name, to: this.friend.code, text: text }).then(function (d) {
        if (d && d.message) {
          self.msgs.push(d.message);
          self.lastAt = Math.max(self.lastAt || 0, d.message.at || 0);
        }
        self.text = '';
        try { self.game.ui.hideInput(); } catch (e) {}
        self.focusOn = false;
      }, function (e) { self.note = '发送失败：' + (e && e.message || e); }).then(function () {
        self.busy = false;
        if (self.game.ui.screen === self) self.layout();
      });
    }
    mouseDown(ui, mx, my, b) {
      var r = this.inputRect;
      if (b === 0 && r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) {
        this.focusInput();
        return;
      }
      super.mouseDown(ui, mx, my, b);
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, cx = ui.w / 2;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      Font.draw(c, fitText((this.friend.name || '好友') + (this.friend.online ? ' · 在线' : ' · 离线'), W - 52), x, 19, this.friend.online ? '#7FD87F' : '#A0A0A0');
      var top = 36, bottom = ui.h - 28, lines = Math.max(3, Math.floor((bottom - top) / 10));
      var list = this.msgs.slice(-lines);
      if (!this.loading && !list.length) Font.center(c, '还没有消息，打个招呼吧', cx, (top + bottom) / 2, '#A0A0A0');
      var y = bottom - list.length * 10;
      for (var i = 0; i < list.length; i++) {
        var m = list[i], mine = m.from === this.me.code;
        var prefix = (mine ? '我' : (m.name || this.friend.name || '好友')) + ' ' + hhmm(m.at) + '：';
        Font.draw(c, fitText(prefix + m.text, W), x + 2, y + i * 10, mine ? '#FFD24A' : '#E8E8E8');
      }
      var r = this.inputRect;
      ui.nine(this.focusOn ? 'text_field_hl' : 'text_field', r.x, r.y, r.w, r.h, 1);
      if (!this.focusOn && !this.text) Font.draw(c, '输入消息…', r.x + 4, r.y + 5, '#808080');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 30, '#FF8080');
    }
  }

  window.FriendsScreen = FriendsScreen;
  window.FriendRequestsScreen = FriendRequestsScreen;
  window.FriendChatScreen = FriendChatScreen;
  window.TmFriends = { identity: identity, api: fapi };

  function hook() {
    if (typeof TitleScreen === 'undefined' || !TitleScreen.prototype || !TitleScreen.prototype.layout) return setTimeout(hook, 300);
    if (TitleScreen.prototype.__tmcFriends) return;
    TitleScreen.prototype.__tmcFriends = true;
    var lay = TitleScreen.prototype.layout;
    TitleScreen.prototype.layout = function () {
      var r = lay.call(this);
      try {
        var self = this;
        var has = false;
        for (var i = 0; i < this.widgets.length; i++) if (this.widgets[i].__tmcFriendBtn) has = true;
        if (!has) this.widgets.push({
          x: 4, y: 26, w: 62, h: 18, __tmcFriendBtn: true, glowBlue: true,
          label: '好友', tip: ['好友码、好友申请、聊天、邀请加入房间'],
          onClick: function () { self.game.ui.open(new FriendsScreen(self.game, self)); }
        });
      } catch (e) {}
      return r;
    };
    if (typeof MultiplayerScreen !== 'undefined' && MultiplayerScreen.prototype && MultiplayerScreen.prototype.layout) {
      var ml = MultiplayerScreen.prototype.layout;
      MultiplayerScreen.prototype.layout = function () {
        var r = ml.call(this);
        try {
          var u = this.game.ui, cx = u.w / 2, self = this, has = false, taken = false;
          for (var i = 0; i < this.widgets.length; i++) {
            if (this.widgets[i].__tmcFriendBtn) has = true;
            if (this.widgets[i].label === '直接连接（局域网）') taken = true;
          }
          if (!has && !taken) this.widgets.push({
            x: cx + 2, y: u.h - 28, w: 150, h: 20, __tmcFriendBtn: true,
            label: '好友（码 / 申请 / 聊天）',
            onClick: function () { u.hideInput(); u.open(new FriendsScreen(self.game, self)); }
          });
        } catch (e) {}
        return r;
      };
    }
  }
  hook();
})();

// ===========================================================================
// 追加功能（第 3 批）：世界大厅 / 识别码登录引导 / 好友按昵称搜索 / 房间语音 / 输入框按住说话
// ===========================================================================
(function () {
  if (window.__TMC_FEATURES3__) return;
  window.__TMC_FEATURES3__ = true;
  var BASE = 'https://api.catmeowgo.top/tinymc';
  function me() {
    var n = (typeof Account !== 'undefined' && Account.loggedIn && Account.name) || 'Steve';
    return { openId: 'tinymc:' + n, name: n };
  }
  function api(path, body) {
    var opt = { method: body ? 'POST' : 'GET', cache: 'no-store' };
    if (body) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
    return fetch(BASE + path, opt).then(function (r) {
      return r.text().then(function (t) {
        var d = {}; try { d = JSON.parse(t || '{}'); } catch (e) {}
        if (!r.ok || d.ok === false) throw new Error(d.error || ('HTTP ' + r.status));
        return d;
      });
    });
  }
  // 当前皮肤的“头”（16×16 的 PNG dataURL）
  var headCache = null, headKey = null;
  function skinHeadOnce() {
    try {
      var sk = (typeof Account !== 'undefined' && Account.data && Account.data.skin && Account.data.skin.skin) || '';
      if (headCache && headKey === sk) return Promise.resolve(headCache);
      headKey = sk;
      function fromImg(src) {
        try {
          var cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
          var x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
          x.drawImage(src, 8, 8, 8, 8, 0, 0, 16, 16);
          headCache = cv.toDataURL('image/png');
          return headCache;
        } catch (e) { return ''; }
      }
      if (!sk) {
        var st = null;
        try { st = game.renderer.images.steve; } catch (e) {}
        headCache = st ? fromImg(st) : '';
        return Promise.resolve(headCache);
      }
      if (typeof Skins !== 'undefined' && Skins.load) {
        return Skins.load(sk).then(function (cv) { return fromImg(cv); }, function () { return ''; });
      }
    } catch (e) {}
    return Promise.resolve('');
  }
  function imgCache() {
    if (!window.__tmcHeadImgs) window.__tmcHeadImgs = {};
    return window.__tmcHeadImgs;
  }
  function headImg(dataUrl) {
    if (!dataUrl || dataUrl.length > 8000) return null;
    var m = imgCache(), e = m[dataUrl];
    if (e === false) return null;
    if (!e) { e = new Image(); m[dataUrl] = e; e.onerror = function () { m[dataUrl] = false; }; e.src = dataUrl; }
    return e.complete && e.naturalWidth ? e : null;
  }
  function fallbackHeadColor(name) {
    var h = 0, s = String(name || '?');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return 'hsl(' + (h % 360) + ',55%,55%)';
  }
  function drawHead(c, dataUrl, name, x, y, sz) {
    var im = headImg(dataUrl);
    if (im) { c.imageSmoothingEnabled = false; c.drawImage(im, x, y, sz, sz); }
    else { c.fillStyle = fallbackHeadColor(name); c.fillRect(x, y, sz, sz); Font.center(c, String(name || '?').slice(0, 1), x + sz / 2, y + sz / 2 - 4, '#FFFFFF'); }
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
  }

  // ------------------------------------------------------------------ 玩家资料卡
  class PersonCardScreen extends MenuScreen {
    constructor(game, parent, p) {
      super(game, '玩家资料');
      this.parent = parent || null;
      this.p = p || {};
      this.note = '';
      this.busy = false;
      this.titleY = 16;
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, y = Math.floor(u.h / 2) + 24;
      var self = this;
      this.widgets = [{
        x: cx - 102, y: y, w: 98, h: 20, gold: true, enabled: !this.busy, label: this.busy ? '…' : '加为好友',
        onClick: function () { self.add(); }
      }, {
        x: cx + 4, y: y, w: 98, h: 20, label: '关闭',
        onClick: function () { self.back(); }
      }];
    }
    add() {
      var self = this, m = me();
      if (!this.p.code) return;
      this.busy = true; this.layout();
      api('/api/friends/add', { openId: m.openId, name: m.name, code: this.p.code }).then(function (d) {
        self.note = d.already ? '你们已经是好友了' : d.pending ? '好友申请已发送，等对方同意' : ('已加上 ' + (self.p.name || ''));
      }, function (e) { self.note = '添加失败：' + (e && e.message || e); }).then(function () {
        self.busy = false; if (self.game.ui.screen === self) self.layout();
      });
    }
    back() { this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2, p = this.p, top = Math.floor(ui.h / 2) - 52;
      drawCard(c, cx - 130, top, 260, 68, false);
      drawHead(c, p.head || '', p.name, cx - 130 + 8, top + 8, 28);
      Font.draw(c, fitText(String(p.name || '玩家'), 180), cx - 130 + 42, top + 10, '#FFFFFF');
      Font.draw(c, '好友码：' + (p.code || '-'), cx - 130 + 42, top + 24, '#A0A0A0');
      Font.draw(c, '在「世界大厅」里聊过天', cx - 130 + 42, top + 38, '#808080');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 16), cx, top + 78, '#FFD24A');
    }
  }

  // ------------------------------------------------------------------ 世界大厅（所有玩家共用频道）
  class LobbyScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '世界大厅');
      this.parent = parent || null;
      this.titleY = 8;
      this.msgs = [];
      this.after = 0;
      this.text = '';
      this.note = '';
      this.busy = false;
      this.loading = true;
      this.online = 0;
      this._rows = [];
      this.scroll = 0;
      this.maxRows = 10;
      this._drag = null;
      var self = this;
      this.pollNow();
      this.beat = setInterval(function () { self.pollNow(); }, 1800);
    }
    close() { if (this.beat) { clearInterval(this.beat); this.beat = null; } }
    back() { this.close(); try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new MultiplayerScreen(this.game)); }
    onEsc() { this.back(); }
    pollNow() {
      var self = this;
      api('/api/lobby/list?after=' + this.after + '&limit=40').then(function (d) {
        self.online = d.online || 0;
        var added = 0;
        (d.messages || []).forEach(function (m) { if (self.push(m)) added++; });
        self.loading = false;
        if (added && self.game.ui.screen === self) { self.layout(); }
        else if (self.game.ui.screen === self) { /* keep */ }
      }, function () {});
    }
    push(m) {
      if (!m || !m.id) return false;
      for (var i = 0; i < this.msgs.length; i++) if (this.msgs[i].id === m.id) return false;
      this.msgs.push(m);
      // 用户正在往上翻历史消息时来了新消息：保持当前看到的位置不跳动
      if (this.scroll > 0) this.scroll++;
      if (this.msgs.length > 80) this.msgs = this.msgs.slice(-60);
      if (m.at && m.at > this.after) this.after = m.at;
      return true;
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 12, 360), x = Math.floor(cx - W / 2);
      this.x = x; this.W = W;
      var self = this;
      this.fields = {};
      this.addField('text', x, u.h - 38, W - 64, '说点什么…（所有人可见）', 200);
      this.widgets = [{
        x: x + W - 60, y: u.h - 38, w: 60, h: 18, gold: true, label: this.busy ? '…' : '发送',
        onClick: function () { self.send(); }
      }, {
        x: x + W - 54, y: 6, w: 54, h: 16, label: '返回',
        onClick: function () { self.back(); }
      }, {
        x: x + W - 84, y: 6, w: 26, h: 16, label: '↑', tip: ['往上看更早的消息（滚轮 / 按住拖动消息也可以）'],
        onClick: function () { self.scrollPages(1); }
      }, {
        x: x + W - 114, y: 6, w: 26, h: 16, label: '↓', tip: ['回到最新的消息'],
        onClick: function () { self.scrollPages(-1); }
      }];
    }
    scrollPages(dir) {
      var max = Math.max(0, this.msgs.length - this.maxRows);
      this.scroll = Math.max(0, Math.min(max, this.scroll + dir * Math.max(1, this.maxRows - 1)));
    }
    wheel(ui, dy) {
      var max = Math.max(0, this.msgs.length - this.maxRows);
      this.scroll = Math.max(0, Math.min(max, this.scroll + (dy > 0 ? 1 : -1) * (ui.wheelShift ? 1 : 3)));
      ui.wheelShift = false;
    }
    submit() { this.send(); }
    send() {
      var self = this, t = String(this.text || '').trim();
      if (!t || this.busy) return;
      this.busy = true; this.layout();
      var m = me();
      skinHeadOnce().then(function (head) {
        var body = { openId: m.openId, name: m.name, text: t };
        if (head) body.head = head;
        return api('/api/lobby/send', body);
      }).then(function (d) {
        if (d.message) self.push(d.message);
        self.text = '';
        try { self.game.ui.hideInput(); } catch (e) {}
        self.note = '';
      }, function (e) { self.note = '发送失败：' + (e && e.message || e); }).then(function () {
        self.busy = false; if (self.game.ui.screen === self) self.layout();
      });
    }
    mouseDown(ui, mx, my, b) {
      if (b === 0 && my >= 30 && my <= ui.h - 48 && mx >= this.x && mx <= this.x + this.W) {
        this._drag = { y: my, scroll: this.scroll, moved: false };
        return;
      }
      super.mouseDown(ui, mx, my, b);
    }
    mouseMove(ui, mx, my) {
      if (this._drag) {
        var d = my - this._drag.y;
        if (Math.abs(d) > 5) this._drag.moved = true;
        if (this._drag.moved) {
          var max = Math.max(0, this.msgs.length - this.maxRows);
          this.scroll = Math.max(0, Math.min(max, this._drag.scroll + Math.round(d / 22)));
          return;
        }
      }
      super.mouseMove && super.mouseMove.call(this, ui, mx, my);
    }
    mouseUp(ui, mx, my, b) {
      if (this._drag) {
        var d = this._drag;
        this._drag = null;
        if (!d.moved) {
          for (var i = 0; i < (this._rows || []).length; i++) {
            var r = this._rows[i];
            if (mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) { ui.open(new PersonCardScreen(this.game, this, r.m)); return; }
          }
        }
        return;
      }
      super.mouseUp && super.mouseUp.call(this, ui, mx, my, b);
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, self = this;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      Font.center(c, '在线 ' + (this.online | 0) + ' 人 · 所有玩家都能看到这里的话', ui.w / 2, 22, '#A0A0A0');
      var top = 34, bottom = ui.h - 48, rowH = 22;
      var maxRows = Math.max(1, Math.floor((bottom - top) / rowH));
      this.maxRows = maxRows;
      var maxScroll = Math.max(0, this.msgs.length - maxRows);
      if (this.scroll > maxScroll) this.scroll = maxScroll;
      if (this.scroll < 0) this.scroll = 0;
      // scroll = 0 看最新消息；往上翻时窗口往前挪
      var end = Math.max(0, this.msgs.length - this.scroll);
      var start = Math.max(0, end - maxRows);
      var list = this.msgs.slice(start, end);
      this._rows = [];
      if (this.loading) { Font.center(c, '正在进入世界大厅…', ui.w / 2, ui.h / 2, '#A0A0A0'); return; }
      if (!list.length) Font.center(c, '还没有人说话，来打个招呼吧！', ui.w / 2, ui.h / 2, '#A0A0A0');
      if (maxScroll > 0) {
        var hint = this.scroll > 0 ? ('↑ 正在看历史消息（还有 ' + (this.scroll) + ' 条更新）') : ('共 ' + this.msgs.length + ' 条 · 滚轮 / 拖动 / 点 ↑ 看更早');
        Font.center(c, fitText(hint, W - 8), ui.w / 2, 28, this.scroll > 0 ? '#FFD24A' : '#707070');
      }
      for (var i = 0; i < list.length; i++) {
        var m = list[i], ry = top + i * rowH;
        drawHead(c, m.head || '', m.name, x, ry, 16);
        this._rows.push({ x: x, y: ry, w: 16, h: 16, m: m });
        var self_msg = m.name === me().name;
        Font.draw(c, fitText(String(m.name || '玩家'), 84), x + 20, ry + 1, self_msg ? '#FFD24A' : '#7FD8FF');
        Font.draw(c, fitText(String(m.text || ''), W - 110), x + 108, ry + 1, '#FFFFFF');
      }
      this.drawFields(ui);
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), ui.w / 2, ui.h - 54, '#FF8080');
    }
  }
  window.LobbyScreen = LobbyScreen;
  window.PersonCardScreen = PersonCardScreen;

  // 主菜单左上角「世界大厅」入口
  if (typeof TitleScreen !== 'undefined' && TitleScreen.prototype && TitleScreen.prototype.layout) {
    var tlayLobby = TitleScreen.prototype.layout;
    TitleScreen.prototype.layout = function () {
      var r = tlayLobby.call(this);
      try {
        if (!this.widgets.some(function (w) { return w && w.label === '世界大厅'; })) {
          var self = this;
          this.widgets.push({ x: 4, y: 46, w: 84, h: 18, gold: true, label: '世界大厅', tip: ['所有玩家一起聊天的公共频道'], onClick: function () { self.game.ui.hideInput(); self.game.ui.open(new LobbyScreen(self.game, self)); } });
        }
      } catch (e) {}
      return r;
    };
  }

  // ------------------------------------------------------------------ 好友：按 B站 昵称搜索加好友
  if (window.FriendsScreen && window.FriendsScreen.prototype) {
    var FS = window.FriendsScreen.prototype;
    FS.focusInput = function () {
      var u = this.game.ui, r = this.inputRect, self = this;
      this.focusOn = true;
      u.showInput(r.x + 4, r.y + 4, r.w - 8, 12, this.inputCode || '', function () { self.addFriend(); }, {
        onInput: function (v) { self.inputCode = String(v || '').slice(0, 24); },
        onEsc: function () { self.back(); },
        max: 24
      });
    };
    FS.addFriend = function () {
      if (this.busy) return;
      var self = this, q = String(this.inputCode || '').trim();
      if (!q) return;
      this.busy = true; this.note = '正在搜索…'; this.layout();
      api('/api/friends/search', { openId: this.me.openId, name: this.me.name, q: q }).then(function (d) {
        var res = d.results || [];
        self._sr = res;
        self.busy = false;
        var up = q.toUpperCase();
        var exact = null;
        for (var i = 0; i < res.length; i++) if (res[i].code === up) exact = res[i];
        if (/^[A-Z0-9]{6,12}$/.test(up) && (exact || /^[0-9A-F]{8}$/.test(up))) { self.inputCode = up; self.addByCode(up); return; }
        self.note = res.length ? ('找到 ' + res.length + ' 个玩家，点「加好友」') : '没找到这个昵称的玩家（对方要先在本游戏里进过世界大厅或好友界面）';
        if (self.game.ui.screen === self) self.layout();
      }, function (e) {
        self.busy = false; self.note = '搜索失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    };
    FS.addByCode = function (code) {
      var self = this;
      if (this.busy) return;
      this.busy = true; this.note = '正在添加…'; this.layout();
      api('/api/friends/add', { openId: this.me.openId, name: this.me.name, code: code }).then(function (d) {
        self.friends = d.friends || self.friends;
        self.invites = d.invites || self.invites;
        self.requests = d.requests || self.requests;
        self.sent = d.sent || self.sent;
        var who = (d.friend && d.friend.name) || code;
        self.note = d.already ? ('你们已经是好友：' + who) : d.pending ? ('好友申请已发给 ' + who + '，等对方同意') : ('已经加上 ' + who);
        self.inputCode = ''; self._sr = [];
        try { self.game.ui.hideInput(); } catch (e) {}
        self.focusOn = false;
      }, function (e) { self.note = '添加失败：' + (e && e.message || e); }).then(function () {
        self.busy = false; if (self.game.ui.screen === self) self.layout();
      });
    };
    var fsDraw = FS.draw;
    FS.draw = function (ui) {
      fsDraw.call(this, ui);
      var res = this._sr || [];
      if (!res.length) return;
      var x = this.x, W = this.W, y = 58, n = Math.min(res.length, 5);
      ui.ctx.fillStyle = 'rgba(0,0,0,0.88)';
      ui.ctx.fillRect(x - 2, y - 4, W + 4, n * 24 + 8);
      this._srBtns = [];
      for (var i = 0; i < n; i++) {
        var r = res[i], ry = y + i * 24;
        drawHead(ui.ctx, r.head || '', r.name, x + 2, ry + 3, 16);
        Font.draw(ui.ctx, fitText(String(r.name || '玩家') + (r.online ? ' · 在线' : ' · 离线'), W - 80), x + 22, ry + 7, r.online ? '#FFFFFF' : '#B0B0B0');
        var b = { x: x + W - 56, y: ry + 2, w: 52, h: 18, label: '加好友', gold: true, onClick: (function (rr) { return function () { this.addByCode(rr.code); }; })(r).bind(this) };
        this._srBtns.push(b);
        ui.button(b);
      }
    };
    var fsMD = FS.mouseDown;
    FS.mouseDown = function (ui, mx, my, b) {
      if (b === 0 && this._srBtns) {
        for (var i = 0; i < this._srBtns.length; i++) {
          var w = this._srBtns[i];
          if (mx >= w.x && mx < w.x + w.w && my >= w.y && my < w.y + w.h) { w.onClick(); return; }
        }
      }
      fsMD.call(this, ui, mx, my, b);
    };
  }

  // ------------------------------------------------------------------ 登录引导（识别码）
  class LoginGateScreen extends FormScreen {
    constructor(game) {
      super(game, '登录 TinyMC Online');
      this.titleY = 20;
      this.code = '';
      this.note = '';
      this.noteColor = '#A0A0A0';
      this.busy = false;
      // 不在打开界面时自动弹 B站 授权框：由玩家点「B站 登录」后再请求授权，避免授权框超时后点「接受」无反应
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('code', cx - 124, hy - 14, 248, '识别码（在「TinyMC 通行证」Toy 授权后复制过来）', 400);
      this.widgets = [{
        x: cx - 124, y: hy + 16, w: 120, h: 20, gold: true, label: this.busy ? '…' : '用识别码登录',
        onClick: function () { self.login(); }
      }, {
        x: cx + 4, y: hy + 16, w: 120, h: 20, label: '去获取识别码',
        onClick: function () {
          try { window.open('https://www.bilibili.com/toy/tinymc-pass/index.html', '_blank', 'noopener'); } catch (e) {}
          self.note = '新页面里点「授权 B站 账号并获取识别码」→ 复制识别码 → 回来粘贴';
          self.noteColor = '#FFD24A';
        }
      }, {
        x: cx - 124, y: hy + 42, w: 248, h: 20, label: '离线游玩（先用默认名字）',
        onClick: function () { self.offline(); }
      }];
    }
    submit() { this.login(); }
    login() {
      var self = this;
      Promise.resolve().then(function () { return Account.useBiliCode(self.code); }).then(function () { self.enter(); }, function (e) { self.say((e && e.message) || '识别码不对', true); });
    }
    offline() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(new window.OfflineNameScreen(this.game)); }
    enter() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(new TitleScreen(this.game)); }
    drawExtra(ui) {
      this.drawFields(ui);
      Font.center(ui.ctx, '用 B站 昵称当玩家名（不能自己改名）', ui.w / 2, 44, '#FB7299');
      Font.center(ui.ctx, '① 点「去获取识别码」→ 在 B站 Toy 里授权并复制识别码', ui.w / 2, 62, '#A0A0A0');
      Font.center(ui.ctx, '② 粘贴到上面 → 点「用识别码登录」；或者点「离线游玩」', ui.w / 2, 78, '#A0A0A0');
    }
  }
  window.LoginGateScreen = LoginGateScreen;

  // ------------------------------------------------------------------ 启动钩子：未登录先弹登录引导；模组安装/重载后回到原来的界面
  var gateDone = false;
  setInterval(function () {
    try {
      if (typeof game === 'undefined' || !game || !game.ui || game.state !== 'title') return;
      if (!(game.ui.screen instanceof TitleScreen)) return;
      try {
        var res = null;
        try { res = sessionStorage.getItem('tmc-resume-mod'); sessionStorage.removeItem('tmc-resume-mod'); } catch (e) {}
        try {
          var lr = JSON.parse(localStorage.getItem('tmc-resume-mod-ls') || 'null');
          localStorage.removeItem('tmc-resume-mod-ls');
          if (!res && lr && lr.v && lr.t && Date.now() - lr.t < 90000) res = lr.v;
        } catch (e) {}
        if (res) {
          if (res === 'store' && window.ModStoreScreen) { game.ui.open(new window.ModStoreScreen(game, new TitleScreen(game))); return; }
          if (res === 'mine' && window.MyModsScreen) { game.ui.open(new window.MyModsScreen(game, new TitleScreen(game))); return; }
        }
      } catch (e) {}
      if (!gateDone) {
        gateDone = true;
        var bili = Account.data && Account.data.bili;
        var skip = '';
        try { skip = sessionStorage.getItem('tmc-gate-skip') || ''; } catch (e) {}
        // 通行证内嵌（?pass=1）：登录/离线账号由通行证父页面全权处理，不再弹自己的登录引导
        var inPass = false;
        try { inPass = typeof PassBridge !== 'undefined' && PassBridge.active; } catch (e) {}
        if (!bili && !skip && !inPass) game.ui.open(new LoginGateScreen(game));
      }
    } catch (e) {}
  }, 500);

  // ------------------------------------------------------------------ 房间语音（整间房一起讲话：走现有的 WebRTC 数据通道传音频帧）
  var Voice = window.TmVoice = {
    mic: false, listen: true, ctx: null, stream: null, proc: null, playCtx: null, queues: {},
    async ensureMic() {
      if (this.ctx) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('这个浏览器不支持麦克风');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      var AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      var src = this.ctx.createMediaStreamSource(this.stream);
      var proc = this.proc = this.ctx.createScriptProcessor(2048, 1, 1);
      var ratio = this.ctx.sampleRate / 16000, acc = [];
      var self = this;
      proc.onaudioprocess = function (ev) {
        if (!self.mic) return;
        var inp = ev.inputBuffer.getChannelData(0), out = [];
        for (var i = 0; i < inp.length; i += ratio) {
          var s = 0, n = 0, end = Math.min(inp.length, i + ratio);
          for (var j = i; j < end; j++) { s += inp[j]; n++; }
          out.push(s / Math.max(1, n));
        }
        for (var k = 0; k < out.length; k++) { var v = Math.max(-1, Math.min(1, out[k])); acc.push(v < 0 ? v * 0x8000 : v * 0x7fff); }
        while (acc.length >= 320) {
          var chunk = acc.splice(0, 320);
          var frame = new Uint8Array(1 + 640);
          frame[0] = 0x56;
          var dv = new DataView(frame.buffer);
          for (var q = 0; q < 320; q++) dv.setInt16(1 + q * 2, chunk[q] | 0, true);
          self.send(frame);
        }
      };
      src.connect(proc);
      proc.connect(this.ctx.destination);
    },
    send(frame) {
      var g = typeof game !== 'undefined' && game; if (!g) return;
      if (g.p2pHost) { g.p2pHost.peers.forEach(function (p) { try { if (p.link) p.link.send(frame); } catch (e) {} }); return; }
      if (g.p2pGuest && g.p2pGuest.link) { try { g.p2pGuest.link.send(frame); } catch (e) {} }
    },
    async toggleMic() {
      var g = typeof game !== 'undefined' && game;
      if (!g || !(g.p2pHost || g.p2pGuest)) { try { g.ui.message('开麦要在本地房间里用（进世界 → Esc → 开房间 或 加入朋友的房间）', '#FFD24A'); } catch (e) {} return; }
      if (!this.mic) {
        try { await this.ensureMic(); this.mic = true; try { g.ui.message('麦克风：已开启（房间里所有人都会听到）', '#55FF55'); } catch (e) {} }
        catch (e) { try { g.ui.message('打不开麦克风：' + (e && e.message || e), '#FF5555'); } catch (x) {} }
      } else { this.mic = false; try { g.ui.message('麦克风：已关闭', '#A0A0A0'); } catch (e) {} }
    },
    toggleListen() {
      this.listen = !this.listen;
      try {
        var g = typeof game !== 'undefined' && game;
        if (g && g.ui) g.ui.message('收听：' + (this.listen ? '已开启' : '已关闭（听不到别人的麦克风）'), '#A0A0A0');
      } catch (e) {}
    },
    play(frame, key) {
      if (!this.listen || frame.length < 3) return;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!this.playCtx) this.playCtx = new AC();
        if (this.playCtx.state === 'suspended') this.playCtx.resume();
        var n = (frame.length - 1) >> 1;
        var buf = this.playCtx.createBuffer(1, n, 16000);
        var ch = buf.getChannelData(0), dv = new DataView(frame.buffer, frame.byteOffset);
        for (var i = 0; i < n; i++) ch[i] = dv.getInt16(1 + i * 2, true) / 32768;
        var src = this.playCtx.createBufferSource();
        src.buffer = buf; src.connect(this.playCtx.destination);
        var now = this.playCtx.currentTime, t = Math.max(now + 0.02, this.queues[key] || 0);
        if (t > now + 0.6) t = now + 0.05;
        src.start(t);
        this.queues[key] = t + n / 16000;
      } catch (e) {}
    },
    hostFrame(p, frame) {
      this.play(frame, 'g' + p.id);
      var g = typeof game !== 'undefined' && game;
      if (g && g.p2pHost) g.p2pHost.peers.forEach(function (o) {
        if (o !== p && o.link) { try { o.link.send(frame); } catch (e) {} }
      });
    },
    guestFrame(frame) { this.play(frame, 'host'); }
  };
  (function hookVoiceFrames() {
    if (typeof LocalHost === 'undefined' || typeof LocalGuest === 'undefined') { setTimeout(hookVoiceFrames, 500); return; }
    if (LocalHost.prototype.__tmcVoiceHook) return;
    LocalHost.prototype.__tmcVoiceHook = true;
    var hOn = LocalHost.prototype.onMsg, gOn = LocalGuest.prototype.onMsg;
    LocalHost.prototype.onMsg = function (p, m) {
      if (m instanceof Uint8Array && m[0] === 0x56) { Voice.hostFrame(p, m); return; }
      return hOn.call(this, p, m);
    };
    LocalGuest.prototype.onMsg = function (m) {
      if (m instanceof Uint8Array && m[0] === 0x56) { Voice.guestFrame(m); return; }
      return gOn.call(this, m);
    };
  })();
  // HUD 左上角两个按钮：麦（开/关）、收听（开/关）
  (function hookVoiceHUD() {
    if (typeof UI === 'undefined' || !UI.prototype || !UI.prototype.drawHUD) { setTimeout(hookVoiceHUD, 500); return; }
    if (UI.prototype.__tmcVoiceHud) return;
    UI.prototype.__tmcVoiceHud = true;
    var oHud = UI.prototype.drawHUD;
    UI.prototype.drawHUD = function () {
      var r = oHud.apply(this, arguments);
      try {
        var g = this.game;
        if (!g || g.state !== 'play' || !(g.p2pHost || g.p2pGuest)) return r;
        var c = this.ctx;
        function box(x, on) {
          c.fillStyle = on ? 'rgba(20,60,20,0.75)' : 'rgba(0,0,0,0.55)';
          c.fillRect(x, 20, 14, 14);
          c.strokeStyle = on ? '#7FD87F' : 'rgba(200,200,200,0.6)';
          c.lineWidth = 1; c.strokeRect(x + 0.5, 20.5, 13, 13);
          if (!on) { c.strokeStyle = '#FF6666'; c.beginPath(); c.moveTo(x + 3, 23); c.lineTo(x + 11, 31); c.stroke(); }
        }
        // 麦克风
        box(2, Voice.mic);
        c.fillStyle = Voice.mic ? '#FFFFFF' : '#BBBBBB';
        c.fillRect(7, 23, 4, 6); c.fillRect(6, 29, 6, 1); c.fillRect(8, 30, 2, 2);
        // 收听（小喇叭）
        box(18, Voice.listen);
        c.fillStyle = Voice.listen ? '#FFFFFF' : '#BBBBBB';
        c.fillRect(21, 26, 2, 3); c.fillRect(20, 25, 1, 5);
        c.fillRect(23, 24, 1, 6); c.fillRect(24, 22, 1, 10);
      } catch (e) {}
      return r;
    };
    // 点击左上角的两个按钮（指针没锁定时：触屏 / 自由鼠标；锁定时按 Esc 到暂停界面里也能点）
    function hookCanvas() {
      var g = typeof game !== 'undefined' && game;
      if (!g || !g.canvas || g.canvas.__tmcVoiceClick) return;
      g.canvas.__tmcVoiceClick = true;
      function onDown(ev) {
        try {
          if (document.pointerLockElement === g.canvas) return;
          if (!(g.p2pHost || g.p2pGuest) || g.state !== 'play' || g.ui.screen) return;
          var r = g.canvas.getBoundingClientRect();
          var cx = (ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX),
            cy = (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY);
          var x = (cx - r.left) * g.ui.dpr / g.ui.scale, y = (cy - r.top) * g.ui.dpr / g.ui.scale;
          if (y >= 18 && y <= 36) {
            if (x >= 1 && x <= 17) { ev.preventDefault(); ev.stopImmediatePropagation(); Voice.toggleMic(); return; }
            if (x >= 17 && x <= 33) { ev.preventDefault(); ev.stopImmediatePropagation(); Voice.toggleListen(); return; }
          }
        } catch (e) {}
      }
      g.canvas.addEventListener('mousedown', onDown, true);
      g.canvas.addEventListener('touchstart', onDown, { capture: true, passive: false });
    }
    var iv = setInterval(hookCanvas, 800);
    setTimeout(function () { clearInterval(iv); }, 30000);
    hookCanvas();
  })();
  // 暂停菜单里也放这两个开关（鼠标被锁定时按 Esc 就能点）
  if (typeof PauseScreen !== 'undefined' && PauseScreen.prototype && PauseScreen.prototype.layout) {
    var pLay = PauseScreen.prototype.layout;
    PauseScreen.prototype.layout = function () {
      var r = pLay.call(this);
      try {
        var g = this.game;
        if (!(g.p2pHost || g.p2pGuest)) return r;
        var u = g.ui;
        this.widgets.push({
          x: 6, y: u.h - 30, w: 108, h: 18, gold: true, label: function () { return '麦克风：' + (Voice.mic ? '开' : '关'); },
          tip: ['房间里所有人都能听到（整间房一起讲话）'], onClick: function () { Voice.toggleMic(); }
        }, {
          x: 118, y: u.h - 30, w: 108, h: 18, label: function () { return '收听：' + (Voice.listen ? '开' : '关'); },
          tip: ['关掉后听不到别人的麦克风'], onClick: function () { Voice.toggleListen(); }
        });
      } catch (e) {}
      return r;
    };
  }

  // ------------------------------------------------------------------ 所有输入框：按住说话（语音转文字）
  (function hookSpeechButtons() {
    if (typeof UI === 'undefined' || !UI.prototype || !UI.prototype.showInput) { setTimeout(hookSpeechButtons, 500); return; }
    if (UI.prototype.__tmcSpeech) return;
    UI.prototype.__tmcSpeech = true;
    var P = UI.prototype, oShow = P.showInput, oHide = P.hideInput;
    var btn = null, rec = null, holding = false, baseValue = '', finalText = '', curUi = null;
    function ensure() {
      if (btn) return btn;
      btn = document.createElement('div');
      btn.id = 'tmc-mic-btn';
      btn.textContent = '🎤';
      btn.title = '按住说话（语音转文字）';
      btn.style.cssText = 'position:absolute;z-index:9999;display:none;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#fb7299;color:#fff;font-size:12px;line-height:22px;text-align:center;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:none;box-shadow:0 1px 4px rgba(0,0,0,.45)';
      var host = (curUi && curUi.input && curUi.input.parentNode) || document.body;
      host.appendChild(btn);
      btn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); startSpeech(); });
      btn.addEventListener('pointerup', function (ev) { ev.preventDefault(); stopSpeech(); });
      btn.addEventListener('pointercancel', function () { stopSpeech(); });
      btn.addEventListener('pointerleave', function () { if (holding) stopSpeech(); });
      btn.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
      return btn;
    }
    function startSpeech() {
      if (!curUi) return;
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { try { curUi.message && curUi.message('这个浏览器不支持语音识别（电脑版 Edge / Chrome 可以用）', '#FF8080'); } catch (e) {} return; }
      try {
        rec = new SR();
        rec.lang = 'zh-CN'; rec.interimResults = true; rec.continuous = true;
        var el = curUi.input;
        baseValue = el.value || ''; finalText = '';
        rec.onresult = function (ev) {
          var fin = '', interim = '';
          for (var i = 0; i < ev.results.length; i++) {
            var t = ev.results[i][0] ? ev.results[i][0].transcript : '';
            if (ev.results[i].isFinal) fin += t; else if (i >= ev.resultIndex) interim += t;
          }
          finalText = fin;
          el.value = (baseValue + fin + interim);
          if (el.maxLength > 0 && el.value.length > el.maxLength) el.value = el.value.slice(0, el.maxLength);
          if (el.oninput) el.oninput();
        };
        rec.onerror = function (e) {
          try { if (curUi && curUi.message && e && e.error && e.error !== 'no-speech' && e.error !== 'aborted') curUi.message('语音识别出错：' + e.error, '#FF8080'); } catch (x) {}
        };
        rec.onend = function () {
          if (holding) { try { rec.start(); } catch (e) {} }
          else if (btn) { btn.textContent = '🎤'; btn.style.background = '#fb7299'; }
        };
        holding = true; rec.start();
        btn.textContent = '●'; btn.style.background = '#e53935';
      } catch (e) { holding = false; }
    }
    function stopSpeech() {
      if (!holding && !rec) return;
      holding = false;
      if (rec) { try { rec.stop(); } catch (e) {} }
      rec = null;
      try { if (btn) { btn.textContent = '🎤'; btn.style.background = '#fb7299'; } } catch (e) {}
      try { if (curUi && curUi.input && curUi.input.oninput) curUi.input.oninput(); } catch (e) {}
    }
    function place(ui) {
      var b = ensure(), box = ui.inputBox;
      if (!box) { b.style.display = 'none'; return; }
      b.style.display = 'flex';
      b.style.left = Math.round((box.x + box.w) * (ui.scale / ui.dpr) - 24) + 'px';
      b.style.top = Math.round(box.y * (ui.scale / ui.dpr) + (box.h * (ui.scale / ui.dpr) - 22) / 2) + 'px';
    }
    P.showInput = function (x, y, w, h, value, onEnter, opts) {
      curUi = this;
      var r = oShow.apply(this, arguments);
      try { place(this); } catch (e) {}
      return r;
    };
    P.hideInput = function () {
      stopSpeech();
      try { if (btn) btn.style.display = 'none'; } catch (e) {}
      return oHide.apply(this, arguments);
    };
  })();
})();

// ===========================================================================
// 追加功能（第 4 批）：B站一键登录（弹窗拿授权→自动回传识别码→直接登录并展示/复制识别码）
// ===========================================================================
(function () {
  if (window.__TMC_FEATURES4__) return;
  window.__TMC_FEATURES4__ = true;
  function b64url(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  try {
    if (typeof Account !== 'undefined' && !Account.biliCode) {
      Account.biliCode = function () {
        try {
          var b = this.data && this.data.bili;
          if (!b || !b.nickname) return '';
          var tn = this.data.tokenName || '';
          if (!/^[A-Za-z0-9_]{3,16}$/.test(tn)) return '';
          return 'TM1.' + b64url(String(b.nickname).slice(0, 24)) + '.' + tn;
        } catch (e) { return ''; }
      };
    }
  } catch (e) {}

  // 识别码展示 / 复制界面
  class CodeResultScreen extends MenuScreen {
    constructor(game, onDone) {
      super(game, '我的识别码');
      this.onDone = onDone || null;
      this.titleY = 14;
      this.note = '';
      this.code = (typeof Account !== 'undefined' && Account.biliCode && Account.biliCode()) || '';
      this.layout();
      var self = this;
      if (typeof Account !== 'undefined' && Account.data && Account.data.bili && Account.ensureCode) {
        this.note = this.code ? '正在核对识别码…' : '正在生成 8 位识别码…';
        // 强制向服务器取这个账号的主识别码，避免本机缓存着早期生成的旧码、和通行证 Toy 显示的不一样
        Account.ensureCode(true).then(function (c) {
          if (c) { self.code = c; self.note = ''; }
          if (self.game.ui.screen === self) self.layout();
        }, function (e) {
          self.note = '生成 8 位识别码失败：' + ((e && e.message) || e);
          if (self.game.ui.screen === self) self.layout();
        });
      }
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, self = this;
      this.widgets = [{
        x: cx - 104, y: u.h - 44, w: 100, h: 20, gold: true, label: '复制识别码',
        onClick: function () { self.copy(); }
      }, {
        x: cx + 4, y: u.h - 44, w: 100, h: 20, label: '好的',
        onClick: function () { self.done(); }
      }];
    }
    copy() {
      var self = this;
      function done(ok) { self.note = ok ? '已复制识别码 ✓' : '复制失败：请长按/手动选中识别码复制'; if (self.game.ui.screen === self) self.layout(); }
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = self.code; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
          document.body.removeChild(ta); done(ok);
        } catch (e) { done(false); }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(this.code).then(function () { done(true); }, fallback);
        else fallback();
      } catch (e) { fallback(); }
    }
    done() {
      var cb = this.onDone;
      this.game.ui.open(new TitleScreen(this.game));
      if (cb) { try { cb(); } catch (e) {} }
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2;
      var b = typeof Account !== 'undefined' && Account.data && Account.data.bili;
      Font.center(c, '已登录：' + (b && b.nickname ? b.nickname : (Account.name || '')), cx, 40, '#FB7299');
      drawCard(c, cx - 150, 58, 300, 66, true);
      Font.center(c, '你的识别码：', cx, 62, '#FFD24A');
      var code = this.code || ((b && b.nickname) ? '正在生成 8 位识别码…' : '（还没有登录）');
      var lines = [];
      for (var i = 0; i < code.length; i += 32) lines.push(code.slice(i, i + 32));
      if (/^[A-Z0-9]{8}$/.test(code)) Font.center(c, code, cx, 78, '#9BE89B', 2, 1, true);
      else for (var k = 0; k < Math.min(lines.length, 4); k++) Font.center(c, lines[k], cx, 76 + k * 11, '#9BE89B');
      Font.center(c, '记下或点「复制识别码」保存：换设备/别的入口粘贴它就能登录', cx, 132, '#A0A0A0');
      Font.center(c, '同一个 B站 账号的识别码不变，里面没有密码', cx, 146, '#808080');
      if (this.note) Font.center(c, this.note, cx, 164, '#E8B830');
    }
  }
  window.CodeResultScreen = CodeResultScreen;

  function openBiliPopup() {
    try {
      var w = window.open('https://www.bilibili.com/toy/tinymc-pass/index.html', 'tmc_code_popup', 'width=520,height=680,menubar=no,toolbar=no,location=no,resizable=yes');
      return !!w;
    } catch (e) { return false; }
  }
  window.openBiliPopup = openBiliPopup;
  // ---- 页面内嵌 iframe 版：直接把识别码 Toy 嵌在游戏里（bilibili.com 域，保留浏览器登录态）----
  var EMB_ID = 'tmc-bili-emb';
  function closeBiliEmbed() {
    try { var old = document.getElementById(EMB_ID); if (old && old.parentNode) old.parentNode.removeChild(old); } catch (e) {}
  }
  function openBiliEmbed(returnScreen) {
    try {
      closeBiliEmbed();
      var d = document.createElement('div');
      d.id = EMB_ID;
      d.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#12101a;display:flex;flex-direction:column;';
      var bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:8px;padding:8px 10px;align-items:center;background:#1c1726;color:#fff;font:14px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;';
      var tip = document.createElement('span');
      tip.style.flex = '1';
      tip.textContent = '点下面页面里的「授权 B站 账号并获取识别码」，授权后会自动登录；也可以点右边「我点好了」';
      var mk = function (text, bg) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = text;
        b.style.cssText = 'font:inherit;font-weight:700;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;color:#fff;background:' + bg;
        return b;
      };
      var ok = mk('我点好了', '#fb7299');
      var cancel = mk('取消', '#3a3145');
      bar.appendChild(tip); bar.appendChild(ok); bar.appendChild(cancel);
      var fr = document.createElement('iframe');
      fr.id = 'tmc-bili-emb-frame';
      fr.src = 'https://www.bilibili.com/toy/tinymc-pass/index.html';
      fr.setAttribute('allow', 'clipboard-write; clipboard-read');
      fr.style.cssText = 'flex:1;width:100%;border:0;background:#12101a;';
      d.appendChild(bar); d.appendChild(fr);
      document.body.appendChild(d);
      ok.onclick = function () {
        var got = (typeof Account !== 'undefined' && Account.biliCode && Account.biliCode()) || '';
        if (got) { closeBiliEmbed(); try { game.ui.open(new CodeResultScreen(game)); } catch (e) {} }
        else { tip.textContent = '还没收到识别码：请先在下面点「授权 B站 账号并获取识别码」并点「接受」，显示出识别码后会自动登录'; tip.style.color = '#FF8080'; }
      };
      cancel.onclick = function () {
        closeBiliEmbed();
        try { if (returnScreen && game.ui.screen === returnScreen) returnScreen.layout(); } catch (e) {}
      };
    } catch (e) {}
  }
  window.openBiliEmbed = openBiliEmbed; window.closeBiliEmbed = closeBiliEmbed;

  // ---- 离线登录：必须自己想一个名字（不能用默认名字），不能云存档 ----
  class OfflineNameScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '离线登录');
      this.parent = parent || null;
      this.titleY = 20;
      this.playerName = '';
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('playerName', cx - 110, hy - 14, 220, '离线名字（3–16 位，英文字母 / 数字 / 下划线）', 16, function (v) { return v.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16); });
      this.widgets = [{
        x: cx - 110, y: hy + 14, w: 220, h: 20, gold: true, label: '开始离线游玩',
        onClick: function () { self.ok(); }
      }, {
        x: cx - 110, y: u.h - 30, w: 220, h: 20, label: '返回',
        onClick: function () { self.back(); }
      }];
    }
    submit() { this.ok(); }
    ok() {
      try {
        Account.setOfflineName(this.playerName);
      } catch (e) { this.say((e && e.message) || '名字不合格', true); return; }
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new TitleScreen(this.game));
    }
    back() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    drawExtra(ui) {
      this.drawFields(ui);
      Font.center(ui.ctx, '离线登录：自己想一个名字，不能用默认名字', ui.w / 2, 44, '#FFD24A');
      Font.center(ui.ctx, '离线登录不能使用云存档；以后可以用「识别码登录」换成 B站 昵称并开启云存档', ui.w / 2, 62, '#A0A0A0');
    }
  }
  window.OfflineNameScreen = OfflineNameScreen;
  // 弹窗里的识别码 Toy 授权后把识别码 postMessage 回来 → 自动登录 + 展示识别码
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'tinymc-code' || !d.code) return;
    Promise.resolve().then(function () { return Account.useBiliCode(String(d.code)); }).then(function () {
      try { closeBiliEmbed(); } catch (err3) {}
      try { if (typeof game !== 'undefined' && game && game.ui) game.ui.open(new CodeResultScreen(game)); } catch (err2) {}
    }, function () {});
  });

  // 登录引导界面：加「B站一键登录」
  if (window.LoginGateScreen && window.LoginGateScreen.prototype) {
    window.LoginGateScreen.prototype.layout = function () {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('code', cx - 124, hy - 14, 248, '识别码（点上面的按钮自动获取，或去 Toy 里复制）', 400);
      this.widgets = [{
        x: cx - 124, y: hy + 14, w: 248, h: 22, gold: true, label: 'B站一键登录（自动获取识别码）',
        onClick: function () {
          if (openBiliPopup()) { self.note = '在弹出的 B站 页面里点「授权」→ 会自动回传识别码并登录，窗口自己关掉'; self.noteColor = '#FFD24A'; }
          else { self.note = '弹窗被挡住了：允许弹窗，或用下面的「去获取识别码」'; self.noteColor = '#FF8080'; }
        }
      }, {
        x: cx - 124, y: hy + 42, w: 120, h: 20, label: this.busy ? '…' : '用识别码登录',
        onClick: function () { self.login(); }
      }, {
        x: cx + 4, y: hy + 42, w: 120, h: 20, label: '去获取识别码',
        onClick: function () {
          try { window.open('https://www.bilibili.com/toy/tinymc-pass/index.html', '_blank', 'noopener'); } catch (e) {}
          self.note = '新页面里点「授权 B站 账号并获取识别码」→ 复制识别码 → 回来粘贴';
          self.noteColor = '#FFD24A';
        }
      }, {
        x: cx - 124, y: hy + 68, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
        onClick: function () { self.offline(); }
      }];
      this.noteColor = this.noteColor || '#A0A0A0';
    };
  }

  // 「识别码登录」界面：加「B站一键获取」按钮
  if (typeof LoginScreen !== 'undefined' && LoginScreen.prototype && LoginScreen.prototype.layout) {
    var lLay = LoginScreen.prototype.layout;
    LoginScreen.prototype.layout = function () {
      var r = lLay.call(this);
      try {
        var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
        var b = this.widgets.find(function (w) { return w && w.label === '用识别码登录'; });
        if (b) { b.x = cx - 104; b.w = 100; }
        if (!this.widgets.some(function (w) { return w && w.label === 'B站一键获取'; })) {
          this.widgets.push({
            x: cx + 4, y: hy + 6, w: 100, h: 20, gold: true, label: 'B站一键获取',
            onClick: function () {
              if (openBiliPopup()) self.say('在弹出的 B站 页面里点「授权」即可自动登录');
              else self.say('弹窗被挡住了，允许弹窗再试', true);
            }
          });
        }
      } catch (e) {}
      return r;
    };
  }

  // 账号界面：加「我的识别码…」
  if (typeof AccountScreen !== 'undefined' && AccountScreen.prototype && AccountScreen.prototype.layout) {
    var aLay = AccountScreen.prototype.layout;
    AccountScreen.prototype.layout = function () {
      var r = aLay.call(this);
      try {
        var u = this.game.ui, self = this;
        if (!this.widgets.some(function (w) { return w && w.label === '我的识别码…'; })) {
          this.widgets.push({
            x: 6, y: u.h - 30, w: 110, h: 18, label: '我的识别码…',
            onClick: function () {
              if (!Account.data || !Account.data.bili) { self.msg = '还没有登录：先用 B站 登录或识别码登录一次'; self.layout(); return; }
              self.game.ui.open(new CodeResultScreen(self.game));
            }
          });
          var cloudBtn = this.widgets.find(function (w) { return w && w.label === '云端存档…'; });
          if (cloudBtn && !cloudBtn.__tmcGuarded) {
            var origClick = cloudBtn.onClick;
            cloudBtn.__tmcGuarded = true;
            cloudBtn.onClick = function () {
              if (!Account.biliLoggedIn) { self.msg = '离线登录不能用云存档：请先用「用识别码登录…」或 B站 一键登录'; self.layout(); return; }
              origClick();
            };
          }
        }
      } catch (e) {}
      return r;
    };
  }
})();

// ===========================================================================
// 追加功能（第 5 批）：登录引导改造
//   - 不在 bilibili.com（自建壳 / 普通网页）：直接输入 B站 用户名 → 本地算出识别码并登录
//   - 在 bilibili.com 官方 Toy 里（父页面会应答 toy-sdk-rpc 的 hello）：B站 登录（SDK 授权）或 离线登录
// ===========================================================================
(function () {
  if (window.__TMC_FEATURES5__) return;
  window.__TMC_FEATURES5__ = true;
  if (!window.LoginGateScreen || !window.LoginGateScreen.prototype) return;
  var G = window.LoginGateScreen.prototype;
  G._initEnv = function () {
    var self = this;
    if (this._env) return;
    this._env = 'probing';
    var done = false;
    function onMsg(e) {
      var d = e && e.data;
      if (d && d.ns === 'toy-sdk-rpc' && d.type === 'hello') ok();
    }
    function ok() {
      if (done) return;
      done = true;
      self._env = 'toy';
      try { window.removeEventListener('message', onMsg); } catch (e) {}
      try { self.layout(); } catch (e) {}
    }
    window.addEventListener('message', onMsg);
    try { window.parent.postMessage({ ns: 'toy-sdk-rpc', type: 'ready' }, '*'); } catch (e) {}
    setTimeout(function () {
      if (done) return;
      done = true;
      try { window.removeEventListener('message', onMsg); } catch (e) {}
      self._env = 'web';
      try { self.layout(); } catch (e) {}
    }, 1300);
  };
  G.nameLogin = function () {
    var self = this;
    var name = String(this.gateName || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!name.length) { this.say('先输入你的 B站 用户名', true); return; }
    Promise.resolve().then(function () { return Account.nameCodeLogin(name); }).then(function () {
      try { self.game.ui.hideInput(); } catch (e) {}
      self.game.ui.open(new window.CodeResultScreen(self.game));
    }, function (e) { self.say((e && e.message) || '生成失败', true); });
  };
  G.toyLogin = function () {
    var self = this;
    if (typeof Toy === 'undefined' || !Toy || typeof Toy.profile !== 'function') { this.say('当前不在 B站 Toy 页面里', true); return; }
    this.say('正在等待 B站 授权：请在弹出的授权框里先勾选「我已阅读并同意…」，再点「接受」');
    var pr = null;
    try { pr = Toy.profile(); } catch (e) {}
    if (!pr) { this.say('B站 登录不可用', true); return; }
    if (pr.catch) pr.catch(function () {});
    pr.then(function (p) {
      if (!p || !p.nickname) throw new Error('没有拿到 B站 昵称');
      Account.useBiliProfile(p);
      var ask = (Account.ensureCode ? Account.ensureCode().catch(function () {}) : Promise.resolve());
      return ask.then(function () {
        try { self.game.ui.hideInput(); } catch (e) {}
        self.game.ui.open(new window.CodeResultScreen(self.game));
      });
    }, function (e) {
      self.say('B站 登录没有完成：' + ((typeof ToyError !== 'undefined' && e instanceof ToyError) ? Toy.explain(e) : ((e && e.message) || e)), true);
      try { if (typeof game !== 'undefined' && game && game.ui.screen === self) self.layout(); } catch (x) {}
    });
  };
  G.layout = function () {
    this._initEnv();
    var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
    this.fields = {};
    this.noteColor = this.noteColor || '#A0A0A0';
    if (this._env === 'probing') {
      this.widgets = [];
      return;
    }
    if (this._env === 'toy') {
      // 在 bilibili.com 官方 Toy 里：B站 登录 或 离线登录
      this.widgets = [{
        x: cx - 124, y: hy - 10, w: 248, h: 22, gold: true, label: 'B站 登录（授权后用 B站 昵称）',
        onClick: function () { self.toyLogin(); }
      }, {
        x: cx - 124, y: hy + 18, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
        onClick: function () { self.offline(); }
      }, {
        x: cx - 124, y: hy + 46, w: 248, h: 20, label: '用识别码登录（SDK 授权失败时备用）',
        onClick: function () {
          try {
            self.game.ui.open(new LoginScreen(self.game, function () { self.enter(); }, function () { self.game.ui.open(self); }));
          } catch (e) {}
        }
      }];
      return;
    }
    // 不在 bilibili.com 里：输入 B站 用户名 → 生成识别码并登录
    this.addField('gateName', cx - 124, hy - 26, 248, 'B站 用户名（输入后自动生成识别码并登录，玩家名就是它）', 32, function (v) { return v.slice(0, 16); });
    this.widgets = [{
      x: cx - 124, y: hy + 2, w: 248, h: 22, gold: true, label: '生成识别码并登录',
      onClick: function () { self.nameLogin(); }
    }, {
      x: cx - 124, y: hy + 30, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
      onClick: function () { self.offline(); }
    }];
  };
  G.submit = function () {
    if (this._env === 'web') this.nameLogin();
  };
  G.drawExtra = function (ui) {
    if (this._env === 'web') this.drawFields(ui);
    var cx = ui.w / 2;
    if (this._env === 'toy') {
      Font.center(ui.ctx, '当前在 B站 Toy 里：可以直接 B站 登录（授权后自动用 B站 昵称并生成识别码）', cx, 44, '#FB7299');
      Font.center(ui.ctx, '也可以选择离线登录（自己想一个名字，不能用云存档）', cx, 62, '#A0A0A0');
    } else if (this._env === 'web') {
      Font.center(ui.ctx, '输入你的 B站 用户名 → 自动生成 8 位识别码并直接登录（玩家名 = 你输入的名字）', cx, 44, '#FB7299');
      Font.center(ui.ctx, '登录后会显示你的 8 位识别码，记下或复制它，换设备粘贴「用识别码登录」也能登', cx, 62, '#A0A0A0');
    }
  };

  // 识别码登录界面：去掉旧的「B站一键获取」弹窗按钮（网页里改用输入 B站 用户名）
  if (typeof LoginScreen !== 'undefined' && LoginScreen.prototype && LoginScreen.prototype.layout) {
    var lLay = LoginScreen.prototype.layout;
    LoginScreen.prototype.layout = function () {
      var r = lLay.call(this);
      try {
        this.widgets = (this.widgets || []).filter(function (w) { return !(w && w.label === 'B站一键获取'); });
        var b = this.widgets.find(function (w) { return w && w.label === '用识别码登录'; });
        if (b) { var cx = this.game.ui.w / 2; b.x = cx - 100; b.w = 200; }
      } catch (e) {}
      return r;
    };
  }
})();
// ===========================================================================
// 追加功能（第 4 批）：B站一键登录（弹窗拿授权→自动回传识别码→直接登录并展示/复制识别码）
// ===========================================================================
(function () {
  if (window.__TMC_FEATURES4__) return;
  window.__TMC_FEATURES4__ = true;
  function b64url(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  try {
    if (typeof Account !== 'undefined' && !Account.biliCode) {
      Account.biliCode = function () {
        try {
          var b = this.data && this.data.bili;
          if (!b || !b.nickname) return '';
          var tn = this.data.tokenName || '';
          if (!/^[A-Za-z0-9_]{3,16}$/.test(tn)) return '';
          return 'TM1.' + b64url(String(b.nickname).slice(0, 24)) + '.' + tn;
        } catch (e) { return ''; }
      };
    }
  } catch (e) {}

  // 识别码展示 / 复制界面
  class CodeResultScreen extends MenuScreen {
    constructor(game, onDone) {
      super(game, '我的识别码');
      this.onDone = onDone || null;
      this.titleY = 14;
      this.note = '';
      this.code = (typeof Account !== 'undefined' && Account.biliCode && Account.biliCode()) || '';
      this.layout();
      var self = this;
      if (typeof Account !== 'undefined' && Account.data && Account.data.bili && Account.ensureCode) {
        this.note = this.code ? '正在核对识别码…' : '正在生成 8 位识别码…';
        // 强制向服务器取这个账号的主识别码，避免本机缓存着早期生成的旧码、和通行证 Toy 显示的不一样
        Account.ensureCode(true).then(function (c) {
          if (c) { self.code = c; self.note = ''; }
          if (self.game.ui.screen === self) self.layout();
        }, function (e) {
          self.note = '生成 8 位识别码失败：' + ((e && e.message) || e);
          if (self.game.ui.screen === self) self.layout();
        });
      }
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, self = this;
      this.widgets = [{
        x: cx - 104, y: u.h - 44, w: 100, h: 20, gold: true, label: '复制识别码',
        onClick: function () { self.copy(); }
      }, {
        x: cx + 4, y: u.h - 44, w: 100, h: 20, label: '好的',
        onClick: function () { self.done(); }
      }];
    }
    copy() {
      var self = this;
      function done(ok) { self.note = ok ? '已复制识别码 ✓' : '复制失败：请长按/手动选中识别码复制'; if (self.game.ui.screen === self) self.layout(); }
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = self.code; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
          document.body.removeChild(ta); done(ok);
        } catch (e) { done(false); }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(this.code).then(function () { done(true); }, fallback);
        else fallback();
      } catch (e) { fallback(); }
    }
    done() {
      var cb = this.onDone;
      this.game.ui.open(new TitleScreen(this.game));
      if (cb) { try { cb(); } catch (e) {} }
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2;
      var b = typeof Account !== 'undefined' && Account.data && Account.data.bili;
      Font.center(c, '已登录：' + (b && b.nickname ? b.nickname : (Account.name || '')), cx, 40, '#FB7299');
      drawCard(c, cx - 150, 58, 300, 66, true);
      Font.center(c, '你的识别码：', cx, 62, '#FFD24A');
      var code = this.code || ((b && b.nickname) ? '正在生成 8 位识别码…' : '（还没有登录）');
      var lines = [];
      for (var i = 0; i < code.length; i += 32) lines.push(code.slice(i, i + 32));
      if (/^[A-Z0-9]{8}$/.test(code)) Font.center(c, code, cx, 78, '#9BE89B', 2, 1, true);
      else for (var k = 0; k < Math.min(lines.length, 4); k++) Font.center(c, lines[k], cx, 76 + k * 11, '#9BE89B');
      Font.center(c, '记下或点「复制识别码」保存：换设备/别的入口粘贴它就能登录', cx, 132, '#A0A0A0');
      Font.center(c, '同一个 B站 账号的识别码不变，里面没有密码', cx, 146, '#808080');
      if (this.note) Font.center(c, this.note, cx, 164, '#E8B830');
    }
  }
  window.CodeResultScreen = CodeResultScreen;

  function openBiliPopup() {
    try {
      var w = window.open('https://www.bilibili.com/toy/tinymc-pass/index.html', 'tmc_code_popup', 'width=520,height=680,menubar=no,toolbar=no,location=no,resizable=yes');
      return !!w;
    } catch (e) { return false; }
  }
  window.openBiliPopup = openBiliPopup;
  // ---- 页面内嵌 iframe 版：直接把识别码 Toy 嵌在游戏里（bilibili.com 域，保留浏览器登录态）----
  var EMB_ID = 'tmc-bili-emb';
  function closeBiliEmbed() {
    try { var old = document.getElementById(EMB_ID); if (old && old.parentNode) old.parentNode.removeChild(old); } catch (e) {}
  }
  function openBiliEmbed(returnScreen) {
    try {
      closeBiliEmbed();
      var d = document.createElement('div');
      d.id = EMB_ID;
      d.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#12101a;display:flex;flex-direction:column;';
      var bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:8px;padding:8px 10px;align-items:center;background:#1c1726;color:#fff;font:14px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;';
      var tip = document.createElement('span');
      tip.style.flex = '1';
      tip.textContent = '点下面页面里的「授权 B站 账号并获取识别码」，授权后会自动登录；也可以点右边「我点好了」';
      var mk = function (text, bg) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = text;
        b.style.cssText = 'font:inherit;font-weight:700;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;color:#fff;background:' + bg;
        return b;
      };
      var ok = mk('我点好了', '#fb7299');
      var cancel = mk('取消', '#3a3145');
      bar.appendChild(tip); bar.appendChild(ok); bar.appendChild(cancel);
      var fr = document.createElement('iframe');
      fr.id = 'tmc-bili-emb-frame';
      fr.src = 'https://www.bilibili.com/toy/tinymc-pass/index.html';
      fr.setAttribute('allow', 'clipboard-write; clipboard-read');
      fr.style.cssText = 'flex:1;width:100%;border:0;background:#12101a;';
      d.appendChild(bar); d.appendChild(fr);
      document.body.appendChild(d);
      ok.onclick = function () {
        var got = (typeof Account !== 'undefined' && Account.biliCode && Account.biliCode()) || '';
        if (got) { closeBiliEmbed(); try { game.ui.open(new CodeResultScreen(game)); } catch (e) {} }
        else { tip.textContent = '还没收到识别码：请先在下面点「授权 B站 账号并获取识别码」并点「接受」，显示出识别码后会自动登录'; tip.style.color = '#FF8080'; }
      };
      cancel.onclick = function () {
        closeBiliEmbed();
        try { if (returnScreen && game.ui.screen === returnScreen) returnScreen.layout(); } catch (e) {}
      };
    } catch (e) {}
  }
  window.openBiliEmbed = openBiliEmbed; window.closeBiliEmbed = closeBiliEmbed;

  // ---- 离线登录：必须自己想一个名字（不能用默认名字），不能云存档 ----
  class OfflineNameScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '离线登录');
      this.parent = parent || null;
      this.titleY = 20;
      this.playerName = '';
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('playerName', cx - 110, hy - 14, 220, '离线名字（3–16 位，英文字母 / 数字 / 下划线）', 16, function (v) { return v.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16); });
      this.widgets = [{
        x: cx - 110, y: hy + 14, w: 220, h: 20, gold: true, label: '开始离线游玩',
        onClick: function () { self.ok(); }
      }, {
        x: cx - 110, y: u.h - 30, w: 220, h: 20, label: '返回',
        onClick: function () { self.back(); }
      }];
    }
    submit() { this.ok(); }
    ok() {
      try {
        Account.setOfflineName(this.playerName);
      } catch (e) { this.say((e && e.message) || '名字不合格', true); return; }
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new TitleScreen(this.game));
    }
    back() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    drawExtra(ui) {
      this.drawFields(ui);
      Font.center(ui.ctx, '离线登录：自己想一个名字，不能用默认名字', ui.w / 2, 44, '#FFD24A');
      Font.center(ui.ctx, '离线登录不能使用云存档；以后可以用「识别码登录」换成 B站 昵称并开启云存档', ui.w / 2, 62, '#A0A0A0');
    }
  }
  window.OfflineNameScreen = OfflineNameScreen;
  // 弹窗里的识别码 Toy 授权后把识别码 postMessage 回来 → 自动登录 + 展示识别码
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'tinymc-code' || !d.code) return;
    Promise.resolve().then(function () { return Account.useBiliCode(String(d.code)); }).then(function () {
      try { closeBiliEmbed(); } catch (err3) {}
      try { if (typeof game !== 'undefined' && game && game.ui) game.ui.open(new CodeResultScreen(game)); } catch (err2) {}
    }, function () {});
  });

  // 登录引导界面：加「B站一键登录」
  if (window.LoginGateScreen && window.LoginGateScreen.prototype) {
    window.LoginGateScreen.prototype.layout = function () {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('code', cx - 124, hy - 14, 248, '识别码（点上面的按钮自动获取，或去 Toy 里复制）', 400);
      this.widgets = [{
        x: cx - 124, y: hy + 14, w: 248, h: 22, gold: true, label: 'B站一键登录（自动获取识别码）',
        onClick: function () {
          if (openBiliPopup()) { self.note = '在弹出的 B站 页面里点「授权」→ 会自动回传识别码并登录，窗口自己关掉'; self.noteColor = '#FFD24A'; }
          else { self.note = '弹窗被挡住了：允许弹窗，或用下面的「去获取识别码」'; self.noteColor = '#FF8080'; }
        }
      }, {
        x: cx - 124, y: hy + 42, w: 120, h: 20, label: this.busy ? '…' : '用识别码登录',
        onClick: function () { self.login(); }
      }, {
        x: cx + 4, y: hy + 42, w: 120, h: 20, label: '去获取识别码',
        onClick: function () {
          try { window.open('https://www.bilibili.com/toy/tinymc-pass/index.html', '_blank', 'noopener'); } catch (e) {}
          self.note = '新页面里点「授权 B站 账号并获取识别码」→ 复制识别码 → 回来粘贴';
          self.noteColor = '#FFD24A';
        }
      }, {
        x: cx - 124, y: hy + 68, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
        onClick: function () { self.offline(); }
      }];
      this.noteColor = this.noteColor || '#A0A0A0';
    };
  }

  // 「识别码登录」界面：加「B站一键获取」按钮
  if (typeof LoginScreen !== 'undefined' && LoginScreen.prototype && LoginScreen.prototype.layout) {
    var lLay = LoginScreen.prototype.layout;
    LoginScreen.prototype.layout = function () {
      var r = lLay.call(this);
      try {
        var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
        var b = this.widgets.find(function (w) { return w && w.label === '用识别码登录'; });
        if (b) { b.x = cx - 104; b.w = 100; }
        if (!this.widgets.some(function (w) { return w && w.label === 'B站一键获取'; })) {
          this.widgets.push({
            x: cx + 4, y: hy + 6, w: 100, h: 20, gold: true, label: 'B站一键获取',
            onClick: function () {
              if (openBiliPopup()) self.say('在弹出的 B站 页面里点「授权」即可自动登录');
              else self.say('弹窗被挡住了，允许弹窗再试', true);
            }
          });
        }
      } catch (e) {}
      return r;
    };
  }

  // 账号界面：加「我的识别码…」
  if (typeof AccountScreen !== 'undefined' && AccountScreen.prototype && AccountScreen.prototype.layout) {
    var aLay = AccountScreen.prototype.layout;
    AccountScreen.prototype.layout = function () {
      var r = aLay.call(this);
      try {
        var u = this.game.ui, self = this;
        if (!this.widgets.some(function (w) { return w && w.label === '我的识别码…'; })) {
          this.widgets.push({
            x: 6, y: u.h - 30, w: 110, h: 18, label: '我的识别码…',
            onClick: function () {
              if (!Account.data || !Account.data.bili) { self.msg = '还没有登录：先用 B站 登录或识别码登录一次'; self.layout(); return; }
              self.game.ui.open(new CodeResultScreen(self.game));
            }
          });
          var cloudBtn = this.widgets.find(function (w) { return w && w.label === '云端存档…'; });
          if (cloudBtn && !cloudBtn.__tmcGuarded) {
            var origClick = cloudBtn.onClick;
            cloudBtn.__tmcGuarded = true;
            cloudBtn.onClick = function () {
              if (!Account.biliLoggedIn) { self.msg = '离线登录不能用云存档：请先用「用识别码登录…」或 B站 一键登录'; self.layout(); return; }
              origClick();
            };
          }
        }
      } catch (e) {}
      return r;
    };
  }
})();

// ===========================================================================
// 追加功能（第 5 批）：登录引导改造
//   - 不在 bilibili.com（自建壳 / 普通网页）：直接输入 B站 用户名 → 本地算出识别码并登录
//   - 在 bilibili.com 官方 Toy 里（父页面会应答 toy-sdk-rpc 的 hello）：B站 登录（SDK 授权）或 离线登录
// ===========================================================================
(function () {
  if (window.__TMC_FEATURES5__) return;
  window.__TMC_FEATURES5__ = true;
  if (!window.LoginGateScreen || !window.LoginGateScreen.prototype) return;
  var G = window.LoginGateScreen.prototype;
  G._initEnv = function () {
    var self = this;
    if (this._env) return;
    this._env = 'probing';
    var done = false;
    function onMsg(e) {
      var d = e && e.data;
      if (d && d.ns === 'toy-sdk-rpc' && d.type === 'hello') ok();
    }
    function ok() {
      if (done) return;
      done = true;
      self._env = 'toy';
      try { window.removeEventListener('message', onMsg); } catch (e) {}
      try { self.layout(); } catch (e) {}
    }
    window.addEventListener('message', onMsg);
    try { window.parent.postMessage({ ns: 'toy-sdk-rpc', type: 'ready' }, '*'); } catch (e) {}
    setTimeout(function () {
      if (done) return;
      done = true;
      try { window.removeEventListener('message', onMsg); } catch (e) {}
      self._env = 'web';
      try { self.layout(); } catch (e) {}
    }, 1300);
  };
  G.nameLogin = function () {
    var self = this;
    var name = String(this.gateName || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!name.length) { this.say('先输入你的 B站 用户名', true); return; }
    Promise.resolve().then(function () { return Account.nameCodeLogin(name); }).then(function () {
      try { self.game.ui.hideInput(); } catch (e) {}
      self.game.ui.open(new window.CodeResultScreen(self.game));
    }, function (e) { self.say((e && e.message) || '生成失败', true); });
  };
  G.toyLogin = function () {
    var self = this;
    if (typeof Toy === 'undefined' || !Toy || typeof Toy.profile !== 'function') { this.say('当前不在 B站 Toy 页面里', true); return; }
    this.say('正在等待 B站 授权：请在弹出的授权框里先勾选「我已阅读并同意…」，再点「接受」');
    var pr = null;
    try { pr = Toy.profile(); } catch (e) {}
    if (!pr) { this.say('B站 登录不可用', true); return; }
    if (pr.catch) pr.catch(function () {});
    pr.then(function (p) {
      if (!p || !p.nickname) throw new Error('没有拿到 B站 昵称');
      Account.useBiliProfile(p);
      var ask = (Account.ensureCode ? Account.ensureCode().catch(function () {}) : Promise.resolve());
      return ask.then(function () {
        try { self.game.ui.hideInput(); } catch (e) {}
        self.game.ui.open(new window.CodeResultScreen(self.game));
      });
    }, function (e) {
      self.say('B站 登录没有完成：' + ((typeof ToyError !== 'undefined' && e instanceof ToyError) ? Toy.explain(e) : ((e && e.message) || e)), true);
      try { if (typeof game !== 'undefined' && game && game.ui.screen === self) self.layout(); } catch (x) {}
    });
  };
  G.layout = function () {
    this._initEnv();
    var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
    this.fields = {};
    this.noteColor = this.noteColor || '#A0A0A0';
    if (this._env === 'probing') {
      this.widgets = [];
      return;
    }
    if (this._env === 'toy') {
      // 在 bilibili.com 官方 Toy 里：B站 登录 或 离线登录
      this.widgets = [{
        x: cx - 124, y: hy - 10, w: 248, h: 22, gold: true, label: 'B站 登录（授权后用 B站 昵称）',
        onClick: function () { self.toyLogin(); }
      }, {
        x: cx - 124, y: hy + 18, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
        onClick: function () { self.offline(); }
      }, {
        x: cx - 124, y: hy + 46, w: 248, h: 20, label: '用识别码登录（SDK 授权失败时备用）',
        onClick: function () {
          try {
            self.game.ui.open(new LoginScreen(self.game, function () { self.enter(); }, function () { self.game.ui.open(self); }));
          } catch (e) {}
        }
      }];
      return;
    }
    // 不在 bilibili.com 里：输入 B站 用户名 → 生成识别码并登录
    this.addField('gateName', cx - 124, hy - 26, 248, 'B站 用户名（输入后自动生成识别码并登录，玩家名就是它）', 32, function (v) { return v.slice(0, 16); });
    this.widgets = [{
      x: cx - 124, y: hy + 2, w: 248, h: 22, gold: true, label: '生成识别码并登录',
      onClick: function () { self.nameLogin(); }
    }, {
      x: cx - 124, y: hy + 30, w: 248, h: 20, label: '离线登录（自己起个名字，无云存档）',
      onClick: function () { self.offline(); }
    }];
  };
  G.submit = function () {
    if (this._env === 'web') this.nameLogin();
  };
  G.drawExtra = function (ui) {
    if (this._env === 'web') this.drawFields(ui);
    var cx = ui.w / 2;
    if (this._env === 'toy') {
      Font.center(ui.ctx, '当前在 B站 Toy 里：可以直接 B站 登录（授权后自动用 B站 昵称并生成识别码）', cx, 44, '#FB7299');
      Font.center(ui.ctx, '也可以选择离线登录（自己想一个名字，不能用云存档）', cx, 62, '#A0A0A0');
    } else if (this._env === 'web') {
      Font.center(ui.ctx, '输入你的 B站 用户名 → 自动生成 8 位识别码并直接登录（玩家名 = 你输入的名字）', cx, 44, '#FB7299');
      Font.center(ui.ctx, '登录后会显示你的 8 位识别码，记下或复制它，换设备粘贴「用识别码登录」也能登', cx, 62, '#A0A0A0');
    }
  };

  // 识别码登录界面：去掉旧的「B站一键获取」弹窗按钮（网页里改用输入 B站 用户名）
  if (typeof LoginScreen !== 'undefined' && LoginScreen.prototype && LoginScreen.prototype.layout) {
    var lLay = LoginScreen.prototype.layout;
    LoginScreen.prototype.layout = function () {
      var r = lLay.call(this);
      try {
        this.widgets = (this.widgets || []).filter(function (w) { return !(w && w.label === 'B站一键获取'); });
        var b = this.widgets.find(function (w) { return w && w.label === '用识别码登录'; });
        if (b) { var cx = this.game.ui.w / 2; b.x = cx - 100; b.w = 200; }
      } catch (e) {}
      return r;
    };
  }
})();


// ================= 活动中心（14 天签到 / 每日任务 / 累计奖励 / LittleSkin / 猫猫激战） =================
(function () {
  'use strict';
  function cu() { return (typeof RoomService !== 'undefined' && RoomService.base()) || ''; }
  function fmtMin(sec) { sec = sec | 0; const m = Math.floor(sec / 60), s = sec % 60; return m > 0 ? (m + ' 分 ' + s + ' 秒') : (s + ' 秒'); }
  function applyStatus(s) {
    if (!s || !s.ok) return;
    window.__tmcEventStatus = s;
    try {
      if (typeof Account !== 'undefined' && Account.data) {
        var curOwn = Array.isArray(Account.data.owned) ? Account.data.owned : [];
        var srvOwn = Array.isArray(s.extras) ? s.extras : [];
        Account.data.owned = Array.from(new Set([].concat(curOwn, srvOwn)));
        Account.save();
      }
    } catch (e) {}
    try { if (typeof Companion !== 'undefined' && s.companion && Companion.load) Companion.load(); } catch (e) {}
  }
  const EC = window.__tmcEventCenter = {
    status: null, busy: false, lastBeat: 0,
    applyStatus: applyStatus,
    async refresh() {
      if (typeof Account === 'undefined' || !Account.data) return null;
      try { const s = await Account.api('/api/event/status', {}); applyStatus(s); return s; } catch (e) { return null; }
    },
    async beat() {
      const g = window.game;
      if (this.busy || !g || g.state !== 'play' || g.ui.screen) return;
      if (typeof Account === 'undefined' || !Account.data) return;
      let mode = 'survival';
      if (window.__tmcPotatoActive) mode = 'catfight';
      else if (window.__tmcExternal && window.__tmcExternal.active && window.__tmcExternal.game === g) mode = 'server';
      else if (g.mode === 'creative') mode = 'creative';
      this.busy = true;
      try { const s = await Account.api('/api/event/heartbeat', { mode: mode, sec: 10 }); applyStatus(s); if (g.ui.screen && g.ui.screen instanceof ActivityScreen) g.ui.screen.layout(); } catch (e) {} finally { this.busy = false; }
    },
    tick() { const now = Date.now(); if (now - this.lastBeat < 9500) return; this.lastBeat = now; this.beat(); }
  };
  setInterval(function () { EC.tick(); }, 5000);
  setTimeout(function () { EC.refresh(); }, 2500);

  function openPotato(g) { if (window.__tmcOpenPotatoNative) window.__tmcOpenPotatoNative(g); }
  window.__tmcOpenPotato = function () { if (window.game) openPotato(window.game); };


  class ActivityScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '活动中心 · 猫猫虫的十四日之约', parent);
      this.pauses = false; this.titleY = 10; this.tab = 'sign';
      this.status = null; this.busy = false; this.msg = ''; this.msgColor = '#55FF55';
      this.skinItems = []; this.skinPage = 1; this.selTid = 0; this.selName = ''; this.selType = 'steve'; this.q = '';
      EC.refresh().then(s => { if (s) { this.status = s; if (this.game.ui.screen === this) this.layout(); } });
    }
    setStatus(s) { if (s && s.ok) { this.status = s; applyStatus(s); } }
    layout() {
      const u = this.game.ui, cx = u.w / 2, g = this.game, self = this;
      this.fields = {}; this.widgets = [];
      const tabs = [['sign', '每日签到'], ['tasks', '活动任务'], ['skins', 'LittleSkin 皮肤']];
      tabs.forEach(function (t, i) {
        self.widgets.push({ x: cx - 150 + i * 101, y: 24, w: 98, h: 18, label: t[1], gold: self.tab === t[0], onClick: function () { self.tab = t[0]; self.msg = ''; g.ui.hideInput(); self.layout(); if (self.tab === 'skins' && !self.skinItems.length) self.searchSkins('猫', 1); } });
      });
      const s = this.status;
      const bottomY = u.h - 28;
      if (this.tab === 'sign') {
        this.widgets.push({ x: cx - 150, y: bottomY, w: 96, h: 20, gold: true, label: () => this.busy ? '处理中…' : (s && s.signedToday ? '今日已签到' : '立即签到'), enabled: !this.busy && !!(s && s.canSign && !s.signedToday), tip: s ? (s.signedToday ? ['明天继续来累计连续签到'] : ['点击立即签到，活动从现在开始', '连续签到 14 天领猫猫头衔（猫刷怪蛋）']) : ['加载中'], onClick: () => this.sign() }, { x: cx - 50, y: bottomY, w: 100, h: 20, label: '🎄 冬日足迹签到', tip: ['打开 TinyMC 原版冬季签到界面「冬日足迹」', '雪夜极光 · 企鹅 · 雪坡礼盒，连续签到 14 天领奖励'], onClick: () => { try { if (typeof CheckinScreen !== 'undefined') g.ui.open(new CheckinScreen(g, this)); } catch (e) {} } }, { x: cx + 54, y: bottomY, w: 96, h: 20, label: '返回', onClick: () => this.back() });
      } else if (this.tab === 'tasks') {
        this.widgets.push({ x: cx - 100, y: bottomY, w: 98, h: 20, label: '刷新', onClick: () => this.reload() }, { x: cx + 2, y: bottomY, w: 98, h: 20, label: '返回', onClick: () => this.back() });
        if (s) s.miles.forEach(function (m, i) {
          const y = 114 + i * 20;
          self.widgets.push({ x: cx + 78, y: y, w: 66, h: 16, gold: !m.claimed && m.done, label: m.claimed ? '已领取' : (m.done ? '领取' : '未达成'), enabled: !m.claimed && m.done && !self.busy, onClick: function () { self.claimMile(m.key); } });
        });
        if (s) this.widgets.push({ x: cx + 78, y: 80, w: 66, h: 16, gold: !s.todayTask.claimed && s.todayTask.done, label: s.todayTask.claimed ? '已领取' : (s.todayTask.done ? '领宝箱' : '未完成'), enabled: !s.todayTask.claimed && s.todayTask.done && !this.busy, onClick: () => this.claimChest() });
      } else {
        this.addField('q', cx - 150, 58, 198, '搜索 LittleSkin 公开皮肤（留空搜「猫」）', 24, v => String(v || '').slice(0, 24));
        this.widgets.push({ x: cx + 52, y: 58, w: 46, h: 20, label: '搜索', gold: true, onClick: () => { this.q = String(this.q || ''); this.searchSkins(this.q || '猫', 1); } }, { x: cx + 102, y: 58, w: 48, h: 20, label: '换一批', onClick: () => this.searchSkins(this.q || '猫', this.skinPage + 1) });
        const startY = 104;
        for (let i = 0; i < 4; i++) {
          const it = this.skinItems[i]; if (!it) continue;
          const idx = i;
          this.widgets.push({ x: cx - 150, y: startY + i * 22, w: 196, h: 18, blue: this.selTid === it.tid, label: fitText('#' + it.tid + ' ' + it.name + (it.hd ? ' [HD]' : ''), 186), onClick: () => { this.selTid = it.tid; this.selName = it.name; this.selType = it.type; this.layout(); } });
          this.widgets.push({ x: cx + 50, y: startY + i * 22, w: 100, h: 18, label: fitText((it.type === 'alex' ? 'Alex' : 'Steve') + ' · ♥' + it.likes + ' · ' + (it.nickname || ''), 94), append: true, onClick: () => { this.selTid = it.tid; this.selName = it.name; this.selType = it.type; this.layout(); } });
        }
        this.widgets.push({ x: cx - 100, y: bottomY, w: 150, h: 20, gold: true, label: () => this.busy ? '领取中…' : ('领取并换上（券 ' + (s ? s.vouchers : 0) + ' 张）'), enabled: !this.busy && !!this.selTid && !!(s && s.vouchers > 0), onClick: () => this.claimSkin() }, { x: cx + 54, y: bottomY, w: 96, h: 20, label: '返回', onClick: () => this.back() });
      }
    }
    async reload() { try { const s = await Account.api('/api/event/status', {}); this.setStatus(s); } catch (e) { this.msg = e.message; this.msgColor = '#FF5555'; } this.layout(); }
    async sign() {
      if (this.busy) return; this.busy = true; this.layout();
      try {
        const r = await Account.api('/api/event/sign', {}); this.setStatus(r.status);
        if (r.ok) { this.msg = '签到成功！第 ' + r.reward.day + ' 天奖励：' + r.reward.name; this.msgColor = '#FFD24A'; } else { this.msg = r.error || '签到失败'; this.msgColor = '#FF5555'; }
      } catch (e) { this.msg = e.message; this.msgColor = '#FF5555'; }
      this.busy = false; this.layout();
    }
    async claimChest() {
      if (this.busy) return; this.busy = true; this.layout();
      try { const r = await Account.api('/api/event/chest', {}); this.setStatus(r.status); this.msg = r.ok ? '每日宝箱打开：LittleSkin 皮肤兑换券 +' + r.voucher : (r.error || '领取失败'); this.msgColor = r.ok ? '#FFD24A' : '#FF5555'; } catch (e) { this.msg = e.message; this.msgColor = '#FF5555'; }
      this.busy = false; this.layout();
    }
    async claimMile(key) {
      if (this.busy) return; this.busy = true; this.layout();
      try { const r = await Account.api('/api/event/mile', { key: key }); this.setStatus(r.status); this.msg = r.ok ? '累计奖励领取成功：LittleSkin 皮肤兑换券 +' + r.voucher : (r.error || '领取失败'); this.msgColor = r.ok ? '#FFD24A' : '#FF5555'; } catch (e) { this.msg = e.message; this.msgColor = '#FF5555'; }
      this.busy = false; this.layout();
    }
    async searchSkins(q, page) {
      if (this.busy) return; this.busy = true; this.msg = '正在搜索 LittleSkin 皮肤…'; this.msgColor = '#A0A0A0'; this.layout();
      try {
        const r = await Account.api('/api/littleskin/search', { q: q, page: page });
        this.skinItems = r.items || []; this.skinPage = r.page || page; this.selTid = 0; this.selName = ''; this.msg = this.skinItems.length ? '点一行选中，再点下方「领取并换上」' : '没搜到皮肤，换个关键词试试'; this.msgColor = '#55FF55';
      } catch (e) { this.skinItems = []; this.msg = '搜索失败：' + e.message; this.msgColor = '#FF5555'; }
      this.busy = false; this.layout();
    }
    async claimSkin() {
      if (this.busy || !this.selTid) return; this.busy = true; this.layout();
      try {
        const r = await Account.api('/api/event/claimskin', { tid: this.selTid, name: this.selName });
        if (!r.ok) throw new Error(r.error || '领取失败');
        this.setStatus(r.status);
        this.msg = '领取成功，正在下载 LittleSkin 皮肤…'; this.msgColor = '#7FE3FF'; this.layout();
        const resp = await fetch(cu() + '/api/littleskin/raw?tid=' + encodeURIComponent(this.selTid));
        if (!resp.ok) throw new Error('下载皮肤图片失败 HTTP ' + resp.status);
        const blob = await resp.blob();
        const file = new File([blob], (this.selName || ('littleskin_' + this.selTid)) + '.png', { type: 'image/png' });
        const up = await Skins.fromFile(file);
        await Account.update({ skin: { skin: up.id, slim: this.selType === 'alex' } });
        try { if (window.game && window.game.player && Skins.refresh) Skins.refresh(); } catch (e) {}
        this.msg = '已领取并换上 LittleSkin 皮肤：' + this.selName; this.msgColor = '#55FF55';
      } catch (e) { this.msg = '领取失败：' + e.message; this.msgColor = '#FF5555'; }
      this.busy = false; this.layout();
    }
    drawExtra(ui) {
      this.drawFields(ui);
      const c = ui.ctx, cx = ui.w / 2, u = ui, s = this.status;
      if (this.msg) Font.center(c, fitText(this.msg, u.w - 12), cx, u.h - 40, this.msgColor || '#FFFFFF');
      if (!s) { Font.center(c, '正在读取活动进度…', cx, 90, '#A0A0A0'); return; }
      if (this.tab === 'sign') {
        Font.center(c, fitText('连续签到 ' + s.streak + ' 天（最高 ' + s.bestStreak + ' 天）· 今日已玩 ' + fmtMin(s.secToday) + (s.signNeedSec > 0 ? ' / 签到需 ' + Math.round(s.signNeedSec / 6) / 10 + ' 分钟' : ' · 活动进行中，现在就能签到'), u.w - 8), cx, 50, '#FFD24A');
        Font.center(c, fitText('皮肤兑换券 ' + s.vouchers + ' 张 · 每天最多计入 ' + Math.round(s.dailyCap / 60) + ' 分钟', u.w - 8), cx, 62, '#7FE3FF');
        s.rewards.forEach(function (r, i) {
          const col = i < 7 ? 0 : 1, row = i % 7;
          const x = cx - 150 + col * 155, y = 80 + row * 15;
          const txt = '第' + r.day + '天 ' + fitText(r.name, 100);
          Font.draw(c, txt, x, y, r.claimed ? '#55FF55' : '#FFFFFF');
          if (r.claimed) Font.draw(c, '✓', x + 140, y, '#55FF55');
        });
        Font.center(c, fitText('连续签到第 13 天：LittleSkin 皮肤兑换券 ×2 · 第 14 天：猫猫头衔（猫刷怪蛋）', u.w - 8), cx, 188, '#AAAAAA');
      } else if (this.tab === 'tasks') {
        const t = s.todayTask;
        Font.draw(c, fitText('今日签到：' + (s.signNeedSec > 0 ? '今日游玩 ' + fmtMin(s.secToday) + ' / ' + Math.round(s.signNeedSec / 6) / 10 + ' 分钟' : '活动进行中，随时可签到') + (s.signedToday ? ' ✓' : ''), u.w - 12), 8, 50, s.signedToday ? '#55FF55' : '#FFFFFF');
        Font.draw(c, fitText('今日玩法：' + t.label + ' ' + t.sec + '/' + t.needSec + ' 秒' + (t.done ? ' ✓' : ''), u.w - 160), 8, 68, t.done ? '#55FF55' : '#FFD24A');
        Font.draw(c, fitText('活动累计游玩 ' + Math.floor(s.totalSec / 60) + ' 分钟 / 上限 ' + Math.round(s.actCap / 3600) + ' 小时 · 已游玩 ' + s.playDays + ' 天', u.w - 12), 8, 90, '#7FE3FF');
        Font.draw(c, '累计活动奖励（送 LittleSkin 皮肤兑换券）：', 8, 102, '#AAAAAA');
        s.miles.forEach(function (m, i) {
          const y = 114 + i * 20, cur = m.unit === 'sec' ? fmtMin(m.cur) + ' / ' + fmtMin(m.need) : m.cur + ' / ' + m.need + ' 天';
          Font.draw(c, fitText(m.label + '  ' + cur + '  (券×' + m.voucher + ')', u.w - 170), 8, y + 4, m.claimed ? '#55FF55' : (m.done ? '#FFD24A' : '#FFFFFF'));
        });
      } else {
        Font.center(c, fitText('皮肤兑换券：' + s.vouchers + ' 张 · 用券领取 LittleSkin 公开皮肤并自动换上（HD 会转 64×64）', u.w - 8), cx, 46, '#7FE3FF');
        if (!this.skinItems.length) Font.center(c, '点「搜索」或「换一批」浏览 LittleSkin 公开皮肤库', cx, 150, '#A0A0A0');
        Font.center(c, fitText('已拥有 LittleSkin 皮肤 ' + ((s.skins || []).length) + ' 张', u.w - 8), cx, 192, '#AAAAAA');
      }
    }
  }
  window.__tmcActivityScreen = ActivityScreen;

  function hookTitle() {
    if (typeof TitleScreen === 'undefined' || !TitleScreen.prototype || !TitleScreen.prototype.layout) { setTimeout(hookTitle, 300); return; }
    if (TitleScreen.prototype.layout.__tmcAct) return; TitleScreen.prototype.layout.__tmcAct = true;
    const old = TitleScreen.prototype.layout;
    TitleScreen.prototype.layout = function () {
      const r = old.apply(this, arguments), self = this, g = this.game;
      try {
        this.widgets.push({ x: 4, y: 68, w: 96, h: 18, gold: true, label: '活动中心 · 签到', tip: ['14 天连续签到：猫猫虫/新宠物/LittleSkin 券/猫猫头衔', '每日玩法任务、累计奖励、LittleSkin 皮肤兑换券'], onClick: function () { g.ui.hideInput(); g.ui.open(new ActivityScreen(g, self)); } });
      } catch (e) {}
      return r;
    };
  }
  hookTitle();
})();

/* ==========================================================================================
 * 猫猫激战 · TinyMC 内置中心（沿用猫猫激战原版的奶油 UI）
 *   - 玩法大厅：排位 / 匹配 / 组队 / 团队竞技 / 热区 / 爆破 / 搜打撤 / 训练靶场，点卡片直接内嵌进入
 *   - 枪皮管理：12 把枪 × 丰收节 / 晋升 / 猫爪 CORE / 落英缤纷 / 墨染 / 霜华 / 搜打撤涂装
 *     装备状态写在猫猫激战原版使用的 localStorage['potato_skins_sup']，进游戏立即生效
 *   - 皮肤与装饰：和 TinyMC 账号共用名字、皮肤、披风、帽子、宠物、前缀（mcjs-offline-account ↔ mcjs-account）
 * 静态文件与游戏本体：/catfight/index.html（自建服务器）；非联机服务走 /catfight-api 代理
 * ========================================================================================== */
(function () {
  if (window.__catFightHubReady) return;
  window.__catFightHubReady = true;

  function cfBase() {
    try { return (typeof RoomService !== 'undefined' && RoomService.base && RoomService.base()) || ''; } catch (e) { return ''; }
  }
  function cfApiBase() { return (cfBase() || '') + '/catfight-api'; }
  function cfGameBase() { return (cfBase() || '') + '/catfight/'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------------- 枪皮目录（取自猫猫激战原版 XZ / potato.js 的套装数据） ---------------- */
  var GUNS = ['pistol', 'revolver', 'smg', 'ar', 'rifle', 'sniper', 'shotgun', 'lmg', 'ak', 'mpistol', 'msmg', 'bullpup'];
  var GUN_CN = { pistol: '手枪', revolver: '左轮', smg: '冲锋枪', ar: '突击步枪', rifle: '栓动步枪', sniper: '狙击枪', shotgun: '霰弹枪', lmg: '轻机枪', ak: 'K 式步枪', mpistol: '冲锋手枪', msmg: '微型冲锋枪', bullpup: '无托步枪' };
  var TIER_CN = ['原木', '石头', '金', '钻石', '绿宝石', '红宝石', '猫猫之神'];
  var SET_META = {
    default: { cn: '默认', en: 'DEFAULT', c: '#9AA4B8', c2: '#C7D0DF' },
    harvest: { cn: '猫猫丰收节', en: 'HARVEST', c: '#6FAE3E', c2: '#9AD06A' },
    rank: { cn: '晋升', en: 'ASCEND', c: '#8F6BF2', c2: '#B79CFF' },
    core: { cn: '猫爪 CORE', en: 'CORE', c: '#14B8C8', c2: '#54D6E3' },
    blossom: { cn: '落英缤纷', en: 'BLOSSOM', c: '#FF7FB0', c2: '#FFB0D0' },
    manga: { cn: '墨染', en: 'SUMI', c: '#4C4C54', c2: '#8A8A96' },
    frost: { cn: '霜华', en: 'FROST', c: '#4E8FD6', c2: '#8AC4F2' },
    xzp: { cn: '搜打撤涂装', en: 'RAID SKIN', c: '#D9821A', c2: '#FFB35C' }
  };
  var HARVEST_GUNS = ['pistol', 'smg', 'shotgun', 'revolver', 'rifle', 'ar', 'lmg', 'sniper'];
  var RANK_GUNS = ['ar', 'ak'];
  var BLOSSOM_GUNS = ['ar', 'ak', 'revolver', 'smg', 'sniper', 'lmg', 'mpistol', 'msmg', 'bullpup'];
  var MANGA_GUNS = ['sniper', 'pistol', 'ar', 'ak'];
  var FROST_GUNS = ['pistol', 'smg', 'sniper', 'ak', 'ar'];
  var XZP_PAINTS = [
    ['olive', '橄榄哑光'], ['steel', '枪灰'], ['hazard', '警戒黄'], ['dune', '沙尘数码'], ['night', '夜巡'],
    ['rust', '锈蚀'], ['neon', '霓虹'], ['lacquer', '朱漆描金'], ['xuantie', '玄铁'], ['qinghua', '青花'],
    ['gilt', '鎏金'], ['tianshu', '天枢星图'], ['glaze', '琉璃'], ['ink', '墨韵'], ['circuit', '电路'], ['lava', '熔岩']
  ];
  var XZP_GUNS = ['pistol', 'revolver', 'smg', 'ar', 'rifle', 'sniper', 'shotgun', 'lmg', 'ak'];
  var CORE_GUNS = ['pistol', 'revolver', 'smg', 'ar', 'rifle', 'sniper', 'shotgun', 'lmg', 'ak'];
  var SETS_DESC = {
    harvest: '击杀冒出猫爪与叶子 · 检视抛枪旋转 · 终结变成滚落猫猫',
    rank: '段位宝石碎裂闪光 · 宝石检视 · 终结化成段位色宝石碎片',
    core: '全息故障击杀图标 · 枪身分层检视 · 像素溶解终结',
    blossom: '流光花雨枪身 · 花朵绽开击杀 · 花瓣环绕检视 · 漫天花瓣终结',
    manga: '黑白漫画枪身 / 水墨击杀图标 · 漫画分镜检视 · 纸靶终结',
    frost: '冰晶流光枪身 · 雪晶绽开击杀 · 雪花环绕检视 · 漫天冰晶终结'
  };

  function catCatalog(gun) {
    var out = [{ id: null, gun: gun, set: 'default', name: '默认涂装', desc: '枪械本来的样子' }];
    HARVEST_GUNS.indexOf(gun) >= 0 && out.push({ id: 'harvest:' + gun, gun: gun, set: 'harvest', name: '猫猫丰收节', desc: SETS_DESC.harvest });
    if (RANK_GUNS.indexOf(gun) >= 0) for (var t = 0; t < TIER_CN.length; t++) out.push({ id: 'rank' + t + ':' + gun, gun: gun, set: 'rank', name: '晋升 · ' + TIER_CN[t], desc: SETS_DESC.rank });
    if (CORE_GUNS.indexOf(gun) >= 0) out.push({ id: 'core:' + gun, gun: gun, set: 'core', name: '猫爪 CORE', desc: SETS_DESC.core });
    BLOSSOM_GUNS.indexOf(gun) >= 0 && out.push({ id: 'blossom:' + gun, gun: gun, set: 'blossom', name: '落英缤纷', desc: SETS_DESC.blossom });
    MANGA_GUNS.indexOf(gun) >= 0 && out.push({ id: 'manga:' + gun, gun: gun, set: 'manga', name: '墨染', desc: SETS_DESC.manga });
    FROST_GUNS.indexOf(gun) >= 0 && out.push({ id: 'frost:' + gun, gun: gun, set: 'frost', name: '霜华', desc: SETS_DESC.frost });
    return out;
  }

  /* ---------------- 枪皮装备存储（与猫猫激战原版一致） ---------------- */
  var EQ_KEY = 'potato_skins_sup';
  function eqMap() {
    try { var o = JSON.parse(localStorage.getItem(EQ_KEY) || '{}'); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; } catch (e) { return {}; }
  }
  function saveEqMap(m) { try { localStorage.setItem(EQ_KEY, JSON.stringify(m || {})); } catch (e) {} }
  function equipOne(gun, id) { var m = eqMap(); m[gun] = id || null; saveEqMap(m); }
  function equipPaint(paint) {
    var m = eqMap();
    for (var i = 0; i < XZP_GUNS.length; i++) m[XZP_GUNS[i]] = 'xzp_' + paint + ':' + XZP_GUNS[i];
    saveEqMap(m);
  }
  function skinLabel(id) {
    if (!id) return '默认涂装';
    var m = /^(harvest|core|rank\d?|blossom|manga|frost|xzp_[a-z0-9]+):([a-z]+)$/.exec(String(id));
    if (!m) return String(id);
    var pre = m[1], gun = m[2];
    if (pre.indexOf('xzp_') === 0) {
      var pn = XZP_PAINTS.filter(function (p) { return p[0] === pre.slice(4); })[0];
      return '搜打撤 · ' + (pn ? pn[1] : pre.slice(4));
    }
    if (pre.indexOf('rank') === 0) return '晋升 · ' + TIER_CN[+pre.slice(4) || 0] + '（' + (GUN_CN[gun] || gun) + '）';
    if (pre === 'harvest') return '猫猫丰收节（' + (GUN_CN[gun] || gun) + '）';
    if (pre === 'core') return '猫爪 CORE（' + (GUN_CN[gun] || gun) + '）';
    if (pre === 'blossom') return '落英缤纷（' + (GUN_CN[gun] || gun) + '）';
    if (pre === 'manga') return '墨染（' + (GUN_CN[gun] || gun) + '）';
    if (pre === 'frost') return '霜华（' + (GUN_CN[gun] || gun) + '）';
    return id;
  }

  /* ---------------- TinyMC ↔ 猫猫激战 账号 / 装扮同步 ---------------- */
  function readOffline() {
    try { return JSON.parse(localStorage.getItem('mcjs-offline-account') || 'null'); } catch (e) { return null; }
  }
  function writeOffline(od) { try { localStorage.setItem('mcjs-offline-account', JSON.stringify(od)); } catch (e) {} }
  function tmLook() {
    var od = readOffline() || (typeof Account !== 'undefined' && Account.data) || {};
    return { od: od, skin: (od && od.skin) || {} };
  }
  function syncToCat(g) {
    var ad = (typeof Account !== 'undefined' && Account.loggedIn && Account.data) || null;
    var od = ad || readOffline() || {};
    var name = String(od.name || (typeof Account !== 'undefined' && Account.name) || 'Steve').slice(0, 16);
    var tokenName = String(od.tokenName || name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'Player';
    var token = 'off:' + tokenName;
    var owned = [];
    try { owned = (typeof Cosmetics !== 'undefined' && Cosmetics.owned) ? Cosmetics.owned() : (od.owned || []); } catch (e) { owned = od.owned || []; }
    owned = (owned || []).filter(function (x) { return typeof x === 'string' && x.indexOf(':') > 0; });
    var prev = null;
    try { prev = JSON.parse(localStorage.getItem('mcjs-account') || 'null'); } catch (e) {}
    var prevAcc = (prev && prev.account) || {};
    var acc = Object.assign({}, prevAcc, {
      id: tokenName, name: name, super: 1, bv: 1,
      unlocks: { follow: true, triple: true },
      owned: owned,
      skin: Object.assign({}, prevAcc.skin || {}, od.skin || {}),
      settings: od.settings || prevAcc.settings || {}
    });
    try { localStorage.setItem('mcjs-account', JSON.stringify({ token: token, offline: false, bili: prev && prev.bili, account: acc })); } catch (e) {}
    // 把当前装扮同步到服务器猫猫激战账号，避免它刷新 /api/account/me 时丢失外观
    try {
      if (typeof fetch === 'function') {
        return Promise.race([
          fetch(cfApiBase() + '/api/account/update', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ _t: token, name: name, skin: acc.skin, owned: owned })
          }).then(function () {}).catch(function () {}),
          new Promise(function (res) { setTimeout(res, 900); })
        ]);
      }
    } catch (e) {}
    return Promise.resolve();
  }
  function syncFromCat() {
    try {
      var raw = JSON.parse(localStorage.getItem('mcjs-account') || 'null');
      var acc = raw && raw.account;
      if (!acc) return;
      var od = readOffline() || (typeof Account !== 'undefined' && Account.data) || {};
      var changed = false;
      if (acc.skin && typeof acc.skin === 'object') {
        var old = od.skin || {};
        var keys = ['skin', 'slim', 'cape', 'hat', 'pet', 'pre'];
        var ns = Object.assign({}, old);
        keys.forEach(function (k) { if (acc.skin[k] !== undefined) ns[k] = acc.skin[k]; });
        if (JSON.stringify(ns) !== JSON.stringify(old)) { od.skin = ns; changed = true; }
      }
      if (Array.isArray(acc.owned)) {
        var no = Array.from(new Set([].concat(od.owned || [], acc.owned)));
        if (JSON.stringify(no) !== JSON.stringify(od.owned || [])) { od.owned = no; changed = true; }
      }
      if (changed || !readOffline()) {
        writeOffline(od);
        if (typeof Account !== 'undefined' && Account.data) {
          Account.data.skin = Object.assign({}, Account.data.skin || {}, od.skin || {});
          if (od.owned) Account.data.owned = od.owned;
          try { Account.save && Account.save(); } catch (e) {}
        }
      }
    } catch (e) {}
  }
  function applyCatAccount(acc) {
    if (!acc || typeof acc !== 'object') return;
    try {
      var od = readOffline() || (typeof Account !== 'undefined' && Account.data) || {};
      var changed = false;
      if (acc.skin && typeof acc.skin === 'object') {
        var keys = ['skin', 'slim', 'cape', 'hat', 'pet', 'pre'];
        var ns = Object.assign({}, od.skin || {});
        keys.forEach(function (k) { if (acc.skin[k] !== undefined) ns[k] = acc.skin[k]; });
        if (JSON.stringify(ns) !== JSON.stringify(od.skin || {})) { od.skin = ns; changed = true; }
      }
      if (Array.isArray(acc.owned) && acc.owned.length) {
        var no = Array.from(new Set([].concat(od.owned || [], acc.owned)));
        if (JSON.stringify(no) !== JSON.stringify(od.owned || [])) { od.owned = no; changed = true; }
      }
      if (changed || !readOffline()) {
        writeOffline(od);
        if (typeof Account !== 'undefined' && Account.data) {
          Account.data.skin = Object.assign({}, Account.data.skin || {}, od.skin || {});
          if (od.owned) Account.data.owned = od.owned;
          try { Account.save && Account.save(); } catch (e) {}
        }
        if (S.open && S.tab === 'sync') renderBody();
      }
    } catch (e) {}
  }
  window.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'cf-account' && d.account) applyCatAccount(d.account);
  });

  try {
    window.addEventListener('storage', function (e) {
      if (e && e.key === 'mcjs-account') {
        syncFromCat();
        if (S.open && S.tab === 'sync') renderBody();
        updateAccountBadge();
      }
    });
  } catch (e) {}

  /* ---------------- 奶油 UI 样式（沿用猫猫激战原版：奶油纸底 / 墨黑切角卡 / 彩色斜纹条） ---------------- */
  function injectCss() {
    if (document.getElementById('cf-hub-css')) return;
    var st = document.createElement('style');
    st.id = 'cf-hub-css';
    st.textContent = [
      '#cf-hub{position:fixed;inset:0;z-index:2147483000;background:#ECE7DB;color:#141414;font:14px/1.55 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;display:none;overflow:hidden;touch-action:manipulation}',
      'html.cf-hub-open,html.cf-hub-open body{touch-action:auto!important}',
      'html.cf-hub-open #cf-hub,html.cf-hub-open #cf-hub *{touch-action:manipulation}',
      'html.cf-hub-open #cf-hub .cf-body{touch-action:pan-y;-webkit-overflow-scrolling:touch}',
      '#cf-hub *{box-sizing:border-box}',
      '#cf-hub .cf-bg{position:absolute;inset:0;background-image:radial-gradient(rgba(20,20,20,.075) 1px,transparent 1px);background-size:20px 20px;pointer-events:none}',
      '#cf-hub button{font-family:inherit}',
      '#cf-hub .cf-shell{position:relative;height:100%;display:flex;flex-direction:column;gap:12px;padding:16px 26px 20px}',
      '#cf-hub .cf-top{display:flex;align-items:center;justify-content:space-between;gap:16px;flex:0 0 auto}',
      '#cf-hub .cf-brand{display:flex;align-items:center;gap:14px;min-width:0}',
      '#cf-hub .cf-logo{height:52px;width:auto;display:block;background:#F7F4EC;border:2px solid #141414;padding:2px 8px;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px))}',
      '#cf-hub .cf-brand-txt .en{font:800 10px/1 Consolas,"Courier New",monospace;letter-spacing:2.4px;color:#E4561C;display:flex;align-items:center;gap:6px}',
      '#cf-hub .cf-brand-txt .en:before{content:"";width:8px;height:8px;background:#FF5A1F;display:inline-block}',
      '#cf-hub .cf-brand-txt h1{margin:3px 0 0;font-size:25px;font-weight:900;letter-spacing:2px;line-height:1.1}',
      '#cf-hub .cf-brand-txt .sub{font-size:11px;color:#6A655C;margin-top:2px;letter-spacing:.5px}',
      '#cf-hub .cf-top-right{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}',
      '#cf-hub .cf-acct{background:#F7F4EC;border:2px solid #141414;padding:6px 12px;font-size:12px;font-weight:700;display:flex;align-items:center;gap:8px;clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))}',
      '#cf-hub .cf-acct i{width:8px;height:8px;border-radius:50%;background:#19C79A;display:inline-block}',
      '#cf-hub .cf-btn-ink{border:0;background:#141414;color:#F4F0E6;font-weight:800;font-size:13px;padding:10px 18px;cursor:pointer;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px));letter-spacing:1px}',
      '#cf-hub .cf-btn-ink:hover{background:#2B2B2B}',
      '#cf-hub .cf-nav{display:flex;gap:10px;flex:0 0 auto;flex-wrap:wrap}',
      '#cf-hub .cf-tab{border:2px solid #141414;background:#F7F4EC;color:#141414;padding:8px 18px 8px 14px;font-weight:900;font-size:14px;cursor:pointer;display:flex;align-items:center;gap:8px;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px));letter-spacing:1px}',
      '#cf-hub .cf-tab small{font:800 10px/1 Consolas,monospace;opacity:.5}',
      '#cf-hub .cf-tab.on{background:#141414;color:#F7F4EC}',
      '#cf-hub .cf-tab .dot{width:7px;height:7px;border-radius:50%;background:#FF5A1F}',
      '#cf-hub .cf-body{flex:1 1 auto;min-height:0;overflow:auto;padding-right:4px}',
      '#cf-hub .cf-body::-webkit-scrollbar{width:8px}#cf-hub .cf-body::-webkit-scrollbar-thumb{background:#141414;border-radius:0}',
      '#cf-hub .cf-eyebrow{font:800 10px/1 Consolas,monospace;letter-spacing:2px;color:#E4561C;display:flex;align-items:center;gap:6px;text-transform:uppercase}',
      '#cf-hub .cf-eyebrow:before{content:"";width:8px;height:8px;background:#FF5A1F;display:inline-block}',
      '#cf-hub .cf-hero{display:flex;gap:16px;background:#F7F4EC;border:2px solid #141414;padding:16px 18px;clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,18px 100%,0 calc(100% - 18px));box-shadow:5px 5px 0 #141414;margin-bottom:14px;flex-wrap:wrap}',
      '#cf-hub .cf-hero-l{flex:1 1 420px;min-width:280px}',
      '#cf-hub .cf-hero h2{margin:6px 0 4px;font-size:23px;font-weight:900;letter-spacing:1px}',
      '#cf-hub .cf-hero p{margin:0 0 12px;color:#4E4A42;font-size:13px;max-width:680px}',
      '#cf-hub .cf-hero-btns{display:flex;gap:10px;flex-wrap:wrap;align-items:center}',
      '#cf-hub .cf-big{border:2px solid #141414;background:#FF5A1F;color:#fff;font-weight:900;font-size:15px;padding:10px 20px;cursor:pointer;letter-spacing:1px;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px));box-shadow:3px 3px 0 #141414}',
      '#cf-hub .cf-big:hover{filter:brightness(1.06)}',
      '#cf-hub .cf-ghost{border:2px solid #141414;background:#F7F4EC;color:#141414;font-weight:800;padding:9px 16px;cursor:pointer;clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))}',
      '#cf-hub .cf-ghost:hover{background:#141414;color:#F7F4EC}',
      '#cf-hub .cf-hero-r{flex:0 1 300px;display:flex;flex-direction:column;gap:8px;justify-content:center}',
      '#cf-hub .cf-mini{border:2px solid #141414;background:#EFEADF;padding:8px 12px}',
      '#cf-hub .cf-mini small{display:block;font:800 9px/1.2 Consolas,monospace;letter-spacing:1.5px;color:#7A7468;margin-bottom:3px}',
      '#cf-hub .cf-mini b{font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#cf-hub .cf-sec-title{display:flex;align-items:baseline;justify-content:space-between;margin:6px 0 10px}',
      '#cf-hub .cf-sec-title span{font-size:17px;font-weight:900;letter-spacing:1.5px}',
      '#cf-hub .cf-sec-title em{font:800 10px/1 Consolas,monospace;letter-spacing:2px;color:#7A7468;font-style:normal}',
      '#cf-hub .cf-modes{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;padding-bottom:10px}',
      '#cf-hub .cf-mode{background:#F7F4EC;border:2px solid #141414;display:flex;flex-direction:column;overflow:hidden;cursor:pointer;text-align:left;padding:0;box-shadow:5px 5px 0 #141414;clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% 100%,16px 100%,0 calc(100% - 16px));transition:transform .08s}',
      '#cf-hub .cf-mode:hover{transform:translate(-2px,-2px);box-shadow:7px 7px 0 #141414}',
      '#cf-hub .cf-mode .strip{position:relative;height:44px;background:repeating-linear-gradient(115deg,var(--c) 0 13px,var(--c2) 13px 26px);border-bottom:2px solid #141414;display:flex;align-items:center;justify-content:space-between;padding:0 12px;color:#fff;overflow:hidden}',
      '#cf-hub .cf-mode .strip b{font:900 13px/1 Consolas,monospace;letter-spacing:1px;text-shadow:1px 1px 0 rgba(0,0,0,.35)}',
      '#cf-hub .cf-mode .strip em{font:900 26px/1 Consolas,monospace;opacity:.36;font-style:normal}',
      '#cf-hub .cf-mode .body{padding:10px 14px 12px;flex:1;display:flex;flex-direction:column;gap:4px}',
      '#cf-hub .cf-mode .tagline{display:flex;align-items:center;gap:6px;font:800 9px/1 Consolas,monospace;letter-spacing:1.2px;color:#7A7468}',
      '#cf-hub .cf-mode .tagline i{width:7px;height:7px;background:var(--c);display:inline-block}',
      '#cf-hub .cf-mode h3{margin:0;font-size:20px;font-weight:900;letter-spacing:1px}',
      '#cf-hub .cf-mode p{margin:0;font-size:12px;color:#5A554B;line-height:1.45}',
      '#cf-hub .cf-mode .go{margin-top:8px;background:#141414;color:#F7F4EC;display:flex;align-items:center;justify-content:space-between;padding:7px 12px;font-weight:800;font-size:13px;clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))}',
      '#cf-hub .cf-mode:hover .go{background:var(--c)}',
      '#cf-hub .cf-skin-top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px}',
      '#cf-hub .cf-skin-top h2{margin:5px 0 3px;font-size:21px;font-weight:900}',
      '#cf-hub .cf-skin-top p{margin:0;color:#5A554B;font-size:12px;max-width:720px}',
      '#cf-hub .cf-eqbox{border:2px solid #141414;background:#F7F4EC;padding:8px 14px;font-size:12px;font-weight:700;min-width:210px;box-shadow:3px 3px 0 #141414}',
      '#cf-hub .cf-eqbox small{display:block;font:800 9px/1 Consolas,monospace;color:#7A7468;letter-spacing:1.2px;margin-bottom:2px}',
      '#cf-hub .cf-guns{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}',
      '#cf-hub .cf-gun{position:relative;border:2px solid #141414;background:#F7F4EC;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;clip-path:polygon(0 0,calc(100% - 7px) 0,100% 7px,100% 100%,7px 100%,0 calc(100% - 7px))}',
      '#cf-hub .cf-gun.on{background:#FF5A1F;color:#fff}',
      '#cf-hub .cf-gun .gd{position:absolute;top:3px;right:4px;width:6px;height:6px;border-radius:50%;background:#19C79A}',
      '#cf-hub .cf-filters{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px}',
      '#cf-hub .cf-filter{border:2px solid #141414;background:transparent;padding:4px 11px;font-size:12px;font-weight:800;cursor:pointer;border-radius:0}',
      '#cf-hub .cf-filter.on{background:#141414;color:#F7F4EC}',
      '#cf-hub .cf-skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:12px;padding-bottom:14px}',
      '#cf-hub .cf-sk{background:#F7F4EC;border:2px solid #141414;display:flex;flex-direction:column;overflow:hidden;clip-path:polygon(0 0,calc(100% - 13px) 0,100% 13px,100% 100%,13px 100%,0 calc(100% - 13px));box-shadow:4px 4px 0 #141414}',
      '#cf-hub .cf-sk.is-eq{outline:3px solid #FFB020;outline-offset:-1px}',
      '#cf-hub .cf-sk-strip{display:flex;align-items:center;justify-content:space-between;background:repeating-linear-gradient(115deg,var(--c) 0 11px,var(--c2) 11px 22px);border-bottom:2px solid #141414;padding:5px 10px;color:#fff;font:900 10px/1.2 Consolas,monospace;letter-spacing:1.2px;text-shadow:1px 1px 0 rgba(0,0,0,.35)}',
      '#cf-hub .cf-sk-strip em{font-style:normal;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:11px;letter-spacing:.5px}',
      '#cf-hub .cf-sk-body{padding:9px 12px 8px;flex:1;display:flex;flex-direction:column;gap:3px}',
      '#cf-hub .cf-sk-gun{font:800 9px/1 Consolas,monospace;color:#7A7468;letter-spacing:1.4px}',
      '#cf-hub .cf-sk-body b{font-size:16px;font-weight:900;letter-spacing:.5px}',
      '#cf-hub .cf-sk-body p{margin:0;font-size:11px;color:#5A554B;line-height:1.45}',
      '#cf-hub .cf-sk-foot{border-top:2px solid #141414;display:flex;padding:6px 8px;gap:6px;align-items:center}',
      '#cf-hub .cf-equip{border:2px solid #141414;background:#FFB020;color:#141414;font-weight:900;font-size:12px;padding:4px 14px;cursor:pointer;clip-path:polygon(0 0,calc(100% - 6px) 0,100% 6px,100% 100%,6px 100%,0 calc(100% - 6px))}',
      '#cf-hub .cf-equip:hover{background:#FF5A1F;color:#fff}',
      '#cf-hub .cf-eq{font-size:12px;font-weight:900;color:#E4561C}',
      '#cf-hub .cf-panel{background:#F7F4EC;border:2px solid #141414;padding:14px 16px;clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px));box-shadow:4px 4px 0 #141414}',
      '#cf-hub .cf-pv-row{display:grid;grid-template-columns:minmax(250px,320px) minmax(280px,652px);gap:14px;margin-bottom:14px}',
      '#cf-hub .cf-pv-card{background:#F7F4EC;border:2px solid #141414;padding:12px 14px;clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px));box-shadow:5px 5px 0 #141414;display:flex;flex-direction:column;gap:8px;min-width:0}',
      '#cf-hub .cf-gun-pvcard{width:100%;max-width:652px}',
      '#cf-hub .cf-pv-card>small{font:800 10px/1.2 Consolas,monospace;letter-spacing:1.6px;color:#E4561C}',
      '#cf-hub .cf-pv-card h4{margin:0;font-size:15px;font-weight:900}',
      '#cf-hub .cf-pv-char{display:flex;gap:12px;align-items:center;min-width:0}',
      '#cf-hub .cf-pv-card canvas{position:static!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important;transform:none!important;z-index:1!important;pointer-events:none;display:block!important}',
      '#cf-hub .cf-pv-char canvas{width:160px;height:203px;flex:0 0 auto;border:2px solid #141414;background:radial-gradient(circle at 50% 35%,#FBF8F0 0%,#E7DFD0 100%);image-rendering:auto}',
      '#cf-hub #cf-char-pv{pointer-events:auto!important;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}',
      '#cf-hub .cf-pv-info{min-width:0;display:flex;flex-direction:column;gap:5px;font-size:12px;color:#4E4A42;line-height:1.45}',
      '#cf-hub .cf-pv-info b{font-size:14px;color:#141414}',
      '#cf-hub .cf-pv-gun{display:block;width:100%;max-width:620px;height:auto;aspect-ratio:620/270;border:2px solid #141414;background:radial-gradient(circle at 50% 45%,#FBF8F0 0%,#E7DFD0 100%)}',
      '#cf-hub .cf-pv-cap{font-size:12px;color:#5A554B}',
      '#cf-hub .cf-pv-cap b{color:#141414}',
      '#cf-hub .cf-sk[data-pvskin]{cursor:pointer}',
      '#cf-hub .cf-sk.is-pv{outline:3px solid #19C79A;outline-offset:-1px}',
      '@media(max-width:760px){#cf-hub .cf-pv-row{grid-template-columns:1fr}}',
      '#cf-hub .cf-panel h3{margin:0 0 8px;font-size:16px;font-weight:900}',
      '#cf-hub .cf-panel p{font-size:12px;color:#5A554B}',
      '#cf-hub .cf-sync-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;padding-bottom:16px}',
      '#cf-hub .cf-look{display:flex;flex-direction:column;gap:6px;margin:8px 0 12px}',
      '#cf-hub .cf-look-row{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #C9C2B4;padding-bottom:5px;font-size:13px}',
      '#cf-hub .cf-look-row span{color:#7A7468;font-weight:700;flex:0 0 72px}',
      '#cf-hub .cf-look-row b{text-align:right}',
      '#cf-hub .cf-sync-list{display:grid;grid-template-columns:1fr 1fr;gap:7px}',
      '#cf-hub .cf-sync-item{border:2px solid #141414;background:#EFEADF;padding:5px 8px;font-size:12px;font-weight:800;display:flex;justify-content:space-between;gap:6px;align-items:center}',
      '#cf-hub .cf-sync-item em{font:700 9px/1 Consolas,monospace;color:#E4561C;font-style:normal;letter-spacing:.5px}',
      '#cf-hub .cf-note{font-size:11px;color:#7A7468;margin-top:8px}',
      '#cf-hub .cf-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:#141414;color:#F7F4EC;padding:8px 20px;font-weight:800;font-size:13px;opacity:0;pointer-events:none;transition:opacity .2s;z-index:5}',
      '#cf-hub .cf-toast.on{opacity:1}',
      '#cf-hub .cf-game{position:absolute;inset:0;background:#000;display:none;flex-direction:column}',
      '#cf-hub .cf-gbar{flex:0 0 46px;background:#F7F4EC;border-bottom:3px solid #141414;display:flex;align-items:center;justify-content:space-between;padding:0 14px;gap:12px}',
      '#cf-hub .cf-gtitle{display:flex;align-items:center;gap:10px;font-weight:900;font-size:14px}',
      '#cf-hub .cf-gtitle b{font-size:16px;letter-spacing:1px}',
      '#cf-hub .cf-gtitle span{background:#141414;color:#F7F4EC;padding:2px 10px;font-size:12px}',
      '#cf-hub .cf-gbtns{display:flex;gap:8px}',
      '#cf-hub .cf-gbtns button{border:2px solid #141414;background:#F7F4EC;font-weight:800;font-size:12px;padding:5px 12px;cursor:pointer;clip-path:polygon(0 0,calc(100% - 7px) 0,100% 7px,100% 100%,7px 100%,0 calc(100% - 7px))}',
      '#cf-hub .cf-gbtns button.red{background:#E8423F;color:#fff;border-color:#141414}',
      '#cf-hub .cf-frame-wrap{flex:1 1 auto;position:relative;background:#000}',
      '#cf-hub iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000}',
      '@media (max-width:720px){#cf-hub .cf-shell{padding:10px 12px}#cf-hub .cf-logo{height:38px}#cf-hub .cf-brand-txt h1{font-size:19px}#cf-hub .cf-brand-txt .sub{display:none}#cf-hub .cf-gbar{height:auto;padding:6px 8px;flex-wrap:wrap}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  var MODES = [
    { k: 'ranked', no: '01', c: '#FF5A1F', c2: '#FF8A5C', en: 'RANKED 1V1', title: '排位对战', desc: '1V1 对枪 · 计段位分 · 七档段位晋升', tag: '竞技' },
    { k: 'casual', no: '02', c: '#2B9FE8', c2: '#63BFF5', en: 'CASUAL 1V1', title: '匹配对战', desc: '1V1 不计分 · 随机枪 · 轻松练手', tag: '休闲' },
    { k: 'friends', no: '03', c: '#8F6BF2', c2: '#B79CFF', en: 'SQUAD / 2V2', title: '组队开黑', desc: '邀请队友 · 2V2 · 本地房间 p2p 直连', tag: 'p2p' },
    { k: 'tdm', no: '04', c: '#19C79A', c2: '#57E3BC', en: 'TEAM DEATHMATCH', title: '团队竞技', desc: '合集对抗 · 团队刚枪 · 先拿击杀获胜', tag: '合集' },
    { k: 'hotzone', no: '05', c: '#FFB020', c2: '#FFD166', en: 'HOT ZONE', title: '热区争夺', desc: '抢占热区 · 站在圈内先拿满分数获胜', tag: '合集' },
    { k: 'bomb', no: '06', c: '#E8423F', c2: '#FF7A6B', en: 'BOMB 5V5', title: '爆破 5V5', desc: '回合制攻防 · 下包拆包 · 经济系统', tag: '合集' },
    { k: 'extract', no: '07', c: '#14B8C8', c2: '#57DAE8', en: 'EXTRACT', title: '搜打撤', desc: '搜刮物资 · 交火 · 带着战利品撤离', tag: '模式' },
    { k: 'train', no: '08', c: '#FF5AA5', c2: '#FF8FC4', en: 'RANGE / BOT', title: '训练靶场', desc: '自由靶场练枪 · 人机对战 · 调灵敏度', tag: '练习' }
  ];

  var S = { open: false, tab: 'home', gun: 'ar', setFilter: 'all', gameOpen: false, gameMode: '', charYaw: 3.5, charPrevT: 0, charLastManual: 0, charDrag: null };
  var root, bodyEl, acctEl, gameEl, frameEl, modalEl;

  function ensureDom() {
    if (root) return;
    injectCss();
    root = document.createElement('div');
    root.id = 'cf-hub';
    root.innerHTML =
      '<div class="cf-bg"></div>' +
      '<div class="cf-shell" id="cf-main">' +
        '<div class="cf-top">' +
          '<div class="cf-brand">' +
            '<img class="cf-logo" alt="猫猫激战" src="' + esc(cfGameBase() + 'potato/logo.svg') + '">' +
            '<div class="cf-brand-txt"><div class="en">TINYMC BUILT-IN · CAT FIGHT</div><h1>猫猫激战</h1><div class="sub">内置于 TinyMC 的完整版 · 原版奶油界面 · 玩法大厅与枪皮管理</div></div>' +
          '</div>' +
          '<div class="cf-top-right"><div class="cf-acct" id="cf-acct"></div><button class="cf-btn-ink" data-act="close-hub">返回 TinyMC</button></div>' +
        '</div>' +
        '<div class="cf-nav">' +
          '<button class="cf-tab" data-tab="home"><small>01</small> 玩法大厅</button>' +
          '<button class="cf-tab" data-tab="skins"><small>02</small> 枪皮管理</button>' +
          '<button class="cf-tab" data-tab="sync"><small>03</small> 皮肤与装饰</button>' +
        '</div>' +
        '<div class="cf-body" id="cf-body"></div>' +
      '</div>' +
      '<div class="cf-game" id="cf-game">' +
        '<div class="cf-gbar"><div class="cf-gtitle"><b>猫猫激战</b><span id="cf-gmode"></span></div>' +
          '<div class="cf-gbtns"><button data-act="game-hub">返回猫猫激战大厅</button><button class="red" data-act="game-exit">退出猫猫激战</button></div></div>' +
        '<div class="cf-frame-wrap"><iframe id="cf-frame" allow="fullscreen; autoplay; gamepad; pointer-lock; clipboard-write"></iframe></div>' +
      '</div>' +
      '<div class="cf-toast" id="cf-toast"></div>';
    document.body.appendChild(root);
    bodyEl = document.getElementById('cf-body');
    acctEl = document.getElementById('cf-acct');
    gameEl = document.getElementById('cf-game');
    frameEl = document.getElementById('cf-frame');

    root.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-act],[data-tab],[data-mode],[data-gun],[data-filter],[data-equip],[data-paint],[data-pvskin]') : null;
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (act === 'close-hub') { closeHub(); return; }
      if (act === 'game-hub') { showHubView(); return; }
      if (act === 'game-exit') { closeGame(); return; }
      if (act === 'open-wardrobe') { openTinyWardrobe(); return; }
      if (act === 'open-skins') { S.tab = 'skins'; renderBody(); return; }
      var tab = el.getAttribute('data-tab');
      if (tab) { S.tab = tab; renderBody(); return; }
      var mode = el.getAttribute('data-mode');
      if (mode) { runMode(mode === 'lobby' ? 'lobby' : mode); return; }
      var gun = el.getAttribute('data-gun');
      if (gun) { S.gun = gun; S.pvSkin = undefined; renderBody(); return; }
      var filt = el.getAttribute('data-filter');
      if (filt) { S.setFilter = filt; renderBody(); return; }
      var pvk = el.getAttribute('data-pvskin');
      if (pvk !== null) {
        if (e.target && e.target.closest && e.target.closest('[data-equip]')) return;
        S.pvSkin = pvk === '__default__' ? null : pvk;
        var keepTop = bodyEl ? bodyEl.scrollTop : 0;
        renderBody();
        if (bodyEl) bodyEl.scrollTop = keepTop;
        try { drawHubPreviews(performance.now()); } catch (er) {}
        return;
      }
      var eq = el.getAttribute('data-equip');
      if (eq !== null) {
        var g = el.getAttribute('data-gunsel') || S.gun;
        equipOne(g, eq === '__default__' ? null : eq);
        S.pvSkin = undefined;
        toast('已装备：' + skinLabel(eq === '__default__' ? null : eq) + ' · ' + (GUN_CN[g] || g));
        renderBody();
        return;
      }
      if (el.hasAttribute('data-paint')) {
        var p = el.getAttribute('data-paint');
        equipPaint(p);
        var pn = XZP_PAINTS.filter(function (x) { return x[0] === p; })[0];
        toast('已给原版支持的 9 把枪装备搜打撤涂装：' + (pn ? pn[1] : p));
        renderBody();
        return;
      }
    });
    // 3D 角色预览：按住左右拖动旋转（松手 1.4 秒后继续自动转台）
    root.addEventListener('pointerdown', function (e) {
      var cv = e.target && e.target.id === 'cf-char-pv' ? e.target : null;
      if (!cv) return;
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      S.charDrag = { x: e.clientX, yaw: (S.charYaw === undefined ? 3.5 : S.charYaw), id: e.pointerId };
      S.charLastManual = performance.now();
      try { cv.style.cursor = 'grabbing'; } catch (er) {}
      e.preventDefault();
    });
    root.addEventListener('pointermove', function (e) {
      if (!S.charDrag || e.pointerId !== S.charDrag.id) return;
      S.charYaw = S.charDrag.yaw + (e.clientX - S.charDrag.x) * 0.014;
      S.charLastManual = performance.now();
      try { drawHubPreviews(performance.now()); } catch (er) {}
    });
    function endCharDrag() {
      if (!S.charDrag) return;
      S.charDrag = null; S.charLastManual = performance.now();
      var cv = document.getElementById('cf-char-pv'); if (cv) { try { cv.style.cursor = 'grab'; } catch (er) {} }
    }
    root.addEventListener('pointerup', endCharDrag);
    root.addEventListener('pointercancel', endCharDrag);
    root.addEventListener('lostpointercapture', endCharDrag);
  }

  var toastT = 0;
  function toast(msg) {
    var t = document.getElementById('cf-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  function updateAccountBadge() {
    if (!acctEl) return;
    var od = readOffline() || {};
    var nm = od.name || (typeof Account !== 'undefined' && Account.name) || 'Steve';
    acctEl.innerHTML = '<i></i>' + esc(nm) + ' · 装扮已与 TinyMC 同步';
  }

  function lookName(kind, id) {
    if (!id) return '无';
    try {
      if (kind === 'cape') {
        var ci = (typeof Capes !== 'undefined' && Capes.info) ? Capes.info(id) : null;
        return (ci ? ci.name : id) + (ci && ci.anim ? '（动态披风）' : '');
      }
      if (kind === 'skin') return id.indexOf('p:') === 0 ? '预设皮肤 · ' + id.slice(2) : (id.indexOf('u:') === 0 ? '上传皮肤' : (id.indexOf('m:') === 0 ? '玩家皮肤 · ' + id.slice(2) : id));
      var info = (typeof Cosmetics !== 'undefined' && Cosmetics.info) ? Cosmetics.info(kind + ':' + id) : null;
      return info ? info.name : id;
    } catch (e) { return id; }
  }

  function renderHome() {
    var od = tmLook().skin || {};
    var lookStr = '披风 ' + lookName('cape', od.cape) + ' · 帽 ' + lookName('hat', od.hat) + ' · 宠 ' + lookName('pet', od.pet) + ' · 前缀 ' + lookName('pre', od.pre);
    var eq = eqMap();
    var equippedCount = 0;
    for (var i = 0; i < GUNS.length; i++) if (eq[GUNS[i]]) equippedCount++;
    var gunStr = (eq.ar ? skinLabel(eq.ar) : (eq.ak ? skinLabel(eq.ak) : '默认涂装')) + ' · 已配枪皮 ' + equippedCount + '/12';
    var cards = MODES.map(function (m) {
      return '<button class="cf-mode" data-mode="' + m.k + '" style="--c:' + m.c + ';--c2:' + m.c2 + '">' +
        '<div class="strip"><b>' + m.en + '</b><em>' + m.no + '</em></div>' +
        '<div class="body"><div class="tagline"><i></i>' + m.no + ' · ' + m.tag + '</div>' +
        '<h3>' + m.title + '</h3><p>' + m.desc + '</p>' +
        '<div class="go"><span>进入</span><span>GO ›</span></div></div></button>';
    }).join('');
    return '<div class="cf-hero"><div class="cf-hero-l">' +
      '<div class="cf-eyebrow">QUICK START</div><h2>原版猫猫激战 · 内置完整版</h2>' +
      '<p>猫猫激战的完整玩法已内置到 TinyMC：对枪、排位、匹配、组队 2V2、团竞、热区、爆破、搜打撤、训练靶场都在这里。点任意模式会直接在 TinyMC 内打开猫猫激战并跳到对应入口；真人联机走 p2p 直连，资料走你的自建服务器。披风、帽子、宠物、前缀与 TinyMC 衣柜共用一套账号。</p>' +
      '<div class="cf-hero-btns"><button class="cf-big" data-mode="lobby">▶ 进入猫猫激战完整大厅</button><button class="cf-ghost" data-mode="winter">❄ 猫猫激战 · 霜华签到→</button><button class="cf-ghost" data-act="open-skins">枪皮管理（' + equippedCount + '/12 已配）→</button></div></div>' +
      '<div class="cf-hero-r"><div class="cf-mini"><small>TINYMC LOOK · 同步装扮</small><b title="' + esc(lookStr) + '">' + esc(lookStr) + '</b></div>' +
      '<div class="cf-mini"><small>PRIMARY SKIN · 主武器枪皮</small><b>' + esc(gunStr) + '</b></div></div></div>' +
      '<div class="cf-pv-row">' +
        '<div class="cf-pv-card"><small>CHARACTER PREVIEW · 角色预览</small><div class="cf-pv-char"><canvas id="cf-char-pv" width="300" height="380"></canvas>' +
          '<div class="cf-pv-info"><b id="cf-char-name">' + esc((typeof Account !== 'undefined' && Account.name) || 'Steve') + '</b><span id="cf-char-look">' + esc(lookStr) + '</span><span>3D 角色预览 · 按住左右拖动可以旋转；会跟随 TinyMC 衣柜同步皮肤、披风、帽子、宠物、前缀。</span><button class="cf-ghost" data-act="open-wardrobe" style="padding:6px 10px;font-size:12px;align-self:flex-start">换个装扮 →</button></div></div></div>' +
        '<div class="cf-pv-card cf-gun-pvcard"><small>WEAPON PREVIEW · 枪械预览</small><canvas id="cf-gun-pv" class="cf-pv-gun" width="620" height="270"></canvas><div class="cf-pv-cap" id="cf-gun-cap">' + esc(gunStr) + '</div></div>' +
      '</div>' +
      '<div class="cf-sec-title"><span>玩法模式</span><em>MODES · ' + MODES.length + '</em></div>' +
      '<div class="cf-modes">' + cards + '</div>';
  }

  function renderSkins() {
    var eq = eqMap();
    var gun = S.gun, f = S.setFilter;
    var gunBtns = GUNS.map(function (g) {
      return '<button class="cf-gun ' + (g === gun ? 'on' : '') + '" data-gun="' + g + '">' + GUN_CN[g] + (eq[g] ? '<span class="gd" title="已装备"></span>' : '') + '</button>';
    }).join('');
    var filters = [['all', '全部'], ['default', '默认'], ['harvest', '猫猫丰收节'], ['rank', '晋升'], ['core', '猫爪 CORE'], ['blossom', '落英缤纷'], ['manga', '墨染'], ['frost', '霜华'], ['xzp', '搜打撤涂装']].map(function (it) {
      return '<button class="cf-filter ' + (f === it[0] ? 'on' : '') + '" data-filter="' + it[0] + '">' + it[1] + '</button>';
    }).join('');
    var cards = '';
    if (f === 'xzp' && XZP_GUNS.indexOf(gun) < 0) {
      cards = '<div class="cf-panel" style="grid-column:1/-1"><h3>这个枪型没有搜打撤涂装</h3><p>原版搜打撤涂装只覆盖 9 把枪：手枪、左轮、冲锋枪、突击步枪、栓动步枪、狙击枪、霰弹枪、轻机枪、K 式步枪。切到「全部」可以预览 ' + GUN_CN[gun] + ' 的其他枪皮。</p></div>';
    } else if (f === 'xzp') {
      var pvNowX = (Object.prototype.hasOwnProperty.call(S, 'pvSkin') && S.pvSkin !== undefined) ? S.pvSkin : (eq[gun] || null);
      cards = XZP_PAINTS.map(function (p) {
        var id0 = 'xzp_' + p[0] + ':' + gun;
        var isAll = XZP_GUNS.every(function (g) { return eq[g] === 'xzp_' + p[0] + ':' + g; });
        var isPv = pvNowX === id0;
        return '<div class="cf-sk ' + (isAll ? 'is-eq ' : '') + (isPv ? 'is-pv ' : '') + '" data-pvskin="' + esc(id0) + '" style="--c:' + SET_META.xzp.c + ';--c2:' + SET_META.xzp.c2 + '">' +
          '<div class="cf-sk-strip"><span>RAID SKIN</span><em>搜打撤涂装</em></div>' +
          '<div class="cf-sk-body"><div class="cf-sk-gun">' + GUN_CN[gun] + ' · 点击卡片预览</div><b>' + p[1] + '</b><p>搜打撤「兑换」枪皮 · 装备后原版 9 把枪统一换上「' + p[1] + '」涂装</p></div>' +
          '<div class="cf-sk-foot">' + (isAll ? '<span class="cf-eq">● 已装备（9 把枪）</span>' : '<button class="cf-equip" data-paint="' + p[0] + '">装备 9 把枪</button>') + '</div></div>';
      }).join('');
    } else {
      var list = catCatalog(gun).filter(function (it) { return f === 'all' ? it.set !== 'xzp' : it.set === f; });
      cards = list.map(function (it) {
        var meta = SET_META[it.set];
        var cur = (eq[gun] || null) === it.id;
        var pvNow = (Object.prototype.hasOwnProperty.call(S, 'pvSkin') && S.pvSkin !== undefined) ? S.pvSkin : (eq[gun] || null);
        var isPv = pvNow === it.id;
        return '<div class="cf-sk ' + (cur ? 'is-eq ' : '') + (isPv ? 'is-pv' : '') + '" data-pvskin="' + (it.id === null ? '__default__' : esc(it.id)) + '" style="--c:' + meta.c + ';--c2:' + meta.c2 + '">' +
          '<div class="cf-sk-strip"><span>' + meta.en + '</span><em>' + meta.cn + '</em></div>' +
          '<div class="cf-sk-body"><div class="cf-sk-gun">' + GUN_CN[gun] + ' · 点击卡片预览</div><b>' + esc(it.name) + '</b><p>' + it.desc + '</p></div>' +
          '<div class="cf-sk-foot">' + (cur ? '<span class="cf-eq">● 装备中</span>' : '<button class="cf-equip" data-equip="' + (it.id === null ? '__default__' : esc(it.id)) + '" data-gunsel="' + gun + '">装备</button>') + '</div></div>';
      }).join('');
      if (f === 'all') {
        var xz = '<div class="cf-panel" style="padding:10px 12px;margin-top:2px;grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:none">' +
          '<div><b style="font-size:14px">搜打撤涂装 · 16 款</b><div style="font-size:12px;color:#5A554B">橄榄哑光 / 枪灰 / 霓虹 / 青花 / 鎏金 / 熔岩… 装备后原版 9 把枪统一换上</div></div>' +
          '<button class="cf-ghost" data-filter="xzp">查看涂装 →</button></div>';
        cards += xz;
      }
    }
    if (!cards) {
      var fcnMap = { default: '默认', harvest: '猫猫丰收节', rank: '晋升', core: '猫爪 CORE', blossom: '落英缤纷', manga: '墨染', frost: '霜华', xzp: '搜打撤涂装' };
      cards = '<div class="cf-panel" style="grid-column:1/-1"><h3>这个枪型没有这一套枪皮</h3><p>' + esc(GUN_CN[gun] || gun) + ' 在原版没有「' + esc(fcnMap[f] || f) + '」枪皮，切到「全部」可以预览其它枪皮。</p></div>';
    }
    var curLabel = skinLabel(eq[gun] || null);
    var pvSkinNow = (Object.prototype.hasOwnProperty.call(S, 'pvSkin') && S.pvSkin !== undefined) ? S.pvSkin : (eq[gun] || null);
    var pvLabel = skinLabel(pvSkinNow);
    return '<div class="cf-skin-top"><div><div class="cf-eyebrow">GUN SKINS</div><h2>枪皮管理</h2>' +
      '<p>与猫猫激战游戏里的衣柜实时同步（写入 potato_skins_sup，原版超级账号模式全枪皮可用）。点卡片先预览枪，点「装备」进游戏立刻生效。</p></div>' +
      '<div class="cf-eqbox"><small>' + GUN_CN[gun] + ' · 当前装备</small>' + esc(curLabel) + '</div></div>' +
      '<div class="cf-pv-card cf-gun-pvcard" style="margin-bottom:12px"><small>WEAPON PREVIEW · 枪械预览（' + GUN_CN[gun] + '）</small><canvas id="cf-gun-pv" class="cf-pv-gun" width="620" height="270"></canvas><div class="cf-pv-cap">预览：<b>' + esc(pvLabel) + '</b>' + (pvSkinNow !== (eq[gun] || null) ? ' · 还没装备，点卡片下方「装备」生效' : ' · 已装备') + '</div></div>' +
      '<div class="cf-guns">' + gunBtns + '</div>' +
      '<div class="cf-filters">' + filters + '</div>' +
      '<div class="cf-skins">' + cards + '</div>';
  }

  function renderSync() {
    var od = tmLook().skin || {};
    var lookStr = '披风 ' + lookName('cape', od.cape) + ' · 帽 ' + lookName('hat', od.hat) + ' · 宠 ' + lookName('pet', od.pet) + ' · 前缀 ' + lookName('pre', od.pre);
    var rows = [
      ['皮肤', lookName('skin', od.skin)],
      ['披风', lookName('cape', od.cape)],
      ['帽子', lookName('hat', od.hat)],
      ['宠物', lookName('pet', od.pet)],
      ['前缀', lookName('pre', od.pre)]
    ].map(function (r) { return '<div class="cf-look-row"><span>' + r[0] + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('');
    var synced = [
      ['cape:fireworks', '烟花夜空披风', '披风 · 动态'],
      ['cape:whalesong', '星海鲸歌披风', '披风 · 动态'],
      ['cape:auroranight', '极光披风', '披风 · 动态'],
      ['cape:coinchest', '金币宝箱披风', '披风 · 动态'],
      ['cape:frost', '霜华 · 冰晶披风', '披风 · 动态'],
      ['hat:frostxmas', '圣诞帽', '帽子'],
      ['pet:cloudwhale', '云鲸', '宠物'],
      ['pet:chest', '宝箱', '宠物'],
      ['pet:snowfox', '霜华 · 雪狐', '宠物']
    ].map(function (r) { return '<div class="cf-sync-item"><span>' + r[1] + '</span><em>' + r[2] + '</em></div>'; }).join('');
    return '<div class="cf-eyebrow">COSMETICS SYNC</div><h2 style="margin:5px 0 4px;font-size:21px;font-weight:900">皮肤与装饰同步</h2>' +
      '<p style="font-size:12px;color:#5A554B;max-width:800px;margin:0 0 12px">猫猫激战里的皮肤、披风、帽子、宠物、名字前缀（除枪皮外）与 TinyMC 共用同一套账号与衣柜：在任一游戏换装，另一边都会同步显示。猫猫激战有而 TinyMC 没有的 9 件装饰已移植进 TinyMC 衣柜；TinyMC 活动签到的 10 只新宠物与猫猫头衔也已加入猫猫激战，双向同步。</p>' +
      '<div class="cf-pv-card" style="margin-bottom:12px"><small>CHARACTER PREVIEW · 角色预览</small><div class="cf-pv-char"><canvas id="cf-char-pv" width="300" height="380"></canvas><div class="cf-pv-info"><b>' + esc((typeof Account !== 'undefined' && Account.name) || 'Steve') + '</b><span>' + esc(lookStr) + '</span><span>3D 角色预览 · 拖动旋转；TinyMC 衣柜里换装后，这里和猫猫激战里都会同步更新。</span></div></div></div>' +
      '<div class="cf-sync-cols">' +
        '<div class="cf-panel"><h3>TinyMC 当前穿戴（会同步到猫猫激战）</h3><div class="cf-look">' + rows + '</div>' +
          '<div class="cf-hero-btns"><button class="cf-big" data-act="open-wardrobe">打开 TinyMC 衣柜换装</button><button class="cf-ghost" data-act="open-skins">去管理枪皮 →</button></div>' +
          '<div class="cf-note">换装保存后，下次进入猫猫激战会自动带上同一套装扮；在猫猫激战里换装后退出，也会写回 TinyMC 衣柜。</div></div>' +
        '<div class="cf-panel"><h3>从猫猫激战同步到 TinyMC 的 9 件装饰</h3><div class="cf-sync-list">' + synced + '</div>' +
          '<div class="cf-note">已同步：披风 5 款 · 帽子 1 款 · 宠物 3 只；名字前缀「猫猫前缀」同步改名。全部默认拥有，可在 TinyMC 衣柜「披风 / 帽子 / 宠物 / 前缀」页直接穿戴。</div></div>' +
      '</div>';
  }

  // ---------------- 大厅预览：角色（TinyMC 3D 预览）+ 枪械（2D 像素风枪模，跟随当前枪皮） ----------------
  var HUB_GUN_GEO = {
    pistol:  { bw: 165, bh: 48, bl: 76,  st: 0,  gx: -34, gh: 96, mw: 0,  mh: 0,  mx: 0,   sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    revolver:{ bw: 132, bh: 46, bl: 164, st: 0,  gx: -32, gh: 90, mw: 0,  mh: 0,  mx: 0,   sc: 0, cyl: 1, pump: 0, drum: 0, bipod: 0, curve: 0 },
    smg:     { bw: 190, bh: 54, bl: 100, st: 66, gx: -38, gh: 86, mw: 32, mh: 82, mx: 32,  sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    ar:      { bw: 216, bh: 56, bl: 148, st: 74, gx: -56, gh: 84, mw: 38, mh: 86, mx: 18,  sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    rifle:   { bw: 190, bh: 50, bl: 208, st: 86, gx: -52, gh: 80, mw: 30, mh: 60, mx: 14,  sc: 1, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    sniper:  { bw: 178, bh: 48, bl: 248, st: 86, gx: -52, gh: 78, mw: 28, mh: 52, mx: 12,  sc: 2, cyl: 0, pump: 0, drum: 0, bipod: 1, curve: 0 },
    shotgun: { bw: 226, bh: 50, bl: 226, st: 78, gx: -56, gh: 80, mw: 0,  mh: 0,  mx: 0,   sc: 0, cyl: 0, pump: 1, drum: 0, bipod: 0, curve: 0 },
    lmg:     { bw: 240, bh: 64, bl: 176, st: 74, gx: -58, gh: 86, mw: 0,  mh: 0,  mx: 0,   sc: 1, cyl: 0, pump: 0, drum: 1, bipod: 1, curve: 0 },
    ak:      { bw: 206, bh: 56, bl: 164, st: 78, gx: -56, gh: 84, mw: 36, mh: 88, mx: 14,  sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 1 },
    mpistol: { bw: 150, bh: 50, bl: 70,  st: 0,  gx: -14, gh: 94, mw: 26, mh: 22, mx: 26,  sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    msmg:    { bw: 160, bh: 54, bl: 76,  st: 54, gx: -36, gh: 84, mw: 30, mh: 90, mx: 8,   sc: 0, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 },
    bullpup: { bw: 252, bh: 58, bl: 148, st: 0,  gx: 58,  gh: 82, mw: 36, mh: 78, mx: -44, sc: 1, cyl: 0, pump: 0, drum: 0, bipod: 0, curve: 0 }
  };
  function hubSkinMeta(skin) {
    var pre = skin ? String(skin).split(':')[0] : 'default';
    if (pre.indexOf('xzp_') === 0) pre = 'xzp';
    else if (/^rank\d?$/.test(pre)) pre = 'rank';
    return SET_META[pre] || SET_META.default;
  }
  var HUB_GUN_IMG = {}, HUB_GUN_FAIL = {};
  function hubGunAssetPrefix(gun, skin) {
    var pre = skin ? String(skin).split(':')[0] : 'default';
    if (!pre || pre === 'default') return 'default';
    if (pre.indexOf('xzp_') === 0) return XZP_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre.indexOf('rank') === 0) return RANK_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre === 'harvest') return HARVEST_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre === 'core') return CORE_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre === 'blossom') return BLOSSOM_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre === 'manga') return MANGA_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    if (pre === 'frost') return FROST_GUNS.indexOf(gun) >= 0 ? pre : 'default';
    return 'default';
  }
  function hubGunImage(gun, skin) {
    var pre = hubGunAssetPrefix(gun, skin);
    var key = gun + '|' + pre;
    if (HUB_GUN_FAIL[key]) return null;
    if (!HUB_GUN_IMG[key]) {
      var img = new Image();
      img.__ready = false;
      img.onload = function () { img.__ready = true; try { drawHubPreviews(performance.now()); } catch (e) {} };
      img.onerror = function () { HUB_GUN_FAIL[key] = true; delete HUB_GUN_IMG[key]; try { drawHubPreviews(performance.now()); } catch (e) {} };
      // 猫猫激战原版 xzguns 3D 枪模离线渲染图（每把枪每种枪皮一张，带真实皮肤材质）
      img.src = cfGameBase() + 'hubpreview/guns/' + gun + '/' + pre + '.webp?v=20261219l';
      HUB_GUN_IMG[key] = img;
    }
    return HUB_GUN_IMG[key];
  }
  function drawHubGunBackdrop(ctx, W, H) {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FBF8F0'); bg.addColorStop(1, '#E7DFD0');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(20,20,20,0.07)'; ctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 31) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); ctx.stroke(); }
    for (var gy = 0; gy < H; gy += 31) { ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(W, gy + .5); ctx.stroke(); }
  }
  function drawHubGunLabels(ctx, gun, skin, W, H) {
    var meta = hubSkinMeta(skin);
    ctx.fillStyle = '#E4561C'; ctx.font = '800 15px Consolas,"Courier New",monospace'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText(meta.en + ' · ' + (GUN_CN[gun] || gun).toUpperCase(), 18, 16);
    var lbl = String(typeof skinLabel === 'function' ? skinLabel(skin) : (skin || '默认涂装')).slice(0, 24);
    ctx.font = '800 14px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.textBaseline = 'middle';
    var tw = Math.min(W - 110, ctx.measureText(lbl).width + 20);
    ctx.fillStyle = 'rgba(247,244,236,0.94)'; ctx.fillRect(10, H - 38, tw + 6, 28);
    ctx.strokeStyle = '#141414'; ctx.lineWidth = 2; ctx.strokeRect(10, H - 38, tw + 6, 28);
    ctx.fillStyle = '#141414'; ctx.fillText(lbl, 20, H - 23);
    ctx.strokeStyle = 'rgba(20,20,20,0.25)'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.arc(W - 52, H - 50, 22, 0, Math.PI * 2); ctx.moveTo(W - 82, H - 50); ctx.lineTo(W - 22, H - 50);
    ctx.moveTo(W - 52, H - 80); ctx.lineTo(W - 52, H - 20); ctx.stroke();
    ctx.baseline = 'alphabetic';
  }
  function drawHubGun(cv, gun, skin, now) {
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    drawHubGunBackdrop(ctx, W, H);
    var img = hubGunImage(gun, skin);
    if (!img) { try { drawHubGunLegacy(cv, gun, skin, now); } catch (e) {} return; }
    if (!img.__ready) {
      ctx.fillStyle = '#7A7468'; ctx.font = '800 15px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('真实枪模加载中…', W / 2, H / 2); ctx.textAlign = 'left';
      drawHubGunLabels(ctx, gun, skin, W, H);
      return;
    }
    ctx.save();
    try { ctx.imageSmoothingEnabled = false; } catch (e) {}
    ctx.shadowColor = 'rgba(20,20,20,0.26)'; ctx.shadowBlur = 9; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 7;
    ctx.drawImage(img, 0, 0, W, H);
    ctx.restore();
    drawHubGunLabels(ctx, gun, skin, W, H);
  }
  function drawHubGunLegacy(cv, gun, skin, now) {
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    // 背景：奶油网格 + 十字准星
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FBF8F0'); bg.addColorStop(1, '#E7DFD0');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(20,20,20,0.07)'; ctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 31) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); ctx.stroke(); }
    for (var gy = 0; gy < H; gy += 31) { ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(W, gy + .5); ctx.stroke(); }
    var meta = hubSkinMeta(skin), c1 = meta.c, c2 = meta.c2;
    var pat = skin ? String(skin).split(':')[0] : 'default';
    if (pat.indexOf('xzp_') === 0) pat = 'xzp';
    else if (/^rank\d?$/.test(pat)) pat = 'rank';
    var G = HUB_GUN_GEO[gun] || HUB_GUN_GEO.ar;
    var extent = G.bw + G.bl + G.st + 110;
    var sc = Math.min(1.65, (W - 110) / extent);
    var cx = W / 2 - (G.bl - G.st) * sc * 0.13, cy = H * 0.54 + Math.sin((now || 0) / 760) * 3;
    var grad = ctx.createLinearGradient(-G.bw / 2, -G.bh / 2, G.bw / 2, G.bh / 2);
    grad.addColorStop(0, c2); grad.addColorStop(0.5, c1); grad.addColorStop(1, c2);
    var dark = 'rgba(12,14,18,0.72)', line = '#141414';
    function shape(pts, fill, lw) {
      ctx.beginPath();
      for (var i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
      ctx.closePath(); ctx.fillStyle = fill || grad; ctx.fill();
      if (lw !== 0) { ctx.strokeStyle = line; ctx.lineWidth = lw || 6; ctx.lineJoin = 'round'; ctx.stroke(); }
    }
    function rr(x, y, w, h, fill, lw) {
      ctx.fillStyle = fill || grad; ctx.fillRect(x, y, w, h);
      if (lw !== 0) { ctx.strokeStyle = line; ctx.lineWidth = lw || 6; ctx.strokeRect(x, y, w, h); }
    }
    function circle(x, y, r, fill, lw) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill || grad; ctx.fill();
      if (lw !== 0) { ctx.strokeStyle = line; ctx.lineWidth = lw || 6; ctx.stroke(); }
    }
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    // 枪托
    if (G.st > 0) {
      shape([[-G.bw / 2 - G.st, -G.bh * 0.30], [-G.bw / 2 + 2, -G.bh * 0.32], [-G.bw / 2 + 2, G.bh * 0.30], [-G.bw / 2 - G.st * 0.66, G.bh * 0.50], [-G.bw / 2 - G.st, G.bh * 0.14]], grad, 7);
      shape([[-G.bw / 2 - G.st * 0.72, G.bh * 0.10], [-G.bw / 2 - G.st * 0.36, G.bh * 0.08], [-G.bw / 2 - G.st * 0.36, G.bh * 0.34], [-G.bw / 2 - G.st * 0.72, G.bh * 0.40]], dark, 3);
    }
    // 枪管 + 枪口
    rr(G.bw / 2, -G.bh * 0.32, G.bl, G.bh * 0.26, grad, 6);
    rr(G.bw / 2 + G.bl - 12, -G.bh * 0.40, 20, G.bh * 0.42, dark, 4);
    if (G.pump) {
      rr(G.bw / 2 + G.bl * 0.26, G.bh * 0.02, G.bl * 0.46, G.bh * 0.34, grad, 6);
      for (var pi = 0; pi < 4; pi++) rr(G.bw / 2 + G.bl * 0.30 + pi * 21, G.bh * 0.06, 7, G.bh * 0.26, dark, 0);
    }
    if (G.bipod) {
      shape([[G.bw / 2 + G.bl * 0.55, G.bh * 0.18], [G.bw / 2 + G.bl * 0.62, G.bh * 0.2], [G.bw / 2 + G.bl * 0.42, G.bh + 38], [G.bw / 2 + G.bl * 0.3, G.bh + 38]], dark, 4);
      shape([[G.bw / 2 + G.bl * 0.68, G.bh * 0.18], [G.bw / 2 + G.bl * 0.76, G.bh * 0.2], [G.bw / 2 + G.bl * 0.96, G.bh + 38], [G.bw / 2 + G.bl * 0.84, G.bh + 38]], dark, 4);
    }
    // 机匣主体（加发光）
    ctx.save(); ctx.shadowColor = c1; ctx.shadowBlur = 16; rr(-G.bw / 2, -G.bh / 2, G.bw, G.bh, grad, 7); ctx.restore();
    rr(-G.bw / 2 + 8, -G.bh / 2 + 7, G.bw - 16, 7, 'rgba(255,255,255,0.28)', 0);
    rr(-G.bw * 0.34, 0, G.bw * 0.36, G.bh * 0.34, dark, 3);
    for (var si = 0; si < 3; si++) circle(-G.bw * 0.3 + si * 21, G.bh * 0.17, 3.4, c2, 1.5);
    rr(G.bw * 0.32, -G.bh * 0.12, G.bw * 0.1, G.bh * 0.24, dark, 3);
    // 左轮弹巢
    if (G.cyl) {
      circle(-G.bw * 0.06, 0, 31, dark, 6);
      for (var ci = 0; ci < 6; ci++) { var ca = ci / 6 * Math.PI * 2; circle(-G.bw * 0.06 + Math.cos(ca) * 18, Math.sin(ca) * 18, 5, c2, 2); }
    }
    // 弹匣 / 弹鼓
    if (G.curve) {
      shape([[G.mx, G.bh / 2 - 2], [G.mx + G.mw, G.bh / 2 - 2], [G.mx + G.mw + 14, G.bh / 2 + G.mh * 0.55], [G.mx + G.mw + 2, G.bh / 2 + G.mh], [G.mx - 6, G.bh / 2 + G.mh * 0.92], [G.mx + 6, G.bh / 2 + G.mh * 0.48]], grad, 6);
    } else if (G.mw && G.mh) {
      shape([[G.mx, G.bh / 2 - 2], [G.mx + G.mw, G.bh / 2 - 2], [G.mx + G.mw - 5, G.bh / 2 + G.mh], [G.mx - 5, G.bh / 2 + G.mh]], grad, 6);
      rr(G.mx - 4, G.bh / 2 + G.mh - 7, G.mw + 4, 9, dark, 3);
    }
    if (G.drum) {
      circle(10, G.bh / 2 + 38, 47, grad, 7);
      circle(10, G.bh / 2 + 38, 24, dark, 4);
      for (var di = 0; di < 8; di++) { var da = di / 8 * Math.PI * 2; circle(10 + Math.cos(da) * 36, G.bh / 2 + 38 + Math.sin(da) * 36, 5, dark, 2); }
    }
    // 握把
    shape([[G.gx, G.bh / 2 - 2], [G.gx + 44, G.bh / 2 - 2], [G.gx + 50, G.bh / 2 + G.gh], [G.gx + 10, G.bh / 2 + G.gh]], dark, 7);
    for (var gi = 0; gi < 4; gi++) rr(G.gx + 14 + gi * 2, G.bh / 2 + 20 + gi * 17, 26 - gi * 2, 5, 'rgba(255,255,255,0.18)', 0);
    // 扳机护圈
    ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(G.gx + 44, G.bh / 2 + 16, 19, 0.05, Math.PI * 0.92); ctx.stroke();
    // 瞄准镜
    if (G.sc) {
      var sw = G.sc === 2 ? G.bw * 0.72 : G.bw * 0.46, sx = -G.bw * 0.18, sy = -G.bh / 2 - 34;
      rr(-G.bw * 0.28, -G.bh / 2 - 10, G.bw * 0.5, 9, dark, 2);
      rr(sx, sy, sw, 25, dark, 6);
      circle(sx + 3, sy + 12, 14, c2, 5); circle(sx + sw - 4, sy + 12, 12, c2, 5);
      rr(sx + 18, sy + 6, sw - 38, 5, 'rgba(255,255,255,0.25)', 0);
      if (G.sc === 2) { rr(sx + sw * 0.36, sy - 8, 7, 18, dark, 2); rr(sx + sw * 0.62, sy - 8, 7, 18, dark, 2); }
    }
    // 皮肤花纹（机匣区域裁剪）
    ctx.save(); ctx.beginPath(); ctx.rect(-G.bw / 2, -G.bh / 2, G.bw, G.bh); ctx.clip();
    if (pat === 'harvest') {
      ctx.strokeStyle = c2; ctx.globalAlpha = 0.55; ctx.lineWidth = 4;
      for (var hx = -G.bw; hx < G.bw; hx += 24) { ctx.beginPath(); ctx.moveTo(hx, -G.bh); ctx.lineTo(hx + G.bh, G.bh); ctx.stroke(); }
      ctx.fillStyle = '#FFE27A'; for (var hi = 0; hi < 10; hi++) ctx.fillRect(-G.bw / 2 + ((hi * 37) % G.bw), -G.bh / 2 + ((hi * 17) % G.bh), 5, 3);
    } else if (pat === 'core') {
      ctx.strokeStyle = '#54D6E3'; ctx.lineWidth = 3; ctx.globalAlpha = 0.85;
      for (var co = 0; co < 3; co++) { ctx.beginPath(); ctx.moveTo(-G.bw / 2 + 16, -G.bh / 2 + 14 + co * 12); ctx.lineTo(-G.bw / 2 + G.bw * (0.35 + co * 0.16), -G.bh / 2 + 14 + co * 12); ctx.lineTo(-G.bw / 2 + G.bw * (0.46 + co * 0.16), -G.bh / 2 + 26 + co * 12); ctx.stroke(); }
    } else if (pat === 'rank') {
      ctx.fillStyle = c2; ctx.globalAlpha = 0.45;
      for (var ri = 0; ri < 7; ri++) { var rx = -G.bw / 2 + ri * 32 - 10; ctx.beginPath(); ctx.moveTo(rx, -G.bh / 2); ctx.lineTo(rx + 14, -G.bh / 2 + G.bh / 2); ctx.lineTo(rx, G.bh / 2); ctx.lineTo(rx + 8, G.bh / 2); ctx.lineTo(rx + 22, -G.bh / 2 + G.bh / 2); ctx.lineTo(rx + 8, -G.bh / 2); ctx.closePath(); ctx.fill(); }
    } else if (pat === 'blossom') {
      ctx.fillStyle = '#FFB0D0'; ctx.globalAlpha = 0.8;
      for (var bi = 0; bi < 12; bi++) { var bxp = -G.bw / 2 + 14 + ((bi * 47) % Math.max(20, G.bw - 28)), byp = -G.bh / 2 + 8 + ((bi * 23) % Math.max(10, G.bh - 16)); ctx.beginPath(); ctx.ellipse(bxp, byp, 5, 2.8, bi * 0.7, 0, Math.PI * 2); ctx.fill(); }
    } else if (pat === 'manga') {
      ctx.strokeStyle = '#101014'; ctx.globalAlpha = 0.7; ctx.lineWidth = 3;
      for (var mi = 0; mi < 4; mi++) { ctx.beginPath(); ctx.moveTo(-G.bw / 2 + 8, -G.bh / 2 + 9 + mi * 12); ctx.quadraticCurveTo(0, -G.bh / 2 + 2 + mi * 14, G.bw / 2 - 8, -G.bh / 2 + 11 + mi * 11); ctx.stroke(); }
      ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.5; ctx.fillRect(-G.bw / 2 + G.bw * 0.58, -G.bh / 2, 10, G.bh);
    } else if (pat === 'frost') {
      ctx.strokeStyle = '#E8FAFF'; ctx.globalAlpha = 0.85; ctx.lineWidth = 2.4;
      for (var fi = 0; fi < 6; fi++) {
        var fx = -G.bw / 2 + 24 + fi * (G.bw - 48) / 5, fy = -G.bh / 2 + (fi % 2 ? 18 : G.bh - 16), fr = 7 + (fi % 3) * 2;
        for (var fa = 0; fa < 3; fa++) { var an = fa * Math.PI / 3; ctx.beginPath(); ctx.moveTo(fx - Math.cos(an) * fr, fy - Math.sin(an) * fr); ctx.lineTo(fx + Math.cos(an) * fr, fy + Math.sin(an) * fr); ctx.stroke(); }
      }
    } else if (pat === 'xzp') {
      var cols = [c2, c1, '#2B2B2B', '#E9E2D0'];
      ctx.globalAlpha = 0.55;
      for (var xi = 0; xi < 22; xi++) { ctx.fillStyle = cols[xi % cols.length]; ctx.fillRect(-G.bw / 2 + ((xi * 53) % G.bw), -G.bh / 2 + ((xi * 29) % G.bh), 18 + (xi % 3) * 8, 9 + (xi % 2) * 6); }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (var si2 = 0; si2 < 5; si2++) ctx.fillRect(-G.bw / 2 + 10, -G.bh / 2 + 6 + si2 * 8, G.bw - 20, 2);
    }
    ctx.restore();
    ctx.restore();
    // 文字角标
    ctx.fillStyle = '#E4561C'; ctx.font = '800 15px Consolas,"Courier New",monospace'; ctx.textBaseline = 'top';
    ctx.fillText(meta.en + ' · ' + (GUN_CN[gun] || gun).toUpperCase(), 18, 16);
    ctx.fillStyle = '#141414'; ctx.font = '800 14px "PingFang SC","Microsoft YaHei",sans-serif';
    var lbl = String(typeof skinLabel === 'function' ? skinLabel(skin) : (skin || '默认涂装')).slice(0, 24);
    ctx.fillText(lbl, 18, H - 28);
    // 右下装饰
    ctx.strokeStyle = 'rgba(20,20,20,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W - 52, H - 50, 22, 0, Math.PI * 2); ctx.moveTo(W - 82, H - 50); ctx.lineTo(W - 22, H - 50); ctx.moveTo(W - 52, H - 80); ctx.lineTo(W - 52, H - 20); ctx.stroke();
  }
  function drawHubPreviews(now) {
    if (!root || root.style.display === 'none' || !S.open || S.gameOpen) return;
    now = now || performance.now();
    var od = (tmLook().skin) || {};
    var cc = document.getElementById('cf-char-pv');
    if (cc && typeof game !== 'undefined' && game && game.renderer && game.ui && game.player) {
      try {
        var nm = (typeof Account !== 'undefined' && Account.name) || 'Steve';
        var skinId = od.skin || null;
        if (skinId && typeof Skins !== 'undefined' && Skins.load) {
          if (S.loadedSkin !== skinId) { S.loadedSkin = skinId; try { Skins.load(skinId).catch(function () {}); } catch (e) {} }
        }
        if (S.charYaw === undefined) S.charYaw = 3.5;
        if (S.charPrevT && !S.charDrag && (!S.charLastManual || now - S.charLastManual > 1400)) {
          S.charYaw += Math.min(0.12, Math.max(0, (now - S.charPrevT) / 1000)) * 0.72;
        }
        S.charPrevT = now;
        var cw0 = cc.width, ch0 = cc.height;
        var c = cc.getContext('2d');
        c.clearRect(0, 0, cw0, ch0);
        // 3D 旋转台：固定地面阴影 + 虚线环，角色模型 360° 转动（拖动可手动转）
        try {
          c.save();
          var gr = c.createRadialGradient(cw0 / 2, ch0 - 18, 3, cw0 / 2, ch0 - 18, cw0 * 0.44);
          gr.addColorStop(0, 'rgba(20,20,20,0.24)'); gr.addColorStop(0.55, 'rgba(20,20,20,0.10)'); gr.addColorStop(1, 'rgba(20,20,20,0)');
          c.fillStyle = gr; c.beginPath(); c.ellipse(cw0 / 2, ch0 - 17, cw0 * 0.38, 14, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(20,20,20,0.30)'; c.lineWidth = 2; c.setLineDash([5, 5]);
          c.beginPath(); c.ellipse(cw0 / 2, ch0 - 17, cw0 * 0.30, 10, 0, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
          c.restore();
        } catch (e) {}
        var prevLook = null;
        try {
          if (typeof Skins !== 'undefined' && Skins.preview) prevLook = Skins.preview();
          if (typeof Skins !== 'undefined' && Skins.setPreview) Skins.setPreview(od);
          var pv = game.renderer.playerPreview(game, game.ui, 0, 0, cw0, ch0, { yaw: S.charYaw });
          if (pv) {
            c.imageSmoothingEnabled = (pv.width !== cw0 || pv.height !== ch0);
            c.drawImage(pv, 0, 0, cw0, ch0);
          } else {
            c.fillStyle = '#E7DFD0'; c.fillRect(0, 0, cw0, ch0);
            c.fillStyle = '#141414'; c.font = '800 16px "PingFang SC",sans-serif'; c.textAlign = 'center'; c.fillText('角色预览加载中…', cw0 / 2, ch0 / 2); c.textAlign = 'left';
          }
        } catch (e) {} finally {
          try { if (typeof Skins !== 'undefined' && Skins.setPreview) Skins.setPreview(prevLook); } catch (e) {}
        }
        // 3D 角标
        try {
          c.fillStyle = '#FF5A1F'; c.fillRect(cw0 - 54, 8, 46, 20);
          c.fillStyle = '#fff'; c.font = '900 11px Consolas,monospace'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('3D', cw0 - 31, 18); c.textAlign = 'left';
        } catch (e) {}
        // 装饰小图标
        var bx = 10, by = 10;
        try {
          if (typeof Cosmetics !== 'undefined' && Cosmetics.drawIcon) {
            ['cape', 'hat', 'pet'].forEach(function (k) {
              if (od[k]) { Cosmetics.drawIcon(c, k + ':' + od[k], bx, by, 26, false); bx += 30; }
            });
          }
        } catch (e) {}
        // 名字/前缀显示在右侧信息栏，canvas 上不再压名牌，避免挡住脚部皮肤
      } catch (e) {}
    }
    var gc = document.getElementById('cf-gun-pv');
    if (gc) {
      try {
        var gun = S.gun || 'ar';
        var eqm = eqMap();
        var skin = (Object.prototype.hasOwnProperty.call(S, 'pvSkin') && S.pvSkin !== undefined) ? S.pvSkin : (eqm[gun] || null);
        drawHubGun(gc, gun, skin, now);
        var cap = document.getElementById('cf-gun-cap');
        if (cap && S.tab === 'home') cap.innerHTML = '<b>' + esc(GUN_CN[gun] + ' · ' + skinLabel(skin)) + '</b> · 主武器当前枪皮';
      } catch (e) {}
    }
    var cn = document.getElementById('cf-char-name');
    if (cn) {
      try { cn.textContent = ((typeof Account !== 'undefined' && Account.name) || 'Steve') + (od.pre ? ' · ' + lookName('pre', od.pre) : ''); } catch (e) {}
    }
  }

  function renderBody() {
    if (!bodyEl) return;
    updateAccountBadge();
    var tabs = root.querySelectorAll('.cf-tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].getAttribute('data-tab') === S.tab);
    bodyEl.innerHTML = S.tab === 'skins' ? renderSkins() : S.tab === 'sync' ? renderSync() : renderHome();
    bodyEl.scrollTop = 0;
    S.pvT = 0;
    setTimeout(function () { try { drawHubPreviews(performance.now()); } catch (e) {} }, 30);
    setTimeout(function () { try { drawHubPreviews(performance.now()); } catch (e) {} }, 500);
  }

  function openHub(g) {
    try { g = g || window.game; } catch (e) {}
    try { g && g.ui && g.ui.hideInput && g.ui.hideInput(); } catch (e) {}
    ensureDom();
    syncFromCat();
    root.style.display = 'block';
    try { document.documentElement.classList.add('cf-hub-open'); if (document.body) document.body.classList.add('cf-hub-open'); } catch (e) {}
    S.open = true;
    S.charPrevT = 0; S.charDrag = null;
    showHubView();
    renderBody();
  }

  function showHubView() {
    if (!root) return;
    S.gameOpen = false;
    gameEl.style.display = 'none';
    document.getElementById('cf-main').style.display = 'flex';
    try { if (frameEl) frameEl.src = 'about:blank'; } catch (e) {}
    window.__tmcPotatoActive = false;
    renderBody();
  }

  function closeGame() {
    syncFromCat();
    showHubView();
    updateAccountBadge();
  }

  function closeHub() {
    syncFromCat();
    try { document.documentElement.classList.remove('cf-hub-open'); if (document.body) document.body.classList.remove('cf-hub-open'); } catch (e) {}
    if (root) root.style.display = 'none';
    S.open = false;
    S.gameOpen = false;
    try { if (frameEl) frameEl.src = 'about:blank'; } catch (e) {}
    window.__tmcPotatoActive = false;
  }

  function openTinyWardrobe() {
    closeHub();
    try {
      var g = window.game;
      if (typeof Cosmetics !== 'undefined' && Cosmetics.openWardrobe) Cosmetics.openWardrobe(g, null, 'cape');
      else if (typeof WardrobeScreen !== 'undefined') g.ui.open(new WardrobeScreen(g, null));
    } catch (e) {}
  }

  function runMode(mode) {
    ensureDom();
    var m = MODES.filter(function (x) { return x.k === mode; })[0];
    var label = mode === 'lobby' ? '完整大厅' : (mode === 'winter' ? '猫猫激战 · 霜华签到' : (m ? m.title : mode));
    S.gameMode = label;
    S.gameOpen = true;
    root.style.display = 'block';
    S.open = true;
    document.getElementById('cf-main').style.display = 'none';
    gameEl.style.display = 'flex';
    document.getElementById('cf-gmode').textContent = '正在进入 · ' + label;
    window.__tmcPotatoActive = true;
    var pushAccount = function () {
      try {
        if (!frameEl || !frameEl.contentWindow) return;
        var ad = (typeof Account !== 'undefined' && Account.loggedIn && Account.data) || null;
        var od = ad || readOffline() || {};
        var name = String(od.name || (typeof Account !== 'undefined' && Account.name) || 'Steve').slice(0, 16);
        var tokenName = String(od.tokenName || name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'Player';
        var owned = [];
        try { owned = (typeof Cosmetics !== 'undefined' && Cosmetics.owned) ? Cosmetics.owned() : (od.owned || []); } catch (e) { owned = od.owned || []; }
        frameEl.contentWindow.postMessage({ type: 'cf-sync-account', account: { token: 'off:' + tokenName, name: name, owned: owned, super: 1, skin: Object.assign({}, od.skin || {}) } }, '*');
      } catch (e) {}
    };
    var go = function () {
      var qs = [];
      if (mode && mode !== 'lobby' && mode !== 'winter') qs.push('auto=' + encodeURIComponent(mode));
      if (mode === 'winter') qs.push('winter=1');
      try {
        var rb = (typeof RoomService !== 'undefined' && RoomService.base) ? RoomService.base() : '';
        if (rb) qs.push('rooms=' + encodeURIComponent((rb || '').replace(/\/+$/, '') + '/catfight-api'));
      } catch (e) {}
      var u = cfGameBase() + 'index.html' + (qs.length ? '?' + qs.join('&') : '');
      frameEl.onload = function () { pushAccount(); setTimeout(pushAccount, 400); setTimeout(pushAccount, 1200); setTimeout(pushAccount, 2600); };
      frameEl.src = u;
      frameEl.focus();
      setTimeout(pushAccount, 600); setTimeout(pushAccount, 1600); setTimeout(pushAccount, 3200);
    };
    try {
      Promise.resolve(syncToCat(window.game)).then(function () { setTimeout(go, 80); }).catch(go);
    } catch (e) { go(); }
  }

  if (!window.__cfHubPvTimer) { window.__cfHubPvTimer = setInterval(function () { try { if (root && root.style.display !== 'none' && S.open && !S.gameOpen) drawHubPreviews(performance.now()); } catch (e) {} }, 90); }
  window.__catFightOpen = openHub;
  window.__catFightHubOpen = openHub;
  window.__tmcOpenWinterSign = function (g) { openHub(g || window.game); runMode('winter'); };
  window.__tmcOpenCatFightHub = openHub;
  window.__tmcOpenPotatoNative = openHub;
  window.__tmcOpenPotato = function () { openHub(window.game); };
  window.__openCatFight = function () { openHub(window.game); };
  window.__catFightSync = { to: syncToCat, from: syncFromCat, eq: eqMap, catalog: catCatalog };

  // 标题界面按钮：和「活动中心」一排的第 2 个（蓝底）
  function patchTitle() {
    if (typeof TitleScreen === 'undefined' || !TitleScreen.prototype || !TitleScreen.prototype.layout) { setTimeout(patchTitle, 300); return; }
    if (TitleScreen.prototype.layout.__catFight) return;
    TitleScreen.prototype.layout.__catFight = true;
    var old = TitleScreen.prototype.layout;
    TitleScreen.prototype.layout = function () {
      var r = old.apply(this, arguments), g = this.game, self = this;
      var apply = function () {
        try {
          var ws = self.widgets || [];
          var btn = ws.find(function (w) { var l = String(typeof w.label === 'function' ? w.label() : w.label); return l.indexOf('猫猫激战') >= 0 || l.indexOf('土豆史诗') >= 0; });
          if (!btn) {
            var act = ws.find(function (w) { var l = String(typeof w.label === 'function' ? w.label() : w.label); return l.indexOf('活动中心') >= 0; });
            if (act) {
              btn = { x: act.x, y: act.y + 22, w: act.w, h: act.h, blue: true, label: '🐱 猫猫激战', tip: ['猫猫激战内置中心（奶油 UI）：排位/匹配/组队/团竞/热区/爆破/搜打撤/训练靶场', '枪皮管理 · 皮肤与装饰和 TinyMC 同步 · 真人联机走 p2p'] };
              ws.push(btn);
            }
          }
          if (btn) {
            btn.label = '🐱 猫猫激战'; btn.blue = true; btn.gold = false;
            btn.tip = ['猫猫激战内置中心（奶油 UI）：排位/匹配/组队/团竞/热区/爆破/搜打撤/训练靶场', '枪皮管理 · 皮肤与装饰和 TinyMC 同步 · 真人联机走 p2p'];
            btn.onClick = function () { openHub(g); };
          }
        } catch (e) {}
      };
      apply(); setTimeout(apply, 0);
      return r;
    };
  }
  /* 猫猫激战已删除：不再添加标题界面入口 */
})();

// 创建房间的存档选择界面：只保留「用这个存档开房间 / 创建新的世界 / 取消」，避免其它扩展按钮盖住取消
(function () {
  if (window.__tmcHostPickerClean || typeof WorldListScreen === 'undefined' || !WorldListScreen.prototype) return;
  window.__tmcHostPickerClean = true;
  var wl = WorldListScreen.prototype.layout;
  WorldListScreen.prototype.layout = function () {
    var r = wl.call(this);
    if (this.hostMode) {
      try {
        var keep = [];
        for (var i = 0; i < (this.widgets || []).length; i++) {
          var w = this.widgets[i];
          if (!w) continue;
          var l = typeof w.label === 'function' ? w.label() : w.label;
          if (l === '用这个存档开房间' || l === '创建新的世界' || l === '取消') keep.push(w);
        }
        this.widgets = keep;
      } catch (e) {}
    }
    return r;
  };
  if (WorldListScreen.prototype.drawExtra) {
    var wdraw = WorldListScreen.prototype.drawExtra;
    WorldListScreen.prototype.drawExtra = function (ui) {
      var r = wdraw.call(this, ui);
      if (this.hostMode && this.worlds && !this.worlds.length) {
        try { Font.center(ui.ctx, '还没有单人存档：点下面「创建新的世界」直接开一个房间', ui.w / 2, (this.listTop + this.listBottom) / 2, '#A0A0A0'); } catch (e) {}
      }
      return r;
    };
  }
})();

// ===========================================================================
// 纯网页版登录界面（不再使用 B站 Toy SDK）：
//   - 用 B站 Toy「TinyMC 通行证」获取 8 位识别码 → 回来「识别码登录」
//   - 或离线登录（无云存档）
// 这里覆盖前面遗留的 B站 一键登录 / Toy 授权弹窗按钮。
// ===========================================================================
(function () {
  window.TMC_PASS_TOY_URL = window.TMC_PASS_TOY_URL || 'https://www.bilibili.com/toy/tinymc-pass/index.html';
  function openPassToy() {
    var url = window.TMC_PASS_TOY_URL;
    var w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) { w = null; }
    if (!w) { try { location.href = url; } catch (e) {} }
  }
  function cleanCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); }

  // ---- 启动登录引导 ----
  if (window.LoginGateScreen && window.LoginGateScreen.prototype) {
    var G = window.LoginGateScreen.prototype;
    G._initEnv = function () { this._env = 'web'; };
    G.layout = function () {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.noteColor = this.noteColor || '#A0A0A0';
      this.addField('code', cx - 132, hy - 16, 264, '识别码（8 位，在 B站 Toy「TinyMC 通行证」里获取）', 12, cleanCode);
      this.widgets = [{
        x: cx - 132, y: hy + 18, w: 140, h: 22, gold: true,
        label: this.busy ? '正在登录…' : '用识别码登录',
        onClick: function () { self.login(); }
      }, {
        x: cx + 12, y: hy + 18, w: 120, h: 22, label: '去通行证获取',
        onClick: function () {
          openPassToy();
          self.note = '在通行证 Toy 里授权并复制 8 位识别码，回到这里粘贴登录';
          self.noteColor = '#FFD24A';
          self.layout();
        }
      }, {
        x: cx - 132, y: hy + 48, w: 264, h: 20, label: '离线登录（自己起个名字，无云存档）',
        onClick: function () { self.offline(); }
      }];
    };
    G.say = function (t, bad) { this.note = String(t || ''); this.noteColor = bad ? '#FF6060' : '#FFD24A'; if (this.game.ui.screen === this) this.layout(); };
    G.submit = function () { this.login(); };
    G.login = function () {
      var self = this;
      if (this.busy) return;
      var code = cleanCode(this.code);
      if (code.length < 8) { this.say('请输入 8 位识别码（在「TinyMC 通行证」Toy 里获取）', true); return; }
      this.busy = true; this.note = '正在向服务器验证识别码…'; this.noteColor = '#FFD24A'; this.layout();
      Promise.resolve().then(function () { return Account.useBiliCode(code); }).then(function () {
        self.busy = false;
        self.enter();
      }, function (e) {
        self.busy = false;
        self.say((e && e.message) || '识别码不对', true);
      });
    };
    G.toyLogin = function () { this.say('网页版不需要 B站 授权：请用「TinyMC 通行证」获取识别码后登录', true); };
    G.nameLogin = function () { this.say('请用「TinyMC 通行证」识别码登录', true); };
    G.drawExtra = function (ui) {
      var nt = this.note; this.note = ''; this.drawFields(ui); this.note = nt;
      Font.center(ui.ctx, '纯网页版登录：用「TinyMC 通行证」Toy 的 8 位识别码', ui.w / 2, 44, '#FB7299');
      Font.center(ui.ctx, '① 点「去通行证获取」→ B站 Toy 里授权并复制识别码', ui.w / 2, 62, '#A0A0A0');
      Font.center(ui.ctx, '② 回到这里粘贴 → 登录后自动同步关注 / 三连解锁状态', ui.w / 2, 76, '#A0A0A0');
      if (this.note) Font.center(ui.ctx, fitText(this.note, ui.w - 12), ui.w / 2, ui.h - 68, this.noteColor || '#A0A0A0');
    };
  }

  // ---- 账号 →「用识别码登录…」界面：去掉旧的 B站 一键获取 Toy 按钮 ----
  if (typeof LoginScreen !== 'undefined' && LoginScreen.prototype) {
    LoginScreen.prototype.layout = function () {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2);
      this.fields = {};
      this.noteColor = this.noteColor || '#A0A0A0';
      this.addField('code', cx - 132, hy - 16, 264, '识别码（8 位，在 B站 Toy「TinyMC 通行证」里获取）', 12, cleanCode);
      this.widgets = [{
        x: cx - 132, y: hy + 18, w: 132, h: 22, gold: true,
        label: '用识别码登录', onClick: () => this.useCode()
      }, {
        x: cx + 12, y: hy + 18, w: 120, h: 22,
        label: '去通行证获取', onClick: () => {
          openPassToy();
          this.note = '在通行证 Toy 里复制 8 位识别码，回到这里粘贴登录';
          this.noteColor = '#FFD24A';
          this.layout();
        }
      }, {
        x: cx - 132, y: u.h - 30, w: 120, h: 18,
        label: '返回', onClick: () => this.back()
      }];
    };
  }
})();

// ===========================================================================
// 猫猫激战已删除：移除标题界面入口，并封掉旧的内置中心打开入口
// ===========================================================================
(function () {
  window.__tmcOpenCatFight = function () {};
  window.__openCatFight = function () {};
  window.__tmcPotatoActive = false;
  try {
    if (typeof TitleScreen !== 'undefined' && TitleScreen.prototype && TitleScreen.prototype.layout) {
      var oldTL = TitleScreen.prototype.layout;
      if (!oldTL.__tmcNoCatFight) {
        var wrapped = function () {
          var r = oldTL.apply(this, arguments);
          try {
            this.widgets = (this.widgets || []).filter(function (w) {
              var l = String(typeof w.label === 'function' ? w.label() : (w.label || ''));
              return l.indexOf('猫猫激战') < 0 && l.indexOf('🐱') < 0;
            });
          } catch (e) {}
          return r;
        };
        wrapped.__tmcNoCatFight = true;
        TitleScreen.prototype.layout = wrapped;
      }
    }
  } catch (e) {}
})();

// ===========================================================================
// 社交卡片（QQ 风格）：世界大厅 / 好友私聊支持房间邀请卡、玩家名片、礼物卡，
// 并在游戏暂停菜单里也能直接打开好友和世界大厅。
// ===========================================================================
(function () {
  if (window.__TMC_SOCIAL_CARDS_V1__) return;
  window.__TMC_SOCIAL_CARDS_V1__ = true;
  var BASE = 'https://api.catmeowgo.top/tinymc';

  function me() {
    var n = (typeof Account !== 'undefined' && Account.loggedIn && Account.name) || 'Steve';
    return { openId: 'tinymc:' + n, name: n };
  }
  function api(path, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    var opt = { method: body ? 'POST' : 'GET', cache: 'no-store' };
    if (body) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
    if (ctl) opt.signal = ctl.signal;
    return fetch(BASE + path, opt).then(function (r) {
      return r.text().then(function (t) {
        var d = {}; try { d = JSON.parse(t || '{}'); } catch (e) {}
        if (!r.ok || d.ok === false) {
          var err = new Error(d.error || ('HTTP ' + r.status));
          err.coins = d.coins;
          throw err;
        }
        return d;
      });
    }, function (e) {
      if (e && e.name === 'AbortError') throw new Error('服务器超时');
      throw new Error('服务器连不上：' + (e && e.message || e));
    }).then(function (d) { if (timer) clearTimeout(timer); return d; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function hhmm(at) {
    var d = new Date(at || Date.now());
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // 当前皮肤头像（dataURL），失败就用名字首字色块
  var headCache = null, headKey = null;
  function myHeadPromise() {
    try {
      var sk = (typeof Account !== 'undefined' && Account.data && Account.data.skin && Account.data.skin.skin) || '';
      if (headCache !== null && headKey === sk) return Promise.resolve(headCache);
      headKey = sk;
      function fromImg(src) {
        try {
          var cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
          var x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
          x.drawImage(src, 8, 8, 8, 8, 0, 0, 16, 16);
          headCache = cv.toDataURL('image/png'); return headCache;
        } catch (e) { return ''; }
      }
      if (!sk) {
        var st = null;
        try { st = game.renderer.images.steve; } catch (e) {}
        headCache = st ? fromImg(st) : '';
        return Promise.resolve(headCache);
      }
      if (typeof Skins !== 'undefined' && Skins.load) {
        return Skins.load(sk).then(function (cv) { return fromImg(cv); }, function () { headCache = ''; return ''; });
      }
    } catch (e) {}
    return Promise.resolve('');
  }
  var headImgs = {};
  function headImg(dataUrl) {
    if (!dataUrl || dataUrl.length > 8000) return null;
    var e = headImgs[dataUrl];
    if (e === false) return null;
    if (!e) { e = new Image(); headImgs[dataUrl] = e; e.onerror = function () { headImgs[dataUrl] = false; }; e.src = dataUrl; }
    return e.complete && e.naturalWidth ? e : null;
  }
  function fallbackColor(name) {
    var h = 0, s = String(name || '?');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return 'hsl(' + (h % 360) + ',55%,55%)';
  }
  function drawAvatar(c, dataUrl, name, x, y, sz) {
    var im = headImg(dataUrl);
    if (im) { c.imageSmoothingEnabled = false; c.drawImage(im, x, y, sz, sz); }
    else {
      c.fillStyle = fallbackColor(name); c.fillRect(x, y, sz, sz);
      Font.center(c, String(name || '?').slice(0, 1), x + sz / 2, y + Math.max(0, sz / 2 - 4), '#FFFFFF');
    }
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
  }
  function drawBadge(c, ch, x, y, sz, color) {
    c.fillStyle = color || '#3A7BD5'; c.fillRect(x, y, sz, sz);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
    Font.center(c, ch, x + sz / 2, y + Math.max(0, sz / 2 - 4), '#FFFFFF');
  }
  function roomCodeOfGame(g) {
    try { if (g && g.p2pHost && g.p2pHost.code) return String(g.p2pHost.code).toUpperCase(); } catch (e) {}
    return '';
  }
  function joinRoomFromCard(screen, code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!code) { screen.note = '房间号是空的'; return; }
    var g = screen.game;
    if (g.p2pHost) { screen.note = '你正在开房间，先退出房间再加入别人的房间'; return; }
    if (g.p2pGuest) { screen.note = '你已经在房间里了，退出当前房间后再点邀请卡'; return; }
    try { screen.game.ui.hideInput(); } catch (e) {}
    if (typeof joinLocalRoom === 'function') joinLocalRoom(g, code, screen);
    else screen.note = '当前版本不支持加入本地房间';
  }
  function openSenderCard(screen, m) {
    if (!m) return;
    var code = m.from || (m.card && m.card.from) || '';
    if (!code) return;
    var name = m.name || (m.card && m.card.fromName) || '玩家';
    try { screen.game.ui.hideInput(); } catch (e) {}
    screen.game.ui.open(new window.PersonCardScreen(screen.game, screen, { code: code, name: name, head: m.head || '' }));
  }
  function handleCardClick(screen, m) {
    var c = m && m.card;
    if (!c || !c.type) return;
    try { screen.game.ui.hideInput(); } catch (e) {}
    if (c.type === 'room') { joinRoomFromCard(screen, c.code); return; }
    if (c.type === 'user') {
      screen.game.ui.open(new window.PersonCardScreen(screen.game, screen, { code: c.code, name: c.name || '玩家', head: c.head || '' }));
      return;
    }
    if (c.type === 'gift') {
      var code = c.to || m.to || '';
      var name = c.toName || screen.friend && screen.friend.name || '好友';
      if (code) screen.game.ui.open(new window.PersonCardScreen(screen.game, screen, { code: code, name: name, head: '' }));
      return;
    }
  }
  function msgHeight(m) { return (m && m.card && m.card.type) ? 54 : 20; }
  function drawMsgRow(screen, ui, m, x, y, W, senderName, rows, selfMsg) {
    var c = ui.ctx, card = m && m.card && m.card.type ? m.card : null;
    var color = selfMsg ? '#FFD24A' : '#7FD8FF';
    if (card) {
      drawAvatar(c, m.head || '', m.name || senderName, x, y + 1, 16);
      Font.draw(c, fitText(String(senderName || m.name || '玩家'), Math.max(40, W - 64)), x + 20, y + 3, color);
      Font.draw(c, hhmm(m.at), x + Math.max(20, W - 28), y + 3, '#808080');
      var bx = x + 20, by = y + 15, bw = W - 22, bh = 34;
      drawCard(c, bx, by, bw, bh, card.type === 'gift' || card.type === 'room');
      if (card.type === 'room') {
        drawBadge(c, '房', bx + 5, by + 8, 18, '#3A7BD5');
        Font.draw(c, fitText('房间邀请 · ' + (card.code || ''), Math.max(40, bw - 38)), bx + 27, by + 6, '#FFFFFF');
        Font.draw(c, fitText('来自 ' + (card.fromName || m.name || senderName || '好友') + ' · 点击卡片加入', Math.max(40, bw - 38)), bx + 27, by + 19, '#9FDCFF');
      } else if (card.type === 'user') {
        drawAvatar(c, card.head || '', card.name || '玩家', bx + 5, by + 7, 20);
        Font.draw(c, fitText('玩家名片 · ' + (card.name || '玩家'), Math.max(40, bw - 36)), bx + 29, by + 6, '#FFFFFF');
        Font.draw(c, fitText('好友码 ' + (card.code || '') + ' · 点击查看资料', Math.max(40, bw - 36)), bx + 29, by + 19, '#A0D8FF');
      } else if (card.type === 'gift') {
        drawBadge(c, '礼', bx + 5, by + 8, 18, '#E8B830');
        Font.draw(c, fitText('礼物 · ' + (card.label || ('猫猫币 ×' + (card.amount || 0))), Math.max(40, bw - 38)), bx + 27, by + 6, '#FFE27A');
        Font.draw(c, fitText((card.fromName || m.name || '好友') + ' 送给 ' + (card.toName || '好友') + ' · 已到账', Math.max(40, bw - 38)), bx + 27, by + 19, '#FFD24A');
      }
      rows.push({
        x: x, y: y, w: W, h: 54, m: m,
        senderRect: { x: x, y: y, w: Math.max(20, W - 36), h: 14 },
        cardRect: { x: bx, y: by, w: bw, h: bh }
      });
    } else {
      drawAvatar(c, m.head || '', m.name || senderName, x, y + 3, 14);
      Font.draw(c, fitText(String(senderName || m.name || '玩家'), 76), x + 18, y + 3, color);
      Font.draw(c, fitText(String(m.text || ''), Math.max(40, W - 102)), x + 98, y + 3, selfMsg ? '#FFE9A8' : '#FFFFFF');
      rows.push({ x: x, y: y, w: W, h: 20, m: m, senderRect: { x: x, y: y, w: W, h: 20 } });
    }
  }
  function drawFieldManual(ui, screen, key, placeholder) {
    var r = screen.fields && screen.fields[key]; if (!r) return;
    var c = ui.ctx;
    Font.draw(c, r.label, r.x, r.y - 11, '#A0A0A0');
    ui.nine(screen.field === key ? 'text_field_hl' : 'text_field', r.x, r.y, r.w, r.h, 1);
    if (screen.field !== key) {
      var val = String(screen[key] || '');
      Font.draw(c, val || (placeholder || ''), r.x + 4, r.y + 6, val ? '#E0E0E0' : '#808080');
    }
  }
  function drawFormFields(ui, screen, noteColor) {
    var c = ui.ctx;
    for (var k in (screen.fields || {})) {
      var r = screen.fields[k];
      Font.draw(c, r.label, r.x, r.y - 11, '#A0A0A0');
      ui.nine(screen.field === k ? 'text_field_hl' : 'text_field', r.x, r.y, r.w, r.h, 1);
      if (screen.field !== k) Font.draw(c, String(screen[k] || ''), r.x + 4, r.y + 6, '#E0E0E0');
    }
    if (screen.note) Font.center(c, fitText(screen.note, ui.w - 12), ui.w / 2, ui.h - 44, noteColor || '#FFD24A');
  }

  // ------------------------------------------------------------------ 发送房间邀请卡
  class RoomCardComposeScreen extends FormScreen {
    constructor(game, parent, opts) {
      super(game, '发送房间邀请卡', parent);
      this.parent = parent || null;
      this.opts = opts || {};
      this.roomCode = String(this.opts.roomCode || '').toUpperCase();
      this.text = this.opts.text || '来我的房间一起玩吧！';
      this.onSend = this.opts.onSend;
      this.busy = false; this.note = ''; this.field = null; this.titleY = 8;
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2);
      var W = Math.min(u.w - 16, 320), x = Math.floor(cx - W / 2), self = this;
      this.fields = {};
      this.addField('roomCode', x, hy - 18, W, '房间号（邀请码，3~8 位）', 8, function (v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); });
      this.addField('text', x, hy + 22, W, '附带留言（可选）', 80);
      this.widgets = [
        { x: cx - 102, y: hy + 56, w: 98, h: 20, gold: true, enabled: !this.busy, label: this.busy ? '发送中…' : '发送邀请卡', onClick: function () { self.send(); } },
        { x: cx + 4, y: hy + 56, w: 98, h: 20, label: '取消', onClick: function () { self.back(); } }
      ];
    }
    back() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    submit() { this.send(); }
    send() {
      if (this.busy) return;
      var self = this, code = String(this.roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!/^[A-Z0-9]{3,8}$/.test(code)) { this.note = '请输入 3~8 位房间号'; this.layout(); return; }
      if (typeof this.onSend !== 'function') { this.note = '当前界面不能发卡片'; return; }
      this.busy = true; this.note = '正在发送邀请卡…'; this.layout();
      try { this.game.ui.hideInput(); } catch (e) {}
      Promise.resolve().then(function () { return self.onSend(code, String(self.text || '').trim().slice(0, 80)); }).then(function () {
        self.busy = false;
        if (self.parent) self.parent.note = '房间邀请卡已发送：' + code;
        self.back();
      }, function (e) {
        self.busy = false; self.note = '发送失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    }
    drawExtra(ui) {
      Font.center(ui.ctx, '好友收到卡片后点一下就能进房间', ui.w / 2, 24, '#A0A0A0');
      drawFormFields(ui, this, this.note.indexOf('失败') >= 0 ? '#FF8080' : '#FFD24A');
    }
  }

  // ------------------------------------------------------------------ 选择要分享的玩家名片
  class UserPickerScreen extends MenuScreen {
    constructor(game, parent, opts) {
      super(game, '分享玩家名片');
      this.parent = parent || null;
      this.opts = opts || {};
      this.onPick = this.opts.onPick;
      this.me = me();
      this.q = '';
      this.focusOn = false;
      this.searching = false;
      this.showResults = false;
      this.results = [];
      this.friends = [];
      this.rows = [];
      this.note = '';
      this.busy = false;
      this.titleY = 8;
      this.blurBg = true; this.bgDim = 0.7;
      this.layout();
      this.loadFriends();
    }
    back() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    loadFriends() {
      var self = this;
      api('/api/friends/profile', { openId: this.me.openId, name: this.me.name }).then(function (d) {
        self.friends = d.friends || [];
        if (self.game.ui.screen === self) self.layout();
      }, function (e) { self.note = '读取好友失败：' + (e && e.message || e); if (self.game.ui.screen === self) self.layout(); });
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 16, 340), x = Math.floor(cx - W / 2), self = this;
      this.x = x; this.W = W;
      this.inputRect = { x: x, y: 34, w: W - 114, h: 18 };
      this.widgets = [
        { x: x + W - 110, y: 34, w: 50, h: 18, glowBlue: true, label: this.searching ? '…' : '搜索', onClick: function () { self.search(); } },
        { x: x + W - 56, y: 34, w: 56, h: 18, label: '返回', onClick: function () { self.back(); } }
      ];
      var list = this.showResults ? this.results : this.friends;
      var top = 60, bottom = u.h - 18, rowH = 24;
      var max = Math.max(1, Math.floor((bottom - top) / rowH));
      this.rows = [];
      for (var i = 0; i < list.length && i < max; i++) {
        this.rows.push({ x: x, y: top + i * rowH, w: W, h: 22, user: list[i] });
      }
      this.empty = !list.length;
    }
    focusInput() {
      var u = this.game.ui, r = this.inputRect, self = this;
      this.focusOn = true;
      u.showInput(r.x + 4, r.y + 4, r.w - 8, 12, this.q, function () { self.search(); }, {
        onInput: function (v) { self.q = String(v || '').slice(0, 24); if (!self.q) { self.showResults = false; self.results = []; if (self.game.ui.screen === self) self.layout(); } },
        onEsc: function () { self.back(); },
        max: 24
      });
    }
    search() {
      var self = this, q = String(this.q || '').trim();
      if (this.searching) return;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.focusOn = false;
      if (!q) { this.showResults = false; this.results = []; this.layout(); return; }
      this.searching = true; this.note = '正在搜索…'; this.layout();
      api('/api/friends/search', { openId: this.me.openId, name: this.me.name, q: q }).then(function (d) {
        self.searching = false; self.results = d.results || []; self.showResults = true;
        self.note = self.results.length ? '点一位玩家即可发送他的名片' : '没找到这个玩家（对方要先在游戏里进过好友/大厅）';
        if (self.game.ui.screen === self) self.layout();
      }, function (e) { self.searching = false; self.note = '搜索失败：' + (e && e.message || e); if (self.game.ui.screen === self) self.layout(); });
    }
    pick(user) {
      var self = this;
      if (this.busy || !user || typeof this.onPick !== 'function') return;
      this.busy = true; this.note = '正在发送名片…'; this.layout();
      Promise.resolve().then(function () { return self.onPick(user); }).then(function () {
        self.busy = false;
        if (self.parent) self.parent.note = '玩家名片已发送：' + (user.name || user.code);
        self.back();
      }, function (e) {
        self.busy = false; self.note = '发送失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    }
    mouseDown(ui, mx, my, b) {
      if (b !== 0) return;
      var r = this.inputRect;
      if (r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) { this.focusInput(); return; }
      for (var i = 0; i < this.rows.length; i++) {
        var row = this.rows[i];
        if (mx >= row.x && mx < row.x + row.w && my >= row.y && my < row.y + row.h) { this.pick(row.user); return; }
      }
      super.mouseDown(ui, mx, my, b);
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, cx = ui.w / 2;
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x - 4, 16, W + 8, ui.h - 36);
      Font.center(c, '搜索昵称 / 好友码，或者直接在好友列表里点一位', cx, 22, '#A0A0A0');
      var r = this.inputRect;
      ui.nine(this.focusOn ? 'text_field_hl' : 'text_field', r.x, r.y, r.w, r.h, 1);
      if (!this.focusOn) Font.draw(c, String(this.q || '') || '输入昵称或好友码…', r.x + 4, r.y + 5, this.q ? '#FFFFFF' : '#808080');
      if (this.showResults) Font.draw(c, '搜索结果', x, 54, '#FFD24A'); else Font.draw(c, '我的好友', x, 54, '#9FDCFF');
      if (this.empty) Font.center(c, this.showResults ? '没有搜到玩家' : '还没有好友，先搜索昵称/好友码找人', cx, 110, '#A0A0A0');
      for (var i = 0; i < this.rows.length; i++) {
        var row = this.rows[i], u = row.user || {};
        c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(row.x - 2, row.y, row.w + 4, row.h);
        drawAvatar(c, u.head || '', u.name || '玩家', row.x + 2, row.y + 3, 16);
        Font.draw(c, fitText(String(u.name || '玩家') + (u.online ? ' · 在线' : ' · 离线'), row.w - 64), row.x + 23, row.y + 6, u.online ? '#FFFFFF' : '#B0B0B0');
        Font.draw(c, '发送名片', row.x + row.w - 46, row.y + 6, '#FFD24A');
      }
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 22, this.note.indexOf('失败') >= 0 || this.note.indexOf('没找到') >= 0 ? '#FF8080' : '#FFD24A');
    }
  }

  // ------------------------------------------------------------------ 送礼物（只能从好友私聊里打开）
  class GiftPickerScreen extends FormScreen {
    constructor(game, parent, friend, meArg, coins) {
      super(game, '送礼物', parent);
      this.parent = parent || null;
      this.friend = friend || {};
      this.me = meArg || me();
      this.coins = coins || 0;
      this.amount = '50';
      this.busy = false; this.note = ''; this.field = null; this.titleY = 8;
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('amount', cx - 72, hy - 24, 144, '礼物数量（猫猫币，1~100000）', 6, function (v) { return String(v || '').replace(/[^0-9]/g, '').slice(0, 6); });
      this.widgets = [];
      var vals = [50, 100, 520, 1314];
      for (var i = 0; i < vals.length; i++) {
        var v = vals[i];
        this.widgets.push({
          x: cx - 132 + i * 67, y: hy + 6, w: 62, h: 18,
          gold: String(this.amount) === String(v),
          label: String(v),
          onClick: (function (val) { return function () { self.amount = String(val); self.note = ''; self.layout(); }; })(v)
        });
      }
      this.widgets.push(
        { x: cx - 102, y: hy + 32, w: 98, h: 20, gold: true, enabled: !this.busy, label: this.busy ? '发送中…' : '送出礼物', onClick: function () { self.send(); } },
        { x: cx + 4, y: hy + 32, w: 98, h: 20, label: '取消', onClick: function () { self.back(); } }
      );
    }
    back() { try { this.game.ui.hideInput(); } catch (e) {} this.game.ui.open(this.parent || new TitleScreen(this.game)); }
    onEsc() { this.back(); }
    submit() { this.send(); }
    send() {
      if (this.busy) return;
      var self = this, n = Math.floor(Number(this.amount) || 0);
      if (!(n >= 1 && n <= 100000)) { this.note = '数量要在 1~100000 之间'; this.layout(); return; }
      if (n > (this.coins || 0)) { this.note = '猫猫币不够，你现在只有 ' + (this.coins || 0) + ' 猫猫币'; this.layout(); return; }
      if (typeof this.parent.sendGift !== 'function') { this.note = '只能从好友私聊里送礼物'; return; }
      this.busy = true; this.note = '正在送出礼物…'; this.layout();
      try { this.game.ui.hideInput(); } catch (e) {}
      Promise.resolve().then(function () { return self.parent.sendGift(n); }).then(function (d) {
        self.busy = false;
        if (d && typeof d.coins === 'number') self.parent.coins = d.coins;
        self.parent.note = '礼物已送出：猫猫币 ×' + n;
        self.back();
      }, function (e) {
        self.busy = false;
        if (e && typeof e.coins === 'number') { self.coins = e.coins; if (self.parent) self.parent.coins = e.coins; }
        self.note = '送礼失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2;
      Font.center(c, '送给好友 ' + (this.friend.name || '好友') + ' · 我的猫猫币：' + (this.coins || 0), cx, 26, '#FFD24A');
      Font.center(c, '礼物会直接从你的猫猫币里扣，实时到对方账上', cx, 42, '#A0A0A0');
      drawFormFields(ui, this, this.note.indexOf('失败') >= 0 || this.note.indexOf('不够') >= 0 ? '#FF8080' : '#FFD24A');
    }
  }

  window.RoomCardComposeScreen = RoomCardComposeScreen;
  window.UserPickerScreen = UserPickerScreen;
  window.GiftPickerScreen = GiftPickerScreen;

  // ------------------------------------------------------------------ 玩家资料卡（点击玩家名片进入）
  if (window.PersonCardScreen && window.PersonCardScreen.prototype) {
    var PCS = window.PersonCardScreen.prototype;
    PCS.load = function () {
      if (this._loaded || this._loading) return;
      if (!this.p || !this.p.code) { this._loaded = true; return; }
      var self = this, m = me();
      this._loading = true;
      api('/api/friends/user', { openId: m.openId, name: m.name, code: this.p.code }).then(function (d) {
        self._loading = false; self._loaded = true;
        if (d && d.user) {
          self.p.code = d.user.code; self.p.name = d.user.name;
          self.p.head = d.user.head || self.p.head || '';
          self.online = !!d.user.online;
        }
        self.isFriend = !!(d && d.isFriend); self.isMe = !!(d && d.isMe);
        if (self.game.ui.screen === self) self.layout();
      }, function (e) {
        self._loading = false; self._loaded = true;
        self.note = '读取资料失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    };
    PCS.layout = function () {
      var u = this.game.ui, cx = u.w / 2, top = Math.floor(u.h / 2) - 60, y = top + 92, self = this;
      this.titleY = 8; this._top = top; this.load();
      if (this.isMe) {
        this.widgets = [{ x: cx - 50, y: y, w: 100, h: 20, label: '关闭', onClick: function () { self.back(); } }];
      } else if (this.isFriend) {
        this.widgets = [{
          x: cx - 102, y: y, w: 98, h: 20, gold: true, label: '发私聊',
          onClick: function () {
            var fr = { code: self.p.code, name: self.p.name, online: !!self.online, head: self.p.head || '' };
            try { self.game.ui.hideInput(); } catch (e) {}
            self.game.ui.open(new window.FriendChatScreen(self.game, self, fr, me()));
          }
        }, { x: cx + 4, y: y, w: 98, h: 20, label: '关闭', onClick: function () { self.back(); } }];
      } else {
        this.widgets = [{
          x: cx - 102, y: y, w: 98, h: 20, gold: true, enabled: !this.busy, label: this.busy ? '…' : (this._loading ? '读取中…' : '加为好友'),
          onClick: function () { self.add(); }
        }, { x: cx + 4, y: y, w: 98, h: 20, label: '关闭', onClick: function () { self.back(); } }];
      }
    };
    PCS.add = function () {
      var self = this, m = me();
      if (!this.p || !this.p.code || this.busy) return;
      this.busy = true; this.layout();
      api('/api/friends/add', { openId: m.openId, name: m.name, code: this.p.code }).then(function (d) {
        self.busy = false;
        if (d.already) { self.isFriend = true; self.note = '你们已经是好友了'; }
        else if (d.pending) self.note = '好友申请已发送，等对方同意';
        else { self.isFriend = true; self.note = '已加上 ' + (self.p.name || ''); }
        if (self.game.ui.screen === self) self.layout();
      }, function (e) {
        self.busy = false; self.note = '添加失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
      });
    };
    PCS.drawExtra = function (ui) {
      var c = ui.ctx, cx = ui.w / 2, p = this.p || {}, top = this._top || (Math.floor(ui.h / 2) - 60);
      drawCard(c, cx - 130, top, 260, 78, false);
      drawAvatar(c, p.head || '', p.name || '玩家', cx - 122, top + 8, 36);
      Font.draw(c, fitText(String(p.name || '玩家'), 170), cx - 78, top + 10, '#FFFFFF');
      c.fillStyle = this.online ? '#55FF55' : '#888888';
      c.fillRect(cx - 78, top + 23, 6, 6);
      Font.draw(c, this.isMe ? '这是你自己' : (this._loading ? '读取状态…' : (this.online ? '在线' : '离线')), cx - 69, top + 22, this.online ? '#7FD87F' : '#909090');
      Font.draw(c, '好友码：' + (p.code || '-'), cx - 122, top + 52, '#A0A0A0');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, top + 86, this.note.indexOf('失败') >= 0 ? '#FF8080' : '#FFD24A');
    };
  }

  // ------------------------------------------------------------------ 世界大厅卡片 & 渲染
  if (window.LobbyScreen && window.LobbyScreen.prototype) {
    var LS = window.LobbyScreen.prototype;
    var formDown = FormScreen.prototype.mouseDown;
    LS.layout = function () {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 12, 360), x = Math.floor(cx - W / 2), self = this;
      this.x = x; this.W = W;
      this.titleY = 8;
      this.fields = {};
      this.addField('text', x, u.h - 38, W - 64, '说点什么…（所有人可见）', 200);
      this.widgets = [
        { x: x + W - 60, y: u.h - 38, w: 60, h: 18, gold: true, label: this.busy ? '…' : '发送', onClick: function () { self.send(); } },
        { x: x + W - 54, y: 6, w: 54, h: 16, label: '返回', onClick: function () { self.back(); } },
        { x: x + W - 84, y: 6, w: 26, h: 16, label: '↑', tip: ['往上看更早的消息（滚轮 / 拖动也可以）'], onClick: function () { self.scrollPages(1); } },
        { x: x + W - 114, y: 6, w: 26, h: 16, label: '↓', tip: ['回到最新消息'], onClick: function () { self.scrollPages(-1); } },
        { x: x + 4, y: 6, w: 48, h: 16, gold: true, label: '邀请卡', tip: ['发一张房间邀请卡'], onClick: function () { self.openInviteCard(); } },
        { x: x + 56, y: 6, w: 48, h: 16, glowBlue: true, label: '玩家卡', tip: ['发一张玩家名片'], onClick: function () { self.openUserPicker(); } }
      ];
      this._rows = [];
    };
    LS.openInviteCard = function () {
      var self = this;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new RoomCardComposeScreen(this.game, this, {
        roomCode: roomCodeOfGame(this.game),
        onSend: function (code, text) { return self.sendCard({ type: 'room', code: code }, text); }
      }));
    };
    LS.openUserPicker = function () {
      var self = this;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new UserPickerScreen(this.game, this, {
        onPick: function (user) { return self.sendCard({ type: 'user', code: user.code }, '给你推荐一位玩家：' + (user.name || user.code)); }
      }));
    };
    LS.push = function (m) {
      if (!m || !m.id) return false;
      for (var i = 0; i < this.msgs.length; i++) if (this.msgs[i].id === m.id) return false;
      this.msgs.push(m);
      if (this.scroll > 0) this.scroll += msgHeight(m);
      if (this.msgs.length > 80) this.msgs = this.msgs.slice(-60);
      if (m.at && m.at > this.after) this.after = m.at;
      return true;
    };
    LS.sendCard = function (card, text) {
      var self = this, ui = this.game.ui;
      if (this.busy) return Promise.reject(new Error('稍等，上一条还在发送'));
      this.busy = true; this.note = ''; this.layout();
      var m = me();
      return myHeadPromise().then(function (head) {
        var body = { openId: m.openId, name: m.name, text: String(text || ''), card: card };
        if (head) body.head = head;
        return api('/api/lobby/send', body);
      }).then(function (d) {
        if (d && d.message) self.push(d.message);
        self.text = '';
        try { self.game.ui.hideInput(); } catch (e) {}
        self.busy = false;
        if (self.game.ui.screen === self) self.layout();
        return d;
      }, function (e) {
        self.busy = false;
        self.note = '发送失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
        throw e;
      });
    };
    LS.scrollPages = function (dir) {
      var max = Math.max(0, (this._totalH || 0) - (this._viewH || 100));
      var step = Math.max(60, (this._viewH || 100) * 0.8);
      this.scroll = clampN(this.scroll + dir * step, 0, max);
    };
    LS.wheel = function (ui, dy) {
      var max = Math.max(0, (this._totalH || 0) - (this._viewH || 100));
      this.scroll = clampN(this.scroll + (dy > 0 ? 1 : -1) * 64, 0, max);
      ui.wheelShift = false;
    };
    LS.mouseDown = function (ui, mx, my, b) {
      if (b === 0 && my >= 34 && my <= ui.h - 48 && mx >= this.x && mx <= this.x + this.W) {
        this._drag = { y: my, scroll: this.scroll, moved: false };
        return;
      }
      formDown.call(this, ui, mx, my, b);
    };
    LS.mouseMove = function (ui, mx, my) {
      if (this._drag) {
        var d = my - this._drag.y;
        if (Math.abs(d) > 5) this._drag.moved = true;
        if (this._drag.moved) {
          var max = Math.max(0, (this._totalH || 0) - (this._viewH || 100));
          this.scroll = clampN(this._drag.scroll + d, 0, max);
          return;
        }
      }
      if (MenuScreen.prototype.mouseMove) MenuScreen.prototype.mouseMove.call(this, ui, mx, my);
    };
    LS.mouseUp = function (ui, mx, my, b) {
      if (this._drag) {
        var d = this._drag; this._drag = null;
        if (!d.moved) {
          for (var i = 0; i < (this._rows || []).length; i++) {
            var row = this._rows[i];
            if (mx >= row.senderRect.x && mx < row.senderRect.x + row.senderRect.w && my >= row.senderRect.y && my < row.senderRect.y + row.senderRect.h) {
              openSenderCard(this, row.m); return;
            }
            if (row.cardRect && mx >= row.cardRect.x && mx < row.cardRect.x + row.cardRect.w && my >= row.cardRect.y && my < row.cardRect.y + row.cardRect.h) {
              handleCardClick(this, row.m); return;
            }
          }
        }
        return;
      }
      if (MenuScreen.prototype.mouseUp) MenuScreen.prototype.mouseUp.call(this, ui, mx, my, b);
    };
    LS.drawExtra = function (ui) {
      var c = ui.ctx, x = this.x, W = this.W, self = this, cx = ui.w / 2;
      if (!this.beat) {
        this.beat = setInterval(function () { if (self.game.ui.screen === self) self.pollNow(); }, 1800);
        this.pollNow();
      }
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      Font.center(c, '在线 ' + (this.online | 0) + ' 人 · 卡片点一下就能用', cx, 24, '#A0A0A0');
      var top = 34, bottom = ui.h - 48;
      c.save(); c.beginPath(); c.rect(x - 4, top - 2, W + 8, bottom - top + 4); c.clip();
      this._rows = [];
      if (this.loading) {
        Font.center(c, '正在进入世界大厅…', cx, ui.h / 2, '#A0A0A0');
      } else if (!this.msgs.length) {
        Font.center(c, '还没有人说话，来打个招呼吧！', cx, ui.h / 2, '#A0A0A0');
      } else {
        var total = 0, i;
        for (i = 0; i < this.msgs.length; i++) total += msgHeight(this.msgs[i]);
        this._totalH = total; this._viewH = Math.max(40, bottom - top);
        var maxScroll = Math.max(0, total - this._viewH);
        this.scroll = clampN(this.scroll || 0, 0, maxScroll);
        var yy = bottom - total + this.scroll;
        var meName = me().name;
        for (i = 0; i < this.msgs.length; i++) {
          var m = this.msgs[i], h = msgHeight(m);
          if (yy + h >= top - 2 && yy <= bottom + 2) {
            drawMsgRow(this, ui, m, x, yy, W, m.name || '玩家', this._rows, m.name === meName);
          }
          yy += h;
        }
      }
      c.restore();
      drawFieldManual(ui, this, 'text', '说点什么…');
      if (maxScroll > 0) {
        var hint = this.scroll > 0 ? ('↑ 正在看历史消息 · 滚轮/拖动/点 ↑ 看更早') : ('共 ' + this.msgs.length + ' 条 · 滚轮/拖动/点 ↑ 看更早');
        Font.center(c, fitText(hint, W - 8), cx, 30, this.scroll > 0 ? '#FFD24A' : '#808080');
      }
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 54, this.note.indexOf('失败') >= 0 ? '#FF8080' : '#FFD24A');
    };
  }

  // ------------------------------------------------------------------ 好友私聊卡片 & 渲染
  if (window.FriendChatScreen && window.FriendChatScreen.prototype) {
    var FC = window.FriendChatScreen.prototype;
    var oldChatLoad = FC.load;
    var menuDown = MenuScreen.prototype.mouseDown;
    FC.load = function (first) {
      var self = this;
      var ret = oldChatLoad.call(this, first);
      if (!this._coinsLoaded) {
        this._coinsLoaded = true;
        var m = this.me || me();
        api('/api/friends/profile', { openId: m.openId, name: m.name }).then(function (d) {
          if (d && d.me) { self.coins = d.me.coins || 0; self.myCode = d.me.code || ''; }
        }, function () {});
      }
      return ret;
    };
    FC.layout = function () {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 16, 340), x = Math.floor(cx - W / 2), self = this;
      this.x = x; this.W = W;
      this.title = '';
      this.inputRect = { x: x, y: u.h - 22, w: W - 50, h: 18 };
      this.sendBtn = { x: x + W - 46, y: u.h - 22, w: 46, h: 18, label: '发送', glowBlue: true, onClick: function () { self.send(); } };
      this.backBtn = { x: x + W - 40, y: 12, w: 40, h: 16, label: '返回', onClick: function () { self.back(); } };
      this.widgets = [
        this.sendBtn, this.backBtn,
        { x: x + W - 158, y: 12, w: 38, h: 16, label: '邀请', tip: ['发送房间邀请卡'], onClick: function () { self.openInviteCard(); } },
        { x: x + W - 118, y: 12, w: 38, h: 16, label: '名片', tip: ['发送玩家名片'], onClick: function () { self.openUserPicker(); } },
        { x: x + W - 78, y: 12, w: 36, h: 16, gold: true, label: '送礼', tip: ['送礼物（只能发给好友）'], onClick: function () { self.openGiftPicker(); } }
      ];
      this._rows = [];
    };
    FC.openInviteCard = function () {
      var self = this;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new RoomCardComposeScreen(this.game, this, {
        roomCode: roomCodeOfGame(this.game),
        onSend: function (code, text) { return self.sendCard({ type: 'room', code: code }, text); }
      }));
    };
    FC.openUserPicker = function () {
      var self = this;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new UserPickerScreen(this.game, this, {
        onPick: function (user) { return self.sendCard({ type: 'user', code: user.code }, '给你推荐一位玩家：' + (user.name || user.code)); }
      }));
    };
    FC.openGiftPicker = function () {
      var self = this;
      try { this.game.ui.hideInput(); } catch (e) {}
      this.game.ui.open(new GiftPickerScreen(this.game, this, this.friend, this.me || me(), this.coins || 0));
    };
    FC.sendCard = function (card, text) {
      var self = this;
      if (this.busy) return Promise.reject(new Error('正在发送，请稍等'));
      this.busy = true; this.note = '';
      var m = me();
      return api('/api/chat/send', { openId: m.openId, name: m.name, to: this.friend.code, text: String(text || ''), card: card }).then(function (d) {
        if (d && d.message) {
          self.msgs.push(d.message);
          self.lastAt = Math.max(self.lastAt || 0, d.message.at || 0);
        }
        if (d && typeof d.coins === 'number') self.coins = d.coins;
        self.busy = false;
        return d;
      }, function (e) {
        self.busy = false;
        self.note = '发送失败：' + (e && e.message || e);
        if (self.game.ui.screen === self) self.layout();
        throw e;
      });
    };
    FC.sendGift = function (amount) {
      var self = this;
      if (this.busy) return Promise.reject(new Error('正在发送，请稍等'));
      this.busy = true; this.note = '';
      var m = me();
      return api('/api/chat/send', { openId: m.openId, name: m.name, to: this.friend.code, text: '', card: { type: 'gift', amount: amount } }).then(function (d) {
        if (d && d.message) {
          self.msgs.push(d.message);
          self.lastAt = Math.max(self.lastAt || 0, d.message.at || 0);
        }
        if (d && typeof d.coins === 'number') self.coins = d.coins;
        self.busy = false;
        return d;
      }, function (e) {
        self.busy = false;
        if (e && typeof e.coins === 'number') self.coins = e.coins;
        throw e;
      });
    };
    FC.wheel = function (ui, dy) {
      var max = Math.max(0, (this._totalH || 0) - (this._viewH || 100));
      this.scroll = clampN((this.scroll || 0) + (dy > 0 ? 1 : -1) * 64, 0, max);
      ui.wheelShift = false;
    };
    FC.mouseDown = function (ui, mx, my, b) {
      if (b !== 0) return;
      var r = this.inputRect;
      if (r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) { this.focusInput(); return; }
      if (my >= 34 && my <= ui.h - 28 && mx >= this.x && mx <= this.x + this.W) {
        this._drag = { y: my, scroll: this.scroll || 0, moved: false };
        return;
      }
      menuDown.call(this, ui, mx, my, b);
    };
    FC.mouseMove = function (ui, mx, my) {
      if (this._drag) {
        var d = my - this._drag.y;
        if (Math.abs(d) > 5) this._drag.moved = true;
        if (this._drag.moved) {
          var max = Math.max(0, (this._totalH || 0) - (this._viewH || 100));
          this.scroll = clampN(this._drag.scroll + d, 0, max);
          return;
        }
      }
    };
    FC.mouseUp = function (ui, mx, my, b) {
      if (this._drag) {
        var d = this._drag; this._drag = null;
        if (!d.moved) {
          for (var i = 0; i < (this._rows || []).length; i++) {
            var row = this._rows[i];
            if (mx >= row.senderRect.x && mx < row.senderRect.x + row.senderRect.w && my >= row.senderRect.y && my < row.senderRect.y + row.senderRect.h) {
              openSenderCard(this, row.m); return;
            }
            if (row.cardRect && mx >= row.cardRect.x && mx < row.cardRect.x + row.cardRect.w && my >= row.cardRect.y && my < row.cardRect.y + row.cardRect.h) {
              handleCardClick(this, row.m); return;
            }
          }
        }
        return;
      }
      if (MenuScreen.prototype.mouseUp) MenuScreen.prototype.mouseUp.call(this, ui, mx, my, b);
    };
    FC.drawExtra = function (ui) {
      var c = ui.ctx, x = this.x, W = this.W, cx = ui.w / 2, self = this, m0 = me();
      if (!this._poll) {
        this._poll = setInterval(function () { try { if (self.game.ui.screen === self) self.load(false); } catch (e) {} }, 3500);
      }
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      Font.draw(c, fitText((this.friend.name || '好友') + (this.friend.online ? ' · 在线' : ' · 离线'), Math.max(40, W - 168)), x + 2, 18, this.friend.online ? '#7FD87F' : '#A0A0A0');
      var top = 34, bottom = ui.h - 28;
      c.save(); c.beginPath(); c.rect(x - 4, top - 2, W + 8, bottom - top + 4); c.clip();
      this._rows = [];
      if (this.loading) {
        Font.center(c, '读取聊天记录…', cx, ui.h / 2, '#A0A0A0');
      } else if (!this.msgs.length) {
        Font.center(c, '还没有消息，打个招呼吧；也可以发邀请卡/名片/礼物', cx, (top + bottom) / 2, '#A0A0A0');
      } else {
        var total = 0, i;
        for (i = 0; i < this.msgs.length; i++) total += msgHeight(this.msgs[i]);
        this._totalH = total; this._viewH = Math.max(40, bottom - top);
        var maxScroll = Math.max(0, total - this._viewH);
        this.scroll = clampN(this.scroll || 0, 0, maxScroll);
        var yy = bottom - total + this.scroll;
        for (i = 0; i < this.msgs.length; i++) {
          var m = this.msgs[i], h = msgHeight(m);
          if (yy + h >= top - 2 && yy <= bottom + 2) {
            var mine = this.myCode ? (m.from === this.myCode) : (m.from !== this.friend.code);
            var sender = mine ? '我' : (m.name || this.friend.name || '好友');
            drawMsgRow(this, ui, m, x, yy, W, sender, this._rows, mine);
          }
          yy += h;
        }
      }
      c.restore();
      if (maxScroll > 0) {
        var hint = (this.scroll || 0) > 0 ? '↑ 正在看历史消息 · 滚轮/拖动翻看' : '共 ' + this.msgs.length + ' 条 · 向上拖动/滚轮看更早';
        Font.center(c, fitText(hint, W - 8), cx, 30, (this.scroll || 0) > 0 ? '#FFD24A' : '#808080');
      }
      drawFieldManual(ui, this, 'text', '输入消息…');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 12), cx, ui.h - 30, this.note.indexOf('失败') >= 0 ? '#FF8080' : '#FFD24A');
    };
  }

  // ------------------------------------------------------------------ 游戏内暂停菜单：好友 / 世界大厅入口
  if (typeof PauseScreen !== 'undefined' && PauseScreen.prototype && PauseScreen.prototype.layout) {
    var pLay = PauseScreen.prototype.layout;
    PauseScreen.prototype.layout = function () {
      var r = pLay.call(this);
      try {
        var u = this.game.ui, self = this;
        var has = this.widgets.some(function (w) { return w && w.__tmcSocialBtn; });
        if (!has) {
          this.widgets.push({
            x: 4, y: 6, w: 54, h: 18, __tmcSocialBtn: true, glowBlue: true, label: '好友',
            tip: ['好友、私聊、邀请卡、玩家名片、送礼物'],
            onClick: function () { u.hideInput(); u.open(new window.FriendsScreen(self.game, self)); }
          }, {
            x: 62, y: 6, w: 62, h: 18, __tmcSocialBtn: true, gold: true, label: '世界大厅',
            tip: ['世界大厅、房间邀请卡、玩家名片'],
            onClick: function () { u.hideInput(); u.open(new window.LobbyScreen(self.game, self)); }
          }, {
            x: 128, y: 6, w: 62, h: 18, __tmcSocialBtn: true, label: function () { return (typeof ScreenRec !== 'undefined' && ScreenRec.recording()) ? '录屏 ●' : '快捷录屏'; },
            tip: ['录下游戏画面和声音，可暂停、保存或删除'],
            onClick: function () { u.hideInput(); u.open(new RecordScreen(self.game, self)); }
          });
        }
      } catch (e) {}
      return r;
    };
  }
})();
