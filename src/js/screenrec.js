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
  rec: null, chunks: [], url: '', blob: null, mime: '', cloud: null, t0: 0, size: 0, ext: 'webm', stream: null, audioDest: null, err: '',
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
  fileName(ext) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return 'TinyMC 录屏 ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.' + (ext || this.ext || 'mp4');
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
      let readFbo = null;
      if (canScale) {
        this.ensureFbo(gl, w, h);
        if (this.fbo) {
          try {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbo);
            gl.blitFramebuffer(0, 0, sw, sh, 0, h, w, 0, gl.COLOR_BUFFER_BIT, gl.LINEAR); // 目标 y 反过来 = 顺便上下翻转
            if (this.scaled === null) this.scaled = (gl.getError() === gl.NO_ERROR);
            if (this.scaled !== false) readFbo = this.fbo;
          } catch (e) { this.scaled = false; }
          finally {
            try { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } catch (e) { }
          }
        } else this.scaled = false;
      }
      const scaled = this.scaled !== false && !!this.fbo && !!readFbo;
      const rw = scaled ? w : sw, rh = scaled ? h : sh;   // 没缩放时按原始尺寸读，再让 canvas 缩下去
      if (!this.buf || this.buf.length !== rw * rh * 4 || this.bw !== rw || this.bh !== rh) {
        this.buf = new Uint8Array(rw * rh * 4); this.bw = rw; this.bh = rh;
        this.ts = document.createElement('canvas'); this.ts.width = rw; this.ts.height = rh;
        this.tctx = this.ts.getContext('2d'); this.img = this.tctx.createImageData(rw, rh);
      }
      if (scaled) {
        // 从翻转好的 FBO 读（不能从默认帧缓冲读：那会读到屏幕左下角一小块未翻转的画面，游戏内容就倒了）
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, readFbo);
        gl.readPixels(0, 0, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      } else {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
      }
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
        this.blob = blob; this.mime = type;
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
    this.url = ''; this.blob = null; this.mime = ''; this.cloud = null; this.size = 0; this.chunks = []; this.err = ''; this.t0 = 0;
  },
  async save() {
    if (!this.url) return false;
    const name = this.fileName(this.ext);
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

// ---- 云端录屏接口（自建服务器；7 天后自动清理；可下载 MP4 / MP3）----
const RecCloud = {
  maxBytes: 80 * 1024 * 1024,
  base() {
    try { if (typeof RoomService !== 'undefined' && RoomService.base && RoomService.base()) return RoomService.base().replace(/\/+$/, ''); } catch (e) { }
    return String((window.NET_CONFIG && NET_CONFIG.rooms) || '').replace(/\/+$/, '');
  },
  token() {
    try { if (typeof Account !== 'undefined' && Account.token) return Account.token; } catch (e) { }
    try { if (typeof Account !== 'undefined' && Account.name) return 'off:' + Account.name; } catch (e) { }
    return '';
  },
  link(rec, fmt) {
    const q = [];
    if (fmt) q.push('format=' + encodeURIComponent(fmt));
    q.push('dl=1');
    return this.base() + '/api/recordings/file/' + encodeURIComponent(rec.id) + '?' + q.join('&');
  },
  streamUrl(rec, fmt) {
    return this.base() + '/api/recordings/file/' + encodeURIComponent(rec.id) + (fmt ? '?format=' + encodeURIComponent(fmt) : '');
  },
  fileFor(rec, fmt) {
    const s = String(rec.name || 'TinyMC 录屏').replace(/\.(mp4|webm|mp3)$/i, '').replace(/[\\/:*?"<>|]+/g, '_');
    return s + '.' + (fmt || rec.ext || 'mp4');
  },
  fmtSize(n) {
    if (!n) return '0 MB';
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  },
  fmtDate(ts) {
    const d = new Date(ts || 0);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  },
  expireText(ts) {
    const rem = (ts || 0) - Date.now();
    if (rem <= 0) return '已过期';
    const d = Math.floor(rem / 86400e3), h = Math.floor((rem % 86400e3) / 3600e3);
    return d > 0 ? ('还剩 ' + d + ' 天' + (h ? ' ' + h + ' 小时' : '')) : ('还剩 ' + Math.max(1, h) + ' 小时');
  },
  parse(r) {
    return r.text().then((t) => {
      let j = null;
      try { j = JSON.parse(t); } catch (e) { }
      if (!j) j = { error: 'HTTP ' + r.status };
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      return j;
    }, () => { throw new Error('连不上服务器，检查一下网络'); });
  },
  list() {
    if (!this.token()) return Promise.reject(new Error('先在「皮肤与装饰」里填玩家名，才能使用云端录像'));
    const base = this.base();
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    return fetch(base + '/api/recordings?t=' + encodeURIComponent(this.token()), { cache: 'no-store' }).then((r) => this.parse(r));
  },
  upload(blob, meta, onProgress) {
    const self = this, base = this.base(), tok = this.token();
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    if (!tok) return Promise.reject(new Error('先在「皮肤与装饰」里填玩家名，才能上传云端录像'));
    if (!blob || !blob.size) return Promise.reject(new Error('没有可上传的录像'));
    if (blob.size > this.maxBytes) return Promise.reject(new Error('录像太大了（最多 80 MB），先保存到设备或录短一点再上传'));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const q = 'name=' + encodeURIComponent(meta.name || '录屏') + '&dur=' + encodeURIComponent(meta.dur || 0) + '&mime=' + encodeURIComponent(meta.mime || blob.type || '');
      xhr.open('POST', base + '/api/recordings/upload?' + q, true);
      xhr.setRequestHeader('Content-Type', 'text/plain');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.max(0, Math.min(1, e.loaded / e.total))); };
      xhr.onload = () => {
        let j = null;
        try { j = JSON.parse(xhr.responseText || '{}'); } catch (e) { }
        if (xhr.status === 200 && j && j.ok && j.rec) resolve(j.rec);
        else reject(new Error((j && j.error) || ('上传失败（HTTP ' + xhr.status + '）')));
      };
      xhr.onerror = () => reject(new Error('连不上服务器，检查一下网络'));
      xhr.ontimeout = () => reject(new Error('上传超时，网速太慢或录像太大'));
      xhr.timeout = 180000;
      const head = new Blob(['OPMCT' + tok + '\n']);
      xhr.send(new Blob([head, blob]));
    });
  },
  remove(id) {
    return fetch(this.base() + '/api/recordings/delete', {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ _t: this.token(), id: id })
    }).then((r) => this.parse(r));
  },
  async saveFile(rec, fmt) {
    const url = this.streamUrl(rec, fmt) + (this.token() ? ((this.streamUrl(rec, fmt).indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(this.token())) : '');
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) { const j = await this.parse(r).catch((e) => { throw e; }); throw new Error(j.error || ('HTTP ' + r.status)); }
    const blob = await r.blob();
    const name = this.fileFor(rec, fmt);
    try {
      if (navigator.canShare) {
        const file = new File([blob], name, { type: fmt === 'mp3' ? 'audio/mpeg' : (fmt === 'mp4' ? 'video/mp4' : 'video/webm') });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'share'; }
      }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    try {
      const a = document.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(u); } catch (e) { } }, 30000);
      return 'download';
    } catch (e) { return false; }
  },
  async copy(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) { }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  },
};

