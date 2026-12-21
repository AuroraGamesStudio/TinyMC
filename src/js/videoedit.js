'use strict';
// ---------------------------------------------------------------------------
// 录屏剪辑（剪映 / 必剪风格）：裁剪分割、速度、滤镜、文字、贴纸、内置 BGM/上传音乐、
// 封面合成、标题/简介/标签、导出 MP4（可直接发 B站）、上传云端；
// AI 智能剪辑 / AI 生成标题和封面（走服务器上的 DeepSeek API），积分每日签到领取。
// ---------------------------------------------------------------------------
const VEFilters = [
  { id: 'none', name: '原图', css: 'none' },
  { id: 'vivid', name: '鲜明', css: 'saturate(1.35) contrast(1.08) brightness(1.03)' },
  { id: 'warm', name: '暖阳', css: 'sepia(0.22) saturate(1.25) contrast(1.03) brightness(1.04)' },
  { id: 'cool', name: '冷调', css: 'hue-rotate(-12deg) saturate(1.15) contrast(1.05) brightness(1.02)' },
  { id: 'bw', name: '黑白', css: 'grayscale(1) contrast(1.12)' },
  { id: 'film', name: '胶片', css: 'sepia(0.18) contrast(1.12) saturate(0.88) brightness(1.02)' },
  { id: 'cyber', name: '赛博', css: 'saturate(1.6) contrast(1.15) hue-rotate(12deg)' },
  { id: 'pop', name: '高饱和', css: 'saturate(1.8) contrast(1.12) brightness(1.04)' }
];
const VEColorFilters = {
  none: ['#26344f', '#3c557f'], vivid: ['#1f6f5c', '#35b58b'], warm: ['#7a4a1f', '#d38a36'], cool: ['#1f4a78', '#3b8fd4'],
  bw: ['#333333', '#777777'], film: ['#5a452c', '#a88456'], cyber: ['#4a1f78', '#b23bd4'], pop: ['#8a1f5a', '#ef4f9a']
};
const VECoverThemes = {
  neon: { name: '霓虹赛博', c1: '#00e5ff', c2: '#ff2bd6', accent: '#00f0ff', sub: '#ffe95c', dark: 'rgba(6,10,30,' },
  fire: { name: '烈焰高燃', c1: '#ff9d00', c2: '#ff2d2d', accent: '#ffcc33', sub: '#fff2c2', dark: 'rgba(30,4,0,' },
  ice: { name: '冰蓝清爽', c1: '#42c6ff', c2: '#8a7dff', accent: '#7fe7ff', sub: '#e8fbff', dark: 'rgba(4,18,38,' },
  gold: { name: '黄金传说', c1: '#ffe066', c2: '#ff9f1c', accent: '#ffd23f', sub: '#fff6cc', dark: 'rgba(26,15,0,' },
  pink: { name: '元气粉', c1: '#ff7eb3', c2: '#ff4d94', accent: '#ffb3d1', sub: '#fff0f6', dark: 'rgba(34,4,20,' },
  tech: { name: '科技蓝', c1: '#35a7ff', c2: '#3d5afe', accent: '#6fd6ff', sub: '#d9ecff', dark: 'rgba(3,12,32,' }
};
const VEBgmPresets = {
  upbeat: { name: '轻快卡点', bpm: 120, root: 60, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], style: 'arp', drums: 1 },
  epic: { name: '高燃战歌', bpm: 92, root: 57, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], style: 'epic', drums: 2 },
  chill: { name: '慵懒下午', bpm: 84, root: 60, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], style: 'chill', drums: 1 },
  funny: { name: '搞笑整活', bpm: 136, root: 60, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], style: 'funny', drums: 2 },
  calm: { name: '治愈安静', bpm: 72, root: 62, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], style: 'calm', drums: 0 }
};
const VE_SIGN_REWARD = 20, VE_COST_PLAN = 10, VE_COST_META = 5, VE_COST_AE = 10;
const VEEffects = [
  { id: 'zoom', name: '冲击缩放', def: 0.5, max: 1.2, step: 0.05, desc: '焦点瞬间放大' },
  { id: 'shake', name: '镜头震动', def: 0.6, max: 1.5, step: 0.05, desc: '手持抖动冲击' },
  { id: 'rotate', name: '旋转', def: 5, max: 20, step: 0.5, desc: '旋转倾斜画面' },
  { id: 'flash', name: '闪白', def: 0.65, max: 1, step: 0.05, desc: '瞬间闪白转场' },
  { id: 'rgb', name: 'RGB 色散', def: 0.6, max: 1.5, step: 0.05, desc: '红蓝通道错位' },
  { id: 'glitch', name: '故障错位', def: 0.6, max: 1.5, step: 0.05, desc: '横向切片故障' },
  { id: 'scanlines', name: '扫描线', def: 0.45, max: 1, step: 0.05, desc: 'CRT 扫描线' },
  { id: 'vignette', name: '电影暗角', def: 0.55, max: 1, step: 0.05, desc: '四周压暗聚焦中心' },
  { id: 'grain', name: '胶片颗粒', def: 0.45, max: 1, step: 0.05, desc: '复古胶片噪点' },
  { id: 'bars', name: '电影黑边', def: 0.18, max: 0.3, step: 0.01, desc: '上下黑边遮幅' },
  { id: 'speedlines', name: '速度线', def: 0.65, max: 1.2, step: 0.05, desc: '漫画放射速度线' },
  { id: 'blur', name: '画面模糊', def: 0.45, max: 1.5, step: 0.05, desc: '动态模糊' }
];
const VEMIME = (() => { try { return ScreenRec.pickMime(); } catch (e) { return ''; } })();

const EditApi = {
  base() { try { return RecCloud.base(); } catch (e) { return ''; } },
  token() { try { return RecCloud.token(); } catch (e) { return ''; } },
  parse(r) {
    return r.text().then(t => {
      let j = null; try { j = JSON.parse(t); } catch (e) { }
      if (!j) j = { error: 'HTTP ' + r.status };
      if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
      return j;
    }, () => { throw new Error('连不上服务器，检查一下网络'); });
  },
  status() {
    const tok = this.token(), base = this.base();
    if (!tok) return Promise.reject(new Error('请先在「皮肤与装饰」里设置玩家名'));
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    return fetch(base + '/api/credits/status?t=' + encodeURIComponent(tok), { cache: 'no-store' }).then(r => this.parse(r));
  },
  signin() {
    const tok = this.token(), base = this.base();
    if (!tok) return Promise.reject(new Error('请先在「皮肤与装饰」里设置玩家名'));
    return fetch(base + '/api/credits/signin', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ _t: tok }) }).then(r => this.parse(r));
  },
  aiEdit(payload) {
    const tok = this.token(), base = this.base();
    if (!tok) return Promise.reject(new Error('请先在「皮肤与装饰」里设置玩家名'));
    return fetch(base + '/api/ai/edit', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ _t: tok }, payload || {})) }).then(r => this.parse(r));
  },
  convertMp4(blob, meta, onUpload, onTranscode) {
    const tok = this.token(), base = this.base();
    if (!tok) return Promise.reject(new Error('请先在「皮肤与装饰」里设置玩家名'));
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const q = 'name=' + encodeURIComponent((meta && meta.name) || 'TinyMC 剪辑') + '&dur=' + encodeURIComponent((meta && meta.dur) || 0);
      xhr.open('POST', base + '/api/recordings/convert?' + q, true);
      xhr.setRequestHeader('Content-Type', 'text/plain');
      xhr.responseType = 'blob';
      xhr.upload.onprogress = e => { if (e.lengthComputable && onUpload) onUpload(Math.max(0, Math.min(1, e.loaded / e.total))); };
      xhr.upload.onload = () => { if (onTranscode) onTranscode(); };
      xhr.onload = async () => {
        if (xhr.status === 200 && xhr.response && xhr.response.size > 100) { resolve(xhr.response); return; }
        let msg = '转码失败（HTTP ' + xhr.status + '）';
        try { const txt = await xhr.response.text(); const j = JSON.parse(txt); if (j && j.error) msg = j.error; } catch (e) { }
        reject(new Error(msg));
      };
      xhr.onerror = () => reject(new Error('连不上转码服务器'));
      xhr.ontimeout = () => reject(new Error('转码超时，视频太长或网络太慢'));
      xhr.timeout = 300000;
      const head = new Blob(['OPMCT' + tok + '\n']);
      xhr.send(new Blob([head, blob]));
    });
  },
  uploadCover(recId, blob) {
    const tok = this.token(), base = this.base();
    if (!tok || !recId || !blob) return Promise.reject(new Error('无法上传封面'));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', base + '/api/recordings/cover?id=' + encodeURIComponent(recId), true);
      xhr.setRequestHeader('Content-Type', 'text/plain');
      xhr.onload = () => {
        let j = null; try { j = JSON.parse(xhr.responseText || '{}'); } catch (e) { }
        if (xhr.status === 200 && j && j.ok) resolve(j); else reject(new Error((j && j.error) || ('HTTP ' + xhr.status)));
      };
      xhr.onerror = () => reject(new Error('封面连不上服务器'));
      xhr.timeout = 60000;
      xhr.ontimeout = () => reject(new Error('封面上传超时'));
      xhr.send(new Blob(['OPMCT' + tok + '\n', blob]));
    });
  },
  coverUrl(rec) {
    return this.base() + '/api/recordings/cover/' + encodeURIComponent(rec.id);
  }
};

function veUid() { return 'x' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }
function veClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function veRnd(seed) { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function veNum(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function veTime(s) {
  s = Math.max(0, Number(s) || 0);
  const m = Math.floor(s / 60), ss = Math.floor(s % 60), ds = Math.floor((s % 1) * 10);
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0') + '.' + ds;
}
function veTimeShort(s) {
  s = Math.max(0, Number(s) || 0);
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
function veFxSec(s) { s = Math.max(0, Number(s) || 0); return (Math.round(s * 100) / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + 's'; }
function veDownload(blob, name) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(u); } catch (e) { } }, 60000);
}
function veSafeName(s) { return String(s || 'TinyMC 剪辑').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 50) || 'TinyMC 剪辑'; }

// 内置 BGM 合成（离线渲染成 16 拍循环 buffer）
async function veMakeBgm(mood) {
  const preset = VEBgmPresets[mood] || VEBgmPresets.upbeat;
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AC || !OAC) throw new Error('浏览器不支持音频合成');
  const sr = 44100, beat = 60 / preset.bpm, bars = 4, beats = bars * 4, dur = beats * beat + 0.25;
  const off = new OAC(2, Math.ceil(sr * dur), sr);
  const master = off.createGain(); master.gain.value = 0.55; master.connect(off.destination);
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const mkNoise = () => { const b = off.createBuffer(1, Math.floor(sr * 0.25), sr); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const noiseBuf = mkNoise();
  function tone(t0, len, freq, type, vol, atk, rel, filt) {
    if (t0 < 0 || t0 >= dur) return;
    const o = off.createOscillator(), g = off.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(Math.max(20, freq), t0);
    let node = o;
    if (filt) { const f = off.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt; o.connect(f); node = f; }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.max(0.005, atk || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.03, len));
    node.connect(g); g.connect(master);
    o.start(t0); o.stop(Math.min(dur, t0 + len + 0.05));
  }
  function kick(t0, vol) {
    if (t0 >= dur) return;
    const o = off.createOscillator(), g = off.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(42, t0 + 0.16);
    g.gain.setValueAtTime(Math.max(0.0002, vol), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g); g.connect(master); o.start(t0); o.stop(Math.min(dur, t0 + 0.26));
  }
  function noise(t0, len, vol, hp) {
    if (t0 >= dur) return;
    const s = off.createBufferSource(); s.buffer = noiseBuf;
    const f = off.createBiquadFilter(); f.type = hp ? 'highpass' : 'bandpass'; f.frequency.value = hp || 1800;
    const g = off.createGain(); g.gain.setValueAtTime(Math.max(0.0002, vol), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(Math.min(dur, t0 + len + 0.02));
  }
  for (let bar = 0; bar < bars; bar++) {
    const ch = preset.chords[bar % preset.chords.length], b0 = bar * 4 * beat;
    if (preset.style === 'arp') {
      for (let i = 0; i < 8; i++) tone(b0 + i * beat / 2, beat * 0.42, midi(preset.root + ch[i % ch.length] + (i % 3 === 2 ? 12 : 0)), i % 2 ? 'triangle' : 'square', 0.16, 0.008, 0.12, 4200);
      for (let i = 0; i < 4; i++) { tone(b0 + i * beat, beat * 0.9, midi(preset.root - 12 + ch[0]), 'triangle', 0.28, 0.01, 0.25, 900); if (preset.drums) { kick(b0 + i * beat, i % 2 === 0 ? 0.6 : 0.38); noise(b0 + i * beat + beat / 2, 0.05, 0.10, 6000); } }
    } else if (preset.style === 'epic') {
      for (let i = 0; i < 4; i++) { tone(b0 + i * beat, beat * 1.7, midi(preset.root - 24 + ch[0]), 'sawtooth', 0.26, 0.03, 0.5, 420); if (i % 2 === 0) { tone(b0 + i * beat, beat * 0.8, midi(preset.root + ch[1]), 'sawtooth', 0.14, 0.02, 0.3, 1600); tone(b0 + i * beat, beat * 0.8, midi(preset.root + ch[2]), 'sawtooth', 0.12, 0.02, 0.3, 1600); } }
      for (let i = 0; i < 8; i++) tone(b0 + i * beat / 2, beat * 0.28, midi(preset.root + ch[(i + bar) % ch.length] + 12), 'square', 0.09, 0.008, 0.14, 3200);
      kick(b0, 0.7); kick(b0 + 2 * beat, 0.55); noise(b0 + beat, 0.12, 0.16, 1200); noise(b0 + 3 * beat, 0.12, 0.16, 1200);
    } else if (preset.style === 'chill') {
      for (const n of ch) tone(b0, beat * 3.9, midi(preset.root + n), 'sine', 0.075, 0.25, 0.7);
      for (let i = 0; i < 4; i++) if (i % 2 === 1) tone(b0 + i * beat + beat / 2, beat * 0.7, midi(preset.root + ch[i % ch.length] + 12), 'sine', 0.12, 0.02, 0.3);
      if (preset.drums) { kick(b0, 0.35); kick(b0 + 2 * beat, 0.3); noise(b0 + beat, 0.045, 0.07, 5500); noise(b0 + 3 * beat, 0.045, 0.06, 5500); }
    } else if (preset.style === 'funny') {
      const mel = [0, 4, 7, 12, 7, 4, 9, 7];
      for (let i = 0; i < 8; i++) tone(b0 + i * beat / 2, beat * 0.18, midi(preset.root + 12 + ch[0] + mel[i]), 'square', 0.12, 0.006, 0.08, 5000);
      for (let i = 0; i < 4; i++) { tone(b0 + i * beat, beat * 0.35, midi(preset.root - 12 + ch[0]), 'triangle', 0.26, 0.008, 0.12); noise(b0 + i * beat + beat / 2, 0.03, 0.12, 900); if (preset.drums) kick(b0 + i * beat, 0.36); }
    } else {
      for (const n of ch) tone(b0, beat * 3.95, midi(preset.root + n), 'sine', 0.07, 0.4, 0.8);
      for (let i = 0; i < 4; i++) if (i % 2 === 0) tone(b0 + i * beat + 0.05, beat * 1.4, midi(preset.root + ch[(i + bar) % ch.length] + 24), 'sine', 0.08, 0.02, 0.5);
    }
  }
  // 结尾轻微淡出，循环更顺
  const fade = off.createGain(); // (master 已直连，不改整体；此处留空)
  return off.startRendering();
}

class VideoEditHostScreen extends MenuScreen {
  constructor(game, opts) {
    super(game, '');
    this.opts = opts || {};
    this.pauses = true; this.blurBg = false; this.bgDim = 0;
    this.editor = null;
  }
  layout() { this.widgets = []; }
  draw(ui) { const c = ui.ctx; c.fillStyle = '#0c0e14'; c.fillRect(0, 0, ui.w, ui.h); }
  key() { return true; }
  onEsc() { if (this.editor) this.editor.requestClose(); }
  mouseDown() { }
  mouseUp() { }
  wheel() { }
}

