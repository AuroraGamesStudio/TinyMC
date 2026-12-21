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
  var state = null;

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
      if (e && e.data && e.data.credits && state) applyCredits(e.data.credits);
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

  // ---- 弹窗界面 ----
  var CSS = `
.tmc-conv-root{position:fixed;inset:0;z-index:2147483600;background:rgba(3,7,16,.82);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#e8f4fa;font-size:12px;line-height:1.45;-webkit-user-select:none;user-select:none}
.tmc-conv-root *{box-sizing:border-box}
.tmc-conv-card{width:min(760px,96vw);max-height:min(94vh,560px);background:linear-gradient(160deg,#0b1a2c 0%,#081321 55%,#07101d 100%);border:1px solid rgba(77,208,225,.32);border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.06);display:flex;flex-direction:column;overflow:hidden;transform:scale(var(--tmc-conv-scale,1));transform-origin:center center}
.tmc-conv-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid rgba(77,208,225,.16);background:rgba(5,14,26,.55);flex:0 0 auto}
.tmc-conv-title{font-weight:800;font-size:15px;letter-spacing:.02em;white-space:nowrap;display:flex;align-items:center;gap:6px}
.tmc-conv-title em{font-style:normal;color:#4dd0e1;font-size:11px;font-weight:600;background:rgba(77,208,225,.12);border:1px solid rgba(77,208,225,.25);padding:1px 7px;border-radius:99px}
.tmc-conv-credits{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:11px;color:#a9c6d8;white-space:nowrap}
.tmc-conv-credits b{color:#ffe066;font-size:13px;font-variant-numeric:tabular-nums}
.tmc-conv-x{width:26px;height:26px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#d8eaf4;font-size:14px;cursor:pointer;flex:0 0 auto}
.tmc-conv-x:hover{background:rgba(255,80,90,.25)}
.tmc-conv-body{padding:12px 14px;overflow-y:auto;flex:1 1 auto;min-height:0;-webkit-overflow-scrolling:touch}
.tmc-conv-intro{color:#9cb8ca;font-size:11.5px;margin-bottom:8px}
.tmc-conv-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:7px 0}
.tmc-conv-file{color:#9fb8c8;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;flex:1 1 160px}
.tmc-conv-btn{border:1px solid rgba(120,200,225,.35);background:rgba(20,48,74,.75);color:#e4f5fc;border-radius:9px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;transition:.15s;white-space:nowrap}
.tmc-conv-btn:hover:not(:disabled){background:rgba(35,86,126,.9);border-color:rgba(120,220,245,.65)}
.tmc-conv-btn.primary{background:linear-gradient(135deg,#159bb8,#1a6fa8);border-color:rgba(120,230,250,.6);color:#fff;box-shadow:0 4px 16px rgba(20,150,190,.25)}
.tmc-conv-btn.gold{background:linear-gradient(135deg,#d69d22,#a96c12);border-color:rgba(255,220,130,.6);color:#fff}
.tmc-conv-btn:disabled{opacity:.42;cursor:not-allowed}
.tmc-conv-btn.sm{padding:4px 9px;font-size:11px;border-radius:7px}
.tmc-conv-hint{color:#7f9cb0;font-size:11px}
.tmc-conv-box{border:1px solid rgba(77,208,225,.18);background:rgba(6,18,32,.6);border-radius:10px;padding:8px 10px;margin:8px 0;font-size:11.5px}
.tmc-conv-box .kv{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px}
.tmc-conv-box .kv span{color:#9bb7c9}
.tmc-conv-box .kv b{color:#e6f6fd;font-weight:600}
.tmc-conv-label{display:block;color:#8faec2;font-size:11px;margin-top:8px}
.tmc-conv-input{width:100%;margin-top:4px;padding:7px 9px;border-radius:8px;border:1px solid rgba(120,200,225,.25);background:rgba(4,13,24,.8);color:#eaf6fc;font-size:12px;outline:none;-webkit-user-select:text;user-select:text}
.tmc-conv-input:focus{border-color:#4dd0e1}
.tmc-conv-prog{margin:9px 0 4px}
.tmc-conv-bar{height:8px;border-radius:99px;background:#0a1a2a;overflow:hidden;border:1px solid rgba(255,255,255,.08)}
.tmc-conv-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2f8fd0,#4dd0e1,#a8f0f8);border-radius:99px;transition:width .25s ease}
.tmc-conv-bar i.indet{width:38%!important;animation:tmcConvIndet 1.2s ease-in-out infinite}
@keyframes tmcConvIndet{0%{margin-left:-38%}100%{margin-left:100%}}
.tmc-conv-step{color:#b9d7e6;font-size:11.5px;margin-top:5px}
.tmc-conv-msg{font-size:11.5px;margin-top:6px;min-height:16px;white-space:pre-wrap}
.tmc-conv-msg.err{color:#ff7d7d}.tmc-conv-msg.ok{color:#7fe08e}.tmc-conv-msg.warn{color:#ffd35c}
.tmc-conv-result{margin-top:8px;border-top:1px dashed rgba(77,208,225,.22);padding-top:8px}
.tmc-conv-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700}
.tmc-conv-badge.full{background:rgba(70,200,110,.18);color:#87ef9b;border:1px solid rgba(90,220,130,.4)}
.tmc-conv-badge.partial{background:rgba(255,205,70,.16);color:#ffe072;border:1px solid rgba(255,210,90,.4)}
.tmc-conv-badge.data_only{background:rgba(90,170,255,.16);color:#9bd1ff;border:1px solid rgba(90,170,255,.4)}
.tmc-conv-badge.incompatible{background:rgba(255,90,90,.16);color:#ff9b9b;border:1px solid rgba(255,90,90,.4)}
.tmc-conv-stats{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.tmc-conv-stats span{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.09);padding:2px 7px;border-radius:6px;color:#c9e2f0;font-size:11px}
.tmc-conv-list{margin:4px 0 0;padding-left:16px;color:#a9c1d2;font-size:11px}
.tmc-conv-list li{margin:1px 0}
.tmc-conv-pre{background:#050d17;border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:7px;margin:5px 0;max-height:120px;overflow:auto;font:10.5px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#b8dce9;white-space:pre-wrap;word-break:break-all;-webkit-user-select:text;user-select:text}
.tmc-conv-foot{display:flex;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid rgba(77,208,225,.14);background:rgba(5,14,26,.5);flex:0 0 auto}
.tmc-conv-foot>span{color:#7795aa;font-size:10.5px;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tmc-conv-foot>div{display:flex;gap:6px;flex:0 0 auto}
@media (max-height:430px){.tmc-conv-root{padding:4px}.tmc-conv-card{max-height:98vh;border-radius:11px}.tmc-conv-head{padding:7px 10px}.tmc-conv-body{padding:8px 11px}.tmc-conv-foot{padding:6px 10px}.tmc-conv-title{font-size:13.5px}.tmc-conv-intro{font-size:10.5px;margin-bottom:4px}.tmc-conv-row{margin:5px 0}.tmc-conv-box{padding:6px 8px;margin:6px 0}.tmc-conv-foot>span{display:none}}
`;
  function injectCss() {
    if (document.getElementById('tmc-conv-style')) return;
    var st = document.createElement('style'); st.id = 'tmc-conv-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function stateInit(game, presetFile) {
    return {
      game: game || null, open: true, root: null, credits: null, signedToday: false,
      file: null, fileName: '', jar: null, aiResult: null, converted: null, zipBytes: null, zipSize: 0,
      busy: false, refunded: false, stepTimer: null, presetFile: presetFile || null, keyHandler: null, keyupHandler: null
    };
  }

  function applyCredits(c) {
    if (!c || !state) return;
    state.credits = c;
    var pts = document.getElementById('tmcConvPts'), sign = document.getElementById('tmcConvSign'), cost = document.getElementById('tmcConvCost');
    if (pts) pts.textContent = String(c.points != null ? c.points : '--');
    if (sign) {
      state.signedToday = !!c.signedToday;
      sign.disabled = state.signedToday;
      sign.textContent = state.signedToday ? '已签到' : ('签到 +' + (c.signReward || 20));
    }
    if (cost) cost.textContent = '每次 ' + (c.costMod || COST_MOD) + ' 积分 · 每日签到 +' + (c.signReward || 20);
  }
  function openUI(game, presetFile) {
    if (state && state.open) { if (presetFile && state.pickFile) state.pickFile(presetFile); return; }
    injectCss();
    state = stateInit(game, presetFile);
    var root = document.createElement('div');
    root.className = 'tmc-conv-root';
    root.innerHTML = `
<div class="tmc-conv-card" id="tmcConvCard">
  <div class="tmc-conv-head">
    <div class="tmc-conv-title">🤖 AI 转换原版模组 <em>.tinymc</em></div>
    <div class="tmc-conv-credits"><span>积分：<b id="tmcConvPts">--</b></span><button class="tmc-conv-btn sm" id="tmcConvSign" disabled>签到</button></div>
    <button class="tmc-conv-x" id="tmcConvClose" aria-label="关闭">✕</button>
  </div>
  <div class="tmc-conv-body">
    <div class="tmc-conv-intro">选择 Fabric / Forge / NeoForge 的原版模组 <b>.jar</b>：自动解析元数据、贴图、语言、模型、配方和 class 特征，AI 转换成 TinyMC 的 <b>data.js + code.js</b> 并打包成 <b>.tinymc</b>；不能运行的 Java/Mixin 会在结果里列出。</div>
    <div class="tmc-conv-row">
      <button class="tmc-conv-btn primary" id="tmcConvPick">选择 .jar 文件</button>
      <span class="tmc-conv-file" id="tmcConvFile">还没有选择文件</span>
    </div>
    <div class="tmc-conv-box" id="tmcConvJarInfo" hidden></div>
    <label class="tmc-conv-label" for="tmcConvPrompt">额外要求（可选）</label>
    <input class="tmc-conv-input" id="tmcConvPrompt" maxlength="200" placeholder="例如：重点保留红石工具和矿石；不需要自定义实体">
    <div class="tmc-conv-row">
      <button class="tmc-conv-btn gold" id="tmcConvGo" disabled>开始 AI 转换</button>
      <span class="tmc-conv-hint" id="tmcConvCost">每次 10 积分 · 每日签到 +20</span>
    </div>
    <div class="tmc-conv-prog" id="tmcConvProg" hidden><div class="tmc-conv-bar"><i id="tmcConvBar"></i></div><div class="tmc-conv-step" id="tmcConvStep">准备中…</div></div>
    <div class="tmc-conv-msg" id="tmcConvMsg"></div>
    <div class="tmc-conv-result" id="tmcConvResult" hidden></div>
  </div>
  <div class="tmc-conv-foot">
    <span id="tmcConvFootHint">原版 JAR 不会执行 Java 字节码；只生成 TinyMC 能运行的数据和简单玩法代码</span>
    <div>
      <button class="tmc-conv-btn" id="tmcConvAgain" hidden>再转一个</button>
      <button class="tmc-conv-btn" id="tmcConvDownload" hidden>下载 .tinymc</button>
      <button class="tmc-conv-btn primary" id="tmcConvReload" hidden>重新加载生效</button>
    </div>
  </div>
</div>
<input type="file" id="tmcConvInput" accept=".jar,application/java-archive" style="display:none">`;
    document.documentElement.appendChild(root);
    state.root = root;

    // 小屏自适应缩放卡片，避免内容溢出
    function fitCard() {
      var card = document.getElementById('tmcConvCard');
      if (!card) return;
      var w = window.innerWidth, h = window.innerHeight;
      var targetW = Math.min(760, w * 0.96), targetH = Math.min(560, h * 0.94);
      card.style.width = targetW + 'px';
      card.style.maxHeight = targetH + 'px';
    }
    fitCard();
    window.addEventListener('resize', fitCard);

    var $ = function (id) { return document.getElementById(id); };
    var fileInput = $('tmcConvInput');
    var msg = $('tmcConvMsg');
    function say(text, cls) { msg.className = 'tmc-conv-msg' + (cls ? ' ' + cls : ''); msg.textContent = text || ''; }
    function setProgress(show, pct, step, indet) {
      var box = $('tmcConvProg'), bar = $('tmcConvBar'), st = $('tmcConvStep');
      if (box) box.hidden = !show;
      if (bar) {
        bar.className = indet ? 'indet' : '';
        if (!indet) bar.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
      }
      if (st && step) st.textContent = step;
    }
    function resetResult() {
      $('tmcConvResult').hidden = true; $('tmcConvResult').innerHTML = '';
      $('tmcConvDownload').hidden = true; $('tmcConvReload').hidden = true; $('tmcConvAgain').hidden = true;
      state.aiResult = null; state.converted = null; state.zipBytes = null; state.refunded = false;
    }
    function renderJarInfo() {
      var box = $('tmcConvJarInfo'), j = state.jar;
      if (!j) { box.hidden = true; return; }
      var s = j.summary || {};
      box.hidden = false;
      box.innerHTML = '<b>' + esc(j.name) + '</b> <span style="color:#7f9cb0">v' + esc(j.version || '?') + ' · ' + esc(j.loader) + (j.mcVersion ? ' ' + esc(j.mcVersion) : '') + '</span>' +
        '<div class="kv"><span>ID <b>' + esc(j.id) + '</b></span><span>文件 <b>' + esc(fmtSize(j.fileSize)) + '</b></span><span>类 <b>' + (s.classes || 0) + '</b></span><span>贴图 <b>' + (j.textures ? j.textures.length : 0) + '</b></span><span>配方 <b>' + (s.recipes || 0) + '</b></span><span>语言 <b>' + (s.langKeys || 0) + '</b></span></div>' +
        (j.author ? '<div class="kv"><span>作者 <b>' + esc(j.author) + '</b></span></div>' : '') +
        (j.warnings && j.warnings.length ? '<div style="color:#ffd35c;margin-top:4px">' + j.warnings.map(esc).join('；') + '</div>' : '');
    }
    function pickError(e) { say(e && e.message || String(e), 'err'); setProgress(false); $('tmcConvGo').disabled = !state.jar; }
    function pickFile(file) {
      if (state.busy) return;
      resetResult(); say('');
      if (!file) { state.file = null; state.jar = null; state.fileName = ''; $('tmcConvFile').textContent = '还没有选择文件'; renderJarInfo(); $('tmcConvGo').disabled = true; return; }
      if (!/\.jar$/i.test(file.name)) { pickError(new Error('请选择原版模组 .jar 文件（不是 .tinymc）')); return; }
      if (file.size > 30 * 1048576) { pickError(new Error('JAR 超过 30MB，暂时只支持中小型模组')); return; }
      state.file = file; state.fileName = file.name; state.jar = null;
      $('tmcConvFile').textContent = file.name + ' · ' + fmtSize(file.size);
      $('tmcConvGo').disabled = true;
      setProgress(true, 15, '正在解包 JAR…', false);
      say('');
      readArrayBuffer(file).then(function (buf) {
        setTimeout(function () {
          try {
            setProgress(true, 35, '正在读取模组信息 / 贴图 / 配方…', false);
            var parsed = parseJarFile(buf, file.name);
            state.jar = parsed;
            renderJarInfo();
            $('tmcConvGo').disabled = false;
            setProgress(false);
            say('解析完成，可以开始 AI 转换。', 'ok');
          } catch (e) { pickError(e); }
        }, 30);
      }).catch(pickError);
    }
    state.pickFile = pickFile;
    $('tmcConvPick').onclick = function () { if (!state.busy) fileInput.click(); };
    fileInput.onchange = function () {
      var f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (f) pickFile(f);
    };

    function renderResult(conv, refunded) {
      var box = $('tmcConvResult'), c = conv.compat, dn = conv.dataNorm;
      var levelText = { full: '完整适配', partial: '部分适配', data_only: '数据模组', incompatible: '无法直接转换' }[c.level] || '部分适配';
      var html = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tmc-conv-badge ' + c.level + '">' + levelText + '</span>' +
        '<b style="font-size:13px">' + esc(conv.mod.name) + '</b><span style="color:#87a6ba">ID: ' + esc(conv.mod.id) + '</span>' +
        (refunded ? '<span style="color:#7fe08e">未扣积分</span>' : '') + '</div>';
      if (c.summary) html += '<div style="color:#c4dbe8;margin-top:5px">' + esc(c.summary) + '</div>';
      html += '<div class="tmc-conv-stats"><span>方块 ' + dn.blocks.length + '</span><span>物品 ' + dn.items.length + '</span><span>配方 ' + dn.recipes.length + '</span><span>贴图 ' + dn.texturesUsed.length + '</span><span>玩法代码 ' + (conv.codeJs ? conv.codeJs.split(/\n/).length + ' 行' : '无') + '</span><span>置信度 ' + Math.round((c.confidence || 0) * 100) + '%</span><span>.tinymc ' + fmtSize(state.zipSize) + '</span></div>';
      if (c.unsupported && c.unsupported.length) html += '<div style="color:#ffd35c;margin-top:6px">未转换 / 需要人工移植：</div><ul class="tmc-conv-list">' + c.unsupported.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      if (c.warnings && c.warnings.length) html += '<div style="color:#ffb3b3;margin-top:6px">提示：</div><ul class="tmc-conv-list">' + c.warnings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      html += '<details style="margin-top:6px"><summary style="cursor:pointer;color:#8fd3e6;font-size:11px">查看生成的 data.js / code.js</summary><pre class="tmc-conv-pre">' + esc(conv.dataJs.slice(0, 9000)) + '</pre>';
      if (conv.codeJs) html += '<pre class="tmc-conv-pre">' + esc(conv.codeJs.slice(0, 7000)) + '</pre>';
      html += '</details>';
      box.innerHTML = html; box.hidden = false;
      try {
        var bodyEl = box.parentNode;
        if (bodyEl) bodyEl.scrollTop = Math.max(0, box.offsetTop - bodyEl.offsetTop - 6);
      } catch (e) {}
      $('tmcConvDownload').hidden = false; $('tmcConvReload').hidden = false; $('tmcConvAgain').hidden = false;
    }
    $('tmcConvGo').onclick = function () {
      if (state.busy) return;
      if (!state.jar) { say('请先选择一个原版模组 .jar', 'err'); return; }
      if (state.credits && state.credits.points != null && state.credits.points < (state.credits.costMod || COST_MOD)) {
        say('积分不够啦（需要 ' + (state.credits.costMod || COST_MOD) + ' 积分，当前 ' + state.credits.points + ' 积分）。点右上角「签到」领积分。', 'warn'); return;
      }
      state.busy = true; resetResult(); say('');
      $('tmcConvGo').disabled = true; $('tmcConvPick').disabled = true; $('tmcConvDownload').hidden = true;
      setProgress(true, 42, '正在上传模组资料，AI 正在分析并转换…', false);
      var step = 42, tips = ['AI 正在识别物品 / 方块 / 工具 / 盔甲 / 食物…', 'AI 正在转换配方与矿石生成…', 'AI 正在生成 TinyMC 的 data.js 和简单玩法代码…'];
      state.stepTimer = setInterval(function () {
        step = Math.min(88, step + 3);
        setProgress(true, step, tips[Math.floor((step - 42) / 16) % tips.length], false);
      }, 900);
      var j = state.jar;
      var payload = {
        id: j.id, jarName: j.fileName, loader: j.loader, mod: { id: j.id, name: j.name, version: j.version, author: j.author, description: j.desc },
        summary: j.summary, textures: j.textures, texturePaths: j.texturePaths, modelTextures: j.modelTextures,
        lang: j.lang, recipes: j.recipes, classStrings: j.classStrings, classFiles: j.classFiles,
        instruction: ($('tmcConvPrompt') && $('tmcConvPrompt').value || '').trim()
      };
      convertRequest(payload).then(function (res) {
        if (state.stepTimer) clearInterval(state.stepTimer);
        setProgress(true, 92, '正在校验生成的数据并打包 .tinymc…', false);
        if (res.credits) applyCredits(res.credits);
        state.aiResult = res.result || {};
        state.refunded = !!res.refunded;
        return new Promise(function (resolve) { setTimeout(resolve, 60); });
      }).then(function () {
        try {
          var conv = buildConverted(state.jar, state.aiResult, $('tmcConvPrompt') && $('tmcConvPrompt').value);
          var zip = makeTinymcZip(conv, state.jar);
          state.converted = conv; state.zipBytes = zip.bytes; state.zipSize = zip.size;
          var saved = saveLocal(conv.mod);
          setProgress(true, 100, saved ? '转换完成，已自动加入「我的模组」并生成 .tinymc' : '转换完成并生成 .tinymc（本地存储空间不足，未自动安装）', false);
          renderResult(conv, state.refunded);
          say(saved ? '已安装到我的模组：点「重新加载生效」后启用；也可以下载 .tinymc 保存或分享。' : '本地存储空间不足，没有自动安装；请下载 .tinymc 后清理贴图/旧模组再导入。', saved ? 'ok' : 'warn');
          if (!conv.compat.compatible) say('这个模组没有可自动转换的数据或代码，未扣积分；可以查看「未转换」的原因。', 'warn');
        } catch (e) {
          say('生成 .tinymc 失败：' + (e && e.message || e), 'err');
        }
      }).catch(function (e) {
        if (state.stepTimer) clearInterval(state.stepTimer);
        setProgress(false);
        var need = e && e.data && e.data.needSignin;
        say((e && e.message || 'AI 转换失败') + (need ? '（每天签到可领 20 积分）' : ''), 'err');
      }).then(function () {
        state.busy = false;
        $('tmcConvGo').disabled = !state.jar; $('tmcConvPick').disabled = false;
      });
    };
    $('tmcConvDownload').onclick = function () {
      if (!state.zipBytes || !state.converted) return;
      downloadBytes(state.zipBytes, state.converted.mod.id + '-ai.tinymc');
      say('已开始下载 ' + state.converted.mod.id + '-ai.tinymc', 'ok');
    };
    $('tmcConvReload').onclick = function () {
      try { sessionStorage.setItem('tmc-resume-mod', 'mine'); } catch (e) {}
      try { localStorage.setItem('tmc-resume-mod-ls', JSON.stringify({ v: 'mine', t: Date.now() })); } catch (e) {}
      closeUI();
      if (typeof tmcReloadPage === 'function') tmcReloadPage(); else location.reload();
    };
    function resetForm() {
      resetResult(); say(''); setProgress(false);
      state.file = null; state.jar = null; state.fileName = '';
      $('tmcConvFile').textContent = '还没有选择文件'; $('tmcConvJarInfo').hidden = true;
      $('tmcConvGo').disabled = true;
      var pr = $('tmcConvPrompt'); if (pr) pr.value = '';
    }
    $('tmcConvAgain').onclick = resetForm;
    $('tmcConvClose').onclick = closeUI;
    $('tmcConvSign').onclick = function () {
      var btn = $('tmcConvSign'); btn.disabled = true; btn.textContent = '签到中…';
      signIn().then(function (res) {
        applyCredits(res);
        say(res.message || '签到成功', 'ok');
      }).catch(function (e) {
        say(e && e.message || '签到失败', 'err');
        refreshCredits();
      });
    };
    function refreshCredits() {
      return getCredits().then(function (c) { applyCredits(c); }).catch(function (e) {
        if (state && state.open) say(e && e.message || '读取积分失败', 'warn');
      });
    }
    refreshCredits();
    if (presetFile) setTimeout(function () { pickFile(presetFile); }, 60);

    state.keyHandler = function (e) {
      if (!state || !state.open) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeUI(); return; }
      var tag = e.target && e.target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.stopPropagation();
    };
    state.keyupHandler = function (e) {
      if (!state || !state.open) return;
      var tag = e.target && e.target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.stopPropagation();
    };
    document.addEventListener('keydown', state.keyHandler, true);
    document.addEventListener('keyup', state.keyupHandler, true);
    root.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
  }
  function closeUI() {
    if (!state) return;
    state.open = false;
    if (state.stepTimer) { clearInterval(state.stepTimer); state.stepTimer = null; }
    if (state.root && state.root.parentNode) state.root.parentNode.removeChild(state.root);
    if (state.keyHandler) document.removeEventListener('keydown', state.keyHandler, true);
    if (state.keyupHandler) document.removeEventListener('keyup', state.keyupHandler, true);
    state = null;
  }

  window.TinyMCModConvert = {
    open: function (game, presetFile) { openUI(game || (typeof window.game !== 'undefined' ? window.game : null), presetFile || null); },
    openWithFile: function (game, file) { openUI(game || (typeof window.game !== 'undefined' ? window.game : null), file || null); },
    close: closeUI,
    parseJarFile: parseJarFile,
    buildConverted: buildConverted
  };
})();