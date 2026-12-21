#!/usr/bin/env python3
"""把 src/ 下的分文件源码重新打包成 index.html 能加载的 payload.bin。

做法：
  1. 以原始整页（payload.original.bin，缺失时退回 payload.bin）为外壳模板；
  2. 页面里每段脚本前都有 `/* ==== 名称 ==== */` 标记，
     用 src/js/ 下同名文件、src/misc/ 下按原顺序对应的文件替换段内容；
  3. 外壳里残留的旧品牌名（YYMC / yymc / OpusMC）统一改成 TinyMC，
     但不碰 base64 数据（那里出现的同名串是随机字符，改了会毁贴图）；
  4. 整页 gzip 压缩写回 payload.bin（index.html 会自动识别 gzip）。

用法：python3 build_payload.py
"""
import builtins
import gzip
import json
import os
import re
import sys
import time

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "src")
OUT = os.path.join(BASE, "payload.bin")
ORIGINAL = os.path.join(BASE, "payload.original.bin")
MARKER = re.compile(r"/\* ==== ([^*\n]+?) ==== \*/\n")
OLD_NAMES = re.compile(r"OpusMC|YYMC|yymc")
B64_CHAR = re.compile(r"[A-Za-z0-9+/=]")

# 页面外壳里的一次性外观补丁（启动加载页 #boot 的美化）
SHELL_PATCHES = [
    (
        '  #boot { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #fff; font: 16px "Microsoft YaHei", sans-serif; background: #ef323d; }\n'
        '  #boot b { font-size: 30px; letter-spacing: 2px; margin-bottom: 18px; }\n'
        '  #bootbar { width: min(320px, 70vw); height: 10px; border: 2px solid #fff; padding: 2px; box-sizing: content-box; }\n'
        '  #bootbar i { display: block; height: 100%; width: 0; background: #fff; }\n'
        '  #boottext { margin-top: 10px; font-size: 14px; }\n',
        '''  #boot{position:absolute;left:0;top:0;width:100vw;height:100vh;z-index:999999;overflow:hidden;background:#080f1c;color:#eaf6fb;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;transition:opacity .22s ease}
  #boot *{box-sizing:border-box}
  #boot .bt-bg{position:absolute;inset:0;overflow:hidden;background:radial-gradient(120% 95% at 50% -18%,#1a4264 0%,#0b1729 48%,#05080e 100%)}
  #boot .bt-grid{position:absolute;inset:0;opacity:.55;background-image:linear-gradient(rgba(77,208,225,.065) 1px,transparent 1px),linear-gradient(90deg,rgba(77,208,225,.065) 1px,transparent 1px);background-size:32px 32px;-webkit-mask-image:radial-gradient(78% 72% at 50% 45%,#000 20%,transparent 100%);mask-image:radial-gradient(78% 72% at 50% 45%,#000 20%,transparent 100%)}
  #boot .bt-orb{position:absolute;border-radius:50%;filter:blur(68px);pointer-events:none}
  #boot .bt-o1{width:42vw;height:42vw;left:-10vw;top:-16vw;background:rgba(58,166,224,.18);animation:bt_drift1 12s ease-in-out infinite alternate}
  #boot .bt-o2{width:36vw;height:36vw;right:-8vw;bottom:-16vw;background:rgba(77,208,225,.13);animation:bt_drift2 15s ease-in-out infinite alternate}
  #boot .bt-vig{position:absolute;inset:0;background:radial-gradient(90% 90% at 50% 50%,transparent 52%,rgba(0,0,0,.55) 100%),linear-gradient(180deg,transparent 55%,rgba(0,0,0,.45) 100%)}
  #boot .bt-app{position:absolute;inset:0;display:flex;flex-direction:row;align-items:center;justify-content:center;gap:clamp(22px,5.5vw,72px);text-align:left;z-index:2;padding:calc(18px + env(safe-area-inset-top)) calc(46px + env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) calc(46px + env(safe-area-inset-left))}
  #boot .bt-brand{max-width:46vw;flex:0 0 auto;animation:bt_rise .7s cubic-bezier(.2,.7,.3,1) both}
  #boot .bt-badge{display:inline-flex;align-items:center;gap:8px;padding:5px 11px;border-radius:99px;border:1px solid rgba(77,208,225,.28);background:rgba(77,208,225,.08);font-size:10.5px;font-weight:700;letter-spacing:.2em;color:#9fe3ee;margin-bottom:12px}
  #boot .bt-badge::before{content:"";width:6px;height:6px;border-radius:50%;background:#4dd0e1;box-shadow:0 0 9px #4dd0e1;animation:bt_pulse 1.5s ease-in-out infinite}
  #boot .bt-logo{font:800 clamp(40px,7.4vw,78px)/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.03em;background:linear-gradient(180deg,#ffffff 6%,#d6f7ff 46%,#48b6dc 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 10px 26px rgba(77,208,225,.32));padding-bottom:4px}
  #boot .bt-tagline{margin-top:8px;font-size:clamp(13px,2.2vw,18px);font-weight:700;color:#ffd24a;letter-spacing:.06em;text-shadow:0 2px 10px rgba(0,0,0,.55);transform:rotate(-2.4deg);transform-origin:left center;display:inline-block}
  #boot .bt-accent{width:48px;height:3px;border-radius:99px;margin-top:14px;background:linear-gradient(90deg,#4dd0e1,rgba(77,208,225,0))}
  #boot .bt-chips{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
  #boot .bt-chips span{font-size:11px;padding:4px 10px;border-radius:99px;color:#b9d8e6;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.08)}
  #boot .bt-panel{width:min(46vw,430px);flex:0 1 auto;animation:bt_rise .7s .07s cubic-bezier(.2,.7,.3,1) both}
  #boot .bt-glass{position:relative;padding:18px 20px 17px;border-radius:16px;background:linear-gradient(180deg,rgba(14,30,50,.72),rgba(8,17,30,.62));border:1px solid rgba(77,208,225,.18);box-shadow:0 18px 50px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
  #boot .bt-phaseRow{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
  #boot .bt-left{display:flex;align-items:center;gap:8px;min-width:0}
  #boot .bt-dot{width:7px;height:7px;border-radius:50%;background:#4dd0e1;box-shadow:0 0 10px rgba(77,208,225,.8);animation:bt_pulse 1.5s ease-in-out infinite;flex:0 0 auto}
  #bt-phase{font-family:inherit;font-size:13px;font-weight:600;color:#d7f1f8;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #bt-pct{font:800 25px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#a8f0f8;font-variant-numeric:tabular-nums;text-shadow:0 0 18px rgba(77,208,225,.25)}
  #boot .bt-meter{position:relative;margin-top:12px;width:100%;height:9px;border-radius:99px;background:#091422;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07),inset 0 2px 5px rgba(0,0,0,.65)}
  #boot .bt-meter>i{display:block;height:100%;width:96%;border-radius:99px;background:linear-gradient(90deg,#2f8fd0,#4dd0e1 62%,#a8f0f8);box-shadow:0 0 16px rgba(77,208,225,.55);transition:width .22s ease}
  #bt-tip{margin:12px 0 0;min-height:2.9em;font-size:12px;line-height:1.55;color:#8da6ba}
  #boot .bt-foot{position:absolute;right:calc(18px + env(safe-area-inset-right));bottom:calc(10px + env(safe-area-inset-bottom));text-align:right;font-size:10.5px;color:#5f7890;letter-spacing:.04em;z-index:2}
  #boot .bt-rotate{display:none;position:absolute;inset:0;z-index:5;background:radial-gradient(120% 95% at 50% -18%,#1a4264 0%,#0b1729 48%,#05080e 100%);color:#eaf6fb;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:24px}
  #boot .bt-phone{width:54px;height:92px;border:3px solid #4dd0e1;border-radius:13px;position:relative;box-shadow:0 0 22px rgba(77,208,225,.25);animation:bt_tilt 1.8s ease-in-out infinite}
  #boot .bt-phone::after{content:"";position:absolute;left:50%;bottom:6px;width:14px;height:2px;border-radius:2px;background:#4dd0e1;transform:translateX(-50%)}
  #boot .bt-rotate b{font-size:15px;color:#dff8ff;letter-spacing:.05em}
  #boot .bt-rotate p{margin:0;font-size:12.5px;color:#8fa6bb;letter-spacing:.04em}
  @media (orientation:portrait){#boot .bt-app{display:none}#boot .bt-rotate{display:flex}#boot .bt-foot{display:none}}
  @media (max-height:430px){
    #boot .bt-app{gap:20px;padding-left:calc(30px + env(safe-area-inset-left));padding-right:calc(30px + env(safe-area-inset-right))}
    #boot .bt-chips{display:none}
    #boot .bt-glass{padding:13px 15px 12px}
    #bt-pct{font-size:21px}
    #bt-tip{min-height:0;margin-top:8px}
  }
  @keyframes bt_rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  @keyframes bt_pulse{0%,100%{opacity:.45}50%{opacity:1}}
  @keyframes bt_tilt{0%,35%{transform:rotate(0)}65%,100%{transform:rotate(90deg)}}
  @keyframes bt_drift1{from{transform:translate(0,0)}to{transform:translate(5vw,4vw)}}
  @keyframes bt_drift2{from{transform:translate(0,0)}to{transform:translate(-4vw,-3vw)}}
''',
    ),
    # 加载页文字：标题与底部提示
    ("<title>YYMC</title>", "<title>TinyMC</title>"),
    (
        '<div id="boot"><b>YYMC</b><div id="bootbar"><i></i></div><div id="boottext">正在加载… 0%</div><div id="bootnote">非官方作品 · 如需侵权，请立即联系，我们将立刻整改。</div></div>',
        '<div id="boot">'
        "<script>(function(){function f(){var b=document.getElementById('boot');if(!b)return;var m='',sc=1;try{m=getComputedStyle(document.body).transform||''}catch(e){}if(m.indexOf('matrix(')===0){var a=parseFloat(m.slice(7));if(a>0)sc=a}var w=innerWidth,h=innerHeight;b.style.left='0px';b.style.top='0px';b.style.right='auto';b.style.bottom='auto';b.style.width=w+'px';b.style.height=h+'px';b.style.transformOrigin='0 0';b.style.transform=Math.abs(sc-1)>0.001?'scale('+(1/sc)+')':''}window.BOOT_FIT=f;f();addEventListener('resize',f);try{new MutationObserver(f).observe(document.body,{attributes:true,attributeFilter:['style','class']})}catch(e){};(function loop(){var b=document.getElementById('boot');if(!b||getComputedStyle(b).display==='none')return;f();requestAnimationFrame(loop)})()})();</script>"
        '<div class="bt-bg"><div class="bt-orb bt-o1"></div><div class="bt-orb bt-o2"></div><div class="bt-grid"></div><div class="bt-vig"></div></div>'
        '<main class="bt-app"><section class="bt-brand"><div class="bt-badge">TINYMC · WEB EDITION</div><div class="bt-logo">TinyMC</div><div class="bt-tagline">网页里的 Minecraft</div><div class="bt-accent"></div><div class="bt-chips"><span>纯网页运行</span><span>无需安装</span><span>多人联机</span></div></section>'
        '<section class="bt-panel"><div class="bt-glass"><div class="bt-phaseRow"><div class="bt-left"><span class="bt-dot"></span><b id="bt-phase">正在启动游戏</b></div><span id="bt-pct">96%</span></div>'
        '<div class="bt-meter" id="bt-meter" role="progressbar" aria-label="加载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="96"><i id="bt-fill" style="width:96%"></i></div>'
        '<p id="bt-tip">小提示：世界会自动保存在这台设备上。</p></div></section></main>'
        '<div class="bt-foot">非官方 Minecraft 粉丝作品 · TinyMC</div>'
        '<div class="bt-rotate"><div class="bt-phone"></div><b>请把设备横过来</b><p>TinyMC 是横屏游戏</p></div></div>'
    ),
    # 内层加载脚本：从外层 96% 无缝接上，用同一套一级加载界面直到标题画面出现
    (
        "    var bar = document.querySelector('#bootbar i'), txt = document.getElementById('boottext'), total = 90, got = 0, shown = 0;",
        "    var fixBootFit = self.BOOT_FIT = function () {\n"
        "      var b = document.getElementById('boot'); if (!b) return;\n"
        "      var m = '', sc = 1;\n"
        "      try { m = getComputedStyle(document.body).transform || ''; } catch (e) {}\n"
        "      if (m && m.indexOf('matrix(') === 0) { var a = parseFloat(m.slice(7)); if (a > 0) sc = a; }\n"
        "      var w = window.innerWidth || document.documentElement.clientWidth || 0;\n"
        "      var h = window.innerHeight || document.documentElement.clientHeight || 0;\n"
        "      b.style.left = '0px'; b.style.top = '0px'; b.style.right = 'auto'; b.style.bottom = 'auto';\n"
        "      b.style.width = w + 'px'; b.style.height = h + 'px';\n"
        "      b.style.transformOrigin = '0 0';\n"
        "      b.style.transform = Math.abs(sc - 1) > 0.001 ? ('scale(' + (1 / sc) + ')') : '';\n"
        "    };\n"
        "    fixBootFit(); addEventListener('resize', fixBootFit);\n"
        "    var bar = document.querySelector('#bt-fill'), txt = document.getElementById('bt-phase'), pctEl = document.getElementById('bt-pct'), meterEl = document.getElementById('bt-meter'), total = 90, got = 0, shown = 96;",
    ),
    (
        "      var want = more ? 85 * got / all : 85 + 14 * (1 - Math.exp(-(performance.now() - (t0 || (t0 = performance.now()))) / 4000));\n"
        "      shown = Math.max(shown, Math.min(99, want));\n"
        "      bar.style.width = shown.toFixed(1) + '%';\n"
        "      txt.textContent = (more ? '正在加载… ' : (self.BOOT_STEP || '正在准备世界') + '… ') + Math.floor(shown) + '%';",
        "      var want = more ? 96 * got / all : 96 + 3.4 * (1 - Math.exp(-(performance.now() - (t0 || (t0 = performance.now()))) / 3500));\n"
        "      shown = Math.max(shown, Math.min(99, want));\n"
        "      bar.style.width = shown.toFixed(1) + '%';\n"
        "      txt.textContent = (more ? '正在启动游戏' : (self.BOOT_STEP || '正在启动游戏')) + '…';\n"
        "      if (pctEl) pctEl.textContent = Math.floor(shown) + '%';\n"
        "      if (meterEl) meterEl.setAttribute('aria-valuenow', String(Math.floor(shown)));",
    ),
    # 内层页面 body 会被手机端自适应脚本整体缩放（1280 宽设计稿），#boot 需要反向缩放才能和一级加载界面同尺寸
    (
        "      var b = document.getElementById('boot'); if (!b || b.style.display === 'none') return false;",
        "      var b = document.getElementById('boot'); if (!b || b.style.display === 'none') return false;\n      fixBootFit();",
    ),
    # 手机横屏预览适配脚本：画布类游戏固定按视口高度缩放，不能被 canvas 自身高度撑高导致底部被裁掉
    (
        "      var real = layoutAtDesignWidth(H);\n"
        "      var s = vw / W;\n"
        "      b.style.setProperty('width', W + 'px', 'important');\n"
        "      b.style.setProperty('height', real + 'px', 'important');\n"
        "      b.style.setProperty('transform-origin', 'top left', 'important');\n"
        "      b.style.setProperty('transform', 'scale(' + s + ')', 'important');\n"
        "      b.style.setProperty('left', '0', 'important');\n"
        "      b.style.setProperty('top', '0', 'important');\n"
        "      d.style.setProperty('overflow-y', real > H ? 'auto' : 'hidden', 'important');",
        "      layoutAtDesignWidth(H);\n"
        "      var s = vw / W;\n"
        "      b.style.setProperty('width', W + 'px', 'important');\n"
        "      b.style.setProperty('height', H + 'px', 'important');\n"
        "      b.style.setProperty('transform-origin', 'top left', 'important');\n"
        "      b.style.setProperty('transform', 'scale(' + s + ')', 'important');\n"
        "      b.style.setProperty('left', '0', 'important');\n"
        "      b.style.setProperty('top', '0', 'important');\n"
        "      d.style.setProperty('overflow-y', 'hidden', 'important');",
    ),
]

