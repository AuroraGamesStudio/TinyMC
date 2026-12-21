'use strict';
// ---------------------------------------------------------------------------
// AI 原版模组转换器：读取 Fabric / Forge / NeoForge 的 .jar，提取元数据、贴图、语言、
// 模型映射、配方和 class 常量池信息，调用服务器 /api/ai/modconvert（DeepSeek + 积分）
// 自动生成 TinyMC 的 data.js / code.js，并打包成 .tinymc 模组（可本地安装 / 下载）。
// ---------------------------------------------------------------------------
(function () {
  if (window.__TinyMC_MODCONVERT__) return;
  window.__TinyMC_MODCONVERT__ = true;
  var MOD_KEY = 'tinymc-usermods', OFF_KEY = 'tinymc-usermods-off', COST_MOD = 10;
  var activeScreen = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(raw, fallback) {
    var s = String(raw || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    s = s.replace(/^[^a-z]+/, '');
    if (s.length > 30) s = s.slice(0, 30).replace(/_+$/g, '');
    if (!s || s.length < 2) s = fallback || 'aimod';
    return s;
  }
  function fmtSize(n) {
    n = Number(n) || 0;
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }
  function decodeUtf8(u8) {
    try { return new TextDecoder('utf-8').decode(u8); } catch (e) { return ''; }
  }
  function jsonFromZip(zip, path) {
    try { if (zip[path]) return JSON.parse(decodeUtf8(zip[path])); } catch (e) {}
    return null;
  }
  function u8ToBase64(u8) {
    var out = '', chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      out += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + chunk)));
    }
    return btoa(out);
  }
  function dataUrlToU8(url) {
    try {
      var b64 = String(url || '').split(',')[1] || '';
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (e) { return new Uint8Array(0); }
  }
  function readArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onload = function () { resolve(rd.result); };
      rd.onerror = function () { reject(new Error('读取文件失败')); };
      rd.readAsArrayBuffer(file);
    });
  }
  function baseUrl() {
    try { if (typeof RecCloud !== 'undefined' && RecCloud.base) { var b = RecCloud.base(); if (b) return b.replace(/\/+$/, ''); } } catch (e) {}
    try { if (typeof RoomService !== 'undefined' && RoomService.base && RoomService.base()) return RoomService.base().replace(/\/+$/, ''); } catch (e) {}
    return String((window.NET_CONFIG && NET_CONFIG.rooms) || '').replace(/\/+$/, '');
  }
  function token() {
    try { if (typeof RecCloud !== 'undefined' && RecCloud.token && RecCloud.token()) return RecCloud.token(); } catch (e) {}
    try { if (typeof Account !== 'undefined' && Account.token) return Account.token; } catch (e) {}
    try { if (typeof Account !== 'undefined' && Account.name) return 'off:' + Account.name; } catch (e) {}
    return '';
  }
  function parseResp(r) {
    return r.text().then(function (t) {
      var j = null;
      try { j = JSON.parse(t); } catch (e) {}
      if (!j) j = { error: 'HTTP ' + r.status };
      if (!r.ok || j.error) {
        var err = new Error(j.error || ('HTTP ' + r.status));
        err.data = j;
        throw err;
      }
      return j;
    }, function () { throw new Error('连不上服务器，检查一下网络'); });
  }
  function getCredits() {
    var tok = token(), base = baseUrl();
    if (!tok) return Promise.reject(new Error('请先在「皮肤与装饰」里设置玩家名（或先用通行证登录）'));
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    return fetch(base + '/api/credits/status?t=' + encodeURIComponent(tok), { cache: 'no-store' }).then(parseResp);
  }
  function signIn() {
    var tok = token(), base = baseUrl();
    if (!tok) return Promise.reject(new Error('请先设置玩家名或登录'));
    return fetch(base + '/api/credits/signin', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ _t: tok }) }).then(parseResp);
  }
  function convertRequest(payload) {
    var tok = token(), base = baseUrl();
    if (!tok) return Promise.reject(new Error('请先设置玩家名或登录后再使用 AI 转换'));
    if (!base) return Promise.reject(new Error('还没有配置服务器地址'));
    var ctl = null;
    try { ctl = new AbortController(); } catch (e) {}
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 110000) : 0;
    var opts = { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ _t: tok }, payload || {})) };
    if (ctl) opts.signal = ctl.signal;
    return fetch(base + '/api/ai/modconvert', opts).then(function (r) {
      if (timer) clearTimeout(timer);
      return parseResp(r);
    }, function (e) {
      if (timer) clearTimeout(timer);
      if (e && e.name === 'AbortError') throw new Error('AI 转换超时了，积分已退回，请稍后再试');
      throw new Error('连不上 AI 转换服务器，检查网络后再试');
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      if (e && e.data && e.data.credits && activeScreen) activeScreen.applyCredits(e.data.credits);
      throw e;
    });
  }

  // ---- 读取 Java class 常量池里的字符串（不运行字节码，只做特征分析）----
  function classUtf8Strings(u8) {
    if (!u8 || u8.length < 10) return [];
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0) !== 0xCAFEBABE) return [];
    var p = 8, count = dv.getUint16(p), out = []; p += 2;
    for (var i = 1; i < count && p < u8.length; i++) {
      var tag = u8[p++];
      if (tag === 1) {
        if (p + 2 > u8.length) break;
        var len = dv.getUint16(p); p += 2;
        if (p + len > u8.length) break;
        if (len >= 3 && len <= 240) {
          var raw = u8.subarray(p, p + len), printable = true;
          for (var q = 0; q < raw.length; q++) { if (raw[q] < 32 || raw[q] > 126) { printable = false; break; } }
          if (printable) out.push(decodeUtf8(raw));
        }
        p += len;
      } else if (tag === 3 || tag === 4 || tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 17 || tag === 18) {
        p += 4;
      } else if (tag === 5 || tag === 6) {
        p += 8; i++;
      } else if (tag === 7 || tag === 8 || tag === 16 || tag === 19 || tag === 20) {
        p += 2;
      } else if (tag === 15) {
        p += 3;
      } else break;
    }
    return out;
  }

  function parseToml(txt) {
    var out = { mods: [], mcRange: '' };
    if (!txt) return out;
    var lines = String(txt).split(/\r?\n/), inMods = false, inDeps = false, curMod = null, depModId = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/#.*$/, '').trim();
      if (!line) continue;
      if (/^\[\[mods\]\]$/i.test(line)) { curMod = {}; out.mods.push(curMod); inMods = true; inDeps = false; continue; }
      if (/^\[\[dependencies\.[^\]]+\]\]$/i.test(line)) { inMods = false; inDeps = true; depModId = ''; continue; }
      if (/^\[/.test(line)) { inMods = false; inDeps = false; curMod = null; continue; }
      var m = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
      if (!m) continue;
      var k = m[1], v = m[2].trim();
      if ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'")) v = v.slice(1, -1);
      if (inMods && curMod) curMod[k] = v;
      if (inDeps) {
        if (k === 'modId') depModId = v;
        if (depModId === 'minecraft' && k === 'versionRange') out.mcRange = v;
      }
    }
    return out;
  }

  function baseNameNoExt(path) {
    var f = String(path || '').split('/').pop() || '';
    return f.replace(/\.png$/i, '');
  }
  function normTexName(raw) {
    var s = String(raw || '').replace(/\.png$/i, '').split(':').pop();
    s = s.split('/').pop();
    return s.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function parseJarFile(buf, fileName) {
    if (typeof fflate === 'undefined' || !fflate.unzipSync) throw new Error('浏览器缺少 ZIP 解包组件');
    var u8 = new Uint8Array(buf), zip;
    try { zip = fflate.unzipSync(u8); } catch (e) { throw new Error('这个 JAR 解析失败，可能不是有效的模组 jar 或压缩格式不受支持'); }
    var paths = Object.keys(zip);
    if (!paths.length) throw new Error('JAR 里是空的');
    var info = {
      id: '', name: '', version: '', author: '', description: '', loader: '', mcVersion: '',
      dependencies: [], warnings: []
    };
    var fab = jsonFromZip(zip, 'fabric.mod.json');
    var quilt = jsonFromZip(zip, 'quilt.mod.json');
    var neoText = zip['META-INF/neoforge.mods.toml'] ? decodeUtf8(zip['META-INF/neoforge.mods.toml']) : '';
    var forgeText = zip['META-INF/mods.toml'] ? decodeUtf8(zip['META-INF/mods.toml']) : '';
    var manifest = zip['META-INF/MANIFEST.MF'] ? decodeUtf8(zip['META-INF/MANIFEST.MF']) : '';
    var mixinCount = 0, accessWidener = false, jarInJar = false, hasNative = false;
    var classPaths = [], textureEntries = [], recipeEntries = [], langEntries = [];
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i];
      if (/\.class$/i.test(p)) classPaths.push(p);
      if (/^assets\/[^/]+\/textures\/.+\.png$/i.test(p)) textureEntries.push(p);
      if (/(^|\/)(mixins?[^/]*\.json|.*\.mixins\.json)$/i.test(p) || /(^|\/)mixins\//i.test(p)) mixinCount++;
      if (/\.accesswidener$/i.test(p)) accessWidener = true;
      if (/^META-INF\/(jars|jarjar)\//i.test(p)) jarInJar = true;
      if (/\.(so|dll|dylib|jnilib)$/i.test(p)) hasNative = true;
      if (/^data\/[^/]+\/recipes?\/.+\.json$/i.test(p)) recipeEntries.push(p);
      if (/^assets\/[^/]+\/lang\/[^/]+\.json$/i.test(p)) langEntries.push(p);
    }
    if (fab && typeof fab === 'object') {
      info.loader = 'Fabric';
      info.id = fab.id || ''; info.name = fab.name || ''; info.version = fab.version || '';
      info.description = typeof fab.description === 'string' ? fab.description : '';
      if (Array.isArray(fab.authors)) info.author = fab.authors.map(function (a) { return typeof a === 'string' ? a : (a && a.name) || ''; }).filter(Boolean).join(', ');
      if (fab.depends && fab.depends.minecraft) info.mcVersion = String(fab.depends.minecraft);
      if (fab.depends && Array.isArray(fab.depends)) info.dependencies = fab.depends.slice(0, 12);
      if (Array.isArray(fab.mixins)) mixinCount += fab.mixins.length;
      else if (fab.mixins && typeof fab.mixins === 'object') mixinCount += Object.keys(fab.mixins).length;
    } else if (quilt && typeof quilt === 'object') {
      info.loader = 'Quilt';
      var ql = quilt.quilt_loader || {}, qm = ql.metadata || {};
      info.id = ql.id || ''; info.version = ql.version || '';
      info.name = typeof qm.name === 'string' ? qm.name : '';
      info.description = typeof qm.description === 'string' ? qm.description : '';
      if (qm.contributors && typeof qm.contributors === 'object') info.author = Object.keys(qm.contributors).slice(0, 6).join(', ');
      if (ql.depends) { var gm = Array.isArray(ql.depends) ? ql.depends.find(function (d) { return d && d.id === 'minecraft'; }) : null; if (gm && gm.versions) info.mcVersion = String(gm.versions); }
    } else if (neoText || forgeText) {
      info.loader = neoText ? 'NeoForge' : 'Forge';
      var toml = parseToml(neoText || forgeText), tm = toml.mods[0] || {};
      info.id = tm.modId || ''; info.name = tm.displayName || ''; info.version = tm.version || '';
      info.description = tm.description || ''; info.author = tm.authors || tm.author || '';
      info.mcVersion = toml.mcRange || '';
      if (info.loader === 'Forge' && /neoforge/i.test(manifest + (tm.modLoader || ''))) info.loader = 'NeoForge';
    } else {
      info.loader = '原版 / 未知加载器';
      var mt = /Implementation-Title:\s*(.+)/i.exec(manifest);
      if (mt) info.name = mt[1].trim();
      if (/fabricmc/i.test(classPaths.join(' '))) info.loader = 'Fabric';
      else if (/neoforged/i.test(classPaths.join(' '))) info.loader = 'NeoForge';
      else if (/minecraftforge/i.test(classPaths.join(' '))) info.loader = 'Forge';
    }
    if (!info.name) info.name = String(fileName || '').replace(/\.jar$/i, '');
    info.id = slug(info.id || info.name || fileName, 'aimod');
    if (!info.author) info.author = '原版模组作者';

    // 贴图（优先 item / block，限制大小和数量，存成 data URL）
    function prio(p) {
      if (/\/textures\/item\//i.test(p)) return 0;
      if (/\/textures\/block\//i.test(p)) return 1;
      if (/\/textures\/models?\//i.test(p)) return 2;
      if (/\/textures\/entity\//i.test(p)) return 3;
      if (/\/textures\/gui\//i.test(p)) return 4;
      return 5;
    }
    textureEntries.sort(function (a, b) { return prio(a) - prio(b) || a.localeCompare(b); });
    var textureMap = {}, texturePaths = {}, texNames = [], skippedTex = 0;
    for (i = 0; i < textureEntries.length && texNames.length < 48; i++) {
      var tp = textureEntries[i], tu = zip[tp];
      if (!tu || tu.length > 180000) { skippedTex++; continue; }
      var tn = normTexName(tp);
      if (!tn || textureMap[tn]) continue;
      try {
        textureMap[tn] = 'data:image/png;base64,' + u8ToBase64(tu);
        texturePaths[tn] = tp.replace(/^assets\/[^/]+\/textures\//, '');
        texNames.push(tn);
      } catch (e) { skippedTex++; }
    }
    if (skippedTex) info.warnings.push('跳过了 ' + skippedTex + ' 张过大的贴图');

    // 语言文件（en_us 先，zh_cn 后覆盖）
    langEntries.sort(function (a, b) {
      var sa = /zh_cn\.json$/i.test(a) ? 1 : 0, sb = /zh_cn\.json$/i.test(b) ? 1 : 0;
      return sa - sb;
    });
    var lang = {}, langCount = 0;
    for (i = 0; i < langEntries.length; i++) {
      var lj = jsonFromZip(zip, langEntries[i]);
      if (!lj || typeof lj !== 'object') continue;
      var lk = Object.keys(lj);
      langCount += lk.length;
      for (var j = 0; j < lk.length && Object.keys(lang).length < 220; j++) {
        var v = lj[lk[j]];
        if (typeof v === 'string' && v.length <= 100) lang[lk[j]] = v;
      }
    }

    // 物品模型 -> 贴图 名映射
    var modelTextures = {}, modelCount = 0;
    for (i = 0; i < paths.length && Object.keys(modelTextures).length < 80; i++) {
      var mp = paths[i];
      var mm = /^assets\/[^/]+\/models\/item\/(.+)\.json$/i.exec(mp);
      if (!mm) continue;
      modelCount++;
      var mj = jsonFromZip(zip, mp);
      if (!mj || !mj.textures) continue;
      var vals = Object.keys(mj.textures).map(function (k) { return mj.textures[k]; });
      for (var q = 0; q < vals.length; q++) {
        if (typeof vals[q] !== 'string') continue;
        var tn2 = normTexName(vals[q]);
        if (tn2) { modelTextures[mm[1]] = tn2; break; }
      }
    }

    // 配方摘要
    var recipes = [];
    for (i = 0; i < recipeEntries.length && recipes.length < 30; i++) {
      var rj = jsonFromZip(zip, recipeEntries[i]);
      if (!rj || typeof rj !== 'object') continue;
      var rs = JSON.stringify(rj);
      if (rs.length > 420) rs = rs.slice(0, 417) + '...';
      recipes.push(rs);
    }

    // class 常量池特征字符串
    var rawStrs = [], seenStr = {}, scanned = 0;
    var lowId = info.id.toLowerCase();
    for (i = 0; i < classPaths.length && scanned < 70; i++) {
      var cp = classPaths[i], cu = zip[cp];
      if (!cu || cu.length > 600000) continue;
      scanned++;
      var ss = classUtf8Strings(cu);
      for (j = 0; j < ss.length; j++) {
        var s = ss[j];
        if (!s || s.length < 3 || s.length > 56 || seenStr[s]) continue;
        if (/^(java|javax|jdk|sun|net\/minecraft|com\/mojang|net\/fabricmc|net\/minecraftforge|net\/neoforged|org\/apache|com\/google|it\/unimi|org\/slf4j|org\/objectweb|kotlin|scala)/i.test(s)) continue;
        if (/[\s;()\[\]<>"]/.test(s)) continue;
        var score = 0;
        if (/^[a-z][a-z0-9_]*:[a-z0-9_\/]+$/.test(s)) score += 4;
        if (s.toLowerCase().indexOf(lowId) >= 0) score += 3;
        if (/_/.test(s) && /^[a-z0-9_]+$/.test(s)) score += 1;
        if (/^[A-Z][A-Za-z0-9_]{2,30}$/.test(s) && s.toLowerCase().indexOf(lowId) >= 0) score += 2;
        if (score <= 0) continue;
        seenStr[s] = true;
        rawStrs.push({ s: s, score: score });
      }
    }
    rawStrs.sort(function (a, b) { return b.score - a.score || a.s.localeCompare(b.s); });
    var classStrings = rawStrs.slice(0, 160).map(function (x) { return x.s; });
    var classFiles = classPaths.slice(0, 70).map(function (x) { return x.replace(/^BOOT-INF\/classes\//, '').replace(/^META-INF\/versions\/[^/]+\//, '').replace(/\.class$/i, ''); });

    if (mixinCount) info.warnings.push('检测到 ' + mixinCount + ' 个 Mixin 文件，相关注入无法直接运行');
    if (accessWidener) info.warnings.push('检测到 Access Widener');
    if (jarInJar) info.warnings.push('检测到 Jar-in-Jar 内嵌依赖');
    if (hasNative) info.warnings.push('检测到本地库（.so/.dll）');

    return {
      id: info.id, name: info.name, version: info.version, author: info.author, desc: info.description,
      loader: info.loader, mcVersion: info.mcVersion, dependencies: info.dependencies,
      fileName: fileName, fileSize: u8.length,
      textureMap: textureMap, texturePaths: texturePaths, textures: texNames,
      modelTextures: modelTextures, lang: lang, recipes: recipes,
      classStrings: classStrings, classFiles: classFiles,
      summary: {
        files: paths.length, classes: classPaths.length, textures: textureEntries.length,
        texturesIncluded: texNames.length, recipes: recipeEntries.length, models: modelCount,
        langKeys: langCount, mixins: mixinCount, accessWidener: accessWidener,
        jarInJar: jarInJar, natives: hasNative, classStrings: classStrings.length
      },
      warnings: info.warnings
    };
  }

  // ---- AI 结果校验 & 打包 ----
  function validTool(t) { return ['pickaxe', 'axe', 'shovel', 'hoe', 'sword'].indexOf(t) >= 0; }
  function isVanillaTile(name) {
    try { return typeof ASSETS !== 'undefined' && ASSETS && ASSETS.tiles && ASSETS.tiles[name] !== undefined; } catch (e) { return false; }
  }
  function resolveTexture(ref, parsed, aliases, kind, fallback) {
    var raw = String(ref == null ? '' : ref).trim().replace(/\.png$/i, '');
    if (!raw) return { tex: fallback, modName: '' };
    if (aliases && typeof aliases === 'object' && aliases[raw]) raw = String(aliases[raw]).replace(/\.png$/i, '');
    if (/^minecraft:/i.test(raw)) {
      var vn = raw.slice(10).toLowerCase();
      if (isVanillaTile(vn)) return { tex: 'minecraft:' + vn, modName: '' };
    }
    var n = normTexName(raw);
    if (parsed.textureMap[n]) return { tex: n, modName: n };
    // case-insensitive / exact path basename
    var lower = raw.toLowerCase();
    for (var k in parsed.textureMap) {
      if (k.toLowerCase() === lower || k.toLowerCase() === normTexName(raw)) return { tex: k, modName: k };
    }
    // fuzzy: suffix / substring
    var best = '';
    for (k in parsed.textureMap) {
      if (k.indexOf(n) >= 0 || n.indexOf(k) >= 0) { if (k.length > best.length) best = k; }
    }
    if (best) return { tex: best, modName: best };
    if (/^minecraft:/i.test(raw) && isVanillaTile(raw.slice(10))) return { tex: raw, modName: '' };
    if (isVanillaTile(n)) return { tex: 'minecraft:' + n, modName: '' };
    return { tex: fallback, modName: '' };
  }
  function clampNum(v, min, max, def) {
    v = Number(v);
    if (!isFinite(v)) return def;
    return Math.max(min, Math.min(max, v));
  }
  function normalizeModData(parsed, ai, warnings) {
    var id = parsed.id, d = ai && ai.data && typeof ai.data === 'object' ? ai.data : {};
    var aliases = ai && ai.textureAliases && typeof ai.textureAliases === 'object' ? ai.textureAliases : {};
    var usedTextures = {}, rename = {}, blocks = {}, items = {}, blockNames = {}, itemNames = {};
    function ensureKey(k, prefix) {
      var s = String(k || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
      if (!s) return '';
      if (s.indexOf(id + '_') !== 0) s = id + '_' + s.replace(new RegExp('^' + id + '_?'), '');
      if (s.length > 48) s = s.slice(0, 48).replace(/_+$/g, '');
      return s;
    }
    function addBlock(origKey, b) {
      if (!b || typeof b !== 'object') return;
      var k = ensureKey(origKey, id); if (!k) return;
      if (rename[origKey] == null) rename[origKey] = k;
      if (!rename[k]) rename[k] = k;
      if (blocks[k]) return;
      var shape = ['cube', 'cross', 'model'].indexOf(b.shape) >= 0 ? b.shape : 'cube';
      var o = { name: String(b.name || k).slice(0, 40), shape: shape, hardness: clampNum(b.hardness, 0, 100, 1.5) };
      var fb = 'minecraft:stone';
      var primary = resolveTexture(b.texture, parsed, aliases, 'block', '');
      if (!primary.modName && primary.tex !== 'minecraft:stone') primary = { tex: primary.tex || fb, modName: '' };
      if (shape === 'cross') {
        var single = primary.tex || fb;
        if (!b.texture && b.textures && b.textures.all) single = resolveTexture(b.textures.all, parsed, aliases, 'block', fb).tex;
        o.texture = single;
      } else if (shape === 'model' && b.model && Array.isArray(b.model.elements) && b.model.elements.length) {
        var texAll = b.texture || (b.textures && (b.textures.all || b.textures.side)) || '';
        var rt = resolveTexture(texAll, parsed, aliases, 'block', fb).tex;
        // 模型里的 texture 引用统一替换成可用的单一贴图名，避免引用不存在的 key
        try {
          var m = JSON.parse(JSON.stringify(b.model));
          m.elements = m.elements.slice(0, 24).map(function (el) {
            var e = { from: Array.isArray(el.from) ? el.from.slice(0, 3) : [0, 0, 0], to: Array.isArray(el.to) ? el.to.slice(0, 3) : [16, 16, 16], faces: {} };
            var fs = el.faces && typeof el.faces === 'object' ? el.faces : {};
            Object.keys(fs).forEach(function (fn) {
              var fd = fs[fn] || {};
              var fc = fd.texture ? resolveTexture(fd.texture, parsed, aliases, 'block', rt).tex : rt;
              e.faces[fn] = { texture: fc, uv: fd.uv || null, cullface: fd.cullface || null, rotation: fd.rotation || 0 };
            });
            if (el.rotation && typeof el.rotation === 'object') e.rotation = el.rotation;
            if (el.shade === false) e.shade = false;
            return e;
          });
          o.model = m;
          o.texture = rt;
        } catch (e) { o.shape = 'cube'; shape = 'cube'; }
      } else if (shape !== 'model') {
        var t = b.textures && typeof b.textures === 'object' ? b.textures : {};
        var allRef = b.texture || t.all || t.side || '';
        var allT = resolveTexture(allRef, parsed, aliases, 'block', fb);
        var topT = resolveTexture(t.top || t.up || allRef, parsed, aliases, 'block', allT.tex);
        var botT = resolveTexture(t.bottom || t.down || allRef, parsed, aliases, 'block', allT.tex);
        var sideT = resolveTexture(t.side || allRef, parsed, aliases, 'block', allT.tex);
        var faceMap = { all: allT.tex, top: topT.tex, bottom: botT.tex, side: sideT.tex };
        ['north', 'east', 'south', 'west', 'up', 'down'].forEach(function (f) {
          var rr = t[f] ? resolveTexture(t[f], parsed, aliases, 'block', sideT.tex).tex : (f === 'up' ? topT.tex : f === 'down' ? botT.tex : sideT.tex);
          faceMap[f] = rr;
        });
        o.textures = faceMap;
        o.texture = allT.tex;
      }
      if (shape === 'model' && !o.model) {
        o.shape = 'cube'; shape = 'cube';
        var fbk = resolveTexture(b.texture || (b.textures && (b.textures.all || b.textures.side)), parsed, aliases, 'block', fb).tex;
        o.texture = fbk;
        o.textures = { all: fbk, side: fbk, top: fbk, bottom: fbk, north: fbk, east: fbk, south: fbk, west: fbk, up: fbk, down: fbk };
      }
      if (shape !== 'cube' && shape !== 'cross' && shape !== 'model') o.shape = 'cube';
      if (b.tool && validTool(b.tool)) o.tool = b.tool;
      if (b.level != null) o.level = clampNum(b.level, 0, 10, 0);
      if (b.light != null) o.light = clampNum(b.light, 0, 15, 0);
      if (b.needsTool != null) o.needsTool = !!b.needsTool;
      if (b.replaceable) o.replaceable = true;
      if (b.climbable) o.climbable = true;
      if (b.gravity) o.gravity = true;
      if (b.transparent) o.transparent = true;
      if (b.slipperiness != null) o.slipperiness = clampNum(b.slipperiness, 0, 1, 0.6);
      if (b.xp != null) o.xp = Array.isArray(b.xp) ? b.xp.slice(0, 2) : clampNum(b.xp, 0, 100, 0);
      if (b.stack != null) o.stack = clampNum(b.stack, 1, 64, 64);
      if (b.noItem) o.noItem = true;
      if (b.drops === null || b.drops === 'none') o.drops = 'none';
      else if (typeof b.drops === 'string') o.drops = b.drops;
      else if (b.drops && typeof b.drops === 'object' && b.drops.item) o.drops = { item: String(b.drops.item), min: clampNum(b.drops.min, 0, 64, 1), max: clampNum(b.drops.max != null ? b.drops.max : b.drops.min, 0, 64, clampNum(b.drops.min, 0, 64, 1)) };
      blocks[k] = o; blockNames[k] = o.name;
    }
    function addItem(origKey, it) {
      if (!it || typeof it !== 'object') return;
      var k = ensureKey(origKey, id); if (!k) return;
      if (rename[origKey] == null) rename[origKey] = k;
      if (!rename[k]) rename[k] = k;
      if (items[k] || blocks[k]) return;
      var rt = resolveTexture(it.texture || (it.textures && it.textures.layer0), parsed, aliases, 'item', 'minecraft:iron_ingot');
      var o = { name: String(it.name || k).slice(0, 40), texture: rt.tex, stack: clampNum(it.stack, 1, 64, it.durability || it.tool || it.armor ? 1 : 64) };
      if (it.durability != null && Number(it.durability) > 0) o.durability = clampNum(it.durability, 1, 1000000, 100);
      if (it.tool && typeof it.tool === 'object' && validTool(it.tool.type)) {
        if (!o.durability) o.durability = 100;
        o.tool = { type: it.tool.type, level: clampNum(it.tool.level, 0, 10, 2), speed: clampNum(it.tool.speed, 1, 30, 6) };
      } else if (it.tool && typeof it.tool === 'string' && validTool(it.tool)) {
        o.tool = { type: it.tool, level: 2, speed: 6 };
      }
      if (it.attack != null && Number(it.attack) > 0) { o.attack = clampNum(it.attack, 0, 100, 1); if (it.attackSpeed != null) o.attackSpeed = clampNum(it.attackSpeed, 0.1, 5, 1.6); }
      if (it.food) {
        if (Array.isArray(it.food)) o.food = [clampNum(it.food[0], 0, 20, 1), clampNum(it.food[1], 0, 20, 0)];
        else if (typeof it.food === 'object') o.food = [clampNum(it.food.hunger, 0, 20, 1), clampNum(it.food.saturation, 0, 20, 0)];
      }
      if (it.armor && typeof it.armor === 'object' && ['head', 'chest', 'legs', 'feet'].indexOf(it.armor.slot) >= 0) {
        o.armor = { slot: it.armor.slot, points: clampNum(it.armor.points, 0, 20, 1), toughness: clampNum(it.armor.toughness, 0, 20, 0), mat: it.armor.mat || 'iron' };
        if (!o.durability) o.durability = 100;
      }
      if (it.places) o.places = String(it.places);
      if (it.glint) o.glint = true;
      if (it.fuel != null) o.fuel = clampNum(it.fuel, 0, 200000, 0);
      if (it.alwaysEdible) o.alwaysEdible = true;
      items[k] = o; itemNames[k] = o.name;
    }
    var rawBlocks = d.blocks && typeof d.blocks === 'object' ? d.blocks : {};
    var rawItems = d.items && typeof d.items === 'object' ? d.items : {};
    var bk = Object.keys(rawBlocks), ik = Object.keys(rawItems), total = 0;
    for (var i = 0; i < bk.length && total < 12; i++, total++) addBlock(bk[i], rawBlocks[bk[i]]);
    for (var j = 0; j < ik.length && total < 12; j++, total++) addItem(ik[j], rawItems[ik[j]]);
    if (bk.length + ik.length > 12) warnings.push('AI 生成的方块/物品超过 12 个，已保留前 12 个');

    function fixRef(ref) {
      if (Array.isArray(ref)) return ref.map(fixRef).filter(Boolean);
      if (ref && typeof ref === 'object') {
        if (ref.item) return Object.assign({}, ref, { item: fixRef(ref.item) });
        return ref;
      }
      if (typeof ref !== 'string') return '';
      var s = ref.trim(); if (!s) return '';
      var tag = s[0] === '#' ? '#' : '';
      var core = tag ? s.slice(1) : s;
      if (rename[core]) return tag + rename[core];
      if (rename[id + '_' + core]) return tag + rename[id + '_' + core];
      if (blocks[core] || items[core]) return tag + core;
      if (core.indexOf(id + '_') !== 0 && (rawBlocks[core] || rawItems[core])) return tag + (rename[core] || (id + '_' + core));
      return s;
    }
    // 修正 drops / places
    Object.keys(blocks).forEach(function (k) {
      var b = blocks[k];
      if (typeof b.drops === 'string' && b.drops !== 'none') b.drops = fixRef(b.drops);
      if (b.drops && typeof b.drops === 'object' && b.drops.item) b.drops.item = fixRef(b.drops.item);
    });
    Object.keys(items).forEach(function (k) { if (items[k].places) items[k].places = fixRef(items[k].places); });

    // 配方
    var recipes = [];
    var rawRecipes = Array.isArray(d.recipes) ? d.recipes : [];
    for (i = 0; i < rawRecipes.length && recipes.length < 12; i++) {
      var r = rawRecipes[i]; if (!r || typeof r !== 'object') continue;
      var type = String(r.type || '');
      if (type === 'shaped') {
        if (!Array.isArray(r.pattern) || !r.pattern.length || r.pattern.length > 3) continue;
        var pat = r.pattern.map(function (row) { return String(row); });
        if (pat.some(function (row) { return !row.length || row.length > 3 || row.length !== pat[0].length; })) continue;
        var key = {}, ok = true;
        Object.keys(r.key || {}).forEach(function (ch) { var v = fixRef(r.key[ch]); if (v) key[ch] = v; });
        pat.join('').split('').forEach(function (ch) { if (ch !== ' ' && !key[ch]) ok = false; });
        if (!ok) continue;
        var res = fixRef(r.result); if (!res) continue;
        recipes.push({ type: 'shaped', result: res, count: clampNum(r.count, 1, 64, 1), pattern: pat, key: key });
      } else if (type === 'shapeless') {
        if (!Array.isArray(r.ingredients)) continue;
        var ing = r.ingredients.map(function (x) { if (x && typeof x === 'object' && x.item) x = x.item; return fixRef(x); }).filter(Boolean);
        if (!ing.length || ing.length > 9) continue;
        var res2 = fixRef(r.result); if (!res2) continue;
        recipes.push({ type: 'shapeless', result: res2, count: clampNum(r.count, 1, 64, 1), ingredients: ing });
      } else if (['smelting', 'blasting', 'smoking', 'campfire_cooking', 'stonecutting'].indexOf(type) >= 0) {
        var input = fixRef(r.input), res3 = fixRef(r.result); if (!input || !res3) continue;
        var rr = { type: type, input: input, result: res3, count: clampNum(r.count, 1, 64, 1) };
        if (type !== 'stonecutting') { rr.xp = clampNum(r.xp, 0, 100, 0.1); rr.time = clampNum(r.time, 20, 12000, type === 'smelting' ? 200 : type === 'campfire_cooking' ? 600 : 100); }
        recipes.push(rr);
      }
    }
    // 矿石
    var ores = [];
    var rawOres = Array.isArray(d.ores) ? d.ores : [];
    for (i = 0; i < rawOres.length && ores.length < 8; i++) {
      var o = rawOres[i]; if (!o || typeof o !== 'object') continue;
      var ob = fixRef(o.block);
      if (!blocks[ob]) continue;
      var oo = { block: ob, dimension: ['overworld', 'nether', 'end'].indexOf(o.dimension) >= 0 ? o.dimension : 'overworld', minY: clampNum(o.minY, -64, 320, -64), maxY: clampNum(o.maxY, -64, 320, 64), size: clampNum(o.size, 1, 32, 6), perChunk: clampNum(o.perChunk, 1, 32, 4) };
      if (o.deepslateBlock && blocks[fixRef(o.deepslateBlock)]) oo.deepslateBlock = fixRef(o.deepslateBlock);
      if (Array.isArray(o.biomes)) oo.biomes = o.biomes.slice(0, 20).map(String);
      ores.push(oo);
    }
    // 标签
    var tags = {};
    if (d.tags && typeof d.tags === 'object') {
      Object.keys(d.tags).forEach(function (t) {
        if (!Array.isArray(d.tags[t])) return;
        var list = d.tags[t].map(fixRef).filter(Boolean);
        if (list.length) tags[t.replace(/^minecraft:/, '')] = list.slice(0, 40);
      });
    }
    // 汇总实际用到的模组贴图
    var used = {};
    function markTex(t) {
      if (typeof t === 'string' && t.indexOf('minecraft:') !== 0 && parsed.textureMap[t]) used[t] = true;
    }
    Object.keys(blocks).forEach(function (k) {
      var b = blocks[k]; if (b.texture) markTex(b.texture);
      if (b.textures) Object.keys(b.textures).forEach(function (f) { markTex(b.textures[f]); });
      if (b.model) (b.model.elements || []).forEach(function (el) { Object.keys(el.faces || {}).forEach(function (f) { markTex(el.faces[f] && el.faces[f].texture); }); });
    });
    Object.keys(items).forEach(function (k) { markTex(items[k].texture); });
    var texList = Object.keys(used);
    var def = {
      name: String((d.name || parsed.name || id)).slice(0, 60),
      tab: d.tab && typeof d.tab === 'object' ? { name: String(d.tab.name || d.name || parsed.name || id).slice(0, 40) } : { name: String(d.name || parsed.name || id).slice(0, 40) },
      textures: texList
    };
    if (Object.keys(blocks).length) def.blocks = blocks;
    if (Object.keys(items).length) def.items = items;
    if (recipes.length) def.recipes = recipes;
    if (ores.length) def.ores = ores;
    if (Object.keys(tags).length) def.tags = tags;
    return {
      def: def, blocks: Object.keys(blocks), items: Object.keys(items), recipes: recipes,
      texturesUsed: texList, textureMap: used
    };
  }

  function normalizeCode(id, code, warnings) {
    if (!code || typeof code !== 'string') return '';
    var src = code.trim();
    if (!src) return '';
    if (!/TinyMC\.code\s*\(/.test(src)) src = 'TinyMC.code(' + JSON.stringify(id) + ', function(api) {\n' + src + '\n});';
    src = src.replace(/TinyMC\.code\s*\(\s*(['"])[^'"]*\1/, 'TinyMC.code(' + JSON.stringify(id));
    if (src.length > 20000) { warnings.push('AI 生成的玩法代码过长，已丢弃代码部分'); return ''; }
    var banned = /(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|eval|Function|document|window|localStorage|sessionStorage|indexedDB|navigator|location|opener|postMessage|Worker|ServiceWorker|WebAssembly|setTimeout|setInterval|setImmediate|require|process|globalThis|api\.raw)\b/;
    if (banned.test(src)) { warnings.push('AI 生成的玩法代码包含受限调用，已丢弃代码部分（数据模组仍可用）'); return ''; }
    try { new Function(src); } catch (e) { warnings.push('AI 生成的玩法代码有语法错误，已丢弃代码部分（数据模组仍可用）'); return ''; }
    return src + '\n';
  }

  function buildConverted(parsed, ai, instruction) {
    var warnings = [];
    var dataNorm = normalizeModData(parsed, ai, warnings);
    var def = dataNorm.def;
    var codeJs = normalizeCode(parsed.id, ai && ai.code, warnings);
    var dataJs = 'TinyMC.data(' + JSON.stringify(parsed.id) + ', ' + JSON.stringify(def) + ');\n';
    var usedTextures = {};
    dataNorm.texturesUsed.forEach(function (n) { if (parsed.textureMap[n]) usedTextures[n] = parsed.textureMap[n]; });
    var name = String((ai && ai.name) || def.name || parsed.name || parsed.id).slice(0, 60);
    var desc = String((ai && ai.desc) || parsed.desc || (ai && ai.summary) || 'AI 从原版模组转换的 TinyMC 模组').slice(0, 200);
    var level = ['full', 'partial', 'data_only', 'incompatible'].indexOf(ai && ai.level) >= 0 ? ai.level : (dataNorm.blocks.length || dataNorm.items.length ? 'partial' : 'data_only');
    if (!dataNorm.blocks.length && !dataNorm.items.length && !dataNorm.recipes.length && !codeJs) level = 'incompatible';
    var unsupported = Array.isArray(ai && ai.unsupported) ? ai.unsupported.slice(0, 12).map(function (x) { return String(x).slice(0, 80); }) : [];
    var aiWarn = Array.isArray(ai && ai.warnings) ? ai.warnings.slice(0, 10).map(function (x) { return String(x).slice(0, 120); }) : [];
    warnings = warnings.concat(aiWarn);
    var compat = {
      level: level,
      compatible: level !== 'incompatible' && (dataNorm.blocks.length + dataNorm.items.length + dataNorm.recipes.length + (codeJs ? 1 : 0) > 0),
      confidence: clampNum(ai && ai.confidence, 0, 1, compatConfidence(level, dataNorm, codeJs)),
      summary: String((ai && ai.summary) || '').slice(0, 160),
      unsupported: unsupported,
      warnings: warnings
    };
    var mod = {
      id: parsed.id, name: name, desc: desc, version: parsed.version || '1.0.0', author: parsed.author || 'AI 转换',
      dataJs: dataJs, codeJs: codeJs, textures: usedTextures,
      ai: {
        source: parsed.loader + (parsed.mcVersion ? ' ' + parsed.mcVersion : ''),
        sourceFile: parsed.fileName, sourceId: parsed.id,
        level: compat.level, confidence: compat.confidence,
        unsupported: compat.unsupported, warnings: compat.warnings,
        convertedAt: Date.now(), instruction: String(instruction || '').slice(0, 200)
      }
    };
    var meta = {
      id: mod.id, name: mod.name, desc: mod.desc, version: mod.version, author: mod.author,
      format: 'tinymc', generator: 'TinyMC AI Mod Converter',
      source: { file: parsed.fileName, loader: parsed.loader, mcVersion: parsed.mcVersion || '', version: parsed.version || '' },
      ai: { level: compat.level, compatible: compat.compatible, confidence: compat.confidence, summary: compat.summary, unsupported: compat.unsupported, warnings: compat.warnings },
      counts: { blocks: dataNorm.blocks.length, items: dataNorm.items.length, recipes: dataNorm.recipes.length, textures: dataNorm.texturesUsed.length, codeLines: codeJs ? codeJs.split(/\n/).length : 0 }
    };
    return { mod: mod, meta: meta, dataJs: dataJs, codeJs: codeJs, def: def, compat: compat, dataNorm: dataNorm, usedTextures: usedTextures };
  }
  function compatConfidence(level, dataNorm, codeJs) {
    if (level === 'full') return 0.85; if (level === 'partial') return 0.55; if (level === 'data_only') return 0.6;
    if (dataNorm.blocks.length || dataNorm.items.length || codeJs) return 0.4; return 0.1;
  }
  function makeTinymcZip(converted, parsed) {
    if (typeof fflate === 'undefined' || !fflate.zipSync) throw new Error('浏览器缺少 ZIP 打包组件');
    var files = {};
    files['mod.json'] = fflate.strToU8(JSON.stringify(converted.meta, null, 2));
    files['data.js'] = fflate.strToU8(converted.dataJs);
    if (converted.codeJs) files['code.js'] = fflate.strToU8(converted.codeJs);
    files['README.txt'] = fflate.strToU8('TinyMC 模组（AI 转换）\n\n名称：' + converted.mod.name + '\nID：' + converted.mod.id + '\n来源：' + parsed.loader + ' 模组 ' + parsed.fileName + '\n适配级别：' + converted.compat.level + '\n\n简介：' + converted.mod.desc + '\n\n未转换内容：\n' + (converted.compat.unsupported.length ? converted.compat.unsupported.map(function (x) { return '- ' + x; }).join('\n') : '- 无') + '\n\n提示：\n' + (converted.compat.warnings.length ? converted.compat.warnings.map(function (x) { return '- ' + x; }).join('\n') : '- 无') + '\n');
    Object.keys(converted.usedTextures).forEach(function (n) {
      var u8 = dataUrlToU8(converted.usedTextures[n]);
      if (u8.length) files['textures/' + n + '.png'] = u8;
    });
    var bytes = fflate.zipSync(files, { level: 6 });
    return { bytes: bytes, size: bytes.length };
  }
  function saveLocal(mod) {
    var list = [];
    try { list = JSON.parse(localStorage.getItem(MOD_KEY) || '[]') || []; } catch (e) {}
    list = list.filter(function (m) { return m && m.id !== mod.id; });
    list.push(mod);
    try { localStorage.setItem(MOD_KEY, JSON.stringify(list)); } catch (e) { return false; }
    try {
      var off = JSON.parse(localStorage.getItem(OFF_KEY) || '[]') || [];
      if (off.indexOf(mod.id) >= 0) localStorage.setItem(OFF_KEY, JSON.stringify(off.filter(function (id) { return id !== mod.id; })));
    } catch (e2) {}
    return true;
  }
  function downloadBytes(bytes, name) {
    var blob = new Blob([bytes], { type: 'application/zip' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

// ---- 游戏内原生界面（TinyMC 像素风格 MenuScreen，不用网页弹窗）----
  var fileInputEl = null;
  function clipText(s, w) {
    s = String(s == null ? '' : s);
    if (Font.width(s) <= w) return s;
    while (s.length && Font.width(s + '…') > w) s = s.slice(0, -1);
    return s + '…';
  }
  function wrapCanvasText(text, maxW, maxLines) {
    var s = String(text == null ? '' : text), lines = [], line = '', i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s[i];
      if (ch === '\n') { lines.push(line); line = ''; if (lines.length >= maxLines) break; continue; }
      if (line && Font.width(line + ch) > maxW) {
        lines.push(line); line = ch;
        if (lines.length >= maxLines) { line = ''; break; }
      } else line += ch;
    }
    if (line && lines.length < maxLines) lines.push(line);
    if (lines.length === maxLines && s.length > lines.join('').length) {
      var last = lines[maxLines - 1];
      while (last && Font.width(last + '…') > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }
  function pickJarViaInput(screen) {
    if (fileInputEl && fileInputEl.parentNode) { try { fileInputEl.parentNode.removeChild(fileInputEl); } catch (e) {} }
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.jar,application/java-archive';
    inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (fileInputEl === inp) fileInputEl = null;
      if (f && screen && !screen.closed) screen.pickFile(f);
    };
    document.documentElement.appendChild(inp);
    fileInputEl = inp;
    inp.click();
  }

  class ModConvertScreen extends MenuScreen {
    constructor(game, parent, presetFile) {
      super(game, 'AI 转换原版模组');
      this.parent = parent || null;
      this.titleY = 8;
      this.pauses = false;
      this.credits = null;
      this.creditErr = '';
      this.loadingCredits = false;
      this.file = null; this.fileName = ''; this.jar = null;
      this.loadingJar = false;
      this.busy = false; this.progress = 0; this.busyStage = ''; this.stageTimer = null; this.startedAt = 0;
      this.aiResult = null; this.converted = null; this.zipBytes = null; this.zipSize = 0; this.zipName = '';
      this.saved = false; this.refunded = false;
      this.msg = ''; this.msgColor = '#A0A0A0';
      this.prompt = ''; this.editing = false; this.promptRect = null;
      this.closed = false;
      this.W = 460; this.left = 90;
      this.widgets = [];
      activeScreen = this;
      this.refreshCredits();
      if (presetFile) {
        var self = this;
        setTimeout(function () { if (!self.closed) self.pickFile(presetFile); }, 80);
      }
    }
    close() {
      this.closed = true;
      this.stopStages();
      this.editing = false;
      try { this.game.ui.hideInput(); } catch (e) {}
      if (fileInputEl && fileInputEl.parentNode) { try { fileInputEl.parentNode.removeChild(fileInputEl); } catch (e) {} fileInputEl = null; }
      if (activeScreen === this) activeScreen = null;
    }
    stopStages() {
      if (this.stageTimer) { clearInterval(this.stageTimer); this.stageTimer = null; }
    }
    refreshCredits() {
      if (this.closed) return;
      this.loadingCredits = true;
      var self = this;
      getCredits().then(function (c) {
        if (self.closed) return;
        self.loadingCredits = false; self.creditErr = '';
        self.applyCredits(c);
      }).catch(function (e) {
        if (self.closed) return;
        self.loadingCredits = false;
        self.creditErr = (e && e.message) || '读取积分失败';
        self.layout();
      });
    }
    applyCredits(c) {
      if (!c || this.closed) return;
      this.credits = c;
      this.creditErr = '';
      this.layout();
    }
    doSign() {
      if (this.busy || this.loadingCredits || !this.credits || this.credits.signedToday) return;
      var self = this;
      this.loadingCredits = true; this.layout();
      signIn().then(function (res) {
        if (self.closed) return;
        self.loadingCredits = false;
        self.applyCredits(res);
        self.msg = res.message || '签到成功'; self.msgColor = '#7FE08E';
        self.layout();
      }).catch(function (e) {
        if (self.closed) return;
        self.loadingCredits = false;
        self.msg = (e && e.message) || '签到失败'; self.msgColor = '#FF7D7D';
        self.refreshCredits(); self.layout();
      });
    }
    resetResult() {
      this.aiResult = null; this.converted = null; this.zipBytes = null; this.zipSize = 0; this.zipName = '';
      this.saved = false; this.refunded = false;
    }
    pickFile(file) {
      if (this.busy || this.loadingJar) return;
      this.resetResult(); this.msg = ''; this.msgColor = '#A0A0A0';
      if (!file) { this.jar = null; this.fileName = ''; this.layout(); return; }
      if (!/\.jar$/i.test(file.name)) { this.msg = '请选择原版模组 .jar 文件（不是 .tinymc）'; this.msgColor = '#FF7D7D'; this.layout(); return; }
      if (file.size > 30 * 1048576) { this.msg = 'JAR 超过 30MB，暂时只支持中小型模组'; this.msgColor = '#FF7D7D'; this.layout(); return; }
      this.file = file; this.fileName = file.name; this.jar = null; this.loadingJar = true;
      this.msg = '正在解包 JAR…'; this.msgColor = '#A0A0A0'; this.layout();
      var self = this;
      readArrayBuffer(file).then(function (buf) {
        if (self.closed) return;
        setTimeout(function () {
          if (self.closed) return;
          try {
            self.jar = parseJarFile(buf, file.name);
            self.loadingJar = false;
            self.msg = '解析完成：' + self.jar.name + '（' + self.jar.loader + '），可以开始 AI 转换。';
            self.msgColor = '#7FE08E';
          } catch (e) {
            self.jar = null; self.loadingJar = false;
            self.msg = '解析失败：' + ((e && e.message) || e); self.msgColor = '#FF7D7D';
          }
          self.layout();
        }, 20);
      }).catch(function (e) {
        if (self.closed) return;
        self.loadingJar = false; self.msg = '读取文件失败：' + ((e && e.message) || e); self.msgColor = '#FF7D7D';
        self.layout();
      });
    }
    focusPrompt() {
      if (this.busy || this.editing || !this.promptRect) return;
      var r = this.promptRect, self = this, ui = this.game.ui;
      this.editing = true;
      ui.showInput(r.x + 2, r.y + 1, r.w - 4, r.h - 2, this.prompt, function (v) {
        self.prompt = String(v || ''); self.editing = false; ui.hideInput(); self.layout();
      }, {
        onInput: function (v) { self.prompt = String(v || ''); },
        onEsc: function () { self.editing = false; ui.hideInput(); self.layout(); },
        max: 200
      });
    }
    startConvert() {
      if (this.busy || this.loadingJar || !this.jar) { this.msg = '请先选择一个原版模组 .jar'; this.msgColor = '#FFD24A'; this.layout(); return; }
      var cost = (this.credits && this.credits.costMod) || COST_MOD;
      if (this.credits && this.credits.points != null && this.credits.points < cost) {
        this.msg = '积分不够啦（需要 ' + cost + ' 积分，当前 ' + this.credits.points + ' 积分），点右上角「签到」领积分';
        this.msgColor = '#FFD24A'; this.layout(); return;
      }
      if (this.editing) { this.editing = false; try { this.game.ui.hideInput(); } catch (e) {} }
      this.resetResult(); this.msg = ''; this.msgColor = '#A0A0A0';
      this.busy = true; this.progress = 42; this.startedAt = performance.now();
      this.busyStage = 'AI 正在分析模组资料并转换…';
      var self = this, j = this.jar;
      var tips = ['AI 正在识别物品 / 方块 / 工具 / 盔甲 / 食物…', 'AI 正在转换配方与矿石生成…', 'AI 正在生成 data.js 和简单玩法代码…'];
      this.stopStages();
      this.stageTimer = setInterval(function () {
        if (self.closed || !self.busy) return;
        self.progress = Math.min(88, self.progress + 3);
        self.busyStage = tips[Math.floor((self.progress - 42) / 16) % tips.length];
      }, 900);
      this.layout();
      var payload = {
        id: j.id, jarName: j.fileName, loader: j.loader,
        mod: { id: j.id, name: j.name, version: j.version, author: j.author, description: j.desc },
        summary: j.summary, textures: j.textures, texturePaths: j.texturePaths, modelTextures: j.modelTextures,
        lang: j.lang, recipes: j.recipes, classStrings: j.classStrings, classFiles: j.classFiles,
        instruction: this.prompt.trim()
      };
      convertRequest(payload).then(function (res) {
        if (self.closed) return;
        self.stopStages();
        if (res.credits) self.applyCredits(res.credits);
        self.aiResult = res.result || {};
        self.refunded = !!res.refunded;
        self.progress = 92; self.busyStage = '正在校验数据并打包 .tinymc…';
        self.layout();
        return new Promise(function (resolve) { setTimeout(function () { resolve(true); }, 60); });
      }).then(function (v) {
        if (self.closed || v === undefined) return;
        try {
          var conv = buildConverted(j, self.aiResult, self.prompt);
          var zip = makeTinymcZip(conv, j);
          self.converted = conv; self.zipBytes = zip.bytes; self.zipSize = zip.size; self.zipName = conv.mod.id + '-ai.tinymc';
          self.saved = saveLocal(conv.mod);
          self.busy = false; self.progress = 100; self.busyStage = '';
          self.msg = self.saved ? '已自动加入「我的模组」——点「重新加载生效」后启用' : '本地存储空间不足，未自动安装；请先下载 .tinymc';
          self.msgColor = self.saved ? '#7FE08E' : '#FFD24A';
          if (!conv.compat.compatible) { self.msg = '没有可自动转换的数据或代码，未扣积分'; self.msgColor = '#FFD24A'; }
        } catch (e) {
          self.busy = false; self.stopStages();
          self.msg = '生成 .tinymc 失败：' + ((e && e.message) || e); self.msgColor = '#FF7D7D';
        }
        self.layout();
      }).catch(function (e) {
        if (self.closed) return;
        self.stopStages(); self.busy = false;
        if (e && e.data && e.data.credits) self.applyCredits(e.data.credits);
        self.msg = (e && e.message) || 'AI 转换失败'; self.msgColor = '#FF7D7D';
        self.layout();
      });
    }
    back() {
      if (this.busy) { this.msg = 'AI 正在转换中，请稍等…'; this.msgColor = '#FFD24A'; this.layout(); return; }
      this.editing = false;
      try { this.game.ui.hideInput(); } catch (e) {}
      var parent = this.parent || new ModsScreen(this.game, new TitleScreen(this.game));
      this.game.ui.open(parent);
    }
    onEsc() { if (this.busy) return; this.back(); }
    mouseDown(ui, mx, my, b) {
      if (this.editing) { this.editing = false; try { ui.hideInput(); } catch (e) {} this.layout(); }
      if (b === 0 && !this.busy && this.promptRect && ui.hit(this.promptRect, mx, my)) {
        try { Sound.click(); } catch (e) {}
        this.focusPrompt();
        return;
      }
      super.mouseDown(ui, mx, my, b);
    }
    layout() {
      if (this.closed) return;
      var u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 460), left = Math.floor(cx - W / 2);
      this.W = W; this.left = left;
      this.promptRect = { x: left, y: 86, w: W, h: 20 };
      var ws = [];
      this.widgets = ws;
      if (this.credits && !this.credits.signedToday && !this.busy) {
        ws.push({
          x: left + W - 58, y: 15, w: 58, h: 16,
          label: '签到 +' + (this.credits.signReward || 20), gold: true,
          tip: ['每日签到领积分'],
          onClick: () => this.doSign()
        });
      }
      var by = u.h - 26;
      if (this.converted) {
        var bw = [104, 118, 76, 58], tot = bw[0] + bw[1] + bw[2] + bw[3] + 12, x = Math.floor(cx - tot / 2);
        ws.push({
          x: x, y: by, w: bw[0], h: 20, label: '下载 .tinymc', glowBlue: true,
          tip: ['下载 AI 转换好的 .tinymc 模组包'],
          onClick: () => {
            if (this.zipBytes && this.zipName) {
              downloadBytes(this.zipBytes, this.zipName);
              this.msg = '已开始下载 ' + this.zipName; this.msgColor = '#7FE08E'; this.layout();
            }
          }
        });
        x += bw[0] + 4;
        ws.push({
          x: x, y: by, w: bw[1], h: 20, label: '重新加载生效', gold: true,
          tip: ['重新加载页面并在世界里启用这个模组'],
          onClick: () => {
            try { sessionStorage.setItem('tmc-resume-mod', 'mine'); } catch (e) {}
            try { localStorage.setItem('tmc-resume-mod-ls', JSON.stringify({ v: 'mine', t: Date.now() })); } catch (e) {}
            try { this.game.ui.hideInput(); } catch (e) {}
            if (typeof tmcReloadPage === 'function') tmcReloadPage(); else location.reload();
          }
        });
        x += bw[1] + 4;
        ws.push({
          x: x, y: by, w: bw[2], h: 20, label: '再转一个',
          onClick: () => {
            this.resetResult(); this.jar = null; this.file = null; this.fileName = ''; this.msg = ''; this.msgColor = '#A0A0A0'; this.layout();
          }
        });
        x += bw[2] + 4;
        ws.push({ x: x, y: by, w: bw[3], h: 20, label: '返回', onClick: () => this.back() });
      } else {
        var bw2 = [124, 140, 70], tot2 = bw2[0] + bw2[1] + bw2[2] + 8, x2 = Math.floor(cx - tot2 / 2);
        ws.push({
          x: x2, y: by, w: bw2[0], h: 20, label: this.loadingJar ? '正在解包…' : '选择 .jar 文件',
          enabled: !this.busy && !this.loadingJar,
          tip: ['选择 Fabric / Forge / NeoForge 模组 jar'],
          onClick: () => pickJarViaInput(this)
        });
        x2 += bw2[0] + 4;
        ws.push({
          x: x2, y: by, w: bw2[1], h: 20, label: this.busy ? 'AI 转换中…' : '开始 AI 转换', gold: true,
          enabled: !this.busy && !this.loadingJar && !!this.jar,
          tip: ['消耗 10 积分，AI 自动转换成 .tinymc 模组'],
          onClick: () => this.startConvert()
        });
        x2 += bw2[1] + 4;
        ws.push({ x: x2, y: by, w: bw2[2], h: 20, label: '返回', enabled: !this.busy, onClick: () => this.back() });
      }
    }
    drawPanel(c, x, y, w, h) {
      c.fillStyle = 'rgba(0,0,0,0.62)';
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.22)';
      modFrame(c, x, y, w, h);
    }
    draw(ui) {
      var c = ui.ctx, cx = ui.w / 2, W = Math.min(ui.w - 28, 460), left = Math.floor(cx - W / 2);
      this.W = W; this.left = left;
      if (ui.menuBackground) ui.menuBackground(); else ui.dim(0.5);
      ui.dim(0.28);
      Font.center(c, 'AI 转换原版模组', cx, 8, '#FFFFFF');
      // 积分行
      var creditTxt;
      if (this.loadingCredits) creditTxt = '正在读取积分…';
      else if (this.credits) creditTxt = '积分：' + this.credits.points + '  ·  每日签到 +' + (this.credits.signReward || 20) + '  ·  每次转换 ' + (this.credits.costMod || COST_MOD) + ' 积分' + (this.credits.signedToday ? '（今日已签到）' : '');
      else creditTxt = this.creditErr || '还没有读取到积分';
      Font.draw(c, clipText(creditTxt, W - (this.credits && !this.credits.signedToday ? 66 : 0)), left + 2, 20, '#C8D8E4');

      // JAR 文件卡片
      var fy = 36, fh = 46;
      this.drawPanel(c, left, fy, W, fh);
      if (this.loadingJar) {
        Font.draw(c, '正在解包 JAR…', left + 6, fy + 7, '#E0E0E0');
        Font.draw(c, clipText(this.fileName, W - 14), left + 6, fy + 20, '#8FA6B8');
      } else if (!this.jar) {
        Font.draw(c, '还没有选择原版模组 JAR', left + 6, fy + 6, '#E0E0E0');
        Font.draw(c, clipText('支持 Fabric / Quilt / Forge / NeoForge；只读取数据与 class 特征，不执行 Java 字节码', W - 14), left + 6, fy + 19, '#B8D4E4');
        Font.draw(c, clipText('转换结果会打包成 .tinymc，可与朋友分享或重新导入', W - 14), left + 6, fy + 31, '#9AB4C6');
      } else {
        var j = this.jar, s = j.summary || {};
        Font.draw(c, clipText((j.name || j.id) + (j.version ? ' v' + j.version : '') + '  ·  ' + j.loader + (j.mcVersion ? ' ' + j.mcVersion : '') + '  ·  ' + fmtSize(j.fileSize), W - 14), left + 6, fy + 5, '#FFFFFF');
        Font.draw(c, clipText('ID ' + j.id + '  ·  类 ' + (s.classes || 0) + '  ·  贴图 ' + (j.textures ? j.textures.length : 0) + '  ·  配方 ' + (s.recipes || 0) + '  ·  模型 ' + (s.models || 0) + '  ·  语言 ' + (s.langKeys || 0), W - 14), left + 6, fy + 16, '#B8D4E4');
        Font.draw(c, clipText(j.author ? '作者：' + j.author + (j.warnings && j.warnings.length ? '  ·  ' + j.warnings.join('；') : '') : (j.warnings && j.warnings.length ? j.warnings.join('；') : '解析完成，可以开始 AI 转换'), W - 14), left + 6, fy + 28, j.warnings && j.warnings.length ? '#FFD35C' : '#9AB4C6');
      }

      // 额外要求输入框
      var pr = this.promptRect;
      this.drawPanel(c, pr.x, pr.y, pr.w, pr.h);
      if (!this.editing) {
        var pTxt = this.prompt ? this.prompt : '额外要求（可选）：点这里输入，例如重点保留工具 / 矿石…';
        Font.draw(c, clipText(pTxt, pr.w - 10), pr.x + 5, pr.y + 6, this.prompt ? '#E8F4FA' : '#A8BCCB');
      }

      // 状态 / 进度 / 结果
      var py = 112, ph = Math.max(48, ui.h - 34 - py);
      if (this.busy) {
        this.drawPanel(c, left, py, W, 48);
        var bx = left + 16, by2 = py + 14, bw = W - 62, bh = 8;
        c.fillStyle = '#091422'; c.fillRect(bx, by2, bw, bh);
        c.fillStyle = '#4dd0e1'; c.fillRect(bx, by2, Math.max(1, Math.round(bw * Math.max(0, Math.min(100, this.progress)) / 100)), bh);
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(bx, by2, bw, 1); c.fillRect(bx, by2 + bh - 1, bw, 1); c.fillRect(bx, by2, 1, bh); c.fillRect(bx + bw - 1, by2, 1, bh);
        Font.center(c, Math.floor(this.progress) + '%', left + W - 18, by2 + 1, '#A8F0F8');
        Font.center(c, clipText(this.busyStage, W - 20), cx, py + 28, '#D7F1F8');
        if (this.msg) Font.center(c, clipText(this.msg, W - 16), cx, py + 54, this.msgColor);
      } else if (this.converted) {
        var c0 = this.converted, comp = c0.compat, dn = c0.dataNorm, panelH = ph;
        this.drawPanel(c, left, py, W, panelH);
        var lv = comp.level, lvTxt = { full: '完整适配', partial: '部分适配', data_only: '数据模组', incompatible: '无法直接转换' }[lv] || '部分适配';
        var lvCol = { full: '#87EF9B', partial: '#FFE072', data_only: '#9BD1FF', incompatible: '#FF9B9B' }[lv] || '#FFE072';
        var ly = py + 6, lh = 10;
        Font.draw(c, clipText('【' + lvTxt + '】' + c0.mod.name + '  ID: ' + c0.mod.id + '  置信度 ' + Math.round((comp.confidence || 0) * 100) + '%', W - 12), left + 6, ly, lvCol); ly += lh;
        var sumLines = wrapCanvasText(comp.summary || c0.mod.desc || '', W - 12, 2);
        for (var i = 0; i < sumLines.length && ly < py + panelH - 12; i++) { Font.draw(c, sumLines[i], left + 6, ly, '#D0E4F0'); ly += lh; }
        if (ly < py + panelH - 12) {
          Font.draw(c, clipText('方块 ' + dn.blocks.length + ' · 物品 ' + dn.items.length + ' · 配方 ' + dn.recipes.length + ' · 贴图 ' + dn.texturesUsed.length + ' · 玩法代码 ' + (c0.codeJs ? c0.codeJs.split(/\n/).length + ' 行' : '无') + ' · .tinymc ' + fmtSize(this.zipSize), W - 12), left + 6, ly, '#8FD3E6');
          ly += lh;
        }
        if (comp.unsupported && comp.unsupported.length && ly < py + panelH - 12) {
          var ul = wrapCanvasText('未转换：' + comp.unsupported.join('；'), W - 12, 2);
          for (i = 0; i < ul.length && ly < py + panelH - 12; i++) { Font.draw(c, ul[i], left + 6, ly, '#FFD35C'); ly += lh; }
        }
        if (comp.warnings && comp.warnings.length && ly < py + panelH - 12) {
          var wl = wrapCanvasText('提示：' + comp.warnings.join('；'), W - 12, 2);
          for (i = 0; i < wl.length && ly < py + panelH - 12; i++) { Font.draw(c, wl[i], left + 6, ly, '#FFB3B3'); ly += lh; }
        }
        if (this.msg && ly < py + panelH - 6) Font.draw(c, clipText(this.msg, W - 12), left + 6, Math.min(ly, py + panelH - 10), this.msgColor);
      } else {
        if (this.msg) Font.center(c, clipText(this.msg, W - 12), cx, py + 4, this.msgColor);
        var hy = py + (this.msg ? 20 : 4);
        Font.center(c, '1. 选择 Fabric / Forge / NeoForge 的模组 .jar', cx, hy, '#E0ECF4'); hy += 12;
        Font.center(c, '2. AI 自动解析并转换成 TinyMC 的 .tinymc 模组', cx, hy, '#E0ECF4'); hy += 12;
        Font.center(c, '3. 自动安装到「我的模组」，也可以下载保存或分享', cx, hy, '#B8D0E0'); hy += 14;
        Font.center(c, '原版 Java 逻辑 / Mixin / 实体 AI 不会执行，会在结果里列出来', cx, hy, '#A0B8CA');
      }

      for (var wi = 0; wi < this.widgets.length; wi++) {
        var w = this.widgets[wi];
        ui.button(w);
      }
      for (wi = 0; wi < this.widgets.length; wi++) {
        var ww = this.widgets[wi];
        if (ww.tip && ui.hit(ww)) ui.tooltip(ww.tip.map(function (t) { return { text: t }; }), ui.mouse.x, ui.mouse.y);
      }
    }
  }

  function openModConvert(game, presetFile) {
    var g = game || window.game || (typeof game !== 'undefined' ? game : null);
    if (!g || !g.ui) { alert('游戏还在加载中，请稍后再试'); return null; }
    var parent = g.ui.screen instanceof ModsScreen ? g.ui.screen : null;
    var scr = new ModConvertScreen(g, parent, presetFile || null);
    g.ui.open(scr);
    return scr;
  }
  window.TinyMCModConvert = {
    open: function (game, presetFile) { return openModConvert(game, presetFile); },
    openWithFile: function (game, file) { return openModConvert(game, file); },
    close: function () { if (activeScreen) { try { activeScreen.game.ui.open(activeScreen.parent || new ModsScreen(activeScreen.game, new TitleScreen(activeScreen.game))); } catch (e) { activeScreen.close(); } } },
    parseJarFile: parseJarFile,
    buildConverted: buildConverted
  };
})();