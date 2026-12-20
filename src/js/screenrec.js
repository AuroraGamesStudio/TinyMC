'use strict';
// ---------------------------------------------------------------------------
// 快捷录屏（玩家 12-10 / 12-11 的要求）：游戏里有一个「快捷录屏」按钮，点了就地录，
// 不用装任何录屏软件，也就不会在画面里冒小弹窗 / 悬浮球 / 水印。
//   - 录的是「3D 画面 + 界面」合成之后的一整帧（血条、物品栏、准星都在）+ 游戏声音
//   - 录制中可以「暂停录屏」，回来「继续录屏」，暂停的那段不会进文件
//   - 录完只有两个选择：保存录屏（手机走系统分享，能直接存相册 / 发出去；电脑直接下载）/ 删除录屏（永久删掉）
//
// 性能（玩家 12-11：5090 不录 120 帧，一录掉到 15）：两个真凶都在这里，已经改掉
//   1. 以前每渲染一帧就回读一次显卡（readPixels）——120 帧就是每秒 120 次全屏回读 + 120 次编码，
//      现在按 30 帧取帧（录像本来就是 30 帧，多取的帧全浪费），并把「回读」改成在显卡里先缩到 1080p 再读
//   2. 以前 2K / 4K 屏上录的就是屏幕原始像素（有的还乘了 2 倍缩放，等于 4K×2），编码器直接跪；
//      现在录像画布封顶 1920 宽，缩放和上下翻转都在显卡里做（blitFramebuffer），CPU 只搬 1080p 那一份
// ---------------------------------------------------------------------------
const ScreenRec = {
  rec: null, chunks: [], url: '', t0: 0, size: 0, ext: 'webm', stream: null, audioDest: null, err: '',
  fps: 30, maxW: 1920, nextAt: 0, calls: 0, grabs: 0, ms: 0, scaled: null,
  supported() {
    try { return typeof MediaRecorder !== 'undefined' && !!(document.createElement('canvas').captureStream); } catch (e) { return false; }
  },
  // 硬件编码优先（H.264 大多走显卡），其次 VP9 / VP8
  pickMime() {
    const list = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=h264', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    for (const m of list) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) { } }
    return '';
  },
  // 有一条正在录（含暂停）的
  active() { return !!(this.rec && (this.rec.state === 'recording' || this.rec.state === 'paused')); },
  // 正在录、没暂停
  recording() { return !!(this.rec && this.rec.state === 'recording'); },
  paused() { return !!(this.rec && this.rec.state === 'paused'); },
  // 只算「真正在录」的时间：暂停的那段不算进去，和保存出来的文件长度对得上
  elapsed() { if (!this.t0) return 0; const extra = this.pausedAt ? performance.now() - this.pausedAt : 0; return Math.max(0, (performance.now() - this.t0 - (this.pausedMs || 0) - extra) / 1000); },
  clock(t) {
    const s = Math.max(0, Math.floor(t || 0));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  },
  start(game) {
    if (this.active()) return true;
    if (!this.supported()) throw new Error('这个浏览器不支持录屏（换 Chrome / Edge / 新版 Safari 试试）');
    this.discard();
    const gc = game.canvas, uw = game.ui.canvas;
    const srcW = gc.width || 960, srcH = gc.height || 540;
    // 录像画布封顶 1920 宽（2K / 4K 屏也按 1080p 录，性能和文件大小都稳）
    const k = Math.min(1, this.maxW / srcW);
    const rw = Math.max(16, Math.round(srcW * k / 2) * 2), rh = Math.max(16, Math.round(srcH * k / 2) * 2);
    const comp = document.createElement('canvas');
    comp.width = rw; comp.height = rh;
    this.comp = comp; this.cctx = comp.getContext('2d');
    this.rw = rw; this.rh = rh; this.srcW = srcW; this.srcH = srcH;
    this.fbo = null; this.ftex = null; this.fw = 0; this.fh = 0; this.scaled = null; this.buf = null; this.img = null; this.ts = null;
    this.nextAt = 0; this.calls = 0; this.grabs = 0; this.ms = 0; this.avgMs = null; this.step = 1;
    this.grab(game, true);
    const stream = comp.captureStream(this.fps);
    try {
      const c = (typeof Sound !== 'undefined' && Sound.ctx);
      if (c && Sound.master) {
        const d = c.createMediaStreamDestination();
        Sound.master.connect(d);
        const tr = d.stream.getAudioTracks()[0];
        if (tr) stream.addTrack(tr);
        this.audioDest = d;
      }
    } catch (e) { this.audioDest = null; }
    const mime = this.pickMime();
    const opt = { videoBitsPerSecond: Math.round(rw * rh * this.fps * 0.09) };
    if (mime) opt.mimeType = mime;
    this.chunks = []; this.url = ''; this.err = ''; this.size = 0;
    let rec;
    try { rec = new MediaRecorder(stream, opt); }
    catch (e) { try { rec = new MediaRecorder(stream); } catch (e2) { throw new Error('录屏启动失败：' + ((e2 && e2.message) || '浏览器不支持')); } }
    this.stream = stream; this.rec = rec; this.t0 = performance.now(); this.pausedMs = 0; this.pausedAt = 0;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    rec.onerror = (e) => { this.err = (e && e.error && e.error.name) || '录屏出错'; };
    rec.start(1000);
    this.badge(true, game);
    return true;
  },
  // 暂停：这一段先不录，文件里不留空档（游戏照常跑，一点回读都不做）
  pause() {
    if (!this.recording()) return false;
    try { this.rec.pause(); } catch (e) { return false; }
    this.pausedAt = performance.now();
    this.badge(true);
    return true;
  },
  resume() {
    if (!this.paused()) return false;
    try { this.rec.resume(); } catch (e) { return false; }
    if (this.pausedAt) { this.pausedMs = (this.pausedMs || 0) + (performance.now() - this.pausedAt); this.pausedAt = 0; }
    this.nextAt = 0;
    this.badge(true);
    return true;
  },
  // 显卡里的缩小 + 上下翻转（WebGL2 的 blitFramebuffer；老浏览器退回全尺寸回读）
  ensureFbo(gl, w, h) {
    if (this.fbo && this.fw === w && this.fh === h) return;
    if (this.fbo) { try { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.ftex); } catch (e) { } }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.fbo = ok ? fbo : null; this.ftex = tex; this.fw = w; this.fh = h;
  },
  // 取一帧：显卡里缩到录像尺寸并翻转 → 回读 → 贴到录像画布 → 叠界面
  grab(game, force) {
    const cv = this.comp, c = this.cctx, gl = game.renderer && game.renderer.gl, gc = game.canvas;
    if (!cv || !c || !gl || !gc) return;
    const now = performance.now();
    if (!force) {
      if (now < this.nextAt) return;                 // 帧率闸门：多出来的帧不算、不读、不编码
      // 自适应：这台机器取一帧要多久（显卡回读 + 画布合成），贵的话就自动少取几帧，
      // 别为了录像把游戏本身拖慢（12-11，用户 5090 掉到 15 帧的教训）
      const cost = this.avgMs || 0;
      const step = cost > 12 ? 4 : cost > 5 ? 2 : 1;  // 30 / 15 / 7.5 帧
      this.nextAt = now + (1000 / this.fps) * step - 2;
      this.step = step;
    }
    const t0 = now;
    this.calls++;
    const uw = game.ui.canvas;
    try {
      const sw = this.srcW, sh = this.srcH, w = this.rw, h = this.rh;
      // (只在真要缩小时才走显卡 FBO：源画面本来就不比录像大时，blit 一趟纯属浪费 -
      //  软件渲染 / 弱显卡上一次 blit 能吃掉 90 ms 以上，12-11 实测)
      const canScale = (this.scaled !== false) && w < sw && typeof gl.blitFramebuffer === 'function' && typeof gl.READ_FRAMEBUFFER === 'number';
      if (canScale) {
        this.ensureFbo(gl, w, h);
        if (this.fbo) {
          try {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbo);
            gl.blitFramebuffer(0, 0, sw, sh, 0, h, w, 0, gl.COLOR_BUFFER_BIT, gl.LINEAR); // 目标 y 反过来 = 顺便上下翻转
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
            if (this.scaled === null) this.scaled = (gl.getError() === gl.NO_ERROR);
          } catch (e) { this.scaled = false; }
          finally {
            try { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } catch (e) { }
          }
        } else this.scaled = false;
      }
      const scaled = this.scaled !== false && !!this.fbo;
      const rw = scaled ? w : sw, rh = scaled ? h : sh;   // 没缩放时按原始尺寸读，再让 canvas 缩下去
      if (!this.buf || this.buf.length !== rw * rh * 4 || this.bw !== rw || this.bh !== rh) {
        this.buf = new Uint8Array(rw * rh * 4); this.bw = rw; this.bh = rh;
        this.ts = document.createElement('canvas'); this.ts.width = rw; this.ts.height = rh;
        this.tctx = this.ts.getContext('2d'); this.img = this.tctx.createImageData(rw, rh);
      }
      if (scaled) gl.readPixels(0, 0, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
      else gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
      // 黑帧（缓冲刚被清掉 / 世界没重画）就跳过：别让录像闪黑
      let lit = false;
      for (let i = 0; i < this.buf.length; i += 4096) { if (this.buf[i] | this.buf[i + 1] | this.buf[i + 2]) { lit = true; break; } }
      if (!lit) return;
      const d = this.img.data;
      if (scaled) d.set(this.buf);                       // 已经在显卡里翻好，直接贴
      else {                                             // 老路：一行一行倒过来
        const W = sw * 4;
        for (let y = 0; y < sh; y++) d.set(this.buf.subarray((sh - 1 - y) * W, (sh - 1 - y) * W + W), y * W);
      }
      this.tctx.putImageData(this.img, 0, 0);
      c.clearRect(0, 0, w, h);
      c.drawImage(this.ts, 0, 0, w, h);
      if (uw) c.drawImage(uw, 0, 0, w, h);
      this.grabs++;
    } catch (e) { }
    const cost = performance.now() - t0;
    this.ms += cost;
    this.avgMs = this.avgMs == null ? cost : this.avgMs * 0.8 + cost * 0.2;
  },
  stop() {
    return new Promise((res) => {
      const r = this.rec;
      if (!r) { res(this.url); return; }
      this.rec = null;
      const done = () => {
        try { if (this.audioDest && typeof Sound !== 'undefined' && Sound.master) Sound.master.disconnect(this.audioDest); } catch (e) { }
        this.audioDest = null;
        try { if (this.stream) for (const t of this.stream.getTracks()) t.stop(); } catch (e) { }
        this.stream = null;
        this.comp = null; this.cctx = null; this.buf = null; this.img = null; this.ts = null; this.tctx = null;
        this.fbo = null; this.ftex = null; this.fw = 0; this.fh = 0; this.nextAt = 0;
        this.badge(false);
        const type = (r.mimeType || 'video/webm');
        // 暂停着直接点保存的：先把那段收尾，别丢最后 1 秒
        const blob = new Blob(this.chunks, { type });
        this.chunks = [];
        if (this.url) { try { URL.revokeObjectURL(this.url); } catch (e) { } }
        this.url = URL.createObjectURL(blob);
        this.size = blob.size; this.ext = /mp4/.test(type) ? 'mp4' : 'webm'; this.t0 = 0;
        res(this.url);
      };
      r.onstop = done;
      try { r.stop(); } catch (e) { done(); }
    });
  },
  // 左上角的小红点 + 计时：挂在舞台那一层（跟着画面一起转），录像是直接拷贝画布像素，它不会进录像
  badge(on) {
    try {
      if (!on) {
        if (this.badgeEl) { this.badgeEl.remove(); this.badgeEl = null; }
        if (this.badgeTimer) { clearInterval(this.badgeTimer); this.badgeTimer = null; }
        return;
      }
      if (!this.badgeEl) {
        const d = document.createElement('div');
        d.style.cssText = 'position:absolute;z-index:60;padding:2px 7px;border-radius:3px;background:rgba(0,0,0,.55);color:#FF4A4A;font:12px/1.5 system-ui,sans-serif;pointer-events:none;user-select:none;white-space:nowrap';
        (document.getElementById('stage') || document.body).appendChild(d);
        this.badgeEl = d;
      }
      const tick = () => {
        const el = this.badgeEl; if (!el) return;
        const paused = this.paused();
        el.textContent = (paused ? '❚❚ 已暂停 ' : '● 录屏中 ') + this.clock(this.elapsed());
        el.style.color = paused ? '#FFC94A' : '#FF4A4A';
        try {
          const ui = (typeof game !== 'undefined' && game && game.ui);
          if (ui && ui.w) { el.style.left = (6 / ui.w * 100) + '%'; el.style.top = (4 / ui.h * 100) + '%'; }
        } catch (e) { }
      };
      tick();
      if (!this.badgeTimer) this.badgeTimer = setInterval(tick, 500);
    } catch (e) { }
  },
  discard() {
    try { if (this.url) URL.revokeObjectURL(this.url); } catch (e) { }
    this.url = ''; this.size = 0; this.chunks = []; this.err = ''; this.t0 = 0;
  },
  async save() {
    if (!this.url) return false;
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const name = '老丶么mc 录屏 ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.' + this.ext;
    try {
      if (navigator.canShare) {
        const blob = await (await fetch(this.url)).blob();
        const file = new File([blob], name, { type: blob.type || 'video/webm' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'share'; }
      }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    try {
      const a = document.createElement('a');
      a.href = this.url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      return 'download';
    } catch (e) { return false; }
  },
};

// ---- 录屏这一页 ----
class RecordScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '快捷录屏'); this.parent = parent;
    // 不暂停世界：面板后面照常跑，录像才有真实画面
    this.pauses = false; this.titleY = 10;
    this.note = ''; this.noteColor = '#80FF80'; this.busy = false; this.confirmDel = false; this.dur = 0;
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, y = u.h - 62;
    const live = ScreenRec.recording(), paused = ScreenRec.paused(), has = !!ScreenRec.url && !ScreenRec.active();
    this.widgets = [];
    if (live || paused) {
      this.widgets.push({ x: cx - 148, y, w: 96, h: 22, gold: !paused, label: paused ? '继续录屏' : '暂停录屏', tip: [paused ? '接着往下录' : '先停一下，这段不进录像；回来点「继续录屏」'], onClick: () => this.togglePause() });
      this.widgets.push({ x: cx - 48, y, w: 96, h: 22, gold: paused, label: () => (this.busy ? '正在保存…' : '保存录屏'), enabled: !this.busy, tip: ['停止录制并保存这一段'], onClick: () => this.saveNow() });
      this.widgets.push({ x: cx + 52, y, w: 96, h: 22, label: () => (this.confirmDel ? '确定删除？' : '删除录屏'), color: this.confirmDel ? '#FF6060' : undefined, enabled: !this.busy, tip: ['这段永久删掉，找不回来'], onClick: () => this.deleteNow() });
    } else if (has) {
      this.widgets.push({ x: cx - 104, y, w: 100, h: 22, gold: true, label: '保存录屏', tip: ['把刚才录的存下来（手机可以直接存相册 / 发给朋友）'], onClick: () => this.saveNow() });
      this.widgets.push({ x: cx + 4, y, w: 100, h: 22, label: () => (this.confirmDel ? '确定删除？' : '删除录屏'), color: this.confirmDel ? '#FF6060' : undefined, tip: ['永久删除刚才录的，找不回来'], onClick: () => this.deleteNow() });
    } else {
      this.widgets.push({ x: cx - 100, y, w: 200, h: 22, gold: true, label: '开始录屏', tip: ['点了就开始录游戏画面和游戏声音', '画面里不会出现任何录屏软件的弹窗 / 悬浮球'], onClick: () => this.start() });
    }
    this.widgets.push({ x: cx - 100, y: y + 30, w: 200, h: 20, label: (live || paused) ? '返回游戏（继续录）' : '返回', onClick: () => this.back() });
  }
  back() { const g = this.game; if (this.parent) g.ui.open(this.parent); else g.ui.close(); }
  onEsc() { this.back(); }
  start() {
    this.confirmDel = false;
    try { ScreenRec.start(this.game); this.note = '开始录屏了：退出这一页会继续录，回来这里暂停 / 保存'; this.noteColor = '#80FF80'; }
    catch (e) { this.note = e && e.message ? e.message : '录屏启动失败'; this.noteColor = '#FF6060'; }
    this.layout();
  }
  togglePause() {
    this.confirmDel = false;
    if (ScreenRec.paused()) { ScreenRec.resume(); this.note = '继续录了'; this.noteColor = '#80FF80'; }
    else { ScreenRec.pause(); this.note = '已暂停：先歇一会儿，点「继续录屏」接着录'; this.noteColor = '#FFC94A'; }
    this.layout();
  }
  async saveNow() {
    if (this.busy) return;
    this.busy = true; this.layout();
    if (ScreenRec.active()) { this.dur = ScreenRec.elapsed(); await ScreenRec.stop(); }
    this.busy = false;
    let r = false;
    try { r = await ScreenRec.save(); } catch (e) { r = false; }
    if (r === 'share' || r === 'download') this.note = r === 'share' ? '已交给系统：选「保存到相册」或发给朋友' : '已下载到这台设备';
    else if (r === 'cancel') this.note = '取消了保存：录屏还在，可以再点一次保存';
    else this.note = '保存失败：换 Chrome / Edge 再试';
    this.noteColor = (r === 'share' || r === 'download') ? '#80FF80' : '#FFFF55';
    this.layout();
  }
  async deleteNow() {
    if (this.busy) return;
    if (!this.confirmDel) { this.confirmDel = true; this.note = '再点一次「确定删除？」就永久删掉'; this.noteColor = '#FFAA00'; this.layout(); return; }
    this.confirmDel = false;
    this.busy = true;
    if (ScreenRec.active()) { try { const r = ScreenRec.rec; ScreenRec.rec = null; r.stop(); } catch (e) { } }
    ScreenRec.badge(false);
    ScreenRec.discard();
    this.busy = false;
    this.note = '录屏已永久删除'; this.noteColor = '#FF8080';
    this.layout();
  }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    const live = ScreenRec.recording(), paused = ScreenRec.paused();
    Font.center(c, '游戏自己录，画面里不会冒出录屏软件的弹窗', cx, 34, '#A0A0A0');
    if (live || paused) {
      const t = ScreenRec.clock(ScreenRec.elapsed());
      c.fillStyle = paused ? '#FFC94A' : '#C81E1E'; c.beginPath(); c.arc(cx - 52, 58, 5, 0, Math.PI * 2); c.fill();
      Font.draw(c, (paused ? '已暂停  ' : '录制中  ') + t, cx - 40, 52, '#FFFFFF');
      Font.center(c, paused ? '暂停的这段时间不会进录像，点「继续录屏」接着录' : '返回游戏后继续录；回来点「保存录屏」才会变成文件', cx, 74, '#A0A0A0');
      Font.center(c, '录像 ' + ScreenRec.rw + '×' + ScreenRec.rh + ' · ' + Math.round(ScreenRec.fps / (ScreenRec.step || 1)) + ' 帧 · 大约 ' + Math.max(1, Math.round(ScreenRec.elapsed() / 8)) + ' MB', cx, 88, '#808080');
    } else if (ScreenRec.url) {
      Font.center(c, '已经录好一段：' + ScreenRec.clock(this.dur || 0) + ' · ' + (ScreenRec.size / 1048576).toFixed(1) + ' MB', cx, 58, '#55FF55');
      Font.center(c, '保存：手机可以直接存相册或发给朋友；删除：永久删掉，不进相册', cx, 74, '#A0A0A0');
    } else {
      Font.center(c, '点了「开始录屏」就开始录这块屏幕上的游戏画面', cx, 58, '#FFFFFF');
      Font.center(c, '录的时候可以随时「暂停录屏」，暂停的那段不会进文件', cx, 74, '#A0A0A0');
      Font.center(c, '录屏只存在这台设备的内存里，不上传任何服务器', cx, 88, '#808080');
    }
    if (ScreenRec.err) Font.center(c, '录屏出错了：' + ScreenRec.err, cx, 108, '#FF6060');
    if (this.note) Font.center(c, fitText(this.note, ui.w - 8), cx, ui.h - 84, this.noteColor);
  }
}

// ---- 每帧取一帧给录像（只在录的时候做，暂停时一点开销都没有） ----
(() => {
  const proto = (typeof Game !== 'undefined') ? Game.prototype : null;
  if (!proto || proto.__recGrab) return;
  proto.__recGrab = true;
  const render = proto.render;
  proto.render = function (...a) {
    const r = render.apply(this, a);
    try { if (ScreenRec.recording()) ScreenRec.grab(this); } catch (e) { }
    return r;
  };
})();
