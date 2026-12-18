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
    // 持续补齐：Account.load 之后、以及任何一次刷新都会重新落一次
    setInterval(ensureLocal, 1000);

    // 服务器没答上来时不要弹“登录失效”，安静失败即可
    try {
      var rawApi = A.api && A.api.bind(A);
      if (rawApi) {
        A.api = function (path, body) {
          return rawApi(path, body).catch(function (e) {
            if (String(path).indexOf('/api/account') === 0 || path === '/api/gate') return {};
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

  window.__catUnlockReady = true;
})();