// ---- 录屏这一页 ----
class RecordScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '快捷录屏'); this.parent = parent;
    // 不暂停世界：面板后面照常跑，录像才有真实画面
    this.pauses = false; this.titleY = 10;
    this.note = ''; this.noteColor = '#80FF80'; this.busy = false; this.confirmDel = false; this.dur = 0; this.progress = 0;
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2;
    const live = ScreenRec.recording(), paused = ScreenRec.paused();
    const has = !!ScreenRec.url && !ScreenRec.active();
    const cloud = ScreenRec.cloud && ScreenRec.cloud.id ? ScreenRec.cloud : null;
    this.widgets = [];
    if (live || paused) {
      const y = u.h - 62;
      this.noteY = u.h - 84;
      this.widgets.push({ x: cx - 148, y, w: 96, h: 22, gold: !paused, label: paused ? '继续录屏' : '暂停录屏', tip: [paused ? '接着往下录' : '先停一下，这段不进录像；回来点「继续录屏」'], onClick: () => this.togglePause() });
      this.widgets.push({ x: cx - 48, y, w: 96, h: 22, gold: paused, label: () => (this.busy ? '正在保存…' : '保存录屏'), enabled: !this.busy, tip: ['停止录制并保存这一段'], onClick: () => this.saveNow() });
      this.widgets.push({ x: cx + 52, y, w: 96, h: 22, label: () => (this.confirmDel ? '确定删除？' : '删除录屏'), color: this.confirmDel ? '#FF6060' : undefined, enabled: !this.busy, tip: ['这段永久删掉，找不回来'], onClick: () => this.deleteNow() });
      this.widgets.push({ x: cx - 100, y: y + 30, w: 200, h: 20, label: '返回游戏（继续录）', onClick: () => this.back() });
    } else if (has) {
      this.noteY = u.h - 110;
      const y1 = u.h - 88, y2 = u.h - 58;
      const upLabel = () => (this.busy ? ('正在上传 ' + Math.round(this.progress * 100) + '%') : '上传云端');
      const bw = 70, gap = 4, x0 = Math.floor(cx - (bw * 4 + gap * 3) / 2);
      this.widgets.push({ x: x0, y: y1, w: bw, h: 22, gold: true, label: '剪辑视频', enabled: !this.busy, tip: ['打开录屏剪辑：裁剪、文字、贴纸、音乐、封面、导出 MP4 发 B站', '还有 AI 智能剪辑 / 生成标题和封面（签到领积分）'], onClick: () => this.openEditor() });
      this.widgets.push({ x: x0 + bw + gap, y: y1, w: bw, h: 22, label: '保存到设备', enabled: !this.busy, tip: ['把刚才录的存下来（手机可以直接存相册 / 发给朋友）'], onClick: () => this.saveNow() });
      this.widgets.push({ x: x0 + 2 * (bw + gap), y: y1, w: bw, h: 22, label: upLabel, enabled: !this.busy, tip: ['上传到云端保留 7 天，到期自动删除', '云端录像可以下载 MP4 视频和 MP3 声音'], onClick: () => this.uploadNow() });
      this.widgets.push({ x: x0 + 3 * (bw + gap), y: y1, w: bw, h: 22, label: '云端录像', enabled: !this.busy, tip: ['查看我上传到云端的录像（保留 7 天）'], onClick: () => this.openCloud() });
      if (cloud) {
        const bw = 66, gap = 4, x0 = Math.floor(cx - (bw * 4 + gap * 3) / 2);
        this.widgets.push({ x: x0, y: y2, w: bw, h: 20, label: () => (this.busy === '云MP4' ? '…' : '下载视频'), enabled: !this.busy, tip: ['从云端下载 MP4 视频（原文件已是 MP4 就直接下载）'], onClick: () => this.downloadCloud(cloud, 'mp4') });
        this.widgets.push({ x: x0 + bw + gap, y: y2, w: bw, h: 20, label: () => (this.busy === '云MP3' ? '…' : '下载 MP3'), enabled: !this.busy, tip: ['从云端提取声音，下载 MP3'], onClick: () => this.downloadCloud(cloud, 'mp3') });
        this.widgets.push({ x: x0 + 2 * (bw + gap), y: y2, w: bw, h: 20, label: '删除录屏', color: this.confirmDel ? '#FF6060' : undefined, enabled: !this.busy, tip: ['永久删除本地这段录像（云端的不受影响）'], onClick: () => this.deleteNow() });
        this.widgets.push({ x: x0 + 3 * (bw + gap), y: y2, w: bw, h: 20, label: '返回', enabled: !this.busy, onClick: () => this.back() });
      } else {
        this.widgets.push({ x: cx - 100, y: y2, w: 96, h: 20, label: () => (this.confirmDel ? '确定删除？' : '删除录屏'), color: this.confirmDel ? '#FF6060' : undefined, enabled: !this.busy, tip: ['永久删除刚才录的，找不回来'], onClick: () => this.deleteNow() });
        this.widgets.push({ x: cx + 4, y: y2, w: 96, h: 20, label: '返回', enabled: !this.busy, onClick: () => this.back() });
      }
    } else {
      const y = u.h - 62;
      this.noteY = u.h - 84;
      this.widgets.push({ x: cx - 100, y, w: 200, h: 22, gold: true, label: '开始录屏', tip: ['点了就开始录游戏画面和游戏声音', '画面里不会出现任何录屏软件的弹窗 / 悬浮球'], onClick: () => this.start() });
      this.widgets.push({ x: cx - 100, y: y + 30, w: 200, h: 20, label: '返回', onClick: () => this.back() });
    }
  }
  back() { const g = this.game; if (this.parent) g.ui.open(this.parent); else g.ui.close(); }
  onEsc() { this.back(); }
  openCloud() { this.game.ui.open(new CloudRecordsScreen(this.game, this)); }
  openEditor() {
    if (!ScreenRec.blob) { this.note = '没有可剪辑的录像'; this.noteColor = '#FF6060'; this.layout(); return; }
    try {
      if (typeof VideoEdit === 'undefined') throw new Error('剪辑模块还没有加载，请刷新页面');
      VideoEdit.openBlob(ScreenRec.blob, { game: this.game, parent: this, name: ScreenRec.fileName(ScreenRec.ext).replace(/\.[^.]+$/, ''), duration: this.dur || ScreenRec.elapsed() || 0 });
    } catch (e) { this.note = '打开剪辑失败：' + (e && e.message || e); this.noteColor = '#FF6060'; this.layout(); }
  }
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
  async uploadNow() {
    if (this.busy) return;
    const self = this;
    if (!ScreenRec.blob) { this.note = '没有可上传的录像'; this.noteColor = '#FF6060'; this.layout(); return; }
    if (!RecCloud.token()) { this.note = '先在「皮肤与装饰」里填玩家名，才能上传云端录像'; this.noteColor = '#FF6060'; this.layout(); return; }
    if (ScreenRec.blob.size > RecCloud.maxBytes) { this.note = '录像太大了（' + RecCloud.fmtSize(ScreenRec.blob.size) + '，最多 80 MB），先保存到设备或录短一点'; this.noteColor = '#FFFF55'; this.layout(); return; }
    this.busy = true; this.progress = 0;
    this.note = '正在上传云端…'; this.noteColor = '#A0A0A0';
    this.layout();
    try {
      const rec = await RecCloud.upload(ScreenRec.blob, { name: ScreenRec.fileName(ScreenRec.ext), dur: this.dur || 0, mime: ScreenRec.mime || ScreenRec.blob.type }, (p) => {
        self.progress = p;
        self.note = '正在上传云端 ' + Math.round(p * 100) + '%';
        if (self.game.ui.screen === self) self.layout();
      });
      ScreenRec.cloud = rec;
      this.note = '已上传云端，保留 7 天（' + RecCloud.expireText(rec.expiresAt) + '）：可下载 MP4 和 MP3';
      this.noteColor = '#80FF80';
    } catch (e) {
      this.note = '上传失败：' + (e && e.message || e);
      this.noteColor = '#FF5555';
    }
    this.busy = false; this.progress = 0;
    this.layout();
  }
  async downloadCloud(rec, fmt) {
    if (this.busy) return;
    this.busy = fmt === 'mp3' ? '云MP3' : '云MP4';
    this.note = fmt === 'mp3' ? '正在从云端提取 MP3…' : '正在从云端下载 MP4…';
    this.noteColor = '#A0A0A0'; this.layout();
    try {
      const r = await RecCloud.saveFile(rec, fmt);
      if (r === 'share') { this.note = '已交给系统：选保存或分享'; this.noteColor = '#80FF80'; }
      else if (r === 'download') { this.note = '已下载 ' + fmt.toUpperCase() + ' 到这台设备'; this.noteColor = '#80FF80'; }
      else if (r === 'cancel') { this.note = '取消了下载'; this.noteColor = '#FFFF55'; }
      else { this.note = '下载失败，换 Chrome / Edge 再试'; this.noteColor = '#FF5555'; }
    } catch (e) {
      this.note = '下载失败：' + (e && e.message || e);
      this.noteColor = '#FF5555';
    }
    this.busy = false; this.layout();
  }
  async deleteNow() {
    if (this.busy) return;
    if (!this.confirmDel) { this.confirmDel = true; this.note = '再点一次「确定删除？」就永久删掉本地这段（云端的不受影响）'; this.noteColor = '#FFAA00'; this.layout(); return; }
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
    const cloud = ScreenRec.cloud && ScreenRec.cloud.id ? ScreenRec.cloud : null;
    Font.center(c, '游戏自己录，画面里不会冒出录屏软件的弹窗', cx, 34, '#A0A0A0');
    if (live || paused) {
      const t = ScreenRec.clock(ScreenRec.elapsed());
      c.fillStyle = paused ? '#FFC94A' : '#C81E1E'; c.beginPath(); c.arc(cx - 52, 58, 5, 0, Math.PI * 2); c.fill();
      Font.draw(c, (paused ? '已暂停  ' : '录制中  ') + t, cx - 40, 52, '#FFFFFF');
      Font.center(c, paused ? '暂停的这段时间不会进录像，点「继续录屏」接着录' : '返回游戏后继续录；回来点「保存录屏」才会变成文件', cx, 74, '#A0A0A0');
      Font.center(c, '录像 ' + ScreenRec.rw + '×' + ScreenRec.rh + ' · ' + Math.round(ScreenRec.fps / (ScreenRec.step || 1)) + ' 帧 · 大约 ' + Math.max(1, Math.round(ScreenRec.elapsed() / 8)) + ' MB', cx, 88, '#808080');
    } else if (ScreenRec.url) {
      Font.center(c, '已经录好一段：' + ScreenRec.clock(this.dur || 0) + ' · ' + (ScreenRec.size / 1048576).toFixed(1) + ' MB · ' + String(ScreenRec.ext || '').toUpperCase(), cx, 56, '#55FF55');
      Font.center(c, '点「剪辑视频」裁剪/加文字贴纸音乐/封面并导出 MP4 发 B站；也可上传云端保留 7 天', cx, 72, '#A0A0A0');
      if (cloud) {
        const exp = RecCloud.expireText(cloud.expiresAt);
        Font.center(c, '云端：' + exp + '到期 · ' + RecCloud.fmtSize(cloud.size) + ' · 可直接下载 MP4 / MP3', cx, 88, exp === '已过期' ? '#FF9090' : '#7FD8FF');
      }
      if (this.busy && this.progress > 0) {
        const bw = Math.min(240, ui.w - 80), bx = cx - bw / 2, by = 102;
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(bx, by, bw, 6);
        c.fillStyle = '#4CA8FF'; c.fillRect(bx, by, bw * this.progress, 6);
      }
    } else {
      Font.center(c, '点了「开始录屏」就开始录这块屏幕上的游戏画面', cx, 56, '#FFFFFF');
      Font.center(c, '录的时候可以随时「暂停录屏」，暂停的那段不会进文件', cx, 72, '#A0A0A0');
      Font.center(c, '录屏可保存到设备，也可上传云端保留 7 天（可下载 MP4 / MP3）', cx, 88, '#808080');
    }
    if (ScreenRec.err) Font.center(c, '录屏出错了：' + ScreenRec.err, cx, 112, '#FF6060');
    if (this.note) Font.center(c, fitText(this.note, ui.w - 8), cx, this.noteY || (ui.h - 84), this.noteColor);
  }
}

