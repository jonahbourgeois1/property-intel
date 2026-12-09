/* Local-viewer only: play camera tiles from a loopback MJPEG relay at 127.0.0.1:8766.
   Stream n is the 0-based index packed on each camera from camera_data.existing
   (not a name, and not the filtered grid index). Recorders never get a live tile.
   Up to 12 cameras play live at once (All layout).
   Rendering: the browser's own multipart <img> drops the cross-origin stream after a few
   seconds (net::ERR_BLOCKED_BY_ORB), so frames are read with fetch (CORS) and every JPEG
   frame is drawn onto a <canvas>. ONE fetch connection to the relay's /mux endpoint carries
   tagged frames for every visible camera, which avoids Chrome's limit of about six connections
   per host. Each playing camera owns one canvas in a fixed layer that
   is parked on <body> (never inside the feeds overlay, which is emptied on every re-render),
   positioned over its tile; the tile is made transparent while a live frame shows so badges
   and buttons stay on top.
   This file is not part of the public customer-view template and holds no account key. */
(function (global) {
  'use strict';
  var RELAY = 'http://127.0.0.1:8766';
  var LB_LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(String(global.location && global.location.hostname || ''));
  function lbFetch(u, o) { return LB_LOCAL ? fetch(u, o) : Promise.reject(new Error('local viewer only')); }
  var DEFAULT_MAX = 12;
  var RETRY_MS = [1200, 2500, 5000, 8000, 15000];
  var relay = {ok: false, probed: false, available: {}, probing: null, max: DEFAULT_MAX, limitHit: false};
  var livePlaying = [];
  var failed = {};        // n -> true after the retries are used up (until the page or layout changes)
  var pageKey = null;
  var lastRender = null;

  function rosterN(f) {
    return (f && typeof f.n === 'number' && f.n >= 0) ? f.n : -1;
  }
  function isLiveCam(f) {
    return !!(f && f.kind !== 'recorder' && f.sub !== 'Recorder' && rosterN(f) >= 0);
  }
  function maxLive() { return relay.max > 0 ? relay.max : DEFAULT_MAX; }
  function canPlay(n) {
    if (!relay.ok || n < 0) return false;
    if (failed[n]) return false;
    if (n in relay.available) return !!relay.available[n];
    return true;
  }
  function probe() {
    if (relay.probing) return relay.probing;
    var ctrl, timer;
    try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
    timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2500);
    relay.probing = lbFetch(RELAY + '/health', {
      signal: ctrl ? ctrl.signal : undefined,
      cache: 'no-store',
      mode: 'cors',
      referrerPolicy: 'no-referrer'
    }).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('health')); })
      .then(function (j) {
        var avail = {}, i, c;
        relay.ok = !!(j && j.ok);
        relay.probed = true;
        relay.limitHit = false;
        if (typeof j.max === 'number' && j.max > 0) relay.max = j.max;
        if (j && Array.isArray(j.cameras)) {
          for (i = 0; i < j.cameras.length; i++) {
            c = j.cameras[i];
            if (c && typeof c.n === 'number') avail[c.n] = c.available !== false;
          }
        }
        relay.available = avail;
      })
      .catch(function () { relay.ok = false; relay.probed = true; relay.available = {}; })
      .then(function () { clearTimeout(timer); relay.probing = null; });
    return relay.probing;
  }

  function beforeRender(cams, nvr, spec) {
    var per, start, end, visible, visN, i, f, n, key, auto;
    if (!relay.ok) { livePlaying = []; releaseAll(); closeMux(); return; }
    per = (spec && spec.cols && spec.rows) ? spec.cols * spec.rows : maxLive();
    if (nvr && nvr.solo) {
      key = 'solo:' + nvr.solo;
      f = cams.filter(function (c) { return c.key === nvr.solo; })[0];
      visible = (f && isLiveCam(f)) ? [f] : [];
    } else {
      key = per + ':' + (nvr && nvr.page != null ? nvr.page : 0);
      start = (nvr && nvr.page != null ? nvr.page : 0) * per;
      end = Math.min(cams.length, start + per);
      visible = [];
      for (i = start; i < end; i++) if (isLiveCam(cams[i])) visible.push(cams[i]);
    }
    visN = visible.map(rosterN);
    if (key !== pageKey) {
      // a different page, layout or single view: drop everything not shown, forget old failures
      pageKey = key;
      failed = {};
      livePlaying = [];
      auto = [];
      visible.forEach(function (cam) {
        n = rosterN(cam);
        if (canPlay(n) && auto.indexOf(n) < 0 && auto.length < maxLive()) auto.push(n);
      });
      livePlaying = auto;
    } else {
      livePlaying = livePlaying.filter(function (idx) { return visN.indexOf(idx) >= 0 && canPlay(idx); }).slice(0, maxLive());
    }
    Object.keys(slots).forEach(function (k) {
      if (livePlaying.indexOf(Number(k)) < 0) release(Number(k));
    });
    syncMux();
  }

  // Each playing camera owns a "slot": one <img> that is NEVER moved or re-inserted in the DOM.
  // Chrome aborts a multipart MJPEG load when its <img> is removed from the document (a re-render
  // that rebuilds the tiles did exactly that, so tiles kept restarting). The slot is a fixed
  // overlay positioned over the tile that shows that camera.
  var slots = {};   // n -> {img, tries, gen, shown, everLive, started}
  var layer = null;
  var styleTag = null;
  var syncTimer = 0;

  // The layer sits inside the feeds overlay, behind its tiles: the tiles are transparent while
  // a live frame shows, so badges, names and buttons (inside the tiles) stay on top of the video.
  // Parked on <body>, position:fixed, with the same stacking level as the intel panel that holds
  // the feeds overlay (z-index 80). It is never a child of #cx-nvr, which is emptied on every
  // re-render, and it is clipped to the feeds overlay so it cannot paint over anything else.
  // Inside it the video sits behind the tiles' badges and buttons because the tiles are made
  // transparent only where a live frame shows (their own backgrounds would otherwise hide it,
  // and a child of the tile would be aborted whenever the tiles are rebuilt).
  function ensureLayer() {
    var root = document.getElementById('cx-nvr');
    var host = root ? (root.closest('#cx-intel') || root) : null;
    var z = host ? parseInt(getComputedStyle(host).zIndex, 10) : NaN;
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.textContent = '#cx-nvr .cx-nvr-tile.cx-live-showing{background:transparent}' +
        '#cx-nvr .cx-nvr-grid.cx-live-showing,#cx-nvr .cx-nvr-solo.cx-live-showing{background:transparent}';
      document.head.appendChild(styleTag);
    }
    if (!layer || !layer.isConnected) {
      layer = document.createElement('div');
      layer.className = 'cx-nvr-live-layer';
      layer.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;overflow:hidden;';
      document.body.appendChild(layer);
    }
    layer.style.zIndex = String(isNaN(z) ? 80 : z);
    return layer;
  }
  function tileFor(n) {
    var tiles = document.querySelectorAll('#cx-nvr .cx-nvr-tile');
    for (var i = 0; i < tiles.length; i++) {
      if (tiles[i].__safeLiveN === n) return tiles[i];
    }
    return null;
  }
  function badgeOf(tile) { return tile ? tile.querySelector('.cx-nvr-badge') : null; }
  function release(n) {
    var s = slots[n];
    if (!s) return;
    delete slots[n];
    if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
  }
  function releaseAll() {
    Object.keys(slots).forEach(function (k) { release(Number(k)); });
  }
  function positionSlots() {
    var root = document.getElementById('cx-nvr'), rr;
    Array.prototype.forEach.call(document.querySelectorAll('#cx-nvr .cx-nvr-tile.cx-live-showing, #cx-nvr .cx-live-showing'), function (t) {
      t.classList.remove('cx-live-showing');
    });
    if (layer && root) {
      rr = root.getBoundingClientRect();
      layer.style.left = rr.left + 'px';
      layer.style.top = rr.top + 'px';
      layer.style.width = Math.max(0, rr.width) + 'px';
      layer.style.height = Math.max(0, rr.height) + 'px';
    }
    Object.keys(slots).forEach(function (k) {
      var n = Number(k), s = slots[n], tile = tileFor(n), r;
      if (!s.shown || !tile || !tile.isConnected || !(layer && layer.isConnected)) { s.el.style.visibility = 'hidden'; return; }
      r = tile.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) { s.el.style.visibility = 'hidden'; return; }
      tile.classList.add('cx-live-showing');
      if (tile.parentNode && tile.parentNode.classList) tile.parentNode.classList.add('cx-live-showing');
      s.el.style.visibility = 'visible';
      s.el.style.left = (r.left - (rr ? rr.left : 0)) + 'px';
      s.el.style.top = (r.top - (rr ? rr.top : 0)) + 'px';
      s.el.style.width = r.width + 'px';
      s.el.style.height = r.height + 'px';
    });
  }
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () { syncTimer = 0; positionSlots(); }, 30);
  }

  // ---- one multiplexed connection carries tagged frames for every visible camera ----
  // Frame on the wire: "SMX1" + uint8 n + uint8 type (0 frame, 1 camera ended) + uint32 BE length + JPEG.
  // Chrome allows about six connections per host on HTTP/1.1, so twelve tiles cannot each hold a
  // stream; one connection sidesteps that. The relay keeps one upstream reader per camera.
  var mux = {ctrl: null, key: null, gen: 0, attempt: 0, timer: 0};

  function muxKey() {
    return livePlaying.slice().sort(function (a, b) { return a - b; }).join(',');
  }
  function closeMux() {
    mux.gen++;
    if (mux.timer) { clearTimeout(mux.timer); mux.timer = 0; }
    if (mux.ctrl) { try { mux.ctrl.abort(); } catch (e) { /* ignore */ } }
    mux.ctrl = null;
    mux.key = null;
  }
  function syncMux() {
    var key = muxKey();
    if (key === mux.key && (mux.ctrl || mux.timer)) return;
    closeMux();
    if (!key) return;
    mux.key = key;
    mux.attempt = 0;
    openMux(key, mux.gen);
  }
  function muxFailed(key, gen) {
    if (gen !== mux.gen) return;
    mux.ctrl = null;
    var wait = RETRY_MS[Math.min(mux.attempt, RETRY_MS.length - 1)];
    mux.attempt++;
    probe().then(function () {
      if (gen !== mux.gen) return;
      if (!relay.ok) {
        // relay stopped: back to stills
        releaseAll();
        livePlaying = [];
        closeMux();
        if (lastRender) lastRender();
        return;
      }
      mux.timer = setTimeout(function () {
        mux.timer = 0;
        if (gen !== mux.gen) return;
        openMux(key, gen);
      }, wait);
    });
  }
  function openMux(key, gen) {
    try { mux.ctrl = new AbortController(); } catch (e) { mux.ctrl = null; }
    lbFetch(RELAY + '/mux?cams=' + key + '&c=' + Date.now().toString(36), {
      mode: 'cors', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: mux.ctrl ? mux.ctrl.signal : undefined
    }).then(function (r) {
      if (gen !== mux.gen) { try { r.body.cancel(); } catch (e) { /* ignore */ } return; }
      if (!r.ok || !r.body) { muxFailed(key, gen); return; }
      readMux(r.body.getReader(), key, gen);
    }).catch(function () { muxFailed(key, gen); });
  }
  function readMux(reader, key, gen) {
    var buf = new Uint8Array(0);
    function step() {
      return reader.read().then(function (res) {
        if (gen !== mux.gen) { try { reader.cancel(); } catch (e) { /* ignore */ } return; }
        if (res.done) { muxFailed(key, gen); return; }
        var v = res.value, nb = new Uint8Array(buf.length + v.length);
        nb.set(buf, 0); nb.set(v, buf.length); buf = nb;
        while (buf.length >= 10) {
          if (!(buf[0] === 0x53 && buf[1] === 0x4D && buf[2] === 0x58 && buf[3] === 0x31)) {
            // resync: find the next magic
            var k = -1;
            for (var i = 1; i + 3 < buf.length; i++) {
              if (buf[i] === 0x53 && buf[i + 1] === 0x4D && buf[i + 2] === 0x58 && buf[i + 3] === 0x31) { k = i; break; }
            }
            if (k < 0) { buf = buf.slice(Math.max(0, buf.length - 3)); break; }
            buf = buf.slice(k);
            if (buf.length < 10) break;
          }
          var n = buf[4], type = buf[5];
          var len = ((buf[6] << 24) >>> 0) + (buf[7] << 16) + (buf[8] << 8) + buf[9];
          if (buf.length < 10 + len) break;
          if (type === 0 && len > 0) {
            var s = slots[n];
            if (s) drawFrame(s, buf.slice(10, 10 + len));
          } else if (type === 1) {
            var s2 = slots[n];
            if (s2) {
              var b = badgeOf(tileFor(n));
              if (b && s2.shown) b.textContent = 'Reconnecting\u2026';
            }
          }
          buf = buf.slice(10 + len);
        }
        if (buf.length > 8 * 1024 * 1024) buf = new Uint8Array(0);
        return step();
      });
    }
    return step().catch(function () { muxFailed(key, gen); });
  }
  function drawFrame(s, jpg) {
    if (s.decoding) { s.pending = jpg; return; }   // keep only the newest frame while one decodes
    s.decoding = true;
    createImageBitmap(new Blob([jpg], {type: 'image/jpeg'})).then(function (bm) {
      s.decoding = false;
      if (slots[s.n] !== s) { bm.close(); return; }
      if (s.el.width !== bm.width || s.el.height !== bm.height) { s.el.width = bm.width; s.el.height = bm.height; }
      s.ctx.drawImage(bm, 0, 0);
      bm.close();
      s.frames++;
      if (!s.shown) {
        s.shown = true;
        s.everLive = true;
        var tile = tileFor(s.n);
        var still = tile ? tile.querySelector('.cx-still') : null;
        if (still) still.remove();   // a still must not sit on top of the live frame
        var b = badgeOf(tile);
        if (b) { b.textContent = 'Live · Sample (local relay)'; b.classList.add('cx-nvr-live-badge'); }
        positionSlots();
      }
      if (s.pending) { var p = s.pending; s.pending = null; drawFrame(s, p); }
    }).catch(function () {
      s.decoding = false;
      if (s.pending) { var p = s.pending; s.pending = null; drawFrame(s, p); }
    });
  }
  function ensureSlot(n) {
    var s = slots[n];
    if (s) return s;
    var c = document.createElement('canvas');
    c.className = 'cx-nvr-live';
    c.setAttribute('data-n', String(n));
    c.style.cssText = 'position:absolute;object-fit:cover;display:block;background:#0a0c10;visibility:hidden;pointer-events:none;';
    var lay = ensureLayer();
    (lay || document.body).appendChild(c);
    s = {n: n, el: c, ctx: c.getContext('2d'), shown: false, everLive: false, frames: 0, decoding: false, pending: null};
    slots[n] = s;
    return s;
  }

  function decorateTile(b, f, opts, cams, renderNvr) {
    var n, live, s, stopBtn, play, badge, still;
    if (!relay.ok || !b || !isLiveCam(f)) { scheduleSync(); return; }
    n = rosterN(f);
    b.__safeLiveN = n;
    if (!canPlay(n)) {
      if (failed[n]) {
        badge = b.querySelector('.cx-nvr-badge');
        if (badge) { badge.textContent = 'Live unavailable · still image'; badge.classList.add('cx-nvr-limit'); }
        play = document.createElement('button');
        play.type = 'button';
        play.className = 'cx-btn cx-nvr-play';
        play.textContent = 'Retry';
        play.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          delete failed[n];
          if (livePlaying.length < maxLive() && livePlaying.indexOf(n) < 0) livePlaying.push(n);
          if (typeof renderNvr === 'function') renderNvr();
        });
        b.appendChild(play);
      }
      scheduleSync();
      return;
    }
    live = livePlaying.indexOf(n) >= 0;
    badge = b.querySelector('.cx-nvr-badge');
    if (live) {
      s = ensureSlot(n);
      still = b.querySelector('.cx-still');
      if (s.shown && still) still.remove();
      if (badge) {
        badge.textContent = s.shown ? 'Live (local relay)' : 'Connecting\u2026';
        badge.classList.add('cx-nvr-live-badge');
        badge.classList.remove('cx-nvr-limit');
      }
      stopBtn = document.createElement('button');
      stopBtn.type = 'button';
      stopBtn.className = 'cx-btn cx-nvr-play';
      stopBtn.textContent = 'Stop';
      stopBtn.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        livePlaying = livePlaying.filter(function (x) { return x !== n; });
        release(n);
        if (typeof renderNvr === 'function') renderNvr();
      });
      b.appendChild(stopBtn);
      b.classList.add('live');
    } else {
      play = document.createElement('button');
      play.type = 'button';
      play.className = 'cx-btn cx-nvr-play';
      play.textContent = 'Play';
      if (livePlaying.length >= maxLive()) {
        play.disabled = true;
        play.title = 'At most ' + maxLive() + ' live views at once';
      }
      play.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (livePlaying.indexOf(n) >= 0 || livePlaying.length >= maxLive()) {
          if (badge) { badge.textContent = 'Limit reached'; badge.classList.add('cx-nvr-limit'); }
          return;
        }
        livePlaying.push(n);
        if (typeof renderNvr === 'function') renderNvr();
      });
      b.appendChild(play);
    }
    scheduleSync();
  }

  function stop() {
    livePlaying = [];
    pageKey = null;
    releaseAll();
    closeMux();
  }

  function onShow(renderNvr) {
    lastRender = renderNvr;
    pageKey = null;
    probe().then(function () { if (typeof renderNvr === 'function') renderNvr(); });
  }

  if (!global.__safeLocalLiveHide) {
    global.__safeLocalLiveHide = true;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); return; }
      // back on the tab: if the feeds overlay is still open, start again
      var root = document.getElementById('cx-nvr');
      if (root && !root.hidden && lastRender) {
        probe().then(function () { if (lastRender) lastRender(); });
      }
    });
    global.addEventListener('pagehide', function () { stop(); });
    global.addEventListener('resize', scheduleSync);
    global.addEventListener('scroll', scheduleSync, true);
    global.addEventListener('transitionend', scheduleSync, true);
    global.addEventListener('animationend', scheduleSync, true);
  }

  global.SAFE_LOCAL_LIVE = {
    onShow: onShow,
    stop: stop,
    beforeRender: beforeRender,
    decorateTile: decorateTile
  };
})(window);