# 页面里 misc 段的标记是中文/描述性文字，按出现顺序对应 src/misc 的文件
MISC_ORDER = [
    "mods_data.js",
    "tconstruct_bundle_inline.js",
    "farmersdelight_bundle_inline.js",
    "mods_code.js",
    "TinyMC_标题背景动画_原创.js",
    "fflate_zip_解包.js",
    "TinyMC_模组导入.js",
]


# 额外脚本：插到某个已有段之前单独作为一个 <script>（26.3/26.4 内容、基岩版按钮贴图皮肤、快捷录屏、新鲜动画）
INJECT_BEFORE = {
    "js/worldgen.js": ["blocktags.js"],
    "js/mobitems.js": ["fa_data.js", "freshanim.js"],
    "js/specials.js": ["icex.js", "stairsx.js"],
    "js/onboard.js": ["bedrock.js", "screenrec.js", "videoedit.js"],
    "YYMC 模组导入": ["modconvert.js"],
}
# 插到某个段之后（models_poplar 必须在 models.js 之后、vmodels.js 之前）
INJECT_AFTER = {
    "js/models.js": ["models_poplar.js"],
}


def in_base64(text, start, end, min_len=120):
    """start..end 处的串是否落在一大段 base64 数据里。"""
    a = start
    while a > 0 and B64_CHAR.match(text[a - 1]):
        a -= 1
    b = end
    while b < len(text) and B64_CHAR.match(text[b]):
        b += 1
    return b - a > min_len


