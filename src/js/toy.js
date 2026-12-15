'use strict';

// ---------------------------------------------------------------------------
// B站 Toy SDK 已经整块移除了（这一版不再上传到 B站 Toy，也不需要 B站 登录 / 三连 / 关注）。
//
// 这个文件原来负责和 Toy 宿主页面通信（登录态、关注、三连、内容检查、分享、容器模式、页面关闭）。
// 现在只留一个“什么都不做”的兼容层：其他模块还带着 Toy.xxx 的调用点，这里给出安全、无网络的返回，
// 让它们不会报错；需要 B站 的功能（分享到 B站、二维码卡片）会明确告诉玩家这一版没有。
// ---------------------------------------------------------------------------

class ToyError extends Error {
  constructor(type, message, code) {
    super(message || type);
    this.type = type || 'unsupported';
    this.code = code;
  }
}

const Toy = (() => {
  const unsupported = what => Promise.reject(new ToyError('unsupported', '这一版没有' + what + '（B站 相关功能已移除）'));
  return {
    // 宿主相关：永远当作“不在 B站 / Toy 里”
    sdk: () => null,
    sdkBroken: false,
    inToy: false,
    mock: false,
    phoneWeb: false,
    last: null,
    asked: false,
    askedFollow: false,
    abilities: {},
    READY: true,
    VIDEO: '',
    AUTHOR_MID: '',
    ready: () => Promise.resolve(false),
    containerState: () => 'normal',
    setContainerMode: () => Promise.resolve(),
    onContainerChange: () => {},
    onPageClose: () => Promise.resolve(),
    closeBrowser: () => Promise.resolve(false),
    backHint: () => '',
    explain: e => e && (e.message || String(e)) || '未知错误',
    // 登录 / 关注 / 三连：全部视为已满足（离线账户没有这些门槛）
    profile: () => Promise.resolve({
      toyOpenId: 'offline',
      nickname: (typeof Account !== 'undefined' && Account.name) || 'Player',
      avatar: ''
    }),
    following: () => Promise.resolve(true),
    triple: () => Promise.resolve({
      ok: true,
      all: true
    }),
    openVideo: () => Promise.resolve(false),
    openAuthor: () => Promise.resolve(false),
    checkText: () => Promise.resolve({
      passed: true,
      text: ''
    }),
    // 只有 B站 才有的能力
    qrCode: () => unsupported('二维码卡片（分享链接照样能用）'),
    share: () => unsupported('分享到 B站'),
    sharePicture: () => unsupported('分享到 B站'),
    saveImage: () => unsupported('保存到相册'),
    exit: () => Promise.resolve(false)
  };
})();