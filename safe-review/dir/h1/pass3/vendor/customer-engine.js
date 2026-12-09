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
    ['bld', 'Buildings and roof', '#e8d9b0', false],
    ['surf', 'Hard surface', '#b8b0a0', false],
    ['ground', 'Natural ground', '#c9a96e', false],
    ['canopy', 'Tree canopy', '#6B9A6B', false],
    ['fuel', 'Fuel bands', '#D9824A', false],
    ['parcel', 'Parcel line', '#f2e3b0', true]
  ];
  var ZONE_COLOR = {door: '#e07a6e', overhead_door: '#e0a36e', motion: '#c78be0', smoke: '#ffcf4d', co: '#ffcf4d'};
  var LAYER_NAME = {cameras: 'Camera', zones: 'Alarm device', assets: 'Logged asset', regions: 'Region',
    access: 'Access', fuel: 'Fuel bands', bld: 'Building and roof', surf: 'Hard surface', ground: 'Natural ground', canopy: 'Tree canopy', refs: 'Location'};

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

  // A camera's saved still (customer views only): encrypted under d/ like the image. Never a live feed.
  async function loadStill(key, name) {
    if (!/^still-\d{2}\.bin$/.test(String(name || ''))) return null;
    try {
      var r = await fetch(withBuild((CFG.data_base || 'd/') + name), {cache: 'no-store'});
      if (!r.ok) return null;
      var plain = await decryptBuf(key, await r.arrayBuffer());
      return URL.createObjectURL(new Blob([plain], {type: 'image/jpeg'}));
    } catch (e) { return null; }
  }
  var STILL_URLS = {};

  // ---------------------------------------------------------------- state
  var V = null, W = 1600, H = 1200, PX = function (v) { return v * W / SCALE; }, PY = function (v) { return v * H / SCALE; };
  var FEAT = {}, NODES = {}, BADGES = {}, INS = {}, UNPL = {};
  var ELON = {S: true, A: true, F: true, E: true};
  var SEL = null;
  var panel = null, svg = null, tieLayer = null, MK = [], POLY = [], CANVAS = null, FOCUS = null;
  var viewScale = 1, placeOverlay = function () {};
  // Pages built on this canvas (the customer views) register window.SAFE_PASS3_EXT before this script
  // runs. Without it nothing below changes: every hook is skipped and the page renders as before.
  function ext() { return global.SAFE_PASS3_EXT || null; }
  var GROUPS = {}, DRAGGED = false, API = null;
  // A canvas click offered to the extension first, as image fractions (0..SCALE). True when it took it.
  function extClick(ev) {
    var x = ext();
    if (!x || !x.canvasClick || !CANVAS) return false;
    var r = CANVAS.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return !!x.canvasClick({
      x: Math.max(0, Math.min(SCALE, Math.round((ev.clientX - r.left) / r.width * SCALE))),
      y: Math.max(0, Math.min(SCALE, Math.round((ev.clientY - r.top) / r.height * SCALE))),
      dragged: DRAGGED
    });
  }
  function rescale() { placeOverlay(); }

  function insightsFor(key) {
    var f = FEAT[key] || UNPL[key];
    return f ? (f.refs || []).map(function (id) { return INS[id]; }).filter(Boolean) : [];
  }
  function markerFor(f, sh) {
    var g = svgEl('g');
    if (f.layer === 'cameras') {
      if (f.kind === 'recorder') {
        g.appendChild(svgEl('rect', {x: -7, y: -7, width: 14, height: 14, fill: '#9aa3ad', 'class': 'mk'}));
      } else {
        if (typeof f.heading === 'number') {
          var a = (f.heading - 90) * Math.PI / 180;
          g.appendChild(svgEl('line', {x1: 0, y1: 0, x2: 20 * Math.cos(a), y2: 20 * Math.sin(a), stroke: '#5B8DC9', 'stroke-width': 3}));
        }
        g.appendChild(svgEl('circle', {cx: 0, cy: 0, r: 9, fill: '#5B8DC9', 'class': 'mk'}));
        g.appendChild(svgEl('circle', {cx: 0, cy: 0, r: 3.2, fill: '#0f0f0e'}));
      }
    } else if (f.layer === 'zones') {
      var c = ZONE_COLOR[f.kind] || '#e07a6e', z = 7;
      g.appendChild(svgEl('polygon', {points: [0, -z, z, 0, 0, z, -z, 0].join(' '), fill: c, 'class': 'mk'}));
    } else if (f.layer === 'access') {
      g.appendChild(svgEl('polygon', {points: [0, -11, 9, 7, -9, 7].join(' '), fill: '#8fd3c7', 'class': 'mk'}));
    } else {
      g.appendChild(svgEl('circle', {cx: 0, cy: 0, r: 7, fill: '#fff', 'class': 'mk'}));
    }
    MK.push({node: g, x: sh.pts[0][0], y: sh.pts[0][1]});
    return g;
  }
  function drawShape(f, sh) {
    if (sh.t === 'pt') return markerFor(f, sh);
    var node = svgEl(sh.t === 'poly' ? 'polygon' : 'polyline', {points: ''});
    if (f.layer === 'cameras') node.setAttribute('class', 'cone');
    node._pts = sh.pts;
    POLY.push(node);
    return node;
  }
  function addFeature(f) {
    var g = svgEl('g', {'class': 'ft'});
    var t = svgEl('title');
    t.textContent = (LAYER_NAME[f.layer] || '') + ' · ' + f.label + ((f.refs || []).length ? ' · ' + f.refs.join(', ') : '');
    g.appendChild(t);
    f.shapes.forEach(function (sh) { g.appendChild(drawShape(f, sh)); });
    g.addEventListener('click', function (ev) { ev.stopPropagation(); if (extClick(ev)) return; select({t: 'f', key: f.key}); });
    (GROUPS[f.layer] || GROUPS.refs).appendChild(g);
    NODES[f.key] = g;
    return g;
  }
  function removeFeature(key) {
    var g = NODES[key];
    if (!g) return;
    MK = MK.filter(function (m) { return !g.contains(m.node); });
    POLY = POLY.filter(function (n) { return n !== g && !g.contains(n); });
    if (g.parentNode) g.parentNode.removeChild(g);
    delete NODES[key];
    delete FEAT[key];
  }
  function buildSvg() {
    // Pins, labels, cones and outlines live in this overlay, not in the scaled image, so they stay
    // sharp when the owner zooms. Positions are updated from image coordinates on every pan and zoom.
    if (!document.getElementById('base-layer-css')) {
      var st = document.createElement('style'); st.id = 'base-layer-css';
      st.textContent = 'svg .bld polygon{fill:rgba(232,217,176,.14);stroke:#e8d9b0;stroke-width:1.5}svg .surf polygon{fill:none;stroke:#b8b0a0;stroke-width:1.4}svg .ground polygon{fill:none;stroke:#c9a96e;stroke-width:1.3;stroke-dasharray:3 4}svg .canopy polygon{fill:rgba(107,154,107,.22);stroke:#6B9A6B;stroke-width:1.2}';
      document.head.appendChild(st);
    }
    svg = svgEl('svg', {'class': 'overlay'});
    svg.setAttribute('preserveAspectRatio', 'none');
    MK = []; POLY = [];
    var groups = {};
    ['ground', 'surf', 'canopy', 'bld', 'fuel', 'regions', 'assets', 'parcel', 'refs', 'access', 'zones', 'cameras'].forEach(function (k) {
      groups[k] = svgEl('g', {'class': 'L ' + k});
      svg.appendChild(groups[k]);
    });
    groups.refs.classList.add('on');
    (V.imagery && V.imagery.parcel || []).forEach(function (sh) {
      var pl = svgEl('polyline', {points: ''});
      pl._pts = sh.pts;
      POLY.push(pl);
      groups.parcel.appendChild(pl);
    });
    GROUPS = groups;
    V.features.forEach(addFeature);
    tieLayer = svgEl('g');
    svg.appendChild(tieLayer);
    var bl = svgEl('g', {'class': 'badges'});
    V.insights.forEach(function (it) {
      if (!it.badge) return;
      var g = svgEl('g', {'class': 'badge'});
      var t = svgEl('title'); t.textContent = it.id + ' · ' + it.title; g.appendChild(t);
      g.appendChild(svgEl('circle', {cx: 0, cy: 0, r: 15, fill: COLOR[it.el]}));
      var label = svgEl('text', {x: 0, y: 0}); label.textContent = it.id; g.appendChild(label);
      g.addEventListener('click', function (ev) { ev.stopPropagation(); if (extClick(ev)) return; select({t: 'i', id: it.id}); });
      MK.push({node: g, x: it.badge[0], y: it.badge[1]});
      bl.appendChild(g);
      BADGES[it.id] = g;
    });
    svg.appendChild(bl);
    return {svg: svg, groups: groups};
  }
  function applyFilters() {
    Object.keys(BADGES).forEach(function (id) { BADGES[id].classList.toggle('off', !ELON[INS[id].el]); });
    document.querySelectorAll('[data-el]').forEach(function (n) { n.hidden = !ELON[n.getAttribute('data-el')]; });
  }
  var LYON = {}, LAYER_NODES = {}, CONTEXT_LAYER = {parcel: true};
  function allFiltersOn() { return 'SAFE'.split('').every(function (k) { return ELON[k]; }); }
  function syncFilterButtons() {
    var all = allFiltersOn();
    var allBtn = document.getElementById('el-all');
    if (allBtn) {
      allBtn.classList.toggle('on', all);
      allBtn.classList.remove('solo');
      allBtn.setAttribute('aria-pressed', String(all));
    }
    'SAFE'.split('').forEach(function (k) {
      var b = document.getElementById('el-' + k);
      if (!b) return;
      var on = !!ELON[k];
      b.classList.toggle('on', on);
      b.classList.toggle('solo', on && !all);
      b.setAttribute('aria-pressed', String(on));
    });
    applyFilters();
  }
  function setAllFilters() {
    'SAFE'.split('').forEach(function (k) { ELON[k] = true; });
    syncFilterButtons();
  }
  function clickFilter(k) {
    if (ELON[k] && !allFiltersOn()) { setAllFilters(); return; }
    'SAFE'.split('').forEach(function (x) { ELON[x] = x === k; });
    syncFilterButtons();
  }
  function allLayersOn() { return LAYERS.every(function (L) { return LYON[L[0]]; }); }
  function applyLayers() {
    LAYERS.forEach(function (L) {
      var g = LAYER_NODES[L[0]];
      if (g) g.classList.toggle('on', !!LYON[L[0]]);
    });
  }
  function isLayerSolo(id) {
    if (!LYON[id] || allLayersOn()) return false;
    return LAYERS.every(function (L) {
      if (L[0] === id) return true;
      if (CONTEXT_LAYER[L[0]] && id !== 'parcel') return true;
      return !LYON[L[0]];
    });
  }
  function syncLayerButtons() {
    var all = allLayersOn();
    var allBtn = document.getElementById('ly-all');
    if (allBtn) {
      allBtn.classList.toggle('on', all);
      allBtn.classList.remove('solo');
      allBtn.setAttribute('aria-pressed', String(all));
    }
    LAYERS.forEach(function (L) {
      var b = document.getElementById('ly-' + L[0]);
      if (!b) return;
      var on = !!LYON[L[0]];
      b.classList.toggle('on', on);
      b.classList.toggle('solo', on && isLayerSolo(L[0]));
      b.setAttribute('aria-pressed', String(on));
    });
    applyLayers();
  }
  function setAllLayers() {
    LAYERS.forEach(function (L) { LYON[L[0]] = true; });
    syncLayerButtons();
  }
  function clickLayer(id) {
    if (isLayerSolo(id)) { setAllLayers(); return; }
    LAYERS.forEach(function (L) {
      if (L[0] === id) LYON[L[0]] = true;
      else if (CONTEXT_LAYER[L[0]] && id !== 'parcel') LYON[L[0]] = true;
      else LYON[L[0]] = false;
    });
    syncLayerButtons();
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
    return [x / pts.length, y / pts.length];
  }
  function tie(it, key) {
    if (!it.badge) return;
    var c = center(key);
    if (!c) return;
    var ln = svgEl('line', {'class': 'tie'});
    ln._p = {x1: it.badge[0], y1: it.badge[1], x2: c[0], y2: c[1]};
    tieLayer.appendChild(ln);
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
    placeOverlay();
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
    var x = ext();
    if (x && x.insight && x.insight(it) !== false) return;
    panel.replaceChildren();
    panel.style.setProperty('--c', COLOR[it.el]);
    panel.appendChild(back());
    var sub = el('div', 'sub', NAMES[it.el] + ' · ' + it.id);
    if (it.confidence) sub.appendChild(el('span', 'conf', it.confidence + ' confidence'));
    panel.appendChild(sub);
    panel.appendChild(el('h2', '', it.title));
    panel.appendChild(el('p', 'take', it.takeaway));
    if ((it.followup || '').trim()) panel.appendChild(el('p', 'follow', it.followup.trim()));
    if (it.support.length) {
      var rests = el('details', 'rests');
      rests.appendChild(el('summary', '', 'What it rests on'));
      rests.appendChild(list(it.support));
      panel.appendChild(rests);
    }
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
    if ((it.followup || '').trim()) c.appendChild(el('p', 'follow', it.followup.trim()));
    if (it.recommendations.length) c.appendChild(list(it.recommendations));
    return c;
  }
  function renderFeature(f) {
    var x = ext();
    if (x && x.feature && x.feature(f) !== false) return;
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
    var x = ext();
    if (x && x.overview && x.overview() !== false) { applyFilters(); return; }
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


  // ---------------------------------------------------------------- 3D (existing lot mesh only; no pins, outlines or cones)
  var MODE = '2d', VIEW3 = null, VIEW3_KEY = null, STAGE = null, SCROLLER2 = null, SCROLLER3 = null, VIEW3_ERR = '';
  function hasMesh() {
    return !!(V && V.mesh && /^model3d-[a-z0-9-]+\.bin$/.test(String(V.mesh.bin || '')));
  }
  // ---------------------------------------------------------------- Map (a standard street map, no pins or overlays)
  // The customer pages only. The property's centre and the map key sit in their own encrypted file under d/,
  // opened with the same key as the report, so none of them is in the page's code or markup (the map code's address is in that file too). Nothing is drawn on
  // the map: no marker, outline, region or layer.
  var SCROLLERM = null, MAPV = null;
  function hasMapView() { return !!(ext() && V && V.map && typeof V.map === 'object'); }
  async function loadMapConfig(key, name) {
    if (!/^map-view\.bin$/.test(String(name || ''))) return null;
    try {
      var r = await fetch(withBuild((CFG.data_base || 'd/') + name), {cache: 'no-store'});
      if (!r.ok) return null;
      return JSON.parse(new TextDecoder().decode(await decryptBuf(key, await r.arrayBuffer())));
    } catch (e) { return null; }
  }
  function mapNote(title, text) {
    var box = el('div', 'cx-mapnote');
    box.appendChild(el('b', '', title));
    box.appendChild(el('span', '', text));
    SCROLLERM.replaceChildren(box);
  }
  function loadGoogle(src, k) {
    return new Promise(function (resolve, reject) {
      if (global.google && global.google.maps && global.google.maps.Map) { resolve(); return; }
      global.__safeMapReady = function () { resolve(); };
      global.gm_authFailure = function () { if (MAPV) MAPV.error = 'auth'; reject(new Error('auth')); };
      var s = document.createElement('script');
      s.src = src + '?key=' + encodeURIComponent(k) + '&v=weekly&callback=__safeMapReady';
      s.async = true;
      s.onerror = function () { reject(new Error('load')); };
      document.head.appendChild(s);
    });
  }
  function ensureMap() {
    if (!SCROLLERM || MAPV) return;
    MAPV = {ready: false, error: '', configured: !!(V.map && V.map.bin)};
    if (!MAPV.configured) {
      MAPV.error = 'not-configured';
      mapNote('Map not configured', 'The street map is not set up for this page yet. The 2D image and the 3D model still work.');
      return;
    }
    SCROLLERM.appendChild(el('div', 'view3d-wait', 'Opening the map…'));
    loadMapConfig(VIEW3_KEY, V.map.bin).then(function (cfg) {
      if (!cfg || !cfg.key || !cfg.src || !cfg.center) throw new Error('config');
      return loadGoogle(cfg.src, cfg.key).then(function () { return cfg; });
    }).then(function (cfg) {
      var g = global.google.maps, host = el('div', 'gmap');
      SCROLLERM.replaceChildren(host);
      var map = new g.Map(host, {
        center: {lat: cfg.center.lat, lng: cfg.center.lng}, zoom: cfg.zoom || 18, mapTypeId: 'roadmap',
        mapTypeControl: true, mapTypeControlOptions: {position: g.ControlPosition.TOP_CENTER}, zoomControl: true, streetViewControl: false, fullscreenControl: false, rotateControl: false, clickableIcons: false,
        gestureHandling: 'greedy', keyboardShortcuts: true
      });
      if (cfg.bounds) map.fitBounds({north: cfg.bounds.north, south: cfg.bounds.south, east: cfg.bounds.east, west: cfg.bounds.west}, 0);
      MAPV.map = map; MAPV.host = host; MAPV.cfg = cfg; MAPV.ready = true;
    }).catch(function (err) {
      MAPV.error = err && err.message === 'auth' ? 'auth' : 'load';
      mapNote('The map could not load', 'Check your connection and try again. The 2D image and the 3D model still work.');
    });
  }
  function whenMapReady(cb) {
    ensureMap();
    if (MAPV && MAPV.ready && MAPV.map) { cb(MAPV.map); return; }
    if (!MAPV || !MAPV.configured) { cb(null); return; }
    var n = 0, t = setInterval(function () {
      n += 1;
      if (MAPV && MAPV.ready && MAPV.map) { clearInterval(t); cb(MAPV.map); }
      else if ((MAPV && MAPV.error) || n > 80) { clearInterval(t); cb(null); }
    }, 100);
  }
  // Owner photo geotag -> image fractions on the 2D image. Uses the bounds in the encrypted map file and
  // the crop box in the payload. Returns null when either is missing or the point is off the image.
  var GEOCFG = null;
  function geoFrac(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number' || !V || !V.map || !V.map.bin || !VIEW3_KEY) return Promise.resolve(null);
    GEOCFG = GEOCFG || loadMapConfig(VIEW3_KEY, V.map.bin);
    return GEOCFG.then(function (cfg) {
      var b = cfg && cfg.bounds, c = (V.imagery && V.imagery.crop) || [0, 0, SCALE, SCALE];
      if (!b || !(b.east > b.west) || !(b.north > b.south) || !(c[2] > c[0]) || !(c[3] > c[1])) return null;
      var fx = (lng - b.west) / (b.east - b.west) * SCALE, fy = (b.north - lat) / (b.north - b.south) * SCALE;
      var x = (fx - c[0]) * SCALE / (c[2] - c[0]), y = (fy - c[1]) * SCALE / (c[3] - c[1]);
      if (!(x >= 0 && x <= SCALE && y >= 0 && y <= SCALE)) return null;
      return [Math.round(x), Math.round(y)];
    }, function () { return null; });
  }
  function hydrantFromConfig() {
    var h = MAPV && MAPV.cfg && MAPV.cfg.hydrant;
    if (h && h.lat != null && h.lng != null) return h;
    return null;
  }
  function hasHydrant() {
    if (hydrantFromConfig()) return true;
    return !!(V && V.has_hydrant);
  }
  function showHydrantPin() {
    if (!hasHydrant()) return false;
    setMode('map');
    whenMapReady(function (map) {
      var h = hydrantFromConfig(), g, pos, title;
      if (!h || !map || !global.google || !google.maps) return;
      g = google.maps;
      pos = {lat: h.lat, lng: h.lng};
      title = h.label || 'Nearest recorded hydrant';
      if (MAPV.hydrantMarker) MAPV.hydrantMarker.setMap(null);
      MAPV.hydrantMarker = new g.Marker({position: pos, map: map, title: title});
      if (map.panTo) map.panTo(pos);
      if (map.getZoom == null || map.getZoom() < 16) map.setZoom(17);
      MAPV.hydrantOn = true;
    });
    return true;
  }
  function clearHydrantPin() {
    if (MAPV && MAPV.hydrantMarker) {
      MAPV.hydrantMarker.setMap(null);
      MAPV.hydrantMarker = null;
    }
    if (MAPV) MAPV.hydrantOn = false;
  }
    function meshFrameFix(THREE, root, extras) {
    var ex = extras || {};
    if (ex.offset_utm10n) return ex;
    var box = new THREE.Box3().setFromObject(root);
    return {center_local_xyz: [0, 0, 0], z_top: box.max.z + 20, z_ground: box.min.z};
  }
  function meshExtent() {
    if (!VIEW3 || !VIEW3.root) return {cx: 0, cy: 0, z: 0, span: 80};
    var box = VIEW3.box || new VIEW3.THREE.Box3().setFromObject(VIEW3.root);
    VIEW3.box = box;
    var c = box.getCenter(new VIEW3.THREE.Vector3());
    var size = box.getSize(new VIEW3.THREE.Vector3());
    return {cx: c.x, cy: c.y, z: c.z, span: Math.max(40, Math.max(size.x, size.y, size.z))};
  }
  function reset3D(top) {
    if (!VIEW3) return;
    var e = meshExtent();
    var cx = e.cx, cy = e.cy, z = e.z, span = e.span;
    VIEW3.controls.target.set(cx, cy, z);
    if (top) {
      VIEW3.cam.up.set(0, 1, 0);
      VIEW3.cam.position.set(cx, cy - 0.2, z + Math.max(80, span * 1.6));
    } else {
      VIEW3.cam.up.set(0, 0, 1);
      var d = Math.max(40, span * 1.4);
      VIEW3.cam.position.set(cx, cy - d * 0.85, z + d * 0.55);
    }
    VIEW3.controls.minDistance = 8;
    VIEW3.controls.maxDistance = Math.max(400, span * 8);
    VIEW3.cam.lookAt(cx, cy, z);
    VIEW3.controls.update();
  }
  function resize3D() {
    if (!VIEW3 || !SCROLLER3) return;
    var w = SCROLLER3.clientWidth, h = Math.max(1, SCROLLER3.clientHeight);
    if (!w) return;
    VIEW3.cam.aspect = w / h;
    VIEW3.cam.updateProjectionMatrix();
    VIEW3.renderer.setSize(w, h);
  }
  async function loadMeshBuf(key, name) {
    if (!/^model3d-[a-z0-9-]+\.bin$/.test(String(name || ''))) return null;
    var r = await fetch(withBuild((CFG.data_base || 'd/') + name), {cache: 'no-store'});
    if (!r.ok) return null;
    return decryptBuf(key, await r.arrayBuffer());
  }
  async function ensure3D() {
    if (VIEW3 && VIEW3.ready) { resize3D(); reset3D(false); return; }
    if (!hasMesh() || !SCROLLER3) return;
    var wait = el('div', 'view3d-wait', 'Loading the 3D model…');
    SCROLLER3.appendChild(wait);
    if (!global.SafeThree) {
      VIEW3_ERR = 'library'; wait.textContent = 'The 3D library did not load.';
      return;
    }
    try {
      var {THREE, OrbitControls, GLTFLoader} = global.SafeThree;
      var buf = await loadMeshBuf(VIEW3_KEY, V.mesh.bin);
      if (!buf) { VIEW3_ERR = 'decrypt'; wait.textContent = 'The 3D model did not open.'; return; }
      var host = SCROLLER3;
      var w = host.clientWidth || 800, h = Math.max(1, host.clientHeight || 600);
      var scene = new THREE.Scene();
      scene.background = new THREE.Color(0x101412);
      var cam = new THREE.PerspectiveCamera(50, w / h, 0.4, 4000);
      cam.up.set(0, 0, 1);
      var renderer = new THREE.WebGLRenderer({antialias: true});
      renderer.setPixelRatio(Math.min(2, global.devicePixelRatio || 1));
      renderer.setSize(w, h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      host.appendChild(renderer.domElement);
      var controls = new OrbitControls(cam, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.screenSpacePanning = true;
      controls.maxPolarAngle = Math.PI * 0.49;
      scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x3d3428, 0.85));
      var sun = new THREE.DirectionalLight(0xfff3e0, 1.05);
      sun.position.set(120, -80, 180);
      scene.add(sun, new THREE.AmbientLight(0xffffff, 0.28));
      var ab = buf instanceof ArrayBuffer ? buf
        : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      var url = URL.createObjectURL(new Blob([ab], {type: 'model/gltf-binary'}));
      var gltf;
      try {
        gltf = await new Promise(function (res, rej) { new GLTFLoader().load(url, res, undefined, rej); });
      } finally {
        URL.revokeObjectURL(url);
      }
      var root = gltf.scene;
      scene.add(root);
      var extras = (gltf.parser && gltf.parser.json.meshes && gltf.parser.json.meshes[0] && gltf.parser.json.meshes[0].extras) || {};
      extras = meshFrameFix(THREE, root, extras);
      var box = new THREE.Box3().setFromObject(root);
      if (extras.z_top == null) extras.z_top = box.max.z + 20;
      if (extras.z_ground == null) extras.z_ground = box.min.z;
      root.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        if (o.geometry && !o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals();
        // Keep the loader materials (unlit + KHR_texture_transform). Replacing them
        // drops the atlas transform and the mesh renders untextured.
        [].concat(o.material).forEach(function (m) {
          if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        });
      });
      VIEW3 = {THREE: THREE, scene: scene, cam: cam, renderer: renderer, controls: controls, root: root, extras: extras, box: box, ready: true};
      if (wait.parentNode) wait.remove();
      reset3D(false);
      resize3D();
      if (!VIEW3.loop) {
        VIEW3.loop = function () {
          if (MODE === '3d' && VIEW3 && VIEW3.ready) {
            VIEW3.controls.update();
            VIEW3.renderer.render(VIEW3.scene, VIEW3.cam);
          }
          requestAnimationFrame(VIEW3.loop);
        };
        requestAnimationFrame(VIEW3.loop);
      }
    } catch (err) {
      VIEW3_ERR = (err && err.message) ? String(err.message) : 'load';
      wait.textContent = 'Could not load the 3D model.';
    }
  }
  function setMode(next) {
    if (next === MODE) return;
    if (next === '3d' && !hasMesh()) return;
    if (next === 'map' && !hasMapView()) return;
    MODE = next;
    ['3d', '2d', 'map'].forEach(function (m) {
      if (STAGE) STAGE.classList.toggle('mode-' + m, MODE === m);
      var app = document.getElementById('app');
      if (app) app.classList.toggle('mode-' + m, MODE === m);
    });
    var els = document.getElementById('els'), lays = document.getElementById('layers');
    if (els) els.hidden = MODE !== '2d';
    if (lays) lays.hidden = MODE !== '2d';
    if (SCROLLER2) SCROLLER2.hidden = MODE !== '2d';
    if (SCROLLER3) SCROLLER3.hidden = MODE !== '3d';
    if (SCROLLERM) SCROLLERM.hidden = MODE !== 'map';
    [['view-2d', '2d'], ['view-3d', '3d'], ['view-map', 'map']].forEach(function (row) {
      var b = document.getElementById(row[0]);
      if (!b) return;
      b.classList.toggle('on', MODE === row[1]); b.classList.toggle('solo', MODE === row[1]); b.setAttribute('aria-pressed', String(MODE === row[1]));
    });
    if (MODE === '3d') ensure3D();
    if (MODE === 'map') ensureMap();
  }
  function wireModeToggle() {
    var box = document.getElementById('modes');
    if (!box || !(hasMesh() || hasMapView())) return;
    box.hidden = false;
    [['view-2d', '2D', '2d'], ['view-3d', '3D', '3d'], ['view-map', 'Map', 'map']].filter(function (row) {
      return row[2] === '2d' || (row[2] === '3d' ? hasMesh() : hasMapView());
    }).forEach(function (row) {
      var b = el('button', 'tg' + (row[2] === '2d' ? ' on solo' : ''));
      b.type = 'button'; b.id = row[0];
      b.appendChild(document.createTextNode(row[1]));
      b.setAttribute('aria-pressed', row[2] === '2d' ? 'true' : 'false');
      b.setAttribute('aria-label', row[2] === 'map' ? 'Street map view' : row[1] + ' view');
      b.addEventListener('click', function () { setMode(row[2]); });
      box.appendChild(b);
    });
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
    var shown = (function () {
      var h = document.querySelector('#lock h1');
      var text = h && h.textContent && h.textContent.trim();
      return text || view.label || 'Lane 3 · Property Canvas';
    })();
    document.getElementById('page-label').textContent = shown;
    var c = view.counts || {};
    document.getElementById('meta').textContent = 'Aerial imagery · vertical' + (view.imagery && view.imagery.survey_date ? ' · survey ' + view.imagery.survey_date : '') +
      ' · ' + (c.cameras || 0) + ' cameras, ' + (c.zones_placed || 0) + ' alarm devices, ' + (c.assets_placed || 0) + ' logged assets and ' + (c.insights || 0) +
      ' takeaways · camera positions and 90° views are estimates, not measured';
    panel = document.getElementById('panel');
    var stage = document.getElementById('stage');
    STAGE = stage;
    stage.classList.add('mode-2d');
    var scroller = el('div', 'scroller'); scroller.id = 'view2d';
    var canvas = el('div', 'canvas'), img = el('img');
    img.alt = 'Property vertical image';
    canvas.appendChild(img);
    var built = buildSvg();
    scroller.appendChild(canvas);
    scroller.appendChild(built.svg);
    stage.appendChild(scroller);
    SCROLLER2 = scroller;
    var scroller3 = el('div', 'scroller view3d');
    scroller3.id = 'view3d';
    scroller3.hidden = true;
    scroller3.setAttribute('aria-label', '3D property model');
    stage.appendChild(scroller3);
    SCROLLER3 = scroller3;
    // the 3D drawing follows its box whenever the box changes (a panel opening or closing, a phone turning)
    if (global.ResizeObserver) new ResizeObserver(function () { if (MODE === '3d') resize3D(); }).observe(scroller3);
    if (hasMapView()) {
      var scrollerM = el('div', 'scroller viewmap');
      scrollerM.id = 'viewmap'; scrollerM.hidden = true;
      scrollerM.setAttribute('aria-label', 'Street map');
      stage.appendChild(scrollerM);
      SCROLLERM = scrollerM;
    }
    CANVAS = canvas;
    VIEW3_KEY = key;
    var tx = 0, ty = 0, mode = 'core', dragging = false, px = 0, py = 0, didDrag = false;
    var zb = el('div', 'zoom');
    function nat() { return {w: img.naturalWidth || W, h: img.naturalHeight || H}; }
    placeOverlay = function () {
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!svg || !n.w || !vw) return;
      svg.setAttribute('viewBox', '0 0 ' + vw + ' ' + vh);
      svg.setAttribute('width', String(vw));
      svg.setAttribute('height', String(vh));
      function sx(x) { return tx + x / SCALE * n.w * viewScale; }
      function sy(y) { return ty + y / SCALE * n.h * viewScale; }
      MK.forEach(function (m) {
        m.node.setAttribute('transform', 'translate(' + Math.round(sx(m.x)) + ' ' + Math.round(sy(m.y)) + ')');
      });
      POLY.forEach(function (node) {
        var pts = (node._pts || []).map(function (p) { return sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1); }).join(' ');
        node.setAttribute('points', pts);
      });
      if (tieLayer) {
        Array.prototype.forEach.call(tieLayer.querySelectorAll('line.tie'), function (ln) {
          var p = ln._p;
          if (!p) return;
          ln.setAttribute('x1', sx(p.x1)); ln.setAttribute('y1', sy(p.y1));
          ln.setAttribute('x2', sx(p.x2)); ln.setAttribute('y2', sy(p.y2));
        });
      }
    };
    function sizeCanvas() {
      var n = nat();
      canvas.style.width = n.w + 'px';
      canvas.style.height = n.h + 'px';
    }
    // 1x is a cover-fit: the image always fills the map, with no empty edge. Zoom and pan stay
    // inside that, so a drag or a zoom cannot slide the image aside and leave a gap.
    function coverScale() {
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return 1;
      return Math.max(vw / n.w, vh / n.h);
    }
    function zoomRange() {
      var lo = coverScale();
      return {min: lo, max: lo * 8};
    }
    function clampView() {
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return;
      sizeCanvas();
      var r = zoomRange();
      viewScale = Math.max(r.min, Math.min(r.max, viewScale));
      if (n.w * viewScale < vw) viewScale = vw / n.w;
      if (n.h * viewScale < vh) viewScale = vh / n.h;
      var dw = n.w * viewScale, dh = n.h * viewScale;
      if (dw <= vw) tx = (vw - dw) / 2;
      else tx = Math.min(0, Math.max(vw - dw, tx));
      if (dh <= vh) ty = (vh - dh) / 2;
      else ty = Math.min(0, Math.max(vh - dh, ty));
    }
    function applyView() {
      clampView();
      canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + viewScale + ')';
      placeOverlay();
    }
    function setView(s, cx, cy) {
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return;
      sizeCanvas();
      if (cx == null) {
        cx = (vw / 2 - tx) / (n.w * viewScale || 1);
        cy = (vh / 2 - ty) / (n.h * viewScale || 1);
      }
      var r = zoomRange();
      viewScale = Math.max(r.min, Math.min(r.max, s));
      tx = vw / 2 - cx * n.w * viewScale;
      ty = vh / 2 - cy * n.h * viewScale;
      applyView();
    }
    function fitCover() {
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return;
      mode = 'parcel';
      sizeCanvas();
      viewScale = coverScale();
      tx = (vw - n.w * viewScale) / 2;
      ty = (vh - n.h * viewScale) / 2;
      applyView();
    }
    function fitContain() { fitCover(); }
    function fitCore() { fitCover(); }
    [['+', 1.5], ['−', 1 / 1.5], ['⌂', -1], ['⤢', 0]].forEach(function (z) {
      var b = el('button', z[1] === 0 || z[1] === -1 ? 'z-both' : 'z-2d', z[0]); b.type = 'button';
      b.setAttribute('aria-label', z[1] > 0 ? (z[1] > 1 ? 'Zoom in' : 'Zoom out') : z[1] < 0 ? 'Reset the view' : 'Fit the image');
      b.title = b.getAttribute('aria-label');
      b.addEventListener('click', function () {
        if (MODE === '3d') {
          if (z[1] < 0) reset3D(false);
          else if (z[1] === 0) reset3D(true);
          else if (VIEW3 && VIEW3.cam) {
            var dir = new VIEW3.THREE.Vector3().subVectors(VIEW3.cam.position, VIEW3.controls.target);
            dir.multiplyScalar(z[1] > 1 ? 0.7 : 1.4);
            VIEW3.cam.position.copy(VIEW3.controls.target).add(dir);
            VIEW3.controls.update();
          }
          return;
        }
        mode = 'free';
        if (z[1] > 0) setView(viewScale * z[1]);
        else fitCover();
      });
      zb.appendChild(b);
    });
    img.draggable = false;
    img.setAttribute('draggable', 'false');
    canvas.setAttribute('draggable', 'false');
    if (svg) svg.setAttribute('draggable', 'false');
    scroller.addEventListener('dragstart', function (ev) { ev.preventDefault(); });
    var tapFromPointer = false;
    function overlayHit(ev) {
      var node = document.elementFromPoint(ev.clientX, ev.clientY);
      return node && node.closest ? node.closest('.ft, .badge') : null;
    }
    scroller.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      if (ev.target && ev.target.closest && ev.target.closest('.zoom, button, a, input, textarea, select')) return;
      dragging = true; didDrag = false; DRAGGED = false; tapFromPointer = false; px = ev.clientX; py = ev.clientY;
      scroller.classList.add('drag');
      ev.preventDefault();
      try { scroller.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    scroller.addEventListener('pointermove', function (ev) {
      if (!dragging) return;
      ev.preventDefault();
      var dx = ev.clientX - px, dy = ev.clientY - py;
      if (Math.abs(dx) + Math.abs(dy) > 2 && !didDrag) {
        didDrag = true; DRAGGED = true;
      }
      tx += dx; ty += dy; px = ev.clientX; py = ev.clientY;
      mode = 'free';
      applyView();
    });
    function endDrag(ev) {
      var was = dragging, dragged = didDrag;
      dragging = false;
      scroller.classList.remove('drag');
      if (ev && ev.pointerId != null) {
        try { if (scroller.hasPointerCapture && scroller.hasPointerCapture(ev.pointerId)) scroller.releasePointerCapture(ev.pointerId); } catch (e) {}
      }
      // Capture on pointerdown can swallow the click that would have hit a pin, so a tap is resolved here.
      if (was && !dragged && ev && ev.type === 'pointerup') {
        tapFromPointer = true;
        var hit = overlayHit(ev);
        if (hit) hit.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, clientX: ev.clientX, clientY: ev.clientY, view: window}));
        else if (!extClick(ev)) select(null);
      }
    }
    scroller.addEventListener('pointerup', endDrag);
    scroller.addEventListener('pointercancel', endDrag);
    scroller.addEventListener('click', function (ev) {
      if (DRAGGED) return;
      if (tapFromPointer) { tapFromPointer = false; return; }
      if (ev.target && ev.target.closest && ev.target.closest('.ft, .badge')) return;
      if (extClick(ev)) return;
      select(null);
    });
    scroller.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      if (MODE !== '2d') return;
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return;
      sizeCanvas();
      var dx = ev.deltaX, dy = ev.deltaY;
      // Line mode: a typical mouse notch is 3 lines; treat that as one 100px step. Page mode: one viewport.
      if (ev.deltaMode === 1) { dx *= 100 / 3; dy *= 100 / 3; }
      else if (ev.deltaMode === 2) { dx *= vw; dy *= vh; }
      // Only a clearly horizontal gesture pans. Vertical wheel, ctrl/pinch wheel, and anything
      // ambiguous zooms toward the cursor, the way a typical map does.
      var pan = !ev.ctrlKey && !ev.metaKey && Math.abs(dx) > Math.abs(dy) && dx !== 0;
      if (pan) {
        tx -= dx;
        ty -= dy;
      } else {
        var zoomDy = Math.max(-400, Math.min(400, dy));
        if (zoomDy) {
          var rect = scroller.getBoundingClientRect();
          var mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
          var cx = (mx - tx) / (n.w * viewScale || 1);
          var cy = (my - ty) / (n.h * viewScale || 1);
          var r = zoomRange();
          var next = Math.max(r.min, Math.min(r.max, viewScale * Math.pow(1.0015, -zoomDy)));
          if (next !== viewScale) {
            viewScale = next;
            tx = mx - cx * n.w * viewScale;
            ty = my - cy * n.h * viewScale;
          }
        }
      }
      mode = 'free';
      applyView();
    }, {passive: false});
    // Stop a wheel over the stage (or a parent) from scrolling the page like a document.
    stage.addEventListener('wheel', function (ev) {
      ev.preventDefault();
    }, {passive: false});
    FOCUS = function (keys) {
      if (MODE !== '2d') return;
      var xs = [], ys = [];
      keys.forEach(function (k) {
        var f = FEAT[k];
        if (f) f.shapes.forEach(function (sh) { sh.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
        else if (INS[k] && INS[k].badge) { xs.push(INS[k].badge[0]); ys.push(INS[k].badge[1]); }
      });
      if (!xs.length) return;
      var n = nat(), vw = scroller.clientWidth, vh = scroller.clientHeight;
      if (!n.w || !vw) return;
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var boxW = Math.max((x1 - x0) / SCALE * n.w / 0.8, 1);
      var boxH = Math.max((y1 - y0) / SCALE * n.h / 0.8, 1);
      var s = Math.min(vw / boxW, vh / boxH);
      if (s > viewScale) s = viewScale;
      mode = 'free';
      setView(s, (x0 + x1) / 2 / SCALE, (y0 + y1) / 2 / SCALE);
    };
    global.addEventListener('resize', function () {
      if (MODE === '3d') { resize3D(); return; }
      if (MODE === 'map') return;
      if (mode === 'core' || mode === 'parcel') fitCover();
      else applyView();
    });
    img.addEventListener('load', function () { fitCover(); });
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
    var elAll = el('button', 'tg on all-btn'); elAll.type = 'button'; elAll.id = 'el-all';
    elAll.appendChild(document.createTextNode('All'));
    elAll.setAttribute('aria-label', 'Show all SAFE filters');
    elAll.setAttribute('aria-pressed', 'true');
    elAll.addEventListener('click', setAllFilters);
    els.appendChild(elAll);
    ['S', 'A', 'F', 'E'].forEach(function (k) {
      var b = el('button', 'tg on'); b.type = 'button'; b.id = 'el-' + k;
      b.style.setProperty('--c', COLOR[k]);
      b.appendChild(el('i')); b.appendChild(document.createTextNode(NAMES[k]));
      b.setAttribute('aria-pressed', 'true');
      b.addEventListener('click', function () { clickFilter(k); });
      els.appendChild(b);
    });
    var lays = document.getElementById('layers');
    LAYERS.forEach(function (L) {
      LYON[L[0]] = !!L[3];
      LAYER_NODES[L[0]] = built.groups[L[0]] || null;
    });
    var lyAll = el('button', 'tg all-btn'); lyAll.type = 'button'; lyAll.id = 'ly-all';
    lyAll.appendChild(document.createTextNode('All'));
    lyAll.setAttribute('aria-label', 'Show all layers');
    lyAll.addEventListener('click', setAllLayers);
    lays.appendChild(lyAll);
    LAYERS.forEach(function (L) {
      var b = el('button', 'tg'); b.type = 'button'; b.id = 'ly-' + L[0];
      b.style.setProperty('--c', L[2]);
      b.appendChild(el('i')); b.appendChild(document.createTextNode(L[1]));
      b.addEventListener('click', function () { clickLayer(L[0]); });
      lays.appendChild(b);
    });
    syncLayerButtons();
    wireModeToggle();
    if (m.bin) {
      loadImage(key, m.bin).then(function (url) {
        if (url) img.src = url; else stage.replaceChildren(el('p', 'empty', 'Image did not open.'));
      });
    } else {
      stage.replaceChildren(el('p', 'empty', 'No Lane 1 vertical image for this lot.'));
    }
    document.getElementById('foot').textContent = 'SAFE · Security (including access and emergency response), Assets, Fire, Environment (observations only) · Lane 3 property canvas';
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') select(null); });
    renderOverview();
    document.title = shown;
    document.getElementById('lock').hidden = true;
    document.getElementById('app').classList.add('show');
    var x = ext();
    if (x && x.ready) {
      API = {
        scale: SCALE, colors: COLOR, zoneColors: ZONE_COLOR, names: NAMES, notes: NOTES, layers: LAYERS, layerName: LAYER_NAME, shown: shown,
        el: el, svgEl: svgEl, list: list, chip: chip, insRow: insRow, insCard: insCard, back: back,
        view: function () { return V; },
        feature: function (k) { return FEAT[k] || null; },
        unplaced: function (k) { return UNPL[k] || null; },
        insight: function (id) { return INS[id] || null; },
        insightsFor: insightsFor,
        node: function (k) { return NODES[k] || null; },
        badge: function (id) { return BADGES[id] || null; },
        panel: function () { return panel; },
        selected: function () { return SEL; },
        select: select,
        focus: function (keys) { if (FOCUS) FOCUS(keys); },
        clearLit: clearLit,
        // Draw the current panel again without moving the canvas.
        redraw: function () {
          if (!SEL) renderOverview();
          else if (SEL.t === 'i') renderInsight(INS[SEL.id]);
          else renderFeature(FEAT[SEL.key] || UNPL[SEL.key]);
        },
        addFeature: function (f) { removeFeature(f.key); FEAT[f.key] = f; var g = addFeature(f); rescale(); return g; },
        removeFeature: removeFeature,
        showLayers: function (ids) {
          LAYERS.forEach(function (L) { LYON[L[0]] = ids.indexOf(L[0]) >= 0; });
          syncLayerButtons();
        },
        setMode: setMode,
        showHydrantPin: showHydrantPin,
        clearHydrantPin: clearHydrantPin,
        hasHydrant: hasHydrant,
        geoFrac: geoFrac,
        canGeoPlace: function () { return !!(V && V.map && V.map.bin); },
        // The saved still for a camera key, as a blob URL, or null. Decrypted once, then reused.
        still: function (camKey) {
          var row = V.stills && V.stills[camKey];
          if (!row) return Promise.resolve(null);
          if (!STILL_URLS[row.bin]) STILL_URLS[row.bin] = loadStill(key, row.bin);
          return STILL_URLS[row.bin];
        },
        stillDate: function (camKey) { var row = V.stills && V.stills[camKey]; return row ? row.date || '' : null; }
      };
      x.ready(API);
    }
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
  global.SAFE_PASS3_MAP = {
    snapshot: function () {
      return {
        mode: MODE,
        offered: hasMapView(),
        configured: !!(MAPV && MAPV.configured),
        ready: !!(MAPV && MAPV.ready),
        error: MAPV ? MAPV.error : '',
        hydrantPinned: !!(MAPV && MAPV.hydrantOn),
        hasHydrant: hasHydrant(),
        // what is on top of the map: nothing but the map's own controls
        overlays: !!(SCROLLERM && SCROLLERM.querySelector('.badge, .ft'))
      };
    },
    setMode: setMode,
    showHydrantPin: showHydrantPin,
    clearHydrantPin: clearHydrantPin,
    hasHydrant: hasHydrant
  };
  global.SAFE_PASS3_3D = {
    snapshot: function () {
      var els = document.getElementById('els'), lays = document.getElementById('layers');
      return {
        mode: MODE,
        ready: !!(VIEW3 && VIEW3.ready),
        error: VIEW3_ERR || '',
        pins: [],
        filtersHidden: !!(els && els.hidden),
        layersHidden: !!(lays && lays.hidden)
      };
    },
    selectPin: function (id) {
      var s = String(id || '');
      if (s.indexOf('i:') === 0) select({t: 'i', id: s.slice(2)});
      else if (s) select({t: 'f', key: s.replace(/^f:/, '')});
    },
    setMode: setMode,
    meshInfo: function () {
      var n = 0, maps = 0, types = {}, imgs = [];
      if (!VIEW3 || !VIEW3.root) return null;
      VIEW3.root.traverse(function (o) {
        if (!o.isMesh) return;
        n += 1;
        [].concat(o.material || []).forEach(function (m) {
          types[m.type] = (types[m.type] || 0) + 1;
          if (m.map) {
            maps += 1;
            var im = m.map.image;
            imgs.push({w: im && im.width, h: im && im.height, off: [m.map.offset.x, m.map.offset.y], rep: [m.map.repeat.x, m.map.repeat.y]});
          }
        });
      });
      return {meshes: n, maps: maps, types: types, imgs: imgs};
    }
  };
  // Keep the passphrase form out of the first paint while boot restores the session.
  async function start() {
    try { await boot(); }
    finally { document.getElementById('lock').removeAttribute('data-opening'); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