def rebrand(text):
    """把旧品牌名换成 TinyMC，跳过 base64 段；返回 (新文本, 替换数, 跳过数)。"""
    out, pos, done, skipped = [], 0, 0, 0
    for m in OLD_NAMES.finditer(text):
        if in_base64(text, m.start(), m.end()):
            skipped += 1
            continue
        out.append(text[pos:m.start()])
        out.append("TinyMC")
        pos = m.end()
        done += 1
    out.append(text[pos:])
    return "".join(out), done, skipped


def count_old(text):
    """统计不在 base64 里的旧品牌名。"""
    hits = []
    for m in OLD_NAMES.finditer(text):
        if not in_base64(text, m.start(), m.end()):
            hits.append((m.group(0), text[max(0, m.start() - 50):m.end() + 20]))
    return hits


def strip_fan_patch(text):
    """原文末的「粉丝修复补丁」：整段去掉前 7 条（全解锁 / 去登录 / 去门槛 / 去公告·股东·反馈入口 / 外观），
    恢复真实的登录与 B站 Toy 关注、三连流程；只留「移除 AIGC 提示条」一段。
    返回 (新文本, 是否处理, 说明)。"""
    # (原文里是 YYMC，改名在外壳里之后才做：两种都认)
    head = "/* ============================================================\n * "
    i = -1
    for k in ("YYMC 粉丝修复补丁", "TinyMC 粉丝修复补丁"):
        j = text.find(head + k)
        if j >= 0:
            i = j
            break
    if i < 0:
        return text, False, "没找到粉丝修复补丁"
    st = text.rfind("<script>", 0, i)
    en = text.find("</script>", i)
    if st < 0 or en < 0:
        sys.exit("粉丝修复补丁的 script 边界找不到")
    body = text[i:en]
    # 只留「移除 AIGC 提示条」那一节（到「外观保存到本地」之前）
    a = body.find("/* ---------- 1) 移除 AIGC 提示条 ---------- */")
    b = body.find("/* ---------- 8) 外观保存到本地")
    if a < 0 or b < 0:
        sys.exit("粉丝修复补丁的段落标记变了，无法只保留 AIGC 一节")
    kept = body[a:b].rstrip()
    kept = kept.replace("/* ---------- 1) 移除 AIGC 提示条 ---------- */", "/* ---------- 移除 AIGC 提示条（唯一保留的一条） ---------- */")
    new_script = (
        "<script>\n/* ============================================================\n"
        " * TinyMC 小补丁 — 追加在页面所有脚本之后\n"
        " * 只做一件事：移除启动时的 AIGC 提示条。登录、关注、三连、公告等一律恢复游戏原样，\n"
        " * 网页版不加载 B站 Toy SDK：账号/三连解锁走独立「TinyMC 通行证」Toy + 8 位识别码。\n"
        " * 实现原则：只做覆盖/拦截，不删改原始引擎代码；整体为一个独立 <script>，可整段移除回滚。\n"
        " * ============================================================ */\n"
        "(function () {\n  'use strict';\n  " + kept + "\n  try { console.log('[TinyMC 小补丁] 已生效：移除 AIGC 提示'); } catch (e) {}\n})();\n\n"
        "</script>"
    )
    removed = text[st:en + len("</script>")].count("\n")
    text = text[:st] + new_script + text[en + len("</script>"):]
    return text, True, f"剥离粉丝补丁，只保留移除 AIGC（原 {removed} 行）"


def load_base():
    path = ORIGINAL if os.path.exists(ORIGINAL) else OUT
    raw = open(path, "rb").read()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    text = raw.decode("utf-8")
    if "<html" not in text:
        sys.exit("模板里找不到 <html>，无法继续")
    return path, text


TOY_DIR = os.path.join(BASE, "toy_pkg")
TOY_ZIP = os.path.join(BASE, "toy_pkg.zip")
PAGE_MAX = 980 * 1024  # 单文件上限 1 MB，留一点余量
# 页内前几段内联脚本：从第一个内联 <script> 到第一个带 /* ==== 标记的 <script> 之前（沙箱桩 + Toy 上报）
EARLY_START = "<script>(function(){try{var M=function(){var d={};return{getItem"


SOUND_SRC = os.path.join(BASE, "soundpack")   # 内含 sounds/sfx/**.m4a 与 sounds.json


