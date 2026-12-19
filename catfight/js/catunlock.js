/* ============================================================================
 * 猫猫激战 · 本地自带版：解除原版遗留的限制
 *   1. 不再要求 B站 身份确认（联机 / 搜打撤 前的确认弹窗全部跳过）
 *   2. 不再要求 关注 / 三连 / 视频 解锁披风、皮肤、宠物（全部直接可用）
 *   3. 队伍 / 自定义房间人数上限放宽
 *   4. 每日领取、试用等前台计数上限不再拦人
 * 说明：账号、猫票、签到流水等仍然存服务器；这里只是把客户端门槛放开。
 * ========================================================================== */
(function () {
  'use strict';
  if (window.__catUnlocked) return;
  window.__catUnlocked = true;

  function uid() {
    var k = 'cat:uid', v = null;
    try { v = localStorage.getItem(k); } catch (e) {}
    if (!v) { v = 'cat' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem(k, v); } catch (e) {} }
    return v;
  }

  /* ---------- 1. Toy 适配层：不依赖 B站 也当作在 Toy 里 ---------- */
  try {
    if (typeof Toy !== 'undefined' && Toy) {
      Toy.inToy = function () { return Promise.resolve(true); };
      Toy.ready = function () { return Promise.resolve(true); };
      Toy.following = function () { return Promise.resolve(true); };
      Toy.triple = function () { return Promise.resolve({ all: true, parts: {} }); };
      Toy.profile = function () { return Promise.resolve({ toyOpenId: 'local_' + uid(), nickname: '玩家', avatar: '' }); };
      Toy.vibrate = Toy.vibrate || function () {};
    }
  } catch (e) {}

  /* ---------- 2. 账号门槛：身份 / 关注 / 三连 / 视频 全部放行 ---------- */
  var A = (typeof Account !== 'undefined') ? Account : null;
  var catPreferredName = '', catPreferredId = '';
  if (A) {
    var OPEN = { follow: false, triple: false, videos: [], aiVideos: [], jump: {}, requireAccount: false };
    A.gate = OPEN;
    A.loadGate = function () { return Promise.resolve(OPEN); };
    A.tripleOk = function () { return true; };
    A.has = function () { return true; };
    A.allUnlocked = function () { return true; };
    A.bvCheck = function () { return Promise.resolve('ok'); };
    A.bvOnce = function () { return Promise.resolve('ok'); };
    A.bvAuto = function () { return Promise.resolve('ok'); };
    A.checkUnlocks = function () {
      try {
        if (this.data) { this.data.unlocks = { follow: true, triple: true }; this.data.super = 1; this.data.bv = 1; this.save && this.save(); }
        this.unlocks = { follow: true, triple: true };
      } catch (e) {}
      return Promise.resolve({ inToy: true, follow: true, triple: true, all: true });
    };
    try {
      if (A.data) { A.data.unlocks = { follow: true, triple: true }; A.data.super = 1; A.data.bv = 1; }
    } catch (e) {}


    /* ---------- 2.5 与 TinyMC 账号互通：复用 TinyMC 离线账号的名字、装扮、已拥有装饰 ---------- */
    try {
      var tm = null;
      try { tm = JSON.parse(localStorage.getItem('mcjs-offline-account') || 'null'); } catch (e) {}
      if (tm && tm.name) {
        var lastKey = 'mcjs-account';
        var rawAcc = null;
        try { rawAcc = JSON.parse(localStorage.getItem(lastKey) || 'null'); } catch (e) {}
        var tokName = String(tm.tokenName || tm.name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'Player';
        var wantTok = 'off:' + tokName;
        catPreferredName = String(tm.name || '').slice(0, 16);
        catPreferredId = tokName;
        if (!rawAcc || rawAcc.token !== wantTok || !rawAcc.account || rawAcc.account.name !== tm.name) {
          var prev = (rawAcc && rawAcc.account) || {};
          var sk = Object.assign({}, prev.skin || {}, tm.skin || {});
          rawAcc = {
            token: wantTok,
            offline: false,
            bili: rawAcc && rawAcc.bili,
            account: Object.assign({}, prev, {
              id: tokName, name: tm.name, super: 1, bv: 1,
              unlocks: { follow: true, triple: true },
              owned: Array.isArray(tm.owned) ? tm.owned.slice() : (prev.owned || []),
              skin: sk
            })
          };
          localStorage.setItem(lastKey, JSON.stringify(rawAcc));
        }
        if (rawAcc && rawAcc.token && rawAcc.account) {
          A.token = rawAcc.token; A.data = rawAcc.account; A.offline = false;
          A.data.super = 1; A.data.bv = 1; A.data.unlocks = { follow: true, triple: true };
          A.save && A.save();
        }
      }
    } catch (e) {}
    // 没登录也给一个本地身份，别让“未登录”挡住界面（Account.load 之后会重置，所以反复补齐）
    var ensureLocal = function () {
      try {
        if (!A.loggedIn) {
          A.token = 'local-' + uid();
          A.data = A.data || {};
          A.data.name = A.data.name || ('玩家' + uid().slice(-4));
          A.data.super = 1; A.data.bv = 1;
          A.data.unlocks = { follow: true, triple: true };
          A.data.local = 1; A.data.created = A.data.created || Date.now();
          A.offline = false;
          A.save && A.save();
        } else if (A.data) {
          A.data.super = 1; A.data.bv = 1;
          if (!A.data.unlocks) A.data.unlocks = { follow: true, triple: true };
          if (!A.data.name) A.data.name = '玩家' + uid().slice(-4);   // 签到回包会整体替换 data，补回名字
        }
      } catch (e) {}
    };
    ensureLocal();
    try {
      var rawLoad = A.load && A.load.bind(A);
      if (rawLoad) { A.load = function () { var r = rawLoad(); ensureLocal(); return r; }; }
    } catch (e) {}
    // 上游 /api/account/me 等回包可能只带回 tokenName；TinyMC 的显示名优先
    try {
      var rawTook = A.took && A.took.bind(A);
      if (rawTook) {
        A.took = function (t) {
          var r = rawTook(t);
          try {
            if (catPreferredName && A.data && A.data.name !== catPreferredName) {
              A.data.name = catPreferredName;
              if (catPreferredId) A.data.id = catPreferredId;
              try { localStorage.setItem('mcjs-account', JSON.stringify({ token: A.token, account: A.data, offline: A.offline, bili: A.bili })); } catch (e) {}
            }
          } catch (e) {}
          return r;
        };
      }
    } catch (e) {}
    // 持续补齐：Account.load 之后、以及任何一次刷新都会重新落一次
    setInterval(ensureLocal, 1000);

    // 服务器没答上来时不要弹“登录失效”，安静失败即可；上游接口 401 也不能把 TinyMC 带来的账号清掉
    try {
      var rawApi = A.api && A.api.bind(A);
      if (rawApi) {
        A.api = function (path, body) {
          var preTok = A.token, preData = A.data, preBili = A.bili, preOff = A.offline;
          return rawApi(path, body).then(function (res) {
            try {
              var ps = String(path || '');
              if (res && res.view && (ps === '/api/potato/me' || ps === '/api/potato/ev')) {
                var loc = null;
                try { loc = JSON.parse(localStorage.getItem('potato_skins_v1') || 'null'); } catch (e) {}
                if (loc && typeof loc === 'object') {
                  ['own', 'kown'].forEach(function (k) {
                    if (Array.isArray(loc[k]) && loc[k].length) res.view[k] = Array.from(new Set([].concat(res.view[k] || [], loc[k])));
                  });
                  ['kp', 'lv', 'eq'].forEach(function (k) {
                    if (!loc[k] || typeof loc[k] !== 'object') return;
                    res.view[k] = res.view[k] && typeof res.view[k] === 'object' ? res.view[k] : {};
                    for (var q in loc[k]) if (!Object.prototype.hasOwnProperty.call(res.view[k], q)) res.view[k][q] = loc[k][q];
                  });
                }
              }
            } catch (e) {}
            return res;
          }).catch(function (e) {
            try {
              if (preTok && !A.token) {
                A.token = preTok; A.data = preData; A.bili = preBili; A.offline = preOff;
                try { localStorage.setItem('mcjs-account', JSON.stringify({ token: A.token, account: A.data, offline: A.offline, bili: A.bili })); } catch (_) {}
                try { if (A.save) A.save(); } catch (_) {}
              }
            } catch (_) {}
            var ps = String(path || '');
            if (ps.indexOf('/api/account') === 0 || ps === '/api/gate' || ps.indexOf('/api/potato/') === 0) return {};
            throw e;
          });
        };
      }
    } catch (e) {}
  }

  /* ---------- 3. 队伍 / 房间人数上限 ---------- */
  try {
    if (typeof window.Ml === 'function') window.Ml = function (t) { return (t && t.cap) || 24; };
  } catch (e) {}

  /* ---------- 4. 签到 / 领取 / 试用的前台计数上限 ---------- */
  try {
    var C = window.Checkin || (typeof Checkin !== 'undefined' ? Checkin : null);
    if (C) {
      if (C.limit !== undefined) C.limit = 999;
      if (C.max !== undefined) C.max = 999;
      if (typeof C.canSign === 'function') C.canSign = function () { return true; };
    }
  } catch (e) {}


  /* ---------- 5. 藏掉还残留的“关注 + 三连 · 免费领全套”推广位 ---------- */
  try {
    var st = document.createElement('style');
    st.id = 'cat-unlock-css';
    st.textContent = '#lobby .lb-mg{display:none!important}#lobby .lb-mg[hidden]{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}


  /* ---------- 5.5 搜打撤离线开局支持：自建服务器没接搜打撤同步服务时，不让「没连上服务器」拦住单人局 ---------- */
  function catPmOffline() {
    try {
      if (self.XZ && !window.__catPmPatched) {
        window.__catPmOrigPmOn = self.XZ.pmOn;
        self.XZ.pmOn = function () { return false; };
        window.__catPmPatched = true;
      }
    } catch (e) {}
  }
  function catPmRestore() {
    try {
      if (window.__catPmPatched && self.XZ) {
        self.XZ.pmOn = window.__catPmOrigPmOn;
        window.__catPmPatched = false;
      }
    } catch (e) {}
  }
  try {
    document.addEventListener('click', function (ev) {
      try {
        var tg = ev.target && ev.target.closest ? ev.target.closest('.xzp [data-a="start"]') : null;
        if (!tg || window.__catPmPatched) return;
        if (typeof self.XZ === 'undefined' || !self.XZ) return;
        catPmOffline();
        var iv = setInterval(function () {
          try {
            if (typeof game !== 'undefined' && game && game.state === 'play') {
              clearInterval(iv);
              setTimeout(catPmRestore, 1200);
            } else if (!document.querySelector('.xzp') && !document.querySelector('#xze-tut')) {
              clearInterval(iv);
              catPmRestore();
            }
          } catch (e) {}
        }, 700);
        setTimeout(function () {
          try {
            clearInterval(iv);
            if (window.__catPmPatched && !(typeof game !== 'undefined' && game && game.state === 'play')) catPmRestore();
          } catch (e) {}
        }, 45000);
      } catch (e) {}
    }, true);
  } catch (e) {}

  /* ---------- 6. TinyMC 内置大厅自动进入指定玩法并直接开局（?auto=ranked|casual|friends|extract|train|tdm|hotzone|bomb） ---------- */
  try {
    var auto = null;
    try { auto = new URLSearchParams(location.search).get('auto'); } catch (e) {}
    if (auto) {
      /* 预写引导完成标记：TinyMC 内嵌打开时不再被首次欢迎/用户协议/设备引导挡住 */
      try {
        var stKey = 'potato-settings';
        var st = {};
        try { st = JSON.parse(localStorage.getItem(stKey) || '{}') || {}; } catch (e0) {}
        if (!st.onboarded) st.onboarded = true;
        st.legalV = Math.max(999, +st.legalV || 0);
        if (!st.potBench) st.potBench = true;
        if (!st.potDevice) st.potDevice = 'pc';
        if (st.touch === undefined) st.touch = false;
        localStorage.setItem(stKey, JSON.stringify(st));
      } catch (e1) {}

      var map = { ranked: 'rank', casual: 'casual', friends: 'friends', squad: 'squad', extract: 'extract', train: 'train', v5: 'v5', tdm: 'v5', hotzone: 'v5', bomb: 'v5' };
      var target = map[auto] || auto;
      var stage = 'lobby';
      var lastAct = 0, cardAt = 0, goAt = 0, extAt = 0, playAt = 0;
      var autoTimer = null;
      function nowMs() { return (self.performance && performance.now) ? performance.now() : Date.now(); }
      function isVis(el) {
        if (!el || el.disabled) return false;
        try {
          var cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
          var r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        } catch (e) { return false; }
      }
      function findVis(sel, re) {
        var list;
        try { list = document.querySelectorAll(sel); } catch (e) { return null; }
        for (var i = 0; i < list.length; i++) {
          var el = list[i];
          if (!isVis(el)) continue;
          if (re && !re.test(el.innerText || el.textContent || '')) continue;
          return el;
        }
        return null;
      }
      function fire(el) { try { el.click(); } catch (e) {} }
      function finishAuto() {
        if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
        try { window.__catAutoEntered = auto; } catch (e) {}
        if (auto === 'extract') setTimeout(catPmRestore, 1500);
      }
      var autoStart = nowMs();
      autoTimer = setInterval(function () {
        if (nowMs() - autoStart > 90000) { finishAuto(); return; }
        if (typeof game === 'undefined' || !game || !game.ui) return;
        /* iframe 内自动开局没有可信用户手势，指针锁定可能失败；不要因此弹出暂停菜单挡住对局 */
        try { game.noLockPause = true; } catch (eNL) {}
        if (game.state === 'play') {
          if (!playAt) playAt = nowMs();
          var pzResume = findVis('#lobby.pz [data-a="resume"]');
          if (pzResume) {
            if (nowMs() - lastAct > 500) { lastAct = nowMs(); fire(pzResume); }
            return;
          }
          if (nowMs() - playAt > 4000) finishAuto();
          return;
        }
        if (game.state !== 'title') return;
        var scr = '';
        try { scr = (game.ui.screen && game.ui.screen.constructor && game.ui.screen.constructor.name) || ''; } catch (e) {}
        try { window.__catAutoStage = stage; window.__catAutoScr = scr; } catch (e) {}

        /* 1) 跳过首次欢迎 / 用户协议 / 设备引导，直接回大厅 */
        if (scr === 'PotatoWelcome' || findVis('.wl-go')) {
          try {
            if (game.settings) {
              game.settings.legalV = (typeof LEGAL !== 'undefined' && LEGAL && LEGAL.v) ? Math.max(999, LEGAL.v) : 999;
              game.settings.onboarded = true;
              game.settings.potBench = true;
              if (!game.settings.potDevice) game.settings.potDevice = 'pc';
              game.saveSettings && game.saveSettings();
            }
            if (scr === 'PotatoWelcome') game.ui.close();
          } catch (e2) {}
          lastAct = nowMs();
          return;
        }

        /* 2) 大厅：点 Hub 对应的玩法卡片 */
        if (stage === 'lobby') {
          if (findVis('.sp-ov .sp-c') || findVis('.rk-ppc') || findVis('.xzp [data-a="start"]')) return;
          var t = nowMs();
          if (t - lastAct < 500) return;
          var lb = findVis('#lobby [data-a="' + target + '"]');
          if (!lb) return;
          lastAct = t; fire(lb);
          if (target === 'rank' || target === 'casual') stage = 'rank-screen';
          else if (target === 'friends' || target === 'squad') { finishAuto(); return; }
          else if (target === 'extract') stage = 'extract-screen';
          else if (target === 'train') stage = 'train-pick';
          else if (target === 'v5') stage = 'v5-pick';
          return;
        }

        /* 3) 排位 / 匹配：等模式页出现，点「开始匹配」直接进对局 */
        if (stage === 'rank-screen') {
          var rg = findVis('.rk-go');
          if (rg) {
            if (nowMs() - goAt > 1200) { goAt = nowMs(); lastAct = nowMs(); fire(rg); stage = 'starting'; }
          } else if (scr === 'LobbyScreen' && nowMs() - lastAct > 2500) {
            stage = 'lobby'; lastAct = 0;
          }
          return;
        }

        /* 4) 训练：点「靶场训练」卡片直接进靶场对局 */
        if (stage === 'train-pick') {
          var tc = findVis('.sp-ov .sp-c', /靶场训练/);
          if (tc) {
            if (nowMs() - cardAt > 1500) { cardAt = nowMs(); lastAct = nowMs(); fire(tc); stage = 'starting'; }
          } else if (nowMs() - lastAct > 2500) {
            var tb = findVis('#lobby [data-a="train"]');
            if (tb && nowMs() - lastAct > 2500) { lastAct = nowMs(); fire(tb); }
          }
          return;
        }

        /* 5) 5V5 合集：点团队竞技 / 热区争夺 / 爆破卡片，再点弹窗里的「开始」 */
        if (stage === 'v5-pick') {
          var vrx = ({ tdm: /团竞|团队/, hotzone: /热区/, bomb: /爆破/ })[auto] || /团竞|团队/;
          var vc = findVis('.sp-ov .sp-c', vrx);
          if (findVis('.rk-ppc')) { stage = 'v5-modal'; return; }
          if (vc) {
            if (nowMs() - cardAt > 2000) { cardAt = nowMs(); lastAct = nowMs(); fire(vc); stage = 'v5-modal-wait'; }
          } else if (nowMs() - lastAct > 2500) {
            var vb = findVis('#lobby [data-a="v5"]');
            if (vb) { lastAct = nowMs(); fire(vb); }
          }
          return;
        }
        if (stage === 'v5-modal-wait') {
          if (findVis('.rk-ppc')) { stage = 'v5-modal'; return; }
          if (auto === 'bomb' && (scr === 'PotatoBombLobby' || (findVis('.rk-go') && findVis('[data-vs="ai"]')))) { stage = 'bomb-lobby'; lastAct = 0; goAt = 0; return; }
          if (nowMs() - cardAt > 2200) {
            if (findVis('.sp-ov .sp-c')) { stage = 'v5-pick'; }
            else { stage = 'lobby'; lastAct = 0; }
          }
          return;
        }
        if (stage === 'bomb-lobby') {
          if (scr === 'LobbyScreen') { stage = 'lobby'; lastAct = 0; return; }
          var aiBtn = document.querySelector('[data-vs="ai"]');
          if (aiBtn && isVis(aiBtn) && !/(^|\s)on(\s|$)/.test(String(aiBtn.className || ''))) {
            if (nowMs() - lastAct > 450) { lastAct = nowMs(); fire(aiBtn); }
            return;
          }
          var bombGo = findVis('.rk-go');
          if (bombGo && nowMs() - goAt > 650) { goAt = nowMs(); lastAct = nowMs(); fire(bombGo); stage = 'starting'; }
          return;
        }
        if (stage === 'v5-modal') {
          var vg = findVis('.rk-ppc [data-a="tmgo"]') || findVis('.rk-ppc button', /^开始/);
          if (vg) {
            if (nowMs() - goAt > 1500) { goAt = nowMs(); lastAct = nowMs(); fire(vg); stage = 'starting'; }
          } else if (nowMs() - lastAct > 2000) { stage = 'lobby'; lastAct = 0; }
          return;
        }

        /* 6) 搜打撤：点「开始安心摸金」；首次弹出教学弹窗则点「明白了，出发」，再点一次开始 */
        if (stage === 'extract-screen') {
          if (findVis('#xze-tut [data-a="ok"]')) { stage = 'extract-tut'; return; }
          if (auto === 'extract') catPmOffline();
          var exb = findVis('.xzp [data-a="start"]');
          if (exb && nowMs() - extAt > 1200) {
            extAt = nowMs(); lastAct = nowMs(); fire(exb); stage = 'extract-tut';
          }
          return;
        }
        if (stage === 'extract-tut') {
          var exok = findVis('#xze-tut [data-a="ok"]');
          if (exok) {
            if (nowMs() - extAt > 450) { extAt = nowMs(); lastAct = nowMs(); fire(exok); stage = 'extract-retry'; }
          } else if (nowMs() - extAt > 1000) { stage = 'extract-retry'; }
          return;
        }
        if (stage === 'extract-retry') {
          if (findVis('#xze-tut [data-a="ok"]')) { stage = 'extract-tut'; return; }
          var exb2 = findVis('.xzp [data-a="start"]');
          if (exb2 && nowMs() - extAt > 1400) {
            extAt = nowMs(); lastAct = nowMs(); fire(exb2); stage = 'starting';
          } else if (!exb2 && nowMs() - extAt > 3500) {
            if (!findVis('.xzp')) { /* 已经进入加载/对局 */ } else { stage = 'extract-screen'; }
          }
          return;
        }

        /* 7) 已点击开始：等待进入对局；若长时间仍停在原界面则重试一次 */
        if (stage === 'starting') {
          if (scr === 'PotatoBombLobby' && findVis('.rk-go') && nowMs() - goAt > 3500) { stage = 'bomb-lobby'; return; }
          if (scr === 'PotatoRanked' && findVis('.rk-go') && nowMs() - goAt > 8000) { stage = 'rank-screen'; return; }
          if (findVis('.rk-ppc') && nowMs() - goAt > 4500) { stage = 'v5-modal'; return; }
          if (findVis('.sp-ov .sp-c') && nowMs() - lastAct > 3500) { stage = target === 'v5' ? 'v5-pick' : 'train-pick'; return; }
          if (findVis('#xze-tut [data-a="ok"]')) { stage = 'extract-tut'; return; }
          if (findVis('.xzp [data-a="start"]') && nowMs() - extAt > 5000) { stage = 'extract-screen'; return; }
          return;
        }
      }, 220);
    }
  } catch (e) {}

  /* ---------- 7. 与 TinyMC 跨域账号互通（postMessage：进游戏带入装扮，换装后实时回传） ---------- */
  try {
    var postAccount = function () {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'cf-account', account: {
            token: (A && A.token) || '',
            name: (A && A.data && A.data.name) || '',
            skin: (A && A.data && A.data.skin) || {},
            owned: (A && A.data && A.data.owned) || [],
            super: 1
          } }, '*');
        }
      } catch (e) {}
    };
    var _rawSave = A && A.save && A.save.bind(A);
    window.__catUpdateNameEverywhere = function (nm) {
      nm = String(nm || '').slice(0, 16);
      if (!nm) return;
      try {
        var g = (typeof game !== 'undefined') ? game : null;
        if (g) {
          g.playerName = nm;
          if (g.player) { try { g.player.name = nm; } catch (e) {} }
          if (g.settings) { try { g.settings.netName = nm; } catch (e) {} }
          if (g.ui && g.ui.screen && typeof g.ui.screen.refresh === 'function') { try { g.ui.screen.refresh(); } catch (e) {} }
        }
      } catch (e) {}
      try {
        var els = document.querySelectorAll('#lobby .lb-name, .lb-name');
        for (var i = 0; i < els.length; i++) if (els[i].textContent !== nm) els[i].textContent = nm;
      } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('cat-account-name', { detail: { name: nm } })); } catch (e) {}
    };
    if (A && _rawSave) {
      A.save = function () { var r = _rawSave(); try { postAccount(); } catch (e) {} return r; };
    }
    window.addEventListener('message', function (ev) {
      var d = ev && ev.data;
      if (!d || typeof d !== 'object' || !A) return;
      if (d.type === 'cf-sync-account' && d.account) {
        var acc = d.account;
        try {
          var nm = String(acc.name || (A.data && A.data.name) || '玩家').slice(0, 16);
          var tk = String(acc.token || ('off:' + nm.replace(/[^A-Za-z0-9_]/g, '')));
          A.token = tk; A.offline = false;
          A.data = A.data || {};
          A.data.name = nm; A.data.super = 1; A.data.bv = 1;
          var idn = tk.indexOf('off:') === 0 ? tk.slice(4) : (A.data.id || '');
          catPreferredName = nm; catPreferredId = idn;
          if (idn) A.data.id = idn;
          try { delete A.data.local; } catch (e) {}
          A.data.unlocks = { follow: true, triple: true };
          if (acc.skin && typeof acc.skin === 'object') A.data.skin = Object.assign({}, A.data.skin || {}, acc.skin);
          if (Array.isArray(acc.owned)) A.data.owned = acc.owned.slice();
          try { localStorage.setItem('mcjs-account', JSON.stringify({ token: A.token, offline: false, account: A.data })); } catch (e) {}
          A.appliedFor = '';
          try { if (A.applySettings) A.applySettings(); } catch (e) {}
          try { if (self.XZE && self.XZE.Profile) self.XZE.Profile.v = null; } catch (e) {}
          try { if (window.__catUpdateNameEverywhere) window.__catUpdateNameEverywhere(nm); } catch (e) {}
          if (_rawSave) _rawSave(); else if (A.save) A.save();
          postAccount();
          try { A.api('/api/account/update', { name: nm, id: idn, super: 1 }).catch(function () {}); } catch (e) {}
        } catch (e) {}
      } else if (d.type === 'cf-request-account') {
        postAccount();
      }
    });
    setTimeout(postAccount, 800);
    setTimeout(postAccount, 2500);
  } catch (e) {}


  /* ---------- 8. 猫猫激战玩家所有数据上云（账号/猫猫币/段位/皮肤/装扮/设置/搜打撤仓库与配装等） ---------- */
  try {
    var catSyncBase = function () {
      try { return (typeof RoomService !== 'undefined' && RoomService.base) ? String(RoomService.base() || '').replace(/\/+$/, '') : ''; } catch (e) { return ''; }
    };
    var catSyncTok = function () { return (A && A.token) ? String(A.token) : ''; };
    var catApplying = false, catPulled = '', catPushT = 0, catLastSnap = '', catPullingTok = '';
    var catPendingSettings = null, catSettingsTimer = null;
    function catFlushSettings() {
      if (!catPendingSettings) return;
      var g = (typeof game !== 'undefined') ? game : null;
      if (!g || !g.settings) {
        if (!catSettingsTimer) catSettingsTimer = setInterval(function () { try { catFlushSettings(); } catch (e) {} }, 250);
        return;
      }
      try {
        for (var k in catPendingSettings) if (Object.prototype.hasOwnProperty.call(catPendingSettings, k) && k !== 'potT' && k !== 'touchMig') g.settings[k] = catPendingSettings[k];
        if (g.applySettings) { try { g.applySettings(); } catch (e) {} }
        if (g.saveSettings) g.saveSettings();
        try {
          var raw = JSON.parse(localStorage.getItem('potato-settings') || '{}') || {};
          for (var k2 in catPendingSettings) if (Object.prototype.hasOwnProperty.call(catPendingSettings, k2) && k2 !== 'potT' && k2 !== 'touchMig') raw[k2] = catPendingSettings[k2];
          localStorage.setItem('potato-settings', JSON.stringify(raw));
        } catch (e) {}
      } catch (e) {}
      catPendingSettings = null;
      if (catSettingsTimer) { clearInterval(catSettingsTimer); catSettingsTimer = null; }
    }
    var catSkipExact = { 'mcjs-crumbs': 1, 'mcjs-tid': 1, 'mcjs-db': 1, 'mcjs-nav': 1, 'mcjs-news': 1, 'mcjs-news-auto': 1, 'mcjs-news-seen': 1, 'mcjs-live': 1, 'mcjs-announce': 1, 'mcjs-checkin': 1, 'mcjs-room-key': 1, 'mcjs-inst:/catfight/index.html': 1, 'mcjs-offline-account': 1, 'mcjs-account': 1, 'toymock': 1, 'toymock-cloud': 1, 'potato:switched': 1, 'potato:bvLater': 1, 'mcjs-jing-hi': 1 };
    var catSkipPrefix = ['mcjs-scene-', 'mcjs-skin-', 'mcjs:w:', 'xze:live:', 'potato:room', 'xze-opt', 'mcjs-nav', 'mcjs-inst:'];
    function catSkipKey(k) {
      if (!k || catSkipExact[k]) return true;
      for (var i = 0; i < catSkipPrefix.length; i++) if (k.indexOf(catSkipPrefix[i]) === 0) return true;
      return false;
    }
    function catSnapshot() {
      var kv = {}, total = 0;
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (catSkipKey(k)) continue;
          var v = localStorage.getItem(k);
          if (v == null) continue;
          if (v.length > 300000) continue;
          if (total + v.length > 900000) continue;
          kv[k] = v; total += v.length;
        }
      } catch (e) {}
      var acc = null;
      try { acc = A && A.data ? JSON.parse(JSON.stringify(A.data)) : null; } catch (e) { acc = A && A.data ? Object.assign({}, A.data) : null; }
      return { account: acc, kv: kv, at: Date.now() };
    }
    function catApplyRemote(doc) {
      var c = doc && doc.data && doc.data.cat;
      if (!c) return false;
      catApplying = true;
      try {
        if (c.kv && typeof c.kv === 'object') {
          for (var k in c.kv) {
            if (!Object.prototype.hasOwnProperty.call(c.kv, k)) continue;
            if (catSkipKey(k)) continue;
            try { localStorage.setItem(k, String(c.kv[k])); } catch (e) {}
          }
        }
        if (c.account && A) {
          var local = A.data || {};
          var remote = c.account;
          var merged = Object.assign({}, local, remote);
          merged.name = local.name || remote.name || merged.name;
          merged.tokenName = local.tokenName || merged.tokenName;
          merged.super = 1; merged.bv = 1;
          merged.unlocks = Object.assign({ follow: true, triple: true }, remote.unlocks || {}, local.unlocks || {});
          merged.skin = Object.assign({}, local.skin || {}, remote.skin || {});
          merged.settings = Object.assign({}, local.settings || {}, remote.settings || {});
          if (Array.isArray(remote.owned) || Array.isArray(local.owned)) {
            var seen = {}, own = [];
            (Array.isArray(local.owned) ? local.owned : []).concat(Array.isArray(remote.owned) ? remote.owned : []).forEach(function (x) { if (typeof x === 'string' && !seen[x]) { seen[x] = 1; own.push(x); } });
            merged.owned = own;
          }
          A.data = merged;
          try { localStorage.setItem('mcjs-account', JSON.stringify({ token: A.token, offline: false, account: A.data, bili: A.bili })); } catch (e) {}
          A.appliedFor = '';
          try { if (A.applySettings) A.applySettings(); } catch (e) {}
          try { if (typeof game !== 'undefined' && game && game.player) game.player.name = A.data.name || game.player.name; } catch (e) {}
          try { if (window.__catUpdateNameEverywhere) window.__catUpdateNameEverywhere(A.data.name); } catch (e) {}
        }
        try { if (self.XZE && self.XZE.Profile) self.XZE.Profile.v = null; } catch (e) {}
        try {
          if (c.kv && c.kv['potato-settings']) {
            var ps = JSON.parse(c.kv['potato-settings']);
            if (ps && typeof ps === 'object') { catPendingSettings = ps; catFlushSettings(); }
          }
        } catch (e) {}
        if (A && A.save) A.save();
      } finally { catApplying = false; }
      return true;
    }
    function catPull(tok) {
      var base = catSyncBase();
      if (!base || !tok) return Promise.resolve(null);
      return fetch(base + '/api/player/state?t=' + encodeURIComponent(tok), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) { return j && j.ok ? j : null; })
        .catch(function () { return null; });
    }
    function catPush(force) {
      var base = catSyncBase(), tok = catSyncTok();
      if (!base || !tok || catApplying) return;
      if (catPullingTok && catPullingTok === tok) return;
      var snap = catSnapshot();
      var key = JSON.stringify(snap);
      if (!force && key === catLastSnap) return;
      catLastSnap = key;
      var payload = JSON.stringify({ _t: tok, patch: { cat: snap } });
      try {
        fetch(base + '/api/player/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: payload.length < 60000 }).then(function (r) { return r.text(); }).catch(function () {});
      } catch (e) {}
    }
    function catSyncNow(delay) {
      if (catApplying) return;
      clearTimeout(catPushT);
      catPushT = setTimeout(function () {
        var tok = catSyncTok();
        if (!tok || !catSyncBase()) return;
        if (tok !== catPulled) {
          var seq = tok;
          catPulled = seq;
          catPullingTok = seq;
          catPull(seq).then(function (doc) {
            if (catPullingTok === seq) catPullingTok = '';
            if (seq !== catSyncTok()) return;
            if (doc && doc.data && doc.data.cat) {
              catApplyRemote(doc);
              catLastSnap = '';
              setTimeout(function () { catPush(); }, 500);
            } else {
              catPush(true);
            }
          });
        } else {
          catPush();
        }
      }, delay == null ? 500 : delay);
    }
    var catBaseSave = (A && A.save) ? A.save.bind(A) : null;
    if (A && catBaseSave) {
      A.save = function () {
        var r = catBaseSave.apply(A, arguments);
        if (!catApplying) { try { catSyncNow(600); } catch (e) {} }
        return r;
      };
    }
    window.addEventListener('message', function (ev) {
      var d = ev && ev.data;
      if (d && d.type === 'cf-sync-account') setTimeout(function () { catSyncNow(50); }, 160);
    });
    window.__catPlayerSync = { pull: function () { return catPull(catSyncTok()); }, push: function () { catPush(true); }, snapshot: catSnapshot, token: catSyncTok, pulled: function () { return catPulled; } };
    setTimeout(function () { try { catPulled = ''; catSyncNow(100); } catch (e) {} }, 300);
    setInterval(function () { try { var tok = catSyncTok(); if (tok && tok === catPulled && !catApplying) catPush(); } catch (e) {} }, 3000);
    window.addEventListener('pagehide', function () {
      try {
        var base = catSyncBase(), tok = catSyncTok();
        if (!catApplying && base && tok && navigator.sendBeacon) {
          var payload = JSON.stringify({ _t: tok, patch: { cat: catSnapshot() } });
          navigator.sendBeacon(base + '/api/player/state', new Blob([payload], { type: 'application/json' }));
        }
      } catch (e) {}
    });
  } catch (e) {}

  /* ---------- 9. ?winter=1：直接打开原版「霜华圣诞签到」界面 ---------- */
  try {
    if (/[?&]winter=1(?:&|$)/.test(location.search)) {
      var winterTries = 0;
      var winterTimer = setInterval(function () {
        try {
          winterTries++;
          if (typeof game !== 'undefined' && game && game.state === 'title' && typeof PotatoFrostSign !== 'undefined' && typeof LobbyScreen !== 'undefined' && self.XZ && XZ.skins) {
            clearInterval(winterTimer);
            try { if (XZ.skins && XZ.skins.load) XZ.skins.load(); } catch (e) {}
            setTimeout(function () {
              try {
                if (game.ui && game.ui.screen instanceof PotatoFrostSign) return;
                game.ui.open(new PotatoFrostSign(game, new LobbyScreen(game)));
              } catch (e) {}
            }, 800);
          }
          if (winterTries > 150) clearInterval(winterTimer);
        } catch (e) {}
      }, 400);
    }
  } catch (e) {}

  window.__catUnlockReady = true;
})();
