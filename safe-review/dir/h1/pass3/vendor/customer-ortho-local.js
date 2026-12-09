/* Local-viewer only: a high-res Nearmap aerial (survey Jul 2, 2026) as a second base layer on the
   2D image, toggled against the existing overview image. The layer sits inside the 2D canvas, under
   the pin/region overlay, and is placed by image fractions read from the encrypted map file, so no
   placement or bounds are in this code. Imagery is fetched encrypted from media/ortho/ (.bin, the page key) and
   shown through blob: URLs (the page's CSP allows blob images only). Nothing is sent anywhere.
   This file is not part of the public customer-view template. */
(function (global) {
  'use strict';
  var CFG = global.SAFE_REVIEW_CONFIG || {};
  var SS_KEY = 'safe-aes-v1:' + String(CFG.lot_key || '');
  var BASE = 'media/ortho/';
  var STORE = 'safe-ortho-base:' + String(CFG.lot_key || '');
  var state = {cfg: null, choice: null, layer: null, canvas: null, stage: null, box: null, ov: {}, tiles: {}, want: null, level: ''};

  function stored() {
    var raw = null;
    try { raw = sessionStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    if (raw) return raw;
    try { raw = localStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    return raw;
  }
  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  async function loadConfig() {
    var raw = stored();
    if (!raw) return null;
    try {
      var key = await crypto.subtle.importKey('raw', b64(raw), {name: 'AES-GCM'}, false, ['decrypt']);
      var r = await fetch((CFG.data_base || 'd/') + 'map-view.bin', {cache: 'no-store'});
      if (!r.ok) return null;
      var u = new Uint8Array(await r.arrayBuffer());
      var plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, key, u.subarray(12));
      var doc = JSON.parse(new TextDecoder().decode(plain));
      var o = doc && doc.ortho_layer;
      if (!o || !o.place) return null;
      var p = o.place;
      if (![p.ox0, p.oy0, p.ox1, p.oy1].every(function (v) { return typeof v === 'number' && isFinite(v); })) return null;
      if (!(p.ox1 > p.ox0 && p.oy1 > p.oy0)) return null;
      return o;
    } catch (e) { return null; }
  }
  var keyP = null;
  function pageKey() {
    if (!keyP) {
      var raw = stored();
      keyP = raw ? crypto.subtle.importKey('raw', b64(raw), {name: 'AES-GCM'}, false, ['decrypt']) : Promise.reject(new Error('locked'));
      keyP.catch(function () { keyP = null; });
    }
    return keyP;
  }
  var blobs = {};
  function blobUrl(rel) {
    if (!blobs[rel]) {
      blobs[rel] = Promise.all([pageKey(), fetch(BASE + rel.replace(/\.(webp|jpg|png)$/i, '.bin'), {cache: 'no-store'})]).then(function (kr) {
        if (!kr[1].ok) throw new Error('missing');
        return kr[1].arrayBuffer().then(function (buf) {
          var u = new Uint8Array(buf);
          return crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, kr[0], u.subarray(12));
        });
      }).then(function (p) { return URL.createObjectURL(new Blob([p], {type: 'image/webp'})); });
      blobs[rel].catch(function () { delete blobs[rel]; });
    }
    return blobs[rel];
  }
  function el(tag, cls) { var n = document.createElement(tag); if (cls) n.className = cls; return n; }

  function css() {
    if (document.getElementById('cx-ortho-css')) return;
    var s = el('style'); s.id = 'cx-ortho-css';
    s.textContent = [
      '.cx-ortho{position:absolute;overflow:hidden;pointer-events:none;z-index:0}',
      '.cx-ortho[hidden]{display:none}',
      '.cx-ortho img{position:absolute;display:block;pointer-events:none;-webkit-user-drag:none}',
      '.cx-ortho .cx-ortho-ov{left:0;top:0;width:100%!important;height:100%!important}',
      '.cx-aerial{position:absolute;right:170px;bottom:14px;z-index:8;display:flex;align-items:center;gap:4px;padding:4px 6px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:rgba(15,15,14,.85);font:500 12px/1 "DM Sans",var(--sans,sans-serif);color:var(--ink,#ece8df)}',
      '@media (min-width:901px){.cx-aerial{right:222px}}',
      '.cx-aerial .k{padding:0 4px;color:var(--ink2,#c6cdd7)}',
      '.cx-aerial button{all:unset;box-sizing:border-box;cursor:pointer;padding:5px 9px;border:1px solid var(--line,#3a3833);border-radius:999px;color:var(--ink2,#c6cdd7);opacity:.7}',
      '.cx-aerial button.on{background:var(--gold,#C9A96E);border-color:var(--gold,#C9A96E);color:#0f0f0e;opacity:1}',
      '.cx-aerial button:focus-visible{outline:2px solid var(--gold,#C9A96E)}',
      '.cx-aerial .lbl{padding:0 4px;color:var(--ink2,#c6cdd7);font-size:11px}',
      '.stage.mode-3d .cx-aerial,.stage.mode-map .cx-aerial{display:none}',
      '@media (max-width:700px){.cx-aerial .lbl{display:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function buildLayer() {
    var canvas = state.canvas, p = state.cfg.place;
    var layer = el('div', 'cx-ortho');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (p.ox0 * 100) + '%';
    layer.style.top = (p.oy0 * 100) + '%';
    layer.style.width = ((p.ox1 - p.ox0) * 100) + '%';
    layer.style.height = ((p.oy1 - p.oy0) * 100) + '%';
    // above the base <img>; pins and regions are in a sibling overlay (z-index 3) outside the canvas
    canvas.appendChild(layer);
    state.layer = layer;
  }

  function levelOf(id) {
    var ls = state.cfg.levels || [];
    for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return ls[i];
    return null;
  }

  function showOverview(id) {
    var lv = levelOf(id);
    if (!lv) return Promise.resolve();
    return blobUrl(lv.file).then(function (url) {
      var img = state.ov[id];
      if (!img) {
        img = el('img', 'cx-ortho-ov');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        // coarser overview stays underneath until the finer one has decoded
        state.layer.appendChild(img);
        state.ov[id] = img;
      }
      return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
    }).catch(function () {});
  }

  // Screen pixels per full-res ortho pixel, from the canvas transform and the layer's share of the canvas.
  function detailRatio() {
    var canvas = state.canvas, layer = state.layer;
    var m = /scale\(([-\d.e]+)\)/.exec(canvas.style.transform || '');
    var s = m ? parseFloat(m[1]) : 1;
    var full = levelOf('full');
    if (!full || !layer.offsetWidth) return 0;
    return layer.offsetWidth * s / full.w * (global.devicePixelRatio || 1);
  }

  function visibleRect() {
    // visible part of the layer, in layer fractions
    var scroller = document.getElementById('view2d');
    var lr = state.layer.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
    if (!lr.width || !lr.height) return null;
    var x0 = Math.max(0, (sr.left - lr.left) / lr.width), x1 = Math.min(1, (sr.right - lr.left) / lr.width);
    var y0 = Math.max(0, (sr.top - lr.top) / lr.height), y1 = Math.min(1, (sr.bottom - lr.top) / lr.height);
    if (x1 <= x0 || y1 <= y0) return null;
    return {x0: x0, y0: y0, x1: x1, y1: y1};
  }

  function updateTiles() {
    var full = levelOf('full');
    if (!full) return;
    var vis = visibleRect();
    var keep = {};
    if (vis && state.choice === 'high') {
      var TS = full.tile, W = full.w, H = full.h;
      var c0 = Math.max(0, Math.floor(vis.x0 * W / TS)), c1 = Math.min(full.cols - 1, Math.floor((vis.x1 * W - 1) / TS));
      var r0 = Math.max(0, Math.floor(vis.y0 * H / TS)), r1 = Math.min(full.rows - 1, Math.floor((vis.y1 * H - 1) / TS));
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
        (function (c, r) {
          var k = c + '_' + r;
          keep[k] = true;
          if (state.tiles[k]) return;
          var img = el('img', 'cx-ortho-tile');
          img.alt = ''; img.draggable = false;
          var tw = Math.min(TS, W - c * TS), th = Math.min(TS, H - r * TS);
          img.style.left = (c * TS / W * 100) + '%';
          img.style.top = (r * TS / H * 100) + '%';
          img.style.width = 'calc(' + (tw / W * 100) + '% + 0.5px)';
          img.style.height = 'calc(' + (th / H * 100) + '% + 0.5px)';
          state.tiles[k] = img;
          blobUrl(full.dir + k + '.webp').then(function (url) {
            img.src = url;
            if (img.decode) return img.decode().catch(function () {});
          }).then(function () {
            if (state.tiles[k] === img) state.layer.appendChild(img);
          }).catch(function () { if (state.tiles[k] === img) delete state.tiles[k]; });
        })(c, r);
      }
    }
    Object.keys(state.tiles).forEach(function (k) {
      if (!keep[k]) {
        var img = state.tiles[k];
        if (img.parentNode) img.parentNode.removeChild(img);
        delete state.tiles[k];
      }
    });
  }

  var pending = false;
  function refresh() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      if (!state.layer) return;
      if (state.choice !== 'high') { updateTiles(); return; }
      var ratio = detailRatio();
      var ov4096 = levelOf('ov4096');
      var chain = showOverview('ov2048');
      if (ov4096 && ratio > 2048 / ov4096.w * 1.0) chain = chain.then(function () { return showOverview('ov4096'); });
      chain.then(function () {
        // full-res tiles only once the screen shows more than ~45% of their native detail
        if (ratio > 0.45) { updateTiles(); state.level = 'full'; }
        else { clearTiles(); state.level = state.ov.ov4096 ? 'ov4096' : 'ov2048'; }
      });
    });
  }
  function clearTiles() {
    Object.keys(state.tiles).forEach(function (k) {
      var img = state.tiles[k];
      if (img.parentNode) img.parentNode.removeChild(img);
      delete state.tiles[k];
    });
  }

  function setChoice(next, persist) {
    state.choice = next === 'high' ? 'high' : 'overview';
    if (state.layer) state.layer.hidden = state.choice !== 'high';
    if (state.box) {
      Array.prototype.forEach.call(state.box.querySelectorAll('button'), function (b) {
        var on = b.getAttribute('data-base') === state.choice;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      var lbl = state.box.querySelector('.lbl');
      if (lbl) lbl.hidden = state.choice !== 'high';
    }
    if (persist) { try { localStorage.setItem(STORE, state.choice); } catch (e) {} }
    refresh();
  }

  function buildToggle() {
    var box = el('div', 'cx-aerial');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Aerial base layer');
    var k = el('span', 'k'); k.textContent = 'Aerial:';
    box.appendChild(k);
    [['overview', 'Overview'], ['high', 'High-res']].forEach(function (row, i) {
      if (i === 1) { var sep = el('span', 'k'); sep.textContent = '/'; box.appendChild(sep); }
      var b = el('button'); b.type = 'button';
      b.setAttribute('data-base', row[0]);
      b.textContent = row[1];
      b.addEventListener('click', function () { setChoice(row[0], true); });
      box.appendChild(b);
    });
    var lbl = el('span', 'lbl');
    lbl.textContent = state.cfg.label || 'High-res aerial';
    box.appendChild(lbl);
    state.stage.appendChild(box);
    state.box = box;
  }

  function savedChoice() {
    try { var v = localStorage.getItem(STORE); if (v === 'high' || v === 'overview') return v; } catch (e) {}
    return state.cfg.default === 'overview' ? 'overview' : 'high';
  }

  function start() {
    var view2d = document.getElementById('view2d');
    var canvas = view2d && view2d.querySelector('.canvas');
    var stage = document.getElementById('stage');
    if (!canvas || !stage || !state.cfg) return false;
    state.canvas = canvas; state.stage = stage;
    css();
    buildLayer();
    buildToggle();
    setChoice(savedChoice(), false);
    if (global.MutationObserver) {
      new MutationObserver(refresh).observe(canvas, {attributes: true, attributeFilter: ['style']});
      new MutationObserver(function () { refresh(); }).observe(stage, {attributes: true, attributeFilter: ['class']});
    }
    if (global.ResizeObserver) new ResizeObserver(refresh).observe(view2d);
    global.addEventListener('resize', refresh);
    global.SAFE_ORTHO_LOCAL = {
      choice: function () { return state.choice; },
      set: function (c) { setChoice(c, false); },
      level: function () { return state.level; },
      tiles: function () { return Object.keys(state.tiles).length; }
    };
    return true;
  }

  function waitForCanvas(tries) {
    if (start()) return;
    if (tries > 600) return;
    setTimeout(function () { waitForCanvas(tries + 1); }, 250);
  }

  // The key is stored only once the page is unlocked, so keep trying for a while after load.
  function waitForConfig(tries) {
    loadConfig().then(function (cfg) {
      if (cfg) { state.cfg = cfg; waitForCanvas(0); return; }
      if (tries < 1200) setTimeout(function () { waitForConfig(tries + 1); }, 500);
    });
  }
  waitForConfig(0);
})(window);
