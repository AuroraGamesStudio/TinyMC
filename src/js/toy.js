'use strict';

// ---------------------------------------------------------------------------
// 网页版 TinyMC 不再加载/调用 B站 Toy SDK。
// 这里只保留一个安全空壳，避免其它模块里历史遗留的 Toy.* 调用报错：
// 所有需要 B站授权的功能（账号授权、关注/三连检测、AI 对话、充电面板等）
// 都迁移到了独立的 B站 Toy「TinyMC 通行证」：在通行证里用 Toy SDK 读取B站资料
// 与互动状态并登记到服务器，TinyMC 网页端只用 8 位识别码登录、向服务器查询状态。
// ---------------------------------------------------------------------------
class ToyError extends Error {
  constructor(type, message, code) {
    super(message || type);
    this.name = 'ToyError';
    this.type = type || 'unsupported';
    this.code = code;
  }
}
// 被 catmeowgo.top/mc 外壳内嵌时：刷新页面不能直接 location.reload()（会复用已过期的 _tk 被 B站 跳去验证页），
// 交给外壳去换一个新的 _tk 再重新加载 iframe；普通方式打开（B站 Toy 页/独立网页）仍然直接 reload
window.__tmcShellHosted = false;
window.addEventListener('message', function (e) {
  try { if (e && e.data && e.data.ns === 'tmc-shell' && e.data.type === 'host') window.__tmcShellHosted = true; } catch (x) {}
});
function tmcReloadPage() {
  if (window.__tmcShellHosted) {
    try { window.parent.postMessage({ ns: 'tmc-shell', type: 'reload' }, '*'); return; } catch (e) {}
  }
  try { location.reload(); } catch (e) {}
}
const Toy = (() => {
  const VIDEO = 'BV1wtU7zZEGF';
  const AUTHOR_MID = 3461582916946644;
  const AUTHOR_NAME = '猫猫虫出动喵';
  const VIDEOS = [VIDEO];
  const unsupported = msg => Promise.reject(new ToyError('unsupported', msg || '当前是纯网页版，不支持该 Toy SDK 功能'));
  function openSameTab(url) {
    try { (window.top || window).location.href = url; return Promise.resolve(true); }
    catch (e) {
      try { location.href = url; return Promise.resolve(true); } catch (e2) { return Promise.resolve(false); }
    }
  }
  return {
    VIDEO, VIDEOS, AUTHOR_MID, AUTHOR_NAME,
    phoneWeb: true,
    llmReady: false,
    ready: () => Promise.resolve(false),
    inToy: () => Promise.resolve(false),
    profile: () => unsupported('当前是纯网页版，请到「TinyMC 通行证」Toy 获取识别码'),
    following: () => Promise.resolve(null),
    triple: () => Promise.resolve(null),
    async llmSupported() { return false; },
    llmChat: () => unsupported('网页版暂不支持 AI 对话'),
    onChargeUnlockChange: () => Promise.resolve(),
    async chargeUnlock() { return { status: 'ok', data: { unlocked: false } }; },
    openChargePanel: () => unsupported('请到「TinyMC 通行证」Toy 查看充电状态'),
    openVideo(bv) {
      const id = String(bv || VIDEO).trim();
      return openSameTab('https://www.bilibili.com/video/' + id + '/');
    },
    openAuthor() { return openSameTab('https://space.bilibili.com/' + AUTHOR_MID); },
    openUrl(url) { return openSameTab(String(url || '')); },
    navigate(type, id) {
      if (type === 'video') return openSameTab('https://www.bilibili.com/video/' + id + '/');
      if (type === 'space') return openSameTab('https://space.bilibili.com/' + id);
      return Promise.resolve(false);
    },
    backHint() { return '完成后回到 TinyMC 用识别码登录即可'; },
    qrCode: () => unsupported('网页版不支持二维码'),
    share: () => unsupported('网页版不支持 Toy 分享'),
    sharePicture: () => unsupported('网页版不支持 Toy 分享'),
    saveImage: () => unsupported('网页版不支持保存图片'),
    setContainerMode: () => Promise.resolve(),
    containerState: () => Promise.resolve(null),
    onContainerChange: () => Promise.resolve(),
    checkText: () => Promise.resolve({ passed: true, status: 'ok' }),
    closeBrowser: () => Promise.resolve(),
    onPageClose: () => Promise.resolve(),
    explain(e) { return (e && e.message) || String(e || '操作失败'); },
    asked: {},
    panel() {}
  };
})();