def make_sound_pack():
    """把 soundpack/ 里的原版音效打包成 js/sounds.js 的内容：
       window.SOUNDS = { events: {...}, files: { 'block/stone/break1': 'base64…' } }
       （audio.js 在 file:// 或找不到 sound_events.js 时才用它；Toy 包里直接用它）"""
    import json as _json
    import base64 as _b64
    sj_path = os.path.join(SOUND_SRC, "sounds.json")
    sfx_dir = os.path.join(SOUND_SRC, "sfx")
    if not (os.path.isfile(sj_path) and os.path.isdir(sfx_dir)):
        return ""
    sj = _json.load(open(sj_path, encoding="utf-8"))
    have = {}
    for root, _, fs in os.walk(sfx_dir):
        for f in fs:
            if f.endswith(".m4a"):
                full = os.path.join(root, f)
                name = os.path.relpath(full, sfx_dir)[:-4].replace(os.sep, "/")
                have[name] = full
    events, names = {}, set()
    for ev, d in sj.items():
        lst = []
        for s in d.get("sounds") or []:
            nm = s["name"] if isinstance(s, dict) else s
            if nm in have:
                lst.append({"name": nm, "weight": (s.get("weight") if isinstance(s, dict) else None) or 1})
                names.add(nm)
        if lst:
            events[ev] = lst
    if not events:
        sys.exit("声效：sounds.json 与 sfx 文件对不上")
    files_json = []
    for nm in sorted(names):
        with open(have[nm], "rb") as f:
            files_json.append("%s:%s" % (_json.dumps(nm), _json.dumps(_b64.b64encode(f.read()).decode("ascii"))))
    parts = ["/* 内联音效包：%d 个事件 / %d 个文件（由 build_payload.py 生成） */\n" % (len(events), len(names)),
             "window.SOUND_EVENTS = ", _json.dumps(events, ensure_ascii=False, separators=(",", ":")), ";\n",
             "window.SOUNDS = { events: window.SOUND_EVENTS, files: {", ",\n".join(files_json), "} };\n"]
    out = "".join(parts)
    print("音效包: %d 个事件 / %d 个文件，%.1f MB" % (len(events), len(names), len(out) / 1048576))
    return out


