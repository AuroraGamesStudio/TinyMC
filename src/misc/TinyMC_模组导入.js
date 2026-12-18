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


// ================= 活动中心（14 天签到 / 每日任务 / 累计奖励 / LittleSkin / 土豆史诗） =================
(function () {
  'use strict';
  function cu() { return (typeof RoomService !== 'undefined' && RoomService.base()) || ''; }
  function fmtMin(sec) { sec = sec | 0; const m = Math.floor(sec / 60), s = sec % 60; return m > 0 ? (m + ' 分 ' + s + ' 秒') : (s + ' 秒'); }
  function applyStatus(s) {
    if (!s || !s.ok) return;
    window.__tmcEventStatus = s;
    try {
      if (typeof Account !== 'undefined' && Account.data) {
        Account.data.owned = Array.isArray(s.extras) ? s.extras.slice() : [];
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
      if (window.__tmcPotatoActive) mode = 'potato';
      else if (window.__tmcExternal && window.__tmcExternal.active && window.__tmcExternal.game === g) mode = 'server';
      else if (g.mode === 'creative') mode = 'creative';
      this.busy = true;
      try { const s = await Account.api('/api/event/heartbeat', { mode: mode, sec: 10 }); applyStatus(s); if (g.ui.screen && g.ui.screen instanceof ActivityScreen) g.ui.screen.layout(); } catch (e) {} finally { this.busy = false; }
    },
    tick() { const now = Date.now(); if (now - this.lastBeat < 9500) return; this.lastBeat = now; this.beat(); }
  };
  setInterval(function () { EC.tick(); }, 5000);
  setTimeout(function () { EC.refresh(); }, 2500);

  function openPotato(g) {
    try { g.ui.hideInput(); } catch (e) {}
    if (window.__tmcPotatoBox) { window.__tmcPotatoBox.style.display = 'flex'; window.__tmcPotatoActive = true; return; }
    const box = document.createElement('div');
    box.id = '__tmcPotatoBox';
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;flex-direction:column;';
    const bar = document.createElement('div');
    bar.style.cssText = 'height:30px;flex:0 0 30px;background:#111827;color:#e5e7eb;display:flex;align-items:center;justify-content:space-between;padding:0 10px;font:14px sans-serif;';
    bar.innerHTML = '<span>🥔 土豆史诗 · 内置玩法（对枪 / 排位 / 爆破 / 热区 / 淘汰赛 / 搜打撤 / 枪皮衣柜）</span>';
    const btn = document.createElement('button');
    btn.textContent = '退出土豆史诗';
    btn.style.cssText = 'background:#ef4444;color:#fff;border:0;border-radius:4px;padding:3px 12px;cursor:pointer;font:13px sans-serif;';
    btn.onclick = function () { box.style.display = 'none'; window.__tmcPotatoActive = false; EC.tick(); };
    bar.appendChild(btn);
    const fr = document.createElement('iframe');
    fr.src = cu() + '/potato/index.html';
    fr.allow = 'fullscreen; autoplay; gamepad; pointer-lock';
    fr.style.cssText = 'flex:1 1 auto;width:100%;border:0;background:#000;';
    box.appendChild(bar); box.appendChild(fr); document.body.appendChild(box);
    window.__tmcPotatoBox = box; window.__tmcPotatoActive = true;
    EC.lastBeat = 0; EC.tick();
  }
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
        this.widgets.push({ x: cx - 100, y: bottomY, w: 98, h: 20, gold: true, label: () => this.busy ? '处理中…' : (s && s.signedToday ? '今日已签到' : '立即签到'), enabled: !this.busy && !!(s && s.canSign && !s.signedToday), tip: s ? (s.signedToday ? ['明天继续来累计连续签到'] : ['点击立即签到，活动从现在开始', '连续签到 14 天领猫猫头衔（猫刷怪蛋）']) : ['加载中'], onClick: () => this.sign() }, { x: cx + 2, y: bottomY, w: 98, h: 20, label: '返回', onClick: () => this.back() });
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
        Font.center(c, fitText('连续签到第 13 天：伙伴 大肥鱼（DeepSeek） · 第 14 天：猫猫头衔（猫刷怪蛋）', u.w - 8), cx, 188, '#AAAAAA');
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
        this.widgets.push({ x: 4, y: 68, w: 96, h: 18, gold: true, label: '活动中心 · 签到', tip: ['14 天连续签到：猫猫虫/新宠物/大肥鱼伙伴/猫猫头衔', '每日玩法任务、累计奖励、LittleSkin 皮肤兑换券'], onClick: function () { g.ui.hideInput(); g.ui.open(new ActivityScreen(g, self)); } });
        this.widgets.push({ x: 4, y: 90, w: 96, h: 18, blue: true, label: '🥔 土豆史诗', tip: ['内置土豆史诗：对枪、排位、爆破、热区、淘汰赛、搜打撤、枪皮'], onClick: function () { openPotato(g); } });
      } catch (e) {}
      return r;
    };
  }
  hookTitle();
})();

/* ==========================================================================================
 * 原生「土豆史诗」玩法（不再使用 iframe）：自建服务器资料、在线匹配/对战、引擎内竞技场
 * 模式：排位/匹配 1V1、2V2 淘汰、团队竞技、热区、爆破、搜打撤、训练场、枪皮衣柜、排行榜
 * ========================================================================================== */
