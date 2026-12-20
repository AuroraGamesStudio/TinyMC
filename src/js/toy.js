'use strict';

// ---------------------------------------------------------------------------
// The Toy SDK (Bilibili Toy pages): the game runs in an iframe of www.bilibilitoy.com inside bilibili.com/toy/<slug>/,
// and asks the host page for the user's profile, whether they follow the UP, their 三连 on the bound video, content
// checks, sharing, the container mode (landscape / immersive) and the page-close event. The host's protocol (read
// from toy-host.js, see game/TOY_SDK.md): {ns:'toy-sdk-rpc', type:'ready'} -> 'hello'; {type:'request', id, payload:
// {kind, ...}} -> {type:'response', id, payload:{ok, data} | {ok:false, error, errorType, code}}; events
// {type:'event', payload:{event:'containerChange' | 'pageClose', state}}.
// Outside Toy (plain browser, localhost) every call fails with type 'unsupported'. ?toymock=1 (or localStorage
// 'toymock') pretends to be inside Toy with a small panel to switch login / follow / 三连 / environment, for testing
// (localhost and Toy preview pages only).
//
// Two hosts are spoken to. The original one: the game's iframe of www.bilibilitoy.com inside bilibili.com/toy/<slug>/,
// with the message protocol above. And the official one: the Bilibili Toy JS SDK (s1.hdslb.com/.../toy-sdk.js, loaded
// by index.html in <head>, window.toy) - B站 App and web both - which is what runs now; its answers are turned into
// the shapes this file already reads (rpcOf / sdkOf), so every caller stays as it was.
// ---------------------------------------------------------------------------
class ToyError extends Error {
  constructor(type, message, code) {
    super(message || type);
    this.type = type;
    this.code = code;
  }
}
const Toy = (() => {
  const NS = 'toy-sdk-rpc';
  // the UP (Toy author), and the video whose 三连 counts - kept here in the game, not in the room service's gate config
  // (the video: the room service's now - /api/gate, Account.loadGate - the user, 11-13: the update's new video for every
  // 三连 and the old ones dropped, changed there without a new version of the game; none here)
  // (the UP is 猫猫虫出动喵, 2026-11-28: her B站 space - the profile page, the follow gate's 关注 button and the
  // share cards all go here; the old number was another account's)
  const AUTHOR_MID = 3461582916946644;
  // 三连用的视频：只认这一个（用户给的本人的 BV 号）——所有入口（账号页、鲸鲸、模组页）都从这里取，
  // 不读服务端的 gate 配置，避免出现"打开的不是这条视频"
  const THE_VIDEO = 'BV1wtU7zZEGF';
  const VIDEOS = [THE_VIDEO];
  let inIframe = false;
  try {
    inIframe = window.parent && window.parent !== window;
  } catch (e) {
    inIframe = true;
  }
  let nextId = 1,
    hello = null,
    meta = null;
  const wait = new Map(),
    listeners = {
      containerChange: [],
      pageClose: [],
      chargeUnlock: [],
      playerChange: []
    };
  const last = {}; // the raw answers, for the diagnostics screen

  // ---- mock (testing outside Toy) ----
  let mock = null;
  const newMockId = () => 'mock-' + Math.random().toString(36).slice(2, 12);
  // only on this machine: the published page never pretends. A Toy preview page may test the social gates, but only
  // when it is asked to with ?toymock=1 - a stale localStorage flag must not put the mock panel / demo ranks on it.
  const previewPage = location.pathname.includes('/toy/preview/');
  const mockQuery = new URLSearchParams(location.search).get('toymock');
  const mockable = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || (previewPage && mockQuery !== null);
  try {
    if (!mockable) {
      if (localStorage.getItem('toymock') !== null) localStorage.removeItem('toymock');
      throw 0;
    }
    if (mockQuery !== null) localStorage.setItem('toymock', mockQuery === '0' ? '' : localStorage.getItem('toymock') || '{}');
    const s = localStorage.getItem('toymock');
    if (s) mock = Object.assign({
      env: 'app',
      login: true,
      follow: false,
      triple: false,
      deny: false,
      charge: false,
      nickname: '测试玩家'
    }, JSON.parse(s));
    // (each browser is its own Bilibili user: one shared id would make every tester the same account, unlocks and all)
    if (mock && (!mock.openId || mock.openId === 'mock-open-id-0001')) {
      mock.openId = newMockId();
      localStorage.setItem('toymock', JSON.stringify(mock));
    }
    // the switch ?toymock=1 starts the panel as last, for local testing only: not logged in, not following, no 三连
    // (the real flow, so the gates can be walked through; tick the boxes in the panel to skip them)
    if (s === '{}') {
      try {
        localStorage.setItem('toymock', JSON.stringify(mock));
      } catch (e) {}
    }
  } catch (e) {
    mock = null;
  }
  const saveMock = () => {
    try {
      localStorage.setItem('toymock', JSON.stringify(mock));
    } catch (e) {}
  };
  function onMessage(e) {
    const d = e.data;
    if (!d || typeof d !== 'object' || d.ns !== NS || e.source !== window.parent) return;
    if (d.type === 'hello') {
      meta = d.meta || {};
      if (hello) hello.res(true);
      return;
    }
    if (d.type === 'response') {
      const w = wait.get(d.id);
      if (!w) return;
      wait.delete(d.id);
      clearTimeout(w.t);
      const p = d.payload || {};
      if (p.ok) w.res(p.data);else w.rej(new ToyError(p.errorType || 'unknown', p.error, p.code));
      return;
    }
    if (d.type === 'event' && d.payload) for (const f of listeners[d.payload.event] || []) {
      try {
        f(d.payload.state);
      } catch (err) {
        console.warn('toy event', err);
      }
    }
  }
  if (inIframe && !mock) window.addEventListener('message', onMessage);

  // in Toy? (the host answers the hello within a second or two; a plain page never does)
  function ready() {
    if (mock) return Promise.resolve(mock.env !== 'none');
    // (the official SDK, in the app and on the web: it is there as soon as it is loaded - index.html's <head>, before
    // this file, so normally at once; a moment is given for a page that loads it late)
    if (sdkReady()) {
      armSdkEvents();
      return Promise.resolve(true);
    }
    if (!inIframe) return Promise.resolve(false);
    if (!hello) {
      let res;
      const p = new Promise(r => {
        res = r;
      });
      hello = {
        p,
        res
      };
      const send = () => {
        try {
          window.parent.postMessage({
            ns: NS,
            type: 'ready'
          }, '*');
        } catch (e) {}
      };
      send();
      setTimeout(send, 500);
      setTimeout(send, 1500);
      setTimeout(() => res(false), 4000);
    }
    return hello.p;
  }
  async function call(kind, payload = {}, timeout = 15000) {
    if (mock) return mockCall(kind, payload);
    if (sdkReady()) armSdkEvents();
    // (the official SDK's answer through the SDK alone: when it is there and doesn't answer, the message protocol is
    // tried once afterwards, as a last resort; outside a Toy its own error - not_logged_in / unsupported - is the
    // answer itself, and comes back at once)
    // the official SDK's answer first; where it has no such call (undefined), or doesn't answer (the SDK is on the page
    // but this page isn't inside it), the host's protocol as before
    if (sdkReady() && !sdkBroken) {
      let ask;
      try {
        ask = sdkCall(kind, payload);
      } catch (e) {
        ask = Promise.reject(toToyError(e));
      }
      if (ask !== undefined) {
        asked[kind] = 'sdk';
        try {
          return sdkAnswer(kind, payload, await Promise.race([Promise.resolve(ask), new Promise((_, rej) => setTimeout(() => rej(new ToyError('timeout', 'SDK 没有回应')), timeout))]));
        } catch (e) {
          const err = toToyError(e);
          // (a call the SDK doesn't know: nothing it can do, the host's protocol - the page's own - may know it)
          if (err && err.type !== 'unsupported') {
            // timeout: the SDK was loaded but nothing answers - no Toy behind it; the caller reads the error, and the
            // next call goes to the host's protocol straight away instead of waiting for it again
            if (err.type === 'timeout') {
              // 排行榜 / 分数接口超时不能把整个 SDK 永久判死：否则第一次打开排行榜超时后，
              // 后面 submitScore 也会直接跳过 SDK，榜单永远没有新成绩，看起来就像"根本没请求"。
              if (kind !== 'rankList' && kind !== 'myRank' && kind !== 'submitScore' && kind !== 'llmChat') sdkBroken = true;
              asked[kind] = 'timeout';
            }
            throw err;
          }
          sdkFailed[kind] = true;
        }
      }
    }
    if (!(await ready())) throw new ToyError('unsupported', '不在 B站 Toy 页面里');
    asked[kind] = asked[kind] ? asked[kind] + '+host' : 'host';
    // (there is a page to ask: the message protocol, in a frame)
    if (!inIframe) throw new ToyError('unsupported', '不在 B站 Toy 页面里');
    return hostCall(kind, payload, timeout);
  }
  const jsb = (method, params) => call('jsb', {
    method,
    params: params || {}
  }).then(r => sdkJsb(r, params));

  // ---- the official Toy JS SDK (window.toy, toy-sdk.js loaded by index.html's <head>) ----
  // Nothing here is required: a page opened outside Bilibili has no window.toy, and every call falls back to the
  // message protocol (or to mock). An SDK that is there answers for App and web alike, so it is asked first.
  const sdk = () => {
    try {
      return window.toy && typeof window.toy.getUserProfile === 'function' ? window.toy : null;
    } catch (e) {
      return null;
    }
  };
  const sdkReady = () => !!sdk();
  // the SDK's errors {[ToySDK] message, type, code} and the host's {errorType, code} said as one
  function toToyError(e) {
    if (!e || e instanceof ToyError) return e;
    const type = e.type || (e.code === 307044 ? 'http_error' : e.code === -101 ? 'not_logged_in' : e.code && e.code < 0 ? 'http_error' : 'unknown');
    const te = new ToyError(type, String(e.message || e).replace(/^\[ToySDK\]\s*/, ''), e.code);
    if (e && e.llmCode) te.llmCode = e.llmCode;
    return te;
  }
  const asked = {}; // which way each kind was answered last, for the diagnostics screen
  const sdkFailed = {}; // kinds the SDK doesn't know: its failure came first, so the host's answer is what was read
  const SKIP_TYPES = {
    unsupported: 1,
    not_logged_in: 1,
    user_denied: 1
  }; // (an answer about the user, not a failure: the host would say the same, no need to ask it too)
  let sdkBroken = false; // the SDK is there but not answering at all: the host's protocol from then on

  function hostCall(kind, payload, timeout) {
    const id = 'g' + nextId++;
    return new Promise((res, rej) => {
      const t = setTimeout(() => {
        wait.delete(id);
        rej(new ToyError('timeout', '宿主没有回应'));
      }, timeout);
      wait.set(id, {
        res,
        rej,
        t
      });
      window.parent.postMessage({
        ns: NS,
        type: 'request',
        id,
        payload: {
          kind,
          ...payload
        }
      }, '*');
    });
  }
  // the BVs as the SDK wants them: {bvid} items, or aids
  const videoRefs = list => list.map(v => /^BV/i.test(String(v)) ? {
    bvid: String(v)
  } : {
    aid: Number(v)
  });
  function relationOf(r) {
    if (!r) return {
      status: 'ok'
    };
    if (typeof r.status === 'string' && r.status !== 'ok') return r; // unsupported / not_logged_in / ...
    if (r.data) return Object.assign({
      status: 'ok'
    }, r.data);
    return r;
  }
  function actionsOf(r, list) {
    if (!r) return {
      status: 'ok',
      items: []
    };
    if (typeof r.status === 'string' && r.status !== 'ok') return {
      status: r.status,
      items: []
    };
    let items = Array.isArray(r.items) ? r.items : r.data && Array.isArray(r.data.items) ? r.data.items : null;
    if (!items) return r;
    // (the SDK: liked / coinCount / favorited; a record that didn't come back keeps its place as "no")
    const byBv = {},
      byAid = {};
    items.forEach(it => {
      if (!it) return;
      const b = it.bvid || it.bv || (it.ref && it.ref.bvid),
        a = it.aid || it.avid;
      if (b) byBv[b] = it;
      if (a !== undefined) byAid[String(a)] = it;
    });
    return {
      status: 'ok',
      items: list.map((v, i) => {
        const st = /^BV/i.test(String(v)) ? byBv[v] : byAid[String(v)];
        const out = {
          status: st && st.status ? st.status : 'ok',
          like: !!(st && (st.liked || st.like)),
          coin: Number(st && (st.coinCount || st.coin)) || 0,
          favorite: !!(st && (st.favorited || st.favorite)),
          bvid: st && st.bvid || (/^BV/i.test(String(v)) ? v : items[i] && items[i].bvid) || ''
        };
        return out;
      })
    };
  }
  // the SDK's answer (or a thrown SDK error), said the way the host would have said it
  function sdkAnswer(kind, p, d) {
    asked[kind] = 'sdk';
    switch (kind) {
      case 'getUserProfile':
        if (!d) throw new ToyError('unknown', '没有返回资料');
        return {
          face: d.avatar || '',
          uname: d.nickname || '',
          toyOpenId: d.toyOpenId || ''
        };
      case 'authorRelation':
        return relationOf(d);
      case 'videoUserActions':
        return actionsOf(d, p.videos || p.aids || []);
      case 'inputSafety':
        if (!d) throw new ToyError('unknown', '没有返回检测结果');
        return {
          status: d.status,
          passed: d.status === 'ok' ? d.passed !== false : true
        };
      default:
        return d;
    }
  }
  // what a call asks of the SDK; undefined - the SDK has no such call, the host's protocol is used
  function sdkCall(kind, p) {
    const t = sdk();
    if (!t) return undefined;
    try {
      switch (kind) {
        case 'getUserProfile':
          return t.getUserProfile();
        case 'authorRelation':
          return t.getAuthorRelation();
        case 'videoUserActions':
          return t.getVideoUserActions(p.videos ? {
            videos: videoRefs(p.videos)
          } : {
            aids: (p.aids || []).map(Number).filter(n => n > 0)
          });
        case 'inputSafety':
          return t.checkInputSafety({
            text: String(p.text || ''),
            scene: /^[A-Za-z0-9_.:-]{1,64}$/.test(p.scene || '') ? p.scene : 'game'
          });
        case 'llmChat':
          if (typeof t.llmChat !== 'function') return undefined;
          return t.llmChat(p.req || p);
        case 'navigate':
          return t.navigate({
            type: p.req && p.req.type,
            id: String(p.req && p.req.id || '')
          });
        case 'share':
          return t.share({
            path: p.req && p.req.path || 'index.html'
          });
        case 'qrCode':
          return t.getQrCode({
            size: Math.max(80, Math.min(1024, Math.round(p.req && p.req.size || 320)))
          });
        case 'jsb':
          return sdkJs(p.method, p.params || {});
        case 'submitScore':
          return t.submitScore({ board: boardOf(p.board), score: Math.max(0, Math.floor(Number(p.score) || 0)) });
        case 'rankList':
          return t.getRankList({ board: boardOf(p.board), period: periodOf(p.period), limit: Math.max(1, Math.min(100, Number(p.limit) || 20)) });
        case 'myRank':
          return t.getMyRank({ board: boardOf(p.board), period: periodOf(p.period) });
        case 'clearScore':
          return t.clearScore(p.board ? { boards: [boardOf(p.board)] } : { boards: [1] });
        case 'sharePicture':
          return t.sharePicture(p.req || p);
        case 'authorVideoRange':
          return t.getAuthorVideoRange(p.req || p);
        case 'annualReport':
          return t.getAnnualReport({ edition: String(p.edition || new Date().getFullYear()) });
        case 'chargeUnlock':
          return t.getChargeUnlock({ minPrice: Math.max(100, Number(p && p.minPrice) || 1200) });
        case 'openChargePanel':
          return t.openChargePanel({ minPrice: Math.max(100, Number(p && p.minPrice) || 1200) });
        case 'playerState':
          return t.getPlayerState();
        case 'setPlayerState':
          return t.setPlayerState(p.req || p);
        default:
          return undefined;
      }
    } catch (e) {
      return Promise.reject(toToyError(e));
    }
  }
  function sdkJs(method, params) {
    const t = sdk();
    switch (method) {
      case 'toy.navigate':
        return t.navigate({
          type: params.type,
          id: String(params.id || '')
        });
      case 'toy.sharePicture':
        return t.sharePicture(params);
      case 'toy.saveImageToAlbum':
        return t.saveImageToAlbum(params);
      case 'toy.setContainerMode':
        return t.setContainerMode(params);
      case 'toy.getContainerState':
        return t.getContainerState();
      case 'toy.getAbilities':
        {
          // (the SDK has isSupport and no list: the ones the game uses, asked one by one)
          const names = ['getUserProfile', 'getAuthorRelation', 'getVideoUserActions', 'getAuthorVideoRange', 'getAnnualReport', 'navigate', 'share', 'getQrCode', 'sharePicture', 'saveImageToAlbum', 'setContainerMode', 'getContainerState', 'onContainerChange', 'onPageClose', 'onPlayerChange', 'getPlayerState', 'setPlayerState', 'checkInputSafety', 'llmChat', 'submitScore', 'getRankList', 'getMyRank', 'clearScore', 'getChargeUnlock', 'openChargePanel', 'onChargeUnlockChange'];
          return Promise.all(names.map(n => Promise.resolve().then(() => t.isSupport(n)).catch(() => false))).then(ok => ({
            abilities: names.filter((n, i) => ok[i])
          }));
        }
      case 'toy.closeBrowser':
        return t.closeBrowser();
      case 'toy.getChargeUnlock':
        return t.getChargeUnlock({ minPrice: Math.max(100, Number(params && params.minPrice) || 1200) });
      case 'toy.openChargePanel':
        return t.openChargePanel({ minPrice: Math.max(100, Number(params && params.minPrice) || 1200) });
      case 'toy.getPlayerState':
        return t.getPlayerState();
      case 'toy.setPlayerState':
        return t.setPlayerState(params);
      case 'toy.clearScore':
        return t.clearScore(params || {});
      case 'toy.reportAction':
        return Promise.resolve(null); // (the SDK has no such call)
      default:
        return undefined;
    }
  }
  // jsb's answer through the SDK, in the shape the callers read (getContainerState's changedFields, mock-like values)
  function sdkJsb(r, params) {
    if (r === undefined || r === null) return r;
    if (r && r.deviceType !== undefined && r.viewport && !r.changedFields) r.changedFields = [];
    return r;
  }
  // the container / page-close events: subscribed to the SDK once, handed to the listeners the game already keeps
  let sdkEvents = false;
  function armSdkEvents() {
    if (sdkEvents) return;
    const t = sdk();
    if (!t) return;
    sdkEvents = true;
    try {
      if (t.onContainerChange) t.onContainerChange(state => {
        for (const f of listeners.containerChange) try {
          f(state);
        } catch (e) {}
      });
    } catch (e) {}
    try {
      if (t.onPageClose) t.onPageClose(() => {
        for (const f of listeners.pageClose) try {
          f();
        } catch (e) {}
      });
    } catch (e) {}
    try {
      if (t.onChargeUnlockChange) t.onChargeUnlockChange(result => {
        for (const f of listeners.chargeUnlock) try { f(result); } catch (e) {}
      });
    } catch (e) {}
    try {
      if (t.onPlayerChange) t.onPlayerChange(state => {
        for (const f of listeners.playerChange) try { f(state); } catch (e) {}
      });
    } catch (e) {}
  }
  function boardOf(v) {
    const n = Number(v) || 1;
    return Math.max(1, Math.min(5, Math.round(n)));
  }
  function periodOf(v) {
    return /^(all|month|week|day)$/.test(String(v || '')) ? String(v) : 'all';
  }
  // 307044: the shared rate limit - wait and try again (doubling), a few times
  async function withBackoff(f) {
    let d = 1000;
    for (let i = 0;; i++) {
      try {
        return await f();
      } catch (e) {
        if (!(e && e.code === 307044) || i >= 3) throw e;
        await new Promise(r => setTimeout(r, d + Math.random() * 500));
        d *= 2;
      }
    }
  }

  // ---- reading the answers (the field names of relation / video actions aren't in the host code: several spellings) ----
  const yes = v => v === true || v === 1 || v === '1' || v === 'true' || typeof v === 'number' && v > 0;
  function pick(o, keys) {
    if (!o || typeof o !== 'object') return undefined;
    for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
    // (not "stat": a video's own totals - its like count is not this user's like)
    for (const k of ['data', 'relation', 'result', 'actions', 'action', 'user_action', 'userAction', 'status_info']) if (o[k] && typeof o[k] === 'object') {
      const v = pick(o[k], keys);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  function followingOf(d) {
    if (!d || d.status === 'unsupported') return null;
    const v = pick(d, ['following', 'is_following', 'isFollowing', 'followed', 'is_followed', 'is_follow', 'isFollow', 'follow', 'subscribed', 'attention']);
    if (v !== undefined) return yes(v) || v === 'following' || v === 'followed';
    const a = pick(d, ['attribute', 'relation_type', 'relationType']); // bilibili's relation codes: 2 following, 6 both
    if (a !== undefined) return a === 2 || a === 6 || a === '2' || a === '6';
    if (typeof d.status === 'string' && /^(following|followed|mutual)$/.test(d.status)) return true;
    if (typeof d.relation === 'string') return /follow|mutual/.test(d.relation);
    return false;
  }
  // BV -> av (Bilibili's published scheme: base 58 in a fixed alphabet, two pairs of places swapped, a xor mask)
  const BV_T = 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf';
  function bvToAv(bv) {
    try {
      const s = [...String(bv)];
      if (s.length !== 12) return null;
      [s[3], s[9]] = [s[9], s[3]];
      [s[4], s[7]] = [s[7], s[4]];
      let r = 0n;
      for (const c of s.slice(3)) {
        const i = BV_T.indexOf(c);
        if (i < 0) return null;
        r = r * 58n + BigInt(i);
      }
      return Number(r & 2251799813685247n ^ 23442827791579n);
    } catch (e) {
      return null;
    }
  }
  // av -> BV：与 bvToAv 互逆（58 进制解开，再按位交换回去），只有拿到的是纯数字 av 号时才用
  function avToBv(av) {
    try {
      let x = BigInt(av) ^ 23442827791579n;
      const d = [];
      for (let i = 0; i < 9; i++) {
        d.unshift(BV_T[Number(x % 58n)]);
        x /= 58n;
      }
      const s = ['B', 'V', '1'].concat(d);
      [s[3], s[9]] = [s[9], s[3]];
      [s[4], s[7]] = [s[7], s[4]];
      return s.join('');
    } catch (e) {
      return '';
    }
  }
  const LIKE = ['like', 'liked', 'is_like', 'isLike', 'is_liked', 'isLiked', 'has_like', 'hasLike', 'thumb_up', 'thumbUp'];
  // (Bilibili's answer, 2026-10-31: {liked, coinCount, favorited} - the coins this user put in)
  const COIN = ['coinCount', 'coin_count', 'coin', 'coined', 'coins', 'is_coin', 'isCoin', 'is_coined', 'isCoined', 'has_coin', 'hasCoin', 'coin_number', 'coinNumber', 'multiply'];
  const FAV = ['favorite', 'favorited', 'favourite', 'fav', 'favored', 'favoured', 'is_fav', 'isFav', 'is_favorite', 'isFavorite', 'has_fav', 'hasFav', 'collect', 'collected', 'is_collect'];
  // done or not: the known field names first, then any field whose name says it (a video's own totals - "stat" and
  // "*count*" - left out); a value that is an object is looked into (status / value / count / number / done)
  const yesVal = v => v && typeof v === 'object' ? ['status', 'value', 'count', 'number', 'num', 'done', 'state', 'is', 'has'].some(k => v[k] !== undefined && yes(v[k])) : yes(v);
  function yesOf(it, keys, re, depth = 0) {
    const v = pick(it, keys);
    if (v !== undefined && yesVal(v)) return true;
    if (!it || typeof it !== 'object' || depth > 2) return false;
    for (const [k, x] of Object.entries(it)) {
      if (/^(stat|stats)$/i.test(k) || /count|total/i.test(k)) continue;
      if (re.test(k) && yesVal(x)) return true;
      if (x && typeof x === 'object' && yesOf(x, keys, re, depth + 1)) return true;
    }
    return false;
  }
  // the per-video records in Bilibili's answer, whatever its shape: an array (at the top or a level or two down), an
  // object keyed by video (BV… / an av number)
  function itemsOf(d, depth = 0) {
    if (Array.isArray(d)) return d.filter(x => x && typeof x === 'object');
    if (!d || typeof d !== 'object' || depth > 2) return [];
    const ks = Object.keys(d);
    // (keyed by video: the key kept on each, as __k - which video it is)
    if (ks.length && ks.every(k => /^(BV\w+|\d+)$/i.test(k))) return ks.map(k => {
      const x = d[k];
      if (x && typeof x === 'object') x.__k = k;
      return x;
    }).filter(x => x && typeof x === 'object');
    for (const k of ['items', 'list', 'videos', 'data', 'result', 'actions']) if (d[k] && typeof d[k] === 'object') {
      const r = itemsOf(d[k], depth + 1);
      if (r.length) return r;
    }
    return [];
  }
  // which video a record is: its own BV / av field, the key it came under, else its place among the ones asked (order:
  // the BVs asked, in order; avOf: av number -> BV)
  function videoOf(it, i, order, avOf) {
    const b = pick(it, ['bvid', 'bv_id', 'bvId', 'bv']);
    if (b && /^BV/i.test(String(b))) return String(b);
    const k = it.__k,
      a = pick(it, ['aid', 'avid', 'av_id', 'avId', 'oid']);
    if (k && /^BV/i.test(k)) return k;
    if (k && avOf[k]) return avOf[k];
    if (a !== undefined && avOf[String(a)]) return avOf[String(a)];
    return order[i] || null;
  }
  // 三连 on ANY one of the videos (the user 11-14: a pool of videos, one is enough - all three on the same video, not a
  // like on one and a coin on another): { like, coin, fav } of the video nearest done (for 还差), all, video: the one
  // done (or the nearest), per: each video's
  function tripleOf(d, order = [], avOf = {}) {
    if (!d || d.status === 'unsupported') return null;
    let items = itemsOf(d);
    if (!items.length && (pick(d, LIKE) !== undefined || pick(d, COIN) !== undefined || pick(d, FAV) !== undefined)) items = [d]; // (one video, at the top)
    // (nothing readable is "don't know", not "none of the three": the page says so instead of "all done")
    if (!items.length) return null;
    const per = items.map((it, i) => {
      const r = {
        video: videoOf(it, i, order, avOf),
        like: yesOf(it, LIKE, /like|thumb/i),
        coin: yesOf(it, COIN, /coin|multiply/i),
        fav: yesOf(it, FAV, /fav|collect/i)
      };
      r.all = r.like && r.coin && r.fav;
      r.n = (r.like ? 1 : 0) + (r.coin ? 1 : 0) + (r.fav ? 1 : 0);
      return r;
    });
    const done = per.find(r => r.all),
      best = done || per.slice().sort((a, b) => b.n - a.n)[0];
    return {
      like: best.like,
      coin: best.coin,
      fav: best.fav,
      all: !!done,
      video: best.video,
      per
    };
  }
  const api = {
    ToyError,
    AUTHOR_MID,
    VIDEOS,
    VIDEO: THE_VIDEO,
    last,
    get mock() {
      return mock;
    },
    // the official SDK (toy-sdk.js): whether it is on the page, whether it answered at all, and how each call was answered
    get sdk() {
      return !!sdk();
    },
    get sdkBroken() {
      return sdkBroken;
    },
    // Toy SDK 的 llmChat 只在 B站 Toy 的 iframe 宿主里可用；独立网页（无宿主）直接走服务器兜底
    get llmReady() {
      try { return !!(mock || (inIframe && sdk() && typeof window.toy.llmChat === 'function')); } catch (e) { return false; }
    },
    // 按 Toy SDK 文档：调用前先 isSupport('llmChat')；旧环境 / 预览页返回 false，不去调用
    async llmSupported() {
      if (mock) return true;
      if (!inIframe) return false;
      const t = sdk();
      if (!t || typeof t.llmChat !== 'function') return false;
      if (typeof t.isSupport !== 'function') return true;
      try {
        return !!(await Promise.race([
          Promise.resolve(t.isSupport('llmChat')),
          new Promise(resolve => setTimeout(() => resolve(false), 4000))
        ]));
      } catch (e) { return false; }
    },
    // 每次排行榜 / 分数请求前重新给官方 SDK 一次机会（单次超时不再永久禁用 SDK）
    resetSdk(kind) {
      sdkBroken = false;
      if (kind) delete sdkFailed[kind];
      else for (const k of Object.keys(sdkFailed)) delete sdkFailed[k];
    },
    asked,
    // a phone's own browser, not the Bilibili app: the host page answers there, but asking it about the user (profile,
    // following, 三连) puts up its "open it in the Bilibili app" window - on every visit, as the unlocks are checked then
    phoneWeb: !mock && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !/BiliApp|BiliHarmony|bili-/i.test(navigator.userAgent),
    ready,
    async inToy() {
      return ready();
    },
    // {nickname, avatar, toyOpenId}
    async profile() {
      const norm = d => {
        const x = d && d.data && (d.data.uname || d.data.nickname || d.data.face || d.data.toyOpenId || d.data.toy_open_id) ? d.data : (d || {});
        return {
          nickname: x.uname || x.nickname || '',
          avatar: x.face || x.avatar || '',
          toyOpenId: x.toyOpenId || x.toy_open_id || ''
        };
      };
      if (mock) {
        const d = await call('getUserProfile', {}, 180000);
        last.profile = d;
        return norm(d);
      }
      // 官方 SDK 的 web 通道（toy-sdk.js）在父页返回 not_logged_in 等错误响应时不一定能回调到 Promise，
      // 直接走宿主协议（toy-host.js 会弹授权框 / 返回资料 / 返回明确错误），并带超时
      if (inIframe) {
        if (!meta) {
          try { window.parent.postMessage({ ns: NS, type: 'ready' }, '*'); } catch (e) {}
          await new Promise(r => setTimeout(r, 1200));
        }
        if (meta) {
          const d = await hostCall('getUserProfile', {}, 180000);
          last.profile = d;
          return norm(d);
        }
        throw new ToyError('unsupported', '没有收到 B站 Toy 宿主回应，请重开页面或在 B站 Toy 页面里授权');
      }
      const d = await call('getUserProfile', {}, 180000);
      last.profile = d;
      return norm(d);
    },
    // true / false, or null where it can't be known (an external mobile browser)
    async following() {
      const d = await withBackoff(() => call('authorRelation'));
      last.relation = d;
      return followingOf(d);
    },
    // {like, coin, fav, all, video, per} - all: 三连 on any one of the videos; null where it can't be known
    async triple(videos) {
      if (!videos || !videos.length) return null;
      const bv = videos.filter(v => /^BV/i.test(v)),
        av = videos.filter(v => /^\d+$/.test(String(v))).map(Number).concat(bv.map(bvToAv).filter(Boolean));
      const avOf = {};
      for (const b of bv) {
        const n = bvToAv(b);
        if (n) avOf[String(n)] = b;
      }
      // (the host's call answered -400 to {videos: [BV…]} on 2026-10-31: the av numbers next, then the app's own call;
      // the first answer that can be read is used, and which way it came goes to the statistics)
      const tries = [];
      if (bv.length) tries.push(['bv', () => call('videoUserActions', {
        videos: bv
      })]);
      if (av.length) tries.push(['av', () => call('videoUserActions', {
        aids: av
      })]);
      if (bv.length) tries.push(['app-bv', () => jsb('toy.getVideoUserActions', {
        videos: bv
      })]);
      if (av.length) tries.push(['app-av', () => jsb('toy.getVideoUserActions', {
        aids: av
      })]);
      let err = null;
      for (const [how, f] of tries) {
        try {
          let d = await withBackoff(f);
          if (d && d.code === 0 && d.data) d = d.data; // (the app's own call: the HTTP answer as it came)
          last.videoActions = d;
          last.videoActionsHow = how;
          const t = tripleOf(d, bv, avOf);
          if (t !== null) {
            // (read, but not all three: what Bilibili answered goes along, to see its field names)
            let raw = '';
            if (!t.all) {
              try {
                raw = JSON.stringify(d).slice(0, 600);
              } catch (e) {}
            }
            if (typeof Telemetry !== 'undefined' && Telemetry.event) {
              Telemetry.event('triple_ok', {
                how,
                all: t.all,
                raw
              });
              if (!t.all && Telemetry.flush) Telemetry.flush(false);
            }
            return t;
          }
        } catch (e) {
          err = err || e;
          last.videoActionsErrs = (last.videoActionsErrs || []).concat([`${how}: ${e.code || ''} ${e.message}`]).slice(-8);
        }
      }
      if (err) throw err;
      return null;
    },
    // the platform's content check: {passed, status}; outside Toy (or when its check is unavailable) passed is true
    async checkText(text, scene) {
      try {
        const d = await call('inputSafety', {
          text: String(text).slice(0, 500),
          scene
        });
        return {
          passed: d.status === 'unavailable' ? true : !!d.passed,
          status: d.status
        };
      } catch (e) {
        return {
          passed: true,
          status: 'unavailable'
        };
      }
    },
    // ---- B站 Toy SDK 内置 AI（llmChat）：在 B站 Toy 页面里由平台提供，走 B站 登录授权，不需要单独密钥 ----
    async llmChat(params) {
      const src = params || {};
      const req = { messages: Array.isArray(src.messages) ? src.messages : [] };
      if (src.maxTokens !== undefined) req.maxTokens = Math.max(1, Math.min(2048, Math.floor(Number(src.maxTokens) || 260)));
      if (src.temperature !== undefined) req.temperature = Math.max(0, Math.min(2, Number(src.temperature)));
      if (!mock) {
        if (!inIframe || !sdk()) throw new ToyError('unsupported', '当前环境暂不支持 AI 对话');
        const t = sdk();
        if (typeof t.isSupport === 'function') {
          let ok = false;
          try { ok = !!(await t.isSupport('llmChat')); } catch (e) {}
          if (!ok) throw new ToyError('unsupported', '当前环境暂不支持 AI 对话');
        }
      }
      const d = await call('llmChat', { req }, 45000);
      last.llm = d;
      return {
        content: typeof d === 'string' ? d : (d && typeof d.content === 'string' ? d.content : ''),
        finishReason: d && d.finishReason || 'stop',
        usage: d && d.usage || {}
      };
    },
    // ---- B站 Toy 排行榜（2026-12 SDK：submitScore / getRankList / getMyRank / clearScore） ----
    // board 1–5，score 是绝对整数（平台只保留历史最高）；period 为 all / month / week / day。
    async submitScore(board, score) {
      const n = Math.max(0, Math.floor(Number(score) || 0));
      api.resetSdk('submitScore');
      const d = await call('submitScore', { board: boardOf(board), score: n }, 12000);
      last.score = d;
      return d;
    },
    async rankList(board, period, limit) {
      api.resetSdk('rankList');
      const d = await call('rankList', { board: boardOf(board), period: periodOf(period), limit: limit || 20 }, 12000);
      last.rankList = d;
      let list = Array.isArray(d) ? d : (d && (d.list || d.items || d.ranks || d.data)) || [];
      if (!Array.isArray(list)) list = [];
      return list.map((x, i) => ({
        rank: Number(x.rank != null ? x.rank : i + 1) || i + 1,
        score: Number(x.score) || 0,
        nickname: x.nickname || x.name || '匿名玩家',
        avatar: x.avatar || x.face || ''
      }));
    },
    async myRank(board, period) {
      api.resetSdk('myRank');
      const d = await call('myRank', { board: boardOf(board), period: periodOf(period) }, 10000);
      last.myRank = d;
      const o = d && d.data ? d.data : d || {};
      return { ranked: !!o.ranked, rank: Number(o.rank) || 0, score: Number(o.score) || 0 };
    },
    async clearScore(board) {
      return call('clearScore', { board: boardOf(board) });
    },
    // ---- 分享图片本身：成绩海报、结算图（share 只分享链接，图片只是卡片配图） ----
    async sharePicture(params) {
      const req = params || {};
      const d = await call('sharePicture', { req });
      last.sharePicture = d;
      return d;
    },
    // ---- 包月充电解锁（12 元档；6 元档平台不支持内容权益） ----
    async chargeUnlock(opts) {
      try {
        const d = await call('chargeUnlock', { minPrice: Math.max(100, Number(opts && opts.minPrice) || 1200) });
        last.charge = d;
        const ok = d && (d.status === 'ok' || d.status === undefined) && d.data ? d.data : d;
        return { unlocked: !!(ok && ok.unlocked), status: (d && d.status) || (ok && ok.status) || 'ok', raw: d };
      } catch (e) {
        return { unlocked: false, status: (e && e.type) || 'unavailable', error: e };
      }
    },
    // SDK 原名 getChargeUnlock；游戏里统一用 chargeUnlock，这里保留别名兼容两套调用
    async getChargeUnlock(opts) { return this.chargeUnlock(opts); },
    async openChargePanel(opts) {
      return call('openChargePanel', { minPrice: Math.max(100, Number(opts && opts.minPrice) || 1200) });
    },
    async onChargeUnlockChange(f) {
      if (typeof f !== 'function') return () => {};
      listeners.chargeUnlock.push(f);
      try { if (sdkReady()) armSdkEvents(); } catch (e) {}
      return () => {
        const i = listeners.chargeUnlock.indexOf(f);
        if (i >= 0) listeners.chargeUnlock.splice(i, 1);
      };
    },
    // ---- B站播放器状态：只在 App 内可用，用来在视频暂停时暂停游戏 / 同步静音 ----
    async playerState() {
      try { return await call('playerState', {}); } catch (e) { return null; }
    },
    async setPlayerState(req) {
      return call('setPlayerState', { req: req || {} });
    },
    async onPlayerChange(f) {
      if (typeof f !== 'function') return () => {};
      listeners.playerChange.push(f);
      try { if (sdkReady()) armSdkEvents(); } catch (e) {}
      return () => {
        const i = listeners.playerChange.indexOf(f);
        if (i >= 0) listeners.playerChange.splice(i, 1);
      };
    },
    // ---- 作者视频时间段 / 年度报告（新 SDK 能力，游戏里做「作者最新视频」「年度回忆」用） ----
    async authorVideoRange(start, end) {
      const req = {};
      if (start) req.start = Math.floor(start);
      if (end) req.end = Math.floor(end);
      return call('authorVideoRange', { req });
    },
    async annualReport(edition) {
      return call('annualReport', { edition: String(edition || new Date().getFullYear()) });
    },
    navigate(type, id) {
      return call('navigate', {
        req: {
          type,
          id: String(id)
        }
      });
    },
    // inside the Bilibili app its own pages (bilibili://video/<av>, bilibili://space/<mid>) - the host's navigate opens
    // the web page in a separate window there; if the page isn't left within a moment (the app didn't take it), the
    // web page after all
    async openNative(url, type, id) {
      // (the game page may not come back: one in five iPhone pages and one in thirteen Android ones that went to the
      // video's page today were opened afresh after - killed behind it, or a second page from the video's game entry,
      // telemetry 11-07. The world saved first, and a mark that the next page checks the unlocks at once, aloud:
      // account.js. Back on this page the mark goes - the screen here checks)
      try {
        localStorage.setItem('mcjs-nav', JSON.stringify({
          t: Date.now(),
          type
        }));
      } catch (e) {}
      if (!this._navBack) {
        this._navBack = true;
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) setTimeout(() => {
            try {
              localStorage.removeItem('mcjs-nav');
            } catch (e) {}
          }, 1500);
        });
      }
      try {
        const g = typeof game !== 'undefined' ? game : null;
        if (g && g.state === 'play' && !g.net && g.saveWorld) await Promise.race([g.saveWorld(true), new Promise(r => setTimeout(r, 2000))]);
      } catch (e) {}
      if (typeof Crumbs !== 'undefined') Crumbs.mark('nav:' + type);
      if (/BiliApp|BiliHarmony/i.test(navigator.userAgent)) {
        // (the app's navigate, each form given a moment to take the page away - hidden, or the window losing focus):
        // first the official SDK's (toy-sdk.js 3.3: a number for the type - video 1, space 2 - and extra; the id a BV
        // number or a mid. Our string type and the bilibili:// address were not taken: the app opened the web page in a
        // browser window instead, players 11-06, TOY_SDK.md), then those two as before
        const NAV = {
          video: 1,
          space: 2,
          search: 3,
          opus: 4,
          tribee: 5,
          toy: 6
        };
        const left = () => new Promise(res => {
          if (document.hidden) return res(true);
          let done = false;
          const end = v => {
            if (done) return;
            done = true;
            document.removeEventListener('visibilitychange', vis);
            window.removeEventListener('blur', end1);
            res(v);
          };
          const vis = () => {
              if (document.hidden) end(true);
            },
            end1 = () => end(true);
          document.addEventListener('visibilitychange', vis);
          window.addEventListener('blur', end1);
          setTimeout(() => end(document.hidden), 1500);
        });
        const forms = [{
          type: NAV[type],
          id: String(id),
          extra: {}
        }, {
          type,
          id: String(id)
        }, {
          url
        }].filter(p => p.type !== undefined || p.url);
        for (const p of forms) {
          try {
            await jsb('toy.navigate', p);
            if (await left()) {
              if (typeof Telemetry !== 'undefined' && Telemetry.event) Telemetry.event('nav_native', {
                form: p.url ? 'url' : typeof p.type === 'number' ? 'sdk' : 'type'
              });
              return;
            }
          } catch (e) {}
        }
        if (typeof Telemetry !== 'undefined' && Telemetry.event) {
          Telemetry.event('nav_web', {
            type
          });
          if (Telemetry.flush) Telemetry.flush(false);
        }
      }
      return this.navigate(type, id);
    },
    // 打开视频页：B站 App 内用 Toy SDK 的 navigate 原生跳转；
    // 电脑/手机网页端直接用当前页（顶层窗口）跳转，不再 window.open 新建标签页。
    async openVideo(bv) {
      const id = String(bv || THE_VIDEO).trim();
      const bvId = /^BV[0-9A-Za-z]{10}$/.test(id) ? id : (() => {
        const av = /^\d+$/.test(id) ? Number(id) : bvToAv(id);
        return av ? avToBv(av) : '';
      })();
      if (!bvId) return false;
      const url = 'https://www.bilibili.com/video/' + bvId + '/';
      try { localStorage.setItem('mcjs-nav', JSON.stringify({ t: Date.now(), type: 'video', id: bvId })); } catch (e) {}
      const app = /BiliApp|BiliHarmony/i.test(navigator.userAgent);
      if (app) {
        let t = null;
        try { t = (typeof window !== 'undefined' && window.toy && typeof window.toy.navigate === 'function') ? window.toy : null; } catch (e) { t = null; }
        try {
          if (t) await t.navigate({ type: 'video', id: bvId });
          else await this.navigate('video', bvId);
          if (typeof Telemetry !== 'undefined' && Telemetry.event) Telemetry.event('nav_sdk', { type: 'video', id: bvId });
          return true;
        } catch (e) {
          if (typeof Telemetry !== 'undefined' && Telemetry.event) Telemetry.event('nav_sdk_fail', { type: 'video', id: bvId, err: String((e && e.type) || e) });
          throw e;
        }
      }
      // 网页端：同标签页跳转（不调用会开新标签页的 window.open）
      try {
        if (typeof Telemetry !== 'undefined' && Telemetry.event) Telemetry.event('nav_self', { type: 'video', id: bvId });
        (window.top || window).location.href = url;
        return true;
      } catch (e) {
        try { location.href = url; return true; } catch (e2) { return false; }
      }
    },
    // 新标签页打开任意地址（窗口被拦时退回当前页跳转）
    openUrl(url, type, id) {
      try {
        if (typeof Crumbs !== 'undefined') Crumbs.mark('nav:' + (type || 'url'));
      } catch (e) {}
      let w = null;
      try {
        w = window.open(url, '_blank', 'noopener,noreferrer');
      } catch (e) {
        w = null;
      }
      if (w) {
        try { w.opener = null; } catch (e) {}
        // 回到本页时自动再查一次关注/三连
        try {
          localStorage.setItem('mcjs-nav', JSON.stringify({ t: Date.now(), type: type || 'url', id: id || '' }));
        } catch (e) {}
        return Promise.resolve(true);
      }
      // 被拦截：当前页跳走（回来时页面会重新加载，关注/三连会重新查）
      try {
        location.href = url;
      } catch (e) {}
      return Promise.resolve(false);
    },
    openAuthor() {
      return this.openNative('bilibili://space/' + AUTHOR_MID, 'space', AUTHOR_MID);
    },
    // what to do there and how to come back (in the app: its back button, not the game's entry on the video's page -
    // that opens a second game page, 11-07)
    backHint(kind) {
      const app = /BiliApp|BiliHarmony/i.test(navigator.userAgent);
      if (kind === 'triple') return app ? '三连后按返回键回来（别点视频里的游戏入口）' : '完成三连后回到这里，会自动检查';
      return app ? '关注后按返回键回来，会自动检查' : '关注后回到这里，会自动检查';
    },
    share(path) {
      return call('share', {
        req: {
          path: path || '/'
        }
      });
    },
    qrCode(path, size) {
      return call('qrCode', {
        req: {
          path: path || '/',
          size: size || 240
        }
      });
    },
    // (new SDK's sharePicture is above; this line kept as a no-op guard for older callers)
    saveImage(params) {
      return jsb('toy.saveImageToAlbum', params);
    },
    setContainerMode(params) {
      return jsb('toy.setContainerMode', params);
    },
    containerState() {
      return jsb('toy.getContainerState');
    },
    abilities() {
      return jsb('toy.getAbilities');
    },
    closeBrowser() {
      return jsb('toy.closeBrowser');
    },
    report(action, extra) {
      return jsb('toy.reportAction', {
        action,
        ...(extra || {})
      }).catch(() => {});
    },
    async onContainerChange(f) {
      listeners.containerChange.push(f);
      try {
        await call('containerSubscribe', {
          op: 'add'
        });
      } catch (e) {}
    },
    async onPageClose(f) {
      listeners.pageClose.push(f);
      try {
        await call('playerSubscribe', {
          op: 'add',
          channel: 'pageClose'
        });
      } catch (e) {}
    },
    // a short Chinese line for an error, for the screens
    explain(e) {
      const t = e && e.type;
      return t === 'not_logged_in' ? 'B站说你还没登录：在 B站 App 里登录后重新打开，或者用识别码登录' : t === 'user_denied' ? '你拒绝了授权，可以再试一次' : t === 'unsupported' ? '这里用不了：请在 B站 App 或电脑网页上打开'
      // (the host page not answering is not the player's network - 3115 times on 2026-11-02, players with full
      // Wi-Fi told "网络不太好"; and "unauthorized" is a Bilibili page nobody is logged in on)
      : t === 'timeout' ? 'B站页面没回应（不是网络问题）：请点同意授权，或重开游戏、用识别码登录' : t === 'network_error' ? '连 B站 时网络出错，请稍后再试' : /unauthori[sz]ed/i.test(e && e.message || '') ? '这个页面没登录 B站：先登录 B站 再打开游戏，或者用识别码登录' : e && e.code === 307044 ? '请求太频繁，请稍后再试' : '出错了：' + (e && e.message || '未知错误');
    }
  };

  // ---- the mock: the same answers the host gives, from the panel's switches ----
  async function mockCall(kind, p) {
    await new Promise(r => setTimeout(r, 250));
    const unsup = mock.env === 'mobileweb' || mock.env === 'none';
    if (mock.env === 'none') throw new ToyError('unsupported', 'mock: 不在 Toy');
    switch (kind) {
      case 'getUserProfile':
        if (unsup) throw new ToyError('unsupported', 'mock: 外部浏览器');
        if (!mock.login) throw new ToyError('not_logged_in', 'mock: 未登录');
        if (mock.deny) throw new ToyError('user_denied', 'mock: 拒绝授权');
        return {
          face: '',
          uname: mock.nickname,
          toyOpenId: mock.openId
        };
      case 'authorRelation':
        if (unsup) return {
          status: 'unsupported'
        };
        if (!mock.login) throw new ToyError('not_logged_in', 'mock: 未登录');
        return {
          following: !!mock.follow
        };
      case 'videoUserActions':
        if (unsup) return {
          status: 'unsupported',
          items: []
        };
        if (!mock.login) throw new ToyError('not_logged_in', 'mock: 未登录');
        // (mock.videos: { BV: {like, coin, fav} } - a video of its own; the others as the 三连 switch says)
        return {
          items: (p.videos || p.aids || []).map(v => {
            const o = mock.videos && mock.videos[v];
            return o ? {
              bvid: v,
              like: !!o.like,
              coin: o.coin ? 1 : 0,
              favorite: !!o.fav
            } : {
              bvid: v,
              like: !!mock.triple,
              coin: mock.triple ? 1 : 0,
              favorite: !!mock.triple
            };
          })
        };
      case 'inputSafety':
        return {
          status: /违规|测试违禁/.test(p.text) ? 'risky' : 'ok',
          passed: !/违规|测试违禁/.test(p.text)
        };
      case 'llmChat': {
        if (unsup) throw new ToyError('unsupported', 'mock: 外部浏览器没有 Toy AI');
        if (!mock.login) throw new ToyError('not_logged_in', 'mock: 未登录');
        if (mock.deny) throw new ToyError('no_permission', 'mock: 拒绝授权');
        const ms = (p && p.req && Array.isArray(p.req.messages)) ? p.req.messages : [];
        const lastU = [...ms].reverse().find(x => x && x.role === 'user');
        return { content: '（Toy AI 模拟回复）我听到你说：' + String(lastU && lastU.content || '').slice(0, 80), finishReason: 'stop', usage: {} };
      }
      case 'navigate':
        // the user goes and does it: the next check sees it
        if (p.req.type === 'video') mock.pendingTriple = true;
        if (p.req.type === 'space') mock.pendingFollow = true;
        setTimeout(() => {
          if (mock.pendingTriple) mock.triple = true;
          if (mock.pendingFollow) mock.follow = true;
          mock.pendingTriple = mock.pendingFollow = false;
          saveMock();
          panel();
        }, 1500);
        return null;
      case 'share':
        return null;
      case 'qrCode':
        return {
          base64: '',
          url: location.href
        };
      case 'sharePicture':
        return null;
      case 'submitScore': {
        const board = boardOf(p.board), score = Math.max(0, Math.floor(Number(p.score) || 0));
        const all = JSON.parse(localStorage.getItem('toymock-scores') || '{}');
        all[board] = Math.max(Number(all[board]) || 0, score);
        localStorage.setItem('toymock-scores', JSON.stringify(all));
        return { board, score: all[board] };
      }
      case 'rankList': {
        // local mock: only this browser's own submitted score, never fake names or fake ranks
        const board = boardOf(p.board);
        const all = JSON.parse(localStorage.getItem('toymock-scores') || '{}');
        const mine = Number(all[board]) || 0;
        if (!mine) return [];
        return [{ rank: 1, nickname: mock.nickname || '测试玩家', score: mine, avatar: '' }];
      }
      case 'myRank': {
        const board = boardOf(p.board);
        const all = JSON.parse(localStorage.getItem('toymock-scores') || '{}');
        const mine = Number(all[board]) || 0;
        if (!mine) return { ranked: false, rank: 0, score: 0 };
        const list = await mockCall('rankList', { board, period: p.period, limit: 100 });
        const row = list.find(x => x.nickname === (mock.nickname || '测试玩家'));
        return { ranked: !!row, rank: row ? row.rank : 0, score: mine };
      }
      case 'clearScore': {
        const all = JSON.parse(localStorage.getItem('toymock-scores') || '{}');
        if (p.board) delete all[boardOf(p.board)];
        localStorage.setItem('toymock-scores', JSON.stringify(all));
        return null;
      }
      case 'chargeUnlock':
        return { status: 'ok', data: { unlocked: !!mock.charge } };
      case 'openChargePanel':
        setTimeout(() => { mock.charge = true; saveMock(); panel(); }, 1200);
        return null;
      case 'playerState':
        return { position: 0, duration: 0, playing: true, muted: false, rate: 1, timestamp: Date.now(), changedFields: [] };
      case 'setPlayerState':
        return null;
      case 'authorVideoRange':
        return { items: [], hasMore: false };
      case 'annualReport':
        throw new ToyError('unsupported', 'mock: 年度报告只在 B站 App 内测');
      case 'jsb':
        if (p.method === 'toy.getContainerState') return {
          deviceType: 'phone',
          orientation: 'landscape',
          immersive: true,
          safeArea: {
            top: 0,
            right: 0,
            bottom: 0,
            left: 0
          },
          viewport: {
            width: innerWidth,
            height: innerHeight
          }
        };
        if (p.method === 'toy.getAbilities') return {
          abilities: unsup ? [] : ['getUserProfile', 'getAuthorRelation', 'getVideoUserActions', 'getAuthorVideoRange', 'getAnnualReport', 'setContainerMode', 'sharePicture', 'checkInputSafety', 'llmChat', 'submitScore', 'getRankList', 'getMyRank', 'clearScore', 'getChargeUnlock', 'openChargePanel', 'onChargeUnlockChange', 'getPlayerState', 'setPlayerState', 'onPlayerChange', 'onPageClose']
        };
        return null;
      case 'containerSubscribe':
      case 'playerSubscribe':
        return null;
    }
    throw new ToyError('unsupported', 'mock: ' + kind);
  }
  // the panel (top right): environment, logged in, refuse, following, 三连
  function panel() {
    if (!mock) return;
    let el = document.getElementById('toymock');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toymock';
      el.style.cssText = 'position:fixed;top:4px;right:4px;z-index:99;background:rgba(0,0,0,.75);color:#fff;font:12px sans-serif;padding:6px;border:1px solid #fb7299;border-radius:4px';
      document.body.appendChild(el);
      el.addEventListener('change', e => {
        const t = e.target;
        mock[t.name] = t.type === 'checkbox' ? t.checked : t.value;
        saveMock();
      });
      // a brand-new Bilibili user: nothing followed, the game's account logged out, then the page again
      // or a whole new player: also this browser's settings, first run, room key, skin choices and statistics id
      // forgotten (the worlds on this device stay)
      el.addEventListener('click', async e => {
        const n = e.target.name;
        if (n !== 'fresh' && n !== 'newbie') return;
        const g = typeof game !== 'undefined' ? game : null;
        if (n === 'newbie' && g && g.state === 'play') {
          e.target.textContent = '请先退回标题界面';
          return;
        }
        Object.assign(mock, {
          openId: newMockId(),
          login: true,
          follow: false,
          triple: false,
          deny: false
        });
        saveMock();
        try {
          if (typeof Account !== 'undefined') await Account.logout();
        } catch (err) {}
        if (n === 'newbie') {
          // (nothing may write them back while the page goes)
          if (g) g.saveSettings = () => {};
          if (typeof Account !== 'undefined') Account.save = () => {};
          for (const k of Object.keys(localStorage)) if (/^mcjs-(settings|account|room-key|tid|skin-)/.test(k)) localStorage.removeItem(k);
        }
        location.reload();
      });
    }
    const cb = (k, t) => `<label style="display:block"><input type="checkbox" name="${k}" ${mock[k] ? 'checked' : ''}> ${t}</label>`;
    el.innerHTML = '<b style="color:#fb7299">Toy 模拟</b>' + `<select name="env" style="display:block;margin:3px 0">${[['app', 'B站 App'], ['web', '电脑网页'], ['mobileweb', '手机外部浏览器'], ['none', '不在 Toy']].map(([v, t]) => `<option value="${v}" ${mock.env === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` + cb('login', '已登录 B站') + cb('deny', '拒绝授权') + cb('follow', '已关注') + cb('triple', '已三连') + cb('charge', '已充电 12 元') + '<button name="fresh" style="display:block;width:100%;margin-top:4px;font:12px sans-serif" title="换一个从没玩过的 B站 用户（退出游戏账号并刷新；设置不变）">换新 B站 用户</button>' + '<button name="newbie" style="display:block;width:100%;margin-top:3px;font:12px sans-serif" title="模拟第一次打开游戏的新玩家：新 B站 用户、清空设置和首次进入记录（这台设备上的世界保留）">新玩家进入</button>';
  }
  if (mock) {
    if (document.body) panel();else addEventListener('DOMContentLoaded', panel);
  }
  api.panel = panel;
  return api;
})();