def build_toy(html):
    """Toy 多文件包（每个文件都 ≤1 MB）：index.html 只留结构，脚本全部拆成独立文件按顺序加载。

    - 链接器：manifest（文件名+大小）+ 8 个读取文件的小任务（每轮 /toy/ 上限 8 个同时读取），全部到齐后
      按原顺序执行——这样“先全部加载、再启动”和原页面完全一致；
    - 97 段主脚本与其余内联块按原顺序进队列：主脚本超过 980 KB 的按整行切成 .partN.js；
    - 每个脚本就是一个完整文件（超过 1 MB 的也不拆）；加载器按原顺序逐段执行。
    """
    import shutil as _shutil
    import zipfile

    files = {}
    MODES = {}

    def safe_path(path):
        """Toy 包里文件名只用 ASCII（中文名在平台的上传/取文件里不稳）。"""
        path = re.sub(r"[^A-Za-z0-9_./-]+", lambda m: "_" + "_".join(f"u{ord(c):04x}" for c in m.group(0)) + "_", path)
        return path

    def whole(path, text, mode="w"):
        """mode: "w" 文本；"b" 二进制（大块数据不重新编码，按原字节写）"""
        """整段脚本作为一个单元（文件），不再切块：链接器按原顺序把它们拼回一段再执行，
        所以哪怕超过 1 MB，执行时的完整性与原来完全一样。"""
        path = safe_path(path)
        # （每段单独作为一个文件执行：末尾补分号，块注释/无分号行都能收尾；
        #   数据块自己会被括号包起来，不能补）
        if mode != "b" and "modfiles" not in path and not text.rstrip().endswith(";"):
            text = text + "\n;\n"
        files[path] = text
        MODES[path] = mode
        return [(path,)]

    markers = list(MARKER.finditer(html))
    misc_i = 0
    seg_files = {}
    seg_starts = [html.rfind("<script>", 0, m.end()) for m in markers]
    seg_ends = [html.find("</script>", m.end()) for m in markers]
    first = seg_starts[0]

    class _Blk:
        __slots__ = ("a", "b", "body")

        def __init__(self, a, b, body):
            self.a, self.b, self.body = a, b, body

        def start(self):
            return self.a

        def end(self):
            return self.b

        def group(self, k=0):
            return self.body

    def inline(text):
        out, i = [], 0
        while True:
            j = text.find("<script>", i)
            if j < 0:
                break
            e = text.find("</script>", j)
            if e < 0:
                break
            body = text[j + len("<script>"):e]
            if "</script>" not in body:
                out.append(_Blk(j, e + len("</script>"), body))
            i = e + len("</script>")
        return out

    # 整理成一段段：head、97 段之间的外壳、EOF
    pieces = []  # (文本, 是否处理其中的内联块, tag)

    head_region = html[:first]
    pieces.append((head_region, True, "boot-head"))

    segs = []  # (段正文文件, 段间外壳)
    misc_i = 0
    for idx, m in enumerate(markers):
        name = m.group(1)
        if not name.startswith("js/"):
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        else:
            rel = name
        code = open(os.path.join(SRC, rel), encoding="utf-8").read().rstrip("\n") + "\n"
        seg_files[idx] = whole("js/" + rel.replace("js/", "", 1), code)
        gap_end = seg_starts[idx + 1] if idx + 1 < len(markers) else len(html)
        segs.append(html[seg_ends[idx]:gap_end])

    # 逐段拼外壳与任务队列
    out_parts = []
    body_scripts_order = []  # 依次执行的单元
    # head 里的内联块
    last = 0
    head_region2 = pieces[0][0]
    hblk = inline(head_region2)
    head_sync = []
    boot_units, hook_units, body_units = [], [], []
    # 模组图片路径补丁（mods/... -> __MODFILES）：必须在 mods.js / modapi.js 之前生效
    boot_units.append(whole("js/boot-image-shim.js", SHIM_JS))
    for i, blk in enumerate(hblk):
        out_parts.append(head_region2[last:blk.start()])
        last = blk.end()
        m = re.search(r"window\.__MODFILES\s*=\s*", blk.body)
        if m:
            # __MODFILES 整块（含赋值）作为一个单元；解析时会被括号包起来（见后面的数据块处理）
            body_units.append({"group": whole(f"js/boot-head-{i + 1}-modfiles.js", blk.body, mode="b")})
            continue
        if i == len(hblk) - 1:
            # 最后一块是启动钩子（加载条 / 启动）：原页面等 load 事件，这里由加载器在全部脚本执行完后派发 load，
            # 所以不单独执行它；文件仍然写出，便于对照
            # 旧的加载条脚本（自己数 90 个 script 标签、直接写 #boottext）交给加载器后
            # 会与我们的进度打架，干脆不执行它——进度条由加载器接管
            files_only_hook = whole(f"js/boot-head-{i + 1}.js", blk.body)
            files_only_hook = []
        else:
            boot_units.append(whole(f"js/boot-head-{i + 1}.js", blk.body))
    out_parts.append(head_region2[last:])

    load_list = []  # 运行时要先加载再执行的：全部单元（按顺序）
    for idx in range(len(markers)):
        load_list.extend(seg_files[idx])
        gap = segs[idx]
        g_last = 0
        for j, blk in enumerate(inline(gap)):
            out_parts.append(gap[g_last:blk.start()])
            g_last = blk.end()
            body = blk.body
            load_list.extend(whole(f"js/boot-{idx + 1}-{j + 1}.js", body))
        out_parts.append(gap[g_last:])
    shell = "".join(out_parts)

    # 模组图片/音频路径补丁：必须在 mods.js / modapi.js 之前生效（原文里它在 __MODFILES 之后、主脚本之前）
    boot_units.append(whole("js/boot-image-shim.js", SHIM_JS))

    def flatten(u):
        """单元统一成文件名列表：whole()/旧切块都返回 [(name,)] 或 [name]。"""
        out = []
        for x in (u if isinstance(u, (list, tuple)) else [u]):
            if isinstance(x, (list, tuple)):
                out.extend(n for n in x if isinstance(n, str))
            elif isinstance(x, str):
                out.append(x)
        return out

    manifest, units = [], []
    ordered = list(boot_units) + list(body_units) + list(load_list)
    for item in ordered:
        if isinstance(item, dict):
            files_g = flatten(item["group"])
            units.append({"group": files_g})
            manifest.extend(files_g)
        else:
            names = flatten(item)
            if not names:
                continue
            units.append({"group": names})
            manifest.extend(names)
    # 每个文件执行前必须已经存在的全局（顺序错了就报出来，而不是抛 ReferenceError 卡住整页）
    # 包内脚本自己定义的名字从依赖里排除（只看真正的外部全局）
    defined = set()
    for nm in files:
        code = files[nm]
        for m in re.finditer(r"(?m)^\s*(?:class|function)\s+([A-Za-z_$][\w$]*)", code):
            defined.add(m.group(1))
        for m in re.finditer(r"(?m)^\s*(?:var|let|const)\s+([A-Za-z_$][\w$]*)", code):
            defined.add(m.group(1))
        for m in re.finditer(r"(?:window|self)\.([A-Za-z_$][\w$]*)\s*=", code):
            defined.add(m.group(1))
    need_map = {}
    for item in units:
        nm = item["group"][0]
        need_map[nm] = [n for n in parse_need(files.get(nm, "")) if n not in defined]
    manifest = sorted(set(manifest))
    # ---- 自包含：把每个脚本的源码按文件名挂到页面上（__TOY_SRC），加载器不再逐个 fetch ----
    # （预览页里逐个 fetch 会被拖住/限流，进度停在 0%；页面本身 47 MB，浏览器一次取完最稳）
    src_map = {}
    for nm in manifest:
        code = files.get(nm)
        if code is None:
            continue
        if isinstance(code, bytes):
            code = code.decode("utf-8")
        src_map[nm] = code
    units2 = [{"g": u["group"]} for u in units]
    block = ("window.__TOY_UNITS2 = " + json.dumps(units2, ensure_ascii=False) + ";\n"
             "window.__TOY_SRC = " + json.dumps(src_map, ensure_ascii=False) + ";")
    # JSON 字符串里不能出现字面的 </script>（会在内联时提前截断）
    block = block.replace("</", "<\\/")
    files["js/toy-sources.js"] = block
    bad_names = [n for n in manifest if not re.fullmatch(r"[A-Za-z0-9_./-]+", n)]
    if bad_names:
        sys.exit(f"包内文件名不是纯 ASCII: {bad_names[:3]}")

    # 链接器 + 启动块
    loader_lines = [
        "<script>",
        "/* Toy 多文件包：按顺序加载全部脚本（manifest 固定，先并发取，读完再按原顺序执行） */",

        "window.__TOY_UNITS = " + json.dumps(units) + ";",
        "window.__TOY_NEED = " + json.dumps(need_map) + ";",
        "window.addEventListener('error', function (e) { try { var d = document.getElementById('err'); if (d) { d.style.display = 'block'; d.textContent = '脚本报错：' + (e.filename || '') + ':' + (e.lineno || '') + ' ' + ((e.error && e.error.message) || e.message || ''); } } catch (x) {} });",
        "</script>",
        '<script src="js/loader.js"></script>',
    ]
    head_end_i = shell.find("</head>")
    if head_end_i < 0:
        sys.exit("找不到 </head>")
    # head 里的块都按原顺序进加载器（它们本来就在所有游戏脚本之前）
    page = (shell[:head_end_i] + "".join(loader_lines) + shell[head_end_i:])
    files["index.html"] = page
    # 页面自包含：源码块进 head（最先），加载器在 body 末尾按顺序执行
    page = page.replace('<script src="js/loader.js"></script>', '', 1)
    src_block = files.pop("js/toy-sources.js", "window.__TOY_SRC={};window.__TOY_UNITS2=[];")
    page = page.replace('<head>', '<head><script id="tinymc-src">' + src_block.replace("</script>", "") + '</script>', 1)
    page = page.replace('</body>', '<script id="tinymc-loader">\n' + LOADER_JS + '</script>\n</body>', 1)
    # 纯网页版：不再加载 B站 Toy SDK（账号/三连改走独立「TinyMC 通行证」Toy + 8 位识别码）
    page = page.replace('<script src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>', '')
    files["index.html"] = page
    # Toy 包里没有的几样可选资源：做成空占位，免得 404（emoji 图集 / 预设皮肤 / 方块状态 / 音效事件表）
    files["js/emoji.webp"] = ""
    files["js/skins_data.js"] = "/* Toy 包不带预设皮肤：Skins 拿不到就把列表当空（skins.js onerror/onload 都按 [] 处理） */\n"
    files["js/vstates_data.js"] = "/* Toy 包不带原版方块状态表（只有导出存档时用） */\nwindow.VSTATES = window.VSTATES || {};\n"
    files["js/sound_events.js"] = "/* Toy 包不带音效事件表：没有它音效退回合成音 */\n"
    # 音效：把 sounds/sfx 下的 m4a 内联成 js/sounds.js（SOUND_EVENTS + SOUNDS.files），完全离线可用
    sfx_js = make_sound_pack()
    if sfx_js:
        files["js/sounds.js"] = sfx_js

    # 数据块单元：body 以 { 开头（__MODFILES 的大对象），单独当脚本运行时会被当作"块"解析 ->
    # 用括号包起来：值与原来完全相同，解析方式也不会错
    # 数据块单元：body 是 `window.__MODFILES={...};\n\nwindow.__GENWORKER_TAIL = ...;\nwindow.__makeGenWorker = ...`
    # 单独当脚本运行时，`{` 开头会被当作块解析（Unexpected token ':'）——所以把第一个赋值的目标保留，
    # 对象整体用括号包住：`window.__MODFILES = ({...});`，后面的语句原样保留
    for item in units:
        names_u = item["group"]
        if names_u and "modfiles" in names_u[0]:
            body = files[names_u[0]]
            m0 = re.match(r"\s*window\.__MODFILES\s*=\s*", body)
            if m0:
                head_part = m0.group(0)
                tail_part = body[m0.end():]
                cut = tail_part.find(";\n")
                if cut < 0:
                    cut = tail_part.rfind(";")
                obj, rest = tail_part[:cut], tail_part[cut:]
                files[names_u[0]] = head_part + "(" + obj + ")" + rest
            break

    # index.html 里带上构建版本号（控制台可查，用来确认平台用的是不是最新的包）
    import datetime
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    page = files["index.html"].replace("<title>TinyMC</title>", f"<title>TinyMC</title>\n<meta name=\"tinymc-build\" content=\"{stamp}\">", 1)
    files["index.html"] = page
    print(f"Toy 包构建版本: {stamp}")

    # 写出 + 自检
    if os.path.isdir(TOY_DIR):
        _shutil.rmtree(TOY_DIR)
    for path, text in files.items():
        fp = os.path.join(TOY_DIR, path)
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        if isinstance(text, bytes):
            with open(fp, "wb") as f:
                f.write(text)
        elif MODES.get(path) == "b":
            with open(fp, "wb") as f:
                f.write(text.encode("utf-8"))
        else:
            with open(fp, "w", encoding="utf-8") as f:
                f.write(text)
    # zip 里的条目顺序：index.html 放最前
    order = ["index.html"] + sorted(k for k in files if k != "index.html")
    big, total = [], 0
    for root, _, fs in os.walk(TOY_DIR):
        for f in fs:
            n = os.path.getsize(os.path.join(root, f))
            total += n
            if n > 1024 * 1024:
                big.append((round(n / 1024), os.path.join(root, f)))
    if big:
        print(f"提示: {len(big)} 个文件超过 1 MB（平台上限按解压后的 index.html 算，加载器按顺序拼接执行）："
              + "、".join(os.path.basename(p) for _, p in sorted(big, reverse=True)[:4]))
    verify_split_syntax(files)
    idx = os.path.getsize(os.path.join(TOY_DIR, "index.html"))
    mx = max(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(TOY_DIR) for f in fs)
    print(f"Toy 多文件包: toy_pkg/  {len(files)} 个文件，共 {total/1048576:.2f} MB"
          f"（index.html {idx/1024:.0f} KB，最大 {mx/1024:.0f} KB）")
    tmp = TOY_ZIP + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in order:
            fp = os.path.join(TOY_DIR, rel)
            if os.path.isfile(fp):
                z.write(fp, rel)
    os.replace(tmp, TOY_ZIP)
    print(f"Toy 上传包: {os.path.basename(TOY_ZIP)}  {os.path.getsize(TOY_ZIP)/1048576:.2f} MB")
    return TOY_ZIP


