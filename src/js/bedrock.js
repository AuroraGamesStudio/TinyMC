'use strict';
// ---------------------------------------------------------------------------
// 基岩版触控（设置 → 触控设置 → 按钮样式：基岩版）
// 按钮贴图来自玩家给的截图：菜单、聊天、视角、攻击/使用（黑=没按，白=按下）、
// 水里的潜行/跳跃、疾跑、飞行上下、跳跃，以及 64×64 的摇杆。
// 只在触屏 + 基岩版样式时接管绘制；图片没加载好或不在触屏时仍用原来的按钮。
// ---------------------------------------------------------------------------
(() => {
  const FILES = {
    menu: 'menu', chat: 'chat', view: 'view',
    attack_on: 'attack_on', attack_off: 'attack_off',
    use_on: 'use_on', use_off: 'use_off',
    water_sneak_on: 'water_sneak_on', water_sneak_off: 'water_sneak_off',
    water_jump_on: 'water_jump_on', water_jump_off: 'water_jump_off',
    sprint_on: 'sprint_on', sprint_off: 'sprint_off',
    fly_down_on: 'fly_down_on', fly_down_off: 'fly_down_off',
    fly_up_on: 'fly_up_on', fly_up_off: 'fly_up_off',
    jump_on: 'jump_on', jump_off: 'jump_off',
    sneak_on: 'sneak_on', sneak_off: 'sneak_off',
    offhand_on: 'offhand_on', offhand_off: 'offhand_off', // 副手按钮（26.4.60）：同一套底图 + 黑白两态的双向箭头
    stick_base: 'stick_base', stick_knob: 'stick_knob',
  };
  const IMG = {};
  for (const k in FILES) {
    const im = new Image();
    im.src = 'assets/bedrock/' + FILES[k] + '.png';
    IMG[k] = im;
  }
  const on = (g) => !!g && g.settings && g.settings.touchBedrock === true;
  const wet = (p) => !!p && (p.inWater || p.swimming || p.pose === 'swim');
  const fileFor = (g, icon, pressed) => {
    const p = g.player, water = wet(p), flying = !!p && p.flying;
    switch (icon) {
      case 'pause': return 'menu';
      case 'chat': return 'chat';
      case 'view': return 'view';
      case 'attack': return pressed ? 'attack_on' : 'attack_off';
      case 'offhand': return pressed ? 'offhand_on' : 'offhand_off';
      case 'use': return pressed ? 'use_on' : 'use_off';
      case 'sprint': return pressed ? 'sprint_on' : 'sprint_off';
      case 'jump':
        if (water) return pressed ? 'water_jump_on' : 'water_jump_off';
        if (flying) return pressed ? 'fly_up_on' : 'fly_up_off';
        return pressed ? 'jump_on' : 'jump_off';
      case 'descend':
        if (!flying) return null;
        return pressed ? 'fly_down_on' : 'fly_down_off';
      case 'sneak':
      case 'sneakOn':
        if (water) return (pressed || icon === 'sneakOn') ? 'water_sneak_on' : 'water_sneak_off';
        return (pressed || icon === 'sneakOn') ? 'sneak_on' : 'sneak_off';
      default: return null;
    }
  };
  const P = TouchControls.prototype;
  const oldBtn = P.btn;
  P.btn = function (c, r, icon, pressed, text) {
    if (!on(this.g) || text || !r) return oldBtn.call(this, c, r, icon, pressed, text);
    const file = fileFor(this.g, icon, !!pressed), im = file && IMG[file];
    if (!im || !im.naturalWidth) return oldBtn.call(this, c, r, icon, pressed, text);
    const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
    if (w <= 0 || h <= 0) return;
    const a = c.globalAlpha, sm = c.imageSmoothingEnabled;
    c.globalAlpha = a; c.imageSmoothingEnabled = false;
    c.drawImage(im, x, y, w, h);
    c.imageSmoothingEnabled = sm; c.globalAlpha = a;
  };
  // 摇杆：玩家给的 64×64 贴图 - 外框固定，中间的实心方块跟着手指走
  const oldDraw = P.draw;
  P.draw = function (ui) {
    oldDraw.call(this, ui);
    const g = this.g;
    if (!on(g) || !this.on() || g.state !== 'play' || ui.screen || !this.L || !this.L.stickHome) return;
    const imB = IMG.stick_base, imK = IMG.stick_knob;
    if (!imB.naturalWidth || !imK.naturalWidth) return;
    const L = this.L, R = L.stickR, th = g.touchHeld;
    const s = [...this.t.values()].find((q) => q.kind === 'stick');
    const bx = s ? s.bx : L.stickHome.x, by = s ? s.by : L.stickHome.y;
    const kx = s ? bx + clamp(s.x - bx, -R, R) : bx, ky = s ? by + clamp(s.y - by, -R, R) : by;
    const kl = Math.hypot(kx - bx, ky - by), kk = kl > R ? R / kl : 1;
    const nx = bx + (kx - bx) * kk, ny = by + (ky - by) * kk;
    const c = ui.ctx, a = c.globalAlpha, sm = c.imageSmoothingEnabled;
    c.save();
    c.globalAlpha = a; c.imageSmoothingEnabled = false;
    // 先把原来画的圆盘清掉（同一块界面画布，清掉下面是游戏画面）
    c.clearRect(Math.round(bx - R), Math.round(by - R), Math.round(R * 2), Math.round(R * 2));
    c.drawImage(imB, Math.round(bx - R), Math.round(by - R), Math.round(R * 2), Math.round(R * 2));
    const ks = Math.round(R * 0.875);
    c.drawImage(imK, Math.round(nx - ks / 2), Math.round(ny - ks / 2), ks, ks);
    c.restore();
    c.globalAlpha = a; c.imageSmoothingEnabled = sm;
    void th;
  };
  window.BEDROCK_TOUCH = { on, fileFor, IMG };
})();