(function () {
  if (window.__potatoNativeReady) return;
  window.__potatoNativeReady = true;

  const MODES = {
    ranked: { name: '排位 · 1V1 对枪', en: 'RANKED DUEL', desc: '五局三胜制 · 胜 +24 分 / 负 -8 分', kind: 'duel', target: 5, concurrency: 1, time: 180, color: '#FF5A1F', icon: '♛', tag: 'RANKED' },
    casual: { name: '匹配 · 1V1 对枪', en: 'CASUAL DUEL', desc: '不计分练枪 · 先到 5 杀获胜', kind: 'duel', target: 5, concurrency: 1, time: 180, color: '#19C79A', icon: '⚔', tag: 'DUEL' },
    duel2: { name: '2V2 淘汰赛', en: '2V2 ELIMINATION', desc: '双人围攻 · 淘汰 6 名特工', kind: 'duel', target: 6, concurrency: 2, time: 150, color: '#19C79A', icon: '⛨', tag: '2V2' },
    tdm: { name: '团队竞技 · 4V4', en: 'TEAM DEATHMATCH', desc: '团队对抗 · 击杀 12 名敌人', kind: 'duel', target: 12, concurrency: 3, time: 180, color: '#3E7BFA', icon: '☠', tag: '4V4' },
    hotzone: { name: '热区争夺', en: 'HOT ZONE', desc: '占领中央热区冲到 100% 获胜', kind: 'zone', concurrency: 2, time: 120, color: '#FF7A45', icon: '◎', tag: 'CONTROL' },
    bomb: { name: '爆破 · 5V5 竹海基地', en: 'DEFUSE 5V5', desc: '在中央安放炸弹并守住 25 秒', kind: 'bomb', concurrency: 2, time: 200, color: '#E8423F', icon: '✹', tag: 'DEFUSE' },
    extract: { name: '搜打撤 · 撤离行动', en: 'EXTRACTION', desc: '搜刮 3 个物资箱，去信标撤离', kind: 'extract', concurrency: 2, time: 180, color: '#F2B705', icon: '▣', tag: 'EXTRACT' },
    train: { name: '训练场 · 靶场', en: 'TRAINING', desc: '60 秒打靶练枪 · 不扣分', kind: 'train', concurrency: 3, time: 60, color: '#8F6BF2', icon: '✦', tag: 'TRAINING' },
    wardrobe: { name: '枪皮衣柜', en: 'ARMORY', desc: '用土豆币买枪皮并装备', kind: 'ui', color: '#58C8F0', icon: '❖', tag: 'ARMORY' },
    leaderboard: { name: '排行榜', en: 'LEADERBOARD', desc: '自建服段位积分榜', kind: 'ui', color: '#FFD84A', icon: '♜', tag: 'TOP 20' }
  };

  const FALLBACK_PROFILE = {
    name: '玩家', rp: 0, tier: '土豆新兵', tierIcon: 'Ⅰ', nextRp: 60, nextTier: '青铜土豆', coins: 0, wins: 0, losses: 0, kills: 0, matches: 0,
    skin: 'default', skins: [{ id: 'default', name: '原味土豆', price: 0, color: '#FF8A2A', tip: '经典橘色土豆步枪', owned: true }], leaderboardRank: 0, offline: true
  };

  const S = window.__potato = {
    active: false, ended: false, online: false, mode: null, cfg: null, kind: null, profile: null, bots: [], arenaWorld: null,
    baseY: 4, hp: 100, maxHp: 100, kills: 0, sec: 0, ammo: 30, mag: 30, reloading: false, reloadAt: 0, nextShot: 0,
    zoneProg: 0, plantProg: 0, bombAt: 0, bombPhase: 'plant', loots: [], lootProg: {}, lootCount: 0, extractProg: 0,
    peerHp: 100, ws: null, mid: '', peer: '', side: 0, skin: { color: '#FF8A2A', name: '原味土豆' }, botsList: [],
    hitT: 0, lastHurt: 0, lastTick: 0, lastClean: 0, queueing: false, queueWs: null, raf: 0, lobbyOpen: false
  };

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function pBase() { try { return (typeof RoomService !== 'undefined' && RoomService.base && RoomService.base()) || ''; } catch (e) { return ''; } }
  function pApi(path, body) {
    if (typeof Account !== 'undefined' && Account.api) return Account.api(path, body || {});
    const base = pBase();
    return fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ _t: (typeof Account !== 'undefined' && Account.token) || '' }, body || {})) }).then(r => r.json());
  }
  function wsBase() {
    const base = pBase();
    if (base) return base.replace(/^http/, 'ws');
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  }

  // ---------------- CSS ----------------
  const CSS = `
#potato-lobby{position:fixed;inset:0;z-index:9990;display:none;overflow:auto;color:#eef2f8;font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;background:radial-gradient(120% 90% at 75% 0%,#2a1a10 0%,#14161c 45%,#0b0d12 100%);} 
#potato-lobby *{box-sizing:border-box}
#potato-lobby .pl-wrap{max-width:1120px;margin:0 auto;padding:22px 24px 30px}
#potato-lobby .pl-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#potato-lobby .pl-logo{font:900 26px/1 "Arial Black",Impact,sans-serif;letter-spacing:2px;color:#fff;display:flex;align-items:center;gap:10px}
#potato-lobby .pl-logo i{display:inline-flex;width:38px;height:38px;align-items:center;justify-content:center;border-radius:10px;background:linear-gradient(135deg,#ff8a2a,#b64500);color:#fff;font-style:normal;font-size:22px;box-shadow:0 0 22px rgba(255,138,42,.45)}
#potato-lobby .pl-logo span{font-size:13px;letter-spacing:1px;color:#ffb36a;font-weight:700}
#potato-lobby .pl-live{margin-left:4px;font-size:11px;border:1px solid rgba(25,199,154,.55);color:#37e3b7;border-radius:99px;padding:4px 10px;background:rgba(25,199,154,.1)}
#potato-lobby .pl-close{margin-left:auto;background:#20242e;border:1px solid #3a4050;color:#cfd6e4;border-radius:8px;padding:8px 16px;cursor:pointer;font-size:13px}
#potato-lobby .pl-close:hover{border-color:#ff8a2a;color:#fff}
#potato-lobby .pl-stats{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
#potato-lobby .pl-stat{flex:1;min-width:140px;background:linear-gradient(160deg,#1c2029,#151820);border:1px solid #2c3240;border-radius:12px;padding:10px 14px}
#potato-lobby .pl-stat small{display:block;color:#7d879b;font-size:10px;letter-spacing:1px;margin-bottom:4px}
#potato-lobby .pl-stat b{font-size:19px;color:#fff}
#potato-lobby .pl-stat b em{font-style:normal;color:#ffb04a}
#potato-lobby .pl-hero{display:flex;align-items:center;gap:16px;margin-top:18px;padding:18px 20px;border-radius:14px;background:linear-gradient(100deg,rgba(255,90,31,.22),rgba(255,138,42,.05) 55%,rgba(25,199,154,.12));border:1px solid rgba(255,138,42,.35);flex-wrap:wrap}
#potato-lobby .pl-hero h1{margin:0;font:900 34px/1.05 "Microsoft YaHei",sans-serif;letter-spacing:2px}
#potato-lobby .pl-hero h1 small{font:800 12px "Arial Black",sans-serif;color:#ffae60;letter-spacing:2px;margin-left:8px}
#potato-lobby .pl-hero p{margin:7px 0 0;color:#b9c2d4;font-size:12px}
#potato-lobby .pl-online{margin-left:auto;display:flex;gap:10px;flex-wrap:wrap}
#potato-lobby .pl-online button{border:0;border-radius:10px;padding:12px 16px;font-weight:800;font-size:14px;cursor:pointer;color:#1b1006;background:linear-gradient(135deg,#ffb347,#ff7a1a);box-shadow:0 6px 20px rgba(255,122,26,.28);transition:.15s}
#potato-lobby .pl-online button[data-online="casual"]{background:linear-gradient(135deg,#37e3b7,#129d82);color:#04261f;box-shadow:0 6px 20px rgba(25,199,154,.24)}
#potato-lobby .pl-online button:hover{transform:translateY(-2px);filter:brightness(1.08)}
#potato-lobby .pl-sec{display:flex;align-items:center;gap:10px;margin:20px 0 10px;color:#8e98ab;font-size:12px;letter-spacing:1px}
#potato-lobby .pl-sec b{color:#fff;font-size:14px;letter-spacing:0}
#potato-lobby .pl-modes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
@media(max-width:900px){#potato-lobby .pl-modes{grid-template-columns:repeat(2,minmax(0,1fr))}#potato-lobby .pl-online{margin-left:0}}
#potato-lobby .pl-card{position:relative;text-align:left;border:1px solid #2b303c;border-radius:13px;padding:14px 13px 12px;background:linear-gradient(165deg,#1c2029,#12151c);color:#eef2f8;cursor:pointer;overflow:hidden;transition:.16s;min-height:118px;display:flex;flex-direction:column}
#potato-lobby .pl-card:before{content:"";position:absolute;left:0;top:0;right:0;height:3px;background:var(--mc,#ff8a2a);opacity:.9}
#potato-lobby .pl-card:hover{transform:translateY(-3px);border-color:var(--mc,#ff8a2a);box-shadow:0 10px 26px rgba(0,0,0,.4),0 0 0 1px var(--mc,#ff8a2a) inset}
#potato-lobby .pl-card .ic{font-size:22px;color:var(--mc,#ff8a2a);line-height:1}
#potato-lobby .pl-card .tg{font-size:9px;letter-spacing:1.5px;color:#7d879b;margin-top:8px}
#potato-lobby .pl-card .tt{font-weight:800;font-size:14px;margin-top:3px}
#potato-lobby .pl-card .de{font-size:11px;color:#98a3b6;margin-top:5px;line-height:1.45;flex:1}
#potato-lobby .pl-card .go{font-size:11px;color:var(--mc,#ff8a2a);margin-top:8px;font-weight:700}
#potato-lobby .pl-foot{margin-top:18px;color:#6f7a8f;font-size:11px;line-height:1.7;border-top:1px solid #242a36;padding-top:12px}
.pl-modal{position:fixed;inset:0;z-index:9995;background:rgba(5,7,11,.78);display:none;align-items:center;justify-content:center;padding:20px}
.pl-modal.on{display:flex}
.pl-modal .box{width:min(820px,96vw);max-height:88vh;overflow:auto;background:linear-gradient(170deg,#1d222c,#12151c);border:1px solid #343c4c;border-radius:16px;padding:20px 22px;color:#eef2f8;font-family:"Microsoft YaHei",sans-serif}
.pl-modal h2{margin:0 0 4px;font-size:20px}
.pl-modal .sub{color:#8d98ad;font-size:12px;margin-bottom:14px}
.pl-modal .x{float:right;background:#252b37;border:1px solid #3b4456;color:#cfd6e4;border-radius:8px;padding:5px 12px;cursor:pointer}
.pl-skins{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
@media(max-width:700px){.pl-skins{grid-template-columns:1fr 1fr}}
.pl-skin{border:1px solid #2f3644;border-radius:11px;padding:12px;background:#181c25;position:relative}
.pl-skin .sw{height:7px;border-radius:4px;margin-bottom:9px}
.pl-skin b{display:block;font-size:14px}
.pl-skin small{display:block;color:#8f9ab0;font-size:11px;margin:4px 0 9px}
.pl-skin button{border:0;border-radius:7px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;background:#2a3140;color:#dfe5f2}
.pl-skin button.buy{background:linear-gradient(135deg,#ffb347,#ff7a1a);color:#201005}
.pl-skin button.on{background:#12483c;color:#53e7bf}
.pl-rank{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;background:#191d26;margin-bottom:7px;font-size:13px}
.pl-rank .no{width:26px;color:#ffae4a;font-weight:800}
.pl-rank .nm{flex:1;font-weight:700}
.pl-rank .ti{color:#9ea9bc;font-size:11px;width:100px}
.pl-rank .rp{color:#ffd24a;font-weight:800}
#potato-queue{position:fixed;inset:0;z-index:9997;display:none;align-items:center;justify-content:center;background:rgba(5,7,11,.78);color:#eef2f8;font-family:"Microsoft YaHei",sans-serif}
#potato-queue .qbox{width:min(430px,92vw);border:1px solid #3a4354;border-radius:16px;padding:24px;background:linear-gradient(170deg,#1e232d,#12151b);text-align:center}
#potato-queue h3{margin:0 0 8px;font-size:19px}
#potato-queue p{margin:0 0 16px;color:#9aa6bb;font-size:13px;line-height:1.6}
#potato-queue .spin{width:34px;height:34px;border:3px solid #333c4d;border-top-color:#ff8a2a;border-radius:50%;margin:0 auto 14px;animation:plspin .8s linear infinite}
@keyframes plspin{to{transform:rotate(360deg)}}
#potato-queue button{background:#2a3140;border:1px solid #465066;color:#e6ecf7;border-radius:9px;padding:9px 18px;cursor:pointer}
#potato-loading{position:fixed;inset:0;z-index:9998;display:none;align-items:center;justify-content:center;background:#0b0d12;color:#fff;font-family:"Microsoft YaHei",sans-serif;text-align:center}
#potato-loading .lb{max-width:460px;padding:24px}
#potato-loading .spin{width:38px;height:38px;border:3px solid #2d3444;border-top-color:#ff8a2a;border-radius:50%;margin:0 auto 16px;animation:plspin .8s linear infinite}
#potato-loading h2{margin:0 0 8px;font-size:20px}
#potato-loading p{color:#98a4b8;font-size:13px;margin:0}
#potato-result{position:fixed;inset:0;z-index:9996;display:none;align-items:center;justify-content:center;background:rgba(5,7,11,.82);color:#eef2f8;font-family:"Microsoft YaHei",sans-serif}
#potato-result .rb{width:min(520px,93vw);border-radius:18px;padding:26px 28px;background:linear-gradient(170deg,#1f242f,#12151b);border:1px solid #3a4355;text-align:center}
#potato-result.win .rb{border-color:#2e9c7f;box-shadow:0 0 40px rgba(25,199,154,.18)}
#potato-result.lose .rb{border-color:#9c3a3a;box-shadow:0 0 40px rgba(232,66,63,.15)}
#potato-result h1{margin:0;font-size:38px;letter-spacing:4px}
#potato-result.win h1{color:#4de5bd}#potato-result.lose h1{color:#ff6b66}
#potato-result .rs{color:#a4afc2;font-size:13px;margin:8px 0 16px}
#potato-result .rst{display:flex;gap:10px;justify-content:center;margin-bottom:14px}
#potato-result .rst div{flex:1;background:#181c25;border:1px solid #2d3444;border-radius:10px;padding:10px}
#potato-result .rst small{display:block;color:#7e899d;font-size:10px}
#potato-result .rst b{font-size:18px}
#potato-result .rw{color:#ffd24a;font-size:13px;margin-bottom:18px}
#potato-result button{border:0;border-radius:10px;padding:11px 22px;margin:0 5px;font-weight:800;cursor:pointer;font-size:14px;background:#2a3140;color:#eef2f8}
#potato-result button.again{background:linear-gradient(135deg,#ffb347,#ff7a1a);color:#201005}
#potato-hud{position:fixed;inset:0;z-index:9000;pointer-events:none;display:none;font-family:"Microsoft YaHei",system-ui,sans-serif;color:#fff;user-select:none}
#potato-hud .ph-top{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:16px;padding:8px 18px;border-radius:12px;background:rgba(12,15,21,.72);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(4px);font-size:13px;font-weight:700}
#potato-hud .ph-top b{color:#ffb04a;font-size:15px}
#potato-hud .ph-left{position:absolute;left:22px;bottom:78px;width:220px}
#potato-hud .ph-hp{height:14px;border-radius:8px;background:rgba(10,12,18,.72);border:1px solid rgba(255,255,255,.18);overflow:hidden}
#potato-hud .ph-hp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff4b4b,#ffb347);transition:width .12s}
#potato-hud .ph-hpn{margin-top:5px;font-size:12px;color:#ffd7d7;text-shadow:0 1px 3px #000}
#potato-hud .ph-right{position:absolute;right:24px;bottom:66px;text-align:right}
#potato-hud .ph-ammo{font:900 36px/1 "Arial Black",Arial;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.65)}
#potato-hud .ph-ammo span{font-size:16px;color:#b9c4d6}
#potato-hud .ph-gun{margin-top:7px;font-size:12px;color:var(--skin,#ff8a2a);font-weight:700;text-shadow:0 1px 3px #000}
#potato-hud .ph-gun i{display:inline-block;width:72px;height:5px;border-radius:3px;background:var(--skin,#ff8a2a);vertical-align:middle;margin-left:6px;box-shadow:0 0 12px var(--skin,#ff8a2a)}
#potato-hud .ph-cross{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%);opacity:.95}
#potato-hud .ph-cross:before,#potato-hud .ph-cross:after{content:"";position:absolute;background:#fff;box-shadow:0 0 3px #000}
#potato-hud .ph-cross:before{left:10px;top:2px;width:2px;height:18px}
#potato-hud .ph-cross:after{top:10px;left:2px;height:2px;width:18px}
#potato-hud .ph-hit{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;opacity:0;background:linear-gradient(45deg,transparent 45%,#fff 45% 55%,transparent 55%),linear-gradient(-45deg,transparent 45%,#fff 45% 55%,transparent 55%);filter:drop-shadow(0 0 3px #ff7a1a)}
#potato-hud .ph-dmg{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 52%,rgba(232,40,40,.85) 100%)}
#potato-hud .ph-obj{position:absolute;left:50%;top:72px;transform:translateX(-50%);width:min(460px,72vw);text-align:center;padding:9px 16px;border-radius:11px;background:rgba(12,15,21,.68);border:1px solid rgba(255,255,255,.12);font-size:13px;font-weight:700}
#potato-hud .ph-obj .bar{height:6px;border-radius:4px;background:rgba(255,255,255,.14);margin-top:7px;overflow:hidden;display:none}
#potato-hud .ph-obj .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff8a2a,#ffd24a)}
#potato-hud .ph-feed{position:absolute;right:24px;top:70px;text-align:right;font-size:12px;line-height:1.8;color:#ffe0b8;text-shadow:0 1px 3px #000}
#potato-hud .ph-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:6px 14px;border-radius:8px;background:rgba(12,15,21,.66);font-size:11px;color:#aab6c9}
#potato-hud .ph-exit{position:absolute;right:16px;top:14px;pointer-events:auto;background:#b62e2e;border:1px solid #ff8a8a;color:#fff;border-radius:7px;padding:6px 12px;font-size:12px;cursor:pointer;font-weight:700}
#potato-hud .ph-exit:hover{background:#d63a3a}
#potato-hud.ph-dim .ph-top,#potato-hud.ph-dim .ph-left,#potato-hud.ph-dim .ph-right,#potato-hud.ph-dim .ph-cross,#potato-hud.ph-dim .ph-obj,#potato-hud.ph-dim .ph-feed,#potato-hud.ph-dim .ph-hint{display:none}
`;
  const stEl = document.createElement('style'); stEl.id = 'potato-native-style'; stEl.textContent = CSS; document.head.appendChild(stEl);

  // ---------------- DOM ----------------
  let lobbyEl = null, modalEl = null, queueEl = null, loadEl = null, hudEl = null, resEl = null;
  function ensureLobby() {
    if (lobbyEl) return;
    lobbyEl = document.createElement('div'); lobbyEl.id = 'potato-lobby'; document.body.appendChild(lobbyEl);
    lobbyEl.addEventListener('click', function (ev) {
      const el = ev.target.closest('[data-act]'); if (!el) return; ev.preventDefault(); ev.stopPropagation();
      const act = el.dataset.act;
      if (act === 'close') closeLobby();
      else if (act === 'mode') { const m = el.dataset.mode; if (MODES[m] && MODES[m].kind === 'ui') { m === 'wardrobe' ? openWardrobeModal() : openLeaderboardModal(); } else startMode(m); }
      else if (act === 'online') startOnline(el.dataset.online);
      else if (act === 'modal-close') closeModal();
      else if (act === 'skin-buy') buySkin(el.dataset.id);
      else if (act === 'skin-equip') equipSkin(el.dataset.id);
    });
    modalEl = document.createElement('div'); modalEl.className = 'pl-modal'; modalEl.id = 'potato-modal'; document.body.appendChild(modalEl);
    modalEl.addEventListener('click', function (ev) { if (ev.target === modalEl || ev.target.closest('[data-act="modal-close"]')) closeModal(); const el = ev.target.closest('[data-act]'); if (!el) return; const act = el.dataset.act; if (act === 'skin-buy') buySkin(el.dataset.id); else if (act === 'skin-equip') equipSkin(el.dataset.id); });
    queueEl = document.createElement('div'); queueEl.id = 'potato-queue'; queueEl.innerHTML = '<div class="qbox"><div class="spin"></div><h3 id="pq-title">正在连接自建服务器…</h3><p id="pq-text">在线匹配 1V1 · 服务器：api.catmeowgo.top/tinymc</p><button id="pq-cancel">取消匹配</button></div>'; document.body.appendChild(queueEl);
    queueEl.querySelector('#pq-cancel').addEventListener('click', cancelQueue);
    loadEl = document.createElement('div'); loadEl.id = 'potato-loading'; loadEl.innerHTML = '<div class="lb"><div class="spin"></div><h2>正在准备土豆史诗竞技场…</h2><p>原生引擎地图生成中，首次进入约需几秒</p></div>'; document.body.appendChild(loadEl);
    resEl = document.createElement('div'); resEl.id = 'potato-result'; document.body.appendChild(resEl);
    resEl.addEventListener('click', function (ev) { const el = ev.target.closest('[data-act]'); if (!el) return; if (el.dataset.act === 'again') { hideResult(); if (S.online) startOnline(S.mode); else startMode(S.mode); } else if (el.dataset.act === 'lobby') { hideResult(); leaveMatch(true); } });
  }
  function getProfile() { if (!S.profile) S.profile = Object.assign({}, FALLBACK_PROFILE); return S.profile; }
  function renderLobby() {
    ensureLobby(); const p = getProfile();
    const cards = Object.keys(MODES).map(function (k) {
      const m = MODES[k];
      return '<button class="pl-card" style="--mc:' + m.color + '" data-act="mode" data-mode="' + k + '"><div class="ic">' + m.icon + '</div><div class="tg">' + esc(m.tag || '') + '</div><div class="tt">' + esc(m.name) + '</div><div class="de">' + esc(m.desc) + '</div><div class="go">点击进入 ›</div></button>';
    }).join('');
    lobbyEl.innerHTML = '<div class="pl-wrap">' +
      '<div class="pl-top"><div class="pl-logo"><i>🥔</i>POTATO EPIC <span>土豆史诗</span></div><div class="pl-live">自建服务器 · 运行中</div><button class="pl-close" data-act="close">返回标题</button></div>' +
      '<div class="pl-stats">' +
        '<div class="pl-stat"><small>段位 / RANK</small><b><em>' + esc(p.tierIcon || 'Ⅰ') + '</em> ' + esc(p.tier || '土豆新兵') + '</b></div>' +
        '<div class="pl-stat"><small>段位积分 / RP</small><b>' + (p.rp | 0) + ' <span style="font-size:11px;color:#8793a8">→ ' + (p.nextRp | 0) + ' ' + esc(p.nextTier || '') + '</span></b></div>' +
        '<div class="pl-stat"><small>土豆币 / COINS</small><b><em>' + (p.coins | 0) + '</em> 🥔</b></div>' +
        '<div class="pl-stat"><small>胜场 / WINS</small><b>' + (p.wins | 0) + ' <span style="font-size:11px;color:#8793a8">/' + (p.matches | 0) + ' 场</span></b></div>' +
        '<div class="pl-stat"><small>当前枪皮 / SKIN</small><b style="color:' + esc((p.skins || []).find(function (s) { return s.id === p.skin; })?.color || '#ffb04a') + '">' + esc(((p.skins || []).find(function (s) { return s.id === p.skin; }) || {}).name || '原味土豆') + '</b></div>' +
      '</div>' +
      '<div class="pl-hero"><div><h1>土豆史诗<small>VOXEL SHOOTER</small></h1><p>原生内置玩法 · 无需 iframe · 排位 / 匹配 / 团队竞技 / 热区 / 爆破 / 搜打撤 / 枪皮衣柜</p></div>' +
        '<div class="pl-online"><button data-act="online" data-online="ranked">⚡ 在线排位 1V1</button><button data-act="online" data-online="casual">🌐 在线匹配 1V1</button></div></div>' +
      '<div class="pl-sec"><b>选择玩法</b><span>SOLO / BOT MATCH · 点击卡片立即进入引擎内对局</span></div>' +
      '<div class="pl-modes">' + cards + '</div>' +
      '<div class="pl-foot">在线对战由自建服务器 api.catmeowgo.top/tinymc 承载：/potato-ws 真人匹配与状态转发、/api/potato/* 段位积分 / 土豆币 / 枪皮 / 排行榜。所有模式都在 TinyMC 引擎世界内进行真实枪战（左键射击 · R 换弹 · M 返回大厅）。</div>' +
      '</div>';
  }
  async function refreshProfile() {
    try { const r = await pApi('/api/potato/profile', {}); if (r && r.ok) S.profile = r; else if (!S.profile) S.profile = Object.assign({}, FALLBACK_PROFILE); }
    catch (e) { if (!S.profile) S.profile = Object.assign({}, FALLBACK_PROFILE); }
    if (lobbyEl && lobbyEl.style.display !== 'none' && !S.queueing) renderLobby();
  }
  function openModal(html) { ensureLobby(); modalEl.innerHTML = '<div class="box"><button class="x" data-act="modal-close">关闭 ✕</button>' + html + '</div>'; modalEl.classList.add('on'); }
  function closeModal() { if (modalEl) modalEl.classList.remove('on'); }
  function openWardrobeModal() {
    const p = getProfile(); const skins = p.skins || [];
    openModal('<h2>枪皮衣柜</h2><div class="sub">用土豆币购买枪皮并装备，射击时枪身/HUD 会换成对应颜色。当前土豆币：' + (p.coins | 0) + '</div><div class="pl-skins">' +
      skins.map(function (s) {
        const own = s.owned !== false;
        const eq = p.skin === s.id;
        const btn = !own ? '<button class="buy" data-act="skin-buy" data-id="' + esc(s.id) + '">购买 · ' + (s.price | 0) + ' 🥔</button>' : (eq ? '<button class="on">已装备</button>' : '<button data-act="skin-equip" data-id="' + esc(s.id) + '">装备</button>');
        return '<div class="pl-skin"><div class="sw" style="background:' + esc(s.color) + '"></div><b>' + esc(s.name) + '</b><small>' + esc(s.tip || '') + '</small>' + btn + '</div>';
      }).join('') + '</div>');
  }
  async function openLeaderboardModal() {
    openModal('<h2>段位排行榜</h2><div class="sub">自建服务器 TOP 20 · 按段位积分排序</div><div id="pl-lb-list"><div class="sub">正在读取…</div></div>');
    try {
      const r = await pApi('/api/potato/leaderboard', {});
      const list = (r && r.list) || [];
      const p = getProfile();
      const html = '<div class="pl-rank" style="border:1px solid #3d5a4d"><span class="no">我</span><span class="nm">' + esc(p.name || '玩家') + '</span><span class="ti">' + esc(p.tier || '土豆新兵') + '</span><span class="rp">' + (p.rp | 0) + ' RP</span></div>' +
        (list.length ? list.map(function (x, i) { return '<div class="pl-rank"><span class="no">#' + (i + 1) + '</span><span class="nm">' + esc(x.name) + '</span><span class="ti">' + esc(x.tier) + ' · ' + (x.wins | 0) + ' 胜</span><span class="rp">' + (x.rp | 0) + ' RP</span></div>'; }).join('') : '<div class="sub">还没有人上榜，快去打一把排位吧！</div>');
      const el = document.getElementById('pl-lb-list'); if (el) el.innerHTML = html;
    } catch (e) { const el = document.getElementById('pl-lb-list'); if (el) el.innerHTML = '<div class="sub">读取排行榜失败：' + esc(e.message || e) + '</div>'; }
  }
  async function buySkin(id) {
    try { const r = await pApi('/api/potato/shop/buy', { id: id }); if (r && r.profile) S.profile = r.profile; if (!r || !r.ok) { alert((r && r.error) || '购买失败'); } } catch (e) { alert('购买失败：' + (e.message || e)); }
    if (S.lobbyOpen && lobbyEl) renderLobby(); openWardrobeModal();
  }
  async function equipSkin(id) {
    try { const r = await pApi('/api/potato/shop/equip', { id: id }); if (r && r.profile) S.profile = r.profile; if (!r || !r.ok) alert((r && r.error) || '装备失败'); } catch (e) { alert('装备失败：' + (e.message || e)); }
    if (S.lobbyOpen && lobbyEl) renderLobby(); openWardrobeModal();
  }
  function openLobby(g, parent) {
    ensureLobby(); S.lobbyOpen = true; closeModal();
    lobbyEl.style.display = 'block';
    try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
    if (g && g.state === 'play' && !S.active) {
      try {
        if (!g.ui.screen || g.ui.screen.constructor.name !== 'PotatoPauseScreen') {
          class PotatoPauseScreen extends MenuScreen { constructor(game) { super(game, ''); this.pauses = true; } layout() { this.widgets = []; } draw() {} }
          window.PotatoPauseScreen = PotatoPauseScreen;
          g.ui.open(new PotatoPauseScreen(g));
        }
      } catch (e) {}
    }
    const p = getProfile();
    renderLobby();
    refreshProfile();
  }
  function closeLobby() {
    S.lobbyOpen = false; closeModal(); if (lobbyEl) lobbyEl.style.display = 'none';
    const g = window.game;
    if (g) {
      if (g.state === 'play') { S.active = false; window.__tmcPotatoActive = false; try { g.quitToTitle(); } catch (e) {} }
      else { try { if (g.ui.screen) g.ui.open(new TitleScreen(g)); } catch (e) {} }
    }
  }

  // ---------------- 匹配队列 ----------------
  function showQueue(text, title) {
    ensureLobby(); S.queueing = true;
    queueEl.style.display = 'flex';
    queueEl.querySelector('#pq-title').textContent = title || '正在寻找真人对手…';
    queueEl.querySelector('#pq-text').textContent = text || '在线匹配 1V1 · 服务器：api.catmeowgo.top/tinymc';
  }
  function hideQueue() { S.queueing = false; if (queueEl) queueEl.style.display = 'none'; }
  function cancelQueue() {
    if (S.queueWs) { try { S.queueWs.send(JSON.stringify({ t: 'cancel' })); S.queueWs.close(); } catch (e) {} }
    S.queueWs = null; S.queueCanceled = true; hideQueue();
  }
  function startOnline(mode) {
    if (S.queueing) return; S.queueCanceled = false; S.queueMatched = false;
    showQueue('正在连接自建服务器…');
    let ws;
    try { ws = new WebSocket(wsBase() + '/potato-ws'); } catch (e) { hideQueue(); startMode(mode); return; }
    S.queueWs = ws;
    const fallback = function () {
      if (S.queueMatched || S.queueCanceled) return; S.queueCanceled = true; hideQueue();
      try { ws.close(); } catch (e) {}
      S.queueWs = null; S.note = '暂时没等到真人玩家，已进入人机对局';
      startMode(mode);
    };
    const timer = setTimeout(fallback, 8000);
    ws.onopen = function () {
      if (S.queueCanceled) return;
      ws.send(JSON.stringify({ t: 'queue', mode: mode, name: (typeof Account !== 'undefined' && Account.name) || '玩家', token: (typeof Account !== 'undefined' && Account.token) || '' }));
      showQueue('已连接自建服务器，等待对手加入…（8 秒内没人就进入人机）');
    };
    ws.onmessage = function (ev) {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'queued') { showQueue('正在匹配真人玩家… 服务器已收到排队请求'); return; }
      if (m.t === 'matched') {
        if (S.queueMatched || S.queueCanceled) return;
        S.queueMatched = true; clearTimeout(timer); hideQueue();
        startMode(mode, { online: true, ws: ws, mid: m.mid, side: m.side || 0, peer: m.peer || '对手' });
      }
    };
    ws.onerror = function () { if (!S.queueMatched) { clearTimeout(timer); fallback(); } };
    ws.onclose = function () { if (!S.queueMatched && !S.queueCanceled && S.queueing) { clearTimeout(timer); fallback(); } };
  }

  // ---------------- 场景 ----------------
  function blockId(k, fb) { return (typeof BID !== 'undefined' && BID[k] != null) ? BID[k] : fb; }
  function buildArena(g) {
    const w = g.world; if (!w) return;
    const Y = Math.floor(w.flatTop != null ? w.flatTop : 3) + 1; S.baseY = Y;
    const stoneB = blockId('stone_bricks', 98), smooth = blockId('smooth_stone', 43), quartz = blockId('quartz_block', 155), terr = blockId('terracotta', 172), lamp = blockId('sea_lantern', 169) || blockId('glowstone', 89), glow = blockId('glowstone', 89), glass = blockId('glass', 20);
    const R = 21;
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      const edge = x === -R || x === R || z === -R || z === R;
      const stripe = (Math.floor((x + R) / 3) + Math.floor((z + R) / 3)) % 2;
      w.setBlock(x, Y - 1, z, edge ? terr : (Math.abs(x) + Math.abs(z) < 4 ? quartz : (stripe ? smooth : stoneB)), 0, 0);
      for (let y = Y; y <= Y + 7; y++) {
        if (edge) {
          if (y === Y + 4 && Math.abs(x) % 5 !== 0 && Math.abs(z) % 5 !== 0) w.setBlock(x, y, z, glass, 0, 0);
          else if (y <= Y || y === Y + 5) w.setBlock(x, y, z, (Math.abs(x) % 6 === 0 || Math.abs(z) % 6 === 0) ? quartz : stoneB, 0, 0);
          else w.setBlock(x, y, z, 0, 0, 0);
        } else w.setBlock(x, y, z, 0, 0, 0);
      }
    }
    // 中央热区/炸弹点：发光地砖圆环
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = Math.hypot(x, z); if (d >= 3.1 && d <= 4.0) w.setBlock(x, Y - 1, z, lamp, 0, 0); }
    w.setBlock(0, Y - 1, 0, glow, 0, 0);
    // 掩体墙（四角 + 中间矮墙）
    const covers = [[-8, -5, 2, 2, 3, terr], [8, -5, 2, 2, 3, terr], [-8, 5, 2, 1, 3, stoneB], [8, 5, 2, 1, 3, stoneB], [-14, 0, 2, 2, 3, stoneB], [14, 0, 2, 2, 3, stoneB], [-3, -9, 6, 1, 2, quartz], [3, 9, 6, 1, 2, quartz]];
    for (const c of covers) for (let dx = 0; dx < c[2]; dx++) for (let dz = 0; dz < c[3]; dz++) for (let dy = 0; dy < c[4]; dy++) w.setBlock(c[0] + dx, Y + dy, c[1] + dz, c[5], 0, 0);
    // 四个角柱灯
    for (const c of [[-R + 1, -R + 1], [R - 1, -R + 1], [-R + 1, R - 1], [R - 1, R - 1]]) { for (let y = Y; y < Y + 4; y++) w.setBlock(c[0], y, c[1], quartz, 0, 0); w.setBlock(c[0], Y + 4, c[1], lamp, 0, 0); }
    // 出生点与撤离信标（黄色灯柱）
    for (let y = Y; y < Y + 4; y++) w.setBlock(0, y, 18, quartz, 0, 0); w.setBlock(0, Y + 4, 18, lamp, 0, 0);
    S.loots = [[-14, -10], [14, -10], [0, -16]];
    S.baseFloor = { lamp, glow, quartz };
  }
  async function ensureArena() {
    const g = window.game;
    if (g.state === 'play' && g.world && g.world.flat && S.arenaWorld === g.world) return;
    await g.createWorld('土豆史诗 · 竞技场', 'potatoepic', 'creative', true, { structures: false, cheats: true });
    for (let i = 0; i < 100; i++) {
      await sleep(160);
      if (g.state === 'play' && g.world && g.world.flat) {
        const sc = g.ui.screen && g.ui.screen.constructor.name;
        if (sc !== 'LoadingScreen') break;
      }
    }
    if (g.state !== 'play' || !g.world) throw new Error('竞技场世界创建失败');
    S.arenaWorld = g.world;
  }
  async function startMode(mode, onlineOpts) {
    if (!MODES[mode] || MODES[mode].kind === 'ui') return;
    hideQueue(); closeModal(); if (lobbyEl) lobbyEl.style.display = 'none';
    if (loadEl) loadEl.style.display = 'flex';
    S.lobbyOpen = false; S.queueCanceled = false;
    try { await ensureArena(); } catch (e) { if (loadEl) loadEl.style.display = 'none'; openLobby(window.game); alert('场景加载失败：' + (e.message || e)); return; }
    if (loadEl) loadEl.style.display = 'none';
    try { startMatch(mode, MODES[mode], onlineOpts || {}); } catch (e) { alert('对局启动失败：' + (e.message || e)); openLobby(window.game); }
  }

  // ---------------- 对局核心 ----------------
  function spawnBot(g, x, z, opt) {
    opt = opt || {}; const id = ++S.botSeq;
    const types = ['husk', 'zombie', 'skeleton'];
    const type = opt.type || types[id % types.length];
    let e;
    try { e = new Mob(g, type, x, S.baseY, z); } catch (err) { return null; }
    try { e.T = Object.assign({}, e.T, { drops: [] }); e.fireproof = true; e.persistent = true; } catch (err) {}
    e.customName = opt.name || (opt.remote ? (S.peer || '对手') : ('土豆特工 ' + String(id).padStart(2, '0')));
    e.__potatoBot = true;
    e.yaw = Math.PI; e.bodyYaw = Math.PI; e.headYaw = Math.PI;
    if (!opt.frozen && !opt.remote) { try { e.target = g.player; } catch (err) {} }
    if (opt.remote) { try { e.tick = function () { this.dead = false; this.deathTime = 0; this.health = 20; }; } catch (err) {} }
    try { g.addEntity(e); } catch (err) { g.entities.push(e); }
    const bot = { e: e, id: id, alive: true, remote: !!opt.remote, frozen: !!opt.frozen, home: [x, S.baseY, z], name: e.customName, shotAt: 0, diedAt: 0 };
    S.bots.push(bot); return bot;
  }
  let spawnIdx = 0;
  const SPAWNS = [[-13, -13], [13, -13], [0, -16], [-16, -2], [16, -2], [-6, -14], [6, -14]];
  function spawnNextBot(g) {
    const cfg = S.cfg;
    if (cfg.kind === 'train') {
      const spots = [[-8, -11], [0, -14], [8, -11]];
      for (const sp of spots) if (!S.bots.some(function (b) { return b.alive && b.home[0] === sp[0] && b.home[1] === sp[1]; })) {
        const bot = spawnBot(g, sp[0], sp[1], { frozen: true, name: '训练靶子', type: 'husk' });
        if (bot) bot.frozen = true;
        return true;
      }
      return false;
    }
    const sp = SPAWNS[spawnIdx++ % SPAWNS.length];
    const jitter = (Math.random() - 0.5) * 2;
    const x = sp[0] + jitter, z = sp[1];
    if (g.player && Math.hypot(x - g.player.pos[0], z - g.player.pos[2]) < 7) { spawnIdx++; }
    spawnBot(g, x, z, {}); return true;
  }
  function startMatch(mode, cfg, opt) {
    const g = window.game, p = g.player;
    if (!g || !p || !g.world) throw new Error('游戏世界尚未就绪');
    try { const sc = g.ui && g.ui.screen && g.ui.screen.constructor.name; if (sc === 'PotatoPauseScreen' || sc === 'LoadingScreen') { g.ui.close ? g.ui.close() : g.ui.open(null); } } catch (e) {}
    S.mode = mode; S.cfg = cfg; S.kind = cfg.kind; S.online = !!opt.online;
    S.ws = opt.ws || null; S.mid = opt.mid || ''; S.peer = opt.peer || ''; S.side = opt.side || 0;
    S.active = true; S.ended = false; S.kills = 0; S.sec = 0; S.hp = 100; S.maxHp = 100;
    S.ammo = S.mag = 30; S.reloading = false; S.reloadAt = 0; S.nextShot = 0;
    S.zoneProg = 0; S.plantProg = 0; S.bombPhase = 'plant'; S.bombAt = 0; S.lootCount = 0; S.lootProg = {}; S.extractProg = 0; S.peerHp = 100;
    S.bots = []; S.botSeq = 0; S.nextSpawn = 0; spawnIdx = 0; S.lastTick = performance.now(); S.lastClean = 0; S.lastHurt = 0; S.hitT = 0;
    S.bombPhase = 'plant'; S.looted = {};
    buildArena(g);
    try { g.entities.length = 0; } catch (e) { g.entities = []; }
    try { g.worldTime = 6000; g.weather = 0; g.stats.kills = 0; g.ui.chat.length = 0; g.ui.toasts.length = 0; } catch (e) {}
    p.pos = [0.5, S.baseY, 15.5]; p.vel = [0, 0, 0]; p.yaw = 0; p.pitch = 0; p.flying = false; p.onGround = true; p.health = 20;
    try { p.prevPos = p.pos.slice(); } catch (e) {}
    const prof = getProfile(); S.skin = (prof.skins || []).find(function (x) { return x.id === prof.skin; }) || { color: '#FF8A2A', name: '原味土豆' };
    if (S.online) {
      const rb = spawnBot(g, 0.5, -14.5, { remote: true, name: S.peer || '对手', type: 'husk' });
      S.remoteBot = rb;
      attachMatchWs(S.ws);
    } else {
      S.remoteBot = null;
      if (cfg.kind === 'extract') {
        const w = g.world, chest = blockId('chest', 54), lamp = blockId('sea_lantern', 169) || 89;
        S.loots.forEach(function (c, i) { try { w.setBlock(c[0], S.baseY, c[1], chest, 0, 0); w.setBlock(c[0], S.baseY + 1, c[1], lamp, 0, 0); } catch (e) {} });
      }
      for (let i = 0; i < (cfg.concurrency || 1); i++) spawnNextBot(g);
    }
    window.__tmcPotatoActive = true;
    createHud();
    if (S.raf) cancelAnimationFrame(S.raf);
    const loop = function () { if (!S.active) return; S.raf = requestAnimationFrame(loop); try { updateHud(); } catch (e) {} };
    S.raf = requestAnimationFrame(loop);
  }
  function attachMatchWs(ws) {
    if (!ws) return;
    if (ws.readyState !== 1) { setTimeout(function () { if (S.active && S.online && !S.ended) finish(true, '对手已离开对局'); }, 400); return; }
    ws.onmessage = function (ev) {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!S.active || S.ended || !S.online) return;
      if (m.t === 'st') {
        S.peerHp = Number(m.hp != null ? m.hp : S.peerHp);
        const b = S.remoteBot; if (b && b.e) { b.e.pos[0] = m.x; b.e.pos[1] = m.y; b.e.pos[2] = m.z; b.e.yaw = m.yaw || 0; b.e.bodyYaw = m.yaw || 0; b.e.headYaw = m.yaw || 0; b.e.vel = [0, 0, 0]; }
      } else if (m.t === 'hit') {
        S.hp -= Number(m.dmg) || 0; S.lastHurt = performance.now();
        if (S.hp <= 0) { try { ws.send(JSON.stringify({ t: 'dead' })); } catch (e) {} finish(false, '你被 ' + (S.peer || '对手') + ' 击倒了'); }
      } else if (m.t === 'dead') { S.kills = Math.max(S.kills, 1); finish(true, '击败了 ' + (S.peer || '对手')); }
      else if (m.t === 'leave') { finish(true, '对手已离开对局'); }
    };
    ws.onclose = function () { if (S.active && S.online && !S.ended && S.ws === ws) finish(true, '对手已断开连接'); };
  }
  function sendWs(obj) { if (S.online && S.ws && S.ws.readyState === 1) { try { S.ws.send(JSON.stringify(obj)); } catch (e) {} } }
  function startReload(now) {
    if (S.reloading || S.ammo >= S.mag) return;
    S.reloading = true; S.reloadAt = now + 1150;
  }
  function shoot(g, now) {
    const p = g.player; if (!p) return;
    S.ammo--; S.nextShot = now + 120; S.hitT = 0;
    try { p.swing && p.swing(); } catch (e) {}
    const eye = [p.pos[0], p.pos[1] + p.eye(), p.pos[2]], dir = g.lookDir();
    let bt = 64, bh = null;
    try { bh = g.raycast(eye, dir, 64, false); if (bh) bt = bh.t; } catch (e) {}
    let eh = null; try { eh = g.rayEntity(eye, dir, bt); } catch (e) {}
    if (eh && eh.e && eh.e.__potatoBot) {
      const bot = S.bots.find(function (b) { return b.e === eh.e && b.alive; });
      if (bot) {
        const py = eye[1] + dir[1] * eh.t, head = py > eh.e.pos[1] + ((eh.e.T && eh.e.T.h) || 1.8) * 0.72;
        const dmg = head ? 26 : 13;
        S.hitT = now; S.hitHead = head;
        if (bot.remote && S.online) sendWs({ t: 'hit', dmg: dmg });
        else if (!bot.remote) { try { eh.e.hurt(dmg, { type: 'player', attacker: p, player: true, knockFrom: p.pos.slice(), knock: 0.12 }); } catch (e) {} }
      }
    } else if (bh && bh.point) { try { g.particles.spawn('crit', bh.point[0], bh.point[1], bh.point[2], 0, 0, 0, {}); } catch (e) {} }
    if (S.ammo <= 0) startReload(now);
    try { Sound.ev && Sound.ev('entity.arrow.shoot', p.pos, 1, 1); } catch (e) { try { Sound.click && Sound.click(); } catch (e2) {} }
  }
  function hurtSelf(n) {
    if (S.ended) return; S.hp -= n; S.lastHurt = performance.now();
    if (S.hp <= 0) { S.hp = 0; finish(false, S.online ? ('你被 ' + (S.peer || '对手') + ' 击倒了') : '你被土豆特工击倒了'); }
  }
  function killBot(bot) {
    if (!bot.alive) return; bot.alive = false; bot.diedAt = performance.now();
    if (bot.remote) return;
    S.kills++; feed('击杀 ' + bot.name + '  +1');
    if (S.kind === 'zone') S.zoneProg = Math.min(100, S.zoneProg + 6);
    if ((S.kind === 'duel') && S.cfg.target && S.kills >= S.cfg.target) { finish(true, '目标达成 · 淘汰 ' + S.cfg.target + ' 名敌人'); return; }
    if (S.kind === 'train') S.spawnSoon = 0;
  }
  let feedLines = [];
  function feed(txt) { feedLines.push({ t: performance.now(), s: txt }); if (feedLines.length > 5) feedLines.shift(); }
  function finish(win, reason) {
    if (S.ended || !S.active) return;
    S.ended = true; S.win = !!win; window.__tmcPotatoActive = false;
    if (S.ws && S.online) { try { S.ws.send(JSON.stringify({ t: 'leave' })); } catch (e) {} }
    if (hudEl) hudEl.style.display = 'none';
    showResult(win, reason);
    const body = { mode: S.mode, win: !!win, kills: S.kills, sec: Math.round(S.sec), online: !!S.online };
    pApi('/api/potato/result', body).then(function (r) {
      if (r && r.ok) {
        S.profile = r.profile;
        const rw = r.reward || { coins: 0, rp: 0 };
        const el = document.getElementById('pr-reward');
        if (el) el.textContent = '获得奖励：土豆币 +' + (rw.coins | 0) + (rw.rp ? (' · 段位分 ' + (rw.rp > 0 ? '+' : '') + rw.rp) : '');
      }
    }).catch(function () { const el = document.getElementById('pr-reward'); if (el) el.textContent = '（服务器奖励同步失败，稍后在战绩中查看）'; });
  }
  function showResult(win, reason) {
    ensureLobby();
    resEl.className = win ? 'win' : 'lose'; resEl.style.display = 'flex';
    const mm = Math.floor(S.sec / 60), ss = String(Math.floor(S.sec % 60)).padStart(2, '0');
    resEl.innerHTML = '<div class="rb"><h1>' + (win ? '胜利' : '失败') + '</h1><div class="rs">' + esc(reason || '') + ' · ' + esc(S.cfg ? S.cfg.name : '') + '</div>' +
      '<div class="rst"><div><small>击杀</small><b>' + S.kills + '</b></div><div><small>用时</small><b>' + mm + ':' + ss + '</b></div><div><small>模式</small><b>' + esc(S.cfg ? S.cfg.tag || '' : '') + '</b></div></div>' +
      '<div class="rw" id="pr-reward">正在向自建服务器结算奖励…</div>' +
      '<button class="again" data-act="again">再来一局</button><button data-act="lobby">返回大厅</button></div>';
  }
  function hideResult() { if (resEl) { resEl.style.display = 'none'; resEl.className = ''; } }
  function leaveMatch(toLobby) {
    S.active = false; S.ended = true; window.__tmcPotatoActive = false;
    if (S.online && S.ws) { try { S.ws.send(JSON.stringify({ t: 'leave' })); S.ws.close(); } catch (e) {} S.ws = null; }
    S.online = false; S.mid = ''; S.peer = '';
    const g = window.game;
    if (g) {
      try { g.entities = (g.entities || []).filter(function (e) { return !e.__potatoBot; }); } catch (e) {}
      try { if (g.player) { g.player.pos = [0.5, S.baseY + 1, 15.5]; g.player.vel = [0, 0, 0]; g.player.health = 20; } } catch (e) {}
    }
    S.bots = []; S.remoteBot = null; feedLines = [];
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    hideResult(); if (hudEl) hudEl.style.display = 'none';
    if (toLobby) openLobby(g);
  }

  // ---------------- HUD ----------------
  function createHud() {
    if (!hudEl) { hudEl = document.createElement('div'); hudEl.id = 'potato-hud'; document.body.appendChild(hudEl); }
    hudEl.style.display = 'block'; hudEl.style.setProperty('--skin', S.skin.color || '#FF8A2A');
    hudEl.innerHTML = '<div class="ph-dmg"></div><div class="ph-top"><b class="ph-mode"></b><span class="ph-timer">00:00</span></div>' +
      '<div class="ph-obj"><div class="ph-objt"></div><div class="bar"><i></i></div></div>' +
      '<div class="ph-left"><div class="ph-hp"><i></i></div><div class="ph-hpn">100 HP</div></div>' +
      '<div class="ph-cross"></div><div class="ph-hit"></div>' +
      '<div class="ph-right"><div class="ph-ammo"><span class="ph-am">30</span><span>/ ∞</span></div><div class="ph-gun">' + esc(S.skin.name || '原味土豆') + '<i></i></div></div>' +
      '<div class="ph-feed"></div><div class="ph-hint">左键射击（按住连发） · R 换弹 · M 返回大厅 · ESC 暂停</div>' +
      '<button class="ph-exit">退出对局</button>';
    hudEl.querySelector('.ph-exit').onclick = function (ev) { ev.stopPropagation(); leaveMatch(true); };
  }
  function updateHud() {
    if (!S.active || !hudEl) { if (hudEl) hudEl.style.display = 'none'; return; }
    const g = window.game; if (!g) return;
    const screenOpen = !!(g.ui && g.ui.screen); hudEl.classList.toggle('ph-dim', screenOpen);
    const now = performance.now();
    const hp = Math.max(0, Math.round(S.hp));
    hudEl.querySelector('.ph-hp i').style.width = hp + '%';
    hudEl.querySelector('.ph-hpn').textContent = hp + ' HP' + (hp < 35 ? ' · 危险！' : '');
    hudEl.querySelector('.ph-am').textContent = S.reloading ? '换弹…' : String(S.ammo);
    hudEl.querySelector('.ph-mode').textContent = S.cfg ? S.cfg.name : '土豆史诗';
    const remain = Math.max(0, Math.ceil((S.cfg ? S.cfg.time : 0) - S.sec));
    hudEl.querySelector('.ph-timer').textContent = String(Math.floor(remain / 60)).padStart(2, '0') + ':' + String(remain % 60).padStart(2, '0');
    const objT = hudEl.querySelector('.ph-objt'), bar = hudEl.querySelector('.ph-obj .bar'), barI = hudEl.querySelector('.ph-obj .bar i');
    let txt = '', bw = null, showBar = false;
    if (S.online) { txt = '真人 1V1 · ' + esc(S.peer || '对手') + ' · 敌方 HP ' + Math.max(0, Math.round(S.peerHp)) + ' · 击杀对手获胜'; }
    else if (S.kind === 'duel') { txt = '击杀 ' + S.kills + ' / ' + S.cfg.target + ' · 剩余时间 ' + remain + ' 秒'; bw = Math.min(100, S.kills / S.cfg.target * 100); showBar = true; }
    else if (S.kind === 'zone') { const d = Math.hypot(g.player.pos[0], g.player.pos[2]); txt = '热区占领 ' + Math.floor(S.zoneProg) + '%' + (d < 3.8 ? ' · 正在占领！' : ' · 进入中央发光圆环占领热区'); bw = S.zoneProg; showBar = true; }
    else if (S.kind === 'bomb') {
      if (S.bombPhase === 'plant') { const d = Math.hypot(g.player.pos[0], g.player.pos[2]); txt = '前往中央炸弹点安放炸弹 ' + Math.floor(S.plantProg * 100) + '%' + (d < 2.8 ? ' · 正在安装…' : ''); bw = S.plantProg * 100; showBar = true; }
      else { const br = Math.max(0, Math.ceil((S.bombAt - now) / 1000)); txt = '炸弹已安放！守住倒计时 ' + br + ' 秒'; bw = Math.max(0, (S.bombAt - now) / 25000 * 100); showBar = true; }
    } else if (S.kind === 'extract') {
      if (S.lootCount < 3) { txt = '搜刮物资箱 ' + S.lootCount + ' / 3 · 靠近发光的箱子自动搜刮'; bw = S.lootCount / 3 * 100; showBar = true; }
      else { txt = '三箱到手！前往出生点黄色信标撤离 ' + Math.floor(S.extractProg * 100) + '%'; bw = S.extractProg * 100; showBar = true; }
    } else if (S.kind === 'train') { txt = '训练评分：命中击杀 ' + S.kills + ' 个靶子'; }
    objT.textContent = txt; bar.style.display = showBar ? 'block' : 'none'; if (showBar && bw != null) barI.style.width = Math.max(0, Math.min(100, bw)) + '%';
    const hit = hudEl.querySelector('.ph-hit'); hit.style.opacity = S.hitT ? Math.max(0, 1 - (now - S.hitT) / 200) : 0;
    const dmg = hudEl.querySelector('.ph-dmg'); dmg.style.opacity = S.lastHurt ? Math.max(0, 1 - (now - S.lastHurt) / 500) * 0.8 : 0;
    const feeds = feedLines.filter(function (f) { return now - f.t < 4000; }).map(function (f) { return '<div>' + esc(f.s) + '</div>'; }).join('');
    hudEl.querySelector('.ph-feed').innerHTML = feeds;
  }

  // ---------------- Tick hooks ----------------
  function beforeTick(g) {
    if (!S.active) return;
    try { if (g.ui) { if (g.ui.chat && g.ui.chat.length) g.ui.chat.length = 0; if (g.ui.toasts && g.ui.toasts.length) g.ui.toasts.length = 0; } } catch (e) {}
    const now = performance.now();
    try {
      if (g.entities && now - S.lastClean > 1200) { S.lastClean = now; g.entities = g.entities.filter(function (e) { return e && e.__potatoBot && !e.dead; }); }
    } catch (e) {}
    try { if (g.ui && g.ui.screen && g.ui.screen.constructor.name === 'PauseScreen') { g.ui.close ? g.ui.close() : g.ui.open(null); } } catch (e) {}
    if (g.ui && g.ui.screen) return;
    if (S.ended) { if (g.mouseBtn) { g.mouseBtn[0] = false; g.mouseBtn[2] = false; } g.mouseClicked0 = false; return; }
    if (S.reloading && now >= S.reloadAt) { S.reloading = false; S.ammo = S.mag; }
    const want = (g.mouseBtn && g.mouseBtn[0]) || g.mouseClicked0;
    if (want && !S.reloading && now >= S.nextShot) {
      if (S.ammo <= 0) startReload(now); else shoot(g, now);
    }
    if (g.mouseBtn) { g.mouseBtn[0] = false; g.mouseBtn[2] = false; }
    g.mouseClicked0 = false; g.useClicked = false;
  }
  function afterTick(g) {
    if (!S.active || S.ended) return;
    const p = g.player; if (!p) return;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (S.lastTick || now)) / 1000)); S.lastTick = now;
    if (!(g.ui && g.ui.screen)) S.sec += dt;
    else return;
    if (S.hp < S.maxHp && now - S.lastHurt > 4500) S.hp = Math.min(S.maxHp, S.hp + dt * 4);
    // dead / health check bots
    for (const b of S.bots) {
      if (!b.alive) continue;
      if (b.remote) continue;
      const e = b.e;
      if (!e || e.dead || e.health <= 0 || e.deathTime > 0) { killBot(b); continue; }
      if (b.frozen) { try { e.pos[0] = b.home[0]; e.pos[1] = b.home[1]; e.pos[2] = b.home[2]; e.vel = [0, 0, 0]; e.yaw = Math.PI; } catch (err) {} continue; }
    }
    if (!S.online && !S.ended) {
      const cfg = S.cfg, alive = S.bots.filter(function (b) { return b.alive && !b.remote && !b.frozen; }).length;
      const need = cfg.kind === 'train' ? 3 : (cfg.concurrency || 1);
      const activeNow = S.bots.filter(function (b) { return b.alive && !b.remote; }).length;
      if (activeNow < need && now >= (S.nextSpawn || 0)) {
        if (cfg.kind === 'train') {
          for (let i = 0; i < 3; i++) spawnNextBot(g);
          S.nextSpawn = now + 100;
        } else { spawnNextBot(g); S.nextSpawn = now + 850; }
      }
      // bot damage
      let close = 0;
      for (const b of S.bots) {
        if (!b.alive || b.remote || b.frozen || !b.e) continue;
        const e = b.e, d = Math.hypot(e.pos[0] - p.pos[0], e.pos[1] - p.pos[1], e.pos[2] - p.pos[2]);
        if (d < 1.9) close++;
        else if (d < 17 && now - b.shotAt > 1900) { b.shotAt = now; if (Math.random() < 0.38) { hurtSelf(4); if (S.ended) return; } }
      }
      if (close > 0) { hurtSelf(Math.min(close, 2) * dt * 18); if (S.ended) return; }
    }
    if (S.online) {
      if (S.remoteBot && S.remoteBot.e) { const e = S.remoteBot.e; try { e.tick && (e.tick = function () { this.dead = false; this.deathTime = 0; }); } catch (err) {} }
      if (now - (S.nextNet || 0) > 90) {
        S.nextNet = now;
        sendWs({ t: 'st', x: Math.round(p.pos[0] * 100) / 100, y: Math.round(p.pos[1] * 100) / 100, z: Math.round(p.pos[2] * 100) / 100, yaw: Math.round(p.yaw * 1000) / 1000, pitch: Math.round(p.pitch * 1000) / 1000, hp: Math.max(0, Math.round(S.hp)) });
      }
    } else {
      // objectives
      if (S.kind === 'zone') {
        const d = Math.hypot(p.pos[0], p.pos[2]);
        if (d < 3.8) S.zoneProg += dt * 8.5;
        if (S.zoneProg >= 100) { finish(true, '成功占领热区'); return; }
      } else if (S.kind === 'bomb') {
        if (S.bombPhase === 'plant') {
          const d = Math.hypot(p.pos[0], p.pos[2]);
          if (d < 2.8) S.plantProg = Math.min(1, S.plantProg + dt / 2.2); else S.plantProg = Math.max(0, S.plantProg - dt * 0.4);
          if (S.plantProg >= 1) {
            S.bombPhase = 'bomb'; S.bombAt = now + 25000; feed('炸弹已安放！守住 25 秒');
            try { g.world.setBlock(0, S.baseY - 1, 0, blockId('gold_block', 41), 0, 0); } catch (e) {}
          }
        } else if (now >= S.bombAt) { finish(true, '炸弹引爆 · 爆破成功'); return; }
      } else if (S.kind === 'extract') {
        for (let i = 0; i < S.loots.length; i++) {
          if (S.looted[i]) continue;
          const c = S.loots[i], d = Math.hypot(p.pos[0] - c[0], p.pos[2] - c[1]);
          if (d < 2.0) {
            S.lootProg[i] = (S.lootProg[i] || 0) + dt / 0.8;
            if (S.lootProg[i] >= 1) {
              S.looted[i] = true; S.lootCount++; feed('搜刮到物资 ' + S.lootCount + ' / 3');
              try { g.world.setBlock(c[0], S.baseY, c[1], 0, 0, 0); g.world.setBlock(c[0], S.baseY + 1, c[1], 0, 0, 0); } catch (e) {}
            }
          }
        }
        if (S.lootCount >= 3) {
          const d = Math.hypot(p.pos[0], p.pos[2] - 17);
          if (d < 2.6) S.extractProg = Math.min(1, S.extractProg + dt / 2.0); else S.extractProg = Math.max(0, S.extractProg - dt * 0.3);
          if (S.extractProg >= 1) { finish(true, '成功撤离 · 物资带出'); return; }
        }
      }
    }
    if (S.sec >= (S.cfg ? S.cfg.time : 180)) {
      if (S.kind === 'train') finish(true, '训练完成 · 打靶 ' + S.kills + ' 个');
      else if (S.online) finish(S.hp >= S.peerHp, S.hp >= S.peerHp ? '时间到 · 血量占优获胜' : '时间到 · 血量落后');
      else finish(false, '时间到');
    }
  }
  try {
    const oldTick = Game.prototype.tick;
    if (oldTick && !oldTick.__potatoNative) {
      Game.prototype.tick = function () {
        if (S.active) {
          try { beforeTick(this); } catch (e) {}
          const r = oldTick.apply(this, arguments);
          try { afterTick(this); } catch (e) {}
          return r;
        }
        return oldTick.apply(this, arguments);
      };
      Game.prototype.tick.__potatoNative = true;
    }
  } catch (e) {}
  window.addEventListener('keydown', function (ev) {
    if (!S.active) return;
    if (ev.code === 'KeyM') { try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {} leaveMatch(true); }
    else if (ev.code === 'KeyR' && !S.ended && !(window.game.ui && window.game.ui.screen)) { try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {} startReload(performance.now()); }
  }, true);

  // 覆盖旧的 iframe 入口：标题界面「土豆史诗」按钮打开原生大厅
  window.__tmcOpenPotatoNative = openLobby;
  window.__tmcOpenPotato = openLobby;
  function hookNativeTitle() {
    if (typeof TitleScreen === 'undefined' || !TitleScreen.prototype || !TitleScreen.prototype.layout) { setTimeout(hookNativeTitle, 300); return; }
    if (TitleScreen.prototype.layout.__tmcPotatoNative) return;
    TitleScreen.prototype.layout.__tmcPotatoNative = true;
    const old = TitleScreen.prototype.layout;
    TitleScreen.prototype.layout = function () {
      const r = old.apply(this, arguments), g = this.game, self = this;
      const patch = function () {
        try {
          const btn = ((self.widgets) || []).find(function (w) { return String(typeof w.label === 'function' ? w.label() : w.label).includes('土豆史诗'); });
          if (btn) { btn.label = '🥔 土豆史诗'; btn.tip = ['原生对局：排位/匹配对枪、2V2、团竞、热区、爆破、搜打撤、枪皮']; btn.onClick = function () { g.ui.hideInput(); openLobby(g, self); }; }
        } catch (e) {}
      };
      patch(); setTimeout(patch, 0);
      return r;
    };
  }
  hookNativeTitle();
  setTimeout(function () { try { if (window.game && window.game.state === 'title' && window.game.ui.screen instanceof TitleScreen) window.game.ui.screen.layout(); } catch (e) {} }, 1200);
})();
