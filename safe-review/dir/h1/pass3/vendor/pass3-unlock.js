/* Pass 3 property canvas: unlock and render.
   Lock model as Lane 1 / Lane 3: PBKDF2-SHA256 (iterations from
   review-config.js) and AES-GCM; the derived key is read from
   localStorage/sessionStorage at safe-aes-v1:<lot_key>, the slot the directory
   already fills. The Lane 1 vertical image is the canvas. Every device, logged
   asset, region and takeaway is drawn on it at image fractions (0..10000, never
   coordinates). Selecting a takeaway badge lights every location it names;
   selecting a device, region, asset or access point lists every takeaway that
   names it. Records with no position are listed as "not placed on map".
   Text is assigned with textContent and is not rewritten. */
(function (global) {
  'use strict';
  var CFG = global.SAFE_REVIEW_CONFIG || {};
  var SALT = CFG.salt || '';
  var ITER = CFG.iter || 600000;
  var CHECK = CFG.check || '';
  var LOT = String(CFG.lot_key || '');
  var SS_KEY = 'safe-aes-v1:' + LOT;
  var DATA = (CFG.data_base || 'd/') + 'data.bin';
  var BUILD = /^[0-9a-f]{6,64}$/.test(String(CFG.build || '')) ? String(CFG.build) : '';
  var SCALE = 10000;
  var NAMES = {S: 'Security', A: 'Assets', F: 'Fire', E: 'Environment'};
  var NOTES = {
    S: 'Security, including access and emergency response.',
    A: 'Hazard, concealment and value, drawn from the five logged assets together.',
    F: 'Fuel, ignition sources and firefighting water.',
    E: 'Observations only.'
  };
  var COLOR = {S: '#5B8DC9', A: '#C9A96E', F: '#D9824A', E: '#6B9A6B'};
  var LAYERS = [
    ['cameras', 'Cameras', '#5B8DC9', true],
    ['zones', 'Alarm devices', '#e07a6e', true],
    ['assets', 'Logged assets', '#C9A96E', true],
    ['regions', 'Regions', '#ece8df', true],
    ['access', 'Access points', '#8fd3c7', true],
    ['fuel', 'Defensible-space bands', '#D9824A', false],
    ['parcel', 'Parcel line', '#f2e3b0', true]
  ];
  var ZONE_COLOR = {door: '#e07a6e', overhead_door: '#e0a36e', motion: '#c78be0', smoke: '#ffcf4d', co: '#ffcf4d'};
  var LAYER_NAME = {cameras: 'Camera', zones: 'Alarm device', assets: 'Logged asset', regions: 'Region',
    access: 'Access', fuel: 'Defensible space', refs: 'Location'};

  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function tob64(u) {
    var s = '', i;
    u = new Uint8Array(u);
    for (i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function readStored() {
    var raw = null;
    try { raw = sessionStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    if (raw) return raw;
    try { raw = localStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    return raw || null;
  }
  function writeStored(raw) {
    try { localStorage.setItem(SS_KEY, raw); } catch (e) {}
    try { sessionStorage.setItem(SS_KEY, raw); } catch (e) {}
  }
  async function derive(pw) {
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(SALT), iterations: ITER, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt', 'encrypt']
    );
  }
  async function importRaw(raw) { return crypto.subtle.importKey('raw', b64(raw), { name: 'AES-GCM' }, false, ['decrypt']); }
  async function decryptBuf(key, buf) {
    var u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12));
  }
  async function verify(key) { await decryptBuf(key, b64(CHECK)); }
  function withBuild(u) { return BUILD ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + BUILD : u; }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  var SVGNS = (function () { var d = document.createElement('div'); d.innerHTML = '<svg></svg>'; return d.firstChild.namespaceURI; })();
  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }
  async function loadImage(key, name) {
    if (!/^img-\d{2}\.bin$/.test(String(name || ''))) return null;
    try {
      var r = await fetch(withBuild((CFG.data_base || 'd/') + name), {cache: 'no-store'});
      if (!r.ok) return null;
      var plain = await decryptBuf(key, await r.arrayBuffer());
      return URL.createObjectURL(new Blob([plain], {type: 'image/jpeg'}));
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- state
  var V = null, W = 1600, H = 1200, PX = function (v) { return v * W / SCALE; }, PY = function (v) { return v * H / SCALE; };
  var FEAT = {}, NODES = {}, BADGES = {}, INS = {}, UNPL = {};
  var ELON = {S: true, A: true, F: true, E: true};
  var SEL = null;
  var panel = null, svg = null, tieLayer = null, MK = [], CANVAS = null, FOCUS = null;
  function rescale() {
    if (!CANVAS || !CANVAS.clientWidth) return;
    var k = W / CANVAS.clientWidth;
    MK.forEach(function (m) { m.node.setAttribute('transform', 'translate(' + m.x + ' ' + m.y + ') scale(' + k + ') translate(' + (-m.x) + ' ' + (-m.y) + ')'); });
  }

  function insightsFor(key) {
    var f = FEAT[key] || UNPL[key];
    return f ? (f.refs || []).map(function (id) { return INS[id]; }).filter(Boolean) : [];
  }
  function markerFor(f, sh) {
    var x = PX(sh.pts[0][0]), y = PY(sh.pts[0][1]), g = svgEl('g');
    if (f.layer === 'cameras') {
      if (f.kind === 'recorder') {
        g.appendChild(svgEl('rect', {x: x - 7, y: y - 7, width: 14, height: 14, fill: '#9aa3ad', 'class': 'mk'}));
      } else {
        if (typeof f.heading === 'number') {
          var a = (f.heading - 90) * Math.PI / 180;
          g.appendChild(svgEl('line', {x1: x, y1: y, x2: x + 20 * Math.cos(a), y2: y + 20 * Math.sin(a), stroke: '#5B8DC9', 'stroke-width': 3}));
        }
        g.appendChild(svgEl('circle', {cx: x, cy: y, r: 9, fill: '#5B8DC9', 'class': 'mk'}));
        g.appendChild(svgEl('circle', {cx: x, cy: y, r: 3.2, fill: '#0f0f0e'}));
      }
    } else if (f.layer === 'zones') {
      var c = ZONE_COLOR[f.kind] || '#e07a6e', s = 7;
      g.appendChild(svgEl('polygon', {points: [x, y - s, x + s, y, x, y + s, x - s, y].join(' '), fill: c, 'class': 'mk'}));
    } else if (f.layer === 'access') {
      g.appendChild(svgEl('polygon', {points: [x, y - 11, x + 9, y + 7, x - 9, y + 7].join(' '), fill: '#8fd3c7', 'class': 'mk'}));
    } else {
      g.appendChild(svgEl('circle', {cx: x, cy: y, r: 7, fill: '#fff', 'class': 'mk'}));
    }
    MK.push({node: g, x: x, y: y});
    return g;
  }
  function drawShape(f, sh) {
    if (sh.t === 'pt') return markerFor(f, sh);
    var pts = sh.pts.map(function (p) { return PX(p[0]).toFixed(1) + ',' + PY(p[1]).toFixed(1); }).join(' ');
    var node = svgEl(sh.t === 'poly' ? 'polygon' : 'polyline', {points: pts});
    if (f.layer === 'cameras') node.setAttribute('class', 'cone');
    return node;
  }
  function buildSvg() {
    svg = svgEl('svg', {viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none'});
    var groups = {};
    ['fuel', 'regions', 'assets', 'parcel', 'refs', 'access', 'zones', 'cameras'].forEach(function (k) {
      groups[k] = svgEl('g', {'class': 'L ' + k});
      svg.appendChild(groups[k]);
    });
    groups.refs.classList.add('on');
    (V.imagery && V.imagery.parcel || []).forEach(function (sh) {
      groups.parcel.appendChild(svgEl('polyline', {points: sh.pts.map(function (p) { return PX(p[0]) + ',' + PY(p[1]); }).join(' ')}));
    });
    V.features.forEach(function (f) {
      var g = svgEl('g', {'class': 'ft'});
      var t = svgEl('title');
      t.textContent = (LAYER_NAME[f.layer] || '') + ' · ' + f.label + ((f.refs || []).length ? ' · ' + f.refs.join(', ') : '');
      g.appendChild(t);
      f.shapes.forEach(function (sh) { g.appendChild(drawShape(f, sh)); });
      g.addEventListener('click', function (ev) { ev.stopPropagation(); select({t: 'f', key: f.key}); });
      (groups[f.layer] || groups.refs).appendChild(g);
      NODES[f.key] = g;
    });
    tieLayer = svgEl('g');
    svg.appendChild(tieLayer);
    var bl = svgEl('g', {'class': 'badges'});
    V.insights.forEach(function (it) {
      if (!it.badge) return;
      var x = PX(it.badge[0]), y = PY(it.badge[1]);
      var g = svgEl('g', {'class': 'badge'});
      var t = svgEl('title'); t.textContent = it.id + ' · ' + it.title; g.appendChild(t);
      g.appendChild(svgEl('circle', {cx: x, cy: y, r: 15, fill: COLOR[it.el]}));
      var tx = svgEl('text', {x: x, y: y}); tx.textContent = it.id; g.appendChild(tx);
      g.addEventListener('click', function (ev) { ev.stopPropagation(); select({t: 'i', id: it.id}); });
      MK.push({node: g, x: x, y: y});
      bl.appendChild(g);
      BADGES[it.id] = g;
    });
    svg.appendChild(bl);
    svg.addEventListener('click', function () { select(null); });
    return {svg: svg, groups: groups};
  }
  function applyFilters() {
    Object.keys(BADGES).forEach(function (id) { BADGES[id].classList.toggle('off', !ELON[INS[id].el]); });
    document.querySelectorAll('[data-el]').forEach(function (n) { n.hidden = !ELON[n.getAttribute('data-el')]; });
  }
  function clearLit() {
    Object.keys(NODES).forEach(function (k) { NODES[k].classList.remove('lit', 'sel'); });
    Object.keys(BADGES).forEach(function (k) { BADGES[k].classList.remove('hot', 'dim'); });
    while (tieLayer && tieLayer.firstChild) tieLayer.removeChild(tieLayer.firstChild);
  }
  function center(key) {
    var f = FEAT[key];
    if (!f || !f.shapes.length) return null;
    var pts = f.shapes[0].pts, x = 0, y = 0;
    pts.forEach(function (p) { x += p[0]; y += p[1]; });
    return [PX(x / pts.length), PY(y / pts.length)];
  }
  function tie(it, key) {
    if (!it.badge) return;
    var c = center(key);
    if (!c) return;
    tieLayer.appendChild(svgEl('line', {x1: PX(it.badge[0]), y1: PY(it.badge[1]), x2: c[0], y2: c[1], 'class': 'tie'}));
  }
  function select(s) {
    SEL = s;
    clearLit();
    if (!s) { renderOverview(); return; }
    if (s.t === 'i') {
      var it = INS[s.id];
      Object.keys(BADGES).forEach(function (k) { BADGES[k].classList.toggle('dim', k !== s.id); });
      if (BADGES[s.id]) BADGES[s.id].classList.add('hot');
      it.geo.forEach(function (g) {
        if (g.key && NODES[g.key]) { NODES[g.key].classList.add('lit'); NODES[g.key].parentNode.appendChild(NODES[g.key]); tie(it, g.key); }
      });
      renderInsight(it);
      if (FOCUS) FOCUS(it.geo.filter(function (g) { return g.key && FEAT[g.key]; }).map(function (g) { return g.key; }).concat([it.id]));
    } else {
      var f = FEAT[s.key] || UNPL[s.key];
      if (NODES[s.key]) { NODES[s.key].classList.add('sel'); NODES[s.key].parentNode.appendChild(NODES[s.key]); }
      (f && f.regions || []).forEach(function (rk) { if (NODES[rk]) NODES[rk].classList.add('lit'); });
      var refs = insightsFor(s.key).map(function (x) { return x.id; });
      Object.keys(BADGES).forEach(function (k) {
        BADGES[k].classList.toggle('hot', refs.indexOf(k) >= 0);
        BADGES[k].classList.toggle('dim', refs.indexOf(k) < 0);
      });
      insightsFor(s.key).forEach(function (x) { tie(x, s.key); });
      renderFeature(f);
      if (FOCUS && FEAT[s.key]) FOCUS([s.key].concat(refs));
    }
    if (panel) panel.scrollTop = 0;
  }

  // ---------------------------------------------------------------- panel
  function back() {
    var b = el('button', 'back', '← Property overview');
    b.type = 'button';
    b.addEventListener('click', function () { select(null); });
    return b;
  }
  function insRow(it) {
    var b = el('button', 'ins');
    b.type = 'button';
    b.style.setProperty('--c', COLOR[it.el]);
    b.setAttribute('data-el', it.el);
    b.appendChild(el('span', 'id', it.id));
    var t = el('span', 't', it.title);
    if (!it.badge) t.appendChild(el('small', '', 'Not placed on map · text only'));
    b.appendChild(t);
    b.addEventListener('click', function () { select({t: 'i', id: it.id}); });
    return b;
  }
  function list(items) {
    var ul = el('ul');
    items.forEach(function (x) { ul.appendChild(el('li', '', x)); });
    return ul;
  }
  function chip(g) {
    var placed = !!(g.placed && g.key && FEAT[g.key]);
    var c = el('button', 'chip' + (placed ? '' : ' text'));
    c.type = 'button';
    c.appendChild(document.createTextNode(g.label || ''));
    var extra = g.note || '';
    if (!placed) extra = (extra ? extra + ' · ' : '') + 'not placed on map';
    if (extra) c.appendChild(el('small', '', extra));
    if (placed || (g.key && UNPL[g.key])) c.addEventListener('click', function () { select({t: 'f', key: g.key}); });
    return c;
  }
  function renderInsight(it) {
    panel.replaceChildren();
    panel.style.setProperty('--c', COLOR[it.el]);
    panel.appendChild(back());
    var sub = el('div', 'sub', NAMES[it.el] + ' · ' + it.id);
    if (it.confidence) sub.appendChild(el('span', 'conf', it.confidence + ' confidence'));
    panel.appendChild(sub);
    panel.appendChild(el('h2', '', it.title));
    panel.appendChild(el('p', 'take', it.takeaway));
    if (it.support.length) { panel.appendChild(el('h3', '', 'What it rests on')); panel.appendChild(list(it.support)); }
    if (it.recommendations.length) { panel.appendChild(el('h3', '', 'Recommendations')); panel.appendChild(list(it.recommendations)); }
    panel.appendChild(el('h3', '', 'Where on the property'));
    var cs = el('div', 'chips');
    it.geo.forEach(function (g) { cs.appendChild(chip(g)); });
    panel.appendChild(cs);
    if (it.el === 'E') panel.appendChild(el('p', 'meta', NOTES.E));
  }
  function insCard(it) {
    var c = el('div', 'card');
    c.style.setProperty('--c', COLOR[it.el]);
    var hd = el('div', 'hd');
    var pill = el('span', '', it.id); pill.style.cssText = 'background:' + COLOR[it.el] + ';color:#0f0f0e;border-radius:11px;padding:2px 8px;font:700 12px/18px sans-serif';
    hd.appendChild(pill);
    hd.appendChild(el('b', '', it.title));
    hd.addEventListener('click', function () { select({t: 'i', id: it.id}); });
    c.appendChild(hd);
    c.appendChild(el('p', '', it.takeaway));
    if (it.recommendations.length) c.appendChild(list(it.recommendations));
    return c;
  }
  function renderFeature(f) {
    panel.replaceChildren();
    panel.style.setProperty('--c', f.layer === 'assets' ? COLOR.A : f.layer === 'cameras' || f.layer === 'zones' || f.layer === 'access' ? COLOR.S : f.layer === 'fuel' ? COLOR.F : '#C9A96E');
    panel.appendChild(back());
    panel.appendChild(el('div', 'sub', (f.sub || LAYER_NAME[f.layer] || '') + (FEAT[f.key] ? '' : ' · not placed on map')));
    panel.appendChild(el('h2', '', f.label));
    if (f.text) panel.appendChild(el('p', '', f.text));
    var facts = (f.facts || []).slice();
    if (f.reason) facts.push(f.reason);
    if (facts.length) panel.appendChild(list(facts));
    var ins = insightsFor(f.key);
    if (f.layer === 'assets') panel.appendChild(el('p', 'meta', 'Level 1 logs five assets; the Assets takeaways come from what the five show together, so each one lists every takeaway that names its regions.'));
    panel.appendChild(el('h3', '', ins.length ? 'Takeaways that name this (' + ins.length + ')' : 'No takeaway names this directly'));
    ins.forEach(function (it) { panel.appendChild(insCard(it)); });
  }
  function renderOverview() {
    panel.replaceChildren();
    panel.style.setProperty('--c', '#C9A96E');
    panel.appendChild(el('div', 'sub', 'Property at a glance'));
    panel.appendChild(el('h2', '', 'Select a badge, device, asset or region on the image'));
    var c = V.counts || {}, g = el('div', 'counts');
    [[c.cameras, 'Cameras'], [c.zones_placed, 'Alarm devices'], [c.assets_placed, 'Logged assets'],
     [c.insights, 'Takeaways']].forEach(function (r) {
      var d = el('div'); d.appendChild(el('b', '', String(r[0] == null ? 0 : r[0]))); d.appendChild(el('span', '', r[1])); g.appendChild(d);
    });
    panel.appendChild(g);
    ['S', 'A', 'F', 'E'].forEach(function (k) {
      var its = V.insights.filter(function (it) { return it.el === k; });
      if (!its.length) return;
      var h = el('h3', '', NAMES[k]); h.setAttribute('data-el', k); h.style.color = COLOR[k];
      panel.appendChild(h);
      var n = el('p', 'meta', NOTES[k]); n.setAttribute('data-el', k); n.style.cssText = 'margin:0 0 4px;font-size:12.5px';
      panel.appendChild(n);
      its.forEach(function (it) { panel.appendChild(insRow(it)); });
    });
    if ((V.assets || []).length) {
      panel.appendChild(el('h3', '', 'Logged assets (' + V.assets.length + ')'));
      var cs = el('div', 'chips');
      V.assets.forEach(function (a) {
        cs.appendChild(chip({key: a.key, label: a.id + ' · ' + a.title, placed: !!FEAT[a.key]}));
      });
      panel.appendChild(cs);
    }
    panel.appendChild(el('h3', '', 'Not on the map'));
    var named = (V.unplaced || []).filter(function (u) { return !u.group; });
    var groups = {};
    named.forEach(function (u) {
      var k = u.layer === 'zones' ? (u.sub || 'Alarm device') : (u.kind === 'recorder' ? 'Recorder' : (LAYER_NAME[u.layer] || 'Other'));
      (groups[k] = groups[k] || []).push(u);
    });
    Object.keys(groups).sort().forEach(function (k) {
      var d = el('details'), s = el('summary', '', k + ' (' + groups[k].length + ')');
      d.appendChild(s);
      groups[k].forEach(function (u) {
        var r = el('div', 'row', u.label + ((u.refs || []).length ? ' · named in ' + u.refs.join(', ') : ''));
        if (u.reason) r.appendChild(el('small', '', u.reason));
        d.appendChild(r);
      });
      panel.appendChild(d);
    });
    (V.unplaced_groups || []).forEach(function (g2) {
      var p = el('p', 'meta', g2.text);
      p.style.cssText = 'margin:8px 0 0;font-size:13px';
      panel.appendChild(p);
    });
    var texts = [];
    V.insights.forEach(function (it) { it.geo.forEach(function (g2) { if (g2.kind === 'text') texts.push([it, g2]); }); });
    if (texts.length) {
      var d2 = el('details'); d2.appendChild(el('summary', '', 'Locations given in words (' + texts.length + ')'));
      texts.forEach(function (p) {
        var r = el('div', 'row', p[0].id + ' · ' + p[1].label);
        if (p[1].note) r.appendChild(el('small', '', p[1].note));
        d2.appendChild(r);
      });
      panel.appendChild(d2);
    }
    applyFilters();
  }

  // ---------------------------------------------------------------- page
  function render(view, key) {
    V = view;
    (view.features || []).forEach(function (f) { FEAT[f.key] = f; });
    (view.unplaced || []).forEach(function (u) { if (u.key && !FEAT[u.key]) UNPL[u.key] = u; });
    (view.insights || []).forEach(function (it) { INS[it.id] = it; });
    var m = (view.imagery && view.imagery.map) || {};
    W = m.w || 1600; H = m.h || 1200;
    document.getElementById('lot-line').textContent = (view.lot_code ? view.lot_code + ' · ' : '') + (view.lot_label || '');
    document.getElementById('page-label').textContent = (view.label || 'Pass 3') + ' · Property canvas';
    var c = view.counts || {};
    document.getElementById('meta').textContent = 'Nearmap vertical' + (view.imagery && view.imagery.survey_date ? ' · survey ' + view.imagery.survey_date : '') +
      ' · ' + (c.cameras || 0) + ' cameras, ' + (c.zones_placed || 0) + ' alarm devices, ' + (c.assets_placed || 0) + ' logged assets and ' + (c.insights || 0) +
      ' takeaways · camera positions and 90° views are estimates, not measured';
    panel = document.getElementById('panel');
    var stage = document.getElementById('stage');
    var scroller = el('div', 'scroller'), canvas = el('div', 'canvas'), img = el('img');
    img.alt = 'Property vertical image';
    canvas.appendChild(img);
    var built = buildSvg();
    canvas.appendChild(built.svg);
    scroller.appendChild(canvas);
    stage.appendChild(scroller);
    CANVAS = canvas;
    var zoom = 1, zb = el('div', 'zoom');
    function setZoom(z, cx, cy) {
      var vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (cx == null) { cx = (scroller.scrollLeft + vw / 2) / canvas.clientWidth; cy = (scroller.scrollTop + vh / 2) / canvas.clientHeight; }
      zoom = Math.min(6, Math.max(1, z));
      canvas.style.width = (zoom * 100) + '%';
      scroller.scrollLeft = cx * canvas.clientWidth - vw / 2;
      scroller.scrollTop = cy * canvas.clientHeight - vh / 2;
      rescale();
    }
    function fitCore() {
      var xs = [], ys = [];
      (view.features || []).forEach(function (f) {
        if (f.layer !== 'cameras' && f.layer !== 'zones' && f.layer !== 'assets') return;
        f.shapes.forEach(function (sh) { sh.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
      });
      if (!xs.length || !canvas.clientWidth) { setZoom(1, 0.5, 0.5); return; }
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var fx = (x1 - x0) / SCALE * 1.35 || 1, fy = (y1 - y0) / SCALE * 1.35 || 1;
      var h1 = scroller.clientWidth * H / W, vh = scroller.clientHeight || h1;
      var z = Math.min(1 / fx, (vh / h1) / fy);
      setZoom(z, (x0 + x1) / 2 / SCALE, (y0 + y1) / 2 / SCALE);
    }
    [['+', 1.5], ['−', 1 / 1.5], ['⌂', -1], ['⤢', 0]].forEach(function (z) {
      var b = el('button', '', z[0]); b.type = 'button';
      b.setAttribute('aria-label', z[1] > 0 ? (z[1] > 1 ? 'Zoom in' : 'Zoom out') : z[1] < 0 ? 'Fit the house and devices' : 'Show the whole parcel');
      b.title = b.getAttribute('aria-label');
      b.addEventListener('click', function () {
        if (z[1] > 0) setZoom(zoom * z[1]); else if (z[1] < 0) fitCore(); else setZoom(1, 0.5, 0.5);
      });
      zb.appendChild(b);
    });
    FOCUS = function (keys) {
      var xs = [], ys = [];
      keys.forEach(function (k) {
        var f = FEAT[k];
        if (f) f.shapes.forEach(function (sh) { sh.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
        else if (INS[k] && INS[k].badge) { xs.push(INS[k].badge[0]); ys.push(INS[k].badge[1]); }
      });
      if (!xs.length || !canvas.clientWidth) return;
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var vw = scroller.clientWidth, vh = scroller.clientHeight, cw = canvas.clientWidth, ch = canvas.clientHeight;
      var need = Math.max((x1 - x0) / SCALE * cw / (vw * 0.8), (y1 - y0) / SCALE * ch / (vh * 0.8));
      var z = need > 1 ? zoom / need : zoom;
      setZoom(z, (x0 + x1) / 2 / SCALE, (y0 + y1) / 2 / SCALE);
    };
    global.addEventListener('resize', rescale);
    img.addEventListener('load', function () { fitCore(); });
    stage.appendChild(zb);
    var lg = el('div', 'legend');
    [['circle', '#5B8DC9', 'Camera'], ['cone', '#5B8DC9', 'Estimated 90° view (not measured)'], ['dia', '#e07a6e', 'Door'], ['dia', '#e0a36e', 'Overhead door'],
     ['dia', '#c78be0', 'Motion'], ['dia', '#ffcf4d', 'Smoke / CO'], ['tri', '#8fd3c7', 'Access point'], ['badge', '#C9A96E', 'Takeaway']].forEach(function (r) {
      var s = el('span'), ic = svgEl('svg', {viewBox: '0 0 14 14'});
      if (r[0] === 'circle' || r[0] === 'badge') ic.appendChild(svgEl('circle', {cx: 7, cy: 7, r: r[0] === 'badge' ? 6.5 : 5, fill: r[1]}));
      else if (r[0] === 'cone') ic.appendChild(svgEl('polygon', {points: '2,12 7,2 12,12', fill: 'rgba(91,141,201,.35)', stroke: r[1], 'stroke-width': 1}));
      else if (r[0] === 'tri') ic.appendChild(svgEl('polygon', {points: '7,1 13,12 1,12', fill: r[1]}));
      else ic.appendChild(svgEl('polygon', {points: '7,1 13,7 7,13 1,7', fill: r[1]}));
      s.appendChild(ic); s.appendChild(document.createTextNode(r[2])); lg.appendChild(s);
    });
    stage.appendChild(lg);
    var els = document.getElementById('els');
    ['S', 'A', 'F', 'E'].forEach(function (k) {
      var b = el('button', 'tg on'); b.type = 'button'; b.id = 'el-' + k;
      b.style.setProperty('--c', COLOR[k]);
      b.appendChild(el('i')); b.appendChild(document.createTextNode(NAMES[k]));
      b.setAttribute('aria-pressed', 'true');
      b.addEventListener('click', function () {
        ELON[k] = !ELON[k]; b.classList.toggle('on', ELON[k]); b.setAttribute('aria-pressed', String(ELON[k])); applyFilters();
      });
      els.appendChild(b);
    });
    var lays = document.getElementById('layers');
    LAYERS.forEach(function (L) {
      var on = L[3], gnode = built.groups[L[0]];
      if (gnode) gnode.classList.toggle('on', on);
      var b = el('button', 'tg' + (on ? ' on' : '')); b.type = 'button'; b.id = 'ly-' + L[0];
      b.style.setProperty('--c', L[2]);
      b.appendChild(el('i')); b.appendChild(document.createTextNode(L[1]));
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', function () {
        var now = !b.classList.contains('on');
        b.classList.toggle('on', now); b.setAttribute('aria-pressed', String(now));
        if (gnode) gnode.classList.toggle('on', now);
      });
      lays.appendChild(b);
    });
    if (m.bin) {
      loadImage(key, m.bin).then(function (url) {
        if (url) img.src = url; else stage.replaceChildren(el('p', 'empty', 'Image did not open.'));
      });
    } else {
      stage.replaceChildren(el('p', 'empty', 'No Lane 1 vertical image for this lot.'));
    }
    document.getElementById('foot').textContent = 'SAFE · Security (including access and emergency response), Assets, Fire, Environment (observations only) · Pass 3 property canvas';
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') select(null); });
    renderOverview();
    if (view.label) document.title = 'SAFE · ' + view.label;
    document.getElementById('lock').hidden = true;
    document.getElementById('app').classList.add('show');
  }
  async function openWith(key) {
    var response = await fetch(withBuild(DATA), {cache: 'no-store'});
    if (!response.ok) throw new Error('open');
    var plain = await decryptBuf(key, await response.arrayBuffer());
    render(JSON.parse(new TextDecoder().decode(plain)), key);
  }
  async function unlockFromSession() {
    var raw = readStored();
    if (!raw) return false;
    try { var key = await importRaw(raw); await verify(key); await openWith(key); return true; } catch (e) { return false; }
  }
  function showError(err, message) { if (err) err.textContent = message; }
  function bind() {
    var form = document.getElementById('lockform'), pw = document.getElementById('pw');
    var btn = document.getElementById('unl'), err = document.getElementById('err');
    if (!form) return;
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      showError(err, '');
      if (btn) { btn.disabled = true; btn.textContent = 'Unlocking…'; }
      try {
        var key = await derive(pw ? pw.value : '');
        await verify(key);
        if (!readStored()) writeStored(tob64(new Uint8Array(await crypto.subtle.exportKey('raw', key))));
        if (pw) pw.value = '';
        await openWith(key);
      } catch (e) {
        showError(err, e && e.message === 'open' ? 'Could not open this page.' : 'That passphrase did not work.');
        if (btn) { btn.disabled = false; btn.textContent = 'Unlock'; }
      }
    });
  }
  async function boot() {
    if (!global.crypto || !crypto.subtle || !SALT || !CHECK || !LOT) {
      showError(document.getElementById('err'), 'Could not open this page.');
      return;
    }
    if (await unlockFromSession()) return;
    bind();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