// ---- 云端录像列表：保留 7 天，可下载 MP4 / MP3、复制链接、删除 ----
class CloudRecordsScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '云端录像'); this.parent = parent;
    this.pauses = false; this.titleY = 10;
    this.list = null; this.note = '正在读取云端录像…'; this.noteColor = '#A0A0A0';
    this.busy = ''; this.confirmDel = ''; this.scrollY = 0; this.maxScroll = 0; this.press = null; this.t0 = performance.now();
    this.layout();
    this.load();
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 24, 440);
    this.area = { x: Math.floor(cx - W / 2), y: 40, w: W, h: Math.max(60, u.h - 40 - 48) };
    this.rows = (this.list || []).map((rec) => ({ rec: rec, h: 46 }));
    this.contentH = 4 + this.rows.reduce((n, r) => n + r.h + 4, 0);
    this.maxScroll = Math.max(0, this.contentH - this.area.h);
    this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY));
    this.widgets = [
      { x: cx - 104, y: u.h - 28, w: 100, h: 20, label: '刷新', onClick: () => this.load() },
      { x: cx + 4, y: u.h - 28, w: 100, h: 20, label: '返回', onClick: () => this.back() }
    ];
  }
  load() {
    const self = this;
    this.note = '正在读取云端录像…'; this.noteColor = '#A0A0A0';
    if (this.game.ui.screen === this) this.layout();
    return RecCloud.list().then((r) => {
      self.list = r.recordings || [];
      self.t0 = performance.now(); self.scrollY = 0;
      self.note = self.list.length ? '' : '云端还没有录像：录完点「上传云端」，会在这里保留 7 天';
      self.noteColor = '#A0A0A0';
      if (self.game.ui.screen === self) self.layout();
    }, (e) => {
      self.list = [];
      self.note = '读取失败：' + (e && e.message || e);
      self.noteColor = '#FF6060';
      if (self.game.ui.screen === self) self.layout();
    });
  }
  back() { const g = this.game; if (this.parent) g.ui.open(this.parent); else g.ui.close(); }
  onEsc() { this.back(); }
  inArea(mx, my) { const a = this.area; return mx >= a.x - 4 && mx < a.x + a.w + 8 && my >= a.y && my < a.y + a.h; }
  touchHold() { this.halted = Math.abs(this.scrollV || 0) > 60; this.scrollV = 0; }
  scrollPx(d) { this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY - d)); }
  scrollRelease() { }
  wheel(ui, dy) { this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY + (Math.abs(dy) < 4 ? Math.sign(dy) * 30 : dy))); }
  mouseDown(ui, mx, my, b) {
    if (b === 0 && this.inArea(mx, my)) {
      this.press = { y: my, ly: my, moved: false };
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  mouseMove(ui, mx, my) {
    const p = this.press;
    if (p && ui.mouse.down) {
      if (!p.moved && Math.abs(my - p.y) > 3) { p.moved = true; p.ly = p.y; }
      if (p.moved) { this.scrollPx(p.ly - my); p.ly = my; }
      return;
    }
    super.mouseMove(ui, mx, my);
  }
  mouseUp(ui, mx, my) {
    const p = this.press; this.press = null;
    if (p && !p.moved && this.inArea(mx, my)) {
      const ly = my - this.area.y - 4 + this.scrollY, idx = Math.floor(ly / 50);
      if (idx >= 0 && idx < this.rows.length && ly - idx * 50 < this.rows[idx].h) this.clickRow(this.rows[idx].rec, mx, ly - idx * 50);
    }
    super.mouseUp(ui, mx, my);
  }
  btns(rec, rowY) {
    const a = this.area, n = 5, gap = 3, bw = Math.min(38, Math.floor((a.w - 12 - gap * (n - 1)) / n));
    const x0 = a.x + a.w - 6 - (bw * n + gap * (n - 1)), by = rowY + Math.floor((46 - 18) / 2);
    return [
      { x: x0, y: by, w: bw, h: 18, gold: true, label: () => (this.busy === rec.id + ':edit' ? '…' : '剪辑'), enabled: !this.busy, act: () => (typeof VideoEdit !== 'undefined' ? VideoEdit.openFromCloud(rec, this) : null) },
      { x: x0 + (bw + gap), y: by, w: bw, h: 18, label: () => (this.busy === rec.id + ':mp4' ? '…' : 'MP4'), enabled: !this.busy, act: () => this.download(rec, 'mp4') },
      { x: x0 + 2 * (bw + gap), y: by, w: bw, h: 18, label: () => (this.busy === rec.id + ':mp3' ? '…' : 'MP3'), enabled: !this.busy, act: () => this.download(rec, 'mp3') },
      { x: x0 + 3 * (bw + gap), y: by, w: bw, h: 18, label: '链接', enabled: !this.busy, act: () => this.copyLink(rec) },
      { x: x0 + 4 * (bw + gap), y: by, w: bw, h: 18, label: () => (this.confirmDel === rec.id ? '确定?' : '删除'), color: this.confirmDel === rec.id ? '#FF6060' : undefined, enabled: !this.busy, act: () => this.del(rec) }
    ];
  }
  clickRow(rec, mx, ry) {
    if (this.busy) return;
    const a = this.area, n = 5, gap = 3, bw = Math.min(38, Math.floor((a.w - 12 - gap * (n - 1)) / n));
    const x0 = a.x + a.w - 6 - (bw * n + gap * (n - 1)), y0 = 14;
    const acts = [() => (typeof VideoEdit !== 'undefined' ? VideoEdit.openFromCloud(rec, this) : null), () => this.download(rec, 'mp4'), () => this.download(rec, 'mp3'), () => this.copyLink(rec), () => this.del(rec)];
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (bw + gap);
      if (mx >= x && mx < x + bw && ry >= y0 && ry < y0 + 18) { Sound.init(); Sound.click(); acts[i](); return; }
    }
  }
  async download(rec, fmt) {
    if (this.busy) return;
    this.busy = rec.id + ':' + fmt; this.confirmDel = '';
    this.note = fmt === 'mp3' ? '正在从云端提取 MP3…（需要几秒）' : '正在从云端准备 MP4…（原文件不是 MP4 时会转换）';
    this.noteColor = '#A0A0A0'; if (this.game.ui.screen === this) this.layout();
    try {
      const r = await RecCloud.saveFile(rec, fmt);
      if (r === 'share') { this.note = '已交给系统：选保存或分享'; this.noteColor = '#80FF80'; }
      else if (r === 'download') { this.note = '已下载 ' + fmt.toUpperCase() + ' 到这台设备'; this.noteColor = '#80FF80'; }
      else if (r === 'cancel') { this.note = '取消了下载（云端录像还在）'; this.noteColor = '#FFFF55'; }
      else { this.note = '下载失败，换 Chrome / Edge 再试'; this.noteColor = '#FF5555'; }
    } catch (e) {
      this.note = '下载失败：' + (e && e.message || e);
      this.noteColor = '#FF5555';
    }
    this.busy = ''; if (this.game.ui.screen === this) this.layout();
  }
  async copyLink(rec) {
    const link = RecCloud.link(rec, 'mp4');
    const ok = await RecCloud.copy(link);
    this.note = ok ? ('已复制 MP4 下载链接（7 天内有效）：' + link) : ('复制失败，链接：' + link);
    this.noteColor = ok ? '#80FF80' : '#FFFF55';
    if (this.game.ui.screen === this) this.layout();
  }
  async del(rec) {
    if (this.busy) return;
    if (this.confirmDel !== rec.id) { this.confirmDel = rec.id; this.note = '再点一次「确定?」删除这条云端录像（找不回来）'; this.noteColor = '#FFAA00'; if (this.game.ui.screen === this) this.layout(); return; }
    this.confirmDel = ''; this.busy = rec.id + ':del';
    try {
      await RecCloud.remove(rec.id);
      this.list = (this.list || []).filter((x) => x.id !== rec.id);
      this.note = '已删除云端录像'; this.noteColor = '#FF8080';
    } catch (e) { this.note = '删除失败：' + (e && e.message || e); this.noteColor = '#FF5555'; }
    this.busy = ''; if (this.game.ui.screen === this) this.layout();
  }
  drawRow(rec, y) {
    const ui = this.game.ui, c = ui.ctx, a = this.area, x = a.x, W = a.w;
    const hov = ui.mouse && ui.mouse.x >= x && ui.mouse.x < x + W && ui.mouse.y >= Math.max(a.y, y) && ui.mouse.y < Math.min(a.y + a.h, y + 46);
    c.fillStyle = hov ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.42)';
    c.fillRect(x, y, W, 46);
    c.fillStyle = hov ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.13)';
    if (typeof modFrame === 'function') modFrame(c, x, y, W, 46); else { c.strokeStyle = c.fillStyle; c.strokeRect(x + 0.5, y + 0.5, W - 1, 45); }
    const bs = this.btns(rec, y);
    const tw = Math.max(60, (bs.length ? bs[0].x : x + W) - x - 14);
    Font.draw(c, fitText(rec.name || 'TinyMC 录屏', tw), x + 8, y + 7, '#FFFFFF');
    Font.draw(c, fitText(RecCloud.fmtDate(rec.createdAt) + ' · ' + (rec.dur ? ScreenRec.clock(rec.dur) + ' · ' : '') + RecCloud.fmtSize(rec.size), tw), x + 8, y + 19, '#A8A8A8');
    const exp = RecCloud.expireText(rec.expiresAt);
    Font.draw(c, fitText(exp + '到期 · 可下 MP4 / MP3', tw), x + 8, y + 31, exp === '已过期' ? '#FF8080' : '#7FD8FF');
    for (const b of bs) ui.button(b);
  }
  drawList(ui) {
    const c = ui.ctx, a = this.area;
    ui.listBackground ? ui.listBackground(a.y, a.y + a.h) : (c.fillStyle = 'rgba(0,0,0,0.25)', c.fillRect(a.x, a.y, a.w, a.h));
    c.save(); c.beginPath(); c.rect(0, a.y, ui.w, a.h); c.clip();
    const oy = Math.round(this.scrollY * ui.scale) / ui.scale;
    this.rows.forEach((r, i) => {
      const y = a.y + 4 + i * 50 - oy;
      if (y + 46 < a.y || y > a.y + a.h) return;
      this.drawRow(r.rec, y);
    });
    c.restore();
    if (this.maxScroll > 0) {
      const h = a.h - 4, bh = Math.max(16, Math.round(h * a.h / this.contentH)), f = clamp ? clamp(this.scrollY / this.maxScroll, 0, 1) : this.scrollY / this.maxScroll;
      const bx = a.x + a.w + 4, by = a.y + 2 + Math.round((h - bh) * f);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(bx, a.y + 2, 3, h);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(bx, by, 3, bh);
    }
  }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    Font.center(c, '云端录像保留 7 天 · 点「剪辑」可继续编辑导出 MP4 · 每条都能下 MP4 和 MP3', cx, 23, '#A0A0A0');
    if (!this.list) {
      Font.center(c, '正在读取云端录像…', cx, this.area.y + 24, '#A0A0A0');
    } else {
      this.drawList(ui);
      if (!this.list.length && !this.note) Font.center(c, '云端还没有录像：录完点「上传云端」，会在这里保留 7 天', cx, this.area.y + 24, '#A0A0A0');
    }
    if (this.note) Font.center(c, fitText(this.note, ui.w - 8), cx, ui.h - 42, this.noteColor);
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