# 注意：下面的注释里不能出现 "</script>"（内联进 HTML 时会提前闭合）
# 注意：下面的注释里不能出现 "</script>"（内联进 HTML 时会提前闭合）
# 注意：注释里不能出现 "</script>"（内联进页面会提前闭合）
# 加载器读页面里的 __TOY_SRC（所有脚本源码已在页面里）与 __TOY_UNITS2（执行顺序），
# 按顺序把每段用 script 标签插进 head 执行；不再逐个 fetch，弱网/预览页也不会卡在 0%。
LOADER_JS = r"""/* TinyMC Toy 包加载器：源码已全部内联在页面里，这里只负责按顺序执行。 */
(function () {
  'use strict';
  var SRC = window.__TOY_SRC || {}, U = window.__TOY_UNITS2 || [];
  var total = 0, k;
  for (k in SRC) total++;
  var bar = document.querySelector('#bootbar i'), txt = null;
  function show(p, s) {
    if (!txt) txt = document.getElementById('boottext');
    if (bar) { try { bar.style.width = p.toFixed(1) + '%'; } catch (e) {} }
    if (txt) txt.textContent = s + '… ' + Math.round(p) + '%';
  }
  show(2, '正在准备脚本（共 ' + total + ' 段）');
  var i = 0, done = false, t0 = performance.now();
  function tick() {
    if (done) return;
    show(10 + 10 * (performance.now() - t0) / 1000 > 30 ? 30 : Math.min(30, 10 + (performance.now() - t0) / 1000),
      '正在执行脚本 ' + i + '/' + U.length);
  }
  var timer = setInterval(tick, 1000);
  function next() {
    if (i >= U.length) {
      done = true;
      clearInterval(timer);
      show(97, '脚本已就位，正在启动');
      try { window.dispatchEvent(new Event('load')); } catch (e) {}
      return;
    }
    var u = U[i++];
    show(5 + 90 * i / Math.max(1, U.length), '正在执行脚本 ' + i + '/' + U.length);
    var code = u.g.map(function (n) { return SRC[n] == null ? '' : SRC[n]; }).join('\n');
    var s;
    try {
      s = document.createElement('script');
      s.text = code + '\n//# sourceURL=/toy/' + u.g[0];
      document.head.appendChild(s);
    } catch (e) {
      console.warn('[Toy] 脚本出错：' + u.g[0], e);
    }
    next();
  }
  next();
})();
"""

SHIM_JS = """/* 离线/Toy 包：把模组相对路径（mods/...）的图片、音频统一换成包内资源（__MODFILES） */
(function () {
  function fix(v) {
    if (typeof v !== 'string') return v;
    if (v.indexOf('mods/') !== 0) return v;
    var m = window.__MODFILES;
    if (!m) return v;
    if (m[v]) return m[v];
    if (m[v.replace(/\\.png$/i, '')]) return m[v.replace(/\\.png$/i, '')];
    if (m[v + '.png']) return m[v + '.png'];
    return v;
  }
  try {
    var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (d && d.set) Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) {
        var u = fix(v);
        // 没有内联的模组图片就别发请求（404 会触发 onerror，导致启动失败）——留空 src
        if (typeof u === 'string' && u.indexOf('mods/') === 0 && u === v) u = '';
        return d.set.call(this, u);
      }
    });
  } catch (e) {}
  try {
    var sa = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (n, v) {
      if (n === 'src') {
        var u = fix(v);
        if (typeof u === 'string' && u.indexOf('mods/') === 0 && u === v) u = '';
        v = u;
      }
      return sa.call(this, n, v);
    };
  } catch (e) {}
})();
"""

KNOWN_GLOBALS = None
# （包内各脚本会定义的名字大多是全局——只在“一个都没定义”时才可能真缺，见 loader 的判定）
BUILTIN_HINT = set()