const VideoEdit = {
  openBlob(blob, opts) {
    opts = opts || {};
    if (!blob || !blob.size) { try { alert('没有可剪辑的录像'); } catch (e) { } return null; }
    const g = opts.game || (typeof game !== 'undefined' ? game : null);
    const host = new VideoEditHostScreen(g, opts);
    if (VideoEdit.current && VideoEdit.current.destroy) { try { VideoEdit.current.destroy(true); } catch (e) { } }
    VideoEdit.current = new VideoEditor(host, blob, opts);
    if (g && g.ui) g.ui.open(host);
    return VideoEdit.current;
  },
  openFromCloud(rec, screen) {
    if (!rec || !rec.id) return;
    const self = this;
    if (screen && screen.busy) return;
    if (screen) {
      screen.busy = rec.id + ':edit'; screen.confirmDel = '';
      screen.note = '正在下载云端录像到本地剪辑…'; screen.noteColor = '#A0A0A0';
      if (screen.game && screen.game.ui.screen === screen) screen.layout();
    }
    const url = RecCloud.streamUrl(rec);
    fetch(url, { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(blob => {
      if (screen) { screen.busy = ''; screen.note = ''; screen.noteColor = '#A0A0A0'; if (screen.game && screen.game.ui.screen === screen) screen.layout(); }
      self.openBlob(blob, {
        game: screen ? screen.game : (typeof game !== 'undefined' ? game : null), parent: screen,
        name: rec.name || '云端录像', duration: rec.dur || 0, cloudSource: rec
      });
    }, e => {
      if (screen) {
        screen.busy = ''; screen.note = '下载云端录像失败：' + (e && e.message || e);
        screen.noteColor = '#FF6060';
        if (screen.game && screen.game.ui.screen === screen) screen.layout();
      }
    });
  }
};

class VideoEditor {
  constructor(host, blob, opts) {
    this.host = host; opts = opts || {};
    this.game = host.game || opts.game || null;
    this.blob = blob; this.opts = opts;
    this.srcName = String(opts.name || 'TinyMC 录屏').replace(/\.(mp4|webm)$/i, '');
    this.objUrl = URL.createObjectURL(blob);
    this.duration = Math.max(0.2, Number(opts.duration) || 0);
    this.srcW = 1920; this.srcH = 1080;
    this.state = {
      clips: [], texts: [], stickers: [], effects: [],
      music: { name: '', mood: '', buffer: null, volume: 0.22, enabled: false },
      title: '', desc: '', tags: '',
      cover: { time: 0, headline: '', subtitle: '', theme: 'neon', position: 'bottom' }
    };
    this.selectedClipId = null; this.selectedTextId = null; this.selectedStickerId = null; this.selectedEffectId = null;
    this.playhead = 0; this.playing = false; this.zoom = 1;
    this.quality = '1080';
    this.points = null; this.credits = null; this.creditsErr = '';
    this.aiBusy = false; this.signBusy = false; this.exporting = false; this._exportCancel = false;
    this.history = []; this.histIdx = -1;
    this.bgmCache = {};
    this.coverBlob = null; this.lastExport = null;
    this.tab = 'basic';
    this.closed = false; this._destroyed = false;
    this._coverTimer = 0; this._coverSeq = 0;
    this.init().catch(e => {
      try { if (this.loadingEl) this.loadingEl.textContent = '视频加载失败：' + (e && e.message || e); } catch (er) { }
      console.error('[VideoEditor] init', e);
    });
  }

  // ---------- DOM / CSS ----------
  injectCss() {
    if (document.getElementById('tme-style')) return;
    const st = document.createElement('style'); st.id = 'tme-style';
    st.textContent = `
.tme-root{position:fixed;inset:0;z-index:2147483000;background-color:#1a1a1a;background-image:linear-gradient(90deg,rgba(255,255,255,.028) 50%,transparent 50%),linear-gradient(rgba(0,0,0,.2) 50%,transparent 50%);background-size:8px 8px;color:#f2f2f2;font-family:"Courier New","Lucida Console","Microsoft YaHei","PingFang SC",monospace;font-size:13px;font-weight:700;display:flex;flex-direction:column;line-height:1.35;-webkit-user-select:none;user-select:none;overflow:hidden;text-shadow:1px 1px 0 #0d0d0d}
.tme-root *{box-sizing:border-box;border-radius:0!important}
.tme-root canvas{position:static!important;left:auto!important;top:auto!important;image-rendering:auto!important}
.tme-root input,.tme-root textarea{-webkit-user-select:text;user-select:text;text-shadow:none;font-weight:600}
.tme-head{height:46px;flex:0 0 46px;display:flex;align-items:center;gap:8px;padding:0 10px;background:#2b2b2b;border-bottom:3px solid #000;box-shadow:inset 0 2px 0 #555,inset 0 -2px 0 #171717}
.tme-title{font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:28vw;color:#fff;text-shadow:2px 2px 0 #3a3a3a}
.tme-title small{font-weight:400;color:#b9b9b9;font-size:11px;margin-left:6px}
.tme-head-right{margin-left:auto;display:flex;align-items:center;gap:6px}
.tme-btn{background:#777;color:#fff;border:2px solid #000;box-shadow:inset 2px 2px 0 #aaa,inset -2px -2px 0 #454545;padding:5px 10px;font-size:12px;cursor:pointer;white-space:nowrap;line-height:1.25;font-family:inherit;font-weight:700;min-height:28px;text-shadow:1px 1px 0 #2c2c2c}
.tme-btn:hover:not(:disabled){background:#8d8d8d;color:#ffffa0}
.tme-btn:active:not(:disabled){transform:translateY(1px);box-shadow:inset 2px 2px 0 #454545,inset -2px -2px 0 #aaa}
.tme-btn:disabled{opacity:.42;cursor:default}
.tme-btn.tme-primary{background:#c39123;box-shadow:inset 2px 2px 0 #ffe27a,inset -2px -2px 0 #785210;color:#fff;text-shadow:1px 1px 0 #4b3200}
.tme-btn.tme-primary:hover:not(:disabled){background:#d6a330;color:#fff}
.tme-btn.tme-ai{background:#2f789f;box-shadow:inset 2px 2px 0 #82d6f5,inset -2px -2px 0 #174862;color:#fff;text-shadow:1px 1px 0 #103245}
.tme-btn.tme-ai:hover:not(:disabled){background:#3a8db8;color:#fff}
.tme-btn.tme-danger{background:#8c3f3f;box-shadow:inset 2px 2px 0 #cf7b7b,inset -2px -2px 0 #4d1d1d;color:#fff;text-shadow:1px 1px 0 #3a1010}
.tme-credits{background:#262626;border:2px solid #000;box-shadow:inset 2px 2px 0 #555,inset -2px -2px 0 #111;color:#ffe08a;padding:5px 11px;font-size:12px;cursor:pointer;white-space:nowrap;min-height:28px;font-family:inherit;font-weight:700}
.tme-credits b{color:#ffd24a;font-size:13px}
.tme-body{flex:1;min-height:0;display:flex;flex-direction:column}
.tme-main{flex:1;min-height:0;display:flex;overflow:hidden}
.tme-stage{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 10px 4px;gap:6px;background:#111;box-shadow:inset 0 0 0 2px #000}
.tme-canvas-wrap{position:relative;width:100%;max-width:100%;aspect-ratio:16/9;max-height:calc(100% - 36px);background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center;border:2px solid #555;box-shadow:0 0 0 2px #000,inset 0 0 0 2px #000}
.tme-root .tme-preview{width:100%!important;height:100%!important;max-width:100%;max-height:100%;object-fit:contain;display:block;background:#000}
.tme-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.65);color:#e0e0e0;font-size:13px;text-align:center;padding:12px}
.tme-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;font-size:12px;color:#c8c8c8;width:100%}
.tme-controls .tme-time{font-variant-numeric:tabular-nums;color:#fff;min-width:96px;background:#111;border:2px solid #000;box-shadow:inset 1px 1px 0 #333;padding:3px 6px;text-align:center}
.tme-controls select,.tme-panel select,.tme-panel input[type=number],.tme-panel input[type=text],.tme-panel textarea,.tme-toolbar select{background:#111;color:#ededed;border:2px solid #000;box-shadow:inset 2px 2px 0 #050505,inset -1px -1px 0 #555;padding:4px 6px;font-size:12px;font-family:inherit;font-weight:600;outline:none;text-shadow:none}
.tme-panel select:focus,.tme-panel input:focus,.tme-panel textarea:focus,.tme-toolbar select:focus{border-color:#ffe066;box-shadow:inset 2px 2px 0 #050505,0 0 0 3px #000}
.tme-panel{width:302px;max-width:302px;min-width:0;flex:0 0 302px;background:#1e1e1e;border-left:3px solid #000;box-shadow:inset 2px 0 0 #444;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.tme-tabs{display:flex;gap:2px;padding:6px 6px 0;flex-wrap:nowrap;overflow-x:auto;background:#262626;border-bottom:3px solid #000}
.tme-tabs button{background:#666;border:2px solid #000;border-bottom:none;box-shadow:inset 1px 1px 0 #9a9a9a,inset -1px 0 0 #3d3d3d;color:#e8e8e8;padding:5px 8px 6px;font-size:12px;cursor:pointer;white-space:nowrap;font-family:inherit;font-weight:700;text-shadow:1px 1px 0 #2d2d2d}
.tme-tabs button.on{background:#c39123;box-shadow:inset 1px 1px 0 #ffe27a,inset -1px 0 0 #785210;color:#fff;text-shadow:1px 1px 0 #4b3200}
.tme-panel-body{flex:1;overflow-y:auto;overflow-x:hidden;padding:9px 10px 14px;min-height:0;min-width:0}
.tme-sec{display:none}.tme-sec.on{display:block}
.tme-sec h4{margin:0 0 6px;font-size:12px;color:#ffe066;font-weight:700;text-shadow:1px 1px 0 #3a2a00}
.tme-sec h4:not(:first-child){margin-top:11px}
.tme-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0}
.tme-row label{color:#c8c8c8;font-size:11px;white-space:nowrap}
.tme-chips{display:flex;gap:5px;flex-wrap:wrap}
.tme-chip{background:#6d6d6d;border:2px solid #000;box-shadow:inset 2px 2px 0 #9f9f9f,inset -2px -2px 0 #3f3f3f;color:#fff;padding:5px 8px;font-size:12px;cursor:pointer;font-family:inherit;font-weight:700;text-shadow:1px 1px 0 #2c2c2c}
.tme-chip:hover{background:#838383;color:#ffffa0}
.tme-chip.on{background:#c39123;box-shadow:inset 2px 2px 0 #ffe27a,inset -2px -2px 0 #785210;color:#fff;text-shadow:1px 1px 0 #4b3200}
.tme-flt-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.tme-flt{padding:7px 2px;font-size:11px}
.tme-hint{color:#b0b0b0;font-size:11px;line-height:1.5;margin-top:5px;text-shadow:none}
.tme-info{background:#111;border:2px solid #000;box-shadow:inset 2px 2px 0 #333,inset -1px -1px 0 #555;padding:7px 8px;color:#e0e0e0;font-size:12px;line-height:1.5;text-shadow:none}
.tme-panel textarea{width:100%;min-height:56px;resize:vertical;line-height:1.45}
.tme-panel input[type=text]{width:100%}
.tme-panel input[type=range]{accent-color:#d6a330;vertical-align:middle}
.tme-panel input[type=color]{width:34px;height:26px;padding:0;border:2px solid #000;background:#111}
.tme-field{display:flex;flex-direction:column;gap:3px;margin:6px 0}
.tme-field span{font-size:11px;color:#c8c8c8}
.tme-emoji-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.tme-emoji-grid button{background:#666;border:2px solid #000;box-shadow:inset 1px 1px 0 #999,inset -1px -1px 0 #3a3a3a;font-size:18px;padding:3px 0;cursor:pointer;line-height:1.2}
.tme-emoji-grid button:hover{background:#7e7e7e}
.tme-music-presets{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.tme-music-presets .tme-chip{padding:7px 4px;text-align:center}
.tme-root .tme-cover-canvas{width:100%!important;max-width:100%!important;height:auto!important;display:block;border:2px solid #000;box-shadow:0 0 0 2px #555;background:#000;margin-bottom:7px}
.tme-credits-box{display:flex;align-items:center;gap:10px;background:#151515;border:2px solid #000;box-shadow:inset 2px 2px 0 #665126,inset -2px -2px 0 #111;padding:10px 12px;margin-bottom:8px}
.tme-credits-num{font-size:26px;font-weight:800;color:#ffd24a;line-height:1;font-variant-numeric:tabular-nums;text-shadow:2px 2px 0 #5a3e00}
.tme-credits-box small{color:#d8c690;font-size:11px}
.tme-ai-status{font-size:12px;line-height:1.55;color:#d0d0d0;background:#111;border:2px solid #000;box-shadow:inset 2px 2px 0 #333;padding:7px 8px;margin-top:7px;white-space:pre-wrap;word-break:break-word;text-shadow:none}
.tme-ai-status.err{color:#ffaaaa;border-color:#000;box-shadow:inset 2px 2px 0 #6b2020}
.tme-ai-status.ok{color:#a8f0b8;box-shadow:inset 2px 2px 0 #23553a}
.tme-ai-status.busy{color:#ffe08a;box-shadow:inset 2px 2px 0 #5e4a20}
.tme-timeline-wrap{flex:0 0 auto;background:#181818;border-top:3px solid #000;box-shadow:inset 0 2px 0 #484848;display:flex;flex-direction:column;height:206px}
.tme-toolbar{height:32px;flex:0 0 32px;display:flex;align-items:center;gap:5px;padding:0 8px;overflow-x:auto;white-space:nowrap;border-bottom:2px solid #000;background:#2a2a2a;box-shadow:inset 0 -2px 0 #444}
.tme-toolbar .tme-btn{padding:3px 8px;min-height:24px;font-size:11px}
.tme-toolbar .tme-sep{width:2px;height:16px;background:#000;box-shadow:1px 0 0 #555;flex:0 0 2px;margin:0 2px}
.tme-toolbar select{padding:2px 4px;font-size:11px;min-height:24px}
.tme-timeline-scroll{flex:1;min-height:0;overflow-x:auto;overflow-y:hidden;position:relative;cursor:pointer;touch-action:pan-x;-webkit-overflow-scrolling:touch;background:#151515}
.tme-timeline{position:relative;height:100%;min-width:100%}
.tme-ruler{position:absolute;left:42px;right:0;top:0;height:16px;background:#242424;border-bottom:2px solid #000;pointer-events:none}
.tme-tick{position:absolute;top:0;height:16px;border-left:1px solid #666;padding-left:3px;font-size:9px;color:#c0c0c0;line-height:15px;white-space:nowrap;text-shadow:none}
.tme-track{position:absolute;left:0;right:0;height:28px;border-bottom:1px solid #333}
.tme-track-label{position:absolute;left:0;top:0;width:40px;height:100%;background:#2b2b2b;border-right:2px solid #000;box-shadow:inset -1px 0 0 #444;color:#e0e0e0;font-size:10px;display:flex;align-items:center;justify-content:center;z-index:3;pointer-events:none}
.tme-track-video{top:18px;height:30px}
.tme-track-text{top:50px;height:24px}.tme-track-sticker{top:76px;height:24px}.tme-track-fx{top:102px;height:24px}.tme-track-audio{top:128px;height:22px}
.tme-clips,.tme-texts,.tme-stickers,.tme-effects,.tme-audio{position:absolute;left:42px;top:0;height:100%;right:0}
.tme-clip{position:absolute;top:3px;height:24px;border:2px solid #000;box-shadow:inset 2px 2px 0 rgba(255,255,255,.28),inset -2px -2px 0 rgba(0,0,0,.35);background:var(--c1,#3b5b86);color:#fff;font-size:10px;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;cursor:pointer;touch-action:none;min-width:8px}
.tme-clip span{pointer-events:none;padding:0 8px;overflow:hidden;text-overflow:ellipsis;text-shadow:1px 1px 0 rgba(0,0,0,.8);font-weight:700}
.tme-clip.on{outline:2px solid #ffe066;outline-offset:-2px;z-index:2;box-shadow:inset 0 0 0 2px #ffe066}
.tme-trim{position:absolute;top:0;bottom:0;width:10px;cursor:ew-resize;touch-action:none;z-index:4}
.tme-trim:before{content:"";position:absolute;top:5px;bottom:5px;width:4px;background:#ffe066;border:1px solid #000;box-shadow:1px 1px 0 rgba(0,0,0,.5)}
.tme-trim-l{left:0}.tme-trim-l:before{left:2px}
.tme-trim-r{right:0}.tme-trim-r:before{right:2px}
.tme-block{position:absolute;top:3px;height:22px;font-size:10px;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;cursor:grab;touch-action:none;border:2px solid #000;box-shadow:inset 1px 1px 0 rgba(255,255,255,.25),inset -1px -1px 0 rgba(0,0,0,.35);padding:0 5px;min-width:10px;text-shadow:1px 1px 0 rgba(0,0,0,.7)}
.tme-text-block{background:#6b45a8;color:#f4ecff}
.tme-sticker-block{background:#b05a22;color:#fff4e0}
.tme-fx-block{background:#2b6b9e;color:#e4f6ff}
.tme-fx-block:before{content:"◆ ";color:#ffd95e;font-size:8px}
.tme-fx-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;margin-bottom:7px}
.tme-fx-grid .tme-chip{padding:5px 1px;text-align:center;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tme-fx-edit{transition:opacity .15s}
.tme-fx-edit .tme-info{margin-bottom:6px}
.tme-block.on{outline:2px solid #ffe066;outline-offset:-2px;z-index:2}
.tme-audio-block{position:absolute;top:3px;height:22px;left:0;right:0;background:#1f7764;color:#e3fff8;font-size:10px;display:flex;align-items:center;padding:0 8px;overflow:hidden;white-space:nowrap;pointer-events:none;border:2px solid #000;box-shadow:inset 1px 1px 0 rgba(255,255,255,.22);text-shadow:1px 1px 0 #0c332b}
.tme-playhead{position:absolute;top:0;bottom:0;width:2px;background:#ff5a5a;left:42px;pointer-events:none;z-index:6;box-shadow:1px 0 0 #5a0000}
.tme-playhead:before{content:"";position:absolute;left:-5px;top:0;border:5px solid transparent;border-top-color:#ff5a5a;border-bottom:none}
.tme-modal-wrap{position:absolute;inset:0;background:rgba(0,0,0,.72);z-index:30;display:flex;align-items:center;justify-content:center;padding:14px}
.tme-modal-wrap[hidden]{display:none}
.tme-modal{width:min(560px,96vw);max-height:90vh;background:#262626;border:3px solid #000;box-shadow:inset 2px 2px 0 #666,inset -2px -2px 0 #171717,0 12px 0 rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden}
.tme-modal-head{display:flex;align-items:center;padding:9px 12px;background:#343434;border-bottom:2px solid #000;box-shadow:inset 0 2px 0 #5a5a5a;font-weight:700;font-size:14px;color:#fff;text-shadow:2px 2px 0 #222}
.tme-modal-x{margin-left:auto;background:#777;border:2px solid #000;box-shadow:inset 1px 1px 0 #aaa,inset -1px -1px 0 #444;color:#fff;font-size:14px;cursor:pointer;padding:1px 7px;font-family:inherit;font-weight:700}
.tme-modal-body{padding:11px 13px 13px;overflow-y:auto;font-size:12px;color:#e0e0e0;text-shadow:none}
.tme-modal-body video{width:100%;max-height:230px;background:#000;border:2px solid #000;box-shadow:0 0 0 2px #555;margin:6px 0 9px;display:block}
.tme-progress{height:12px;background:#111;overflow:hidden;margin:8px 0;border:2px solid #000;box-shadow:inset 1px 1px 0 #444}
.tme-progress i{display:block;height:100%;background:#d6a330;border-right:2px solid #7a5310;width:0%;transition:width .15s linear}
.tme-modal-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.tme-cloud-box{margin-top:8px;padding:8px;background:#111;border:2px solid #000;box-shadow:inset 2px 2px 0 #25435a;color:#9fd8ff;display:none}
.tme-cloud-box.on{display:block}
.tme-toast{position:absolute;left:50%;top:54px;transform:translateX(-50%) translateY(-8px);background:#262626;border:2px solid #000;box-shadow:inset 2px 2px 0 #666,inset -2px -2px 0 #171717;color:#fff;padding:7px 14px;font-size:12px;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:40;max-width:86vw;text-align:center}
.tme-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}
.tme-toast.err{color:#ffb3bd;box-shadow:inset 2px 2px 0 #7c303b}
.tme-toast.ok{color:#b8f5cc;box-shadow:inset 2px 2px 0 #2d6d4c}
.tme-pts-inline{color:#ffd24a;font-weight:700}
.tme-root ::-webkit-scrollbar{width:9px;height:9px}
.tme-root ::-webkit-scrollbar-track{background:#111;border-left:1px solid #000}
.tme-root ::-webkit-scrollbar-thumb{background:#777;border:1px solid #000;box-shadow:inset 1px 1px 0 #aaa,inset -1px -1px 0 #444}
@media (max-width:820px),(max-height:520px){
 .tme-head{height:40px;flex-basis:40px;padding:0 6px;gap:4px}
 .tme-title{font-size:13px}
 .tme-title small{display:none}
 .tme-btn{padding:4px 7px;font-size:11px;min-height:25px}
 .tme-credits{padding:4px 8px;font-size:11px;min-height:25px}
 .tme-panel{width:248px;max-width:248px;flex-basis:248px}
 .tme-panel-body{padding:7px 8px 12px}
 .tme-toolbar{height:29px;flex-basis:29px}
 .tme-timeline-wrap{height:174px}
 .tme-track-video{top:18px;height:28px}.tme-clip{height:22px;top:3px}
 .tme-track-text{top:47px;height:23px}.tme-track-sticker{top:71px;height:23px}.tme-track-fx{top:94px;height:22px}.tme-track-audio{top:117px;height:22px}
 .tme-block{height:19px;top:3px}
 .tme-canvas-wrap{width:auto;height:calc(100% - 31px);max-width:100%;max-height:none;margin:0 auto}
 .tme-stage{padding:4px 6px 2px;gap:3px}
 .tme-modal video{max-height:22vh}
 .tme-controls{gap:4px;font-size:11px}
 .tme-controls .tme-time{min-width:78px}
 .tme-toast{top:46px}
}
@media (max-aspect-ratio:1/1) and (max-width:820px){
 .tme-main{flex-direction:column}
 .tme-stage{flex:0 0 auto;height:calc(56.25vw + 34px);max-height:42vh}
 .tme-canvas-wrap{width:100%;height:auto;max-height:calc(100% - 32px);margin:0}
 .tme-panel{width:100%;max-width:none;flex:1 1 auto;border-left:none;border-top:3px solid #000;min-height:120px}
 .tme-timeline-wrap{height:170px}
 .tme-toolbar{height:28px;flex-basis:28px}
 .tme-track-video{top:16px;height:26px}.tme-ruler{height:14px}
 .tme-track-text{top:43px;height:21px}.tme-track-sticker{top:65px;height:21px}.tme-track-fx{top:87px;height:21px}.tme-track-audio{top:109px;height:21px}
 .tme-clip{height:20px}.tme-block{height:17px;top:2px}.tme-audio-block{height:17px;top:2px}
 .tme-tabs button{padding:5px 7px;font-size:11px}
 .tme-root .tme-cover-canvas{width:auto!important;max-width:100%!important;max-height:150px!important;height:auto!important;margin-left:auto;margin-right:auto}
}
@media (max-width:480px){.tme-title{display:none}}
`;
    document.head.appendChild(st);
  }

  buildDom() {
    this.injectCss();
    const root = document.createElement('div');
    root.className = 'tme-root'; root.tabIndex = -1;
    const filterChips = VEFilters.map(f => `<button class="tme-chip tme-flt" data-id="${f.id}">${f.name}</button>`).join('');
    const speedBtns = [0.5, 0.75, 1, 1.25, 1.5, 2].map(s => `<button class="tme-chip tme-spd" data-v="${s}">${s}x</button>`).join('');
    const emojis = ['🔥', '✨', '😱', '💥', '😂', '🐱', '❤️', '👍', '💯', '🎉', '👀', '🤯', '🥳', '😎', '🐟', '⚡', '💀', '🤣', '👻', '🎮', '🍗', '💎', '🚀', '🤔'];
    root.innerHTML = `
<header class="tme-head">
  <button class="tme-btn tme-back">← 返回</button>
  <div class="tme-title">录屏剪辑 <small class="tme-sub"></small></div>
  <div class="tme-head-right">
    <button class="tme-btn tme-undo" title="撤销 (Ctrl+Z)">↶</button>
    <button class="tme-btn tme-redo" title="重做 (Ctrl+Shift+Z)">↷</button>
    <button class="tme-credits" title="剪辑积分：点击查看 / 签到">积分 <b>--</b></button>
    <button class="tme-btn tme-ai tme-ai-open">AI 智能剪辑</button>
    <button class="tme-btn tme-primary tme-export">导出 MP4</button>
  </div>
</header>
<div class="tme-body">
  <div class="tme-main">
    <div class="tme-stage">
      <div class="tme-canvas-wrap">
        <canvas class="tme-preview" width="960" height="540"></canvas>
        <div class="tme-loading">正在加载视频…</div>
      </div>
      <div class="tme-controls">
        <button class="tme-btn tme-play" title="播放/暂停 (空格)">播放</button>
        <span class="tme-time">00:00.0 / 00:00.0</span>
        <label>画质 <select class="tme-quality"><option value="1080">1080P</option><option value="720">720P</option></select></label>
        <button class="tme-btn tme-ai tme-ai-open2">AI 一键成片</button>
        <span class="tme-hint">空格 播放/暂停 · 时间轴点一下跳转</span>
      </div>
    </div>
    <aside class="tme-panel">
      <div class="tme-tabs">
        <button data-tab="basic" class="on">画面</button>
        <button data-tab="text">文字</button>
        <button data-tab="sticker">贴纸</button>
        <button data-tab="ae">AE 特效</button>
        <button data-tab="music">音乐</button>
        <button data-tab="cover">封面/发布</button>
        <button data-tab="ai">AI/积分</button>
      </div>
      <div class="tme-panel-body">
        <section class="tme-sec on" data-panel="basic">
          <h4>选中的片段</h4>
          <div class="tme-info tme-clip-info">正在加载…</div>
          <h4>速度</h4>
          <div class="tme-chips tme-speeds">${speedBtns}</div>
          <h4>滤镜 <button class="tme-btn tme-apply-all" title="把当前片段的滤镜用到全部片段">应用到全部</button></h4>
          <div class="tme-flt-grid tme-filters">${filterChips}</div>
          <h4>操作</h4>
          <div class="tme-row">
            <button class="tme-btn tme-act" data-act="split">在播放头分割</button>
            <button class="tme-btn tme-danger tme-act" data-act="del">删除片段</button>
          </div>
          <div class="tme-row">
            <button class="tme-btn tme-act" data-act="left">← 片段前移</button>
            <button class="tme-btn tme-act" data-act="right">片段后移 →</button>
          </div>
          <div class="tme-hint">拖动时间轴片段两端可以裁剪长度；分割 / 删除后相邻片段自动拼接。空格播放，Ctrl+Z 撤销。</div>
        </section>

        <section class="tme-sec" data-panel="text">
          <h4>文字 / 花字 / 字幕</h4>
          <div class="tme-row"><button class="tme-btn tme-primary tme-add-text">+ 在播放头添加文字</button></div>
          <div class="tme-info tme-text-info">还没有选中文字</div>
          <div class="tme-text-edit">
            <div class="tme-field"><span>文字内容（回车可换行）</span><textarea class="tme-text-content" rows="2" placeholder="输入花字或字幕…"></textarea></div>
            <div class="tme-row"><label>字号</label><input type="range" class="tme-text-size" min="3" max="16" step="0.5" style="flex:1"><span class="tme-text-size-v">7%</span></div>
            <div class="tme-row"><label>颜色</label><input type="color" class="tme-text-color" value="#ffffff"><label>位置</label>
              <button class="tme-chip tme-text-pos" data-y="0.15">顶部</button><button class="tme-chip tme-text-pos" data-y="0.5">中间</button><button class="tme-chip tme-text-pos" data-y="0.82">底部</button></div>
            <div class="tme-row"><label>X</label><input type="range" class="tme-text-x" min="0.05" max="0.95" step="0.01" style="flex:1"><span class="tme-text-x-v">0.50</span></div>
            <div class="tme-row"><label>Y</label><input type="range" class="tme-text-y" min="0.05" max="0.95" step="0.01" style="flex:1"><span class="tme-text-y-v">0.82</span></div>
            <div class="tme-row"><label>出现</label><input type="number" class="tme-text-t0" step="0.1" min="0" style="width:68px"><label>消失</label><input type="number" class="tme-text-t1" step="0.1" min="0" style="width:68px"><button class="tme-btn tme-text-set0" title="起点=当前播放头">起点=当前</button></div>
            <div class="tme-row"><button class="tme-btn tme-danger tme-text-del">删除这段文字</button></div>
          </div>
          <div class="tme-hint">在时间轴紫色文字块上点一下选中，按住拖动可以整体平移时间。文字会按设定时间自动淡入淡出。</div>
        </section>

        <section class="tme-sec" data-panel="sticker">
          <h4>添加贴纸（点击表情，添加到播放头）</h4>
          <div class="tme-emoji-grid">${emojis.map(e => `<button data-emoji="${e}">${e}</button>`).join('')}</div>
          <h4>选中的贴纸</h4>
          <div class="tme-info tme-sticker-info">还没有选中贴纸</div>
          <div class="tme-sticker-edit">
            <div class="tme-row"><label>大小</label><input type="range" class="tme-sticker-size" min="6" max="36" step="1" style="flex:1"><span class="tme-sticker-size-v">14%</span></div>
            <div class="tme-row"><label>X</label><input type="range" class="tme-sticker-x" min="0.05" max="0.95" step="0.01" style="flex:1"><span class="tme-sticker-x-v">0.80</span></div>
            <div class="tme-row"><label>Y</label><input type="range" class="tme-sticker-y" min="0.05" max="0.95" step="0.01" style="flex:1"><span class="tme-sticker-y-v">0.25</span></div>
            <div class="tme-row"><label>出现</label><input type="number" class="tme-sticker-t0" step="0.1" min="0" style="width:68px"><label>消失</label><input type="number" class="tme-sticker-t1" step="0.1" min="0" style="width:68px"></div>
            <div class="tme-row"><button class="tme-btn tme-danger tme-sticker-del">删除这个贴纸</button></div>
          </div>
          <div class="tme-hint">橙色贴纸块可以拖动平移时间；拖动预览区贴纸？用上面的 X / Y 滑块即可定位。</div>
        </section>

        <section class="tme-sec" data-panel="ae">
          <h4>AE 动效合成（点击添加）</h4>
          <div class="tme-fx-grid tme-fx-add"><button class="tme-chip" data-fx="zoom">冲击缩放</button><button class="tme-chip" data-fx="shake">镜头震动</button><button class="tme-chip" data-fx="rotate">旋转</button><button class="tme-chip" data-fx="flash">闪白</button><button class="tme-chip" data-fx="rgb">RGB 色散</button><button class="tme-chip" data-fx="glitch">故障错位</button><button class="tme-chip" data-fx="scanlines">扫描线</button><button class="tme-chip" data-fx="vignette">电影暗角</button><button class="tme-chip" data-fx="grain">胶片颗粒</button><button class="tme-chip" data-fx="bars">电影黑边</button><button class="tme-chip" data-fx="speedlines">速度线</button><button class="tme-chip" data-fx="blur">画面模糊</button></div>
          <h4>选中的特效层</h4>
          <div class="tme-info tme-fx-info">还没有特效，点上面的按钮在当前播放头添加</div>
          <div class="tme-fx-edit">
            <div class="tme-row"><label>强度</label><input type="range" class="tme-fx-intensity" min="0" max="2" step="0.05" style="flex:1"><span class="tme-fx-intensity-v">--</span></div>
            <div class="tme-row"><label>开始</label><input type="number" class="tme-fx-t0" step="0.1" min="0" style="width:62px"><label>结束</label><input type="number" class="tme-fx-t1" step="0.1" min="0" style="width:62px"><button class="tme-btn tme-fx-set0" title="起点=当前播放头">起点=当前</button></div>
            <div class="tme-row"><label><input type="checkbox" class="tme-fx-fade"> 入出场淡入淡出</label></div>
            <h4>关键帧动画</h4>
            <div class="tme-row"><label>倍率</label><input type="range" class="tme-fx-kf-val" min="0" max="2" step="0.05" value="1" style="flex:1"><span class="tme-fx-kf-val-v">1.00</span></div>
            <div class="tme-row"><button class="tme-btn tme-fx-kf-add" style="flex:1">+ 在播放头加关键帧</button><button class="tme-btn tme-fx-kf-clear">清空</button></div>
            <div class="tme-info tme-fx-kf-info">没有关键帧：用强度滑块固定值；在播放头点「+ 在播放头加关键帧」做 0→1 倍率动画</div>
            <div class="tme-row"><button class="tme-btn tme-danger tme-fx-del">删除这个特效</button></div>
          </div>
          <div class="tme-hint">蓝色特效块可拖动时间；多个特效叠加，关键帧控制强度倍率；导出 MP4 同步合成。</div>
        </section>

        <section class="tme-sec" data-panel="music">
          <h4>内置背景音乐（离线合成，免费商用不侵权）</h4>
          <div class="tme-music-presets">
            <button class="tme-chip tme-mood" data-mood="upbeat">轻快卡点</button>
            <button class="tme-chip tme-mood" data-mood="epic">高燃战歌</button>
            <button class="tme-chip tme-mood" data-mood="chill">慵懒下午</button>
            <button class="tme-chip tme-mood" data-mood="funny">搞笑整活</button>
            <button class="tme-chip tme-mood" data-mood="calm">治愈安静</button>
            <button class="tme-chip tme-mood" data-mood="none">关闭音乐</button>
          </div>
          <h4>上传自己的音乐</h4>
          <div class="tme-row"><input type="file" class="tme-music-file" accept="audio/*" style="font-size:11px;max-width:100%"></div>
          <h4>音乐设置</h4>
          <div class="tme-info tme-music-info">还没有背景音乐</div>
          <div class="tme-row"><label>音量</label><input type="range" class="tme-music-vol" min="0" max="1" step="0.01" style="flex:1"><span class="tme-music-vol-v">22%</span></div>
          <div class="tme-hint">背景音乐会自动循环铺满整条时间轴，和视频原声混合导出。若提示浏览器不支持合成，可以上传本地 MP3。</div>
        </section>

        <section class="tme-sec" data-panel="cover">
          <h4>封面预览（1280×720，可直接传 B站）</h4>
          <canvas class="tme-cover-canvas" width="1280" height="720"></canvas>
          <div class="tme-row">
            <button class="tme-btn tme-cover-refresh">刷新封面</button>
            <button class="tme-btn tme-cover-cur">用当前画面</button>
            <button class="tme-btn tme-primary tme-cover-dl">下载封面 PNG</button>
          </div>
          <div class="tme-row"><label>封面时间</label><input type="number" class="tme-cover-time" step="0.1" min="0" style="width:72px"><span style="font-size:11px;color:#8592a9">秒（0 到视频时长）</span></div>
          <div class="tme-field"><span>封面大字</span><input type="text" class="tme-cover-headline" maxlength="16" placeholder="例如：开局就遇到大肥鱼！"></div>
          <div class="tme-field"><span>封面副标题</span><input type="text" class="tme-cover-subtitle" maxlength="28" placeholder="副标题 / 补充说明"></div>
          <div class="tme-row"><label>主题</label><select class="tme-cover-theme"></select></div>
          <div class="tme-row"><button class="tme-btn tme-ai tme-ai-meta">AI 生成标题和封面（${VE_COST_META}积分）</button></div>
          <h4>B站发布信息</h4>
          <div class="tme-field"><span>标题</span><input type="text" class="tme-pub-title" maxlength="60" placeholder="视频标题（AI 可自动生成）"></div>
          <div class="tme-field"><span>简介</span><textarea class="tme-pub-desc" rows="3" placeholder="视频简介"></textarea></div>
          <div class="tme-field"><span>标签（用空格或逗号分隔）</span><input type="text" class="tme-pub-tags" placeholder="Minecraft TinyMC 沙盒"></div>
          <div class="tme-row">
            <button class="tme-btn tme-copy-title">复制标题</button>
            <button class="tme-btn tme-copy-desc">复制简介</button>
            <button class="tme-btn tme-copy-tags">复制标签</button>
            <button class="tme-btn tme-copy-all">一键复制全部</button>
          </div>
          <div class="tme-hint">导出 MP4 后，在结果窗口点「上传到云端」即可保存 7 天；MP4 可直接上传 B站创作中心。</div>
        </section>

        <section class="tme-sec" data-panel="ai">
          <h4>剪辑积分</h4>
          <div class="tme-credits-box">
            <div><div class="tme-credits-num tme-credits-big">--</div><small>当前积分 · 每日签到 +${VE_SIGN_REWARD}</small></div>
            <button class="tme-btn tme-primary tme-signin" style="margin-left:auto">签到 +${VE_SIGN_REWARD}</button>
          </div>
          <div class="tme-info tme-credits-note">每日签到 +20 积分，连续第 7 天额外 +30。AI 一键成片消耗 ${VE_COST_PLAN} 积分，AI 生成标题和封面消耗 ${VE_COST_META} 积分；调用失败自动退还积分。</div>
          <h4>AI 一键成片 / AE 特效 / 生成标题封面</h4>
          <div class="tme-field"><span>想剪成什么风格？（可选）</span><textarea class="tme-ai-prompt" rows="2" maxlength="300" placeholder="例如：高燃卡点、搞笑整活、教程解说；不填就由 AI 根据画面自动决定"></textarea></div>
          <div class="tme-row">
            <button class="tme-btn tme-ai tme-ai-plan">AI 一键成片（${VE_COST_PLAN}积分）</button>
            <button class="tme-btn tme-ai tme-ai-ae">AI 生成 AE 特效（${VE_COST_AE}积分）</button>
            <button class="tme-btn tme-btn tme-ai-meta2">生成标题+封面（${VE_COST_META}积分）</button>
          </div>
          <div class="tme-ai-status tme-ai-status-box">AI 会分析画面运动节奏，自动裁出高光片段、调节速度/滤镜、加花字和贴纸、选背景音乐，并生成 B站标题、简介、标签和封面文案。使用管理员在服务器配置的 DeepSeek API。</div>
          <div class="tme-hint">AI 生成的方案会直接应用到时间轴，你还可以手动微调；如果效果不满意，按 Ctrl+Z 可以撤销回到 AI 之前。</div>
        </section>
      </div>
    </aside>
  </div>
  <div class="tme-timeline-wrap">
    <div class="tme-toolbar">
      <button class="tme-btn tme-act" data-act="split">分割</button>
      <button class="tme-btn tme-act" data-act="del">删除片段</button>
      <button class="tme-btn tme-act" data-act="left">← 前移</button>
      <button class="tme-btn tme-act" data-act="right">后移 →</button>
      <span class="tme-sep"></span>
      <button class="tme-btn tme-act" data-act="undo">↶ 撤销</button>
      <button class="tme-btn tme-act" data-act="redo">↷ 重做</button>
      <span class="tme-sep"></span>
      <button class="tme-btn" data-act="zoom-out" title="缩小时间轴">－</button>
      <button class="tme-btn" data-act="zoom-in" title="放大时间轴">＋</button>
    </div>
    <div class="tme-timeline-scroll">
      <div class="tme-timeline">
        <div class="tme-ruler"></div>
        <div class="tme-track tme-track-video"><div class="tme-track-label">视频</div><div class="tme-clips"></div></div>
        <div class="tme-track tme-track-text"><div class="tme-track-label">文字</div><div class="tme-texts"></div></div>
        <div class="tme-track tme-track-sticker"><div class="tme-track-label">贴纸</div><div class="tme-stickers"></div></div>
        <div class="tme-track tme-track-fx"><div class="tme-track-label">特效</div><div class="tme-effects"></div></div>
        <div class="tme-track tme-track-audio"><div class="tme-track-label">音乐</div><div class="tme-audio"></div></div>
        <div class="tme-playhead"></div>
      </div>
    </div>
  </div>
</div>
<div class="tme-modal-wrap" hidden>
  <div class="tme-modal">
    <div class="tme-modal-head"><span class="tme-modal-title"></span><button class="tme-modal-x">✕</button></div>
    <div class="tme-modal-body"></div>
  </div>
</div>
<div class="tme-toast"></div>`;
    document.body.appendChild(root);
    this.root = root;
    const q = s => root.querySelector(s), qa = s => Array.from(root.querySelectorAll(s));
    this.q = q; this.qa = qa;
    this.loadingEl = q('.tme-loading');
    this.pcanvas = q('.tme-preview'); this.pctx = this.pcanvas.getContext('2d');
    this.coverCanvas = q('.tme-cover-canvas'); this.cctx = this.coverCanvas.getContext('2d');
    const selTheme = q('.tme-cover-theme');
    for (const k of Object.keys(VECoverThemes)) { const o = document.createElement('option'); o.value = k; o.textContent = VECoverThemes[k].name; selTheme.appendChild(o); }
    this.dom = {
      sub: q('.tme-sub'), credits: q('.tme-credits'), creditsBig: q('.tme-credits-big'), creditsNote: q('.tme-credits-note'), signin: q('.tme-signin'),
      time: q('.tme-time'), play: q('.tme-play'), loading: this.loadingEl,
      clipInfo: q('.tme-clip-info'), speeds: qa('.tme-spd'), filters: qa('.tme-flt'),
      textInfo: q('.tme-text-info'), textEdit: q('.tme-text-edit'), textContent: q('.tme-text-content'), textSize: q('.tme-text-size'), textSizeV: q('.tme-text-size-v'), textColor: q('.tme-text-color'), textPos: qa('.tme-text-pos'), textX: q('.tme-text-x'), textXV: q('.tme-text-x-v'), textY: q('.tme-text-y'), textYV: q('.tme-text-y-v'), textT0: q('.tme-text-t0'), textT1: q('.tme-text-t1'),
      stickerInfo: q('.tme-sticker-info'), stickerEdit: q('.tme-sticker-edit'), stickerSize: q('.tme-sticker-size'), stickerSizeV: q('.tme-sticker-size-v'), stickerX: q('.tme-sticker-x'), stickerXV: q('.tme-sticker-x-v'), stickerY: q('.tme-sticker-y'), stickerYV: q('.tme-sticker-y-v'), stickerT0: q('.tme-sticker-t0'), stickerT1: q('.tme-sticker-t1'),
      fxInfo: q('.tme-fx-info'), fxEdit: q('.tme-fx-edit'), fxIntensity: q('.tme-fx-intensity'), fxIntensityV: q('.tme-fx-intensity-v'), fxT0: q('.tme-fx-t0'), fxT1: q('.tme-fx-t1'), fxFade: q('.tme-fx-fade'), fxKfVal: q('.tme-fx-kf-val'), fxKfValV: q('.tme-fx-kf-val-v'), fxKfInfo: q('.tme-fx-kf-info'), fxAddBtns: qa('.tme-fx-add .tme-chip'),
      musicInfo: q('.tme-music-info'), musicVol: q('.tme-music-vol'), musicVolV: q('.tme-music-vol-v'), moods: qa('.tme-mood'),
      coverHeadline: q('.tme-cover-headline'), coverSubtitle: q('.tme-cover-subtitle'), coverTheme: q('.tme-cover-theme'), coverTime: q('.tme-cover-time'), coverRefresh: q('.tme-cover-refresh'),
      pubTitle: q('.tme-pub-title'), pubDesc: q('.tme-pub-desc'), pubTags: q('.tme-pub-tags'),
      aiStatus: q('.tme-ai-status-box'), aiPrompt: q('.tme-ai-prompt'),
      modalWrap: q('.tme-modal-wrap'), modalTitle: q('.tme-modal-title'), modalBody: q('.tme-modal-body'), modalX: q('.tme-modal-x'),
      toast: q('.tme-toast'), timelineScroll: q('.tme-timeline-scroll'), timeline: q('.tme-timeline'), ruler: q('.tme-ruler'), clipsEl: q('.tme-clips'), textsEl: q('.tme-texts'), stickersEl: q('.tme-stickers'), effectsEl: q('.tme-effects'), audioEl: q('.tme-audio'), playheadEl: q('.tme-playhead'),
      quality: q('.tme-quality')
    };
  }

  toast(msg, kind) {
    const t = this.dom && this.dom.toast; if (!t) return;
    t.textContent = String(msg || '');
    t.className = 'tme-toast on' + (kind ? ' ' + kind : '');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { try { t.className = 'tme-toast'; } catch (e) { } }, 2800);
  }
  setAiStatus(text, kind) {
    const el = this.dom && this.dom.aiStatus; if (!el) return;
    el.textContent = String(text || '');
    el.className = 'tme-ai-status tme-ai-status-box' + (kind ? ' ' + kind : '');
  }
  switchTab(tab) {
    this.tab = tab;
    try {
      this.qa('.tme-tabs button').forEach(b => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
      this.qa('.tme-sec').forEach(s => s.classList.toggle('on', s.getAttribute('data-panel') === tab));
      if (tab === 'cover') this.scheduleCover();
    } catch (e) { }
  }

  // ---------- 初始化 ----------
  async init() {
    this.buildDom();
    this.host.editor = this;
    this.bindEvents();
    this.video = document.createElement('video');
    this.video.playsInline = true; this.video.preload = 'auto'; this.video.muted = false;
    this.video.src = this.objUrl; this.video.style.display = 'none';
    document.body.appendChild(this.video);
    this.coverVideo = document.createElement('video');
    this.coverVideo.playsInline = true; this.coverVideo.preload = 'auto'; this.coverVideo.muted = true; this.coverVideo.src = this.objUrl; this.coverVideo.style.display = 'none';
    document.body.appendChild(this.coverVideo);
    this.video.addEventListener('seeked', () => { if (!this.playing && !this.exporting && !this.closed) this.drawPreview(); });
    this.video.addEventListener('loadeddata', () => { if (!this.closed) this.drawPreview(); });
    this.video.addEventListener('ended', () => { if (!this.exporting && this.playing) this.finishPreviewEnd(); });
    await this.waitVideoMeta(this.video);
    this.coverVideo.addEventListener('loadeddata', () => { this.scheduleCover(); });
    // 时长（某些 WebM 的 duration 是 Infinity，用已知时长 / seek 技巧兜底）
    let dur = this.video.duration;
    if (!Number.isFinite(dur) || dur <= 0) {
      try {
        await new Promise(res => {
          let done = false; const fin = () => { if (done) return; done = true; res(); };
          this.video.addEventListener('durationchange', () => { if (Number.isFinite(this.video.duration)) fin(); });
          try { this.video.currentTime = 1e7; } catch (e) { fin(); }
          setTimeout(fin, 900);
        });
        dur = this.video.duration;
      } catch (e) { }
      try { this.video.currentTime = 0; } catch (e) { }
    }
    if (!Number.isFinite(dur) || dur <= 0) dur = this.duration || 15;
    this.duration = Math.max(0.3, Number(dur) || this.duration || 15);
    this.srcW = this.video.videoWidth || 1920; this.srcH = this.video.videoHeight || 1080;
    const initial = [0, this.duration];
    this.state.clips = [{ id: veUid(), start: initial[0], end: initial[1], speed: 1, filter: 'none' }];
    this.selectedClipId = this.state.clips[0].id;
    this.dom.loading.style.display = 'none';
    this.dom.sub.textContent = `${this.srcName} · ${veTimeShort(this.duration)} · ${this.srcW}×${this.srcH}`;
    this.pushHistory(true);
    this.syncCoverInputs();
    this.refreshAll();
    this.seek(0);
    this.loadCredits();
    this.scheduleCover();
    // 默认选段时预览第一帧
    setTimeout(() => { if (!this.closed) { try { this.drawPreview(); this.scheduleCover(); } catch (e) { } } }, 200);
  }

  waitVideoMeta(v) {
    return new Promise(resolve => {
      if (v.readyState >= 1 && v.duration) return resolve();
      let done = false; const fin = () => { if (done) return; done = true; resolve(); };
      try { v.addEventListener('loadedmetadata', fin, { once: true }); } catch (e) { v.onloadedmetadata = fin; }
      setTimeout(fin, 5000);
    });
  }

  bindEvents() {
    const root = this.root, q = this.q;
    // 阻止游戏按键 / 触摸穿透
    root.addEventListener('keydown', e => {
      e.stopPropagation();
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        if (e.code === 'Escape') { try { e.target.blur(); } catch (er) { } }
        return;
      }
      if (e.code === 'Space') { e.preventDefault(); this.togglePlay(); }
      else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); this.deleteSelected(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); this.redo(); }
      else if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.splitAtPlayhead(); }
      else if (e.code === 'Escape') { this.requestClose(); }
    });
    root.addEventListener('keyup', e => e.stopPropagation());
    root.addEventListener('pointerdown', e => { this.ensureAudio().catch(() => { }); }, true);
    root.addEventListener('click', e => { try { if (typeof Sound !== 'undefined' && Sound.init) { Sound.init(); if (Sound.click) Sound.click(); } } catch (er) { } });

    q('.tme-back').onclick = () => this.requestClose();
    q('.tme-undo').onclick = () => this.undo();
    q('.tme-redo').onclick = () => this.redo();
    q('.tme-credits').onclick = () => { this.switchTab('ai'); };
    this.qa('.tme-ai-open, .tme-ai-open2').forEach(b => b.onclick = () => { this.switchTab('ai'); if (b.classList.contains('tme-ai-open2')) this.runAi('plan'); else { try { this.dom.aiPrompt.focus(); } catch (e) { } } });
    q('.tme-export').onclick = () => this.exportVideo();
    q('.tme-play').onclick = () => this.togglePlay();
    this.dom.quality.onchange = () => { this.quality = this.dom.quality.value === '720' ? '720' : '1080'; };

    this.qa('.tme-tabs button').forEach(b => b.onclick = () => { this.switchTab(b.getAttribute('data-tab')); if (this.tab === 'cover') this.scheduleCover(); });

    // 基础面板
    this.dom.speeds.forEach(b => b.onclick = () => this.setClipSpeed(veNum(b.getAttribute('data-v'), 1)));
    this.dom.filters.forEach(b => b.onclick = () => this.setClipFilter(b.getAttribute('data-id')));
    q('.tme-apply-all').onclick = () => {
      const c = this.selectedClip(); if (!c) return;
      this.pushHistory(); this.state.clips.forEach(x => { x.filter = c.filter; });
      this.refreshAll(); this.toast('已把「' + this.filterName(c.filter) + '」滤镜应用到全部片段', 'ok');
    };

    // 时间轴工具栏 / 面板操作
    this.qa('.tme-act').forEach(b => b.onclick = () => this.doAction(b.getAttribute('data-act')));

    // 文字
    q('.tme-add-text').onclick = () => this.addText();
    this.dom.textContent.oninput = () => { const it = this.selectedText(); if (!it) return; it.text = this.dom.textContent.value; this.drawPreview(); this.renderTimeline(); };
    this.dom.textSize.oninput = () => { const it = this.selectedText(); if (!it) return; it.size = veNum(this.dom.textSize.value, 7); this.dom.textSizeV.textContent = it.size + '%'; this.drawPreview(); };
    this.dom.textColor.oninput = () => { const it = this.selectedText(); if (!it) return; it.color = this.dom.textColor.value; this.drawPreview(); };
    this.dom.textPos.forEach(b => b.onclick = () => { const it = this.selectedText(); if (!it) return; it.y = veNum(b.getAttribute('data-y'), 0.82); this.syncTextControls(); this.drawPreview(); });
    this.dom.textX.oninput = () => { const it = this.selectedText(); if (!it) return; it.x = veNum(this.dom.textX.value, 0.5); this.dom.textXV.textContent = it.x.toFixed(2); this.drawPreview(); };
    this.dom.textY.oninput = () => { const it = this.selectedText(); if (!it) return; it.y = veNum(this.dom.textY.value, 0.82); this.dom.textYV.textContent = it.y.toFixed(2); this.drawPreview(); };
    this.dom.textT0.onchange = () => { const it = this.selectedText(); if (!it) return; let v = veNum(this.dom.textT0.value, it.t0); it.t0 = veClamp(v, 0, Math.max(0, it.t1 - 0.2)); this.syncTextControls(); this.renderTimeline(); this.drawPreview(); };
    this.dom.textT1.onchange = () => { const it = this.selectedText(); if (!it) return; let v = veNum(this.dom.textT1.value, it.t1); it.t1 = veClamp(v, it.t0 + 0.2, Math.max(0.3, this.timelineDur())); this.syncTextControls(); this.renderTimeline(); this.drawPreview(); };
    q('.tme-text-set0').onclick = () => { const it = this.selectedText(); if (!it) return; const dur = this.timelineDur(); const len = Math.max(0.5, it.t1 - it.t0); it.t0 = veClamp(this.playhead, 0, Math.max(0, dur - 0.25)); it.t1 = Math.min(dur, it.t0 + len); this.syncTextControls(); this.renderTimeline(); this.drawPreview(); };
    q('.tme-text-del').onclick = () => this.deleteSelected();

    // 贴纸
    this.qa('.tme-emoji-grid button').forEach(b => b.onclick = () => this.addSticker(b.getAttribute('data-emoji')));
    this.dom.stickerSize.oninput = () => { const it = this.selectedSticker(); if (!it) return; it.size = veNum(this.dom.stickerSize.value, 14); this.dom.stickerSizeV.textContent = it.size + '%'; this.drawPreview(); };
    this.dom.stickerX.oninput = () => { const it = this.selectedSticker(); if (!it) return; it.x = veNum(this.dom.stickerX.value, 0.8); this.dom.stickerXV.textContent = it.x.toFixed(2); this.drawPreview(); };
    this.dom.stickerY.oninput = () => { const it = this.selectedSticker(); if (!it) return; it.y = veNum(this.dom.stickerY.value, 0.25); this.dom.stickerYV.textContent = it.y.toFixed(2); this.drawPreview(); };
    this.dom.stickerT0.onchange = () => { const it = this.selectedSticker(); if (!it) return; let v = veNum(this.dom.stickerT0.value, it.t0); it.t0 = veClamp(v, 0, Math.max(0, it.t1 - 0.2)); this.syncStickerControls(); this.renderTimeline(); this.drawPreview(); };
    this.dom.stickerT1.onchange = () => { const it = this.selectedSticker(); if (!it) return; let v = veNum(this.dom.stickerT1.value, it.t1); it.t1 = veClamp(v, it.t0 + 0.2, Math.max(0.3, this.timelineDur())); this.syncStickerControls(); this.renderTimeline(); this.drawPreview(); };
    q('.tme-sticker-del').onclick = () => this.deleteSelected();

    // AE 特效
    this.dom.fxAddBtns.forEach(b => b.onclick = () => this.addEffect(b.getAttribute('data-fx')));
    this.dom.fxIntensity.oninput = () => { const it = this.selectedEffect(); if (!it) return; it.intensity = veClamp(veNum(this.dom.fxIntensity.value, 0.5), 0.02, this.fxMax(it.type)); this.dom.fxIntensityV.textContent = (+it.intensity).toFixed(2); this.drawPreview(); };
    this.dom.fxIntensity.onchange = () => { this.pushHistory(); };
    this.dom.fxT0.onchange = () => { const it = this.selectedEffect(); if (!it) return; let v = veNum(this.dom.fxT0.value, it.t0); it.t0 = +veClamp(v, 0, Math.max(0, it.t1 - 0.15)).toFixed(2); this.dom.fxT0.value = it.t0.toFixed(1); this.syncAeControls(); this.renderTimeline(); this.drawPreview(); };
    this.dom.fxT1.onchange = () => { const it = this.selectedEffect(); if (!it) return; let v = veNum(this.dom.fxT1.value, it.t1); it.t1 = +veClamp(v, it.t0 + 0.15, Math.max(0.3, this.timelineDur())).toFixed(2); this.dom.fxT1.value = it.t1.toFixed(1); this.syncAeControls(); this.renderTimeline(); this.drawPreview(); };
    q('.tme-fx-set0').onclick = () => { const it = this.selectedEffect(); if (!it) return; const dur = Math.max(0.3, this.timelineDur()); const len = Math.max(0.2, it.t1 - it.t0); it.t0 = +veClamp(this.playhead, 0, Math.max(0, dur - 0.15)).toFixed(2); it.t1 = +Math.min(dur, it.t0 + len).toFixed(2); this.syncAeControls(); this.renderTimeline(); this.drawPreview(); };
    this.dom.fxFade.onchange = () => { const it = this.selectedEffect(); if (!it) return; this.pushHistory(); it.fade = !!this.dom.fxFade.checked; this.drawPreview(); };
    this.dom.fxKfVal.oninput = () => { this.dom.fxKfValV.textContent = veNum(this.dom.fxKfVal.value, 1).toFixed(2); };
    q('.tme-fx-kf-add').onclick = () => this.addKeyframe();
    q('.tme-fx-kf-clear').onclick = () => { const it = this.selectedEffect(); if (!it) return; this.pushHistory(); it.keyframes = []; this.syncAeControls(); this.drawPreview(); this.toast('已清空关键帧'); };
    q('.tme-fx-del').onclick = () => this.deleteSelected();

    // 音乐
    this.dom.moods.forEach(b => b.onclick = () => this.chooseMood(b.getAttribute('data-mood')));
    q('.tme-music-file').onchange = (e) => this.uploadMusic(e.target);
    this.dom.musicVol.oninput = () => {
      this.state.music.volume = veNum(this.dom.musicVol.value, 0.22);
      this.dom.musicVolV.textContent = Math.round(this.state.music.volume * 100) + '%';
      this.updateMusicGain();
    };

    // 封面 / 发布
    this.dom.coverHeadline.oninput = () => { this.state.cover.headline = this.dom.coverHeadline.value; this.scheduleCover(); };
    this.dom.coverSubtitle.oninput = () => { this.state.cover.subtitle = this.dom.coverSubtitle.value; this.scheduleCover(); };
    this.dom.coverTheme.onchange = () => { this.state.cover.theme = this.dom.coverTheme.value; this.scheduleCover(); };
    this.dom.coverTime.onchange = () => { this.state.cover.time = veClamp(veNum(this.dom.coverTime.value, 0), 0, Math.max(0, this.duration - 0.05)); this.dom.coverTime.value = this.state.cover.time.toFixed(1); this.scheduleCover(); };
    this.dom.coverRefresh.onclick = () => this.scheduleCover(true);
    q('.tme-cover-cur').onclick = () => { this.state.cover.time = veClamp(this.playhead, 0, Math.max(0, this.duration - 0.05)); this.dom.coverTime.value = this.state.cover.time.toFixed(1); this.scheduleCover(true); this.toast('已用当前画面做封面', 'ok'); };
    q('.tme-cover-dl').onclick = () => this.downloadCover();
    this.dom.pubTitle.oninput = () => { this.state.title = this.dom.pubTitle.value; };
    this.dom.pubDesc.oninput = () => { this.state.desc = this.dom.pubDesc.value; };
    this.dom.pubTags.oninput = () => { this.state.tags = this.dom.pubTags.value; };
    q('.tme-copy-title').onclick = () => this.copyText(this.state.title || '（还没有标题）', '标题');
    q('.tme-copy-desc').onclick = () => this.copyText(this.state.desc || '（还没有简介）', '简介');
    q('.tme-copy-tags').onclick = () => this.copyText(this.state.tags || '（还没有标签）', '标签');
    q('.tme-copy-all').onclick = () => this.copyText('【标题】' + (this.state.title || '') + '\n【简介】' + (this.state.desc || '') + '\n【标签】' + (this.state.tags || ''), '标题+简介+标签');

    // AI / 积分
    this.dom.signin.onclick = () => this.signIn();
    q('.tme-ai-plan').onclick = () => this.runAi('plan');
    this.qa('.tme-ai-ae').forEach(b => b.onclick = () => { this.switchTab('ai'); this.runAi('ae'); });
    this.qa('.tme-ai-meta, .tme-ai-meta2').forEach(b => b.onclick = () => { this.switchTab('ai'); this.runAi('meta'); });

    // 时间轴点击 / 拖动
    const sc = this.dom.timelineScroll;
    sc.addEventListener('pointerdown', e => this.onTimelineDown(e));
    sc.addEventListener('pointermove', e => this.onTimelineMove(e));
    sc.addEventListener('pointerup', e => this.onTimelineUp(e));
    sc.addEventListener('pointercancel', e => this.onTimelineUp(e));
    sc.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 1.15 : 0.87)); } }, { passive: false });

    // 弹窗
    this.dom.modalX.onclick = () => { if (!this.exporting) this.closeModal(); };
    this.dom.modalWrap.addEventListener('click', e => { if (e.target === this.dom.modalWrap && !this.exporting) this.closeModal(); });
  }

  // ---------- 基础查询 ----------
  timelineDur() { return this.state.clips.reduce((n, c) => n + Math.max(0, c.end - c.start) / Math.max(0.1, c.speed || 1), 0); }
  selectedClip() { return this.state.clips.find(c => c.id === this.selectedClipId) || this.state.clips[0] || null; }
  selectedText() { return this.state.texts.find(x => x.id === this.selectedTextId) || null; }
  selectedSticker() { return this.state.stickers.find(x => x.id === this.selectedStickerId) || null; }
  selectedEffect() { return (this.state.effects || []).find(x => x.id === this.selectedEffectId) || null; }
  fxDef(type) { return VEEffects.find(e => e.id === type) || VEEffects[0]; }
  fxMax(type) { const d = this.fxDef(type); return d ? d.max : 1.5; }
  filterName(id) { return (VEFilters.find(f => f.id === id) || VEFilters[0]).name; }
  clipAt(t) {
    const clips = this.state.clips; let acc = 0;
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i], dur = Math.max(0, c.end - c.start) / Math.max(0.1, c.speed || 1);
      if (t >= acc - 1e-6 && t < acc + dur - 1e-6 || i === clips.length - 1 && t >= acc) {
        const local = veClamp(t - acc, 0, Math.max(0, dur));
        return { idx: i, clip: c, tlStart: acc, tlDur: dur, local, srcTime: c.start + local * (c.speed || 1) };
      }
      acc += dur;
    }
    return null;
  }

  // ---------- 历史 ----------
  snapshot() {
    return JSON.stringify({
      clips: this.state.clips, texts: this.state.texts, stickers: this.state.stickers, effects: this.state.effects,
      title: this.state.title, desc: this.state.desc, tags: this.state.tags, cover: this.state.cover
    });
  }
  pushHistory(init) {
    try {
      const snap = this.snapshot();
      if (!init && this.history[this.histIdx] === snap) return;
      this.history = this.history.slice(0, this.histIdx + 1);
      this.history.push(snap);
      if (this.history.length > 50) this.history.shift();
      this.histIdx = this.history.length - 1;
    } catch (e) { }
    this.updateHistoryBtns();
  }
  restoreSnapshot(snap) {
    try {
      const o = JSON.parse(snap);
      this.state.clips = o.clips || []; this.state.texts = o.texts || []; this.state.stickers = o.stickers || []; this.state.effects = Array.isArray(o.effects) ? o.effects : [];
      this.state.title = o.title || ''; this.state.desc = o.desc || ''; this.state.tags = o.tags || '';
      this.state.cover = Object.assign({ time: 0, headline: '', subtitle: '', theme: 'neon', position: 'bottom' }, o.cover || {});
      if (!this.state.clips.length) { this.state.clips = [{ id: veUid(), start: 0, end: this.duration, speed: 1, filter: 'none' }]; }
      if (!this.state.clips.find(c => c.id === this.selectedClipId)) this.selectedClipId = this.state.clips[0].id;
      if (!this.state.texts.find(x => x.id === this.selectedTextId)) this.selectedTextId = null;
      if (!this.state.stickers.find(x => x.id === this.selectedStickerId)) this.selectedStickerId = null;
      if (!this.state.effects.find(x => x.id === this.selectedEffectId)) this.selectedEffectId = null;
      this.playhead = veClamp(this.playhead, 0, this.timelineDur());
      this.syncCoverInputs(); this.refreshAll(); this.seek(this.playhead); this.scheduleCover();
    } catch (e) { }
  }
  undo() { if (this.histIdx > 0) { this.pause(); this.histIdx--; this.restoreSnapshot(this.history[this.histIdx]); this.updateHistoryBtns(); this.toast('已撤销'); } else this.toast('没有可撤销的操作'); }
  redo() { if (this.histIdx < this.history.length - 1) { this.pause(); this.histIdx++; this.restoreSnapshot(this.history[this.histIdx]); this.updateHistoryBtns(); this.toast('已重做'); } else this.toast('没有可重做的操作'); }
  updateHistoryBtns() {
    try {
      const u = this.q('.tme-undo'), r = this.q('.tme-redo');
      if (u) u.disabled = this.histIdx <= 0;
      if (r) r.disabled = this.histIdx >= this.history.length - 1;
    } catch (e) { }
  }

  // ---------- 刷新 UI ----------
  refreshAll() {
    this.renderTimeline(); this.syncBasicControls(); this.syncTextControls(); this.syncStickerControls(); this.syncAeControls(); this.syncMusicControls(); this.syncCoverInputs(); this.updateCreditsUI(); this.drawPreview(); this.updateTimeUI(); this.updateHistoryBtns();
  }
  updateTimeUI() {
    const dur = this.timelineDur();
    this.playhead = veClamp(this.playhead, 0, Math.max(0, dur));
    if (this.dom.time) this.dom.time.textContent = veTime(this.playhead) + ' / ' + veTime(dur);
    this.updatePlayheadUI();
  }
  updatePlayheadUI() {
    try {
      const pps = this.pps || 20;
      this.dom.playheadEl.style.left = (42 + this.playhead * pps) + 'px';
      this.dom.time.textContent = veTime(this.playhead) + ' / ' + veTime(this.timelineDur());
    } catch (e) { }
  }
  syncBasicControls() {
    const c = this.selectedClip(), d = this.dom;
    if (!c) return;
    const idx = this.state.clips.indexOf(c);
    d.clipInfo.textContent = `片段 ${idx + 1} / ${this.state.clips.length} · 源 ${veTime(c.start)} → ${veTime(c.end)} · 时长 ${veTime((c.end - c.start) / c.speed)} · 速度 ${c.speed}x · 滤镜 ${this.filterName(c.filter)}`;
    d.speeds.forEach(b => b.classList.toggle('on', Math.abs(veNum(b.getAttribute('data-v'), 1) - c.speed) < 0.001));
    d.filters.forEach(b => b.classList.toggle('on', b.getAttribute('data-id') === c.filter));
  }
  syncTextControls() {
    const it = this.selectedText(), d = this.dom;
    const on = !!it;
    d.textEdit.style.opacity = on ? '1' : '.45';
    d.textEdit.style.pointerEvents = on ? 'auto' : 'none';
    if (!it) { d.textInfo.textContent = this.state.texts.length ? '在时间轴上点选一段文字来编辑（共 ' + this.state.texts.length + ' 段）' : '还没有文字，点上面的「添加文字」'; return; }
    d.textInfo.textContent = `已选中文字：${String(it.text || '（空）').replace(/\n/g, ' ').slice(0, 22)} · ${veTimeShort(it.t0)} → ${veTimeShort(it.t1)}`;
    if (document.activeElement !== d.textContent) d.textContent.value = it.text || '';
    d.textSize.value = it.size; d.textSizeV.textContent = it.size + '%';
    d.textColor.value = /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '#ffffff';
    d.textX.value = it.x; d.textXV.textContent = (+it.x).toFixed(2);
    d.textY.value = it.y; d.textYV.textContent = (+it.y).toFixed(2);
    d.textT0.value = (+it.t0).toFixed(1); d.textT1.value = (+it.t1).toFixed(1);
  }
  syncStickerControls() {
    const it = this.selectedSticker(), d = this.dom;
    const on = !!it;
    d.stickerEdit.style.opacity = on ? '1' : '.45';
    d.stickerEdit.style.pointerEvents = on ? 'auto' : 'none';
    if (!it) { d.stickerInfo.textContent = this.state.stickers.length ? '在时间轴上点选一个贴纸来编辑（共 ' + this.state.stickers.length + ' 个）' : '还没有贴纸，点上面的表情添加'; return; }
    d.stickerInfo.textContent = `已选中贴纸：${it.emoji} · ${veTimeShort(it.t0)} → ${veTimeShort(it.t1)}`;
    d.stickerSize.value = it.size; d.stickerSizeV.textContent = it.size + '%';
    d.stickerX.value = it.x; d.stickerXV.textContent = (+it.x).toFixed(2);
    d.stickerY.value = it.y; d.stickerYV.textContent = (+it.y).toFixed(2);
    d.stickerT0.value = (+it.t0).toFixed(1); d.stickerT1.value = (+it.t1).toFixed(1);
  }
  syncAeControls() {
    const it = this.selectedEffect(), d = this.dom;
    if (!d || !d.fxInfo) return;
    const on = !!it;
    d.fxEdit.style.opacity = on ? '1' : '.45';
    d.fxEdit.style.pointerEvents = on ? 'auto' : 'none';
    if (!it) {
      d.fxInfo.textContent = this.state.effects.length ? ('在时间轴上点选一个特效层来编辑（共 ' + this.state.effects.length + ' 个）') : '还没有特效，点上面的按钮在当前播放头添加';
      d.fxKfInfo.textContent = '没有关键帧：用强度滑块固定值；在播放头点「+关键帧」做 0→1 倍率动画';
      return;
    }
    const def = this.fxDef(it.type);
    d.fxInfo.textContent = `已选中：${def.name} · ${veFxSec(it.t0)} → ${veFxSec(it.t1)} · ${def.desc}`;
    d.fxIntensity.min = '0.02'; d.fxIntensity.max = String(def.max); d.fxIntensity.step = String(def.step || 0.05);
    d.fxIntensity.value = it.intensity; d.fxIntensityV.textContent = (+it.intensity).toFixed(2);
    if (document.activeElement !== d.fxT0) d.fxT0.value = (+it.t0).toFixed(1);
    if (document.activeElement !== d.fxT1) d.fxT1.value = (+it.t1).toFixed(1);
    d.fxFade.checked = it.fade !== false;
    const kfs = Array.isArray(it.keyframes) ? it.keyframes : [];
    d.fxKfInfo.textContent = kfs.length ? ('关键帧 ' + kfs.length + ' 个：' + kfs.map(k => veFxSec(k.t) + '×' + (+k.v).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')).join(' → ')) : '没有关键帧：用强度滑块固定值；在播放头点「+ 在播放头加关键帧」做 0→1 倍率动画';
  }
  syncMusicControls() {
    const m = this.state.music, d = this.dom;
    d.musicInfo.textContent = m.enabled && m.buffer ? `正在使用：${m.name || '背景音乐'} · 音量 ${Math.round(m.volume * 100)}%` : (m.mood === 'none' || !m.enabled ? '背景音乐已关闭（导出只保留视频原声）' : (m.mood ? '正在合成背景音乐…' : '还没有背景音乐，选一个上面的风格试试'));
    d.musicVol.value = m.volume; d.musicVolV.textContent = Math.round(m.volume * 100) + '%';
    d.moods.forEach(b => b.classList.toggle('on', b.getAttribute('data-mood') === (m.enabled ? m.mood : (m.mood === 'none' ? 'none' : ''))));
  }
  syncCoverInputs() {
    const c = this.state.cover, d = this.dom;
    if (!d) return;
    if (document.activeElement !== d.pubTitle) d.pubTitle.value = this.state.title || '';
    if (document.activeElement !== d.pubDesc) d.pubDesc.value = this.state.desc || '';
    if (document.activeElement !== d.pubTags) d.pubTags.value = this.state.tags || '';
    if (document.activeElement !== d.coverHeadline) d.coverHeadline.value = c.headline || '';
    if (document.activeElement !== d.coverSubtitle) d.coverSubtitle.value = c.subtitle || '';
    d.coverTheme.value = VECoverThemes[c.theme] ? c.theme : 'neon';
    if (document.activeElement !== d.coverTime) d.coverTime.value = (+c.time || 0).toFixed(1);
  }
  updateCreditsUI() {
    const d = this.dom; if (!d) return;
    const cr = this.credits;
    const pts = cr ? cr.points : (this.points == null ? '--' : this.points);
    d.credits.innerHTML = `积分 <b>${pts}</b>`;
    d.creditsBig.textContent = pts;
    if (!EditApi.token()) {
      d.creditsNote.textContent = '还没有设置玩家名：请先在「皮肤与装饰」里填玩家名，再回来签到领积分。';
      d.signin.disabled = true; d.signin.textContent = '需要玩家名';
      return;
    }
    if (cr) {
      d.signin.disabled = !!cr.signedToday || this.signBusy;
      d.signin.textContent = this.signBusy ? '签到中…' : (cr.signedToday ? '今日已签到' : `签到 +${cr.signReward || VE_SIGN_REWARD}`);
      d.creditsNote.textContent = `每日签到 +${cr.signReward || VE_SIGN_REWARD} 积分，连续第 7 天额外 +${cr.streakBonus || 30}。当前连续 ${cr.streak || 0} 天。AI 一键成片 / AE 特效 ${cr.costPlan || VE_COST_PLAN} 积分/次，AI 标题封面 ${cr.costMeta || VE_COST_META} 积分/次；失败自动退积分。`;
    } else if (this.creditsErr) {
      d.creditsNote.textContent = '积分读取失败：' + this.creditsErr;
      d.signin.disabled = true;
    }
  }

  // ---------- 时间轴渲染 ----------
  renderTimeline() {
    if (!this.dom) return;
    const dur = Math.max(0.1, this.timelineDur());
    const sc = this.dom.timelineScroll;
    const avail = Math.max(120, (sc.clientWidth || 600) - 42 - 8);
    let pps = (avail / dur) * this.zoom;
    pps = Math.max(4, pps);
    this.pps = pps;
    const contentW = Math.max(sc.clientWidth || 300, 42 + dur * pps + 12);
    this.dom.timeline.style.width = contentW + 'px';
    // 刻度
    const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
    let step = steps[steps.length - 1];
    for (const s of steps) { if (s * pps >= 54) { step = s; break; } }
    let rulerHtml = '';
    for (let t = 0; t <= dur + 0.001; t += step) { rulerHtml += `<div class="tme-tick" style="left:${42 + t * pps}px">${veTimeShort(t)}</div>`; }
    this.dom.ruler.innerHTML = rulerHtml;
    // 视频片段
    let acc = 0, clipsHtml = '';
    this.state.clips.forEach((c, i) => {
      const cd = Math.max(0.05, (c.end - c.start) / c.speed);
      const cols = VEColorFilters[c.filter] || VEColorFilters.none;
      const sel = c.id === this.selectedClipId ? ' on' : '';
      clipsHtml += `<div class="tme-clip${sel}" data-id="${c.id}" style="left:${acc * pps}px;width:${Math.max(6, cd * pps)}px;--c1:${cols[0]};--c2:${cols[1]}" title="片段 ${i + 1} · ${this.filterName(c.filter)} · ${c.speed}x"><span>${i + 1} · ${veTimeShort(0)}-${veTimeShort(c.end - c.start)}${c.speed !== 1 ? ' ' + c.speed + 'x' : ''}${c.filter !== 'none' ? ' · ' + this.filterName(c.filter) : ''}</span><div class="tme-trim tme-trim-l" data-id="${c.id}" data-side="l"></div><div class="tme-trim tme-trim-r" data-id="${c.id}" data-side="r"></div></div>`;
      acc += cd;
    });
    this.dom.clipsEl.innerHTML = clipsHtml;
    // 文字 / 贴纸块
    let th = '';
    for (const x of this.state.texts) {
      const w = Math.max(8, (x.t1 - x.t0) * pps);
      th += `<div class="tme-block tme-text-block${x.id === this.selectedTextId ? ' on' : ''}" data-tid="${x.id}" style="left:${x.t0 * pps}px;width:${w}px" title="文字：${String(x.text || '').replace(/"/g, '')}">T ${String(x.text || '文字').replace(/\n/g, ' ').slice(0, 20)}</div>`;
    }
    this.dom.textsEl.innerHTML = th;
    let sh = '';
    for (const x of this.state.stickers) {
      const w = Math.max(8, (x.t1 - x.t0) * pps);
      sh += `<div class="tme-block tme-sticker-block${x.id === this.selectedStickerId ? ' on' : ''}" data-sid="${x.id}" style="left:${x.t0 * pps}px;width:${w}px" title="贴纸 ${x.emoji}">${x.emoji} ${veTimeShort(x.t1 - x.t0)}</div>`;
    }
    this.dom.stickersEl.innerHTML = sh;
    let fh = '';
    for (const x of (this.state.effects || [])) {
      const w = Math.max(8, (x.t1 - x.t0) * pps);
      const def = this.fxDef(x.type);
      fh += `<div class="tme-block tme-fx-block${x.id === this.selectedEffectId ? ' on' : ''}" data-fid="${x.id}" style="left:${x.t0 * pps}px;width:${w}px" title="AE 特效：${def.name}">FX ${def.name}${Array.isArray(x.keyframes) && x.keyframes.length ? ' ◆' + x.keyframes.length : ''}</div>`;
    }
    if (this.dom.effectsEl) this.dom.effectsEl.innerHTML = fh;
    this.dom.audioEl.innerHTML = (this.state.music.enabled && this.state.music.buffer) ? `<div class="tme-audio-block">${String(this.state.music.name || '背景音乐')} · 循环 · 音量 ${Math.round(this.state.music.volume * 100)}%</div>` : '';
    this.updatePlayheadUI();
    this.updateTimeUI();
  }
  setZoom(z) { this.zoom = veClamp(z, 1, 6); this.renderTimeline(); }

  // ---------- 时间轴交互 ----------
  timelineTimeFromEvent(e) {
    const rect = this.dom.timeline.getBoundingClientRect();
    const x = e.clientX - rect.left - 42;
    return veClamp(x / (this.pps || 20), 0, this.timelineDur());
  }
  onTimelineDown(e) {
    if (this.closed) return;
    const target = e.target;
    const trim = target.closest && target.closest('.tme-trim');
    if (trim) {
      e.preventDefault(); e.stopPropagation();
      const c = this.state.clips.find(x => x.id === trim.getAttribute('data-id')); if (!c) return;
      this.selectedClipId = c.id; this.selectedTextId = null; this.selectedStickerId = null; this.selectedEffectId = null;
      this.pushHistory();
      this.tlDrag = { kind: 'trim', side: trim.getAttribute('data-side'), clip: c, x0: e.clientX, start0: c.start, end0: c.end, pps0: this.pps };
      try { this.dom.timelineScroll.setPointerCapture(e.pointerId); } catch (er) { }
      this.syncBasicControls(); this.renderTimeline(); this.drawPreview();
      return;
    }
    const clipEl = target.closest && target.closest('.tme-clip');
    if (clipEl) {
      this.pause();
      this.selectedClipId = clipEl.getAttribute('data-id'); this.selectedTextId = null; this.selectedStickerId = null; this.selectedEffectId = null;
      this.syncBasicControls(); this.syncTextControls(); this.syncStickerControls(); this.syncAeControls(); this.renderTimeline();
      return;
    }
    const tEl = target.closest && target.closest('.tme-text-block');
    if (tEl) {
      this.pause();
      const id = tEl.getAttribute('data-tid'), it = this.state.texts.find(x => x.id === id);
      if (!it) return;
      this.selectedTextId = id; this.selectedStickerId = null; this.selectedEffectId = null;
      this.pushHistory();
      this.tlDrag = { kind: 'text', item: it, x0: e.clientX, t00: it.t0, t10: it.t1, pps0: this.pps, moved: false };
      try { this.dom.timelineScroll.setPointerCapture(e.pointerId); } catch (er) { }
      this.switchTab('text'); this.syncTextControls(); this.renderTimeline();
      return;
    }
    const sEl = target.closest && target.closest('.tme-sticker-block');
    if (sEl) {
      this.pause();
      const id = sEl.getAttribute('data-sid'), it = this.state.stickers.find(x => x.id === id);
      if (!it) return;
      this.selectedStickerId = id; this.selectedTextId = null; this.selectedEffectId = null;
      this.pushHistory();
      this.tlDrag = { kind: 'sticker', item: it, x0: e.clientX, t00: it.t0, t10: it.t1, pps0: this.pps, moved: false };
      try { this.dom.timelineScroll.setPointerCapture(e.pointerId); } catch (er) { }
      this.switchTab('sticker'); this.syncStickerControls(); this.renderTimeline();
      return;
    }
    const fEl = target.closest && target.closest('.tme-fx-block');
    if (fEl) {
      e.preventDefault(); e.stopPropagation();
      this.pause();
      const id = fEl.getAttribute('data-fid'), it = (this.state.effects || []).find(x => x.id === id);
      if (!it) return;
      this.selectedEffectId = id; this.selectedTextId = null; this.selectedStickerId = null;
      this.pushHistory();
      this.tlDrag = { kind: 'effect', item: it, x0: e.clientX, t00: it.t0, t10: it.t1, pps0: this.pps, moved: false };
      try { this.dom.timelineScroll.setPointerCapture(e.pointerId); } catch (er) { }
      this.switchTab('ae'); this.syncTextControls(); this.syncStickerControls(); this.syncAeControls(); this.renderTimeline(); this.drawPreview();
      return;
    }
    // 点空白 / 刻度 / 轨道背景：跳转播放头
    const t = this.timelineTimeFromEvent(e);
    this.seek(t);
    this.tlDrag = { kind: 'seek', pps0: this.pps };
    try { this.dom.timelineScroll.setPointerCapture(e.pointerId); } catch (er) { }
  }
  onTimelineMove(e) {
    const d = this.tlDrag; if (!d) return;
    if (d.kind === 'trim') {
      const dtl = (e.clientX - d.x0) / (d.pps0 || this.pps || 20);
      const c = d.clip, speed = c.speed || 1;
      const minSrc = 0.2 * speed;
      if (d.side === 'l') c.start = veClamp(d.start0 + dtl * speed, 0, d.end0 - minSrc);
      else c.end = veClamp(d.end0 + dtl * speed, d.start0 + minSrc, this.duration);
      c.start = Math.round(c.start * 100) / 100; c.end = Math.round(c.end * 100) / 100;
      this.renderTimeline(); this.syncBasicControls(); this.drawPreview();
      this.updateTimeUI();
    } else if (d.kind === 'text' || d.kind === 'sticker' || d.kind === 'effect') {
      const dtt = (e.clientX - d.x0) / (d.pps0 || this.pps || 20);
      if (Math.abs(e.clientX - d.x0) > 2) d.moved = true;
      const len = d.t10 - d.t00, max = this.timelineDur();
      const nt0 = veClamp(d.t00 + dtt, 0, Math.max(0, max - Math.min(len, max)));
      d.item.t0 = Math.round(nt0 * 100) / 100; d.item.t1 = Math.round((nt0 + len) * 100) / 100;
      this.renderTimeline(); if (d.kind === 'text') this.syncTextControls(); else if (d.kind === 'sticker') this.syncStickerControls(); else this.syncAeControls();
      this.drawPreview();
    } else if (d.kind === 'seek') {
      this.seek(this.timelineTimeFromEvent(e));
    }
  }
  onTimelineUp(e) {
    if (this.tlDrag && this.tlDrag.kind !== 'seek' && this.tlDrag.kind !== 'trim') this.pushHistory();
    this.tlDrag = null;
  }

  // ---------- 剪辑操作 ----------
  doAction(act) {
    if (act === 'split') this.splitAtPlayhead();
    else if (act === 'del') this.deleteSelected();
    else if (act === 'left' || act === 'right') this.moveSelectedClip(act === 'left' ? -1 : 1);
    else if (act === 'undo') this.undo();
    else if (act === 'redo') this.redo();
    else if (act === 'zoom-in') this.setZoom(this.zoom * 1.35);
    else if (act === 'zoom-out') this.setZoom(this.zoom / 1.35);
  }
  splitAtPlayhead() {
    const t = this.playhead, info = this.clipAt(t);
    if (!info) return;
    const c = info.clip, srcCut = info.srcTime;
    if (srcCut - c.start < 0.15 || c.end - srcCut < 0.15) { this.toast('播放头离片段边缘太近，先把播放头移到片段中间再分割', 'err'); return; }
    this.pause(); this.pushHistory();
    const idx = this.state.clips.indexOf(c);
    const right = { id: veUid(), start: srcCut, end: c.end, speed: c.speed, filter: c.filter };
    c.end = srcCut;
    this.state.clips.splice(idx + 1, 0, right);
    this.selectedClipId = right.id;
    this.refreshAll(); this.seek(t); this.toast('已分割成两段', 'ok');
  }
  deleteSelected() {
    if (this.selectedTextId) {
      this.pushHistory(); this.state.texts = this.state.texts.filter(x => x.id !== this.selectedTextId); this.selectedTextId = null;
      this.refreshAll(); this.toast('已删除文字'); return;
    }
    if (this.selectedStickerId) {
      this.pushHistory(); this.state.stickers = this.state.stickers.filter(x => x.id !== this.selectedStickerId); this.selectedStickerId = null;
      this.refreshAll(); this.toast('已删除贴纸'); return;
    }
    if (this.selectedEffectId) {
      this.pushHistory(); this.state.effects = (this.state.effects || []).filter(x => x.id !== this.selectedEffectId); this.selectedEffectId = null;
      this.refreshAll(); this.toast('已删除 AE 特效'); return;
    }
    const c = this.selectedClip(); if (!c) return;
    if (this.state.clips.length <= 1) { this.toast('至少要保留一个视频片段；想剪短可以拖片段两端裁剪', 'err'); return; }
    this.pause(); this.pushHistory();
    const idx = this.state.clips.indexOf(c);
    this.state.clips.splice(idx, 1);
    const next = this.state.clips[Math.min(idx, this.state.clips.length - 1)];
    this.selectedClipId = next.id;
    const dur = this.timelineDur();
    if (this.playhead > dur) this.playhead = dur;
    this.refreshAll(); this.seek(this.playhead); this.toast('已删除片段');
  }
  moveSelectedClip(dir) {
    const c = this.selectedClip(); if (!c) return;
    const idx = this.state.clips.indexOf(c), ni = idx + dir;
    if (ni < 0 || ni >= this.state.clips.length) return;
    this.pushHistory();
    this.state.clips.splice(idx, 1); this.state.clips.splice(ni, 0, c);
    this.refreshAll(); this.seek(this.playhead);
  }
  setClipSpeed(v) {
    const c = this.selectedClip(); if (!c) return;
    v = veClamp(veNum(v, 1), 0.25, 4);
    if (Math.abs(c.speed - v) < 0.001) return;
    this.pushHistory(); c.speed = v;
    const dur = this.timelineDur(); if (this.playhead > dur) this.playhead = dur;
    this.refreshAll(); this.seek(this.playhead);
  }
  setClipFilter(id) {
    const c = this.selectedClip(); if (!c) return;
    if (!VEFilters.find(f => f.id === id)) id = 'none';
    if (c.filter === id) return;
    this.pushHistory(); c.filter = id;
    this.refreshAll(); this.seek(this.playhead);
  }

  // ---------- 文字 / 贴纸 ----------
  addText() {
    const dur = Math.max(0.3, this.timelineDur());
    const t0 = veClamp(this.playhead, 0, Math.max(0, dur - 0.3));
    const t1 = Math.min(dur, t0 + 3);
    const it = { id: veUid(), text: '点击这里输入文字', t0, t1: Math.max(t0 + 0.3, t1), x: 0.5, y: 0.8, size: 7, color: '#ffffff', bg: true, fade: true };
    this.pushHistory(); this.state.texts.push(it); this.selectedTextId = it.id; this.selectedStickerId = null;
    this.switchTab('text'); this.refreshAll();
    setTimeout(() => { try { this.dom.textContent.focus(); this.dom.textContent.select(); } catch (e) { } }, 30);
  }
  addSticker(emoji) {
    const dur = Math.max(0.3, this.timelineDur());
    const t0 = veClamp(this.playhead, 0, Math.max(0, dur - 0.3));
    const t1 = Math.min(dur, t0 + 2.5);
    const it = { id: veUid(), emoji: String(emoji || '🔥'), t0, t1: Math.max(t0 + 0.3, t1), x: 0.8, y: 0.25, size: 14, fade: true };
    this.pushHistory(); this.state.stickers.push(it); this.selectedStickerId = it.id; this.selectedTextId = null;
    this.refreshAll(); this.toast('已添加贴纸 ' + it.emoji, 'ok');
  }

  // ---------- AE 特效合成 ----------
  addEffect(type) {
    const def = VEEffects.find(e => e.id === type); if (!def) return;
    this.pause();
    const dur = Math.max(0.3, this.timelineDur());
    let t0 = veClamp(this.playhead, 0, Math.max(0, dur - 0.15));
    let t1 = Math.min(dur, t0 + 2.5);
    if (t1 - t0 < 0.3) { t0 = Math.max(0, dur - 2.5); t1 = dur; }
    const it = { id: veUid(), type: def.id, t0: +t0.toFixed(2), t1: +t1.toFixed(2), intensity: def.def, fade: true, cx: 0.5, cy: 0.5, keyframes: [] };
    this.pushHistory(); this.state.effects.push(it);
    this.selectedEffectId = it.id; this.selectedTextId = null; this.selectedStickerId = null;
    this.switchTab('ae'); this.refreshAll(); this.drawPreview();
    this.toast('已添加 AE 特效「' + def.name + '」，可在时间轴上拖动调整', 'ok');
  }
  addKeyframe() {
    const it = this.selectedEffect(); if (!it) return;
    const raw = veClamp(veNum(this.dom.fxKfVal.value, 1), 0, 2);
    const t = +veClamp(this.playhead, it.t0, it.t1).toFixed(2);
    this.pushHistory();
    if (!Array.isArray(it.keyframes)) it.keyframes = [];
    const ex = it.keyframes.find(k => Math.abs(k.t - t) < 0.06);
    if (ex) ex.v = +raw.toFixed(2); else it.keyframes.push({ t, v: +raw.toFixed(2) });
    it.keyframes.sort((a, b) => a.t - b.t);
    this.syncAeControls(); this.renderTimeline(); this.drawPreview();
    this.toast('关键帧：' + veFxSec(t) + ' ×' + raw.toFixed(2), 'ok');
  }
  fxAmountAt(e, t) {
    if (!e || t < e.t0 - 0.001 || t > e.t1 + 0.001) return 0;
    let mult = 1; const kfs = Array.isArray(e.keyframes) ? e.keyframes : [];
    if (kfs.length === 1) mult = veClamp(veNum(kfs[0].v, 1), 0, 2);
    else if (kfs.length >= 2) {
      if (t <= kfs[0].t) mult = veNum(kfs[0].v, 1);
      else if (t >= kfs[kfs.length - 1].t) mult = veNum(kfs[kfs.length - 1].v, 1);
      else {
        for (let i = 0; i < kfs.length - 1; i++) {
          const a = kfs[i], b = kfs[i + 1];
          if (t >= a.t && t <= b.t) { const u = (t - a.t) / Math.max(0.001, b.t - a.t); mult = veNum(a.v, 1) + (veNum(b.v, 1) - veNum(a.v, 1)) * u; break; }
        }
      }
    }
    let env = 1;
    if (e.fade !== false) {
      const pad = Math.min(0.18, (e.t1 - e.t0) * 0.25);
      if (pad > 0.001) env = veClamp(Math.min((t - e.t0) / pad, (e.t1 - t) / pad), 0, 1);
    }
    return veClamp(veNum(e.intensity, 0.5) * veClamp(mult, 0, 2) * env, 0, 12);
  }
  applyAiAe(ae) {
    if (!ae || !Array.isArray(ae.effects)) return false;
    const dur = Math.max(0.3, this.timelineDur());
    const out = [];
    for (const raw of ae.effects.slice(0, 10)) {
      if (!raw || typeof raw !== 'object') continue;
      const def = VEEffects.find(e => e.id === String(raw.type || '').toLowerCase()); if (!def) continue;
      let s = veClamp(veNum(raw.start, 0), 0, dur);
      let e = veClamp(veNum(raw.end, s + 1), 0, dur);
      if (e - s < 0.15) continue;
      const intensity = +veClamp(veNum(raw.intensity, def.def), 0.05, def.max).toFixed(2);
      const kfs = [];
      if (Array.isArray(raw.keyframes)) {
        for (const k of raw.keyframes.slice(0, 6)) {
          if (!k || typeof k !== 'object') continue;
          kfs.push({ t: +veClamp(veNum(k.t, s), s, e).toFixed(2), v: +veClamp(veNum(k.v, 1), 0, 2).toFixed(2) });
        }
        kfs.sort((a, b) => a.t - b.t);
      }
      out.push({
        id: veUid(), type: def.id, t0: +s.toFixed(2), t1: +e.toFixed(2), intensity, fade: raw.fade !== false,
        cx: +veClamp(veNum(raw.cx, 0.5), 0.05, 0.95).toFixed(2), cy: +veClamp(veNum(raw.cy, 0.5), 0.05, 0.95).toFixed(2),
        keyframes: kfs
      });
      if (out.length >= 8) break;
    }
    this.state.effects = out;
    this.selectedEffectId = out[0] ? out[0].id : null;
    this.selectedTextId = null; this.selectedStickerId = null;
    return out.length > 0;
  }

  // ---------- 音乐 ----------
  async ensureAudio() {
    if (this.actx) { try { if (this.actx.state === 'suspended' && !this.exporting) await this.actx.resume(); } catch (e) { } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.actx = new AC();
    try {
      this.videoSrc = this.actx.createMediaElementSource(this.video);
      this.videoGain = this.actx.createGain(); this.videoGain.gain.value = 1;
      this.videoSrc.connect(this.videoGain); this.videoGain.connect(this.actx.destination);
      this.recordBus = this.actx.createGain(); this.recordBus.gain.value = 1;
      this.videoGain.connect(this.recordBus);
      this.exportDest = this.actx.createMediaStreamDestination();
      this.recordBus.connect(this.exportDest);
    } catch (e) { this.videoSrc = null; this.exportDest = null; }
    this.musicGain = this.actx.createGain(); this.musicGain.gain.value = this.state.music.volume;
    this.musicGain.connect(this.actx.destination);
    if (this.recordBus) this.musicGain.connect(this.recordBus);
    try { if (this.actx.state === 'suspended') await this.actx.resume(); } catch (e) { }
  }
  updateMusicGain() {
    try { if (this.musicGain) this.musicGain.gain.value = this.state.music.enabled ? this.state.music.volume : 0; } catch (e) { }
  }
  stopMusicNode() { try { if (this.musicNode) { this.musicNode.onended = null; this.musicNode.stop(); } } catch (e) { } this.musicNode = null; }
  startMusicAt(offset) {
    this.stopMusicNode();
    const m = this.state.music;
    if (!m.enabled || !m.buffer || !this.actx || !this.musicGain) return;
    try {
      this.updateMusicGain();
      const src = this.actx.createBufferSource(); src.buffer = m.buffer; src.loop = true;
      src.connect(this.musicGain);
      const bd = Math.max(0.05, src.buffer.duration || 8);
      src.start(0, ((Math.max(0, offset) % bd) + bd) % bd);
      this.musicNode = src;
    } catch (e) { }
  }
  async chooseMood(mood) {
    await this.ensureAudio().catch(() => { });
    if (mood === 'none' || !VEBgmPresets[mood]) {
      const wasPlaying = this.playing;
      this.state.music = { name: '', mood: 'none', buffer: null, volume: this.state.music.volume || 0.22, enabled: false };
      this.renderTimeline(); this.syncMusicControls();
      if (wasPlaying) this.startMusicAt(this.playhead);
      this.toast('已关闭背景音乐'); return;
    }
    const prevMood = this.state.music.mood, wasPlaying = this.playing;
    this.state.music.mood = mood; this.state.music.name = VEBgmPresets[mood].name; this.state.music.enabled = true;
    if (this.state.music.buffer && prevMood !== mood) this.state.music.buffer = null;
    this.syncMusicControls(); this.renderTimeline();
    try {
      if (!this.bgmCache[mood]) this.bgmCache[mood] = await veMakeBgm(mood);
      if (this.closed) return;
      if (this.state.music.mood === mood) {
        this.state.music.buffer = this.bgmCache[mood]; this.state.music.name = VEBgmPresets[mood].name; this.state.music.enabled = true;
        this.syncMusicControls(); this.renderTimeline(); this.updateMusicGain();
        if (wasPlaying || this.playing) { this.startMusicAt(this.playhead); }
        this.toast('已添加背景音乐：' + this.state.music.name, 'ok');
      }
    } catch (e) {
      this.state.music.buffer = null; this.state.music.enabled = false;
      this.syncMusicControls(); this.toast('音乐合成失败：' + (e && e.message || e) + '，可以上传本地 MP3', 'err');
    }
  }
  async uploadMusic(input) {
    const f = input && input.files && input.files[0]; if (!f) return;
    if (f.size > 25 * 1024 * 1024) { this.toast('音乐文件太大了（最多 25MB）', 'err'); input.value = ''; return; }
    try {
      await this.ensureAudio();
      const arr = await f.arrayBuffer();
      const buf = await new Promise((res, rej) => {
        if (!this.actx) throw new Error('浏览器不支持音频');
        this.actx.decodeAudioData(arr, res, rej);
      });
      const wasPlaying = this.playing;
      this.state.music = { name: f.name.replace(/\.[^.]+$/, '').slice(0, 30), mood: 'custom', buffer: buf, volume: this.state.music.volume || 0.22, enabled: true };
      this.syncMusicControls(); this.renderTimeline(); this.updateMusicGain();
      if (wasPlaying) this.startMusicAt(this.playhead);
      this.toast('已上传音乐：' + this.state.music.name, 'ok');
    } catch (e) {
      this.toast('读取音乐失败：' + (e && e.message || e), 'err');
    }
    input.value = '';
  }

  // ---------- 播放 / 预览 ----------
  async togglePlay() { if (this.playing) this.pause(); else await this.play(); }
  async play() {
    if (this.playing || this.closed || this.exporting) return;
    const dur = this.timelineDur(); if (dur <= 0.05) return;
    this.ensureAudio().then(() => { if (this.playing && this.actx) { this.startMusicAt(this.playhead); } }).catch(() => { });
    if (this.playhead >= dur - 0.06) this.playhead = 0;
    this.playing = true; this.playStartWall = performance.now(); this.playStartT = this.playhead; this.previewClipIdx = -1;
    this.startMusicAt(this.playhead);
    this.syncPreviewVideo(true);
    this.dom.play.textContent = '暂停';
    this.loopPreview();
  }
  pause(keepTime) {
    if (this.playing) {
      const t = this.currentTimelineT();
      this.playing = false;
      if (keepTime !== false) this.playhead = veClamp(t, 0, this.timelineDur());
      cancelAnimationFrame(this.raf);
      try { this.video.pause(); } catch (e) { }
      this.stopMusicNode();
    } else if (!this.exporting) { try { this.video.pause(); } catch (e) { } }
    if (this.dom) { this.dom.play.textContent = '播放'; }
    this.updateTimeUI(); this.drawPreview();
  }
  finishPreviewEnd() {
    this.playing = false; cancelAnimationFrame(this.raf); this.playhead = this.timelineDur();
    try { this.video.pause(); } catch (e) { }
    this.stopMusicNode(); this.dom.play.textContent = '播放'; this.updateTimeUI(); this.drawPreview();
  }
  currentTimelineT() { return this.playStartT + (performance.now() - this.playStartWall) / 1000; }
  loopPreview() {
    if (!this.playing || this.closed) return;
    const dur = this.timelineDur(), t = this.currentTimelineT();
    if (t >= dur) { this.finishPreviewEnd(); return; }
    this.playhead = t;
    this.syncPreviewVideo(false);
    this.drawPreview();
    this.updateTimeUI();
    // 播放头超出可视区时自动滚动
    try {
      const sc = this.dom.timelineScroll, px = 42 + t * this.pps;
      if (px > sc.scrollLeft + sc.clientWidth - 20) sc.scrollLeft = px - sc.clientWidth + 60;
    } catch (e) { }
    this.raf = requestAnimationFrame(() => this.loopPreview());
  }
  syncPreviewVideo(force) {
    try {
      const info = this.clipAt(Math.min(this.playhead, Math.max(0, this.timelineDur() - 0.001)));
      if (!info) return;
      if (force || info.idx !== this.previewClipIdx) {
        const prevClip = this.previewClipIdx >= 0 ? this.state.clips[this.previewClipIdx] : null;
        const continuous = !force && prevClip && Math.abs((prevClip.speed || 1) - info.clip.speed) < 0.01 && Math.abs(this.video.currentTime - info.srcTime) < 0.4;
        this.previewClipIdx = info.idx;
        if (!continuous) { try { this.video.currentTime = Math.max(0, Math.min(this.duration - 0.02, info.srcTime)); } catch (e) { } }
        try { this.video.playbackRate = info.clip.speed || 1; } catch (e) { }
        const p = this.video.play(); if (p && p.catch) p.catch(() => { });
      } else if (this.video.paused && !this.video.ended) {
        const p = this.video.play(); if (p && p.catch) p.catch(() => { });
      }
    } catch (e) { }
  }
  seek(t) {
    if (this.closed) return;
    if (this.playing) this.pause(false);
    const dur = Math.max(0, this.timelineDur());
    this.playhead = veClamp(Number(t) || 0, 0, dur);
    const info = this.clipAt(Math.min(this.playhead, Math.max(0, dur - 0.0001)));
    if (info) {
      this.previewClipIdx = info.idx;
      try { this.video.playbackRate = info.clip.speed || 1; } catch (e) { }
      let st = Math.max(0, Math.min(Math.max(0, this.duration - 0.02), info.srcTime));
      // 暂停在 0 秒时浏览器不一定把第一帧解码到 video 元素上（会显示黑屏），往后挪一帧触发 seeked 重绘
      if (!this.playing && st < 0.001 && this.duration > 0.12) st = 0.04;
      try { this.video.currentTime = st; } catch (e) { }
    } else { this.previewClipIdx = -1; }
    this.updateTimeUI(); this.drawPreview();
  }

  // ---------- 画面绘制 ----------
  drawFrame(ctx, W, H, t, vid) {
    // 1) 先把当前视频帧（含滤镜）画到离屏画布，AE 特效都基于这张干净底图合成
    let fx = this._fxCanvas;
    if (!fx) { fx = this._fxCanvas = document.createElement('canvas'); }
    if (fx.width !== W || fx.height !== H) { fx.width = W; fx.height = H; }
    const fctx = fx.getContext('2d');
    fctx.save(); fctx.fillStyle = '#000'; fctx.fillRect(0, 0, W, H);
    const info = this.clipAt(t);
    if (info && vid && vid.readyState >= 2) {
      const flt = VEFilters.find(f => f.id === info.clip.filter) || VEFilters[0];
      const vw = vid.videoWidth || 16, vh = vid.videoHeight || 9;
      const sc = Math.min(W / vw, H / vh), dw = vw * sc, dh = vh * sc, dx = (W - dw) / 2, dy = (H - dh) / 2;
      try { fctx.filter = flt.css || 'none'; fctx.drawImage(vid, dx, dy, dw, dh); } catch (e) { }
      fctx.filter = 'none';
    }
    fctx.restore();

    // 2) 收集当前时间点生效的 AE 特效层
    const ev = {};
    for (const e of (this.state.effects || [])) {
      const a = this.fxAmountAt(e, t);
      if (a > 0.0005) { (ev[e.type] || (ev[e.type] = [])).push({ e, a }); }
    }
    let scale = 1, rot = 0, shx = 0, shy = 0, focusX = 0.5, focusY = 0.5, blurAmt = 0;
    for (const { e, a } of (ev.zoom || [])) { scale *= (1 + 0.35 * a); focusX = veClamp(veNum(e.cx, 0.5), 0.05, 0.95); focusY = veClamp(veNum(e.cy, 0.5), 0.05, 0.95); }
    for (const { a } of (ev.rotate || [])) rot += a;
    for (const { a } of (ev.shake || [])) {
      const seed = Math.floor(t * 30);
      shx += (veRnd(seed * 13 + 7) * 2 - 1) * W * 0.02 * a;
      shy += (veRnd(seed * 13 + 11) * 2 - 1) * W * 0.02 * a;
    }
    for (const { a } of (ev.blur || [])) blurAmt += a;

    ctx.save();
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const ax = W * focusX, ay = H * focusY;
    ctx.translate(ax + shx, ay + shy); ctx.rotate(rot * Math.PI / 180); ctx.scale(scale, scale); ctx.translate(-ax, -ay);
    if (blurAmt > 0) { try { ctx.filter = 'blur(' + (H * 0.009 * Math.min(1.5, blurAmt)).toFixed(1) + 'px)'; } catch (e) { } }
    try { ctx.drawImage(fx, 0, 0, W, H); } catch (e) { }
    ctx.filter = 'none';
    ctx.restore();

    // 3) RGB 色散 / 故障切片 / 速度线（叠在视频画面上、文字贴纸下方）
    const applyBaseTf = () => { ctx.translate(ax + shx, ay + shy); ctx.rotate(rot * Math.PI / 180); ctx.scale(scale, scale); ctx.translate(-ax, -ay); };
    for (const { a } of (ev.rgb || [])) {
      const shift = W * 0.012 * a;
      ctx.save(); applyBaseTf();
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(0.5, 0.2 + 0.26 * a);
      try { ctx.filter = 'sepia(1) saturate(10) hue-rotate(-55deg)'; ctx.drawImage(fx, -shift, 0, W, H); } catch (e) { }
      try { ctx.filter = 'sepia(1) saturate(10) hue-rotate(130deg)'; ctx.drawImage(fx, shift, 0, W, H); } catch (e) { }
      ctx.filter = 'none'; ctx.restore();
    }
    for (const { a } of (ev.glitch || [])) {
      const seed = Math.floor(t * 18) + 1; let rnd = seed * 9301 + 49297;
      const next = () => { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; };
      ctx.save(); applyBaseTf();
      for (let i = 0; i < 7; i++) {
        const y = Math.floor(next() * H), h = Math.max(4, Math.floor(next() * H * 0.08));
        const dx = (next() * 2 - 1) * W * 0.06 * a;
        try { ctx.drawImage(fx, 0, y, W, h, dx, y, W, h); } catch (e) { }
      }
      ctx.restore();
    }
    for (const { a } of (ev.speedlines || [])) {
      const seed = Math.floor(t * 15) + 3; let rnd = seed * 1103515245 + 12345;
      const next = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,' + Math.min(0.65, 0.12 + 0.3 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, W / 620);
      for (let i = 0; i < 26; i++) {
        const ang = next() * Math.PI * 2;
        const r0 = Math.max(W, H) * (0.42 + next() * 0.24), r1 = r0 + Math.max(W, H) * (0.12 + next() * 0.26);
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(ang) * r0, H / 2 + Math.sin(ang) * r0 * 0.72);
        ctx.lineTo(W / 2 + Math.cos(ang) * r1, H / 2 + Math.sin(ang) * r1 * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4) 文字、贴纸保持正向叠加
    this.drawTextsAt(ctx, W, H, t);
    this.drawStickersAt(ctx, W, H, t);

    // 5) 画面后期层：扫描线 / 暗角 / 胶片颗粒 / 电影黑边 / 闪白
    for (const { a } of (ev.scanlines || [])) {
      const sp = Math.max(2, Math.round(H / 180));
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.62, 0.42 * a).toFixed(3) + ')';
      for (let y = 0; y < H; y += sp) ctx.fillRect(0, y, W, Math.max(1, Math.floor(sp / 2)));
      ctx.restore();
    }
    for (const { a } of (ev.vignette || [])) {
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.6, 'rgba(0,0,0,' + Math.min(0.45, 0.32 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,' + Math.min(0.94, 0.88 * a).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    for (const { a } of (ev.grain || [])) {
      try {
        if (!this._grainCanvas) {
          const gc = document.createElement('canvas'); gc.width = 96; gc.height = 96;
          const g2 = gc.getContext('2d'), im = g2.createImageData(96, 96);
          for (let i = 0; i < 96 * 96; i++) { const v = Math.floor(veRnd(i * 3.17 + 0.7) * 255); im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
          g2.putImageData(im, 0, 0); this._grainCanvas = gc;
        }
        const pat = ctx.createPattern(this._grainCanvas, 'repeat');
        if (pat) {
          const fr = Math.floor(t * 24);
          ctx.save(); ctx.globalAlpha = Math.min(0.5, 0.28 * a + 0.04);
          ctx.translate(-Math.floor(veRnd(fr * 7.3) * 96), -Math.floor(veRnd(fr * 11.7) * 96));
          ctx.fillStyle = pat; ctx.fillRect(0, 0, W + 96, H + 96); ctx.restore();
        }
      } catch (e) { }
    }
    for (const { a } of (ev.bars || [])) {
      const bh = Math.min(H * 0.28, H * a * 0.5);
      ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); ctx.restore();
    }
    for (const { a } of (ev.flash || [])) {
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.96, a).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }

    // 6) 片尾轻微黑场淡出（片头不做黑场，暂停在 0 秒时也能看到第一帧）
    const dur = this.timelineDur();
    if (dur > 0.5 && dur - t < 0.32) {
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + (1 - Math.max(0, dur - t) / 0.32).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }
  wrapLines(ctx, text, maxW) {
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      if (!raw) { out.push(''); continue; }
      let line = '';
      for (const ch of Array.from(raw)) {
        if (line && ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch;
      }
      out.push(line);
    }
    return out.slice(0, 4);
  }
  drawTextsAt(ctx, W, H, t) {
    for (const x of this.state.texts) {
      if (t < x.t0 || t > x.t1) continue;
      let alpha = 1;
      if (x.fade !== false) alpha = Math.min(1, (t - x.t0) / 0.22, (x.t1 - t) / 0.22);
      alpha = veClamp(alpha, 0, 1); if (alpha <= 0) continue;
      ctx.save(); ctx.globalAlpha = alpha;
      const fs = Math.max(10, H * (Number(x.size) || 7) / 100);
      const font = `900 ${fs}px "Microsoft YaHei","PingFang SC","Noto Sans SC","Heiti SC",sans-serif`;
      ctx.font = font; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const lines = this.wrapLines(ctx, x.text || '', W * 0.9);
      const lh = fs * 1.18, totalH = lines.length * lh;
      const cy0 = H * (Number(x.y) || 0.8) - totalH / 2 + lh / 2;
      const cx = W * (Number(x.x) || 0.5);
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i], y = cy0 + i * lh;
        if (x.bg !== false && ln) {
          const tw = ctx.measureText(ln).width;
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          const px = fs * 0.32, bh = fs * 1.15, bw = tw + px * 2;
          ctx.fillRect(veClamp(cx - bw / 2, 0, W - bw), y - bh / 2, bw, bh);
        }
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, fs * 0.15); ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.strokeText(ln, cx, y);
        ctx.fillStyle = /^#[0-9a-f]{3,8}$/i.test(x.color || '') ? x.color : '#ffffff';
        ctx.fillText(ln, cx, y);
      }
      ctx.restore();
    }
  }
  drawStickersAt(ctx, W, H, t) {
    for (const s of this.state.stickers) {
      if (t < s.t0 || t > s.t1) continue;
      let alpha = 1;
      if (s.fade !== false) alpha = Math.min(1, (t - s.t0) / 0.2, (s.t1 - t) / 0.2);
      alpha = veClamp(alpha, 0, 1); if (alpha <= 0) continue;
      ctx.save(); ctx.globalAlpha = alpha;
      const fs = Math.max(12, H * (Number(s.size) || 14) / 100);
      ctx.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      try { ctx.fillText(String(s.emoji || '🔥'), W * (Number(s.x) || 0.8), H * (Number(s.y) || 0.25)); } catch (e) { }
      ctx.restore();
    }
  }
  drawPreview() {
    if (!this.dom || this.closed) return;
    try { this.drawFrame(this.pctx, this.pcanvas.width, this.pcanvas.height, this.playhead, this.video); } catch (e) { }
  }

  // ---------- 封面 ----------
  scheduleCover(force) {
    if (this.closed || !this.dom) return;
    clearTimeout(this._coverTimer);
    this._coverTimer = setTimeout(() => this.renderCover(), force ? 30 : 120);
  }
  coverSeek(t) {
    const v = this.coverVideo;
    return new Promise(resolve => {
      if (!v || v.readyState < 1) return resolve(false);
      t = veClamp(Number(t) || 0, 0, Math.max(0, this.duration - 0.05));
      if (Math.abs(v.currentTime - t) < 0.05 && v.readyState >= 2) return resolve(true);
      let done = false; const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); resolve(v.readyState >= 2 || v.readyState >= 1); };
      v.addEventListener('seeked', fin);
      try { v.currentTime = t; } catch (e) { fin(); }
      setTimeout(fin, 1300);
    });
  }
  async renderCover() {
    if (this.closed || !this.dom) return;
    const seq = ++this._coverSeq;
    const cv = this.coverCanvas, ctx = this.cctx, W = cv.width, H = cv.height;
    let drew = false;
    try { drew = await this.coverSeek(this.state.cover.time); } catch (e) { }
    if (seq !== this._coverSeq || this.closed) return;
    const th = VECoverThemes[this.state.cover.theme] || VECoverThemes.neon;
    ctx.save();
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
    const v = this.coverVideo;
    if (v && v.readyState >= 2) {
      const vw = v.videoWidth || 16, vh = v.videoHeight || 9;
      const sc = Math.max(W / vw, H / vh), dw = vw * sc, dh = vh * sc;
      try { ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh); } catch (e) { }
    }
    // 暗色渐层
    const pos = this.state.cover.position || 'bottom';
    if (pos === 'center') {
      const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.08, W / 2, H / 2, W * 0.68);
      g.addColorStop(0, th.dark + '0.26)'); g.addColorStop(0.62, th.dark + '0.55)'); g.addColorStop(1, th.dark + '0.84)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (pos === 'left') {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, th.dark + '0.9)'); g.addColorStop(0.58, th.dark + '0.52)'); g.addColorStop(1, th.dark + '0.1)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, th.dark + '0.08)'); g.addColorStop(0.48, th.dark + '0.32)'); g.addColorStop(1, th.dark + '0.93)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // 主题色装饰：角落光斑 + 斜条
    ctx.save();
    const glow = ctx.createRadialGradient(W * 0.86, H * 0.1, 10, W * 0.86, H * 0.1, W * 0.42);
    glow.addColorStop(0, th.c1 + 'aa'); glow.addColorStop(0.45, th.c2 + '44'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.75; ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.18; ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.moveTo(W * 0.72, 0); ctx.lineTo(W * 0.86, 0); ctx.lineTo(W * 0.6, H); ctx.lineTo(W * 0.46, H); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 顶部小标
    ctx.save();
    ctx.font = '700 26px "Microsoft YaHei","PingFang SC",sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const badge = 'TinyMC Online · 猫猫虫出动喵';
    const bw = ctx.measureText(badge).width + 34;
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fillRect(38, 30, bw, 46);
    ctx.fillStyle = th.accent; ctx.fillRect(38, 30, 5, 46);
    ctx.fillStyle = '#ffffff'; ctx.fillText(badge, 56, 54);
    ctx.restore();

    const headline = String(this.state.cover.headline || this.state.title || 'TinyMC 精彩瞬间').trim();
    const subtitle = String(this.state.cover.subtitle || '').trim();
    const maxW = pos === 'center' ? W * 0.86 : W * 0.82;
    // 标题字号：根据长度自适应
    let fs = pos === 'bottom' ? 100 : 96;
    if (headline.length > 8) fs = 82; if (headline.length > 12) fs = 68; if (headline.length > 16) fs = 58;
    ctx.save();
    ctx.font = `900 ${fs}px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif`;
    ctx.textBaseline = 'middle';
    const lines = this.wrapLines(ctx, headline, maxW).slice(0, 3);
    const lh = fs * 1.18, blockH = lines.length * lh + (subtitle ? 62 : 0);
    let x = 70, y0 = 0, align = 'left';
    if (pos === 'center') { ctx.textAlign = 'center'; x = W / 2; y0 = H / 2 - blockH / 2 + lh / 2 - 12; }
    else if (pos === 'left') { ctx.textAlign = 'left'; x = 72; y0 = H / 2 - blockH / 2 + lh / 2; }
    else { ctx.textAlign = 'left'; x = 72; y0 = H - blockH - 64 + lh / 2; }
    for (let i = 0; i < lines.length; i++) {
      const ly = y0 + i * lh;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(8, fs * 0.12); ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(lines[i], x, ly);
      const grad = ctx.createLinearGradient(x, ly - fs / 2, x, ly + fs / 2);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, th.sub || '#ffffff');
      ctx.fillStyle = grad; ctx.fillText(lines[i], x, ly);
      ctx.lineWidth = 1.5; ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.55; ctx.strokeText(lines[i], x, ly); ctx.globalAlpha = 1;
    }
    if (subtitle) {
      const sy = y0 + lines.length * lh + 8;
      const sf = Math.max(28, Math.min(42, fs * 0.42));
      ctx.font = `700 ${sf}px "Microsoft YaHei","PingFang SC",sans-serif`;
      ctx.textAlign = align;
      const sw = ctx.measureText(subtitle).width;
      const sx = align === 'center' ? x - sw / 2 : x;
      ctx.fillStyle = th.accent; ctx.fillRect(sx, sy - sf / 2 - 4, 6, sf + 8);
      ctx.lineWidth = Math.max(5, sf * 0.14); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(subtitle, sx + 16, sy);
      ctx.fillStyle = th.sub || '#fff'; ctx.fillText(subtitle, sx + 16, sy);
    }
    ctx.restore();
    // 底部水印 / 游戏标签
    ctx.save();
    ctx.font = '600 22px "Microsoft YaHei",sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4;
    ctx.strokeText('TinyMC · 录屏剪辑', W - 34, H - 26); ctx.fillText('TinyMC · 录屏剪辑', W - 34, H - 26);
    ctx.restore();
    // 生成 PNG blob 供下载/上传
    try {
      this.coverBlob = await new Promise(res => cv.toBlob(b => res(b), 'image/png'));
    } catch (e) { this.coverBlob = null; }
  }
  downloadCover() {
    if (!this.coverBlob) { this.renderCover().then(() => this.downloadCover()); return; }
    veDownload(this.coverBlob, veSafeName(this.state.title || this.state.cover.headline || 'TinyMC 封面') + '-封面.png');
    this.toast('封面 PNG 已开始下载', 'ok');
  }

  // ---------- 积分 / AI ----------
  async loadCredits() {
    if (!EditApi.token()) { this.credits = null; this.creditsErr = ''; this.updateCreditsUI(); return; }
    try {
      const r = await EditApi.status();
      if (this.closed) return;
      this.credits = r; this.points = r.points; this.creditsErr = ''; this.updateCreditsUI();
    } catch (e) {
      if (this.closed) return;
      this.creditsErr = e && e.message || String(e); this.updateCreditsUI();
    }
  }
  async signIn() {
    if (this.signBusy) return;
    if (!EditApi.token()) { this.toast('请先在「皮肤与装饰」里设置玩家名', 'err'); return; }
    this.signBusy = true; this.updateCreditsUI();
    try {
      const r = await EditApi.signin();
      if (r && r.ok) { this.credits = r; this.points = r.points; this.toast(r.message || ('签到成功 +' + (r.reward || VE_SIGN_REWARD) + ' 积分'), 'ok'); }
      else if (r) { this.credits = r; this.points = r.points; this.toast(r.error || '今天已经签到过了', 'err'); }
    } catch (e) { this.toast('签到失败：' + (e && e.message || e), 'err'); }
    this.signBusy = false; this.updateCreditsUI();
  }
  updateAiBusyUi() {
    try {
      this.qa('.tme-ai-plan').forEach(b => { b.disabled = this.aiBusy || this.exporting; b.textContent = this.aiBusy ? 'AI 正在剪辑…' : ('AI 一键成片（' + VE_COST_PLAN + '积分）'); });
      this.qa('.tme-ai-ae').forEach(b => { b.disabled = this.aiBusy || this.exporting; b.textContent = this.aiBusy ? 'AI 正在生成 AE 特效…' : ('AI 生成 AE 特效（' + VE_COST_AE + '积分）'); });
      this.qa('.tme-ai-meta, .tme-ai-meta2').forEach(b => { b.disabled = this.aiBusy || this.exporting; b.textContent = this.aiBusy ? '请稍候…' : ('AI 生成标题和封面（' + VE_COST_META + '积分）'); });
      this.qa('.tme-ai-open, .tme-ai-open2').forEach(b => { b.disabled = this.aiBusy || this.exporting; });
      this.qa('.tme-signin').forEach(b => { if (this.credits) b.disabled = this.signBusy || !!this.credits.signedToday; });
    } catch (e) { }
  }
  async analyzeSamples() {
    const samples = [], N = 14, dur = this.duration;
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = this.objUrl; v.style.display = 'none';
    document.body.appendChild(v);
    const waitEv = (el, ev, ms) => new Promise(res => { let done = false; const fin = () => { if (done) return; done = true; el.removeEventListener(ev, fin); res(); }; el.addEventListener(ev, fin); setTimeout(fin, ms); });
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 27; const ctx = cv.getContext('2d', { willReadFrequently: true });
    let prev = null;
    try {
      await waitEv(v, 'loadedmetadata', 2500);
      for (let i = 0; i < N; i++) {
        if (this.closed) break;
        const t = dur * (i + 0.5) / N;
        await new Promise(res => {
          let done = false; const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); };
          v.addEventListener('seeked', fin); try { v.currentTime = t; } catch (e) { fin(); } setTimeout(fin, 700);
        });
        let bright = 0, motion = 0;
        try {
          ctx.drawImage(v, 0, 0, cv.width, cv.height);
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          const cur = new Uint8Array(cv.width * cv.height);
          for (let j = 0, k = 0; j < d.length; j += 4, k++) { const lum = (d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114); cur[k] = lum; bright += lum; }
          bright = bright / (cv.width * cv.height) / 255 * 100;
          if (prev) { let s = 0; for (let k = 0; k < cur.length; k++) s += Math.abs(cur[k] - prev[k]); motion = s / cur.length / 255 * 100; }
          prev = cur;
        } catch (e) { }
        samples.push({ t: +t.toFixed(1), bright: Math.round(bright), motion: Math.round(motion) });
        this.setAiStatus('正在分析画面节奏 ' + (i + 1) + '/' + N + '…', 'busy');
        await new Promise(r => setTimeout(r, 20));
      }
    } finally { try { v.pause(); v.removeAttribute('src'); v.remove(); } catch (e) { } }
    return samples;
  }
  async runAi(mode) {
    mode = mode === 'meta' ? 'meta' : (mode === 'ae' ? 'ae' : 'plan');
    if (this.aiBusy || this.exporting) return;
    if (!EditApi.token()) { this.switchTab('ai'); this.setAiStatus('请先在「皮肤与装饰」里设置玩家名，才能使用 AI 剪辑积分。', 'err'); this.toast('请先在「皮肤与装饰」里设置玩家名', 'err'); return; }
    if (!this.credits) { await this.loadCredits(); }
    const cost = mode === 'meta' ? VE_COST_META : (mode === 'ae' ? VE_COST_AE : VE_COST_PLAN);
    if (!this.credits) { this.setAiStatus('积分读取失败：' + (this.creditsErr || '请检查网络'), 'err'); return; }
    if (this.credits.points < cost) {
      this.setAiStatus('积分不够啦：需要 ' + cost + ' 积分，当前 ' + this.credits.points + ' 积分。点上面的「签到 +' + (this.credits.signReward || VE_SIGN_REWARD) + '」领取每日积分。', 'err');
      this.toast('积分不够，先签到领积分', 'err'); return;
    }
    this.pause();
    this.aiBusy = true; this.updateAiBusyUi(); this.switchTab('ai');
    try {
      let samples = [];
      if (mode === 'plan' || mode === 'ae') {
        this.setAiStatus(mode === 'ae' ? 'AI 正在分析画面动作，寻找适合加特效的卡点…' : 'AI 正在分析录屏画面（采样运动与亮度）…', 'busy');
        samples = await this.analyzeSamples();
      } else {
        this.setAiStatus('AI 正在根据视频信息和现有文案生成标题与封面…', 'busy');
        // meta 也采少量样本方便封面选帧
        try { samples = await this.analyzeSamples(); } catch (e) { }
      }
      this.setAiStatus(mode === 'ae' ? 'AI 正在编排 AE 特效层和关键帧（约 5~15 秒）…' : (mode === 'plan' ? 'AI 正在想剪辑方案、AE 动效和 B站爆款标题（约 5~15 秒）…' : 'AI 正在整理标题、简介和封面文案（约 3~10 秒）…'), 'busy');
      const prompt = this.dom.aiPrompt ? this.dom.aiPrompt.value.trim() : '';
      const r = await EditApi.aiEdit({
        mode, prompt, duration: this.duration, width: this.srcW, height: this.srcH, name: this.srcName, samples,
        current: mode === 'meta' ? { title: this.state.title, desc: this.state.desc, tags: this.state.tags, cover: this.state.cover } : null
      });
      if (this.closed) return;
      if (r.credits) { this.credits = Object.assign({}, this.credits, r.credits); this.points = r.credits.points; this.updateCreditsUI(); }
      if (!r.ok) {
        if (r.credits) { this.credits = Object.assign({}, this.credits, r.credits); this.updateCreditsUI(); }
        this.setAiStatus((r.error || 'AI 暂时没有返回结果') + (r.needSignin ? '\n点上面的签到按钮领取积分。' : ''), 'err');
        this.toast(r.error || 'AI 失败', 'err'); return;
      }
      this.pushHistory();
      this.applyAiMeta(r);
      let msg = '';
      if (mode === 'plan' && r.plan) {
        this.applyAiPlan(r.plan);
        if (r.ae) this.applyAiAe(r.ae); else { this.state.effects = []; this.selectedEffectId = null; }
        this.switchTab('basic');
        msg = 'AI 一键成片完成！已把剪辑片段、花字、贴纸、BGM' + ((this.state.effects || []).length ? '和 ' + this.state.effects.length + ' 个 AE 特效层' : '') + ' 应用到时间轴，消耗 ' + (r.cost || cost) + ' 积分，可继续手动微调。';
      } else if (mode === 'ae') {
        const okAe = this.applyAiAe(r.ae);
        if (okAe) {
          this.switchTab('ae');
          msg = 'AI 已生成 ' + this.state.effects.length + ' 个 AE 特效层（含关键帧动画）并叠加到时间轴，消耗 ' + (r.cost || cost) + ' 积分，可继续拖动时间块或改强度、关键帧。';
        } else {
          msg = 'AI 没有返回可用的 AE 特效，积分已退回（可刷新积分查看），请重试或换一种描述。';
          this.switchTab('ai');
        }
      } else {
        this.switchTab('cover');
        msg = 'AI 已生成标题、简介、标签和封面文案，消耗 ' + (r.cost || cost) + ' 积分。';
      }
      this.refreshAll();
      if (mode === 'ae' && !(this.state.effects || []).length) { /* 没有有效特效时不强制跳 0 秒 */ }
      else this.seek(0);
      this.scheduleCover(true);
      this.setAiStatus((r.summary ? 'AI 思路：' + r.summary + '\n' : '') + msg, 'ok');
      this.toast(mode === 'plan' ? 'AI 智能剪辑完成，已应用到时间轴' : (mode === 'ae' ? ((this.state.effects || []).length ? 'AI AE 特效已应用到时间轴' : 'AI 没有返回可用特效') : 'AI 标题和封面已生成'), (mode === 'ae' && !(this.state.effects || []).length) ? 'err' : 'ok');
    } catch (e) {
      if (!this.closed) {
        const m = e && e.message || String(e);
        this.setAiStatus('AI 调用失败：' + m + '\n（积分不会被扣除；如果是刚扣了会失败退回，可刷新积分查看）', 'err');
        this.toast('AI 调用失败：' + m, 'err');
        this.loadCredits();
      }
    } finally {
      this.aiBusy = false; if (!this.closed) this.updateAiBusyUi();
    }
  }
  applyAiMeta(r) {
    if (r.title) this.state.title = String(r.title).slice(0, 80);
    if (r.desc) this.state.desc = String(r.desc).slice(0, 500);
    if (Array.isArray(r.tags) && r.tags.length) this.state.tags = r.tags.map(t => String(t).replace(/^#/, '').trim()).filter(Boolean).slice(0, 12).join(' ');
    const c = r.cover && typeof r.cover === 'object' ? r.cover : {};
    const cv = this.state.cover;
    if (c.time !== undefined && Number.isFinite(Number(c.time))) cv.time = veClamp(Number(c.time), 0, Math.max(0, this.duration - 0.05));
    if (c.headline) cv.headline = String(c.headline).slice(0, 20);
    if (c.subtitle) cv.subtitle = String(c.subtitle).slice(0, 34);
    if (c.theme && VECoverThemes[c.theme]) cv.theme = c.theme;
    if (c.position && ['center', 'bottom', 'left'].includes(c.position)) cv.position = c.position;
    if (!cv.headline && this.state.title) cv.headline = String(this.state.title).slice(0, 16);
    this.syncCoverInputs();
  }
  applyAiPlan(plan) {
    if (!plan || typeof plan !== 'object') return;
    const dur = this.duration;
    const clips = [];
    for (const raw of (Array.isArray(plan.clips) ? plan.clips : []).slice(0, 10)) {
      let s = veClamp(veNum(raw && raw.start, 0), 0, dur), e = veClamp(veNum(raw && raw.end, 0), 0, dur);
      if (e - s < 0.3) continue;
      const speed = veClamp(veNum(raw.speed, 1), 0.5, 2);
      const filter = VEFilters.find(f => f.id === raw.filter) ? raw.filter : 'none';
      clips.push({ id: veUid(), start: Math.round(s * 100) / 100, end: Math.round(e * 100) / 100, speed: Math.round(speed * 100) / 100, filter });
      if (clips.length >= 8) break;
    }
    if (clips.length) {
      // 成片太长（>180秒）时，仅保留到 180 秒的片段
      let total = 0; const out = [];
      for (const c of clips) { const d = (c.end - c.start) / c.speed; if (total + d > 180) { const rest = 180 - total; if (rest > 0.4) { c.end = c.start + rest * c.speed; out.push(c); } break; } out.push(c); total += d; }
      this.state.clips = out.length ? out : clips;
      this.selectedClipId = this.state.clips[0].id;
    }
    const outDur = Math.max(0.3, this.timelineDur());
    this.state.texts = [];
    for (const raw of (Array.isArray(plan.texts) ? plan.texts : []).slice(0, 8)) {
      if (!raw || !raw.text) continue;
      const t0 = veClamp(veNum(raw.start, 0), 0, outDur), t1 = veClamp(veNum(raw.end, 0), 0, outDur);
      if (t1 - t0 < 0.25) continue;
      this.state.texts.push({
        id: veUid(), text: String(raw.text).slice(0, 60), t0: Math.round(t0 * 100) / 100, t1: Math.round(t1 * 100) / 100,
        x: veClamp(veNum(raw.x, 0.5), 0.08, 0.92), y: veClamp(veNum(raw.y, 0.82), 0.08, 0.92),
        size: veClamp(veNum(raw.size, 7), 3, 15), color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : '#ffffff', bg: true, fade: true
      });
    }
    this.selectedTextId = null;
    this.state.stickers = [];
    for (const raw of (Array.isArray(plan.stickers) ? plan.stickers : []).slice(0, 6)) {
      if (!raw) continue;
      const em = Array.from(String(raw.emoji || '')).slice(0, 2).join('').trim(); if (!em) continue;
      const t0 = veClamp(veNum(raw.start, 0), 0, outDur), t1 = veClamp(veNum(raw.end, 0), 0, outDur);
      if (t1 - t0 < 0.25) continue;
      this.state.stickers.push({
        id: veUid(), emoji: em, t0: Math.round(t0 * 100) / 100, t1: Math.round(t1 * 100) / 100,
        x: veClamp(veNum(raw.x, 0.82), 0.08, 0.92), y: veClamp(veNum(raw.y, 0.24), 0.08, 0.92), size: veClamp(veNum(raw.size, 14), 6, 34), fade: true
      });
    }
    this.selectedStickerId = null;
    this.playhead = 0;
    const mood = VEBgmPresets[plan.bgm] ? plan.bgm : null;
    if (mood) {
      this.state.music.mood = mood; this.state.music.name = VEBgmPresets[mood].name; this.state.music.enabled = true;
      if (this.bgmCache[mood]) { this.state.music.buffer = this.bgmCache[mood]; this.updateMusicGain(); this.syncMusicControls(); }
      else {
        veMakeBgm(mood).then(buf => {
          if (this.closed || this.state.music.mood !== mood) return;
          this.bgmCache[mood] = buf; this.state.music.buffer = buf; this.state.music.enabled = true;
          this.updateMusicGain(); this.syncMusicControls(); this.renderTimeline();
        }).catch(() => { });
      }
    } else if (plan.bgm === 'none') {
      this.state.music.enabled = false; this.state.music.mood = 'none'; this.updateMusicGain();
    }
  }

  // ---------- 导出 MP4 ----------
  showModal(title, html, showX) {
    this.dom.modalTitle.textContent = title;
    this.dom.modalBody.innerHTML = html;
    this.dom.modalWrap.hidden = false;
    this.dom.modalX.style.display = showX === false ? 'none' : '';
  }
  closeModal() { if (this.exporting) return; this.dom.modalWrap.hidden = true; this.dom.modalBody.innerHTML = ''; }
  sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  waitVideoSeek(v, t, timeout) {
    return new Promise(resolve => {
      let done = false; const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); resolve(); };
      v.addEventListener('seeked', fin);
      try { v.currentTime = Math.max(0, Math.min(Math.max(0, this.duration - 0.02), t)); } catch (e) { fin(); }
      setTimeout(fin, timeout || 1200);
    });
  }
  downloadBlobFile(blob, ext) {
    const base = veSafeName(this.state.title || ('TinyMC 剪辑 ' + new Date().toISOString().slice(0, 10)));
    veDownload(blob, base + '.' + (ext || 'mp4'));
  }
  exportVideo() {
    if (this.exporting) return;
    if (this.closed) return;
    if (!this.state.clips.length) { this.toast('时间轴是空的，没有可导出的内容', 'err'); return; }
    if (!VEMIME) { this.toast('这个浏览器不支持录制导出，请换 Chrome / Edge / 新版 Safari', 'err'); return; }
    this.pause();
    const q = this.quality === '720' ? '720' : '1080';
    const W = q === '720' ? 1280 : 1920, H = q === '720' ? 720 : 1080;
    this.showModal('正在导出视频…', `
      <div class="tme-export-note">正在实时合成视频画面、原声和背景音乐，并录制为 ${q}P MP4。</div>
      <div class="tme-progress"><i class="tme-exp-bar"></i></div>
      <div class="tme-row" style="justify-content:space-between"><span class="tme-exp-pct">0%</span><span class="tme-exp-time">准备中…</span></div>
      <div class="tme-hint">导出期间请保持这个页面在前台（可以听到声音是正常的，正在实时录制）。</div>
      <div class="tme-modal-actions"><button class="tme-btn tme-danger tme-exp-cancel">取消导出</button></div>`, false);
    this.dom.modalBody.querySelector('.tme-exp-cancel').onclick = () => { this._exportCancel = true; this.dom.modalBody.querySelector('.tme-exp-time').textContent = '正在取消…'; };
    this.runExport(q, W, H).then(res => {
      if (this.closed) return;
      this.exporting = false;
      this.showExportResult(res);
    }, err => {
      this.exporting = false;
      try { this.video.pause(); this.video.playbackRate = 1; this.stopMusicNode(); } catch (e) { }
      try { if (this.actx && this.actx.state === 'suspended') this.actx.resume(); } catch (e) { }
      if (err && err.cancelled) {
        this.showModal('已取消导出', `<div>已取消本次导出，没有生成文件。</div><div class="tme-modal-actions"><button class="tme-btn tme-primary tme-exp-close">继续编辑</button></div>`);
        this.dom.modalBody.querySelector('.tme-exp-close').onclick = () => this.closeModal();
        this.toast('已取消导出');
      } else {
        this.showModal('导出失败', `<div style="color:#ff9aa8">${String(err && err.message || err || '未知错误')}</div><div class="tme-modal-actions"><button class="tme-btn tme-primary tme-exp-close">返回编辑</button></div>`);
        this.dom.modalBody.querySelector('.tme-exp-close').onclick = () => this.closeModal();
      }
      this.updateAiBusyUi();
    });
  }
  async runExport(q, W, H) {
    const self = this, dur = this.timelineDur();
    if (dur < 0.2) throw new Error('时间轴太短，无法导出');
    this.exporting = true; this._exportCancel = false; this.updateAiBusyUi();
    await this.ensureAudio();
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    let hasAudio = false;
    if (this.exportDest) {
      const at = this.exportDest.stream.getAudioTracks()[0];
      if (at) { stream.addTrack(at); hasAudio = true; }
    }
    let rec = null, mime = VEMIME || 'video/mp4';
    try {
      const opt = { mimeType: mime, videoBitsPerSecond: q === '720' ? 5000000 : 8500000, audioBitsPerSecond: 128000 };
      rec = new MediaRecorder(stream, opt);
    } catch (e) {
      try { rec = new MediaRecorder(stream); mime = rec.mimeType || 'video/webm'; } catch (e2) { throw new Error('浏览器不支持录制导出（' + (e2 && e2.message || e2) + '）'); }
    }
    const chunks = [];
    rec.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    const stopped = new Promise(resolve => { rec.onstop = () => resolve(); rec.onerror = () => resolve(); });
    // 先画第一帧，避免开头黑屏
    const c0 = this.state.clips[0];
    this.video.pause();
    try { this.video.playbackRate = c0.speed || 1; } catch (e) { }
    await this.waitVideoSeek(this.video, c0.start + Math.min(0.04, (c0.end - c0.start) * 0.25));
    this.drawFrame(ctx, W, H, 0, this.video);
    await this.sleep(60);
    rec.start(200);
    this.exportDest && this.recordBus && (this.recordBus.gain.value = 1);
    try { if (this.actx && this.actx.state === 'suspended') await this.actx.resume(); } catch (e) { }
    this.startMusicAt(0);
    try { await this.video.play(); } catch (e) { }
    const base = performance.now();
    let pausedMs = 0, switching = false, switchStart = 0, clipIdx = 0;
    const getT = (now) => Math.max(0, (now - base - pausedMs - (switching ? now - switchStart : 0)) / 1000);
    const bar = this.dom.modalBody.querySelector('.tme-exp-bar');
    const pct = this.dom.modalBody.querySelector('.tme-exp-pct');
    const etime = this.dom.modalBody.querySelector('.tme-exp-time');
    let lastPct = -1;
    try {
      await new Promise((resolve, reject) => {
        const finish = () => resolve();
        const raf = () => {
          if (self._exportCancel) { reject(Object.assign(new Error('cancelled'), { cancelled: true })); return; }
          if (self.closed) { reject(Object.assign(new Error('cancelled'), { cancelled: true })); return; }
          const now = performance.now(), t = getT(now);
          if (switching) { requestAnimationFrame(raf); return; }
          if (t >= dur) { finish(); return; }
          const info = self.clipAt(Math.min(t, dur - 0.0001));
          if (info && info.idx !== clipIdx) {
            const prev = self.state.clips[clipIdx], next = info.clip;
            const contiguous = Math.abs((prev.speed || 1) - (next.speed || 1)) < 0.01 && Math.abs(self.video.currentTime - next.start) < 0.45;
            clipIdx = info.idx;
            if (contiguous) {
              try { self.video.playbackRate = next.speed || 1; } catch (e) { }
              if (self.video.paused && !self.video.ended) { const p = self.video.play(); if (p && p.catch) p.catch(() => { }); }
            } else {
              switching = true; switchStart = performance.now();
              (async () => {
                try { if (self.actx && self.actx.state === 'running') await self.actx.suspend(); } catch (e) { }
                try { self.video.pause(); } catch (e) { }
                await self.waitVideoSeek(self.video, next.start);
                try { self.video.playbackRate = next.speed || 1; } catch (e) { }
                try { await self.video.play(); } catch (e) { }
                try { if (self.actx && self.actx.state === 'suspended') await self.actx.resume(); } catch (e) { }
                pausedMs += performance.now() - switchStart;
                switching = false;
              })();
              requestAnimationFrame(raf); return;
            }
          }
          self.drawFrame(ctx, W, H, Math.min(t, dur), self.video);
          const p = Math.min(100, Math.round(t / dur * 100));
          if (p !== lastPct) {
            lastPct = p;
            try { if (bar) bar.style.width = p + '%'; if (pct) pct.textContent = p + '%'; if (etime) etime.textContent = '剩余约 ' + Math.max(0, Math.ceil(dur - t)) + ' 秒'; } catch (e) { }
          }
          requestAnimationFrame(raf);
        };
        requestAnimationFrame(raf);
      });
      try { self.video.pause(); } catch (e) { }
      self.stopMusicNode();
      try { if (bar) bar.style.width = '100%'; if (pct) pct.textContent = '100%'; if (etime) etime.textContent = '正在封装文件…'; } catch (e) { }
      await self.sleep(160);
      try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { try { rec.onstop(); } catch (e2) { } }
      await Promise.race([stopped, self.sleep(1500)]);
    } catch (e) {
      try { self.video.pause(); } catch (er) { }
      self.stopMusicNode();
      try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (er) { }
      try { if (self.actx && self.actx.state === 'suspended') await self.actx.resume(); } catch (er) { }
      try { self.video.playbackRate = 1; self.video.currentTime = 0; } catch (er) { }
      throw e;
    }
    try { stream.getVideoTracks().forEach(t => { try { t.stop(); } catch (e) { } }); } catch (e) { }
    try { self.video.playbackRate = 1; self.video.currentTime = 0; } catch (e) { }
    self.playing = false; self.playhead = 0; self.updateTimeUI(); self.drawPreview(); self.updateAiBusyUi();
    let type = (mime || '').split(';')[0] || 'video/mp4';
    if (/webm/i.test(mime) && chunks.length) type = chunks[0].type || 'video/webm';
    const blob = new Blob(chunks, { type: type || 'video/mp4' });
    const ext = /mp4/i.test(mime) || /mp4/i.test(type) ? 'mp4' : 'webm';
    return { blob, ext, mime, duration: dur, width: W, height: H, hasAudio, quality: q, title: this.state.title, coverBlob: this.coverBlob, coverTime: this.state.cover.time };
  }
  showExportResult(res) {
    this.lastExport = res;
    if (this.lastExport.url) { try { URL.revokeObjectURL(this.lastExport.url); } catch (e) { } }
    this.lastExport.url = URL.createObjectURL(res.blob);
    const sizeMb = (res.blob.size / 1048576).toFixed(1);
    const isMp4 = res.ext === 'mp4';
    const title = this.state.title || '未命名';
    this.showModal('导出完成', `
      <div><b>${isMp4 ? 'MP4' : 'WebM'}</b> · ${res.width}×${res.height} · ${veTimeShort(res.duration)} · ${sizeMb} MB</div>
      <div class="tme-hint">点「下载 B站标准 MP4」会转成 H.264 + AAC（推荐，可直接投稿 B站）；也可以下载浏览器录制的原文件，或先上传云端（保留 7 天）。</div>
      <video controls playsinline src="${this.lastExport.url}"></video>
      <div class="tme-info">标题：${String(title).slice(0, 60)}${this.state.cover.headline ? '<br>封面大字：' + String(this.state.cover.headline).slice(0, 20) : ''}</div>
      <div class="tme-modal-actions">
        <button class="tme-btn tme-primary tme-dl-std">下载 B站标准 MP4</button>
        <button class="tme-btn tme-dl-export">下载原文件</button>
        <button class="tme-btn tme-upload-export">上传到云端（保留7天）</button>
        <button class="tme-btn tme-result-edit">继续编辑</button>
      </div>
      <div class="tme-progress tme-up-progress" style="display:none"><i></i></div>
      <div class="tme-hint tme-up-note" style="display:none"></div>
      <div class="tme-cloud-box tme-cloud-box-el"></div>`, true);
    this.dom.modalBody.querySelector('.tme-dl-std').onclick = (e) => this.downloadStandard(res, e.currentTarget);
    this.dom.modalBody.querySelector('.tme-dl-export').onclick = () => { this.downloadBlobFile(res.blob, res.ext); this.toast('已开始下载原文件' + (isMp4 ? '（MP4）' : '（WebM）')); };
    this.dom.modalBody.querySelector('.tme-result-edit').onclick = () => this.closeModal();
    this.dom.modalBody.querySelector('.tme-upload-export').onclick = (e) => this.uploadExport(res, e.currentTarget);
  }
  async downloadStandard(res, btn) {
    if (btn && btn.disabled) return;
    const prog = this.dom.modalBody.querySelector('.tme-up-progress'), bar = prog && prog.querySelector('i'), note = this.dom.modalBody.querySelector('.tme-up-note');
    const showProg = (p, txt, color) => {
      try {
        if (prog) prog.style.display = 'block'; if (bar) bar.style.width = Math.round(p * 100) + '%';
        if (note) { note.style.display = 'block'; note.style.color = color || ''; note.textContent = txt; }
      } catch (e) { }
    };
    if (res.stdBlob) { this.downloadBlobFile(res.stdBlob, 'mp4'); this.toast('已开始下载 B站标准 MP4（H.264 + AAC）', 'ok'); return; }
    if (res.cloud) {
      if (btn) btn.disabled = true;
      showProg(1, '正在从云端准备 B站标准 MP4（H.264 + AAC）…');
      try {
        await RecCloud.saveFile(res.cloud, 'mp4');
        showProg(1, '已下载 B站标准 MP4（H.264 + AAC）', '#9ff0b5'); this.toast('已下载 B站标准 MP4', 'ok');
      } catch (e) { showProg(1, '下载失败：' + (e && e.message || e), '#ff9aa8'); this.toast('下载失败：' + (e && e.message || e), 'err'); }
      if (btn) btn.disabled = false;
      return;
    }
    if (!EditApi.token()) {
      this.toast('未设置玩家名，无法转码；已改为下载原文件', 'err');
      this.downloadBlobFile(res.blob, res.ext); return;
    }
    if (btn) { btn.disabled = true; btn.textContent = '正在转码…'; }
    showProg(0, '正在上传到转码服务 0%…');
    try {
      const converted = await EditApi.convertMp4(res.blob, { name: veSafeName(this.state.title || 'TinyMC 剪辑'), dur: res.duration },
        p => showProg(p, '正在上传到转码服务 ' + Math.round(p * 100) + '%…'),
        () => showProg(1, '正在转码为 B站标准 MP4（H.264 + AAC），大约几秒…'));
      res.stdBlob = converted;
      this.downloadBlobFile(converted, 'mp4');
      showProg(1, '已下载 B站标准 MP4（H.264 + AAC），可直接发布 B站', '#9ff0b5');
      this.toast('已下载 B站标准 MP4（H.264 + AAC）', 'ok');
    } catch (e) {
      showProg(1, '标准转码失败：' + (e && e.message || e) + '；已改为下载原文件', '#ff9aa8');
      this.downloadBlobFile(res.blob, res.ext);
      this.toast('标准转码失败，已下载原文件', 'err');
    }
    if (btn) { btn.disabled = false; btn.textContent = '下载 B站标准 MP4'; }
  }
  async uploadExport(res, btn) {
    if (!EditApi.token()) { this.toast('请先在「皮肤与装饰」里设置玩家名再上传云端', 'err'); return; }
    if (btn.disabled) return;
    btn.disabled = true;
    const prog = this.dom.modalBody.querySelector('.tme-up-progress'), bar = prog.querySelector('i'), note = this.dom.modalBody.querySelector('.tme-up-note'), box = this.dom.modalBody.querySelector('.tme-cloud-box-el');
    prog.style.display = 'block'; note.style.display = 'block';
    note.style.color = ''; note.textContent = '正在上传到云端…';
    const baseName = veSafeName(this.state.title || ('TinyMC 剪辑 ' + new Date().toISOString().slice(0, 10)));
    try {
      const rec = await RecCloud.upload(res.blob, { name: baseName, dur: res.duration, mime: res.mime || res.blob.type }, p => {
        bar.style.width = Math.round(p * 100) + '%'; note.textContent = '正在上传到云端 ' + Math.round(p * 100) + '%';
      });
      res.cloud = rec;
      bar.style.width = '100%';
      let coverMsg = '';
      if (res.coverBlob) {
        try { await EditApi.uploadCover(rec.id, res.coverBlob); rec.hasCover = true; coverMsg = ' · 封面已一并保存'; } catch (e) { coverMsg = ''; }
      }
      note.style.color = '#9ff0b5'; note.textContent = '已上传云端，保留 7 天（' + RecCloud.expireText(rec.expiresAt) + '）' + coverMsg + '；现在可下载 B站标准 MP4 / MP3';
      btn.disabled = false; btn.textContent = '已上传云端';
      box.classList.add('on');
      box.innerHTML = `<div>云端录像已保存 · ${RecCloud.expireText(rec.expiresAt)}后自动删除 · ${RecCloud.fmtSize(rec.size)}</div>
        <div class="tme-modal-actions">
          <button class="tme-btn tme-cloud-mp4">下载云端 MP4</button>
          <button class="tme-btn tme-cloud-mp3">下载 MP3</button>
          <button class="tme-btn tme-cloud-link">复制链接</button>
        </div>`;
      box.querySelector('.tme-cloud-mp4').onclick = async (e) => { e.currentTarget.disabled = true; try { await RecCloud.saveFile(rec, 'mp4'); this.toast('已开始下载云端 MP4'); } catch (er) { this.toast('下载失败：' + (er.message || er), 'err'); } e.currentTarget.disabled = false; };
      box.querySelector('.tme-cloud-mp3').onclick = async (e) => { e.currentTarget.disabled = true; try { await RecCloud.saveFile(rec, 'mp3'); this.toast('已开始下载 MP3'); } catch (er) { this.toast('下载失败：' + (er.message || er), 'err'); } e.currentTarget.disabled = false; };
      box.querySelector('.tme-cloud-link').onclick = async () => { const ok = await RecCloud.copy(RecCloud.link(rec, 'mp4')); this.toast(ok ? '已复制 MP4 下载链接（7 天内有效）' : '复制失败，请长按链接手动复制', ok ? 'ok' : 'err'); };
      this.toast('已上传云端，保留 7 天', 'ok');
    } catch (e) {
      btn.disabled = false;
      note.style.color = '#ff9aa8'; note.textContent = '上传失败：' + (e && e.message || e);
      this.toast('上传失败：' + (e && e.message || e), 'err');
    }
  }

  async copyText(text, label) {
    const ok = await RecCloud.copy(String(text || ''));
    this.toast(ok ? ('已复制' + label) : '复制失败，请手动选择输入框里的文字复制', ok ? 'ok' : 'err');
  }

  // ---------- 关闭 / 清理 ----------
  requestClose() {
    if (this.exporting) {
      this._exportCancel = true;
      this.toast('正在取消导出…稍后再点返回');
      return;
    }
    if (!this.dom.modalWrap.hidden) { this.closeModal(); return; }
    this.destroy(false);
  }
  destroy(silent) {
    if (this._destroyed) return;
    this._destroyed = true; this.closed = true;
    try { this.playing = false; cancelAnimationFrame(this.raf); } catch (e) { }
    try { this._exportCancel = true; } catch (e) { }
    try { clearTimeout(this._toastTimer); clearTimeout(this._coverTimer); } catch (e) { }
    try { this.video.pause(); this.coverVideo.pause(); } catch (e) { }
    try { this.stopMusicNode(); } catch (e) { }
    try { if (this.actx) { this.actx.close(); } } catch (e) { }
    try { this.video.removeAttribute('src'); this.video.load(); this.video.remove(); } catch (e) { }
    try { this.coverVideo.removeAttribute('src'); this.coverVideo.load(); this.coverVideo.remove(); } catch (e) { }
    try { if (this.objUrl) URL.revokeObjectURL(this.objUrl); } catch (e) { }
    try { if (this.lastExport && this.lastExport.url) URL.revokeObjectURL(this.lastExport.url); } catch (e) { }
    try { if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root); } catch (e) { }
    if (VideoEdit.current === this) VideoEdit.current = null;
    const g = this.game, host = this.host, opts = this.opts || {};
    this.host.editor = null;
    if (!silent && g && g.ui && g.ui.screen === host) {
      if (opts.parent && typeof opts.parent === 'object' && opts.parent.layout) {
        try { opts.parent.layout(); } catch (e) { }
        g.ui.open(opts.parent);
      } else g.ui.close();
    }
  }
}
