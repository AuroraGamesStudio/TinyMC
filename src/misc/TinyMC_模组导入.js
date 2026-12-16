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
    alert('已导入「' + mod.name + '」。页面会重新加载，加载完成后模组生效。');
    try { sessionStorage.setItem('tmc-resume-mod', 'mine'); } catch (e) {}
    location.reload();
  }

  window.__TinyMC_IMPORT = function () {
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
        // 列表的拖拽命中区会吞掉落在区域内的按钮点击：把列表高度收窄，给底部两个按钮留出区域外的条带
        if (self.area && self.area.h != null) self.area.h = Math.max(60, self.area.h - 42);
        var has = false;
        for (var i = 0; i < self.widgets.length; i++) if (self.widgets[i].__TinyMC) has = true;
        if (!has) {
          self.widgets.push({
            x: cx - 110, y: u.h - 68, w: 220, h: 20, glowBlue: true, __TinyMC: true,
            label: '模组商店',
            tip: ['玩家们上传的模组：浏览、安装、上传自己的模组'],
            onClick: function () { self.game.ui.open(new (window.ModStoreScreen || ModStoreScreen)(self.game, self)); }
          });
          self.widgets.push({
            x: cx - 110, y: u.h - 48, w: 220, h: 20, glowBlue: true, __TinyMC: true,
            label: '导入模组包（.tinymc / .js）',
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
      this.note = '正在读取商店…';
      this.noteColor = '#A0A0A0';
      this.busy = null;
      this.load();
    }
    load() {
      var self = this;
      return storeApi('/api/mods').then(function (r) {
        self.list = r.mods || [];
        self.note = '';
        self.t0 = performance.now();
        if (self.game.ui.screen === self) self.layout();
      }, function (e) {
        self.list = [];
        self.note = '商店连不上：' + (e && e.message || e);
        self.noteColor = '#FF5555';
        if (self.game.ui.screen === self) self.layout();
      });
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 340);
      this.area = { x: Math.floor(cx - W / 2), y: 34, w: W, h: u.h - 34 - 52 };
      this.textW = W - 45 - 62;
      this.rows = (this.list || []).map(function (m) { return { m: m, h: 44 }; });
      this.place();
      var self = this, bw = Math.min(100, Math.floor((W - 8) / 3)), x0 = Math.floor(cx - (bw * 3 + 8) / 2);
      this.widgets = [{
        x: x0, y: u.h - 30, w: bw, h: 20, label: '上传模组…',
        onClick: function () { self.game.ui.open(new ModUploadScreen(self.game, self)); }
      }, {
        x: x0 + bw + 4, y: u.h - 30, w: bw, h: 20, label: '我的模组',
        onClick: function () { self.game.ui.open(new MyModsScreen(self.game, self)); }
      }, {
        x: x0 + 2 * bw + 8, y: u.h - 30, w: bw, h: 20, label: '返回',
        onClick: function () { self.back(); }
      }];
    }
    back() { this.game.ui.open(this.parent); }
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
      this.note = '已卸载「' + (m.name || m.id) + '」，重新加载页面后生效';
      this.noteColor = '#A0A0A0';
      this.layout();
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
        self.note = '已安装「' + (mod.name || mod.id) + '」，即将重新加载页面…';
        self.noteColor = '#80FF80';
        self.layout();
        try { sessionStorage.setItem('tmc-resume-mod', 'store'); } catch (e2) {}
        setTimeout(function () { location.reload(); }, 1200);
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
      var c = ui.ctx, cx = ui.w / 2;
      Font.center(c, fitText('模组商店 · 玩家们上传的模组（安装 / 卸载后重新加载页面生效）', ui.w - 16), cx, 22, '#A0A0A0');
      this.drawList(ui);
      if (this.list && !this.list.length && !this.note) Font.center(c, '商店里还没有模组，点「上传模组…」来发第一个吧', cx, this.area.y + 20, '#A0A0A0');
      if (this.note) Font.center(c, fitText(this.note, ui.w - 16), cx, ui.h - 42, this.noteColor);
    }
  }

  // ---- 我的模组：已安装的玩家模组 → 启用 / 禁用 / 卸载 ----
  class MyModsScreen extends ModListScreen {
    constructor(game, parent) {
      super(game, '我的模组');
      this.parent = parent;
      this.list = readList();
      this.note = '';
      this.noteColor = '#A0A0A0';
      this.layout();
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 340);
      this.area = { x: Math.floor(cx - W / 2), y: 34, w: W, h: u.h - 34 - 52 };
      this.textW = W - 45 - 112;
      this.rows = (this.list || []).map(function (m) { return { m: m, h: 44 }; });
      this.place();
      var self = this, bw = Math.min(100, Math.floor((W - 8) / 3)), x0 = Math.floor(cx - (bw * 3 + 8) / 2);
      this.widgets = [{
        x: x0, y: u.h - 30, w: bw, h: 20, label: '重新加载生效',
        onClick: function () { try { sessionStorage.setItem('tmc-resume-mod', 'mine'); } catch (e2) {} location.reload(); }
      }, {
        x: x0 + bw + 4, y: u.h - 30, w: bw, h: 20, label: '模组商店',
        onClick: function () { self.game.ui.open(new ModStoreScreen(self.game, self)); }
      }, {
        x: x0 + 2 * bw + 8, y: u.h - 30, w: bw, h: 20, label: '返回',
        onClick: function () { self.back(); }
      }];
    }
    back() { this.game.ui.open(this.parent); }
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
      this.layout();
    }
    uninstall(m) {
      writeList(readList().filter(function (x) { return x && x.id !== m.id; }));
      writeOff(readOff().filter(function (id) { return id !== m.id; }));
      this.list = readList();
      this.note = '已卸载「' + (m.name || m.id) + '」——点「重新加载生效」后生效';
      this.noteColor = '#FFD24A';
      this.layout();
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
      var c = ui.ctx, cx = ui.w / 2;
      Font.center(c, fitText('已安装的玩家模组：可以禁用 / 启用 / 卸载（点「重新加载生效」后生效）', ui.w - 16), cx, 22, '#A0A0A0');
      this.drawList(ui);
      if (this.list && !this.list.length) Font.center(c, '还没有安装玩家模组：去「模组商店」逛逛，或在「模组」界面点「导入模组包」', cx, this.area.y + 20, '#A0A0A0');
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
// 好友系统 UI —— 沿用「猫猫激战」的好友服务器（api.catmeowgo.top 的 /api/friends/*、/api/chat/*）
// 只给 TinyMC 客户端加界面：身份用离线账户的玩家名（openId = tinymc:<玩家名>，同一名字任何设备同一好友码）
// ===========================================================================
(function () {
  if (window.__TMC_FRIENDS__) return;
  window.__TMC_FRIENDS__ = true;
  var BASE = 'https://api.catmeowgo.top';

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
          if (!this.widgets.some(function (w) { return w && w.label === '原版 Java 服'; }) && typeof window.__tmcMakeExternal === 'function') {
            this.widgets.push({
              x: 4, y: 4, w: 110, h: 22, gold: true, label: '原版 Java 服',
              tip: ['连接原版 Minecraft Java 服务器 / TinyCat 直连'],
              onClick: function () { self.game.ui.hideInput(); self.game.ui.open(window.__tmcMakeExternal(self.game, self)); }
            });
          }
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
  var BASE = 'https://api.catmeowgo.top';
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
      }];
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
      if (b === 0) {
        for (var i = 0; i < (this._rows || []).length; i++) {
          var r = this._rows[i];
          if (mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) { ui.open(new PersonCardScreen(this.game, this, r.m)); return; }
        }
      }
      super.mouseDown(ui, mx, my, b);
    }
    drawExtra(ui) {
      var c = ui.ctx, x = this.x, W = this.W, self = this;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(x - 4, 16, W + 8, ui.h - 40);
      Font.center(c, '在线 ' + (this.online | 0) + ' 人 · 所有玩家都能看到这里的话', ui.w / 2, 22, '#A0A0A0');
      var top = 34, bottom = ui.h - 48, rowH = 22;
      var maxRows = Math.max(1, Math.floor((bottom - top) / rowH));
      var list = this.msgs.slice(-maxRows);
      this._rows = [];
      if (this.loading) { Font.center(c, '正在进入世界大厅…', ui.w / 2, ui.h / 2, '#A0A0A0'); return; }
      if (!list.length) Font.center(c, '还没有人说话，来打个招呼吧！', ui.w / 2, ui.h / 2, '#A0A0A0');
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
      this.layout();
      // 如果就在 B站 官方 Toy 页面里（能直接拿到授权资料）：不用跳转，自动用 B站 信息登录
      var self = this;
      try {
        if (typeof Toy !== 'undefined' && window.toy && window.top !== window) {
          var pr = Toy.profile();
          if (pr && pr.catch) pr.catch(function () {});
          Promise.race([pr, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 2500); })]).then(function (p) {
            if (p && p.nickname) {
              try { Account.useBiliProfile(p); self.enter(); } catch (e) {}
            }
          }).catch(function () {});
        }
      } catch (e) {}
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, hy = Math.floor(u.h / 2), self = this;
      this.fields = {};
      this.addField('code', cx - 124, hy - 14, 248, '识别码（在「TinyMC 识别码」Toy 授权后复制过来）', 400);
      this.widgets = [{
        x: cx - 124, y: hy + 16, w: 120, h: 20, gold: true, label: this.busy ? '…' : '用识别码登录',
        onClick: function () { self.login(); }
      }, {
        x: cx + 4, y: hy + 16, w: 120, h: 20, label: '去获取识别码',
        onClick: function () {
          try { window.open('https://www.bilibili.com/toy/tinymc-code/index.html', '_blank', 'noopener'); } catch (e) {}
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
  window.__tmcMakeExternal = function (g, p) { return new ExternalServerScreen(g, p); };
  window.LoginGateScreen = LoginGateScreen;

  // ------------------------------------------------------------------ 启动钩子：未登录先弹登录引导；模组安装/重载后回到原来的界面
  var gateDone = false;
  setInterval(function () {
    try {
      if (typeof game === 'undefined' || !game || !game.ui || game.state !== 'title') return;
      if (!(game.ui.screen instanceof TitleScreen)) return;
      try {
        var res = sessionStorage.getItem('tmc-resume-mod');
        if (res) {
          sessionStorage.removeItem('tmc-resume-mod');
          if (res === 'store' && window.ModStoreScreen) { game.ui.open(new window.ModStoreScreen(game, null)); return; }
          if (res === 'mine' && window.MyModsScreen) { game.ui.open(new window.MyModsScreen(game, null)); return; }
        }
      } catch (e) {}
      if (!gateDone) {
        gateDone = true;
        var bili = Account.data && Account.data.bili;
        var skip = '';
        try { skip = sessionStorage.getItem('tmc-gate-skip') || ''; } catch (e) {}
        if (!bili && !skip) game.ui.open(new LoginGateScreen(game));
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
      var code = this.code || '（还没有登录）';
      var lines = [];
      for (var i = 0; i < code.length; i += 32) lines.push(code.slice(i, i + 32));
      if (/^[A-Z0-9]{8,12}$/.test(code)) Font.center(c, code, cx, 78, '#9BE89B', 2, 1, true);
      else for (var k = 0; k < Math.min(lines.length, 4); k++) Font.center(c, lines[k], cx, 76 + k * 11, '#9BE89B');
      Font.center(c, '记下或点「复制识别码」保存：换设备/别的入口粘贴它就能登录', cx, 132, '#A0A0A0');
      Font.center(c, '同一个 B站 账号的识别码不变，里面没有密码', cx, 146, '#808080');
      if (this.note) Font.center(c, this.note, cx, 164, '#E8B830');
    }
  }
  window.CodeResultScreen = CodeResultScreen;

  function openBiliPopup() {
    try {
      var w = window.open('https://www.bilibili.com/toy/tinymc-code/index.html', 'tmc_code_popup', 'width=520,height=680,menubar=no,toolbar=no,location=no,resizable=yes');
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
      fr.src = 'https://www.bilibili.com/toy/tinymc-code/index.html';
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
          try { window.open('https://www.bilibili.com/toy/tinymc-code/index.html', '_blank', 'noopener'); } catch (e) {}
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
              var code = Account.biliCode && Account.biliCode();
              if (!code) { self.msg = '还没有登录：先用 B站 一键登录或识别码登录一次'; self.layout(); return; }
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
    this.say('正在等待 B站 授权（在弹出的授权框里点「接受」）…');
    var pr = null;
    try { pr = Toy.profile(); } catch (e) {}
    if (!pr) { this.say('B站 登录不可用', true); return; }
    if (pr.catch) pr.catch(function () {});
    pr.then(function (p) {
      if (!p || !p.nickname) throw new Error('没有拿到 B站 昵称');
      Account.useBiliProfile(p);
      try { self.game.ui.hideInput(); } catch (e) {}
      self.game.ui.open(new window.CodeResultScreen(self.game));
    }, function (e) {
      self.say('B站 登录没有完成：' + ((e && e.message) || e), true);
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
// ============================================================================================
// 原版 Minecraft Java 服务器连接（离线模式 · 网关自动识别版本）
// 浏览器不能直连 TCP：服务器端 mcbridge.js（mineflayer）连目标服务器，把地形/聊天转成 JSON 推过来；
// 浏览器端走和 /api 同样的 HTTPS 长轮询（/api/mc/session、/api/mc/poll、/api/mc/cmd），不依赖 WebSocket。
// 客户端在本地的平坦世界（256 高，MIN_Y=0）里铺上地形方块，走动用本地物理，聊天发给服务器。
// ============================================================================================
(function () {
  'use strict';
  if (window.__tmcExternalJavaLoaded) return; window.__tmcExternalJavaLoaded = true;
  var LS_HOST = 'tmc-ext-host', LS_NAME = 'tmc-ext-name', DEFAULT_HOST = 'https://play.catmeowgo.top';
  function mapY(sy) {
    try {
      if (typeof MIN_Y === 'number' && typeof HEIGHT === 'number') {
        var ty = sy - MIN_Y;
        return (ty >= 0 && ty < HEIGHT) ? ty : -1;
      }
    } catch (e) {}
    return (sy >= 0 && sy < 256) ? sy : -1;
  }
  var ext = window.__tmcExternal = {
    active: false, game: null, screen: null, queue: [], deferred: [], applying: false, ready: false, spawn: null, health: null, food: null,
    stats: { blocks: 0, unknown: {} }, _idcache: {},
    base: '', sid: null, seq: 0, polling: false, stopped: false,
    idOf: function (nm) {
      var c = this._idcache; if (nm in c) return c[nm];
      var id = 0;
      try {
        if (typeof BID !== 'undefined') {
          id = BID[nm] || 0;
          if (!id) {
            var tries = [];
            if (nm.indexOf('waxed_') === 0) tries.push(nm.slice(6));
            if (nm === 'grass_block') tries.push('grass');
            if (nm === 'short_grass') tries.push('grass', 'tall_grass');
            if (nm === 'flowing_water') tries.push('water');
            if (nm === 'flowing_lava') tries.push('lava');
            if (nm === 'snow') tries.push('snow_layer');
            if (nm === 'wall_torch') tries.push('torch');
            if (/^potted_/.test(nm)) tries.push('flower_pot');
            for (var i = 0; i < tries.length && !id; i++) id = BID[tries[i]] || 0;
          }
        }
      } catch (e) {}
      if (!id && nm) this.stats.unknown[nm] = (this.stats.unknown[nm] || 0) + 1;
      c[nm] = id; return id;
    },
    syncEntities: function () {
      var g = this.game; if (!g || !g.world || g.state !== 'play') return;
      if (typeof NetPlayer === 'undefined' || typeof createMob === 'undefined') return;
      var list = this.entities || [], map = this.entMap || (this.entMap = new Map()), seen = {};
      for (var i = 0; i < list.length; i++) {
        var m = list[i]; if (!m || m.id == null) continue;
        if (m.k === 'item') {
          var iy = mapY(m.y); if (iy < 0) iy = mapY(64);
          var ie = map.get(m.id);
          if (!ie) {
            try {
              if (typeof ItemEntity === 'undefined' || typeof ITEM_KEY === 'undefined' || ITEM_KEY[m.n] === undefined) continue;
              ie = new ItemEntity(g, m.x, iy, m.z, { id: ITEM_KEY[m.n], count: 1 }, [0, 0, 0]);
              ie.netId = m.id; ie.remote = true; ie.persistent = true; ie.alwaysTick = true; ie.tick = netItemTick; ie.pickup = 1e9;
              ie.netPos = [m.x, iy, m.z]; ie.lerpN = 3; g.entities.push(ie); map.set(m.id, ie);
            } catch (e) { continue; }
          } else { ie.netPos = [m.x, iy, m.z]; ie.lerpN = 3; }
          seen[m.id] = 1; continue;
        }
        if (m.k !== 'player' && m.k !== 'mob') continue;
        var py = mapY(m.y); if (py < 0) py = mapY(64);
        var e = map.get(m.id);
        if (!e) {
          try {
            if (m.k === 'player') { e = new NetPlayer(g, m.x, py, m.z, m.n || '玩家'); e.customName = m.n || '玩家'; }
            else { if (typeof NET_MOBS === 'undefined' || !NET_MOBS.has(m.n)) continue; e = createMob(g, m.n, m.x, py, m.z); }
            e.netId = m.id; e.remote = true; e.persistent = true; e.alwaysTick = true; e.tick = netEntityTick;
            e.netPos = [m.x, py, m.z]; e.lerpN = 3;
            e.netYaw = e.yaw = e.bodyYaw = e.prevBodyYaw = toYaw(m.yaw || 0); e.netPitch = 0; e.hurt = function () { return false; };
            g.entities.push(e); map.set(m.id, e);
          } catch (err) { continue; }
        } else {
          e.netPos = [m.x, py, m.z]; e.lerpN = 3; e.netYaw = toYaw(m.yaw || 0);
        }
        seen[m.id] = 1;
      }
      var self = this;
      map.forEach(function (e, id) { if (!seen[id]) { try { e.dead = true; var k = g.entities.indexOf(e); if (k >= 0) g.entities.splice(k, 1); } catch (err) { } map.delete(id); } });
    },
    clearEntities: function () {
      var g = this.game, map = this.entMap;
      if (map && g && g.entities) map.forEach(function (e) { try { e.dead = true; var k = g.entities.indexOf(e); if (k >= 0) g.entities.splice(k, 1); } catch (err) { } });
      this.entMap = null; this.entities = [];
    },
    applyOne: function (x, sy, z, nm) {
      var g = this.game; if (!g || !g.world) return false;
      var id = nm ? this.idOf(nm) : 0; if (nm && !id) return true;
      var ty = mapY(sy); if (ty < 0) return true;
      try { if (g.world.getChunk && !g.world.getChunk((x | 0) >> 4, (z | 0) >> 4)) return false; } catch (e) { return false; }
      try { g.world.setBlock(x | 0, ty, z | 0, id, 0, 1); if (id) this.stats.blocks++; } catch (e) { return false; }
      return true;
    },
    schedule: function () {
      if (this.applying) return; var self = this; this.applying = true;
      (function step() {
        if (!self.ready || !self.game || self.game.state !== 'play') {
          if (self.queue.length && self.active) { requestAnimationFrame(step); return; }
          self.applying = false; return;
        }
        var n = 0, q = self.queue;
        while (q.length && n < 600) { var e = q.shift(); if (self.applyOne(e[0], e[1], e[2], e[3]) === false) self.deferred.push(e); n++; }
        // 区块还没在本地世界里加载出来的方块先攒着，等玩家被传送到服务器出生点、区块加载好再补上
        if (self.deferred.length) {
          var d = self.deferred, keep = [], m = 0;
          for (; m < d.length && m < 1500; m++) { if (self.applyOne(d[m][0], d[m][1], d[m][2], d[m][3]) === false) keep.push(d[m]); }
          if (m < d.length) keep = keep.concat(d.slice(m));
          self.deferred = keep;
        }
        if (q.length || self.deferred.length) requestAnimationFrame(step); else self.applying = false;
      })();
    },
    send: function (o) {
      try {
        if (!this.sid || !this.base) return;
        fetch(this.base + (this.api || '/api/mc') + '/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ sid: this.sid }, o)), keepalive: true }).catch(function () {});
      } catch (e) {}
    },
    close: function () { this.clearEntities();
      var had = this.sid, base = this.base;
      this.active = false; this.ready = false; this.stopped = true; this.sid = null; this.polling = false;
      if (had && base) { try { fetch(base + (this.api || '/api/mc') + '/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: had, t: 'quit' }), keepalive: true }).catch(function () {}); } catch (e) {} }
    },
    poll: function () {
      if (this.stopped || !this.active || !this.sid || this.polling) return;
      var self = this, sid = this.sid; this.polling = true;
      fetch(this.base + (this.api || '/api/mc') + '/poll?sid=' + encodeURIComponent(sid) + '&since=' + this.seq + '&wait=12000', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          self.polling = false;
          if (self.stopped || !self.active || self.sid !== sid) return;
          if (!j || j.gone || j.ok === false) {
            self.active = false; self.ready = false; self.sid = null;
            if (self.screen && self.game && self.game.ui && self.game.ui.screen === self.screen) { self.screen.busy = false; self.screen.say('与网关的连接已断开', true); }
            return;
          }
          var msgs = j.msgs || [];
          for (var i = 0; i < msgs.length; i++) { try { self.dispatch(msgs[i]); } catch (e) {} }
          self.seq = (typeof j.next === 'number') ? j.next : self.seq + msgs.length;
          self.poll();
        })
        .catch(function () {
          self.polling = false;
          if (self.stopped || !self.active || self.sid !== sid) return;
          setTimeout(function () { self.poll(); }, 1500);
        });
    },
    dispatch: function (m) {
      if (!m || typeof m !== 'object') return;
      var self = this, screen = this.screen, onScreen = screen && this.game && this.game.ui && this.game.ui.screen === screen;
      if (m.t === 'log') { if (onScreen) screen.say(m.msg || ''); return; }
      if (m.t === 'error') { if (onScreen) { screen.busy = false; screen.say('出错：' + (m.msg || ''), true); } ext.active = false; return; }
      if (m.t === 'kicked') { ext.active = false; if (onScreen) { screen.busy = false; screen.say('被服务器踢出：' + (m.reason || ''), true); } return; }
      if (m.t === 'end') { ext.active = false; ext.ready = false; if (onScreen && m.reason !== 'quit' && m.reason !== 'bye') { screen.busy = false; screen.say('已断开' + (m.reason ? '：' + m.reason : ''), true); } return; }
      if (m.t === 'spawn') { ext.spawn = m; if (onScreen) screen.say('已进入世界（' + m.version + '），正在生成世界…（这一步可能要几秒）'); screen.startWorld(m); return; }
      if (m.t === 'chunk') {
        var data = m.data, pal = m.pal;
        for (var i = 0; i < data.length; i += 4) ext.queue.push([data[i], data[i + 1], data[i + 2], pal[data[i + 3]]]);
        if (ext.ready) ext.schedule(); return;
      }
      if (m.t === 'digfx') {
        try { var gx = ext.game; if (gx && gx.particles && gx.world) { var wy = mapY(m.y); var old = gx.world.getBlock(m.x, wy, m.z); if (old) gx.particles.blockBreak(m.x, wy, m.z, old, 0); } } catch (e) {}
        return;
      }
      if (m.t === 'block') {
        if (ext.ready) ext.applyOne(m.x, m.y, m.z, (m.name === 'air' || m.name === 'cave_air' || m.name === 'void_air') ? '' : m.name);
        return;
      }
      if (m.t === 'death') {
        var gd = ext.game;
        if (gd && gd.state === 'play') {
          try { gd.onPlayerDeath && gd.onPlayerDeath(null); } catch (e) {}
          try { gd.ui.message('你在原版服务器里死亡了', '#FF5555'); } catch (e) {}
        }
        return;
      }
      if (m.t === 'respawn') {
        var gr = ext.game;
        if (gr && gr.state === 'play') {
          try { gr.respawn && gr.respawn(); } catch (e) {}
          try { var pr = gr.player, pyr = mapY(m.y); if (pyr < 0) pyr = mapY(64); pr.pos = [m.x, pyr + 2, m.z]; if (pr.prev) pr.prev = [m.x, pyr + 2, m.z]; if ('vy' in pr) pr.vy = 0; } catch (e) {}
          try { gr.ui.message('已重生', '#7FFF7F'); } catch (e) {}
        }
        return;
      }
      if (m.t === 'state') { ext.health = m.health; ext.food = m.food; return; }
      if (m.t === 'entities') { ext.entities = m.list || []; ext.syncEntities(); return; }
      if (m.t === 'inv') { ext.inv = m.items || []; return; }
      if (m.t === 'chat' || m.t === 'sys') {
        var game = ext.game;
        if (game && game.state === 'play' && game.ui && game.ui.message) { try { game.ui.message(String(m.text || '').slice(0, 220), m.t === 'sys' ? '#AAAAAA' : '#FFFFFF'); } catch (e) {} }
        return;
      }
    }
  };
  // 定时把当前位置报给服务端（区块实时流式加载 + 其他玩家看到你移动）
  setInterval(function () {
    if (!(ext.active && ext.ready && ext.enteredPlay && ext.game && ext.game.state === 'play')) return;
    try { var p = ext.game.player.pos; ext.send({ t: 'pos', x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10, z: Math.round(p[2] * 10) / 10 }); } catch (e) {}
  }, 700);
  // 离开外服世界（回到标题界面）时断开连接
  setInterval(function () {
    if (ext.active && ext.enteredPlay && ext.game && ext.game.state === 'title') { ext.close(); ext.queue.length = 0; }
  }, 1000);

  // 聊天栏接管：外服世界里 T/命令都发给原版服务器
  try {
    var _origRunCommand = runCommand;
    runCommand = function (g, text) {
      if (ext.active && ext.ready && g === ext.game) {
        text = String(text || '').trim(); if (!text) return;
        ext.send({ t: 'chat', text: text }); return;
      }
      return _origRunCommand(g, text);
    };
  } catch (e) {}

  class ExternalServerScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '原版 Java 服务器');
      this.parent = parent; this.titleY = 20;
      try { this.host = localStorage.getItem(LS_HOST) || DEFAULT_HOST; } catch (e) { this.host = DEFAULT_HOST; }
      var nm = '';
      try { if (typeof Account !== 'undefined' && Account.loggedIn && Account.name) nm = String(Account.name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 16); } catch (e) {}
      try { nm = localStorage.getItem(LS_NAME) || nm; } catch (e) {}
      if (!nm || nm.length < 3) nm = 'Player' + Math.floor(Math.random() * 900 + 100);
      this.pname = nm; this.status = null; this.busy = false;
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, self = this; this.fields = {};
      this.addField('host', cx - 170, 56, 230, '服务器地址：mc.example.com:25565 或 TinyCat 的 http(s)://地址', 110, function (v) { return String(v).replace(/[^A-Za-z0-9._:\-\[\]/]/g, '').slice(0, 110); });
      this.addField('pname', cx - 170, 104, 160, '离线玩家名（3-16 位英文/数字/下划线）', 16, nameOnly);
      this.widgets = [
        { x: cx + 68, y: 56, w: 100, h: 20, label: '查询服务器', enabled: !this.busy, onClick: function () { self.query(); } },
        { x: cx + 68, y: 104, w: 100, h: 20, gold: true, label: '进入服务器', enabled: !this.busy && !!this.status, onClick: function () { self.enter(); } },
        { x: 4, y: u.h - 24, w: 64, h: 20, label: '返回', onClick: function () { self.back(); } }
      ];
    }
    submit() { this.query(); }
    parseHost() {
      var raw = String(this.host || '').trim();
      var dm = /^(https?:\/\/[^\s]+)$/i.exec(raw);
      if (dm) { var d = dm[1].replace(/\/+$/, ''); return { host: d, port: 0, full: d.replace(/^https?:\/\//i, ''), direct: d }; }
      var s = raw.replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
      var host = s, port = 25565; var m = /^\[([^\]]+)\](?::(\d+))?$/.exec(s) || /^([^:]+)(?::(\d+))?$/.exec(s);
      if (m) { host = m[1]; if (m[2]) port = +m[2]; }
      return { host: host, port: port, full: host + (port && port !== 25565 ? ':' + port : '') };
    }
    query() {
      var self = this, h = this.parseHost();
      if (!h.host) { this.say('先填服务器地址', true); return; }
      function finish(j, directUrl) {
        self.busy = false;
        if (!j || !j.ok) { self.status = null; self.layout(); self.say('查询失败：' + ((j && j.error) || '服务器没响应'), true); return; }
        self.status = j; self.host = directUrl || h.full;
        try { localStorage.setItem(LS_HOST, self.host); } catch (e) {}
        self.layout(); self.say((directUrl ? '直连 ' : '') + '查询成功：' + (j.version || '?') + ' · 在线 ' + (j.players ? j.players.online + '/' + j.players.max : '?'));
      }
      this.busy = true; this.status = null; this.layout(); this.say('正在查询 ' + h.full + ' …');
      if (h.direct) {
        fetch(h.direct + '/api/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { finish(j, h.direct); }).catch(function (e) { self.busy = false; self.layout(); self.say('查询失败：' + (e && e.message || e), true); });
        return;
      }
      // 没填协议：先探测是不是 TinyCat 直连服务（https → http），不是再走原版 Java 网关
      function fetchJson(url, ms) {
        return new Promise(function (resolve, reject) {
          var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var tm = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
          fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.json(); }).then(function (j) { if (tm) clearTimeout(tm); resolve(j); }, function (e) { if (tm) clearTimeout(tm); reject(e); });
        });
      }
      var probe = function (idx) {
        if (idx >= 2) {
          if (!RoomService.base()) { self.busy = false; self.layout(); self.say('查询失败：不是 TinyCat 直连服务，且没有配置网关地址', true); return; }
          fetch(RoomService.base() + '/api/mc/status?host=' + encodeURIComponent(h.host) + '&port=' + h.port, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { finish(j, null); }).catch(function (e) { self.busy = false; self.layout(); self.say('查询失败：' + (e && e.message || e), true); });
          return;
        }
        var du = (idx === 0 ? 'https://' : 'http://') + h.full;
        fetchJson(du + '/api/status', 5000).then(function (j) {
          if (j && j.ok && (j.name === 'TinyCat' || j.name === 'TinyCat Paper')) { finish(j, du); return; }
          probe(idx + 1);
        }, function () { probe(idx + 1); });
      };
      probe(0);
    }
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
        var res = sessionStorage.getItem('tmc-resume-mod');
        if (res) {
          sessionStorage.removeItem('tmc-resume-mod');
          if (res === 'store' && window.ModStoreScreen) { game.ui.open(new window.ModStoreScreen(game, null)); return; }
          if (res === 'mine' && window.MyModsScreen) { game.ui.open(new window.MyModsScreen(game, null)); return; }
        }
      } catch (e) {}
      if (!gateDone) {
        gateDone = true;
        var bili = Account.data && Account.data.bili;
        var skip = '';
        try { skip = sessionStorage.getItem('tmc-gate-skip') || ''; } catch (e) {}
        if (!bili && !skip) game.ui.open(new LoginGateScreen(game));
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
      var code = this.code || '（还没有登录）';
      var lines = [];
      for (var i = 0; i < code.length; i += 32) lines.push(code.slice(i, i + 32));
      if (/^[A-Z0-9]{8,12}$/.test(code)) Font.center(c, code, cx, 78, '#9BE89B', 2, 1, true);
      else for (var k = 0; k < Math.min(lines.length, 4); k++) Font.center(c, lines[k], cx, 76 + k * 11, '#9BE89B');
      Font.center(c, '记下或点「复制识别码」保存：换设备/别的入口粘贴它就能登录', cx, 132, '#A0A0A0');
      Font.center(c, '同一个 B站 账号的识别码不变，里面没有密码', cx, 146, '#808080');
      if (this.note) Font.center(c, this.note, cx, 164, '#E8B830');
    }
  }
  window.CodeResultScreen = CodeResultScreen;

  function openBiliPopup() {
    try {
      var w = window.open('https://www.bilibili.com/toy/tinymc-code/index.html', 'tmc_code_popup', 'width=520,height=680,menubar=no,toolbar=no,location=no,resizable=yes');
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
      fr.src = 'https://www.bilibili.com/toy/tinymc-code/index.html';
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
          try { window.open('https://www.bilibili.com/toy/tinymc-code/index.html', '_blank', 'noopener'); } catch (e) {}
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
              var code = Account.biliCode && Account.biliCode();
              if (!code) { self.msg = '还没有登录：先用 B站 一键登录或识别码登录一次'; self.layout(); return; }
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
    this.say('正在等待 B站 授权（在弹出的授权框里点「接受」）…');
    var pr = null;
    try { pr = Toy.profile(); } catch (e) {}
    if (!pr) { this.say('B站 登录不可用', true); return; }
    if (pr.catch) pr.catch(function () {});
    pr.then(function (p) {
      if (!p || !p.nickname) throw new Error('没有拿到 B站 昵称');
      Account.useBiliProfile(p);
      try { self.game.ui.hideInput(); } catch (e) {}
      self.game.ui.open(new window.CodeResultScreen(self.game));
    }, function (e) {
      self.say('B站 登录没有完成：' + ((e && e.message) || e), true);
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
// ============================================================================================
// 原版 Minecraft Java 服务器连接（离线模式 · 网关自动识别版本）
// 浏览器不能直连 TCP：服务器端 mcbridge.js（mineflayer）连目标服务器，把地形/聊天转成 JSON 推过来；
// 浏览器端走和 /api 同样的 HTTPS 长轮询（/api/mc/session、/api/mc/poll、/api/mc/cmd），不依赖 WebSocket。
// 客户端在本地的平坦世界（256 高，MIN_Y=0）里铺上地形方块，走动用本地物理，聊天发给服务器。
// ============================================================================================
(function () {
  'use strict';
  if (window.__tmcExternalJavaLoaded) return; window.__tmcExternalJavaLoaded = true;
  var LS_HOST = 'tmc-ext-host', LS_NAME = 'tmc-ext-name', DEFAULT_HOST = 'https://play.catmeowgo.top';
  function mapY(sy) {
    try {
      if (typeof MIN_Y === 'number' && typeof HEIGHT === 'number') {
        var ty = sy - MIN_Y;
        return (ty >= 0 && ty < HEIGHT) ? ty : -1;
      }
    } catch (e) {}
    return (sy >= 0 && sy < 256) ? sy : -1;
  }
  var ext = window.__tmcExternal = {
    active: false, game: null, screen: null, queue: [], deferred: [], applying: false, ready: false, spawn: null, health: null, food: null,
    stats: { blocks: 0, unknown: {} }, _idcache: {},
    base: '', sid: null, seq: 0, polling: false, stopped: false,
    idOf: function (nm) {
      var c = this._idcache; if (nm in c) return c[nm];
      var id = 0;
      try {
        if (typeof BID !== 'undefined') {
          id = BID[nm] || 0;
          if (!id) {
            var tries = [];
            if (nm.indexOf('waxed_') === 0) tries.push(nm.slice(6));
            if (nm === 'grass_block') tries.push('grass');
            if (nm === 'short_grass') tries.push('grass', 'tall_grass');
            if (nm === 'flowing_water') tries.push('water');
            if (nm === 'flowing_lava') tries.push('lava');
            if (nm === 'snow') tries.push('snow_layer');
            if (nm === 'wall_torch') tries.push('torch');
            if (/^potted_/.test(nm)) tries.push('flower_pot');
            for (var i = 0; i < tries.length && !id; i++) id = BID[tries[i]] || 0;
          }
        }
      } catch (e) {}
      if (!id && nm) this.stats.unknown[nm] = (this.stats.unknown[nm] || 0) + 1;
      c[nm] = id; return id;
    },
    syncEntities: function () {
      var g = this.game; if (!g || !g.world || g.state !== 'play') return;
      if (typeof NetPlayer === 'undefined' || typeof createMob === 'undefined') return;
      var list = this.entities || [], map = this.entMap || (this.entMap = new Map()), seen = {};
      for (var i = 0; i < list.length; i++) {
        var m = list[i]; if (!m || m.id == null) continue;
        if (m.k === 'item') {
          var iy = mapY(m.y); if (iy < 0) iy = mapY(64);
          var ie = map.get(m.id);
          if (!ie) {
            try {
              if (typeof ItemEntity === 'undefined' || typeof ITEM_KEY === 'undefined' || ITEM_KEY[m.n] === undefined) continue;
              ie = new ItemEntity(g, m.x, iy, m.z, { id: ITEM_KEY[m.n], count: 1 }, [0, 0, 0]);
              ie.netId = m.id; ie.remote = true; ie.persistent = true; ie.alwaysTick = true; ie.tick = netItemTick; ie.pickup = 1e9;
              ie.netPos = [m.x, iy, m.z]; ie.lerpN = 3; g.entities.push(ie); map.set(m.id, ie);
            } catch (e) { continue; }
          } else { ie.netPos = [m.x, iy, m.z]; ie.lerpN = 3; }
          seen[m.id] = 1; continue;
        }
        if (m.k !== 'player' && m.k !== 'mob') continue;
        var py = mapY(m.y); if (py < 0) py = mapY(64);
        var e = map.get(m.id);
        if (!e) {
          try {
            if (m.k === 'player') { e = new NetPlayer(g, m.x, py, m.z, m.n || '玩家'); e.customName = m.n || '玩家'; }
            else { if (typeof NET_MOBS === 'undefined' || !NET_MOBS.has(m.n)) continue; e = createMob(g, m.n, m.x, py, m.z); }
            e.netId = m.id; e.remote = true; e.persistent = true; e.alwaysTick = true; e.tick = netEntityTick;
            e.netPos = [m.x, py, m.z]; e.lerpN = 3;
            e.netYaw = e.yaw = e.bodyYaw = e.prevBodyYaw = toYaw(m.yaw || 0); e.netPitch = 0; e.hurt = function () { return false; };
            g.entities.push(e); map.set(m.id, e);
          } catch (err) { continue; }
        } else {
          e.netPos = [m.x, py, m.z]; e.lerpN = 3; e.netYaw = toYaw(m.yaw || 0);
        }
        seen[m.id] = 1;
      }
      var self = this;
      map.forEach(function (e, id) { if (!seen[id]) { try { e.dead = true; var k = g.entities.indexOf(e); if (k >= 0) g.entities.splice(k, 1); } catch (err) { } map.delete(id); } });
    },
    clearEntities: function () {
      var g = this.game, map = this.entMap;
      if (map && g && g.entities) map.forEach(function (e) { try { e.dead = true; var k = g.entities.indexOf(e); if (k >= 0) g.entities.splice(k, 1); } catch (err) { } });
      this.entMap = null; this.entities = [];
    },
    applyOne: function (x, sy, z, nm) {
      var g = this.game; if (!g || !g.world) return false;
      var id = nm ? this.idOf(nm) : 0; if (nm && !id) return true;
      var ty = mapY(sy); if (ty < 0) return true;
      try { if (g.world.getChunk && !g.world.getChunk((x | 0) >> 4, (z | 0) >> 4)) return false; } catch (e) { return false; }
      try { g.world.setBlock(x | 0, ty, z | 0, id, 0, 1); if (id) this.stats.blocks++; } catch (e) { return false; }
      return true;
    },
    schedule: function () {
      if (this.applying) return; var self = this; this.applying = true;
      (function step() {
        if (!self.ready || !self.game || self.game.state !== 'play') {
          if (self.queue.length && self.active) { requestAnimationFrame(step); return; }
          self.applying = false; return;
        }
        var n = 0, q = self.queue;
        while (q.length && n < 600) { var e = q.shift(); if (self.applyOne(e[0], e[1], e[2], e[3]) === false) self.deferred.push(e); n++; }
        // 区块还没在本地世界里加载出来的方块先攒着，等玩家被传送到服务器出生点、区块加载好再补上
        if (self.deferred.length) {
          var d = self.deferred, keep = [], m = 0;
          for (; m < d.length && m < 1500; m++) { if (self.applyOne(d[m][0], d[m][1], d[m][2], d[m][3]) === false) keep.push(d[m]); }
          if (m < d.length) keep = keep.concat(d.slice(m));
          self.deferred = keep;
        }
        if (q.length || self.deferred.length) requestAnimationFrame(step); else self.applying = false;
      })();
    },
    send: function (o) {
      try {
        if (!this.sid || !this.base) return;
        fetch(this.base + (this.api || '/api/mc') + '/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ sid: this.sid }, o)), keepalive: true }).catch(function () {});
      } catch (e) {}
    },
    close: function () { this.clearEntities();
      var had = this.sid, base = this.base;
      this.active = false; this.ready = false; this.stopped = true; this.sid = null; this.polling = false;
      if (had && base) { try { fetch(base + (this.api || '/api/mc') + '/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: had, t: 'quit' }), keepalive: true }).catch(function () {}); } catch (e) {} }
    },
    poll: function () {
      if (this.stopped || !this.active || !this.sid || this.polling) return;
      var self = this, sid = this.sid; this.polling = true;
      fetch(this.base + (this.api || '/api/mc') + '/poll?sid=' + encodeURIComponent(sid) + '&since=' + this.seq + '&wait=12000', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          self.polling = false;
          if (self.stopped || !self.active || self.sid !== sid) return;
          if (!j || j.gone || j.ok === false) {
            self.active = false; self.ready = false; self.sid = null;
            if (self.screen && self.game && self.game.ui && self.game.ui.screen === self.screen) { self.screen.busy = false; self.screen.say('与网关的连接已断开', true); }
            return;
          }
          var msgs = j.msgs || [];
          for (var i = 0; i < msgs.length; i++) { try { self.dispatch(msgs[i]); } catch (e) {} }
          self.seq = (typeof j.next === 'number') ? j.next : self.seq + msgs.length;
          self.poll();
        })
        .catch(function () {
          self.polling = false;
          if (self.stopped || !self.active || self.sid !== sid) return;
          setTimeout(function () { self.poll(); }, 1500);
        });
    },
    dispatch: function (m) {
      if (!m || typeof m !== 'object') return;
      var self = this, screen = this.screen, onScreen = screen && this.game && this.game.ui && this.game.ui.screen === screen;
      if (m.t === 'log') { if (onScreen) screen.say(m.msg || ''); return; }
      if (m.t === 'error') { if (onScreen) { screen.busy = false; screen.say('出错：' + (m.msg || ''), true); } ext.active = false; return; }
      if (m.t === 'kicked') { ext.active = false; if (onScreen) { screen.busy = false; screen.say('被服务器踢出：' + (m.reason || ''), true); } return; }
      if (m.t === 'end') { ext.active = false; ext.ready = false; if (onScreen && m.reason !== 'quit' && m.reason !== 'bye') { screen.busy = false; screen.say('已断开' + (m.reason ? '：' + m.reason : ''), true); } return; }
      if (m.t === 'spawn') { ext.spawn = m; if (onScreen) screen.say('已进入世界（' + m.version + '），正在生成世界…（这一步可能要几秒）'); screen.startWorld(m); return; }
      if (m.t === 'chunk') {
        var data = m.data, pal = m.pal;
        for (var i = 0; i < data.length; i += 4) ext.queue.push([data[i], data[i + 1], data[i + 2], pal[data[i + 3]]]);
        if (ext.ready) ext.schedule(); return;
      }
      if (m.t === 'digfx') {
        try { var gx = ext.game; if (gx && gx.particles && gx.world) { var wy = mapY(m.y); var old = gx.world.getBlock(m.x, wy, m.z); if (old) gx.particles.blockBreak(m.x, wy, m.z, old, 0); } } catch (e) {}
        return;
      }
      if (m.t === 'block') {
        if (ext.ready) ext.applyOne(m.x, m.y, m.z, (m.name === 'air' || m.name === 'cave_air' || m.name === 'void_air') ? '' : m.name);
        return;
      }
      if (m.t === 'death') {
        var gd = ext.game;
        if (gd && gd.state === 'play') {
          try { gd.onPlayerDeath && gd.onPlayerDeath(null); } catch (e) {}
          try { gd.ui.message('你在原版服务器里死亡了', '#FF5555'); } catch (e) {}
        }
        return;
      }
      if (m.t === 'respawn') {
        var gr = ext.game;
        if (gr && gr.state === 'play') {
          try { gr.respawn && gr.respawn(); } catch (e) {}
          try { var pr = gr.player, pyr = mapY(m.y); if (pyr < 0) pyr = mapY(64); pr.pos = [m.x, pyr + 2, m.z]; if (pr.prev) pr.prev = [m.x, pyr + 2, m.z]; if ('vy' in pr) pr.vy = 0; } catch (e) {}
          try { gr.ui.message('已重生', '#7FFF7F'); } catch (e) {}
        }
        return;
      }
      if (m.t === 'state') { ext.health = m.health; ext.food = m.food; return; }
      if (m.t === 'entities') { ext.entities = m.list || []; ext.syncEntities(); return; }
      if (m.t === 'inv') { ext.inv = m.items || []; return; }
      if (m.t === 'chat' || m.t === 'sys') {
        var game = ext.game;
        if (game && game.state === 'play' && game.ui && game.ui.message) { try { game.ui.message(String(m.text || '').slice(0, 220), m.t === 'sys' ? '#AAAAAA' : '#FFFFFF'); } catch (e) {} }
        return;
      }
    }
  };
  // 定时把当前位置报给服务端（区块实时流式加载 + 其他玩家看到你移动）
  setInterval(function () {
    if (!(ext.active && ext.ready && ext.enteredPlay && ext.game && ext.game.state === 'play')) return;
    try { var p = ext.game.player.pos; ext.send({ t: 'pos', x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10, z: Math.round(p[2] * 10) / 10 }); } catch (e) {}
  }, 700);
  // 离开外服世界（回到标题界面）时断开连接
  setInterval(function () {
    if (ext.active && ext.enteredPlay && ext.game && ext.game.state === 'title') { ext.close(); ext.queue.length = 0; }
  }, 1000);

  // 聊天栏接管：外服世界里 T/命令都发给原版服务器
  try {
    var _origRunCommand = runCommand;
    runCommand = function (g, text) {
      if (ext.active && ext.ready && g === ext.game) {
        text = String(text || '').trim(); if (!text) return;
        ext.send({ t: 'chat', text: text }); return;
      }
      return _origRunCommand(g, text);
    };
  } catch (e) {}

  class ExternalServerScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '原版 Java 服务器');
      this.parent = parent; this.titleY = 20;
      try { this.host = localStorage.getItem(LS_HOST) || DEFAULT_HOST; } catch (e) { this.host = DEFAULT_HOST; }
      var nm = '';
      try { if (typeof Account !== 'undefined' && Account.loggedIn && Account.name) nm = String(Account.name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 16); } catch (e) {}
      try { nm = localStorage.getItem(LS_NAME) || nm; } catch (e) {}
      if (!nm || nm.length < 3) nm = 'Player' + Math.floor(Math.random() * 900 + 100);
      this.pname = nm; this.status = null; this.busy = false;
    }
    layout() {
      var u = this.game.ui, cx = u.w / 2, self = this; this.fields = {};
      this.addField('host', cx - 170, 56, 230, '服务器地址：mc.example.com:25565 或 TinyCat 的 http(s)://地址', 110, function (v) { return String(v).replace(/[^A-Za-z0-9._:\-\[\]/]/g, '').slice(0, 110); });
      this.addField('pname', cx - 170, 104, 160, '离线玩家名（3-16 位英文/数字/下划线）', 16, nameOnly);
      this.widgets = [
        { x: cx + 68, y: 56, w: 100, h: 20, label: '查询服务器', enabled: !this.busy, onClick: function () { self.query(); } },
        { x: cx + 68, y: 104, w: 100, h: 20, gold: true, label: '进入服务器', enabled: !this.busy && !!this.status, onClick: function () { self.enter(); } },
        { x: 4, y: u.h - 24, w: 64, h: 20, label: '返回', onClick: function () { self.back(); } }
      ];
    }
    submit() { this.query(); }
    parseHost() {
      var raw = String(this.host || '').trim();
      var dm = /^(https?:\/\/[^\s]+)$/i.exec(raw);
      if (dm) { var d = dm[1].replace(/\/+$/, ''); return { host: d, port: 0, full: d.replace(/^https?:\/\//i, ''), direct: d }; }
      var s = raw.replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
      var host = s, port = 25565; var m = /^\[([^\]]+)\](?::(\d+))?$/.exec(s) || /^([^:]+)(?::(\d+))?$/.exec(s);
      if (m) { host = m[1]; if (m[2]) port = +m[2]; }
      return { host: host, port: port, full: host + (port && port !== 25565 ? ':' + port : '') };
    }
    query() {
      var self = this, h = this.parseHost();
      if (!h.host) { this.say('先填服务器地址', true); return; }
      var direct = !!h.direct;
      if (!direct && !RoomService.base()) { this.say('没有配置服务器地址（js/netconfig.js）', true); return; }
      this.busy = true; this.status = null; this.layout(); this.say('正在查询 ' + h.full + ' …');
      var url = direct ? (h.direct + '/api/status') : (RoomService.base() + '/api/mc/status?host=' + encodeURIComponent(h.host) + '&port=' + h.port);
      fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        self.busy = false;
        if (!j || !j.ok) { self.status = null; self.layout(); self.say('查询失败：' + ((j && j.error) || '服务器没响应'), true); return; }
        self.status = j; self.host = h.direct || h.full;
        try { localStorage.setItem(LS_HOST, h.full); } catch (e) {}
        self.layout(); self.say('查询成功：' + (j.version || '?') + ' · 在线 ' + (j.players ? j.players.online + '/' + j.players.max : '?'));
      }).catch(function (e) { self.busy = false; self.layout(); self.say('查询失败：' + (e && e.message || e), true); });
    }
    enter() {
      var self = this, h = this.parseHost();
      if (!this.pname || this.pname.length < 3) { this.say('离线玩家名至少 3 个字符', true); return; }
      try { localStorage.setItem(LS_NAME, this.pname); } catch (e) {}
      var direct = !!h.direct, base = direct ? h.direct : RoomService.base(); if (!base) { this.say('没有配置服务器地址', true); return; }
      try { this.game.ui.hideInput(); } catch (e) {}
      this.busy = true; this.layout(); this.say(direct ? '正在直连 TinyCat 服务器…' : '正在连接网关…');
      ext.close(); ext.game = this.game; ext.screen = this; ext.queue = []; ext.deferred = []; ext.ready = false; ext.entMap = null; ext.entities = []; ext.spawn = null; ext.stats = { blocks: 0, unknown: {} }; ext._idcache = {}; ext.active = true; ext.base = base; ext.api = direct ? '/api' : '/api/mc'; ext.sid = null; ext.seq = 0; ext.stopped = false; ext.polling = false; ext.enteredPlay = false;
      fetch(base + (direct ? '/api/session' : '/api/mc/session'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host: h.full, name: this.pname }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (ext.game !== self.game || ext.stopped) return;
          if (!j || !j.ok || !j.sid) { ext.active = false; self.busy = false; if (self.game.ui.screen === self) self.say('网关创建会话失败：' + ((j && j.error) || '未知错误'), true); return; }
          ext.sid = j.sid; ext.seq = 0;
          if (self.game.ui.screen === self) self.say('已连上网关，正在进入 ' + h.full + ' …');
          ext.poll();
        })
        .catch(function (e) { ext.active = false; self.busy = false; if (self.game.ui.screen === self) self.say('无法连接网关：' + (e && e.message || e), true); });
    }
    startWorld(m) {
      var self = this, g = this.game;
      Promise.resolve().then(function () { return g.createWorld('原版服 · ' + String(self.host).slice(0, 20), '20261216', 'survival', false, {}); }).then(function () {
        var tries = 0;
        (function waitPlay() {
          if (g.state === 'play' && g.world && g.player) {
            ext.ready = true; ext.enteredPlay = true;
            try {
              var p = g.player, py = mapY(m.y); if (py < 0) py = mapY(64);
              p.pos = [m.x, py + 2, m.z]; if (p.prev) p.prev = [m.x, py + 2, m.z]; if ('vy' in p) p.vy = 0;
            } catch (e) {}
            try { g.ui.message('已连接到原版服务器（' + m.version + '）—— 地形来自服务器，按 T 聊天会发到服务器', '#7FFF7F'); } catch (e) {}
            ext.schedule();
            return;
          }
          if (++tries > 240) { self.say('进入本地世界超时', true); return; }
          setTimeout(waitPlay, 100);
        })();
      }).catch(function (e) { self.say('创建本地世界失败：' + (e && e.message || e), true); });
    }
    drawExtra(ui) {
      this.drawFields(ui);
      var c = ui.ctx, cx = ui.w / 2, y = 138, x = cx - 170;
      if (this.status) {
        Font.draw(c, '版本：' + (this.status.version || '?') + '（协议 ' + (this.status.protocol || '?') + '）', x, y, '#7FFF7F');
        var pl = this.status.players; Font.draw(c, pl ? '在线人数：' + pl.online + ' / ' + pl.max : '在线人数：?', x, y + 16, '#E0E0E0');
        Font.draw(c, 'MOTD：' + String(this.status.motd || '').replace(/\n/g, ' ').slice(0, 44), x, y + 32, '#A0A0A0');
      } else {
        Font.draw(c, '支持离线模式（online-mode=false）的原版 Java 服务器', x, y, '#A0A0A0');
        Font.draw(c, '版本由网关自动识别（能连到哪版取决于服务器端网关支持）', x, y + 16, '#808080');
      }
      Font.draw(c, '进入后：地形来自服务器；按 T 聊天会发到服务器；不能挖方块/用背包', x, y + 56, '#808080');
    }
  }
  window.ExternalServerScreen = ExternalServerScreen;

  // 外服背包（只读展示，数据来自原版服务器的玩家背包）
  class ExternalInventoryScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '原版服务器背包');
      this.parent = parent; this.titleY = 20;
      this.layout();
    }
    layout() {
      var self = this;
      this.fields = {};
      this.widgets = [{ x: 4, y: this.game.ui.h - 24, w: 64, h: 20, label: '返回', onClick: function () { self.back(); } }];
    }
    drawExtra(ui) {
      var c = ui.ctx, cx = ui.w / 2, x = cx - 170, y = 48;
      var items = window.__tmcExternal.inv || [];
      Font.draw(c, '背包物品（' + items.length + ' 组，来自原版服务器）', x, y, '#FFFFFF'); y += 20;
      if (!items.length) Font.draw(c, '（背包是空的，或者服务器还没同步过来）', x, y, '#A0A0A0');
      for (var i = 0; i < items.length && i < 16; i++) {
        var it = items[i];
        Font.draw(c, (it.d || it.name) + ' × ' + it.n + '  [槽位 ' + it.slot + ']', x, y, '#E0E0E0'); y += 15;
      }
      Font.draw(c, '按 E 或左上角按钮关闭；切回物品栏用引擎默认界面', x, 20 + 0, '#808080');
    }
  }
  window.ExternalInventoryScreen = ExternalInventoryScreen;
  window.__tmcMakeExternal = function (g, p) { return new ExternalServerScreen(g, p); };
  try {
    var _origPressAction = pressAction;
    pressAction = function (g, act, e) {
      if (act === 'inventory' && ext.active && ext.ready && g === ext.game) { g.ui.open(new ExternalInventoryScreen(g, null)); return true; }
      return _origPressAction(g, act, e);
    };
  } catch (e) {}

  // 挖方块 / 放方块：外服世界里按住左键挖准星方块、右键往准星方块面上放（发给网关 → 原版服务器执行）
  setInterval(function () {
    try {
      if (!ext.active || !ext.ready || !ext.game) return;
      var g = ext.game; if (g.state !== 'play' || g.net) return;
      if (g.ui && g.ui.screen) return;
      var rm = g.rawMouse, t = g.target; if (!rm || !t || !t.pos) return;
      var now = Date.now(), key = t.pos[0] + ',' + t.pos[1] + ',' + t.pos[2];
      if (rm[0]) {
        if (ext._dk !== key) { ext._dk = key; ext._dt = now; ext._dsent = false; }
        else if (!ext._dsent && now - (ext._dt || 0) >= 650) { ext._dsent = true; ext.send({ t: 'dig', x: t.pos[0], y: t.pos[1], z: t.pos[2] }); }
      } else { ext._dk = ''; ext._dsent = false; }
      if (rm[2]) { if (now - (ext._pt || 0) > 700) { ext._pt = now; ext.send({ t: 'place', x: t.pos[0], y: t.pos[1], z: t.pos[2], face: t.face | 0 }); } }
    } catch (e) {}
  }, 150);

  // 多人游戏界面左上角加一个「原版 Java 服」入口
  try {
    var _mpLayout = MultiplayerScreen.prototype.layout;
    MultiplayerScreen.prototype.layout = function () {
      var r = _mpLayout.call(this);
      try {
        var self = this;
        this.widgets = (this.widgets || []).filter(function (w) { return !(w && w.label === '原版 Java 服'); });
        this.widgets.push({ x: 4, y: 4, w: 92, h: 18, gold: true, label: '原版 Java 服', tip: ['连接原版 Minecraft Java 服务器（离线模式，自动识别版本）'], onClick: function () { self.game.ui.hideInput(); self.game.ui.open(new ExternalServerScreen(self.game, self)); } });
      } catch (e) {}
      return r;
    };
  } catch (e) {}
})();