def parse_need(code):
    """粗略取出一个脚本引用的全局名（其定义不在本包里、也不在浏览器内置里）。"""
    global KNOWN_GLOBALS
    import keyword
    if KNOWN_GLOBALS is None:
        KNOWN_GLOBALS = set(dir(builtins))
        KNOWN_GLOBALS |= {"window", "self", "document", "navigator", "location", "console", "performance", "fetch",
                          "URL", "URLSearchParams", "Blob", "Worker", "Image", "Audio", "WebSocket", "Event",
                          "CustomEvent", "MutationObserver", "Promise", "Math", "JSON", "Object", "Array", "String",
                          "Number", "Boolean", "Function", "RegExp", "Date", "Error", "TypeError", "Map", "Set", "WeakMap",
                          "Python", "Symbol", "Proxy", "Reflect", "BigInt", "globalThis", "Intl", "TextDecoder",
                          "TextEncoder", "atob", "btoa", "requestAnimationFrame", "cancelAnimationFrame",
                          "setTimeout", "clearTimeout", "setInterval", "clearInterval", "alert", "confirm",
                          "localStorage", "sessionStorage", "indexedDB", "crypto", "MessageChannel", "ImageData",
                          "HTMLCanvasElement", "OffscreenCanvas", "Path2D", "DOMParser", "XMLSerializer",
                          "FileReader", "XMLHttpRequest", "Notification", "MediaRecorder", "AudioContext",
                          "webkitAudioContext", "structuredClone", "queueMicrotask", "matchMedia", "screen",
                          "history", "addEventListener", "removeEventListener", "dispatchEvent", "innerWidth",
                          "innerHeight", "devicePixelRatio", "EventSource", "BroadcastChannel", "open", "close",
                          "postMessage", "parent", "top", "frames", "caches", "GainNode", "CanvasRenderingContext2D",
                          "WebGL2RenderingContext", "WebGLRenderingContext", "Response", "Request", "Headers",
                          "FormData", "Blob2", "undefined", "NaN", "Infinity"}
    # 去掉注释与字符串，避免误报
    code2 = re.sub(r"/\*.*?\*/", " ", code, flags=re.S)
    code2 = re.sub(r"//[^\n]*", " ", code2)
    code2 = re.sub(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`", '""', code2, flags=re.S)
    need = []
    for m in re.finditer(r"(?<![\w$.])([A-Z][A-Za-z0-9_]*)(?=\s*\.)", code2):
        n = m.group(1)
        if n in KNOWN_GLOBALS or n in BUILTIN_HINT or keyword.iskeyword(n) or n in ("this",):
            continue
        if n not in need:
            need.append(n)
    return need


def verify_split_syntax(files):
    """切块自检：每个被切过的脚本，按顺序拼接后必须能通过 node --check（切块只看整行，接回去应与原文一致）。"""
    import subprocess
    import tempfile
    groups = {}
    for path in files:
        m = None
        for suf in (".js",):
            if path.endswith(suf):
                m = 1
        if not m:
            continue
        mm = None
        import re as _re
        g = _re.match(r"^(.*?)(?:\.part(\d+))?\.js$", path)
        if not g:
            continue
        base = g.group(1)
        idx = int(g.group(2) or 1)
        groups.setdefault(base, []).append((idx, path))
    bad = []
    for base, lst in groups.items():
        if len(lst) < 2:
            continue
        lst.sort()
        joined = "".join(files[p] for _, p in lst)
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
            f.write(joined)
            tmp = f.name
        r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
        os.unlink(tmp)
        if r.returncode != 0:
            bad.append((base, (r.stderr or "").strip().splitlines()[:3]))
    if bad:
        sys.exit("切块后语法自检失败: " + str(bad[:3]))
    print(f"切块自检通过: {len([1 for b, l in groups.items() if len(l) > 1])} 组")


def main():
    t0 = time.time()
    tmpl_path, html = load_base()
    print(f"模板: {os.path.basename(tmpl_path)}  {len(html)/1048576:.1f} MB")

    markers = list(MARKER.finditer(html))
    if len(markers) != 104:
        sys.exit(f"标记数量异常: {len(markers)}（应为 104）")

    js_count = sum(1 for m in markers if m.group(1).startswith("js/"))
    if js_count != 97 or len(markers) - js_count != 7:
        sys.exit(f"分段异常: js={js_count} misc={len(markers)-js_count}")

    parts = []
    pos = 0
    misc_i = 0
    seen_sound = set()
    pending_sfx = [None]
    for m in markers:
        start = m.end()
        end = html.find("</script>", start)
        if end < 0:
            sys.exit(f"{m.group(1)}: 找不到段尾 </script>")
        shell = html[pos:start]
        name = m.group(1)
        if name in INJECT_BEFORE:
            k = shell.rfind("<script>")
            if k < 0:
                sys.exit(f"{name}: 找不到 <script> 开头，无法注入额外脚本")
            block = ""
            for ef in INJECT_BEFORE[name]:
                code = open(os.path.join(SRC, "js", ef), encoding="utf-8").read().rstrip("\n")
                if "</script>" in code:
                    sys.exit(f"{ef} 里含有 </script>，无法内联")
                block += "<script>\n" + code + "\n</script>\n"
            shell = shell[:k] + block + shell[k:]
        parts.append(("shell", shell))
        # 音效包插到 audio.js 之前（audio.js 一启动就用 window.SOUNDS）
        if name == "js/audio.js" and "sound-injected" not in seen_sound:
            sfx_js = make_sound_pack()
            if sfx_js:
                # 音效块放在 audio.js 段之后（独立 <script>）：audio.js 段本身一字不改
                pending_sfx[0] = sfx_js
            seen_sound.add("sound-injected")
        if name.startswith("js/"):
            rel = name
        else:
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        path = os.path.join(SRC, rel)
        if not os.path.exists(path):
            sys.exit(f"缺少源文件: {rel}")
        body = open(path, encoding="utf-8").read().rstrip("\n") + "\n"
        if "</script>" in body:
            sys.exit(f"{rel} 里含有 </script>，无法内联")
        parts.append(("seg", body))
        if name in INJECT_AFTER:
            block = ""
            for ef in INJECT_AFTER[name]:
                code = open(os.path.join(SRC, "js", ef), encoding="utf-8").read().rstrip("\n")
                if "</script>" in code:
                    sys.exit(f"{ef} 里含有 </script>，无法内联")
                block += "</script>\n<script>\n" + code + "\n"
            parts.append(("raw", block))
        pos = end
        if name == "js/audio.js" and pending_sfx[0]:
            parts.append(("sfx", "</script>\n<script>\n" + pending_sfx[0].replace("</script>", "<\\/script>") + "</script>\n<script>\n"))
            pending_sfx[0] = None
    tail, ok, how = strip_fan_patch(html[pos:])
    if not ok:
        sys.exit("粉丝补丁处理失败: " + how)
    print(how)
    parts.append(("tail", tail))

    old_replaced = old_skipped = patched = 0
    chunks = []
    for kind, text in parts:
        if kind in ("shell", "tail", "raw"):
            text, n, k = rebrand(text)
            old_replaced += n
            old_skipped += k
            for before, after in SHELL_PATCHES:
                # 补丁串先过一遍改名，匹配的是改名后的页面
                before, after = rebrand(before)[0], rebrand(after)[0]
                if before in text:
                    text = text.replace(before, after)
                    patched += 1
        chunks.append(text)
    new_html = "".join(chunks)
    # 修复离线包 worldgen worker：__SRCS 的键带 js/ 前缀，__makeGenWorker 原来按裸文件名取导致一个模块都没取到
    _gw_old = '["worldgen_data.js", "blockdata.js", "modapi.js", "worldgen.js", "structures_data.js", "structgen.js", "structtypes.js", "mods/tconstruct/data.js"'
    _gw_new = '["js/worldgen_data.js", "js/blocktags.js", "js/blockdata.js", "js/modapi.js", "js/worldgen.js", "js/structures_data.js", "js/structgen.js", "js/structtypes.js", "mods/tconstruct/data.js"'
    if _gw_old in new_html:
        new_html = new_html.replace(_gw_old, _gw_new)
        print("修补 worldgen worker 的 __SRCS 键前缀（js/）")
    else:
        print("警告：没找到 worldgen worker 的源列表")
    _dup_old = "if (!c) continue;\n    if (!window.__SRC_URLS[k]) window.__SRC_URLS[k] = URL.createObjectURL(new Blob([c], { type: 'text/javascript' }));"
    _dup_new = "if (!c) continue;\n    if (k.indexOf('mods/') === 0 && window.__OFFLINE_MODS && k !== 'mods/tconstruct/data.js') continue;\n    if (!window.__SRC_URLS[k]) window.__SRC_URLS[k] = URL.createObjectURL(new Blob([c], { type: 'text/javascript' }));"
    if _dup_old in new_html:
        new_html = new_html.replace(_dup_old, _dup_new)
        print("修补 worldgen worker：离线包内置模组数据去重（只导入一次合并脚本）")
    # worldgen worker 改成把所有模块源码拼成一个 blob（多个 blob URL 传 importScripts 在 Chromium 里会 NetworkError）
    _a = "  var urls = [];\n"
    _b = "    if (!window.__SRC_URLS[k]) window.__SRC_URLS[k] = URL.createObjectURL(new Blob([c], { type: 'text/javascript' }));\n    urls.push(window.__SRC_URLS[k]);"
    _c = "  var src = 'importScripts(' + JSON.stringify(urls) + ');\\n' + window.__GENWORKER_TAIL;"
    if _a in new_html and _b in new_html and _c in new_html:
        new_html = new_html.replace(_a, "  var combined = '';\n", 1)
        new_html = new_html.replace(_b, "    combined += c + '\\n;\\n';", 1)
        new_html = new_html.replace(_c, "  var src = combined + '\\n' + window.__GENWORKER_TAIL;", 1)
        print("修补 worldgen worker：合并所有模块为单个 blob")
    else:
        print("警告：worldgen worker 合并补丁未命中", _a in new_html, _b in new_html, _c in new_html)

    print(f"外壳品牌名替换: {old_replaced} 处（跳过 base64 内 {old_skipped} 处）")
    # 模板尾部「原版注入版」的小脚本把 RoomService.base 写死成旧官方服务器（xz.honghemc.cn:8443）：
    # 这一版所有需要服务器的功能都走自建服务器（js/netconfig.js 的 NET_CONFIG.rooms），把这段覆盖去掉
    ov_bad = "RoomService.base = function () { return 'https://xz.honghemc.cn:8443'; };"
    if ov_bad in new_html:
        new_html = new_html.replace(ov_bad, "/* 自建服务器：RoomService.base 由 js/netconfig.js 的 NET_CONFIG.rooms 决定 */")
        print("移除写死旧官方服务器的 RoomService.base 覆盖")


    # 原文里 __GENWORKER_TAIL = "'use strict'... 的转义丢了（\. 变成了 .）：把开头那个 ' 补回 \'
    # 模板里的「用户模组」加载器（数据段 / 代码段）读的是改名后的旧键 TinyMC-usermods：
    # 那是同源猫猫激战写模组的地方。改成读当前键 tinymc-usermods（modapi / 模组导入 / 模组商店 用的），并跳过被禁用的模组
    old_get = "JSON.parse(localStorage.getItem('TinyMC-usermods') || '[]') || []"
    new_get = ("(JSON.parse(localStorage.getItem('tinymc-usermods') || '[]') || []).filter(function (m) { "
               "try { if (!m || (JSON.parse(localStorage.getItem('tinymc-usermods-off') || '[]') || []).indexOf(m.id) >= 0) return false; "
               "var act = (typeof Mods !== 'undefined' && Mods.active) || []; return act.indexOf(m.id) >= 0; } "
               "catch (e) { return !!m; } })")
    n_rep = new_html.count(old_get)
    if n_rep:
        new_html = new_html.replace(old_get, new_get)
        print(f"用户模组加载器：改读 tinymc-usermods 并跳过已禁用模组（{n_rep} 处）")
    else:
        print("警告：没找到模板里的用户模组加载器旧键引用")

    # 内置（随模板打进 boot 脚本的）模组（armor / luckyblock）也按当前世界的 Mods.active 过滤：
    # 以前不管世界有没有启用都静态加载，世界存档里禁用了幸运方块它照样生效
    old_b = "var list = (window.__BUILTIN_MODS || []).slice();"
    new_b = ("var list = (window.__BUILTIN_MODS || []).filter(function (m) { try { if (!m) return false; "
             "if (m.id === 'armor') return true; var act = (typeof Mods !== 'undefined' && Mods.active) || []; "
             "return act.indexOf(m.id) >= 0; } catch (e) { return true; } });")
    nb = new_html.count(old_b)
    if nb:
        new_html = new_html.replace(old_b, new_b)
        print(f"内置用户模组按世界启用过滤（{nb} 处）")
    else:
        print("警告：没找到 __BUILTIN_MODS 默认加载行")

    # 离线包的区块生成 worker 也拿到当前世界的启用模组，数据脚本里的门控才会按世界生效
    old_w = "  var combined = '';\n"
    new_w = ("  var __act = (typeof Mods !== 'undefined' && Mods && Mods.active) ? Mods.active : [];\n"
             "  var combined = 'self.Mods={active:' + JSON.stringify(__act) + ',register:function(id,d){(this.defs||(this.defs={}))[id]=d;}};\\n';\n")
    if old_w in new_html:
        new_html = new_html.replace(old_w, new_w, 1)
        print("离线 worker 传入当前世界的模组列表")
    else:
        print("警告：没找到离线 worker 的 combined 初始化行")

    bad = 'window.__GENWORKER_TAIL = "\''
    if bad in new_html:
        new_html = new_html.replace(bad, 'window.__GENWORKER_TAIL = "\\\'', 1)
        print("修补 __GENWORKER_TAIL 字符串转义")
    if patched != len(SHELL_PATCHES):
        print(f"外壳补丁未全部生效: {patched}/{len(SHELL_PATCHES)}（模板来自原站，缺的补丁可能属于别的打包入口）")
    print(f"外壳外观补丁: {patched} 处")

    # 自检：重新解析，逐段比对 src
    check = list(MARKER.finditer(new_html))
    if len(check) != 104:
        sys.exit(f"自检失败: 新页面标记数 {len(check)}")
    misc_i = 0
    for m in check:
        start = m.end()
        end = new_html.find("</script>", start)
        name = m.group(1)
        if name.startswith("js/"):
            rel = name
        else:
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        want = open(os.path.join(SRC, rel), encoding="utf-8").read().rstrip("\n")
        got = new_html[start:end].rstrip("\n")
        # 音效块追加在 audio.js 段之后：比对时截断
        cut = got.find("</script>\n<script>\n")
        if cut > 0 and "window.SOUND_EVENTS =" in got[cut:]:
            got = got[:cut]
        # 音效块是额外注入的 <script>，不在模板段里：比对前从开头剔掉
        if got != want:
            sys.exit(f"自检失败: {rel} 内容不一致")

    for gone in ("Account.allUnlocked = function", "FollowGateScreen' }", "singleGate = function", "NewsBoard.items = []"):
        if gone in new_html:
            sys.exit(f"自检失败: 粉丝补丁里 {gone!r} 还在，真实登录/门槛流程没恢复")
    left = count_old(new_html)
    left_names = sorted({w for w, _ in left})
    print(f"残留旧名（base64 外）: {len(left)} 处 {left_names}")
    # (YYMC/yymc 只可能来自 base64 之外的 HTML id——已一并改名；大写 YYMC 一处都不能剩)
    if "YYMC" in left_names:
        sys.exit("仍有 YYMC 未替换，终止")
    for w, ctx in left:
        if w != "YYMC":
            print(f"  {w}: {ctx!r}")
    if sum(1 for w, _ in left if w == "OpusMC") > 1:
        sys.exit("OpusMC 残留过多，终止")

    print(f"自检通过: 104 段（js 97 / misc 7），{len(new_html)/1048576:.1f} MB HTML")

    data = new_html.encode("utf-8")
    print("gzip 压缩中…", flush=True)
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    tmp = OUT + ".tmp"
    with open(tmp, "wb") as f:
        f.write(packed)
    os.replace(tmp, OUT)
    print(f"写入 {os.path.basename(OUT)}: {len(packed)/1048576:.2f} MB，耗时 {time.time()-t0:.1f}s")

    build_toy(new_html)


if __name__ == "__main__":
    main()
